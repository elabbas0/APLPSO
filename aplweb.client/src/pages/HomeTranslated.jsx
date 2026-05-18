import { useEffect, useState } from "react";
import Aurora from "../components/Aurora";
import Navbar from "../components/Navbar";
import { useI18n } from "../lib/i18n";
import { publicConfig } from "../lib/publicConfig";
import { getTurkishTimestamp } from "../lib/time";

const DIVISION_MAP = { 0: "Premier", 1: "First", 2: "Second", 3: "Amateur" };

const DIVISION_META = {
  Premier: { color: "#f59e0b", label: "Premier" },
  First: { color: "#16a34a", label: "1st" },
  Second: { color: "#3b82f6", label: "2nd" },
  Amateur: { color: "#8b5cf6", label: "Amateur" },
};

function divisionName(value) {
  if (typeof value === "number") return DIVISION_MAP[value] ?? "Amateur";
  if (typeof value === "string") {
    const map = { premier: "Premier", first: "First", second: "Second", amateur: "Amateur" };
    return map[value.toLowerCase()] ?? value;
  }
  return "Amateur";
}

function divisionLabel(value) {
  const meta = DIVISION_META[divisionName(value)];
  return meta?.label ?? divisionName(value);
}

function translateDivisionDescription(key, t) {
  const map = {
    Premier: t("home.eliteTier"),
    First: t("home.firstDivision"),
    Second: t("home.secondDivision"),
    Amateur: t("home.openEntry"),
  };

  return map[key] ?? key;
}

function formatDate(dateStr, language) {
  const stamp = getTurkishTimestamp(dateStr, language);
  return `${stamp.day} - ${stamp.time}`;
}

function getDisplayGoals(match, teamId) {
  const numericTeamId = Number(teamId);
  const stat = (match?.teamStats ?? []).find((entry) => Number(entry.teamId) === numericTeamId);

  if (stat?.goalsScored != null) return stat.goalsScored;
  if (stat?.goals != null) return stat.goals;

  const homeTeamId = Number(match?.homeTeamId ?? match?.homeTeam?.id);
  const awayTeamId = Number(match?.awayTeamId ?? match?.awayTeam?.id);

  if (numericTeamId === homeTeamId && match?.homeScore != null) return match.homeScore;
  if (numericTeamId === awayTeamId && match?.awayScore != null) return match.awayScore;

  return "-";
}

async function apiFetch(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
  return response.json();
}

export default function HomeTranslated() {
  const [upcoming, setUpcoming] = useState([]);
  const [recent, setRecent] = useState([]);
  const [transfers, setTransfers] = useState([]);
  const [teams, setTeams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const { language, t } = useI18n();
  const primaryCtaHref = localStorage.getItem("token") ? "/profile" : "/register";

  useEffect(() => {
    let alive = true;
    let transfersTimer = null;

    async function loadCore() {
      try {
        const [upcomingData, finishedData, teamsData] = await Promise.all([
          apiFetch("/api/matches?status=Upcoming"),
          apiFetch("/api/matches?status=Finished"),
          apiFetch("/api/teams"),
        ]);

        if (!alive) return;

        const sortedUpcoming = [...upcomingData].sort(
          (a, b) => new Date(a.matchDate) - new Date(b.matchDate)
        );
        const sortedFinished = [...finishedData].sort(
          (a, b) => new Date(b.matchDate) - new Date(a.matchDate)
        );

        setUpcoming(sortedUpcoming.slice(0, 3));
        setRecent(sortedFinished.slice(0, 5));
        setTeams(Array.isArray(teamsData) ? teamsData : []);
      } catch (err) {
        if (alive) setError(err.message);
      } finally {
        if (alive) setLoading(false);
      }
    }

    async function loadTransfers() {
      try {
        const transferData = await apiFetch("/api/transfers");
        if (!alive) return;
        setTransfers(Array.isArray(transferData) ? transferData.slice(0, 4) : []);
      } catch {
        if (alive) setTransfers([]);
      }
    }

    loadCore();

    const queueTransfers = () => {
      if (typeof window.requestIdleCallback === "function") {
        window.requestIdleCallback(() => {
          if (alive) loadTransfers();
        }, { timeout: 1500 });
        return;
      }

      transfersTimer = window.setTimeout(() => {
        if (alive) loadTransfers();
      }, 450);
    };

    queueTransfers();

    return () => {
      alive = false;
      if (transfersTimer) {
        window.clearTimeout(transfersTimer);
      }
    };
  }, []);

  const divisions = Object.entries(DIVISION_META).map(([key, meta]) => ({
    key,
    ...meta,
    teams: teams.filter((team) => divisionName(team.division) === key).length,
  }));
  const mediaLinks = [
    publicConfig.discordUrl
      ? {
          href: publicConfig.discordUrl,
          label: "Discord",
          sublabel: "Join the community",
          accent: "#5865F2",
          icon: <DiscordIcon />,
        }
      : null,
    publicConfig.youtubeUrl
      ? {
          href: publicConfig.youtubeUrl,
          label: "YouTube",
          sublabel: "Watch league content",
          accent: "#FF0000",
          icon: <YouTubeIcon />,
        }
      : null,
    publicConfig.instagramUrl
      ? {
          href: publicConfig.instagramUrl,
          label: "Instagram",
          sublabel: "Follow matchday updates",
          accent: "#E1306C",
          icon: <InstagramIcon />,
        }
      : null,
  ].filter(Boolean);

  return (
    <div style={styles.root}>
      <Aurora />
      <Navbar />

      <main style={styles.main}>
        <section style={styles.hero}>
          <p style={styles.heroEyebrow}>{t("home.eyebrow")}</p>
          <h1 style={styles.heroTitle}>
            {t("home.titleLine1")}
            <br />
            {t("home.titleLine2")}
          </h1>
          <p style={styles.heroSub}>{t("home.subtitle")}</p>
          <div style={styles.heroBtns}>
            <a href={primaryCtaHref} style={styles.btnPrimary}>{t("home.getStarted")}</a>
            <a href="/matches" style={styles.btnGhost}>{t("home.viewMatches")}</a>
          </div>
          {mediaLinks.length > 0 ? (
            <div style={styles.mediaLinks}>
              {mediaLinks.map((link) => (
                <MediaLink key={link.label} {...link} />
              ))}
            </div>
          ) : null}
        </section>

        {error && (
          <div style={styles.errorBanner}>
            {t("home.couldNotLoad")} - {error}
          </div>
        )}

        <section style={styles.section}>
          <SectionHeader title={t("home.divisions")} />
          <div style={styles.divisionGrid}>
            {divisions.map((division) => (
              <div
                key={division.key}
                style={{ ...styles.divisionCard, borderColor: `${division.color}33` }}
              >
                <div
                  style={{
                    ...styles.divisionDot,
                    background: division.color,
                    boxShadow: `0 0 10px ${division.color}88`,
                  }}
                />
                <span style={{ ...styles.divisionName, color: division.color }}>
                  {division.label}
                </span>
                <span style={styles.divisionDesc}>{translateDivisionDescription(division.key, t)}</span>
                <span style={styles.divisionTeams}>
                  {loading
                    ? "-"
                    : `${division.teams} ${division.teams === 1 ? t("common.teamSuffix") : t("common.teamsSuffix")}`}
                </span>
              </div>
            ))}
          </div>
        </section>

        <div style={styles.twoCol}>
          <section style={styles.section}>
            <SectionHeader title={t("home.upcomingMatches")} href="/matches" />
            {loading ? (
              <Skeleton rows={3} />
            ) : upcoming.length === 0 ? (
              <Empty message={t("home.noUpcoming")} />
            ) : (
              <div style={styles.cardList}>
                {upcoming.map((match) => (
                  <div key={match.id} style={styles.matchCard}>
                    <div style={styles.matchTeams}>
                      <span style={styles.teamName}>{match.homeTeam?.teamName ?? t("common.tbd")}</span>
                      <span style={styles.vs}>{t("common.vs")}</span>
                      <span style={styles.teamName}>{match.awayTeam?.teamName ?? t("common.tbd")}</span>
                    </div>
                    <div style={styles.matchMeta}>
                      <Badge label={divisionLabel(match.homeTeam?.division)} />
                      <span style={styles.matchDate}>{formatDate(match.matchDate, language)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section style={styles.section}>
            <SectionHeader title={t("home.recentTransfers")} href="/transfers" />
            {loading ? (
              <Skeleton rows={3} />
            ) : transfers.length === 0 ? (
              <Empty message={t("home.noTransfers")} />
            ) : (
              <div style={styles.cardList}>
                {transfers.map((transfer) => (
                  <div key={transfer.id} style={styles.transferCard}>
                    <div style={styles.transferPlayer}>{transfer.playerName ?? transfer.player}</div>
                    <div style={styles.transferFlow}>
                      <span style={styles.transferFrom}>
                        {transfer.fromTeam?.teamName ?? transfer.from ?? t("common.freeAgent")}
                      </span>
                      <span style={styles.transferArrow}>-&gt;</span>
                      <span style={styles.transferTo}>
                        {transfer.toTeam?.teamName ?? transfer.to ?? t("common.freeAgent")}
                      </span>
                    </div>
                    <span style={styles.transferDate}>
                      {transfer.transferDate ? formatDate(transfer.transferDate, language) : transfer.date}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <section style={styles.section}>
          <SectionHeader title={t("home.lastResults")} href="/matches" />
          {loading ? (
            <Skeleton rows={5} />
          ) : recent.length === 0 ? (
            <Empty message={t("home.noResults")} />
          ) : (
            <div style={styles.resultsList}>
              {recent.map((match) => {
                const homeTeamId = match.homeTeamId ?? match.homeTeam?.id;
                const awayTeamId = match.awayTeamId ?? match.awayTeam?.id;
                const homeGoals = getDisplayGoals(match, homeTeamId);
                const awayGoals = getDisplayGoals(match, awayTeamId);
                return (
                  <a key={match.id} href={`/matches/${match.id}`} style={styles.resultCard}>
                    <Badge label={divisionLabel(match.homeTeam?.division)} />
                    <div style={styles.resultTeams}>
                      <span style={styles.resultTeam}>{match.homeTeam?.teamName ?? t("common.tbd")}</span>
                      <div style={styles.scoreBox}>
                        <span style={styles.score}>{homeGoals}</span>
                        <span style={styles.scoreDash}>-</span>
                        <span style={styles.score}>{awayGoals}</span>
                      </div>
                      <span style={{ ...styles.resultTeam, textAlign: "right" }}>
                        {match.awayTeam?.teamName ?? t("common.tbd")}
                      </span>
                    </div>
                  </a>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

function SectionHeader({ title, href }) {
  const { t } = useI18n();

  return (
    <div style={styles.sectionHeader}>
      <h2 style={styles.sectionTitle}>{title}</h2>
      {href && <a href={href} style={styles.sectionMore}>{t("common.seeAll")}</a>}
    </div>
  );
}

function Badge({ label }) {
  const colors = {
    Premier: "#f59e0b",
    "1st": "#16a34a",
    "2nd": "#3b82f6",
    Amateur: "#8b5cf6",
  };
  const color = colors[label] ?? "#6b7280";

  return (
    <span
      style={{
        fontSize: "11px",
        fontWeight: 600,
        padding: "2px 8px",
        borderRadius: "4px",
        background: `${color}1a`,
        color,
        border: `1px solid ${color}33`,
        letterSpacing: "0.04em",
        whiteSpace: "nowrap",
      }}
    >
      {label}
    </span>
  );
}

function Empty({ message }) {
  return (
    <div style={styles.empty}>
      <span style={styles.emptyIcon}>. . .</span>
      <p style={styles.emptyText}>{message}</p>
    </div>
  );
}

function Skeleton({ rows = 3 }) {
  return (
    <div style={styles.cardList}>
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} style={styles.skeletonCard}>
          <div style={{ ...styles.skeletonLine, width: "60%" }} />
          <div style={{ ...styles.skeletonLine, width: "40%", marginTop: 8 }} />
        </div>
      ))}
    </div>
  );
}

function MediaLink({ href, label, sublabel, accent, icon }) {
  const [hovered, setHovered] = useState(false);

  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      style={{
        ...styles.mediaCard,
        borderColor: hovered ? `${accent}55` : `${accent}33`,
        boxShadow: hovered ? `0 0 0 1px ${accent}20, 0 0 26px ${accent}26` : "0 0 0 rgba(0,0,0,0)",
        transform: hovered ? "translateY(-1px)" : "translateY(0)",
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <div
        style={{
          ...styles.mediaIconWrap,
          background: hovered ? `${accent}20` : `${accent}18`,
          color: accent,
          boxShadow: hovered ? `0 0 24px ${accent}24` : "none",
        }}
      >
        {icon}
      </div>
      <div style={styles.mediaCopy}>
        <span style={styles.mediaLabel}>{label}</span>
        <span style={styles.mediaSub}>{sublabel}</span>
      </div>
    </a>
  );
}

function DiscordIcon() {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true">
      <path d="M20.317 4.369A19.791 19.791 0 0 0 15.885 3a13.658 13.658 0 0 0-.567 1.154 18.27 18.27 0 0 0-5.636 0A13.72 13.72 0 0 0 9.115 3a19.736 19.736 0 0 0-4.434 1.37C1.884 8.583 1.127 12.692 1.5 16.743A19.93 19.93 0 0 0 6.89 19a14.4 14.4 0 0 0 1.157-1.872 12.952 12.952 0 0 1-1.82-.877c.153-.113.303-.23.448-.35 3.51 1.648 7.317 1.648 10.785 0 .147.12.296.237.448.35-.58.338-1.189.631-1.82.877A14.21 14.21 0 0 0 17.245 19a19.897 19.897 0 0 0 5.39-2.257c.438-4.7-.748-8.772-2.318-12.374ZM8.02 14.315c-1.05 0-1.91-.968-1.91-2.156 0-1.19.84-2.157 1.91-2.157 1.078 0 1.928.977 1.91 2.157 0 1.188-.842 2.156-1.91 2.156Zm7.96 0c-1.05 0-1.91-.968-1.91-2.156 0-1.19.84-2.157 1.91-2.157 1.078 0 1.928.977 1.91 2.157 0 1.188-.832 2.156-1.91 2.156Z" />
    </svg>
  );
}

function YouTubeIcon() {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true">
      <path d="M23.498 6.186a2.99 2.99 0 0 0-2.103-2.116C19.53 3.5 12 3.5 12 3.5s-7.53 0-9.395.57A2.99 2.99 0 0 0 .502 6.186C0 8.066 0 12 0 12s0 3.934.502 5.814a2.99 2.99 0 0 0 2.103 2.116C4.47 20.5 12 20.5 12 20.5s7.53 0 9.395-.57a2.99 2.99 0 0 0 2.103-2.116C24 15.934 24 12 24 12s0-3.934-.502-5.814ZM9.6 15.568V8.432L15.818 12 9.6 15.568Z" />
    </svg>
  );
}

function InstagramIcon() {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true">
      <path d="M7.75 2h8.5A5.75 5.75 0 0 1 22 7.75v8.5A5.75 5.75 0 0 1 16.25 22h-8.5A5.75 5.75 0 0 1 2 16.25v-8.5A5.75 5.75 0 0 1 7.75 2Zm0 1.8A3.95 3.95 0 0 0 3.8 7.75v8.5a3.95 3.95 0 0 0 3.95 3.95h8.5a3.95 3.95 0 0 0 3.95-3.95v-8.5a3.95 3.95 0 0 0-3.95-3.95h-8.5Zm8.9 1.35a1.1 1.1 0 1 1 0 2.2 1.1 1.1 0 0 1 0-2.2ZM12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm0 1.8A3.2 3.2 0 1 0 12 15.2 3.2 3.2 0 0 0 12 8.8Z" />
    </svg>
  );
}

const styles = {
  root: {
    minHeight: "100vh",
    background: "#060a06",
    fontFamily: "'DM Sans', sans-serif",
    color: "#e5e7eb",
    position: "relative",
  },
  main: {
    position: "relative",
    zIndex: 1,
    maxWidth: "1100px",
    margin: "0 auto",
    padding: "0 2rem 4rem",
  },
  hero: {
    paddingTop: "140px",
    paddingBottom: "80px",
    textAlign: "center",
  },
  heroEyebrow: {
    fontSize: "13px",
    color: "#16a34a",
    fontWeight: 600,
    letterSpacing: "0.1em",
    textTransform: "uppercase",
    marginBottom: "1rem",
  },
  heroTitle: {
    fontSize: "clamp(36px, 6vw, 72px)",
    fontWeight: 700,
    lineHeight: 1.1,
    margin: "0 0 1.25rem",
    color: "#f9fafb",
    textShadow: "0 0 60px rgba(22,163,74,0.25)",
    letterSpacing: "-0.02em",
  },
  heroSub: {
    fontSize: "17px",
    color: "#6b7280",
    maxWidth: "480px",
    margin: "0 auto 2.5rem",
    lineHeight: 1.6,
  },
  heroBtns: {
    display: "flex",
    gap: "1rem",
    justifyContent: "center",
    flexWrap: "wrap",
  },
  mediaLinks: {
    marginTop: "1.35rem",
    display: "flex",
    gap: "12px",
    justifyContent: "center",
    flexWrap: "wrap",
  },
  mediaCard: {
    minWidth: "210px",
    display: "flex",
    alignItems: "center",
    gap: "12px",
    padding: "12px 14px",
    borderRadius: "14px",
    background: "rgba(255,255,255,0.03)",
    border: "1px solid rgba(255,255,255,0.08)",
    backdropFilter: "blur(8px)",
    textDecoration: "none",
    color: "#e5e7eb",
    transition: "transform 160ms ease, box-shadow 160ms ease, border-color 160ms ease",
  },
  mediaIconWrap: {
    width: "50px",
    height: "50px",
    borderRadius: "14px",
    display: "grid",
    placeItems: "center",
    flexShrink: 0,
    transition: "box-shadow 160ms ease, background 160ms ease",
  },
  mediaCopy: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    minWidth: 0,
  },
  mediaLabel: {
    fontSize: "15px",
    fontWeight: 700,
    color: "#f9fafb",
  },
  mediaSub: {
    marginTop: "2px",
    fontSize: "12px",
    color: "#9ca3af",
  },
  btnPrimary: {
    background: "#16a34a",
    color: "#fff",
    padding: "12px 28px",
    borderRadius: "10px",
    fontWeight: 600,
    fontSize: "15px",
    textDecoration: "none",
    boxShadow: "0 0 24px rgba(22,163,74,0.4)",
  },
  btnGhost: {
    background: "transparent",
    color: "#9ca3af",
    padding: "12px 28px",
    borderRadius: "10px",
    fontWeight: 500,
    fontSize: "15px",
    textDecoration: "none",
    border: "1px solid #1f2937",
  },
  errorBanner: {
    background: "rgba(239,68,68,0.08)",
    border: "1px solid rgba(239,68,68,0.2)",
    borderRadius: "8px",
    color: "#f87171",
    fontSize: "13px",
    padding: "10px 16px",
    marginBottom: "2rem",
  },
  section: { marginBottom: "3rem" },
  sectionHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: "1rem",
  },
  sectionTitle: {
    fontSize: "16px",
    fontWeight: 600,
    color: "#f3f4f6",
    margin: 0,
    letterSpacing: "0.01em",
  },
  sectionMore: {
    fontSize: "13px",
    color: "#16a34a",
    textDecoration: "none",
    fontWeight: 500,
  },
  divisionGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
    gap: "12px",
  },
  divisionCard: {
    background: "rgba(255,255,255,0.03)",
    border: "1px solid",
    borderRadius: "12px",
    padding: "1.25rem",
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    backdropFilter: "blur(8px)",
  },
  divisionDot: {
    width: "8px",
    height: "8px",
    borderRadius: "50%",
    marginBottom: "4px",
  },
  divisionName: { fontWeight: 700, fontSize: "15px" },
  divisionDesc: { fontSize: "13px", color: "#6b7280" },
  divisionTeams: { fontSize: "12px", color: "#4b5563", marginTop: "4px" },
  twoCol: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: "2rem",
  },
  cardList: { display: "flex", flexDirection: "column", gap: "8px" },
  matchCard: {
    background: "rgba(255,255,255,0.03)",
    border: "1px solid rgba(255,255,255,0.06)",
    borderRadius: "10px",
    padding: "12px 16px",
    backdropFilter: "blur(8px)",
  },
  matchTeams: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    marginBottom: "8px",
  },
  teamName: {
    fontSize: "14px",
    fontWeight: 500,
    color: "#e5e7eb",
    flex: 1,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  vs: { fontSize: "12px", color: "#4b5563", fontWeight: 600 },
  matchMeta: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
  },
  matchDate: { fontSize: "12px", color: "#6b7280" },
  transferCard: {
    background: "rgba(255,255,255,0.03)",
    border: "1px solid rgba(255,255,255,0.06)",
    borderRadius: "10px",
    padding: "12px 16px",
    backdropFilter: "blur(8px)",
    display: "flex",
    flexDirection: "column",
    gap: "4px",
  },
  transferPlayer: { fontSize: "14px", fontWeight: 600, color: "#f3f4f6" },
  transferFlow: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    fontSize: "13px",
  },
  transferFrom: { color: "#6b7280" },
  transferArrow: { color: "#16a34a", fontSize: "12px" },
  transferTo: { color: "#d1d5db", fontWeight: 500 },
  transferDate: { fontSize: "12px", color: "#4b5563" },
  resultsList: { display: "flex", flexDirection: "column", gap: "8px" },
  resultCard: {
    background: "rgba(255,255,255,0.03)",
    border: "1px solid rgba(255,255,255,0.06)",
    borderRadius: "10px",
    padding: "12px 16px",
    backdropFilter: "blur(8px)",
    display: "flex",
    alignItems: "center",
    gap: "16px",
    color: "inherit",
    textDecoration: "none",
    cursor: "pointer",
    transition: "border-color 160ms ease, background 160ms ease, transform 160ms ease",
  },
  resultTeams: {
    flex: 1,
    display: "grid",
    gridTemplateColumns: "1fr auto 1fr",
    alignItems: "center",
    gap: "12px",
  },
  resultTeam: { fontSize: "14px", fontWeight: 500, color: "#e5e7eb" },
  scoreBox: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    background: "rgba(0,0,0,0.3)",
    padding: "4px 12px",
    borderRadius: "6px",
    border: "1px solid rgba(255,255,255,0.07)",
  },
  score: { fontSize: "16px", fontWeight: 700, color: "#f9fafb" },
  scoreDash: { fontSize: "14px", color: "#4b5563" },
  empty: {
    padding: "2rem",
    textAlign: "center",
    background: "rgba(255,255,255,0.02)",
    border: "1px solid rgba(255,255,255,0.05)",
    borderRadius: "10px",
  },
  emptyIcon: { display: "block", color: "#374151", fontSize: "18px", marginBottom: "8px" },
  emptyText: { fontSize: "13px", color: "#4b5563", margin: 0 },
  skeletonCard: {
    background: "rgba(255,255,255,0.03)",
    border: "1px solid rgba(255,255,255,0.06)",
    borderRadius: "10px",
    padding: "14px 16px",
  },
  skeletonLine: {
    height: "12px",
    borderRadius: "6px",
    background: "rgba(255,255,255,0.06)",
    animation: "pulse 1.5s ease-in-out infinite",
  },
};
