import { useEffect, useState } from "react";
import Aurora from "../components/Aurora";
import Navbar from "../components/Navbar";
import TeamMark from "../components/TeamMark";
import { formatTurkishDateTime } from "../lib/time";

function formatDate(dateStr) {
  return `${formatTurkishDateTime(dateStr, "en", { year: "numeric" })} TR`;
}

function TeamChip({ team, emphasize = false }) {
  const teamName = team?.teamName ?? "Free Agent";

  return (
    <span style={{ ...s.teamChip, ...(emphasize ? s.teamChipEmphasis : null) }}>
      {team?.teamLogo ? (
        <img src={team.teamLogo} alt={teamName} style={s.teamLogo} />
      ) : (
        <span style={s.teamLogoFallback}>
          {team ? (
            <TeamMark
              teamName={team.teamName}
              teamAbbreviation={team.teamAbbreviation}
              color="#dcfce7"
              maxFontSize={9}
              minFontSize={6}
            />
          ) : (
            "FA"
          )}
        </span>
      )}
      <span style={emphasize ? s.teamTo : s.team}>{teamName}</span>
    </span>
  );
}

export default function TransferLog() {
  const [transfers, setTransfers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetch("/api/transfers")
      .then(async (res) => {
        if (!res.ok) throw new Error("Could not load transfers.");
        return res.json();
      })
      .then(setTransfers)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div style={s.root}>
      <Aurora />
      <Navbar />
      <main style={s.main}>
        <div style={s.header}>
          <h1 style={s.title}>Transfer Log</h1>
          <p style={s.sub}>Recorded player movement across the league.</p>
        </div>

        {error && <div style={s.error}>{error}</div>}

        {loading ? (
          <div style={s.empty}>Loading transfers...</div>
        ) : transfers.length === 0 ? (
          <div style={s.empty}>No transfers recorded yet.</div>
        ) : (
          <div style={s.list}>
            {transfers.map((transfer) => (
              <div key={transfer.id} style={s.card}>
                <div>
                  <p style={s.player}>{transfer.playerName}</p>
                  <p style={s.meta}>PSO ID: {transfer.playerPsoid}</p>
                </div>
                <div style={s.flow}>
                  <TeamChip team={transfer.fromTeam ?? null} />
                  <span style={s.arrow}>-&gt;</span>
                  <TeamChip team={transfer.toTeam ?? null} emphasize />
                </div>
                <div style={s.right}>
                  <p style={s.date}>{formatDate(transfer.transferDate)}</p>
                  <p style={s.note}>{transfer.notes || "Transfer logged"}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

const s = {
  root: { minHeight: "100vh", background: "#060a06", fontFamily: "'DM Sans', sans-serif", color: "#e5e7eb" },
  main: { position: "relative", zIndex: 1, maxWidth: "1100px", margin: "0 auto", padding: "120px 2rem 4rem" },
  header: { marginBottom: "2rem" },
  title: { fontSize: "clamp(28px,4vw,42px)", fontWeight: 700, margin: "0 0 8px", color: "#f9fafb" },
  sub: { margin: 0, color: "#6b7280", fontSize: "14px" },
  error: {
    background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.2)",
    borderRadius: "8px", color: "#f87171", fontSize: "13px", padding: "10px 14px", marginBottom: "1rem",
  },
  empty: {
    background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)",
    borderRadius: "12px", padding: "1.25rem", color: "#6b7280",
  },
  list: { display: "flex", flexDirection: "column", gap: "12px" },
  card: {
    background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)", borderRadius: "14px",
    padding: "1rem 1.25rem", display: "grid", gridTemplateColumns: "1.1fr 1fr 0.9fr", gap: "16px", alignItems: "center",
  },
  player: { margin: 0, fontSize: "15px", fontWeight: 700, color: "#f9fafb" },
  meta: { margin: "4px 0 0", fontSize: "12px", color: "#6b7280" },
  flow: { display: "flex", alignItems: "center", gap: "10px", justifyContent: "center", textAlign: "center", flexWrap: "wrap" },
  teamChip: { display: "inline-flex", alignItems: "center", gap: "8px", minWidth: 0, maxWidth: "190px" },
  teamChipEmphasis: { filter: "drop-shadow(0 0 12px rgba(74,222,128,0.12))" },
  teamLogo: { width: "24px", height: "24px", borderRadius: "8px", objectFit: "cover", border: "1px solid rgba(74,222,128,0.2)", flexShrink: 0 },
  teamLogoFallback: { width: "24px", height: "24px", borderRadius: "8px", display: "grid", placeItems: "center", background: "rgba(22,163,74,0.14)", color: "#dcfce7", fontSize: "9px", fontWeight: 800, border: "1px solid rgba(74,222,128,0.2)", flexShrink: 0, overflow: "hidden" },
  team: { color: "#9ca3af", fontSize: "14px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" },
  teamTo: { color: "#d1d5db", fontSize: "14px", fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" },
  arrow: { color: "#16a34a", fontWeight: 700 },
  right: { textAlign: "right" },
  date: { margin: 0, fontSize: "12px", color: "#9ca3af" },
  note: { margin: "4px 0 0", fontSize: "12px", color: "#6b7280" },
};
