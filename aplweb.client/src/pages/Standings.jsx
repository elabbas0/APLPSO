import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import Aurora from "../components/Aurora";
import AutoFitText from "../components/AutoFitText";
import Navbar from "../components/Navbar";
import TeamMark from "../components/TeamMark";
import { getAuthHeaders } from "../lib/auth";
import { useI18n } from "../lib/i18n";

const LEADERBOARD_CONFIG = [
  { key: "mostGoals", titleKey: "standings.mostGoals" },
  { key: "mostAssists", titleKey: "standings.mostAssists" },
  { key: "mostSaves", titleKey: "standings.mostSaves" },
];

function normalizeDivision(division) {
  const value = String(division ?? "").toLowerCase();
  if (value.includes("premier")) return "premier";
  if (value.includes("1") || value.includes("first") || value.includes("birinci")) return "first";
  if (value.includes("2") || value.includes("second") || value.includes("ikinci")) return "second";
  return "amateur";
}

function getMovementRule(division, t) {
  switch (normalizeDivision(division)) {
    case "premier":
      return t("standings.premierMovementRule");
    case "first":
      return t("standings.firstMovementRule");
    case "second":
      return t("standings.secondMovementRule");
    default:
      return t("standings.amateurMovementRule");
  }
}

function getMovementZone(division, index, total, t) {
  const normalized = normalizeDivision(division);
  const isFirst = index === 0;
  const isLast = total > 0 && index === total - 1;
  const isSecondFromBottom = total > 2 && index === total - 2;

  if (normalized === "premier" && isLast) {
    return { label: t("standings.relegationZone"), rowStyle: "relegationRow", pillStyle: "relegationPill" };
  }

  if (normalized === "first") {
    if (isFirst) return { label: t("standings.promotionZone"), rowStyle: "promotionRow", pillStyle: "promotionPill" };
    if (isLast) return { label: t("standings.relegationZone"), rowStyle: "relegationRow", pillStyle: "relegationPill" };
    if (isSecondFromBottom) return { label: t("standings.playoffZone"), rowStyle: "playoffRow", pillStyle: "playoffPill" };
  }

  if (normalized === "second") {
    if (isFirst) return { label: t("standings.promotionZone"), rowStyle: "promotionRow", pillStyle: "promotionPill" };
    if (index === 1) return { label: t("standings.playoffZone"), rowStyle: "playoffRow", pillStyle: "playoffPill" };
  }

  if (normalized === "amateur" && isFirst) {
    return { label: t("standings.promotionCandidate"), rowStyle: "promotionRow", pillStyle: "promotionPill" };
  }

  return null;
}

export default function Standings() {
  const { t } = useI18n();
  const [standings, setStandings] = useState(null);
  const [activeDivision, setActiveDivision] = useState("Premier");
  const [expandedBoards, setExpandedBoards] = useState({});
  const [hoveredTeamId, setHoveredTeamId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    loadStandings();
  }, []);

  async function loadStandings() {
    setLoading(true);
    setError("");

    try {
      const res = await fetch("/api/standings", { headers: getAuthHeaders() });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.message ?? t("standings.couldNotLoad"));

      setStandings(body);
      const firstDivision = body?.tables?.[0]?.division;
      if (firstDivision) setActiveDivision(firstDivision);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  const activeTable = useMemo(() => {
    return standings?.tables?.find((table) => table.division === activeDivision);
  }, [standings, activeDivision]);

  return (
    <div style={s.root}>
      <Aurora />
      <Navbar />
      <main style={s.main}>
        <header style={s.header}>
          <p style={s.kicker}>{t("standings.kicker")}</p>
          <h1 style={s.title}>{t("standings.title")}</h1>
          <p style={s.subtitle}>
            {t("standings.subtitle")}
          </p>
        </header>

        {error && <div style={s.error}>{error}</div>}

        {loading ? (
          <div style={s.empty}>{t("standings.loading")}</div>
        ) : !standings ? (
          <div style={s.empty}>{t("standings.noData")}</div>
        ) : (
          <>
            <section style={s.leaderboardGrid}>
              {LEADERBOARD_CONFIG.map((board) => {
                const entries = standings.leaderboards?.[board.key] ?? [];
                const expanded = expandedBoards[board.key] === true;

                return (
                  <article key={board.key} style={s.leaderboardCard} className="apl-hover-card">
                    <button
                      type="button"
                      style={s.boardToggle}
                      onClick={() => {
                        if (entries.length <= 3) return;
                        setExpandedBoards((prev) => ({ ...prev, [board.key]: !expanded }));
                      }}
                    >
                      <span style={s.cardKicker}>{t(board.titleKey)}</span>
                      {entries.length > 3 && (
                        <span style={s.boardToggleMeta}>
                          {expanded ? t("standings.top10") : t("standings.top3")}
                          <span
                            style={{
                              ...s.boardChevron,
                              transform: expanded ? "rotate(180deg)" : "rotate(0deg)",
                            }}
                          >
                            ▾
                          </span>
                        </span>
                      )}
                    </button>

                    <div
                      style={{
                        ...s.leaderboardListWrap,
                        maxHeight: expanded ? "820px" : "244px",
                      }}
                    >
                      <div style={s.leaderboardList}>
                        {entries.length === 0 ? (
                          <p style={s.emptySmall}>{t("standings.noPlayerStats")}</p>
                        ) : entries.slice(0, 10).map((player, index) => (
                          <Link key={`${board.key}-${player.userId}`} to={`/profile/${player.userId}`} style={s.playerRow}>
                            <span style={s.rankNo}>{index + 1}</span>
                            {player.avatarURL ? (
                              <img src={player.avatarURL} alt={player.username} style={s.playerAvatar} />
                            ) : (
                              <span style={s.playerFallback}>{player.username.slice(0, 2).toUpperCase()}</span>
                            )}
                            <div style={s.playerCopy}>
                              <strong style={s.playerName}>{player.username}</strong>
                              <span style={s.playerMeta}>{player.teamName ?? t("common.freeAgent")} / {Math.round(player.averageRating)} OVR</span>
                            </div>
                            <strong style={s.playerValue}>{player.value}</strong>
                          </Link>
                        ))}
                      </div>
                    </div>
                  </article>
                );
              })}
            </section>

            <section style={s.tableSection}>
              <div style={s.divisionTabs}>
                {(standings.tables ?? []).map((table) => (
                  <button
                    key={table.division}
                    type="button"
                    onClick={() => setActiveDivision(table.division)}
                    style={{
                      ...s.divisionTab,
                      ...(activeDivision === table.division ? s.divisionTabActive : null),
                    }}
                  >
                    {table.division}
                  </button>
                ))}
              </div>

              <div style={s.movementCard}>
                <div>
                  <p style={s.movementEyebrow}>{t("standings.movementEyebrow")}</p>
                  <h2 style={s.movementTitle}>{t("standings.movementTitle")}</h2>
                </div>
                <p style={s.movementText}>{getMovementRule(activeDivision, t)}</p>
              </div>

              <article style={s.tableCard} className="apl-hover-card">
                <div style={s.tableHeaderRow}>
                  <span>#</span>
                  <span>{t("standings.team")}</span>
                  <span style={s.tableStatHead}>{t("standings.played")}</span>
                  <span style={s.tableStatHead}>{t("standings.wins")}</span>
                  <span style={s.tableStatHead}>{t("standings.draws")}</span>
                  <span style={s.tableStatHead}>{t("standings.losses")}</span>
                  <span style={s.tableStatHead}>{t("standings.goalsFor")}</span>
                  <span style={s.tableStatHead}>{t("standings.goalsAgainst")}</span>
                  <span style={s.tableStatHead}>{t("standings.goalDifference")}</span>
                  <span style={s.tableStatHead}>{t("standings.points")}</span>
                </div>

                {!activeTable?.rows?.length ? (
                  <p style={s.emptySmall}>{t("standings.noTeams")}</p>
                ) : activeTable.rows.map((team, index) => {
                  const zone = getMovementZone(activeTable.division, index, activeTable.rows.length, t);

                  return (
                    <Link
                      key={team.teamId}
                      to={`/teams/${team.teamId}`}
                      onPointerEnter={() => setHoveredTeamId(team.teamId)}
                      onPointerLeave={() => setHoveredTeamId(null)}
                      onBlur={() => setHoveredTeamId((current) => (current === team.teamId ? null : current))}
                      style={{
                        ...s.tableRow,
                        ...(index === 0 ? s.firstPlaceRow : null),
                        ...(zone ? s[zone.rowStyle] : null),
                      }}
                    >
                      <span style={s.rankCell}>{index + 1}</span>
                      <div
                        style={{
                          ...s.teamCell,
                          ...(hoveredTeamId === team.teamId ? s.teamCellHover : null),
                        }}
                      >
                        {team.teamLogo ? (
                          <img
                            src={team.teamLogo}
                            alt={team.teamName}
                            style={{
                              ...s.teamLogo,
                              ...(hoveredTeamId === team.teamId ? s.teamLogoHover : null),
                            }}
                          />
                        ) : (
                          <span
                            style={{
                              ...s.teamLogoFallback,
                              ...(hoveredTeamId === team.teamId ? s.teamLogoHover : null),
                            }}
                          >
                            <TeamMark
                              teamName={team.teamName}
                              teamAbbreviation={team.teamAbbreviation}
                              color="#dcfce7"
                              maxFontSize={10}
                              minFontSize={7}
                            />
                          </span>
                        )}
                        <div style={s.teamTextWrap}>
                          <AutoFitText
                            as="strong"
                            text={team.teamName}
                            maxFontSize={14}
                            minFontSize={9}
                            style={{
                              ...s.teamName,
                              ...(hoveredTeamId === team.teamId ? s.teamNameHover : null),
                            }}
                          />
                          {zone && (
                            <span style={{ ...s.zonePill, ...s[zone.pillStyle] }}>
                              {zone.label}
                            </span>
                          )}
                        </div>
                      </div>
                      <span style={s.tableStatCell}>{team.played}</span>
                      <span style={s.tableStatCell}>{team.wins}</span>
                      <span style={s.tableStatCell}>{team.draws}</span>
                      <span style={s.tableStatCell}>{team.losses}</span>
                      <span style={s.tableStatCell}>{team.goalsFor}</span>
                      <span style={s.tableStatCell}>{team.goalsAgainst}</span>
                      <span style={s.tableStatCell}>{team.goalDifference > 0 ? `+${team.goalDifference}` : team.goalDifference}</span>
                      <strong style={s.points}>{team.points}</strong>
                    </Link>
                  );
                })}
              </article>
            </section>
          </>
        )}
      </main>
    </div>
  );
}

const s = {
  root: { minHeight: "100vh", background: "#060a06", color: "#e5e7eb", fontFamily: "'DM Sans', sans-serif" },
  main: { position: "relative", zIndex: 1, maxWidth: "1180px", margin: "0 auto", padding: "128px 1.5rem 4rem" },
  header: { marginBottom: "1.5rem" },
  kicker: { color: "#7ff0a0", fontSize: "12px", fontWeight: 800, letterSpacing: "0.14em", textTransform: "uppercase", marginBottom: "0.75rem" },
  title: { margin: 0, color: "#f7fff8", fontSize: "clamp(34px, 4.2vw, 52px)", lineHeight: 0.95, letterSpacing: "-0.05em" },
  subtitle: { marginTop: "0.9rem", maxWidth: "660px", color: "#9aa8a0", fontSize: "14px", lineHeight: 1.55 },
  error: { marginBottom: "1rem", padding: "14px 16px", borderRadius: "16px", border: "1px solid rgba(239,68,68,0.18)", background: "rgba(127,29,29,0.12)", color: "#fecaca", fontSize: "13px" },
  empty: { color: "#9aa8a0", fontSize: "14px" },
  emptySmall: { color: "#9aa8a0", fontSize: "13px", margin: 0 },
  leaderboardGrid: { display: "none", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "0.8rem", marginBottom: "0.9rem" },
  leaderboardCard: { borderRadius: "20px", border: "1px solid rgba(255,255,255,0.08)", background: "rgba(9,16,11,0.94)", padding: "0.9rem" },
  boardToggle: { width: "100%", border: 0, background: "transparent", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "1rem", marginBottom: "0.8rem", textAlign: "left", color: "inherit" },
  cardKicker: { color: "#f2f8f3", fontSize: "16px", fontWeight: 800, letterSpacing: "-0.04em" },
  boardToggleMeta: { display: "inline-flex", alignItems: "center", gap: "8px", color: "#7ff0a0", fontSize: "11px", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.1em" },
  boardChevron: { display: "inline-block", fontSize: "14px", transition: "transform 0.24s ease" },
  leaderboardListWrap: { overflow: "hidden", transition: "max-height 0.35s ease" },
  leaderboardList: { display: "flex", flexDirection: "column", gap: "0.45rem" },
  playerRow: { display: "flex", alignItems: "center", gap: "0.65rem", padding: "0.55rem 0.6rem", borderRadius: "16px", border: "1px solid rgba(255,255,255,0.06)", background: "rgba(255,255,255,0.03)" },
  rankNo: { width: "26px", color: "#7ff0a0", fontSize: "13px", fontWeight: 800 },
  playerAvatar: { width: "38px", height: "38px", borderRadius: "50%", objectFit: "cover", border: "1px solid rgba(74,222,128,0.18)" },
  playerFallback: { width: "38px", height: "38px", borderRadius: "50%", display: "grid", placeItems: "center", background: "rgba(22,163,74,0.14)", color: "#dcfce7", fontSize: "12px", fontWeight: 800, border: "1px solid rgba(74,222,128,0.18)" },
  playerCopy: { minWidth: 0, flex: 1 },
  playerName: { display: "block", color: "#f8fef9", fontSize: "14px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" },
  playerMeta: { display: "block", marginTop: "2px", color: "#849189", fontSize: "12px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" },
  playerValue: { color: "#f8fef9", fontSize: "19px", lineHeight: 1 },
  tableSection: { borderRadius: "24px", border: "1px solid rgba(255,255,255,0.08)", background: "rgba(5,10,7,0.88)", padding: "0.85rem" },
  divisionTabs: { display: "flex", gap: "0.5rem", flexWrap: "wrap", marginBottom: "0.8rem" },
  divisionTab: { border: "1px solid rgba(255,255,255,0.08)", borderRadius: "999px", background: "rgba(255,255,255,0.03)", color: "#9aa8a0", padding: "9px 14px", fontSize: "11px", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em" },
  divisionTabActive: { background: "rgba(22,163,74,0.14)", borderColor: "rgba(74,222,128,0.22)", color: "#dcfce7" },
  movementCard: { marginBottom: "0.85rem", borderRadius: "18px", border: "1px solid rgba(255,255,255,0.08)", background: "linear-gradient(135deg, rgba(13,25,17,0.94), rgba(9,16,11,0.9))", padding: "0.85rem 0.95rem", display: "grid", gridTemplateColumns: "minmax(180px, 0.36fr) minmax(0, 1fr)", gap: "0.8rem", alignItems: "center" },
  movementEyebrow: { margin: "0 0 0.25rem", color: "#7ff0a0", fontSize: "10px", fontWeight: 900, textTransform: "uppercase", letterSpacing: "0.14em" },
  movementTitle: { margin: 0, color: "#f8fef9", fontSize: "16px", letterSpacing: "-0.03em" },
  movementText: { margin: 0, color: "#a8b5ad", fontSize: "13px", lineHeight: 1.55 },
  tableCard: { borderRadius: "18px", border: "1px solid rgba(255,255,255,0.08)", background: "rgba(9,16,11,0.92)", padding: "0.6rem" },
  tableHeaderRow: { display: "grid", gridTemplateColumns: "34px minmax(220px, 1fr) 34px 34px 34px 34px 42px 42px 44px 52px", gap: "0.35rem", padding: "0.6rem 0.7rem", color: "#7a8880", fontSize: "10px", fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", alignItems: "center" },
  tableRow: { display: "grid", gridTemplateColumns: "34px minmax(220px, 1fr) 34px 34px 34px 34px 42px 42px 44px 52px", gap: "0.35rem", alignItems: "center", padding: "0.6rem 0.7rem", borderRadius: "14px", border: "1px solid rgba(255,255,255,0.05)", background: "rgba(255,255,255,0.025)", marginBottom: "0.45rem", color: "#d8e1dc", fontSize: "13px", textDecoration: "none", outline: "none", transition: "border-color 0.18s ease, background 0.18s ease, transform 0.18s ease", WebkitTapHighlightColor: "transparent" },
  firstPlaceRow: { borderColor: "rgba(134,239,172,0.24)", background: "linear-gradient(90deg, rgba(34,197,94,0.1), rgba(255,255,255,0.03))", boxShadow: "0 0 0 1px rgba(34,197,94,0.06), 0 0 24px rgba(34,197,94,0.1)" },
  promotionRow: { borderColor: "rgba(74,222,128,0.28)", background: "linear-gradient(90deg, rgba(22,163,74,0.14), rgba(255,255,255,0.026))", boxShadow: "0 0 0 1px rgba(34,197,94,0.06), 0 0 22px rgba(34,197,94,0.12)" },
  playoffRow: { borderColor: "rgba(251,191,36,0.3)", background: "linear-gradient(90deg, rgba(120,53,15,0.17), rgba(255,255,255,0.026))", boxShadow: "0 0 0 1px rgba(251,191,36,0.05), 0 0 22px rgba(251,191,36,0.12)" },
  relegationRow: { borderColor: "rgba(248,113,113,0.42)", background: "linear-gradient(90deg, rgba(127,29,29,0.23), rgba(255,255,255,0.024))", boxShadow: "0 0 0 1px rgba(239,68,68,0.09), 0 0 30px rgba(239,68,68,0.22)" },
  rankCell: { color: "#7ff0a0", fontWeight: 800 },
  teamCell: { minWidth: 0, display: "flex", alignItems: "center", gap: "0.6rem", transition: "transform 0.2s ease, filter 0.2s ease" },
  teamCellHover: { transform: "translateX(4px)", filter: "drop-shadow(0 0 10px rgba(74,222,128,0.12))" },
  teamLogo: { width: "32px", height: "32px", borderRadius: "10px", objectFit: "cover", border: "1px solid rgba(74,222,128,0.18)", transition: "transform 0.2s ease" },
  teamLogoFallback: { width: "32px", height: "32px", borderRadius: "10px", display: "grid", placeItems: "center", background: "rgba(22,163,74,0.14)", color: "#dcfce7", fontSize: "10px", fontWeight: 800, border: "1px solid rgba(74,222,128,0.18)", transition: "transform 0.2s ease" },
  teamLogoHover: { transform: "scale(1.04)" },
  teamTextWrap: { minWidth: 0, display: "flex", flexDirection: "column", gap: "3px" },
  teamName: { color: "#f8fef9", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", transition: "color 0.2s ease, text-shadow 0.2s ease" },
  teamNameHover: { color: "#ffffff", textShadow: "0 0 14px rgba(134,239,172,0.22)" },
  zonePill: { width: "fit-content", borderRadius: "999px", padding: "2px 7px", fontSize: "9px", fontWeight: 900, letterSpacing: "0.08em", textTransform: "uppercase" },
  promotionPill: { color: "#bbf7d0", background: "rgba(22,163,74,0.18)", border: "1px solid rgba(74,222,128,0.2)" },
  playoffPill: { color: "#fde68a", background: "rgba(180,83,9,0.18)", border: "1px solid rgba(251,191,36,0.24)" },
  relegationPill: { color: "#fecaca", background: "rgba(127,29,29,0.34)", border: "1px solid rgba(248,113,113,0.32)" },
  tableStatHead: { textAlign: "center" },
  tableStatCell: { textAlign: "center" },
  points: { color: "#f8fef9", fontSize: "15px", textAlign: "center" },
};
