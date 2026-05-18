import fs from "node:fs";
import path from "node:path";

loadDotEnv(path.resolve(process.cwd(), ".env"));

function loadDotEnv(envPath) {
  if (!fs.existsSync(envPath)) {
    return;
  }

  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) {
      continue;
    }

    const separatorIndex = line.indexOf("=");
    if (separatorIndex <= 0) {
      continue;
    }

    const key = line.slice(0, separatorIndex).trim();
    if (!key || process.env[key]) {
      continue;
    }

    let value = line.slice(separatorIndex + 1).trim();
    if (
      value.length >= 2 &&
      ((value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'")))
    ) {
      value = value.slice(1, -1);
    }

    process.env[key] = value;
  }
}

function required(name) {
  const value = (process.env[name] ?? "").trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }

  return value;
}

function optional(name, fallback = "") {
  return (process.env[name] ?? fallback).trim();
}

export const config = {
  token: required("DISCORD_BOT_TOKEN"),
  clientId: required("DISCORD_CLIENT_ID"),
  guildId: optional("DISCORD_GUILD_ID"),
  apiBaseUrl: required("BOT_API_BASE_URL"),
  apiKey: required("BOT_API_KEY"),
  channels: {
    transferLog: optional("BOT_CHANNEL_TRANSFER_LOG"),
    fixtures: optional("BOT_CHANNEL_FIXTURES"),
    standings: optional("BOT_CHANNEL_STANDINGS"),
    topScorer: optional("BOT_CHANNEL_TOP_SCORER"),
    topAssists: optional("BOT_CHANNEL_TOP_ASSISTS"),
    topSaves: optional("BOT_CHANNEL_TOP_SAVES"),
    devLog: optional("BOT_CHANNEL_DEV_LOG"),
    matchResults: optional("BOT_CHANNEL_MATCH_RESULTS"),
    lineupNotice: optional("BOT_CHANNEL_LINEUP_NOTICE"),
    joinLeave: optional("BOT_CHANNEL_JOIN_LEAVE"),
  },
  ingress: {
    host: optional("BOT_INGRESS_HOST", "127.0.0.1"),
    port: Number.parseInt(optional("BOT_INGRESS_PORT", "4010"), 10) || 4010,
  },
};
