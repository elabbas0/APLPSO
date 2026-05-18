import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import Aurora from "../components/Aurora";
import Navbar from "../components/Navbar";
import {
  BOARD_CONFIG,
  fetchAwardsData,
  getInitials,
  getPlayerOfTheMonth,
  getTeamOfTheWeek,
} from "../lib/awards";
import { useI18n } from "../lib/i18n";

export default function Awards() {
  const { t } = useI18n();
  const [leaderboards, setLeaderboards] = useState({});
  const [tables, setTables] = useState([]);
  const [matches, setMatches] = useState([]);
  const [teamOfTheWeekData, setTeamOfTheWeekData] = useState({ matchday: 0, lineup: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;

    fetchAwardsData()
      .then((data) => {
        if (!alive) return;
        setLeaderboards(data.leaderboards);
        setTables(data.tables);
        setMatches(data.matches);
        setTeamOfTheWeekData(data.teamOfTheWeek);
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

  const teamOfTheWeek = useMemo(
    () => getTeamOfTheWeek(matches, tables, undefined, teamOfTheWeekData),
    [matches, tables, teamOfTheWeekData]
  );
  const playerOfTheMonth = useMemo(() => getPlayerOfTheMonth(leaderboards), [leaderboards]);
  const teamOfTheWeekLead = teamOfTheWeek?.lineup?.[0] ?? null;

  return (
    <div style={s.root}>
      <Aurora />
      <Navbar />
      <main style={s.main}>
        <div style={s.header}>
          <h1 style={s.title}>{t("awards.title")}</h1>
          <p style={s.sub}>{t("awards.subtitle")}</p>
        </div>

        {error && <div style={s.error}>{error}</div>}

        <section style={s.section}>
          <div style={s.sectionHeader}>
            <h2 style={s.sectionTitle}>{t("awards.races")}</h2>
            <span style={s.sectionMeta}>{t("awards.racesMeta")}</span>
          </div>

          {loading ? (
            <div style={s.loadingBox}>{t("awards.loading")}</div>
          ) : (
            <div style={s.list}>
              {BOARD_CONFIG.map((award) => {
                const leader = leaderboards?.[award.key]?.[0] ?? null;
                const titleMap = {
                  "golden-boot": t("nav.goldenBoot"),
                  "playmaker-award": t("nav.playmakerAward"),
                  "golden-glove": t("nav.goldenGlove"),
                };
                const subtitleMap = {
                  mostGoals: t("nav.topScorers"),
                  mostAssists: t("nav.assistLeaders"),
                  mostSaves: t("nav.mostSaves"),
                };

                return (
                  <Link key={award.slug} to={`/awards/${award.slug}`} style={s.row} className="apl-hover-card">
                    <div style={s.rowLeft}>
                      <span style={s.rowDot} />
                      <div>
                        <strong style={s.rowTitle}>{titleMap[award.slug] ?? award.title}</strong>
                        <p style={s.rowSub}>{subtitleMap[award.key] ?? award.subtitle}</p>
                      </div>
                    </div>
                    <div style={s.rowRight}>
                      <span style={s.rowMeta}>
                        {leader ? `${leader.username} · ${leader.value} ${award.metricLabel.toLowerCase()}` : "No data yet"}
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        <section style={s.section}>
          <div style={s.sectionHeader}>
            <h2 style={s.sectionTitle}>{t("awards.highlights")}</h2>
            <span style={s.sectionMeta}>{t("awards.highlightsMeta")}</span>
          </div>

          <div style={s.spotlightGrid}>
            <Link to="/awards/team-of-the-week" style={s.spotlightCard} className="apl-hover-card">
              <span style={s.spotlightBadge}>{t("awards.teamOfWeek")}</span>
              {loading ? (
                <p style={s.spotlightCopy}>{t("awards.loadingHighlight")}</p>
              ) : !teamOfTheWeek ? (
                <p style={s.spotlightCopy}>{t("awards.noHighlight")}</p>
              ) : (
                <div style={s.spotlightIdentity}>
                  {teamOfTheWeekLead?.teamLogo ? (
                    <img src={teamOfTheWeekLead.teamLogo} alt={teamOfTheWeekLead.teamName} style={s.spotlightLogo} />
                  ) : (
                    <div style={s.spotlightFallback}>TOTW</div>
                  )}
                  <div>
                    <strong style={s.spotlightName}>{t("awards.teamOfWeek")}</strong>
                    <p style={s.spotlightCopy}>
                      Matchday {teamOfTheWeek.matchday} · 6-player lineup ready
                    </p>
                  </div>
                </div>
              )}
            </Link>

            <Link to="/awards/player-of-the-month" style={s.spotlightCard} className="apl-hover-card">
              <span style={s.spotlightBadge}>{t("awards.playerOfMonth")}</span>
              {loading ? (
                <p style={s.spotlightCopy}>{t("awards.loadingHighlight")}</p>
              ) : !playerOfTheMonth ? (
                <p style={s.spotlightCopy}>{t("awards.noHighlight")}</p>
              ) : (
                <div style={s.spotlightIdentity}>
                  {playerOfTheMonth.avatarURL ? (
                    <img src={playerOfTheMonth.avatarURL} alt={playerOfTheMonth.username} style={s.spotlightAvatar} />
                  ) : (
                    <div style={s.spotlightFallback}>{getInitials(playerOfTheMonth.username)}</div>
                  )}
                  <div>
                    <strong style={s.spotlightName}>{playerOfTheMonth.username}</strong>
                    <p style={s.spotlightCopy}>
                      {playerOfTheMonth.teamName ?? "Free agent"} · {Math.round(playerOfTheMonth.averageRating)} OVR
                    </p>
                  </div>
                </div>
              )}
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}

const s = {
  root: { minHeight: "100vh", background: "#060a06", fontFamily: "'DM Sans', sans-serif", color: "#e5e7eb" },
  main: { position: "relative", zIndex: 1, maxWidth: "1100px", margin: "0 auto", padding: "120px 2rem 4rem" },
  header: { marginBottom: "1.6rem" },
  title: { fontSize: "clamp(28px,4vw,42px)", fontWeight: 700, margin: "0 0 8px", color: "#f9fafb" },
  sub: { margin: 0, color: "#6b7280", fontSize: "14px" },
  section: { marginBottom: "1.5rem" },
  sectionHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: "1rem",
    marginBottom: "0.9rem",
    flexWrap: "wrap",
  },
  sectionTitle: { margin: 0, fontSize: "18px", fontWeight: 700, color: "#f3f4f6" },
  sectionMeta: { color: "#6b7280", fontSize: "12px" },
  error: {
    background: "rgba(239,68,68,0.08)",
    border: "1px solid rgba(239,68,68,0.2)",
    borderRadius: "8px",
    color: "#f87171",
    fontSize: "13px",
    padding: "10px 14px",
    marginBottom: "1rem",
  },
  loadingBox: {
    background: "rgba(255,255,255,0.03)",
    border: "1px solid rgba(255,255,255,0.06)",
    borderRadius: "12px",
    padding: "1.25rem",
    color: "#6b7280",
  },
  list: { display: "flex", flexDirection: "column", gap: "12px" },
  row: {
    background: "rgba(255,255,255,0.03)",
    border: "1px solid rgba(255,255,255,0.06)",
    borderRadius: "14px",
    padding: "1rem 1.1rem",
    display: "flex",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: "16px",
    alignItems: "center",
  },
  rowLeft: { display: "flex", alignItems: "center", gap: "12px", minWidth: 0 },
  rowDot: {
    width: "10px",
    height: "10px",
    borderRadius: "50%",
    background: "#16a34a",
    boxShadow: "0 0 16px rgba(22,163,74,0.5)",
    flexShrink: 0,
  },
  rowTitle: { display: "block", color: "#f9fafb", fontSize: "15px", fontWeight: 700 },
  rowSub: { margin: "4px 0 0", color: "#6b7280", fontSize: "12px" },
  rowRight: { textAlign: "right", marginLeft: "auto" },
  rowMeta: { display: "block", color: "#d1d5db", fontSize: "13px" },
  spotlightGrid: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "12px" },
  spotlightCard: {
    background: "rgba(255,255,255,0.03)",
    border: "1px solid rgba(255,255,255,0.06)",
    borderRadius: "14px",
    padding: "1rem 1.1rem",
    display: "flex",
    flexDirection: "column",
    gap: "0.8rem",
    minHeight: "140px",
  },
  spotlightBadge: {
    display: "inline-flex",
    alignSelf: "flex-start",
    padding: "0.35rem 0.7rem",
    borderRadius: "999px",
    background: "rgba(22,163,74,0.12)",
    color: "#86efac",
    fontSize: "11px",
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "0.08em",
  },
  spotlightIdentity: { display: "flex", alignItems: "center", gap: "12px" },
  spotlightLogo: { width: "52px", height: "52px", borderRadius: "12px", objectFit: "cover" },
  spotlightAvatar: { width: "52px", height: "52px", borderRadius: "50%", objectFit: "cover" },
  spotlightFallback: {
    width: "52px",
    height: "52px",
    borderRadius: "12px",
    display: "grid",
    placeItems: "center",
    background: "rgba(22,163,74,0.14)",
    color: "#dcfce7",
    fontSize: "13px",
    fontWeight: 800,
    border: "1px solid rgba(74,222,128,0.18)",
  },
  spotlightName: { display: "block", color: "#f9fafb", fontSize: "15px", fontWeight: 700 },
  spotlightCopy: { margin: 0, color: "#6b7280", fontSize: "12px", lineHeight: 1.6 },
};
