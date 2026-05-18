import http from "node:http";
import {
  Client,
  GatewayIntentBits,
  PermissionFlagsBits,
  REST,
  Routes,
  SlashCommandBuilder
} from "discord.js";
import { config } from "./config.js";
import { readState, writeState } from "./state.js";
import { apiGet, apiPost, apiPut } from "./api.js";
import {
  buildFixturesEmbed,
  buildLeaderboardEmbed,
  buildMatchResultFeedEmbed,
  buildMemberJoinEmbed,
  buildMemberLeaveEmbed,
  buildNextMatchEmbed,
  buildStandingsEmbed,
  buildTeamEmbed,
  buildTransferEmbed,
  buildUpcomingMatchFeedEmbed,
  buildUserEmbed
} from "./embeds.js";

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers, GatewayIntentBits.GuildInvites]
});

const inviteCache = new Map();
const LEAGUE_TIME_ZONE = "Europe/Berlin";
const WEEKDAY_INDEX = {
  Mon: 0,
  Tue: 1,
  Wed: 2,
  Thu: 3,
  Fri: 4,
  Sat: 5,
  Sun: 6
};

const commands = [
  new SlashCommandBuilder()
    .setName("user")
    .setDescription("Show user information by username or PSO ID")
    .addStringOption(option =>
      option.setName("query")
        .setDescription("Username or PSO ID")
        .setRequired(true)),
  new SlashCommandBuilder()
    .setName("team")
    .setDescription("Show team information by team name")
    .addStringOption(option =>
      option.setName("query")
        .setDescription("Team name")
        .setRequired(true)),
  new SlashCommandBuilder()
    .setName("nextmatch")
    .setDescription("Show your next league match this week"),
  new SlashCommandBuilder()
    .setName("link")
    .setDescription("Link your Discord account to an existing league account")
    .addStringOption(option =>
      option.setName("psoid")
        .setDescription("Your PSO ID")
        .setRequired(true)
        .setMinLength(2)
        .setMaxLength(64)),
  new SlashCommandBuilder()
    .setName("photo")
    .setDescription("Upload the photo used on your FUT-style league card")
    .addAttachmentOption(option =>
      option.setName("image")
        .setDescription("PNG, JPG, WEBP, or GIF image under 5 MB")
        .setRequired(true)),
  new SlashCommandBuilder()
    .setName("register")
    .setDescription("Create your league account from Discord")
    .addStringOption(option =>
      option.setName("username")
        .setDescription("League username")
        .setRequired(true)
        .setMinLength(3)
        .setMaxLength(32))
    .addStringOption(option =>
      option.setName("psoid")
        .setDescription("Your PSO ID")
        .setRequired(true)
        .setMinLength(2)
        .setMaxLength(64))
    .addStringOption(option =>
      option.setName("password")
        .setDescription("League account password")
        .setRequired(true)
        .setMinLength(6)
        .setMaxLength(128)),
  new SlashCommandBuilder()
    .setName("syncpanels")
    .setDescription("Force refresh standings, leaderboards, and fixtures")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  new SlashCommandBuilder()
    .setName("teamroleset")
    .setDescription("Link a league team to a Discord role")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addStringOption(option =>
      option.setName("team")
        .setDescription("Team name")
        .setRequired(true))
    .addRoleOption(option =>
      option.setName("role")
        .setDescription("Discord role for this team")
        .setRequired(true)),
  new SlashCommandBuilder()
    .setName("linkexternal")
    .setDescription("Admin: link a Discord member to a league account")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addUserOption(option =>
      option.setName("member")
        .setDescription("Discord user to link")
        .setRequired(true))
    .addStringOption(option =>
      option.setName("psoid")
        .setDescription("League PSO ID")
        .setRequired(true)
        .setMinLength(2)
        .setMaxLength(64)),
  new SlashCommandBuilder()
    .setName("matchlineup")
    .setDescription("Submit your team's starting six within 30 minutes before kickoff")
    .addStringOption(option =>
      option.setName("rw")
        .setDescription("RW player name or regex")
        .setRequired(true))
    .addStringOption(option =>
      option.setName("lb")
        .setDescription("LB player name or regex")
        .setRequired(true))
    .addStringOption(option =>
      option.setName("cm")
        .setDescription("CM player name or regex")
        .setRequired(true))
    .addStringOption(option =>
      option.setName("lw")
        .setDescription("LW player name or regex")
        .setRequired(true))
    .addStringOption(option =>
      option.setName("rb")
        .setDescription("RB player name or regex")
        .setRequired(true))
    .addStringOption(option =>
      option.setName("gk")
        .setDescription("GK player name or regex")
        .setRequired(true))
    .addStringOption(option =>
      option.setName("sub1")
        .setDescription("SUB1 player name or regex")
        .setRequired(false))
    .addStringOption(option =>
      option.setName("sub2")
        .setDescription("SUB2 player name or regex")
        .setRequired(false))
    .addStringOption(option =>
      option.setName("sub3")
        .setDescription("SUB3 player name or regex")
        .setRequired(false)),
  new SlashCommandBuilder()
    .setName("adminmatchlineup")
    .setDescription("Admin: override a team's lineup for a specific match")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addIntegerOption(option =>
      option.setName("match")
        .setDescription("Match ID")
        .setRequired(true))
    .addStringOption(option =>
      option.setName("team")
        .setDescription("Home or away team name / regex")
        .setRequired(true))
    .addStringOption(option =>
      option.setName("rw")
        .setDescription("RW player name or regex")
        .setRequired(true))
    .addStringOption(option =>
      option.setName("lb")
        .setDescription("LB player name or regex")
        .setRequired(true))
    .addStringOption(option =>
      option.setName("cm")
        .setDescription("CM player name or regex")
        .setRequired(true))
    .addStringOption(option =>
      option.setName("lw")
        .setDescription("LW player name or regex")
        .setRequired(true))
    .addStringOption(option =>
      option.setName("rb")
        .setDescription("RB player name or regex")
        .setRequired(true))
    .addStringOption(option =>
      option.setName("gk")
        .setDescription("GK player name or regex")
        .setRequired(true))
    .addStringOption(option =>
      option.setName("sub1")
        .setDescription("SUB1 player name or regex")
        .setRequired(false))
    .addStringOption(option =>
      option.setName("sub2")
        .setDescription("SUB2 player name or regex")
        .setRequired(false))
    .addStringOption(option =>
      option.setName("sub3")
        .setDescription("SUB3 player name or regex")
        .setRequired(false)),
  new SlashCommandBuilder()
    .setName("matchresult")
    .setDescription("Admin: set a match result from Discord")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addIntegerOption(option =>
      option.setName("match")
        .setDescription("Match ID")
        .setRequired(true))
    .addStringOption(option =>
      option.setName("outcome")
        .setDescription("Result mode")
        .setRequired(true)
        .addChoices(
          { name: "Played result", value: "played" },
          { name: "Home win by law", value: "home_win_by_law" },
          { name: "Away win by law", value: "away_win_by_law" }
        ))
    .addIntegerOption(option =>
      option.setName("home")
        .setDescription("Home score")
        .setRequired(false))
    .addIntegerOption(option =>
      option.setName("away")
        .setDescription("Away score")
        .setRequired(false))
    .addStringOption(option =>
      option.setName("reason")
        .setDescription("Short reason/note")
        .setRequired(false))
].map(command => command.toJSON());

async function registerCommands() {
  const rest = new REST({ version: "10" }).setToken(config.token);
  if (config.guildId) {
    await rest.put(Routes.applicationGuildCommands(config.clientId, config.guildId), { body: commands });
  } else {
    await rest.put(Routes.applicationCommands(config.clientId), { body: commands });
  }
}

async function logDebug(message) {
  const channelId = config.channels.devLog;
  if (!channelId) {
    console.log(`[dev-log] ${message}`);
    return;
  }

  const channel = await client.channels.fetch(channelId).catch(() => null);
  if (!channel?.isTextBased()) {
    console.log(`[dev-log] ${message}`);
    return;
  }

  await channel.send({ content: `\`${formatTurkishDebugTime(new Date())}\` ${message}` }).catch(() => {
    console.log(`[dev-log] ${message}`);
  });
}

async function getMemberLogChannel() {
  const channelId = config.channels.memberLog;
  if (!channelId) {
    return null;
  }

  const channel = await client.channels.fetch(channelId).catch(() => null);
  return channel?.isTextBased() ? channel : null;
}

async function snapshotGuildInvites(guild) {
  const invites = await guild.invites.fetch().catch(() => null);
  if (!invites) {
    return new Map();
  }

  return new Map(
    invites.map((invite) => [
      invite.code,
      {
        uses: invite.uses ?? 0,
        inviterTag: invite.inviter?.tag ?? "Unknown",
        inviterId: invite.inviter?.id ?? null
      }
    ])
  );
}

async function seedInviteCache() {
  for (const guild of client.guilds.cache.values()) {
    inviteCache.set(guild.id, await snapshotGuildInvites(guild));
  }
}

function resolveUsedInvite(previousInvites, currentInvites) {
  for (const [code, currentInvite] of currentInvites.entries()) {
    const previousInvite = previousInvites.get(code);
    if ((currentInvite.uses ?? 0) > (previousInvite?.uses ?? 0)) {
      return { code, ...currentInvite };
    }
  }

  return null;
}

function getZonedCalendarStamp(date, timeZone) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(date);

  const lookup = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return {
    year: Number(lookup.year),
    month: Number(lookup.month),
    day: Number(lookup.day),
    weekdayIndex: WEEKDAY_INDEX[lookup.weekday] ?? 0
  };
}

function getWeekKey(date, timeZone = LEAGUE_TIME_ZONE) {
  const stamp = getZonedCalendarStamp(date, timeZone);
  const zonedDate = new Date(Date.UTC(stamp.year, stamp.month - 1, stamp.day));
  zonedDate.setUTCDate(zonedDate.getUTCDate() - stamp.weekdayIndex);
  return zonedDate.toISOString().slice(0, 10);
}

function filterFixturesForCurrentWeek(fixtures, timeZone = LEAGUE_TIME_ZONE) {
  const orderedFixtures = [...(fixtures ?? [])].sort((left, right) => new Date(left.matchDate) - new Date(right.matchDate));
  if (orderedFixtures.length === 0) {
    return [];
  }

  const targetWeekKey = getWeekKey(new Date(orderedFixtures[0].matchDate), timeZone);
  return orderedFixtures.filter((fixture) => getWeekKey(new Date(fixture.matchDate), timeZone) === targetWeekKey);
}

function formatTurkishKickoff(dateValue) {
  return new Intl.DateTimeFormat("tr-TR", {
    timeZone: "Europe/Istanbul",
    weekday: "long",
    day: "2-digit",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(new Date(dateValue));
}

function formatTurkishDebugTime(dateValue) {
  return new Intl.DateTimeFormat("tr-TR", {
    timeZone: "Europe/Istanbul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false
  }).format(new Date(dateValue));
}

function getPrimaryGuild() {
  if (config.guildId) {
    return client.guilds.cache.get(config.guildId) ?? null;
  }

  return client.guilds.cache.first() ?? null;
}

function roleMentionOrName(roleId, teamName) {
  return roleId ? `<@&${roleId}>` : `**${teamName}**`;
}

async function syncMemberTeamRole(guild, discordUserId) {
  if (!guild || !discordUserId) {
    return { warning: "Guild or Discord user ID was missing." };
  }

  try {
    const roleSync = await apiGet(`/api/bot/users/role-sync?discordUserId=${encodeURIComponent(discordUserId)}`);
    const member = await guild.members.fetch(discordUserId).catch(() => null);
    if (!member) {
      return { roleSync, warning: "Discord member was not found in this server." };
    }

    const allTeamRoleIds = (roleSync.allTeamRoleIds ?? []).filter(Boolean);
    const teamRoleId = roleSync.teamRoleId || null;
    const rolesToRemove = allTeamRoleIds.filter(roleId => roleId !== teamRoleId && member.roles.cache.has(roleId));

    if (rolesToRemove.length > 0) {
      await member.roles.remove(rolesToRemove, "APL team transfer role sync");
    }

    if (teamRoleId && !member.roles.cache.has(teamRoleId)) {
      await member.roles.add(teamRoleId, "APL team transfer role sync");
    }

    return { roleSync };
  } catch (error) {
    await logDebug(`Role sync failed for ${discordUserId}: ${error.message}`);
    return { warning: error.message };
  }
}

async function syncMatchPings() {
  const targetChannelId = config.channels.lineupNotice || config.channels.fixtures;
  if (!targetChannelId) {
    return;
  }

  const channel = await client.channels.fetch(targetChannelId).catch(() => null);
  if (!channel?.isTextBased()) {
    return;
  }

  const fixtures = await apiGet("/api/bot/fixtures?days=2");
  const now = Date.now();
  const state = readState();
  const matchPings = state.matchPings ?? {};

  for (const fixture of fixtures ?? []) {
    const kickoff = new Date(fixture.matchDate).getTime();
    const minutesUntilKickoff = Math.round((kickoff - now) / 60000);
    if (minutesUntilKickoff < 0 || minutesUntilKickoff > 30 || matchPings[fixture.id]) {
      continue;
    }

    const home = roleMentionOrName(fixture.homeTeamRoleId, fixture.homeTeamName);
    const away = roleMentionOrName(fixture.awayTeamRoleId, fixture.awayTeamName);
    const embed = {
      color: 0xf59e0b,
      title: "Match starts in 30 minutes",
      description: `**${fixture.homeTeamName} vs ${fixture.awayTeamName}**`,
      fields: [
        { name: "Match ID", value: String(fixture.id), inline: true },
        { name: "Kickoff", value: formatTurkishKickoff(fixture.matchDate), inline: true },
        { name: "Lineup call", value: "Both teams: send your starting six now with `/matchlineup` or use the website lineup panel.", inline: false }
      ]
    };
    const logo = fixture.homeTeamLogo || fixture.awayTeamLogo;
    if (logo) {
      embed.thumbnail = { url: logo };
    }

    await channel.send({
      content: `${home} ${away}`,
      allowedMentions: { roles: [fixture.homeTeamRoleId, fixture.awayTeamRoleId].filter(Boolean) },
      embeds: [embed]
    });

    matchPings[fixture.id] = new Date().toISOString();
  }

  state.matchPings = matchPings;
  writeState(state);
}

function startIngressServer() {
  const host = config.ingress?.host ?? "127.0.0.1";
  const port = Number(config.ingress?.port ?? 4010);

  const server = http.createServer(async (req, res) => {
    try {
      if (req.method !== "POST" || req.url !== "/events/signup") {
        res.writeHead(404);
        res.end();
        return;
      }

      if (req.headers["x-bot-key"] !== config.apiKey) {
        res.writeHead(401);
        res.end("Unauthorized");
        return;
      }

      const chunks = [];
      for await (const chunk of req) {
        chunks.push(chunk);
      }

      const body = chunks.length > 0 ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {};
      const username = body.username || "Unknown user";
      const psoid = body.psoid || "N/A";
      const ipAddress = body.ipAddress || "unknown";
      const userId = body.userId ?? "unknown";

      await logDebug(`New signup: ${username} (PSO ID: ${psoid}, User ID: ${userId}, IP: ${ipAddress})`);

      res.writeHead(204);
      res.end();
    } catch (error) {
      console.error(error);
      await logDebug(`Signup ingress failed: ${error.message}`);
      res.writeHead(500);
      res.end("Internal Server Error");
    }
  });

  server.listen(port, host, () => {
    console.log(`Bot ingress listening on http://${host}:${port}`);
  });

  server.on("error", (error) => {
    console.error(error);
    logDebug(`Bot ingress server failed: ${error.message}`).catch(() => null);
  });
}

async function upsertManagedMessage(channelId, stateKey, payload) {
  if (!channelId) return;

  const channel = await client.channels.fetch(channelId);
  if (!channel?.isTextBased()) return;

  const state = readState();
  const managedMessages = state.managedMessages ?? {};
  const existingId = managedMessages[stateKey];

  if (existingId) {
    const existing = await channel.messages.fetch(existingId).catch(() => null);
    if (existing) {
      await existing.edit(payload);
      return;
    }
  }

  const created = await channel.send(payload);
  state.managedMessages = { ...managedMessages, [stateKey]: created.id };
  writeState(state);
}

async function syncTransfers() {
  const state = readState();
  const transfers = await apiGet(`/api/bot/transfers?afterId=${state.lastSeenTransferId ?? 0}`);
  if (!Array.isArray(transfers) || transfers.length === 0 || !config.channels.transferLog) {
    return;
  }

  const channel = await client.channels.fetch(config.channels.transferLog);
  if (!channel?.isTextBased()) return;

  const guild = getPrimaryGuild();
  for (const transfer of transfers) {
    await channel.send({ embeds: [buildTransferEmbed(transfer)] });
    if (transfer.playerDiscordId) {
      await syncMemberTeamRole(guild, transfer.playerDiscordId);
    }
    state.lastSeenTransferId = Math.max(state.lastSeenTransferId ?? 0, transfer.id);
  }

  writeState(state);
}

async function syncMatchResultsFeed() {
  const channelId = config.channels.matchResults;
  if (!channelId) {
    return;
  }

  const channel = await client.channels.fetch(channelId).catch(() => null);
  if (!channel?.isTextBased()) {
    return;
  }

  const matches = await apiGet("/api/bot/matches/feed?daysPast=2&daysAhead=7");
  const state = readState();
  const postedResultMatchIds = state.postedResultMatchIds ?? {};

  for (const match of matches ?? []) {
    const isFinished = Number(match.status) === 2 && match.homeScore != null && match.awayScore != null;

    if (isFinished && !postedResultMatchIds[match.id]) {
      await channel.send({ embeds: [buildMatchResultFeedEmbed(match)] });
      postedResultMatchIds[match.id] = new Date().toISOString();
    }
  }

  state.postedResultMatchIds = postedResultMatchIds;
  writeState(state);
}

async function syncPanels() {
  const [fixtures, standings] = await Promise.all([
    apiGet("/api/bot/fixtures?days=14"),
    apiGet("/api/bot/standings")
  ]);
  const weeklyFixtures = filterFixturesForCurrentWeek(fixtures);

  const premierTable = standings?.tables?.[0];
  await Promise.all([
    upsertManagedMessage(config.channels.fixtures, "fixtures", { embeds: buildFixturesEmbed(weeklyFixtures) }),
    premierTable ? upsertManagedMessage(config.channels.standings, "standings", { embeds: [buildStandingsEmbed(premierTable)] }) : Promise.resolve(),
    upsertManagedMessage(config.channels.topScorers, "topScorers", { embeds: [buildLeaderboardEmbed("Top scorers", standings?.leaderboards?.mostGoals ?? [], 0x22c55e)] }),
    upsertManagedMessage(config.channels.topAssists, "topAssists", { embeds: [buildLeaderboardEmbed("Top assists", standings?.leaderboards?.mostAssists ?? [], 0x38bdf8)] }),
    upsertManagedMessage(config.channels.topSaves, "topSaves", { embeds: [buildLeaderboardEmbed("Top saves", standings?.leaderboards?.mostSaves ?? [], 0xf59e0b)] })
  ]);
}

function isConfigAdmin(interaction) {
  if (!config.adminRoleIds?.length) {
    return interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild) ?? false;
  }

  const memberRoles = interaction.member?.roles;
  const ids = Array.isArray(memberRoles) ? memberRoles : Array.from(memberRoles?.cache?.keys?.() ?? []);
  return config.adminRoleIds.some(roleId => ids.includes(roleId));
}

client.on("interactionCreate", async (interaction) => {
  if (!interaction.isChatInputCommand()) return;

  try {
    if (interaction.commandName === "user") {
      await interaction.deferReply();
      const query = interaction.options.getString("query", true);
      const user = await apiGet(`/api/bot/users/search?query=${encodeURIComponent(query)}`);
      await interaction.editReply({ embeds: [buildUserEmbed(user)] });
      return;
    }

    if (interaction.commandName === "team") {
      await interaction.deferReply();
      const query = interaction.options.getString("query", true);
      const team = await apiGet(`/api/bot/teams/search?query=${encodeURIComponent(query)}`);
      await interaction.editReply({ embeds: [buildTeamEmbed(team)] });
      return;
    }

    if (interaction.commandName === "nextmatch") {
      await interaction.deferReply({ ephemeral: true });
      const nextMatch = await apiGet(`/api/bot/next-match?discordUserId=${encodeURIComponent(interaction.user.id)}`);
      await interaction.editReply({ embeds: [buildNextMatchEmbed(nextMatch)] });
      return;
    }

    if (interaction.commandName === "link") {
      await interaction.deferReply({ ephemeral: true });
      const psoid = interaction.options.getString("psoid", true).trim();
      const avatarUrl = interaction.user.displayAvatarURL({
        extension: "png",
        size: 256
      });

      const result = await apiPost("/api/bot/users/link", {
        psoid,
        discordUserId: interaction.user.id,
        discordUsername: interaction.user.globalName || interaction.user.username,
        discordAvatarUrl: avatarUrl
      });

      const syncResult = await syncMemberTeamRole(interaction.guild ?? getPrimaryGuild(), interaction.user.id);
      const roleLine = syncResult.warning ? ` Role sync warning: ${syncResult.warning}` : "";
      await interaction.editReply(
        `Linked Discord to **${result.username}** (${result.psoid}).${result.teamName ? ` Team role synced for **${result.teamName}**.` : " You are currently a free agent."}${roleLine}`
      );
      return;
    }

    if (interaction.commandName === "register") {
      await interaction.deferReply({ ephemeral: true });

      const username = interaction.options.getString("username", true).trim();
      const psoid = interaction.options.getString("psoid", true).trim();
      const password = interaction.options.getString("password", true);

      const avatarUrl = interaction.user.displayAvatarURL({
        extension: "png",
        size: 256
      });

      const result = await apiPost("/api/users/register", {
        username,
        psoid,
        password,
        discordUserId: interaction.user.id,
        discordUsername: interaction.user.globalName || interaction.user.username,
        discordAvatarUrl: avatarUrl
      });

      await interaction.editReply(
        `${result?.message ?? "User registered successfully."} Your Discord account is now linked to **${username}**.`
      );
      return;
    }

    if (interaction.commandName === "photo") {
      await interaction.deferReply({ ephemeral: true });
      const image = interaction.options.getAttachment("image", true);
      const supportedType = image.contentType?.startsWith("image/")
        || /\.(png|jpe?g|webp|gif)$/i.test(image.name ?? "");

      if (!supportedType) {
        await interaction.editReply("Upload a real image file: PNG, JPG, WEBP, or GIF.");
        return;
      }

      if ((image.size ?? 0) > 5 * 1024 * 1024) {
        await interaction.editReply("That image is too big. Keep card photos under 5 MB.");
        return;
      }

      const imageResponse = await fetch(image.url);
      if (!imageResponse.ok) {
        throw new Error(`Could not download uploaded image: ${imageResponse.status} ${imageResponse.statusText}`);
      }

      const contentType = imageResponse.headers.get("content-type") || image.contentType || "";
      const imageBuffer = Buffer.from(await imageResponse.arrayBuffer());
      const result = await apiPut("/api/bot/users/photo", {
        discordUserId: interaction.user.id,
        cardImageBase64: imageBuffer.toString("base64"),
        fileName: image.name ?? "card-photo",
        contentType
      });

      await interaction.editReply(
        `Card photo uploaded for **${result.username}** (${result.psoid}). This only affects the FIFA-style card, not your profile picture.`
      );
      return;
    }

    if (interaction.commandName === "teamroleset") {
      if (!isConfigAdmin(interaction)) {
        await interaction.reply({ content: "You do not have permission to run this command.", ephemeral: true });
        return;
      }

      await interaction.deferReply({ ephemeral: true });
      const team = interaction.options.getString("team", true);
      const role = interaction.options.getRole("role", true);
      const result = await apiPost("/api/bot/team-role", {
        teamName: team,
        roleId: role.id
      });

      await interaction.editReply(`Linked **${result.teamName}** to ${role}.`);
      return;
    }

    if (interaction.commandName === "linkexternal") {
      if (!isConfigAdmin(interaction)) {
        await interaction.reply({ content: "You do not have permission to run this command.", ephemeral: true });
        return;
      }

      await interaction.deferReply({ ephemeral: true });
      const memberUser = interaction.options.getUser("member", true);
      const psoid = interaction.options.getString("psoid", true).trim();
      const avatarUrl = memberUser.displayAvatarURL({
        extension: "png",
        size: 256
      });

      const result = await apiPost("/api/bot/users/link", {
        psoid,
        discordUserId: memberUser.id,
        discordUsername: memberUser.globalName || memberUser.username,
        discordAvatarUrl: avatarUrl
      });

      const syncResult = await syncMemberTeamRole(interaction.guild ?? getPrimaryGuild(), memberUser.id);
      const roleLine = syncResult.warning ? ` Role sync warning: ${syncResult.warning}` : "";
      await interaction.editReply(
        `Linked ${memberUser} to **${result.username}** (${result.psoid}).${result.teamName ? ` Team role synced for **${result.teamName}**.` : " They are currently a free agent."}${roleLine}`
      );
      return;
    }

    if (interaction.commandName === "matchlineup") {
      await interaction.deferReply({ ephemeral: true });
      const nextMatch = await apiGet(`/api/bot/next-match?discordUserId=${encodeURIComponent(interaction.user.id)}`);
      const starters = ["rw", "lb", "cm", "lw", "rb", "gk"].map(position => ({
        position,
        playerQuery: interaction.options.getString(position, true).trim()
      }));
      const subs = ["sub1", "sub2", "sub3"]
        .map(position => {
          const playerQuery = interaction.options.getString(position, false)?.trim();
          if (!playerQuery) {
            return null;
          }

          return {
            position: position.toUpperCase(),
            playerQuery
          };
        })
        .filter(Boolean);

      const result = await apiPut(`/api/bot/matches/${nextMatch.matchId}/lineup`, {
        discordUserId: interaction.user.id,
        starters,
        subs
      });

      const starterLines = result.starters.map(player => `**${player.position.toUpperCase()}**: ${player.username} (${player.psoid})`);
      const subLines = result.subs.length > 0
        ? result.subs.map(player => `**${player.position.toUpperCase()}**: ${player.username} (${player.psoid})`)
        : ["**Subs:** none set"];

      await interaction.editReply(
        `Lineup saved for **${result.teamName}** in match #${result.matchId} against **${nextMatch.opponentName}**.\n${starterLines.join("\n")}\n${subLines.join("\n")}`
      );
      return;
    }

    if (interaction.commandName === "adminmatchlineup") {
      if (!isConfigAdmin(interaction)) {
        await interaction.reply({ content: "You do not have permission to run this command.", ephemeral: true });
        return;
      }

      await interaction.deferReply({ ephemeral: true });
      const matchId = interaction.options.getInteger("match", true);
      const teamQuery = interaction.options.getString("team", true).trim();
      const starters = ["rw", "lb", "cm", "lw", "rb", "gk"].map(position => ({
        position,
        playerQuery: interaction.options.getString(position, true).trim()
      }));
      const subs = ["sub1", "sub2", "sub3"]
        .map(position => {
          const playerQuery = interaction.options.getString(position, false)?.trim();
          if (!playerQuery) {
            return null;
          }

          return {
            position: position.toUpperCase(),
            playerQuery
          };
        })
        .filter(Boolean);

      const result = await apiPut(`/api/bot/matches/${matchId}/lineup/admin`, {
        discordUserId: interaction.user.id,
        teamQuery,
        starters,
        subs
      });

      const starterLines = result.starters.map(player => `**${player.position.toUpperCase()}**: ${player.username} (${player.psoid})`);
      const subLines = result.subs.length > 0
        ? result.subs.map(player => `**${player.position.toUpperCase()}**: ${player.username} (${player.psoid})`)
        : ["**Subs:** none set"];

      await interaction.editReply(
        `Admin lineup override saved for **${result.teamName}** in match #${result.matchId}.\n${starterLines.join("\n")}\n${subLines.join("\n")}`
      );
      return;
    }

    if (interaction.commandName === "matchresult") {
      if (!isConfigAdmin(interaction)) {
        await interaction.reply({ content: "You do not have permission to run this command.", ephemeral: true });
        return;
      }

      await interaction.deferReply({ ephemeral: true });
      const matchId = interaction.options.getInteger("match", true);
      const outcome = interaction.options.getString("outcome", true);
      const homeScore = interaction.options.getInteger("home");
      const awayScore = interaction.options.getInteger("away");
      const reason = interaction.options.getString("reason") ?? "";

      const result = await apiPost(`/api/bot/matches/${matchId}/result`, {
        discordUserId: interaction.user.id,
        outcome,
        reason,
        homeScore,
        awayScore
      });

      await interaction.editReply(
        `Result saved for **${result.homeTeamName} vs ${result.awayTeamName}**.\nScore: **${result.homeScore}-${result.awayScore}**\nMode: **${result.outcome}**${result.reason ? `\nReason: ${result.reason}` : ""}`
      );
      return;
    }

    if (interaction.commandName === "syncpanels") {
      if (!isConfigAdmin(interaction)) {
        await interaction.reply({ content: "You do not have permission to run this command.", ephemeral: true });
        return;
      }

      await interaction.deferReply({ ephemeral: true });
      await syncPanels();
      await interaction.editReply("Panels refreshed.");
    }
  } catch (error) {
    await logDebug(`Command ${interaction.commandName} failed: ${error.message}`);
    const method = interaction.deferred || interaction.replied ? "editReply" : "reply";
    await interaction[method]({ content: `Command failed: ${error.message}`, ephemeral: true }).catch(() => null);
  }
});

client.on("inviteCreate", async (invite) => {
  const guildCache = inviteCache.get(invite.guild.id) ?? new Map();
  guildCache.set(invite.code, {
    uses: invite.uses ?? 0,
    inviterTag: invite.inviter?.tag ?? "Unknown",
    inviterId: invite.inviter?.id ?? null
  });
  inviteCache.set(invite.guild.id, guildCache);
});

client.on("inviteDelete", async (invite) => {
  const guildCache = inviteCache.get(invite.guild.id);
  guildCache?.delete(invite.code);
});

client.on("guildMemberAdd", async (member) => {
  const channel = await getMemberLogChannel();
  if (!channel) {
    return;
  }

  const previousInvites = inviteCache.get(member.guild.id) ?? new Map();
  const currentInvites = await snapshotGuildInvites(member.guild);
  inviteCache.set(member.guild.id, currentInvites);

  const usedInvite = resolveUsedInvite(previousInvites, currentInvites);
  const inviter = usedInvite?.inviterId
    ? `${usedInvite.inviterTag} (${usedInvite.inviterId})`
    : (usedInvite?.inviterTag ?? "Unknown");

  await channel.send({
    embeds: [
      buildMemberJoinEmbed({
        member,
        inviter,
        inviteCode: usedInvite?.code ?? "Unknown"
      })
    ]
  }).catch(async (error) => {
    await logDebug(`Member join log failed: ${error.message}`);
  });
});

client.on("guildMemberRemove", async (member) => {
  const channel = await getMemberLogChannel();
  if (!channel) {
    return;
  }

  await channel.send({
    embeds: [buildMemberLeaveEmbed(member)]
  }).catch(async (error) => {
    await logDebug(`Member leave log failed: ${error.message}`);
  });
});

client.once("ready", async () => {
  await logDebug(`Bot ready as ${client.user.tag}`);

  try {
    if (!config.channels.memberLog) {
      await logDebug("Member log channel is not configured. Join/leave logs are disabled until channels.memberLog is set.");
    }
    await seedInviteCache();
    await registerCommands();
    await syncPanels();
    await syncTransfers();
    await syncMatchPings();
    await syncMatchResultsFeed();
  } catch (error) {
    await logDebug(`Startup sync failed: ${error.message}`);
  }

  setInterval(() => {
    syncTransfers().catch((error) => logDebug(`Transfer sync failed: ${error.message}`));
  }, config.polling?.transfersMs ?? 30000);

  setInterval(() => {
    syncPanels().catch((error) => logDebug(`Panel sync failed: ${error.message}`));
  }, config.polling?.panelsMs ?? 172800000);

  setInterval(() => {
    syncPanels().catch((error) => logDebug(`Fixture sync failed: ${error.message}`));
  }, config.polling?.fixturesMs ?? 1800000);

  setInterval(() => {
    syncMatchPings().catch((error) => logDebug(`Match ping sync failed: ${error.message}`));
  }, config.polling?.matchPingsMs ?? 60000);

  setInterval(() => {
    syncMatchResultsFeed().catch((error) => logDebug(`Match results feed sync failed: ${error.message}`));
  }, config.polling?.resultsFeedMs ?? 60000);
});

startIngressServer();

client.login(config.token).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});



