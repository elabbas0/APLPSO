import { useState, useEffect } from "react";
import Aurora from "../components/Aurora";
import Navbar from "../components/Navbar";
import { getStoredUser } from "../lib/auth";
import { publicConfig } from "../lib/publicConfig";
import { getTurkishTimestamp } from "../lib/time";

// Division enum: 0=Premier, 1=First, 2=Second, 3=Amateur
const DIVISION_MAP = { 0: "Premier", 1: "First", 2: "Second", 3: "Amateur" };

const DIVISION_META = {
  Premier: { color: "#f59e0b", description: "Elite tier",       label: "Premier" },
  First:   { color: "#16a34a", description: "First division",   label: "1st" },
  Second:  { color: "#3b82f6", description: "Second division",  label: "2nd" },
  Amateur: { color: "#8b5cf6", description: "Open entry",       label: "Amateur" },
};

// Normalize division value coming from API (int or string)
function divisionName(val) {
  if (typeof val === "number") return DIVISION_MAP[val] ?? "Amateur";
  // Handle string enum values from System.Text.Json
  if (typeof val === "string") {
    const map = { premier: "Premier", first: "First", second: "Second", amateur: "Amateur" };
    return map[val.toLowerCase()] ?? val;
  }
  return "Amateur";
}

function divisionLabel(val) {
  const meta = DIVISION_META[divisionName(val)];
  return meta?.label ?? divisionName(val);
}

function formatDate(dateStr) {
  const stamp = getTurkishTimestamp(dateStr, "en");
  return `${stamp.day} - ${stamp.time}`;
}

// Extract score for a team from the match's TeamStats list
function getGoals(teamStats = [], teamId) {
  const stat = teamStats.find((s) => s.teamId === teamId);
  return stat?.goalsScored ?? stat?.goals ?? "–";
}

async function apiFetch(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  return res.json();
}

function getDisplayGoalsSafe(match, teamId) {
  const stat = (match?.teamStats ?? []).find((item) => item.teamId === teamId);
  if (typeof stat?.goalsScored === "number") return stat.goalsScored;
  if (typeof stat?.goals === "number") return stat.goals;

  if (teamId === match?.homeTeamId || teamId === match?.homeTeam?.id) {
    return typeof match?.homeScore === "number" ? match.homeScore : "–";
  }

  if (teamId === match?.awayTeamId || teamId === match?.awayTeam?.id) {
    return typeof match?.awayScore === "number" ? match.awayScore : "–";
  }

  return "–";
}

function getDisplayGoals(match, teamId) {
  const homeOrAwayFromStats = getGoals(match?.teamStats ?? [], teamId);
  if (homeOrAwayFromStats !== "â€“") {
    return homeOrAwayFromStats;
  }

  if (teamId === match?.homeTeamId || teamId === match?.homeTeam?.id) {
    return typeof match?.homeScore === "number" ? match.homeScore : "â€“";
  }

  if (teamId === match?.awayTeamId || teamId === match?.awayTeam?.id) {
    return typeof match?.awayScore === "number" ? match.awayScore : "â€“";
  }

  return "â€“";
}

function getResultScore(match, teamId) {
  const numericTeamId = Number(teamId);
  const stat = (match?.teamStats ?? []).find((item) => Number(item.teamId) === numericTeamId);

  if (stat?.goalsScored != null) return stat.goalsScored;
  if (stat?.goals != null) return stat.goals;

  const homeTeamId = Number(match?.homeTeamId ?? match?.homeTeam?.id);
  const awayTeamId = Number(match?.awayTeamId ?? match?.awayTeam?.id);

  if (numericTeamId === homeTeamId && match?.homeScore != null) return match.homeScore;
  if (numericTeamId === awayTeamId && match?.awayScore != null) return match.awayScore;

  return "-";
}

export default function Home() {
  const currentUser = getStoredUser();
  const [upcoming,  setUpcoming]  = useState([]);
  const [recent,    setRecent]    = useState([]);
  const [transfers, setTransfers] = useState([]);
  const [teams,     setTeams]     = useState([]);
  const [loading,   setLoading]   = useState(true);
  const [error,     setError]     = useState(null);

  useEffect(() => {
    Promise.all([
      apiFetch("/api/matches?status=Upcoming"),
      apiFetch("/api/matches?status=Finished"),
      apiFetch("/api/transfers").catch(() => []),   // graceful – no transfers model yet
      apiFetch("/api/teams"),
    ])
      .then(([upcomingData, finishedData, transferData, teamsData]) => {
        // Sort upcoming by date ascending, take first 3
        const sorted = [...upcomingData].sort(
          (a, b) => new Date(a.matchDate) - new Date(b.matchDate)
        );
        setUpcoming(sorted.slice(0, 3));

        // Sort finished by date descending, take last 5
        const sortedFinished = [...finishedData].sort(
          (a, b) => new Date(b.matchDate) - new Date(a.matchDate)
        );
        setRecent(sortedFinished.slice(0, 5));

        setTransfers(Array.isArray(transferData) ? transferData.slice(0, 4) : []);
        setTeams(teamsData);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  // Build division rows from real team data
  const divisions = Object.entries(DIVISION_META).map(([key, meta]) => ({
    key,
    ...meta,
    teams: teams.filter((t) => divisionName(t.division) === key).length,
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

        {/* Hero */}
        <section style={styles.hero}>
          <p style={styles.heroEyebrow}>Season 1 · Now Live</p>
          <h1 style={styles.heroTitle}>
            Pro Soccer Online<br />Azerbaijan Premier League
          </h1>
          <p style={styles.heroSub}>
            Official competition hub for fixtures, standings, transfers, and league highlights.
          </p>
          <div style={styles.heroBtns}>
            <HeroActionButton
              href={currentUser ? "/profile" : "/register"}
              variant="primary"
            >
              {currentUser ? "My profile" : "Get started"}
            </HeroActionButton>
            <HeroActionButton href="/matches" variant="ghost">
              View matches
            </HeroActionButton>
          </div>
          {mediaLinks.length > 0 ? (
            <div style={styles.mediaLinks}>
              {mediaLinks.map((link) => (
                <MediaLink key={link.label} {...link} />
              ))}
            </div>
          ) : null}
        </section>

        {/* Global error banner */}
        {error && (
          <div style={styles.errorBanner}>
            Could not load data — {error}
          </div>
        )}

        {/* Divisions */}
        <section style={styles.section}>
          <SectionHeader title="Divisions" />
          <div style={styles.divisionGrid}>
            {divisions.map((d) => (
              <div
                key={d.key}
                style={{ ...styles.divisionCard, borderColor: d.color + "33" }}
              >
                <div
                  style={{
                    ...styles.divisionDot,
                    background: d.color,
                    boxShadow: `0 0 10px ${d.color}88`,
                  }}
                />
                <span style={{ ...styles.divisionName, color: d.color }}>
                  {d.label}
                </span>
                <span style={styles.divisionDesc}>{d.description}</span>
                <span style={styles.divisionTeams}>
                  {loading ? "—" : `${d.teams} team${d.teams !== 1 ? "s" : ""}`}
                </span>
              </div>
            ))}
          </div>
        </section>

        <div style={styles.twoCol}>

          {/* Upcoming matches */}
          <section style={styles.section}>
            <SectionHeader title="Upcoming matches" href="/matches" />
            {loading ? (
              <Skeleton rows={3} />
            ) : upcoming.length === 0 ? (
              <Empty message="No upcoming matches scheduled" />
            ) : (
              <div style={styles.cardList}>
                {upcoming.map((m) => (
                  <div key={m.id} style={styles.matchCard}>
                    <div style={styles.matchTeams}>
                      <span style={styles.teamName}>{m.homeTeam?.teamName ?? "TBD"}</span>
                      <span style={styles.vs}>vs</span>
                      <span style={styles.teamName}>{m.awayTeam?.teamName ?? "TBD"}</span>
                    </div>
                    <div style={styles.matchMeta}>
                      <Badge label={divisionLabel(m.homeTeam?.division)} />
                      <span style={styles.matchDate}>{formatDate(m.matchDate)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Recent transfers */}
          <section style={styles.section}>
            <SectionHeader title="Recent transfers" href="/transfers/log" />
            {loading ? (
              <Skeleton rows={3} />
            ) : transfers.length === 0 ? (
              <Empty message="No recent transfers" />
            ) : (
              <div style={styles.cardList}>
                {transfers.map((t) => (
                  <div key={t.id} style={styles.transferCard}>
                    <div style={styles.transferPlayer}>{t.playerName ?? t.player}</div>
                    <div style={styles.transferFlow}>
                      <span style={styles.transferFrom}>{t.fromTeam?.teamName ?? t.from ?? "Free Agent"}</span>
                      <span style={styles.transferArrow}>→</span>
                      <span style={styles.transferTo}>{t.toTeam?.teamName ?? t.to ?? "Free Agent"}</span>
                    </div>
                    <span style={styles.transferDate}>
                      {t.transferDate ? formatDate(t.transferDate) : t.date}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

        </div>

        {/* Last 5 results */}
        <section style={styles.section}>
          <SectionHeader title="Last 5 results" href="/matches" />
          {loading ? (
            <Skeleton rows={5} />
          ) : recent.length === 0 ? (
            <Empty message="No results yet — check back after the first match" />
          ) : (
            <div style={styles.resultsList}>
              {recent.map((m) => {
                const homeTeamId = m.homeTeamId ?? m.homeTeam?.id;
                const awayTeamId = m.awayTeamId ?? m.awayTeam?.id;
                const homeGoals = getResultScore(m, homeTeamId);
                const awayGoals = getResultScore(m, awayTeamId);
                return (
                  <a key={m.id} href={`/matches/${m.id}`} style={styles.resultCard}>
                    <Badge label={divisionLabel(m.homeTeam?.division)} />
                    <div style={styles.resultTeams}>
                      <span style={styles.resultTeam}>{m.homeTeam?.teamName ?? "TBD"}</span>
                      <div style={styles.scoreBox}>
                        <span style={styles.score}>{homeGoals}</span>
                        <span style={styles.scoreDash}>–</span>
                        <span style={styles.score}>{awayGoals}</span>
                      </div>
                      <span style={{ ...styles.resultTeam, textAlign: "right" }}>
                        {m.awayTeam?.teamName ?? "TBD"}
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

// ── Small shared components ───────────────────────────────────────────

function SectionHeader({ title, href }) {
  return (
    <div style={styles.sectionHeader}>
      <h2 style={styles.sectionTitle}>{title}</h2>
      {href ? <a href={href} style={styles.sectionMore}>See all →</a> : null}
    </div>
  );
}

function Badge({ label }) {
  const colors = {
    Premier: "#f59e0b",
    "1st":   "#16a34a",
    "2nd":   "#3b82f6",
    Amateur: "#8b5cf6",
  };
  const c = colors[label] ?? "#6b7280";
  return (
    <span
      style={{
        fontSize: "11px",
        fontWeight: 600,
        padding: "2px 8px",
        borderRadius: "4px",
        background: c + "1a",
        color: c,
        border: `1px solid ${c}33`,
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
      <span style={styles.emptyIcon}>·  ·  ·</span>
      <p style={styles.emptyText}>{message}</p>
    </div>
  );
}

function Skeleton({ rows = 3 }) {
  return (
    <div style={styles.cardList}>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} style={styles.skeletonCard}>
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
      <div style={{
        ...styles.mediaIconWrap,
        background: hovered ? `${accent}20` : `${accent}18`,
        color: accent,
        boxShadow: hovered ? `0 0 24px ${accent}24` : "none",
      }}>
        {icon}
      </div>
      <div style={styles.mediaCopy}>
        <span style={styles.mediaLabel}>{label}</span>
        <span style={styles.mediaSub}>{sublabel}</span>
      </div>
    </a>
  );
}

function HeroActionButton({ href, variant, children }) {
  const [hovered, setHovered] = useState(false);
  const isPrimary = variant === "primary";

  return (
    <a
      href={href}
      style={{
        ...(isPrimary ? styles.btnPrimary : styles.btnGhost),
        ...(hovered
          ? (isPrimary ? styles.btnPrimaryHover : styles.btnGhostHover)
          : null),
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {children}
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

// ── Styles ────────────────────────────────────────────────────────────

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

  // Hero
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
    transition: "transform 160ms ease, box-shadow 160ms ease, background 160ms ease, border-color 160ms ease, color 160ms ease",
  },
  btnPrimaryHover: {
    background: "#1cc057",
    boxShadow: "0 0 0 1px rgba(74, 222, 128, 0.28), 0 0 28px rgba(34,197,94,0.45), 0 12px 30px rgba(22,163,74,0.22)",
    transform: "translateY(-1px)",
  },
  btnGhost: {
    background: "rgba(255,255,255,0.02)",
    color: "#cbd5e1",
    padding: "12px 28px",
    borderRadius: "10px",
    fontWeight: 500,
    fontSize: "15px",
    textDecoration: "none",
    border: "1px solid #1f2937",
    transition: "transform 160ms ease, box-shadow 160ms ease, background 160ms ease, border-color 160ms ease, color 160ms ease",
  },
  btnGhostHover: {
    background: "rgba(255,255,255,0.045)",
    color: "#f3f4f6",
    border: "1px solid rgba(75,85,99,0.9)",
    boxShadow: "0 0 0 1px rgba(75,85,99,0.2), 0 0 22px rgba(31,41,55,0.32)",
    transform: "translateY(-1px)",
  },

  // Error
  errorBanner: {
    background: "rgba(239,68,68,0.08)",
    border: "1px solid rgba(239,68,68,0.2)",
    borderRadius: "8px",
    color: "#f87171",
    fontSize: "13px",
    padding: "10px 16px",
    marginBottom: "2rem",
  },

  // Sections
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

  // Division grid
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
  divisionDesc:  { fontSize: "13px", color: "#6b7280" },
  divisionTeams: { fontSize: "12px", color: "#4b5563", marginTop: "4px" },

  // Layout
  twoCol: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: "2rem",
  },

  // Cards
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

  // Transfers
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
  transferFrom:  { color: "#6b7280" },
  transferArrow: { color: "#16a34a", fontSize: "12px" },
  transferTo:    { color: "#d1d5db", fontWeight: 500 },
  transferDate:  { fontSize: "12px", color: "#4b5563" },

  // Results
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
  score:     { fontSize: "16px", fontWeight: 700, color: "#f9fafb" },
  scoreDash: { fontSize: "14px", color: "#4b5563" },

  // Empty state
  empty: {
    padding: "2rem",
    textAlign: "center",
    background: "rgba(255,255,255,0.02)",
    border: "1px solid rgba(255,255,255,0.05)",
    borderRadius: "10px",
  },
  emptyIcon: { display: "block", color: "#374151", fontSize: "18px", marginBottom: "8px" },
  emptyText: { fontSize: "13px", color: "#4b5563", margin: 0 },

  // Skeleton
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
