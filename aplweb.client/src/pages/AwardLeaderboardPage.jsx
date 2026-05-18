import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import Aurora from "../components/Aurora";
import AutoFitText from "../components/AutoFitText";
import Navbar from "../components/Navbar";
import { fetchAwardsData, getInitials } from "../lib/awards";

export default function AwardLeaderboardPage({ config }) {
  const [leaderboards, setLeaderboards] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;

    fetchAwardsData()
      .then((data) => {
        if (alive) setLeaderboards(data.leaderboards);
      })
      .catch((err) => {
        if (alive) setError(err.message);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });

    return () => {
      alive = false;
    };
  }, []);

  const entries = useMemo(() => leaderboards?.[config.key] ?? [], [config.key, leaderboards]);
  const leader = entries[0] ?? null;
  const challengers = entries.slice(1);

  return (
    <div style={s.root}>
      <Aurora />
      <Navbar />
      <main style={s.main}>
        <div style={s.header}>
          <div>
            <h1 style={s.title}>{config.title}</h1>
            <p style={s.sub}>{config.subtitle}</p>
          </div>
          <Link to="/awards" style={s.backLink}>Back to awards</Link>
        </div>

        {error && <div style={s.error}>{error}</div>}

        {loading ? (
          <div style={s.empty}>Loading leaderboard...</div>
        ) : entries.length === 0 ? (
          <div style={s.empty}>{config.emptyLabel}</div>
        ) : (
          <>
            <Link to={`/profile/${leader.userId}`} style={s.heroCard} className="apl-hover-card">
              <span style={s.heroBadge}>Current leader</span>
              <div style={s.heroContent}>
                <div style={s.heroIdentity}>
                  {leader.avatarURL ? (
                    <img src={leader.avatarURL} alt={leader.username} style={s.heroAvatar} />
                  ) : (
                    <div style={s.heroFallback}>{getInitials(leader.username)}</div>
                  )}
                  <div style={s.heroCopy}>
                    <AutoFitText text={leader.username} maxFontSize={20} minFontSize={13} style={s.heroName} />
                    <AutoFitText
                      as="p"
                      text={`${leader.teamName ?? "Free agent"} · ${Math.round(leader.averageRating)} OVR`}
                      maxFontSize={12}
                      minFontSize={10}
                      style={s.heroMeta}
                    />
                  </div>
                </div>
                <div style={s.heroMetric}>
                  <span style={s.heroLabel}>#1 {config.metricLabel}</span>
                  <strong style={s.heroValue}>{leader.value}</strong>
                </div>
              </div>
            </Link>

            {challengers.length > 0 && (
              <div style={s.list}>
                {challengers.map((player, index) => (
                  <Link key={`${config.key}-${player.userId}`} to={`/profile/${player.userId}`} style={s.row} className="apl-hover-card">
                    <div style={s.rowLeft}>
                      <span style={s.rank}>{index + 2}</span>
                      {player.avatarURL ? (
                        <img src={player.avatarURL} alt={player.username} style={s.avatar} />
                      ) : (
                        <span style={s.avatarFallback}>{getInitials(player.username)}</span>
                      )}
                      <div style={s.copy}>
                        <AutoFitText text={player.username} maxFontSize={14} minFontSize={10} style={s.name} />
                        <AutoFitText
                          as="span"
                          text={`${player.teamName ?? "Free agent"} · ${Math.round(player.averageRating)} OVR`}
                          maxFontSize={12}
                          minFontSize={10}
                          style={s.meta}
                        />
                      </div>
                    </div>
                    <strong style={s.value}>{player.value}</strong>
                  </Link>
                ))}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}

const s = {
  root: { minHeight: "100vh", background: "#060a06", fontFamily: "'DM Sans', sans-serif", color: "#e5e7eb" },
  main: { position: "relative", zIndex: 1, maxWidth: "1100px", margin: "0 auto", padding: "120px 2rem 4rem" },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-end",
    gap: "1rem",
    marginBottom: "1.2rem",
    flexWrap: "wrap",
  },
  title: { fontSize: "clamp(28px,4vw,42px)", fontWeight: 700, margin: "0 0 8px", color: "#f9fafb" },
  sub: { margin: 0, color: "#6b7280", fontSize: "14px" },
  backLink: { color: "#16a34a", fontSize: "13px", fontWeight: 700 },
  error: {
    background: "rgba(239,68,68,0.08)",
    border: "1px solid rgba(239,68,68,0.2)",
    borderRadius: "8px",
    color: "#f87171",
    fontSize: "13px",
    padding: "10px 14px",
    marginBottom: "1rem",
  },
  empty: {
    background: "rgba(255,255,255,0.03)",
    border: "1px solid rgba(255,255,255,0.06)",
    borderRadius: "12px",
    padding: "1.25rem",
    color: "#6b7280",
  },
  heroCard: {
    display: "block",
    background: "rgba(255,255,255,0.03)",
    border: "1px solid rgba(255,255,255,0.06)",
    borderRadius: "14px",
    padding: "1rem 1.1rem",
    marginBottom: "1rem",
    color: "inherit",
    textDecoration: "none",
  },
  heroBadge: {
    display: "inline-flex",
    padding: "0.35rem 0.7rem",
    borderRadius: "999px",
    background: "rgba(22,163,74,0.12)",
    color: "#86efac",
    fontSize: "11px",
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "0.08em",
    marginBottom: "0.85rem",
  },
  heroContent: {
    display: "flex",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: "16px",
    alignItems: "center",
  },
  heroIdentity: { display: "flex", alignItems: "center", gap: "12px", minWidth: 0, flex: 1 },
  heroCopy: { minWidth: 0, flex: 1 },
  heroAvatar: { width: "56px", height: "56px", borderRadius: "50%", objectFit: "cover" },
  heroFallback: {
    width: "56px",
    height: "56px",
    borderRadius: "50%",
    display: "grid",
    placeItems: "center",
    background: "rgba(22,163,74,0.14)",
    color: "#dcfce7",
    fontWeight: 800,
    border: "1px solid rgba(74,222,128,0.18)",
  },
  heroName: { color: "#f9fafb", fontSize: "20px", fontWeight: 700 },
  heroMeta: { margin: "4px 0 0", color: "#6b7280", fontSize: "12px" },
  heroMetric: { textAlign: "right", display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "8px" },
  heroValue: { display: "block", color: "#f9fafb", fontSize: "28px", lineHeight: 1 },
  heroLabel: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    minHeight: "28px",
    padding: "0.35rem 0.75rem",
    borderRadius: "999px",
    background: "rgba(22,163,74,0.14)",
    border: "1px solid rgba(74,222,128,0.18)",
    color: "#86efac",
    fontSize: "11px",
    fontWeight: 800,
    textTransform: "uppercase",
    letterSpacing: "0.08em",
  },
  list: { display: "flex", flexDirection: "column", gap: "12px" },
  row: {
    background: "rgba(255,255,255,0.03)",
    border: "1px solid rgba(255,255,255,0.06)",
    borderRadius: "14px",
    padding: "0.95rem 1.1rem",
    display: "flex",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: "16px",
    alignItems: "center",
    color: "inherit",
    textDecoration: "none",
  },
  rowLeft: { display: "flex", alignItems: "center", gap: "12px", minWidth: 0 },
  rank: { width: "24px", color: "#16a34a", fontSize: "13px", fontWeight: 800, flexShrink: 0 },
  avatar: { width: "42px", height: "42px", borderRadius: "50%", objectFit: "cover", flexShrink: 0 },
  avatarFallback: {
    width: "42px",
    height: "42px",
    borderRadius: "50%",
    display: "grid",
    placeItems: "center",
    background: "rgba(22,163,74,0.14)",
    color: "#dcfce7",
    fontSize: "12px",
    fontWeight: 800,
    border: "1px solid rgba(74,222,128,0.18)",
    flexShrink: 0,
  },
  copy: { minWidth: 0 },
  name: { color: "#f9fafb", fontSize: "14px", fontWeight: 700 },
  meta: {
    marginTop: "3px",
    color: "#6b7280",
    fontSize: "12px",
  },
  value: { color: "#f9fafb", fontSize: "24px", lineHeight: 1 },
};
