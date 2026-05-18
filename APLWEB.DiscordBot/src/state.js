import fs from "node:fs";
import path from "node:path";

const dataDir = path.resolve(process.cwd(), "data");
const statePath = path.join(dataDir, "state.json");

function ensureStateFile() {
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  if (!fs.existsSync(statePath)) {
    fs.writeFileSync(statePath, JSON.stringify({
      lastSeenTransferId: 0,
      managedMessages: {},
      postedUpcomingMatchIds: {},
      postedResultMatchIds: {}
    }, null, 2));
  }
}

export function readState() {
  ensureStateFile();
  return JSON.parse(fs.readFileSync(statePath, "utf8"));
}

export function writeState(nextState) {
  ensureStateFile();
  fs.writeFileSync(statePath, JSON.stringify(nextState, null, 2));
}
