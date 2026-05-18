import { getAuthHeaders } from "./auth";

export const BOARD_CONFIG = [
  {
    key: "mostGoals",
    slug: "golden-boot",
    title: "Golden Boot",
    subtitle: "Most goals scored across completed fixtures",
    accent: "#16a34a",
    metricLabel: "Goals",
    emptyLabel: "No goal data yet.",
  },
  {
    key: "mostAssists",
    slug: "playmaker-award",
    title: "Playmaker Award",
    subtitle: "Most assists created across completed fixtures",
    accent: "#16a34a",
    metricLabel: "Assists",
    emptyLabel: "No assist data yet.",
  },
  {
    key: "mostSaves",
    slug: "golden-glove",
    title: "Golden Glove",
    subtitle: "Most saves made across completed fixtures",
    accent: "#16a34a",
    metricLabel: "Saves",
    emptyLabel: "No goalkeeper data yet.",
  },
];

const TOTW_SLOTS = [
  { slotKey: "gk", slotLabel: "Goalkeeper", position: "GK" },
  { slotKey: "lb", slotLabel: "Left Back", position: "LB" },
  { slotKey: "rb", slotLabel: "Right Back", position: "RB" },
  { slotKey: "cm", slotLabel: "Midfield", position: "CM" },
  { slotKey: "lw", slotLabel: "Left Wing", position: "LW" },
  { slotKey: "rw", slotLabel: "Right Wing", position: "RW" },
];

export function getInitials(name = "") {
  return String(name).slice(0, 2).toUpperCase() || "??";
}

export function getUniquePlayers(leaderboards) {
  const seen = new Map();

  Object.values(leaderboards ?? {}).forEach((entries) => {
    (Array.isArray(entries) ? entries : []).forEach((entry) => {
      const current = seen.get(entry.userId);
      if (!current || (entry.averageRating ?? 0) > (current.averageRating ?? 0)) {
        seen.set(entry.userId, entry);
      }
    });
  });

  return Array.from(seen.values());
}

export function getAvailableMatchdays(matches, fallbackTeamOfTheWeek) {
  const set = new Set(
    (Array.isArray(matches) ? matches : [])
      .map((match) => Number(match?.matchday) || 0)
      .filter(Boolean)
  );

  if (Number(fallbackTeamOfTheWeek?.matchday) > 0) {
    set.add(Number(fallbackTeamOfTheWeek.matchday));
  }

  return Array.from(set).sort((left, right) => right - left);
}

export function getTeamOfTheWeek(matches, tables, selectedMatchday, fallbackTeamOfTheWeek = null) {
  const availableMatchdays = getAvailableMatchdays(matches, fallbackTeamOfTheWeek);
  const resolvedMatchday = Number(selectedMatchday) || availableMatchdays[0] || Number(fallbackTeamOfTheWeek?.matchday) || 0;

  if (!resolvedMatchday) {
    return null;
  }

  const computed = buildTeamOfTheWeekForMatchday(matches, tables, resolvedMatchday);
  if (computed.lineup.length > 0) {
    return computed;
  }

  if (fallbackTeamOfTheWeek?.matchday === resolvedMatchday && (fallbackTeamOfTheWeek?.lineup ?? []).length > 0) {
    return fallbackTeamOfTheWeek;
  }

  return null;
}

export function getTeamOfTheWeekContenders(matches, tables, selectedMatchday, fallbackTeamOfTheWeek = null) {
  return getTeamOfTheWeek(matches, tables, selectedMatchday, fallbackTeamOfTheWeek)?.lineup ?? [];
}

export function getPlayerOfTheMonth(leaderboards) {
  const players = getUniquePlayers(leaderboards);
  if (players.length === 0) return null;

  return [...players]
    .sort((a, b) =>
      ((b.averageRating ?? 0) - (a.averageRating ?? 0))
      || ((b.value ?? 0) - (a.value ?? 0))
      || a.username.localeCompare(b.username))[0];
}

export function getPlayerOfTheMonthContenders(leaderboards) {
  return getUniquePlayers(leaderboards)
    .sort((a, b) =>
      ((b.averageRating ?? 0) - (a.averageRating ?? 0))
      || ((b.value ?? 0) - (a.value ?? 0))
      || a.username.localeCompare(b.username))
    .slice(0, 5);
}

export async function fetchAwardsData() {
  const [standingsRes, matchesRes] = await Promise.all([
    fetch("/api/standings", { headers: getAuthHeaders() }),
    fetch("/api/matches?status=Finished", { headers: getAuthHeaders() }),
  ]);

  const standingsBody = await standingsRes.json().catch(() => null);
  const matchesBody = await matchesRes.json().catch(() => []);

  if (!standingsRes.ok) {
    throw new Error(standingsBody?.message ?? "Could not load awards.");
  }

  return {
    leaderboards: standingsBody?.leaderboards ?? {},
    tables: standingsBody?.tables ?? [],
    matches: Array.isArray(matchesBody) ? matchesBody : [],
    teamOfTheWeek: standingsBody?.teamOfTheWeek ?? { matchday: 0, lineup: [] },
  };
}

function buildTeamOfTheWeekForMatchday(matches, tables, matchday) {
  const selectedMatchday = Number(matchday) || 0;
  if (!selectedMatchday) {
    return { matchday: 0, lineup: [] };
  }

  const rankLookup = buildRankLookup(tables);
  const weeklyPlayers = (Array.isArray(matches) ? matches : [])
    .filter((match) => Number(match?.matchday) === selectedMatchday)
    .flatMap((match) => {
      const benchUserIds = getBenchUserIds(match);

      return (Array.isArray(match?.playerStats) ? match.playerStats : [])
        .filter((player) => {
          const score = Number(player?.score) || 0;
          const isBenchListed = benchUserIds.has(Number(player?.userId));
          const hasSubPosition = isSubPosition(player?.position);

          if ((isBenchListed || hasSubPosition) && score < 100) {
            return false;
          }

          return true;
        })
        .map((player) => {
          const isHomeTeam = player?.isHomeTeam === true;
          const team = isHomeTeam ? match?.homeTeam : match?.awayTeam;

          return {
            ...player,
            matchId: match?.id ?? 0,
            teamId: team?.id ?? 0,
            teamName: team?.teamName ?? null,
            teamAbbreviation: team?.teamAbbreviation ?? null,
            teamLogo: team?.teamLogo ?? null,
            score: Number(player?.score) || 0,
            overallRating: Number(player?.overallRating) || 0,
            rating: getPlayerRating(player),
            tieBreakerRank: rankLookup.get(team?.id ?? 0) ?? Number.MAX_SAFE_INTEGER,
          };
        });
    });

  const lineup = [];
  const usedUsers = new Set();

  TOTW_SLOTS.forEach((slot) => {
    const candidate = weeklyPlayers
      .filter((player) => normalizePosition(player?.position) === slot.position && !usedUsers.has(player?.userId))
      .sort((left, right) =>
        (right.score ?? 0) - (left.score ?? 0)
        || (left.tieBreakerRank ?? Number.MAX_SAFE_INTEGER) - (right.tieBreakerRank ?? Number.MAX_SAFE_INTEGER)
        || getPlayerRating(right) - getPlayerRating(left)
        || ((right?.goals ?? 0) + (right?.assists ?? 0) + (right?.goalkeeperSaves ?? 0)) - ((left?.goals ?? 0) + (left?.assists ?? 0) + (left?.goalkeeperSaves ?? 0))
        || String(left?.username ?? "").localeCompare(String(right?.username ?? "")))[0];

    if (!candidate) {
      return;
    }

    usedUsers.add(candidate.userId);
    lineup.push({
      slotKey: slot.slotKey,
      slotLabel: slot.slotLabel,
      position: slot.position,
      matchId: candidate.matchId ?? 0,
      userId: candidate.userId,
      username: candidate.username,
      avatarURL: candidate.avatarURL,
      teamId: candidate.teamId ?? 0,
      teamName: candidate.teamName,
      teamAbbreviation: candidate.teamAbbreviation,
      teamLogo: candidate.teamLogo,
      cardImageURL: candidate.cardImageURL,
      averageRating: candidate.averageRating,
      cardOverallRating: candidate.cardOverallRating,
      cardShooting: candidate.cardShooting,
      cardDribbling: candidate.cardDribbling,
      cardDefence: candidate.cardDefence,
      rating: Math.round(getPlayerRating(candidate) * 10) / 10,
      score: candidate.score ?? 0,
      goals: candidate.goals ?? 0,
      assists: candidate.assists ?? 0,
      passes: candidate.passes ?? 0,
      keyPasses: candidate.keyPasses ?? 0,
      shots: candidate.shots ?? 0,
      shotsOnTarget: candidate.shotsOnTarget ?? 0,
      tackles: candidate.tackles ?? 0,
      keyTackles: candidate.keyTackles ?? 0,
      interceptions: candidate.interceptions ?? 0,
      keyInterceptions: candidate.keyInterceptions ?? 0,
      possessionsLost: candidate.possessionsLost ?? 0,
      saves: candidate.goalkeeperSaves ?? 0,
      catches: candidate.goalkeeperCatches ?? 0,
    });
  });

  return { matchday: selectedMatchday, lineup };
}

function buildRankLookup(tables) {
  const lookup = new Map();

  (Array.isArray(tables) ? tables : []).forEach((table) => {
    (Array.isArray(table?.rows) ? table.rows : []).forEach((row, index) => {
      lookup.set(Number(row?.teamId) || 0, index + 1);
    });
  });

  return lookup;
}

function getPlayerRating(player) {
  if (Number.isFinite(player?.rating)) {
    return Number(player.rating);
  }

  if (Number.isFinite(player?.overallRating)) {
    return Number(player.overallRating);
  }

  const rawScore = Number(player?.score);
  if (Number.isFinite(rawScore)) {
    return Math.max(0, Math.min(100, rawScore / 10));
  }

  return 0;
}

function normalizePosition(position) {
  const normalized = String(position ?? "").trim().toUpperCase();

  switch (normalized) {
    case "LWB":
      return "LB";
    case "RWB":
      return "RB";
    case "CDM":
    case "CAM":
      return "CM";
    case "LM":
      return "LW";
    case "RM":
      return "RW";
    default:
      return normalized;
  }
}

function getBenchUserIds(match) {
  const ids = new Set();

  [match?.homeLineup, match?.awayLineup].forEach((lineup) => {
    (Array.isArray(lineup?.subs) ? lineup.subs : []).forEach((player) => {
      const userId = Number(player?.userId);
      if (Number.isFinite(userId)) {
        ids.add(userId);
      }
    });
  });

  return ids;
}

function isSubPosition(position) {
  return /^SUB\d*$/i.test(String(position ?? "").trim());
}
