import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import Aurora from "../components/Aurora";
import Navbar from "../components/Navbar";
import { getAuthHeaders } from "../lib/auth";
import { formatTurkishDateTime } from "../lib/time";

const HOME_SLOTS = {
  GK: { top: "50%", left: "9%" },
  LB: { top: "28%", left: "19%" },
  RB: { top: "72%", left: "19%" },
  CM: { top: "50%", left: "35%" },
  LW: { top: "18%", left: "44%" },
  RW: { top: "82%", left: "44%" },
};

const AWAY_SLOTS = {
  GK: { top: "50%", left: "91%" },
  LB: { top: "72%", left: "81%" },
  RB: { top: "28%", left: "81%" },
  CM: { top: "50%", left: "65%" },
  LW: { top: "82%", left: "56%" },
  RW: { top: "18%", left: "56%" },
};

const POSITION_ORDER = ["LW", "RW", "CM", "LB", "RB", "GK"];

export default function MatchDetail() {
  const { id } = useParams();
  const [match, setMatch] = useState(null);
  const [selectedPlayer, setSelectedPlayer] = useState(null);
  const [lineupSelections, setLineupSelections] = useState(createEmptyLineupSelections());
  const [busy, setBusy] = useState(false);
  const [lineupBusy, setLineupBusy] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadMatch();
  }, [id]);

  async function loadMatch() {
    setLoading(true);
    setError("");

    try {
      const res = await fetch(`/api/matches/${id}`, { headers: getAuthHeaders() });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.message ?? "Could not load match.");

      setMatch(body);
      setSelectedPlayer(getInitialSelectedPlayer(body));
      setLineupSelections(buildLineupSelections(body));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function uploadResult(file) {
    if (!file) return;

    setBusy(true);
    setError("");

    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch(`/api/matches/${id}/results`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: formData,
      });

      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.message ?? "Could not upload match result.");

      setMatch(body);
      setSelectedPlayer(getInitialSelectedPlayer(body));
      setLineupSelections(buildLineupSelections(body));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function deleteResult() {
    setBusy(true);
    setError("");

    try {
      const res = await fetch(`/api/matches/${id}/results`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });

      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.message ?? "Could not delete match result.");

      setMatch(body);
      setSelectedPlayer(getInitialSelectedPlayer(body));
      setLineupSelections(buildLineupSelections(body));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function saveLineup() {
    if (!match?.editableLineupTeamId) return;

    setLineupBusy(true);
    setError("");

    try {
      const starters = POSITION_ORDER.map((position) => ({
        position,
        userId: Number(lineupSelections[position]),
      }));

      const res = await fetch(`/api/matches/${id}/lineup`, {
        method: "PUT",
        headers: getAuthHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ starters }),
      });

      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.message ?? "Could not save starting six.");

      setMatch(body);
      setSelectedPlayer(getInitialSelectedPlayer(body));
      setLineupSelections(buildLineupSelections(body));
    } catch (err) {
      setError(err.message);
    } finally {
      setLineupBusy(false);
    }
  }

  const lineups = useMemo(() => {
    return {
      home: buildRenderedLineup(match, true, HOME_SLOTS),
      away: buildRenderedLineup(match, false, AWAY_SLOTS),
    };
  }, [match]);

  if (loading) {
    return (
      <div style={s.root}>
        <Aurora />
        <Navbar />
        <main style={s.main}><p style={s.empty}>Loading match...</p></main>
      </div>
    );
  }

  if (!match) {
    return (
      <div style={s.root}>
        <Aurora />
        <Navbar />
        <main style={s.main}><p style={s.empty}>{error || "Match not found."}</p></main>
      </div>
    );
  }

  const goalEvents = match.goalEvents ?? [];
  const homeGoalEvents = goalEvents.filter((goal) => goal.isHomeTeam);
  const awayGoalEvents = goalEvents.filter((goal) => !goal.isHomeTeam);

  return (
    <div style={s.root}>
      <Aurora />
      <Navbar />
      <main style={s.main}>
        <div style={s.topBar}>
          <Link to="/matches" style={s.backLink}>Back to matches</Link>
          {(match.canUploadResult || match.canDeleteResult || match.canManageResult) && (
            <div style={s.actionRow}>
              {!match.hasUploadedResult && match.canUploadResult ? (
                <label className="apl-hover-button" style={{ ...s.actionBtn, opacity: busy ? 0.6 : 1 }}>
                  <input
                    type="file"
                    accept=".txt,.json"
                    hidden
                    disabled={busy}
                    onChange={(event) => uploadResult(event.target.files?.[0])}
                  />
                  {busy ? "Uploading..." : "Upload result file"}
                </label>
              ) : match.hasUploadedResult && match.canDeleteResult ? (
                <button className="apl-hover-button" style={s.actionBtnDanger} onClick={deleteResult} disabled={busy}>
                  {busy ? "Deleting..." : "Delete result upload"}
                </button>
              ) : null}
            </div>
          )}
        </div>

        {error && <div style={s.error}>{error}</div>}

        {match.editableLineupTeamId && match.status === "Upcoming" && (
          <section style={s.lineupEditor}>
            <div style={s.lineupEditorHead}>
              <div>
                <p style={s.kicker}>Captain tools</p>
                <h2 style={s.lineupEditorTitle}>Set {match.editableLineupTeamName} starting six</h2>
              </div>
              <button
                type="button"
                className="apl-hover-button"
                style={s.actionBtn}
                onClick={saveLineup}
                disabled={lineupBusy}
              >
                {lineupBusy ? "Saving..." : "Save lineup"}
              </button>
            </div>

            <div style={s.lineupEditorGrid}>
              {POSITION_ORDER.map((position) => (
                <label key={position} style={s.lineupField}>
                  <span style={s.lineupLabel}>{position}</span>
                  <select
                    value={lineupSelections[position]}
                    onChange={(event) => setLineupSelections((prev) => ({ ...prev, [position]: event.target.value }))}
                    style={s.lineupSelect}
                  >
                    <option value="">Select player</option>
                    {match.editableLineupPlayers?.map((player) => (
                      <option key={player.id} value={player.id}>
                        {player.username} ({player.psoid})
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            <p style={s.lineupHint}>Players not in the starting six will be shown as substitutes automatically.</p>
          </section>
        )}

        <section style={s.scoreHero}>
          <div style={s.teamHeader}>
            <TeamBadge team={match.homeTeam} align="left" />
            <GoalEventList goals={homeGoalEvents} side="home" />
          </div>

          <div style={s.scoreBlock}>
            <p style={s.matchMeta}>Matchday {match.matchday} / {formatTurkishDateTime(match.matchDate)} TR</p>
            <h1 style={s.bigScore}>{match.homeScore ?? 0} : {match.awayScore ?? 0}</h1>
            {!goalEvents.length && <div style={s.goalEvents}><span style={s.noGoals}>No goal events yet</span></div>}
          </div>

          <div style={s.teamHeader}>
            <TeamBadge team={match.awayTeam} align="right" />
            <GoalEventList goals={awayGoalEvents} side="away" />
          </div>
        </section>

        <section style={s.pitchLayout}>
          <div style={s.pitchCard}>
            <div style={s.pitchTeamBar}>
              <span style={{ ...s.pitchTeamName, color: "#86efac", textAlign: "left" }}>
                {match.homeTeam.teamName}
              </span>
              <span style={{ ...s.pitchTeamName, color: "#67e8f9", textAlign: "right" }}>
                {match.awayTeam.teamName}
              </span>
            </div>

            <div style={s.pitch}>
              <div style={s.midLine} />
              <div style={s.midCircle} />
              <div style={s.boxLeft} />
              <div style={s.boxRight} />

              {[...lineups.home.starters, ...lineups.away.starters].map((player) => {
                const isSelected = selectedPlayer?.userId === player.userId;
                const tone = getPlayerTone(player.isHomeTeam, isSelected);

                return (
                  <button
                    key={`${player.userId}-${player.position}-${player.isHomeTeam ? "home" : "away"}`}
                    type="button"
                    style={{
                      ...s.pitchPlayer,
                      top: player.slot.top,
                      left: player.slot.left,
                      transform: isSelected
                        ? "translate(-50%, -50%) scale(1.06)"
                        : "translate(-50%, -50%)",
                    }}
                    onClick={() => setSelectedPlayer(player)}
                  >
                    <MiniFutPitchCard player={player} tone={tone} />
                  </button>
                );
              })}
            </div>

            <div style={s.subsGrid}>
              <SubsPanel title={`${match.homeTeam.teamName} subs`} players={lineups.home.subs} onSelect={setSelectedPlayer} selectedId={selectedPlayer?.userId} />
              <SubsPanel title={`${match.awayTeam.teamName} subs`} players={lineups.away.subs} onSelect={setSelectedPlayer} selectedId={selectedPlayer?.userId} />
            </div>
          </div>

          <aside style={s.statPanel}>
            <p style={s.kicker}>Player stats</p>
            <h2 style={s.statTitle}>{selectedPlayer?.username ?? "Select a player"}</h2>
            <p style={s.selectedMeta}>{selectedPlayer?.position || "N/A"} / Rating {selectedPlayer ? formatPlayerRating(selectedPlayer) : "--"}</p>

            <div style={s.statRows}>
              {selectedPlayer ? [
                ["Goals", selectedPlayer.goals],
                ["Assists", selectedPlayer.assists],
                ["Passes", selectedPlayer.passes],
                ["Key passes", selectedPlayer.keyPasses],
                ["Shots", selectedPlayer.shots],
                ["Shots on target", selectedPlayer.shotsOnTarget],
                ["Tackles", selectedPlayer.tackles],
                ["Key tackles", selectedPlayer.keyTackles],
                ["Interceptions", selectedPlayer.interceptions],
                ["Key interceptions", selectedPlayer.keyInterceptions],
                ["Possessions lost", selectedPlayer.possessionsLost],
                ["GK saves", selectedPlayer.goalkeeperSaves],
                ["GK catches", selectedPlayer.goalkeeperCatches],
                ["Score", selectedPlayer.score],
              ].map(([label, value]) => (
                <div key={label} style={s.statRow}>
                  <span style={s.statLabel}>{label}</span>
                  <strong style={s.statValue}>{value ?? 0}</strong>
                </div>
              )) : <p style={s.empty}>Click a starter or sub to inspect their stats.</p>}
            </div>
          </aside>
        </section>
      </main>
    </div>
  );
}

function TeamBadge({ team, align }) {
  return (
    <div style={{ ...s.teamBadge, textAlign: align }}>
      {team.teamLogo ? (
        <img src={team.teamLogo} alt={team.teamName} style={s.teamLogo} />
      ) : (
        <div style={s.teamLogoFallback}>{team.teamName.slice(0, 2).toUpperCase()}</div>
      )}
      <h2 style={s.teamName}>{team.teamName}</h2>
      <p style={s.captainLabel}>Captain: {team.captain.username}</p>
    </div>
  );
}

function GoalEventList({ goals, side }) {
  if (!goals.length) {
    return null;
  }

  return (
    <div style={s.goalEventsSide}>
      {goals.map((goal, index) => (
        <span key={`${side}-${goal.userId}-${goal.minute}-${index}`} style={s.goalChip}>
          <span style={side === "away" ? s.goalMinuteAway : s.goalMinute}>{goal.minute}'</span> {goal.playerName}
        </span>
      ))}
    </div>
  );
}

function MiniFutPitchCard({ player, tone }) {
  const photoUrl = getCardPhoto(player);
  const position = normalizePos(player.position) || "SUB";
  const attributes = getCardAttributes(player);
  const cardBackground = getFutCardBackground(formatCardOverall(player));

  return (
    <div style={s.miniFutWrap}>
      <div style={{ ...s.miniFutCard, filter: tone.cardShadow }}>
        <div style={{ ...s.miniFutBackground, backgroundImage: cardBackground }} />
        <div style={s.miniFutRatingBox}>
          <span style={s.miniFutRating}>{formatCardOverall(player)}</span>
          <span style={s.miniFutPosition}>{position}</span>
        </div>
        <div style={s.miniFutPhotoWrap}>
          {photoUrl ? (
            <img src={photoUrl} alt={player.username} style={s.miniFutPhoto} />
          ) : (
            <span style={s.miniFutInitials}>{player.username.slice(0, 2).toUpperCase()}</span>
          )}
        </div>
        <div style={s.miniFutName}>{player.username}</div>
        <div style={s.miniFutStats}>
          <span style={s.miniFutStat}><strong style={s.miniFutStatValue}>{attributes.shooting}</strong><em style={s.miniFutStatLabel}>SHO</em></span>
          <span style={s.miniFutStat}><strong style={s.miniFutStatValue}>{attributes.dribbling}</strong><em style={s.miniFutStatLabel}>DRI</em></span>
          <span style={s.miniFutStat}><strong style={s.miniFutStatValue}>{attributes.defence}</strong><em style={s.miniFutStatLabel}>DEF</em></span>
        </div>
      </div>
      <div style={{ ...s.miniFutMatchStrip, color: tone.ratingColor, textShadow: tone.ratingGlow }}>
        {formatMatchSpecifics(player)}
      </div>
    </div>
  );
}

function SubsPanel({ title, players, onSelect, selectedId }) {
  return (
    <div style={s.subsPanel}>
      <p style={s.subsTitle}>{title}</p>
      <div style={s.subsList}>
        {players.length === 0 ? (
        <span style={s.emptySmall}>No subs listed</span>
        ) : players.map((player) => (
          <button
            key={`${title}-${player.userId}`}
            type="button"
            style={{
              ...s.subButton,
              borderColor: selectedId === player.userId ? "rgba(134,239,172,0.55)" : "rgba(255,255,255,0.08)",
            }}
            onClick={() => onSelect(player)}
          >
            {player.avatarURL ? (
              <img src={player.avatarURL} alt={player.username} style={s.subAvatar} />
            ) : (
              <span style={s.subInitials}>{player.username.slice(0, 2).toUpperCase()}</span>
            )}
            <span style={s.subName}>{player.username}</span>
            <strong style={s.subRating}>{formatPlayerRating(player)}</strong>
          </button>
        ))}
      </div>
    </div>
  );
}

function buildRenderedLineup(match, isHomeTeam, slots) {
  const lineup = isHomeTeam ? match?.homeLineup : match?.awayLineup;
  const statLookup = new Map((match?.playerStats ?? []).map((player) => [player.userId, player]));

  if (lineup?.starters?.length || lineup?.subs?.length) {
    return {
      starters: (lineup.starters ?? [])
        .map((player) => hydrateLineupPlayer(player, statLookup.get(player.userId), isHomeTeam, slots[player.position] ?? slots.GK))
        .filter(Boolean),
      subs: (lineup.subs ?? [])
        .map((player) => hydrateLineupPlayer(player, statLookup.get(player.userId), isHomeTeam))
        .filter(Boolean),
    };
  }

  const players = (match?.playerStats ?? []).filter((player) => player.isHomeTeam === isHomeTeam);
  const usedIds = new Set();
  const starters = POSITION_ORDER
    .map((position) => {
      const exact = players.find((player) => !usedIds.has(player.userId) && normalizePos(player.position) === position);
      const fallback = exact ?? players.find((player) => !usedIds.has(player.userId));
      if (!fallback) return null;
      usedIds.add(fallback.userId);
      return {
        ...fallback,
        averageRating: fallback.overallRating ?? fallback.score ?? 0,
        slot: slots[position],
      };
    })
    .filter(Boolean);

  const subs = players
    .filter((player) => !usedIds.has(player.userId))
    .map((player) => ({
      ...player,
      averageRating: player.overallRating ?? player.score ?? 0,
    }));

  return { starters, subs };
}

function hydrateLineupPlayer(player, statRow, isHomeTeam, slot = null) {
  return {
    userId: player.userId,
    id: statRow?.id ?? `lineup-${player.userId}`,
    username: player.username,
    avatarURL: player.avatarURL,
    cardImageURL: player.cardImageURL,
    psoid: player.psoid,
    position: player.position,
    averageRating: player.averageRating ?? statRow?.averageRating,
    cardOverallRating: player.cardOverallRating ?? statRow?.cardOverallRating,
    cardShooting: player.cardShooting ?? statRow?.cardShooting,
    cardDribbling: player.cardDribbling ?? statRow?.cardDribbling,
    cardDefence: player.cardDefence ?? statRow?.cardDefence,
    overallRating: statRow?.overallRating ?? null,
    score: statRow?.score ?? 0,
    goals: statRow?.goals ?? 0,
    assists: statRow?.assists ?? 0,
    passes: statRow?.passes ?? 0,
    keyPasses: statRow?.keyPasses ?? 0,
    shots: statRow?.shots ?? 0,
    shotsOnTarget: statRow?.shotsOnTarget ?? 0,
    tackles: statRow?.tackles ?? 0,
    keyTackles: statRow?.keyTackles ?? 0,
    interceptions: statRow?.interceptions ?? 0,
    keyInterceptions: statRow?.keyInterceptions ?? 0,
    possessionsLost: statRow?.possessionsLost ?? 0,
    goalkeeperSaves: statRow?.goalkeeperSaves ?? 0,
    goalkeeperCatches: statRow?.goalkeeperCatches ?? 0,
    isHomeTeam,
    slot,
  };
}

function createEmptyLineupSelections() {
  return POSITION_ORDER.reduce((acc, position) => ({ ...acc, [position]: "" }), {});
}

function buildLineupSelections(match) {
  const editableTeamId = match?.editableLineupTeamId;
  const lineup = editableTeamId === match?.homeTeam?.id ? match?.homeLineup
    : editableTeamId === match?.awayTeam?.id ? match?.awayLineup
    : null;

  if (!lineup?.starters?.length) {
    return createEmptyLineupSelections();
  }

  return POSITION_ORDER.reduce((acc, position) => {
    const starter = lineup.starters.find((player) => normalizePos(player.position) === position);
    acc[position] = starter ? String(starter.userId) : "";
    return acc;
  }, {});
}

function getInitialSelectedPlayer(match) {
  return match?.playerStats?.[0]
    ?? match?.homeLineup?.starters?.[0]
    ?? match?.awayLineup?.starters?.[0]
    ?? match?.homeLineup?.subs?.[0]
    ?? match?.awayLineup?.subs?.[0]
    ?? null;
}

function normalizePos(position) {
  return String(position || "").trim().toUpperCase();
}

function formatPlayerRating(player) {
  if (player?.overallRating != null) {
    return Math.round(player.overallRating);
  }

  if (player?.averageRating != null) {
    return Math.round(player.averageRating);
  }

  return Math.round((player?.score ?? 0) / 10);
}

function formatCardOverall(player) {
  if (player?.cardOverallRating != null) {
    return Math.round(player.cardOverallRating);
  }

  if (player?.averageRating != null) {
    return Math.round(player.averageRating);
  }

  return Math.round((player?.score ?? 0) / 10);
}

function getCardAttributes(player) {
  return {
    shooting: clampCardStat(player?.cardShooting ?? ((player?.goals ?? 0) * 18) + ((player?.shotsOnTarget ?? 0) * 7) + 35),
    dribbling: clampCardStat(player?.cardDribbling ?? ((player?.passes ?? 0) * 1.2) + ((player?.keyPasses ?? 0) * 4) + 34 - ((player?.possessionsLost ?? 0) * 0.2)),
    defence: clampCardStat(player?.cardDefence ?? ((player?.tackles ?? 0) * 4) + ((player?.interceptions ?? 0) * 5) + ((player?.goalkeeperSaves ?? 0) * 6) + 30),
  };
}

function clampCardStat(value) {
  return Math.round(Math.max(20, Math.min(99, Number.isFinite(value) ? value : 20)));
}

function formatMatchSpecifics(player) {
  const parts = [`S ${player?.score ?? 0}`];
  if ((player?.goals ?? 0) > 0) parts.push(`G ${player.goals}`);
  if ((player?.assists ?? 0) > 0) parts.push(`A ${player.assists}`);
  if ((player?.goalkeeperSaves ?? 0) > 0) parts.push(`SV ${player.goalkeeperSaves}`);
  return parts.join(" · ");
}

function getCardPhoto(player) {
  return resolveCardPhotoUrl(player?.cardImageURL) || player?.avatarURL || "";
}

function resolveCardPhotoUrl(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return "";
  if (/^(https?:|data:)/i.test(raw) || raw.startsWith("/")) return raw;
  if (raw.startsWith("api/bot/users/card-photos/")) return `/${raw}`;
  if (/^user-\d+-\d+\.(png|jpe?g|webp|gif)$/i.test(raw)) {
    return `/api/bot/users/card-photos/${raw}`;
  }
  return raw;
}

function getFutCardBackground(rating, forceTotw = false) {
  if (forceTotw) {
    return "url('/fut-card-totw.png?v=20260419')";
  }

  const numericRating = Number(rating);
  if (Number.isFinite(numericRating) && numericRating < 30) {
    return "url('/fut-card-bronze.png')";
  }

  if (Number.isFinite(numericRating) && numericRating < 50) {
    return "url('/fut-card-silver.png')";
  }

  return "url('/fut-card-rare-gold.png')";
}

function getPlayerTone(isHomeTeam, isSelected) {
  const homeTone = {
    borderColor: "rgba(74,222,128,0.28)",
    ringShadow: isSelected
      ? "0 0 0 3px rgba(134,239,172,0.45), 0 0 24px rgba(134,239,172,0.45)"
      : "0 0 0 1px rgba(134,239,172,0.2), 0 0 18px rgba(134,239,172,0.14)",
    initialsBackground: "radial-gradient(circle, rgba(22,163,74,0.24), rgba(4,10,6,0.42))",
    initialsColor: "#dcfce7",
    ratingColor: "#86efac",
    ratingGlow: "0 0 10px rgba(134,239,172,0.35)",
    cardShadow: isSelected
      ? "drop-shadow(0 0 16px rgba(134,239,172,0.62)) drop-shadow(0 16px 18px rgba(0,0,0,0.5))"
      : "drop-shadow(0 0 8px rgba(134,239,172,0.24)) drop-shadow(0 12px 14px rgba(0,0,0,0.45))",
  };

  const awayTone = {
    borderColor: "rgba(103,232,249,0.28)",
    ringShadow: isSelected
      ? "0 0 0 3px rgba(103,232,249,0.42), 0 0 24px rgba(103,232,249,0.38)"
      : "0 0 0 1px rgba(103,232,249,0.18), 0 0 18px rgba(103,232,249,0.12)",
    initialsBackground: "radial-gradient(circle, rgba(8,145,178,0.24), rgba(4,10,14,0.42))",
    initialsColor: "#cffafe",
    ratingColor: "#67e8f9",
    ratingGlow: "0 0 10px rgba(103,232,249,0.35)",
    cardShadow: isSelected
      ? "drop-shadow(0 0 16px rgba(103,232,249,0.58)) drop-shadow(0 16px 18px rgba(0,0,0,0.5))"
      : "drop-shadow(0 0 8px rgba(103,232,249,0.22)) drop-shadow(0 12px 14px rgba(0,0,0,0.45))",
  };

  return isHomeTeam ? homeTone : awayTone;
}

const s = {
  root: { minHeight: "100vh", background: "#060a06", color: "#e5e7eb", fontFamily: "'DM Sans', sans-serif" },
  main: { position: "relative", zIndex: 1, maxWidth: "1480px", margin: "0 auto", padding: "128px 2rem 4rem" },
  topBar: { display: "flex", justifyContent: "space-between", gap: "1rem", alignItems: "center", marginBottom: "1rem" },
  backLink: { color: "#86efac", textDecoration: "none", fontSize: "13px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em" },
  actionRow: { display: "flex", gap: "0.8rem", flexWrap: "wrap" },
  actionBtn: { borderRadius: "999px", background: "rgba(22,163,74,0.14)", border: "1px solid rgba(34,197,94,0.22)", color: "#dcfce7", padding: "11px 18px", fontSize: "13px", fontWeight: 700 },
  actionBtnDanger: { borderRadius: "999px", background: "rgba(127,29,29,0.16)", border: "1px solid rgba(239,68,68,0.24)", color: "#fecaca", padding: "11px 18px", fontSize: "13px", fontWeight: 700 },
  error: { marginBottom: "1rem", padding: "12px 14px", borderRadius: "14px", border: "1px solid rgba(239,68,68,0.2)", background: "rgba(239,68,68,0.08)", color: "#fecaca", fontSize: "13px" },
  kicker: { color: "#7ff0a0", fontSize: "12px", textTransform: "uppercase", letterSpacing: "0.12em", fontWeight: 700, marginBottom: "0.55rem" },
  lineupEditor: { marginBottom: "1rem", padding: "1.15rem 1.2rem", borderRadius: "22px", border: "1px solid rgba(255,255,255,0.08)", background: "rgba(9,16,11,0.92)" },
  lineupEditorHead: { display: "flex", justifyContent: "space-between", gap: "1rem", alignItems: "center", flexWrap: "wrap", marginBottom: "0.9rem" },
  lineupEditorTitle: { margin: 0, color: "#f2f8f3", fontSize: "24px", lineHeight: 1.1 },
  lineupEditorGrid: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "0.75rem" },
  lineupField: { display: "flex", flexDirection: "column", gap: "0.45rem" },
  lineupLabel: { color: "#c8d3cb", fontSize: "12px", textTransform: "uppercase", letterSpacing: "0.08em", fontWeight: 700 },
  lineupSelect: { minHeight: "46px", borderRadius: "14px", border: "1px solid rgba(255,255,255,0.08)", background: "rgba(255,255,255,0.04)", color: "#f3f4f6", padding: "10px 12px" },
  lineupHint: { margin: "0.8rem 0 0", color: "#8fa095", fontSize: "13px" },
  empty: { color: "#9aa8a0", fontSize: "14px", padding: "1rem 0" },
  scoreHero: { display: "grid", gridTemplateColumns: "1fr minmax(320px, 0.95fr) 1fr", gap: "1rem", alignItems: "center", padding: "1.3rem", borderRadius: "24px", border: "1px solid rgba(255,255,255,0.08)", background: "rgba(9,16,11,0.92)" },
  teamHeader: { display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", minHeight: "245px" },
  teamBadge: { display: "flex", flexDirection: "column", alignItems: "center", gap: "0.7rem" },
  teamLogo: { width: "82px", height: "82px", borderRadius: "22px", objectFit: "cover", border: "1px solid rgba(74,222,128,0.18)" },
  teamLogoFallback: { width: "82px", height: "82px", borderRadius: "22px", display: "grid", placeItems: "center", background: "linear-gradient(135deg, rgba(22,163,74,0.18), rgba(9,16,11,0.96))", color: "#dcfce7", fontSize: "28px", fontWeight: 800, border: "1px solid rgba(74,222,128,0.18)" },
  teamName: { margin: 0, color: "#f2f8f3", fontSize: "26px", lineHeight: 1 },
  captainLabel: { margin: 0, color: "#8a998f", fontSize: "13px" },
  scoreBlock: { textAlign: "center" },
  matchMeta: { color: "#7ff0a0", fontSize: "12px", fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", marginBottom: "0.7rem" },
  bigScore: { margin: 0, color: "#f8fef9", fontSize: "72px", lineHeight: 1, letterSpacing: "-0.05em" },
  goalEvents: { marginTop: "1rem", display: "flex", flexDirection: "column", alignItems: "center", gap: "0.45rem" },
  goalEventsSide: { marginTop: "1rem", display: "flex", flexDirection: "column", alignItems: "center", gap: "0.45rem", minHeight: "1.5rem" },
  goalChip: { display: "inline-flex", alignItems: "baseline", justifyContent: "center", gap: "0.38rem", padding: "0 6px", color: "#ffffff", fontSize: "12px", fontWeight: 700, textShadow: "0 0 10px rgba(255,255,255,0.55), 0 0 18px rgba(134,239,172,0.28)" },
  goalMinute: { color: "#86efac", fontSize: "14px", fontWeight: 900, textShadow: "0 0 10px rgba(134,239,172,0.85), 0 0 20px rgba(134,239,172,0.35)" },
  goalMinuteAway: { color: "#67e8f9", fontSize: "14px", fontWeight: 900, textShadow: "0 0 10px rgba(103,232,249,0.85), 0 0 20px rgba(103,232,249,0.35)" },
  noGoals: { color: "#7c8b82", fontSize: "13px" },
  pitchLayout: { marginTop: "1rem", display: "grid", gridTemplateColumns: "minmax(0, 1fr) 360px", gap: "1rem", alignItems: "start" },
  pitchCard: { borderRadius: "24px", border: "1px solid rgba(255,255,255,0.08)", background: "rgba(9,16,11,0.92)", padding: "1rem" },
  pitchTeamBar: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem", marginBottom: "0.85rem", padding: "0 0.35rem" },
  pitchTeamName: { fontSize: "13px", fontWeight: 900, textTransform: "uppercase", letterSpacing: "0.12em", textShadow: "0 0 12px rgba(255,255,255,0.18)" },
  pitch: { position: "relative", height: "720px", borderRadius: "28px", border: "2px solid rgba(134,239,172,0.3)", background: "radial-gradient(circle at 50% 50%, rgba(22,101,52,0.45), rgba(5,12,8,0.96) 70%)", overflow: "hidden" },
  midLine: { position: "absolute", top: 0, bottom: 0, left: "50%", width: "2px", background: "rgba(255,255,255,0.15)" },
  midCircle: { position: "absolute", top: "50%", left: "50%", width: "160px", height: "160px", borderRadius: "50%", border: "2px solid rgba(255,255,255,0.14)", transform: "translate(-50%, -50%)" },
  boxLeft: { position: "absolute", left: 0, top: "24%", width: "16%", height: "52%", border: "2px solid rgba(255,255,255,0.12)", borderLeft: "none", borderRadius: "0 18px 18px 0" },
  boxRight: { position: "absolute", right: 0, top: "24%", width: "16%", height: "52%", border: "2px solid rgba(255,255,255,0.12)", borderRight: "none", borderRadius: "18px 0 0 18px" },
  pitchPlayer: { position: "absolute", transform: "translate(-50%, -50%)", width: "108px", border: "none", background: "transparent", padding: 0, display: "flex", flexDirection: "column", alignItems: "center", color: "#f2f8f3", cursor: "pointer", transition: "transform 180ms ease", zIndex: 2 },
  miniFutWrap: { width: "104px", display: "flex", flexDirection: "column", alignItems: "center", gap: "0.22rem" },
  miniFutCard: { width: "92px", aspectRatio: "540 / 820", position: "relative", isolation: "isolate", transform: "translateZ(0)" },
  miniFutBackground: { position: "absolute", inset: 0, zIndex: 0, backgroundImage: "url('/fut-card-rare-gold.png')", backgroundSize: "100% 100%", backgroundRepeat: "no-repeat" },
  miniFutRatingBox: { position: "absolute", zIndex: 2, top: "12%", left: "15%", display: "flex", flexDirection: "column", alignItems: "center", color: "#34230a", textShadow: "0 1px 0 rgba(255,255,255,0.24)" },
  miniFutRating: { fontSize: "18px", fontWeight: 900, lineHeight: 0.9, letterSpacing: "-0.05em" },
  miniFutPosition: { marginTop: "1px", fontSize: "8px", fontWeight: 900, letterSpacing: "0.06em" },
  miniFutPhotoWrap: { position: "absolute", zIndex: 1, top: "17%", left: "36%", width: "45%", height: "39%", display: "grid", placeItems: "end center", overflow: "hidden" },
  miniFutPhoto: { width: "100%", height: "100%", objectFit: "cover", objectPosition: "center top", borderRadius: "44% 44% 18% 18%", filter: "drop-shadow(0 4px 4px rgba(0,0,0,0.34))" },
  miniFutInitials: { width: "36px", height: "36px", borderRadius: "50%", display: "grid", placeItems: "center", background: "rgba(10,19,12,0.84)", color: "#f8edba", fontSize: "12px", fontWeight: 900 },
  miniFutName: { position: "absolute", zIndex: 3, left: "18%", right: "18%", top: "57%", textAlign: "center", color: "#34230a", fontSize: "7.5px", fontWeight: 900, textTransform: "uppercase", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" },
  miniFutStats: { position: "absolute", zIndex: 3, left: "17%", right: "17%", bottom: "16.5%", display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "1px", color: "#34230a", fontSize: "5.7px", fontWeight: 900, textAlign: "center", textTransform: "uppercase", lineHeight: 1, textShadow: "0 1px 0 rgba(255,255,255,0.22)" },
  miniFutStat: { minWidth: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "1px" },
  miniFutStatValue: { display: "block", fontSize: "6.7px", lineHeight: 0.95, letterSpacing: "-0.02em" },
  miniFutStatLabel: { display: "block", fontStyle: "normal", fontSize: "4.8px", lineHeight: 0.95, letterSpacing: "0.08em" },
  miniFutMatchStrip: { maxWidth: "108px", padding: "2px 7px", borderRadius: "999px", background: "rgba(5,12,8,0.82)", border: "1px solid rgba(255,255,255,0.08)", fontSize: "8px", fontWeight: 900, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", boxShadow: "0 8px 16px rgba(0,0,0,0.28)" },
  pitchAvatar: { width: "58px", height: "58px", borderRadius: "50%", objectFit: "cover", border: "1px solid rgba(74,222,128,0.26)", background: "rgba(4,10,6,0.36)" },
  pitchInitials: { width: "58px", height: "58px", borderRadius: "50%", display: "grid", placeItems: "center", background: "radial-gradient(circle, rgba(22,163,74,0.24), rgba(4,10,6,0.42))", color: "#dcfce7", fontSize: "16px", fontWeight: 800, border: "1px solid rgba(74,222,128,0.26)" },
  pitchName: { fontSize: "12px", fontWeight: 700, maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", textShadow: "0 0 10px rgba(0,0,0,0.65), 0 0 14px rgba(255,255,255,0.2)" },
  pitchRating: { fontSize: "12px", color: "#86efac", fontWeight: 800, textShadow: "0 0 10px rgba(134,239,172,0.35)" },
  subsGrid: { marginTop: "1rem", display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" },
  subsPanel: { borderRadius: "20px", border: "1px solid rgba(255,255,255,0.06)", background: "rgba(255,255,255,0.02)", padding: "1rem" },
  subsTitle: { margin: "0 0 0.85rem", color: "#86efac", fontSize: "12px", textTransform: "uppercase", letterSpacing: "0.12em", fontWeight: 700 },
  subsList: { display: "flex", flexDirection: "column", gap: "0.6rem" },
  subButton: { width: "100%", borderRadius: "16px", border: "1px solid rgba(255,255,255,0.08)", background: "rgba(4,10,6,0.7)", padding: "0.55rem", display: "flex", alignItems: "center", gap: "0.65rem", color: "#f2f8f3", cursor: "pointer" },
  subAvatar: { width: "34px", height: "34px", borderRadius: "50%", objectFit: "cover", border: "1px solid rgba(74,222,128,0.18)" },
  subInitials: { width: "34px", height: "34px", borderRadius: "50%", display: "grid", placeItems: "center", background: "rgba(22,163,74,0.15)", color: "#dcfce7", fontSize: "12px", fontWeight: 800 },
  subName: { flex: 1, textAlign: "left", fontSize: "13px", fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
  subRating: { fontSize: "13px", color: "#86efac" },
  statPanel: { position: "sticky", top: "112px", borderRadius: "24px", border: "1px solid rgba(255,255,255,0.08)", background: "rgba(9,16,11,0.92)", padding: "1.2rem" },
  statTitle: { margin: 0, color: "#f2f8f3", fontSize: "30px", lineHeight: 1.05 },
  selectedMeta: { marginTop: "0.75rem", color: "#9aa8a0", fontSize: "13px" },
  statRows: { marginTop: "1rem", display: "flex", flexDirection: "column", gap: "0.7rem", maxHeight: "680px", overflowY: "auto", paddingRight: "4px" },
  statRow: { display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid rgba(255,255,255,0.08)", padding: "0.7rem 0" },
  statLabel: { color: "#c8d3cb", fontSize: "14px" },
  statValue: { color: "#f8fef9", fontSize: "18px", fontWeight: 800 },
  emptySmall: { color: "#7c8b82", fontSize: "13px" },
};
