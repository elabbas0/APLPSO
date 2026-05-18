import { EmbedBuilder } from "discord.js";

const TURKEY_TIME_ZONE = "Europe/Istanbul";

function formatTurkishKickoff(dateValue) {
  return new Intl.DateTimeFormat("tr-TR", {
    timeZone: TURKEY_TIME_ZONE,
    weekday: "long",
    day: "2-digit",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(new Date(dateValue));
}

export function buildTransferEmbed(transfer) {
  const fromTeamName = transfer.fromTeam?.teamName ?? "Free Agent";
  const toTeamName = transfer.toTeam?.teamName ?? "Free Agent";

  const embed = new EmbedBuilder()
    .setColor(0x22c55e)
    .setTitle(`${transfer.playerName} moved`)
    .setDescription(`${fromTeamName} -> ${toTeamName}`)
    .addFields(
      { name: "PSO ID", value: transfer.playerPsoid || "N/A", inline: true },
      { name: "Date", value: formatTurkishKickoff(transfer.transferDate), inline: true },
      { name: "Notes", value: transfer.notes || "Standard move" }
    );

  if (transfer.fromTeam?.teamLogo) {
    embed.setAuthor({ name: `From ${fromTeamName}`, iconURL: transfer.fromTeam.teamLogo });
  } else {
    embed.setAuthor({ name: `From ${fromTeamName}` });
  }

  if (transfer.toTeam?.teamLogo) {
    embed.setThumbnail(transfer.toTeam.teamLogo);
  }

  if (!transfer.toTeam?.teamLogo && transfer.fromTeam?.teamLogo) {
    embed.setFooter({ text: `To ${toTeamName}`, iconURL: transfer.fromTeam.teamLogo });
  } else {
    embed.setFooter({ text: `To ${toTeamName}` });
  }

  return embed;
}

export function buildFixturesEmbed(fixtures) {
  if (!fixtures.length) {
    return [
      new EmbedBuilder()
        .setColor(0x38bdf8)
        .setTitle("Bu haftanin fiksturleri")
        .setDescription("Bu hafta icin planlanmis mac yok.")
        .setTimestamp(new Date())
    ];
  }

  return fixtures.slice(0, 8).map((fixture, index) => {
    const embed = new EmbedBuilder()
      .setColor(0x38bdf8)
      .setTitle(`${fixture.homeTeamName} vs ${fixture.awayTeamName}`)
      .setDescription(`Mac haftasi ${fixture.matchday}${fixture.isPostponed ? " • Ertelendi" : ""}`)
      .addFields(
        { name: "Saat", value: formatTurkishKickoff(fixture.matchDate), inline: true },
        { name: "Ev sahibi", value: fixture.homeTeamName, inline: true },
        { name: "Deplasman", value: fixture.awayTeamName, inline: true }
      );

    if (fixture.homeTeamLogo) {
      embed.setAuthor({
        name: index === 0 ? "Bu haftanin fiksturleri" : fixture.homeTeamName,
        iconURL: fixture.homeTeamLogo
      });
    } else if (index === 0) {
      embed.setAuthor({ name: "Bu haftanin fiksturleri" });
    }

    if (fixture.awayTeamLogo) {
      embed.setThumbnail(fixture.awayTeamLogo);
    }

    return embed;
  });
}

export function buildStandingsEmbed(divisionTable) {
  const embed = new EmbedBuilder()
    .setColor(0x22c55e)
    .setTitle(`${divisionTable.division} standings`)
    .setTimestamp(new Date());

  const lines = divisionTable.rows
    .slice(0, 12)
    .map((row, index) =>
      `**${index + 1}.** ${row.teamName} • ${row.points} pts • ${row.played}P • ${row.wins}-${row.draws}-${row.losses} • GD ${row.goalDifference >= 0 ? "+" : ""}${row.goalDifference}`);

  embed.setDescription(lines.join("\n") || "No standings data.");
  return embed;
}

export function buildLeaderboardEmbed(title, entries, accent) {
  const embed = new EmbedBuilder()
    .setColor(accent)
    .setTitle(title)
    .setTimestamp(new Date());

  embed.setDescription(
    entries.length
      ? entries.slice(0, 10).map((entry, index) =>
        `**${index + 1}.** ${entry.username} • ${entry.value} • ${entry.teamName ?? "Free agent"}`
      ).join("\n")
      : "No leaderboard data."
  );

  return embed;
}

export function buildUserEmbed(user) {
  const embed = new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle(user.username)
    .setDescription(`${user.psoid} • ${user.teamName ?? "Free agent"}`)
    .addFields(
      { name: "Division", value: user.division ?? "N/A", inline: true },
      { name: "Average rating", value: user.averageRating == null ? "N/A" : String(Math.round(user.averageRating)), inline: true },
      { name: "Matches", value: String(user.matchesPlayed), inline: true },
      { name: "Goals", value: String(user.goals), inline: true },
      { name: "Assists", value: String(user.assists), inline: true },
      { name: "Saves", value: String(user.saves), inline: true }
    );

  if (user.avatarURL) {
    embed.setThumbnail(user.avatarURL);
  }

  return embed;
}

export function buildTeamEmbed(team) {
  const embed = new EmbedBuilder()
    .setColor(0x22c55e)
    .setTitle(team.teamName)
    .setDescription(`${team.division} • Captain ${team.captainName}`)
    .addFields(
      { name: "Members", value: String(team.membersCount), inline: true },
      { name: "Points", value: String(team.points), inline: true },
      { name: "Record", value: `${team.wins}-${team.draws}-${team.losses}`, inline: true },
      { name: "Goals", value: `${team.goalsFor} / ${team.goalsAgainst}`, inline: true },
      { name: "Goal difference", value: `${team.goalDifference >= 0 ? "+" : ""}${team.goalDifference}`, inline: true },
      { name: "Captain PSO ID", value: team.captainPsoid || "N/A", inline: true }
    );

  if (team.teamLogo) {
    embed.setThumbnail(team.teamLogo);
  }

  return embed;
}

export function buildNextMatchEmbed(nextMatch) {
  return new EmbedBuilder()
    .setColor(0xf59e0b)
    .setTitle(`${nextMatch.username}'s next match`)
    .setDescription(`${nextMatch.teamName} vs ${nextMatch.opponentName}`)
    .addFields(
      { name: "Kickoff", value: formatTurkishKickoff(nextMatch.matchDate), inline: true },
      { name: "Matchday", value: String(nextMatch.matchday), inline: true },
      { name: "Side", value: nextMatch.isHomeTeam ? "Home" : "Away", inline: true }
    );
}

export function buildUpcomingMatchFeedEmbed(match) {
  const embed = new EmbedBuilder()
    .setColor(0x38bdf8)
    .setTitle(`${match.homeTeamName} vs ${match.awayTeamName}`)
    .setDescription(`Upcoming match • Matchday ${match.matchday}`)
    .addFields(
      { name: "Kickoff", value: formatTurkishKickoff(match.matchDate), inline: true }
    );

  if (match.homeTeamLogo) {
    embed.setAuthor({ name: match.homeTeamName, iconURL: match.homeTeamLogo });
  }

  if (match.awayTeamLogo) {
    embed.setThumbnail(match.awayTeamLogo);
  }

  return embed;
}

export function buildMatchResultFeedEmbed(match) {
  const homeScore = Number(match.homeScore ?? 0);
  const awayScore = Number(match.awayScore ?? 0);
  const homeWon = homeScore > awayScore;
  const awayWon = awayScore > homeScore;
  const winnerName = homeWon ? match.homeTeamName : awayWon ? match.awayTeamName : "Draw";
  const winnerLogo = homeWon ? match.homeTeamLogo : awayWon ? match.awayTeamLogo : (match.homeTeamLogo || match.awayTeamLogo || "");
  const isWinByLaw = String(match.resultMode || "").toLowerCase().includes("bylaw");
  const goalEvents = Array.isArray(match.goalEvents) ? match.goalEvents : [];

  const embed = new EmbedBuilder()
    .setColor(homeWon ? 0x22c55e : awayWon ? 0x3b82f6 : 0xf59e0b)
    .setTitle(`${match.homeTeamName} ${homeScore} - ${awayScore} ${match.awayTeamName}`)
    .setDescription(isWinByLaw ? `Win by law • ${winnerName}` : `Result recorded • ${winnerName}`);

  if (isWinByLaw) {
    embed.addFields({
      name: "Outcome",
      value: match.resultReason?.trim() ? `Win by law\n${match.resultReason.trim()}` : "Win by law",
      inline: false
    });
  } else {
    embed.addFields(
      {
        name: match.homeTeamName,
        value: goalEvents.filter((goalEvent) => goalEvent.isHomeTeam).map((goalEvent) => `${goalEvent.minute}' ${goalEvent.playerName}`).join("\n") || "-",
        inline: true
      },
      {
        name: match.awayTeamName,
        value: goalEvents.filter((goalEvent) => !goalEvent.isHomeTeam).map((goalEvent) => `${goalEvent.minute}' ${goalEvent.playerName}`).join("\n") || "-",
        inline: true
      }
    );
  }

  if (winnerLogo) {
    embed.setThumbnail(winnerLogo);
  }

  return embed;
}

export function buildMemberJoinEmbed({ member, inviter, inviteCode }) {
  const embed = new EmbedBuilder()
    .setColor(0x22c55e)
    .setTitle("Member joined")
    .addFields(
      { name: "User", value: `${member.user.tag} (${member.id})` },
      { name: "Invited by", value: inviter || "Unknown", inline: true },
      { name: "Invite code", value: inviteCode || "Unknown", inline: true }
    )
    .setTimestamp(new Date());

  if (member.user.displayAvatarURL) {
    embed.setThumbnail(member.user.displayAvatarURL({ size: 256 }));
  }

  return embed;
}

export function buildMemberLeaveEmbed(member) {
  const embed = new EmbedBuilder()
    .setColor(0xef4444)
    .setTitle("Member left")
    .addFields({
      name: "User",
      value: `${member.user.tag} (${member.id})`
    })
    .setTimestamp(new Date());

  if (member.user.displayAvatarURL) {
    embed.setThumbnail(member.user.displayAvatarURL({ size: 256 }));
  }

  return embed;
}
