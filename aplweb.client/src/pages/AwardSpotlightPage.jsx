import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import Aurora from "../components/Aurora";
import AutoFitText from "../components/AutoFitText";
import Navbar from "../components/Navbar";
import {
  fetchAwardsData,
  getAvailableMatchdays,
  getInitials,
  getPlayerOfTheMonth,
  getPlayerOfTheMonthContenders,
  getTeamOfTheWeek,
  getTeamOfTheWeekContenders,
} from "../lib/awards";

const TOTW_LAYOUT = {
  gk: { left: "50%", top: "82%" },
  lb: { left: "18%", top: "56%" },
  rb: { left: "82%", top: "56%" },
  cm: { left: "50%", top: "48%" },
  lw: { left: "24%", top: "21%" },
  rw: { left: "76%", top: "21%" },
};

export default function AwardSpotlightPage({ type }) {
  const [leaderboards, setLeaderboards] = useState({});
  const [tables, setTables] = useState([]);
  const [matches, setMatches] = useState([]);
  const [teamOfTheWeekData, setTeamOfTheWeekData] = useState({ matchday: 0, lineup: [] });
  const [selectedMatchday, setSelectedMatchday] = useState(0);
  const [selectedTotwPlayer, setSelectedTotwPlayer] = useState(null);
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

  const isTeam = type === "team";
  const matchdays = useMemo(
    () => getAvailableMatchdays(matches, teamOfTheWeekData),
    [matches, teamOfTheWeekData]
  );

  useEffect(() => {
    if (!isTeam) {
      return;
    }

    setSelectedMatchday((current) => {
      if (matchdays.length === 0) {
        return 0;
      }

      return matchdays.includes(current) ? current : matchdays[0];
    });
  }, [isTeam, matchdays]);

  const winner = useMemo(
    () => (isTeam
      ? getTeamOfTheWeek(matches, tables, selectedMatchday, teamOfTheWeekData)
      : getPlayerOfTheMonth(leaderboards)),
    [isTeam, leaderboards, matches, selectedMatchday, tables, teamOfTheWeekData]
  );

  const contenders = useMemo(
    () => (isTeam
      ? getTeamOfTheWeekContenders(matches, tables, selectedMatchday, teamOfTheWeekData)
      : getPlayerOfTheMonthContenders(leaderboards)),
    [isTeam, leaderboards, matches, selectedMatchday, tables, teamOfTheWeekData]
  );

  useEffect(() => {
    if (!isTeam) {
      setSelectedTotwPlayer(null);
      return;
    }

    setSelectedTotwPlayer((current) => {
      if (!current || !winner?.lineup?.length) {
        return null;
      }

      return winner.lineup.find((player) => player.userId === current.userId && player.slotKey === current.slotKey) ?? null;
    });
  }, [isTeam, winner]);

  const page = isTeam
    ? {
        title: "Team of the Week",
        sub: "Best-performing VI of the selected matchday, chosen from match scores with table position as the tie-break.",
        badge: "Matchday lineup",
      }
    : {
        title: "Player of the Month",
        sub: "Current standout player based on the strongest available ratings.",
        badge: "Monthly spotlight",
      };

  return (
    <div style={s.root}>
      <Aurora />
      <Navbar />
      <main style={s.main}>
        <div style={s.header}>
          <div>
            <h1 style={s.title}>{page.title}</h1>
            <p style={s.sub}>{page.sub}</p>
          </div>
          <Link to="/awards" style={s.backLink}>Back to awards</Link>
        </div>

        {error && <div style={s.error}>{error}</div>}

        {loading ? (
          <div style={s.empty}>Loading highlight...</div>
        ) : !winner ? (
          <div style={s.empty}>No highlight available yet.</div>
        ) : isTeam ? (
          <>
            <div style={s.winnerCard}>
              <span style={s.badge}>{page.badge}</span>
              <div style={s.totwHeader}>
                <div style={s.headerCopy}>
                  <strong style={s.name}>Matchday {winner.matchday} selection</strong>
                  <p style={s.meta}>Score-led lineup with one player locked into each role.</p>
                </div>
                <div style={s.stats}>
                  <div style={s.statBox}>
                    <span style={s.statLabel}>Lineup</span>
                    <strong style={s.statValue}>{winner.lineup.length}/6</strong>
                  </div>
                  <div style={s.statBox}>
                    <span style={s.statLabel}>Mode</span>
                    <strong style={s.statValueSmall}>Score</strong>
                  </div>
                </div>
              </div>

              {matchdays.length > 0 && (
                <div style={s.matchdayBlock}>
                  <span style={s.matchdayLabel}>Choose matchday</span>
                  <div style={s.matchdayRail}>
                    {matchdays.map((matchday) => (
                      <button
                        key={matchday}
                        type="button"
                        style={{
                          ...s.matchdayChip,
                          ...(matchday === winner.matchday ? s.matchdayChipActive : null),
                        }}
                        onClick={() => setSelectedMatchday(matchday)}
                      >
                        <span style={s.matchdayChipMeta}>MD</span>
                        <strong style={s.matchdayChipValue}>{matchday}</strong>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <section style={s.pitchCard}>
              <div style={s.pitch}>
                <div style={s.pitchCenterCircle} />
                <div style={s.pitchHalfLine} />
                <div style={s.pitchBoxTop} />
                <div style={s.pitchBoxBottom} />

                {winner.lineup.map((player) => {
                  const layout = TOTW_LAYOUT[player.slotKey] ?? { left: "50%", top: "50%" };
                  const isSelected = selectedTotwPlayer?.userId === player.userId && selectedTotwPlayer?.slotKey === player.slotKey;
                  return (
                    <button
                      key={player.slotKey}
                      type="button"
                      onClick={() => setSelectedTotwPlayer((current) => current?.userId === player.userId && current?.slotKey === player.slotKey ? null : player)}
                      style={{
                        ...s.pitchPlayer,
                        left: layout.left,
                        top: layout.top,
                        ...(isSelected ? s.pitchPlayerActive : null),
                      }}
                      className="apl-hover-card"
                    >
                      <TotwFutPitchCard player={player} selected={isSelected} />
                    </button>
                  );
                })}
              </div>
            </section>

            <div style={s.sectionHeader}>
              <h2 style={s.sectionTitle}>Players</h2>
            </div>

            <div style={s.list}>
              {contenders.map((entry, index) => (
                <button
                  key={`${entry.slotKey}-${entry.userId}`}
                  type="button"
                  onClick={() => setSelectedTotwPlayer((current) => current?.userId === entry.userId && current?.slotKey === entry.slotKey ? null : entry)}
                  style={{
                    ...s.row,
                    ...(selectedTotwPlayer?.userId === entry.userId && selectedTotwPlayer?.slotKey === entry.slotKey ? s.rowActive : null),
                  }}
                  className="apl-hover-card"
                >
                  <div style={s.rowLeft}>
                    <span style={s.rank}>{index + 1}</span>
                    {entry.avatarURL ? (
                      <img src={entry.avatarURL} alt={entry.username} style={s.rowAvatar} />
                    ) : (
                      <span style={s.rowFallback}>{getInitials(entry.username)}</span>
                    )}
                    <div style={s.rowCopy}>
                      <AutoFitText text={entry.username} maxFontSize={14} minFontSize={10} style={s.rowName} />
                      <span style={s.rowMeta}>{entry.slotLabel} · {entry.teamName ?? "Free agent"}</span>
                    </div>
                  </div>
                  <div style={s.rowMetrics}>
                    <span style={s.rowScore}>Score {entry.score ?? 0}</span>
                    <strong style={s.rowValue}>{Math.round(entry.rating)} OVR</strong>
                  </div>
                </button>
              ))}
            </div>
            <TotwPlayerDrawer player={selectedTotwPlayer} onClose={() => setSelectedTotwPlayer(null)} />
          </>
        ) : (
          <>
            <div style={s.winnerCard}>
              <span style={s.badge}>{page.badge}</span>
              <div style={s.winnerRow}>
                <Link to={`/profile/${winner.userId}`} style={s.identity}>
                  {winner.avatarURL ? (
                    <img src={winner.avatarURL} alt={winner.username} style={s.avatar} />
                  ) : (
                    <div style={s.fallback}>{getInitials(winner.username)}</div>
                  )}
                  <div style={s.identityCopy}>
                    <AutoFitText text={winner.username} maxFontSize={22} minFontSize={14} style={s.name} />
                    <p style={s.meta}>{winner.teamName ?? "Free agent"}</p>
                  </div>
                </Link>

                <div style={s.stats}>
                  <div style={s.statBox}>
                    <span style={s.statLabel}>OVR</span>
                    <strong style={s.statValue}>{Math.round(winner.averageRating)}</strong>
                  </div>
                  <div style={s.statBox}>
                    <span style={s.statLabel}>Form</span>
                    <strong style={s.statValueSmall}>Top</strong>
                  </div>
                </div>
              </div>
            </div>

            <div style={s.sectionHeader}>
              <h2 style={s.sectionTitle}>Contenders</h2>
            </div>

            <div style={s.list}>
              {contenders.map((entry, index) => (
                <Link key={`${entry.userId}-${index}`} to={`/profile/${entry.userId}`} style={s.row} className="apl-hover-card">
                  <div style={s.rowLeft}>
                    <span style={s.rank}>{index + 1}</span>
                    {entry.avatarURL ? (
                      <img src={entry.avatarURL} alt={entry.username} style={s.rowAvatar} />
                    ) : (
                      <span style={s.rowFallback}>{getInitials(entry.username)}</span>
                    )}
                    <div style={s.rowCopy}>
                      <AutoFitText text={entry.username} maxFontSize={14} minFontSize={10} style={s.rowName} />
                      <span style={s.rowMeta}>{entry.teamName ?? "Free agent"} · {Math.round(entry.averageRating)} OVR</span>
                    </div>
                  </div>
                  <strong style={s.rowValue}>{entry.value}</strong>
                </Link>
              ))}
            </div>
          </>
        )}
      </main>
    </div>
  );
}

function TotwFutPitchCard({ player, selected }) {
  const photoUrl = getTotwCardPhoto(player);
  const [photoFailed, setPhotoFailed] = useState(false);
  const [teamLogoFailed, setTeamLogoFailed] = useState(false);
  const attributes = getTotwCardAttributes(player);
  const showPhoto = Boolean(photoUrl) && !photoFailed;
  const teamLogo = String(player?.teamLogo ?? "").trim();
  const showTeamLogo = Boolean(teamLogo) && !teamLogoFailed;
  const teamLabel = player?.teamAbbreviation || getInitials(player?.teamName || "FA");

  useEffect(() => {
    setPhotoFailed(false);
  }, [photoUrl]);

  useEffect(() => {
    setTeamLogoFailed(false);
  }, [teamLogo]);

  return (
    <div style={s.totwFutWrap}>
      <div
        style={{
          ...s.totwFutCard,
          ...(selected ? s.totwFutCardActive : null),
        }}
      >
        <div style={s.totwFutBackground} />
        <div style={s.totwFutRatingBox}>
          <span style={s.totwFutRating}>{formatTotwCardOverall(player)}</span>
          <span style={s.totwFutPosition}>{normalizePosition(player.position) || "SUB"}</span>
        </div>
        <div style={s.totwFutPhotoWrap}>
          {showPhoto ? (
            <img src={photoUrl} alt="" style={s.totwFutPhoto} onError={() => setPhotoFailed(true)} />
          ) : (
            <span style={s.totwFutInitials}>{getInitials(player.username)}</span>
          )}
        </div>
        <div style={s.totwFutTeamBadge} title={player?.teamName ?? "Free agent"}>
          {showTeamLogo ? (
            <img src={teamLogo} alt="" style={s.totwFutTeamLogo} onError={() => setTeamLogoFailed(true)} />
          ) : (
            <span style={s.totwFutTeamFallback}>{teamLabel}</span>
          )}
        </div>
        <AutoFitText
          text={player.username}
          maxFontSize={10}
          minFontSize={7}
          style={s.totwFutName}
        />
        <div style={s.totwFutStats}>
          <span style={s.totwFutStat}><strong style={s.totwFutStatValue}>{attributes.shooting}</strong><em style={s.totwFutStatLabel}>SHO</em></span>
          <span style={s.totwFutStat}><strong style={s.totwFutStatValue}>{attributes.dribbling}</strong><em style={s.totwFutStatLabel}>DRI</em></span>
          <span style={s.totwFutStat}><strong style={s.totwFutStatValue}>{attributes.defence}</strong><em style={s.totwFutStatLabel}>DEF</em></span>
        </div>
      </div>
      <div style={s.totwFutMatchStrip}>{formatTotwMatchSpecifics(player)}</div>
    </div>
  );
}

function formatTotwCardOverall(player) {
  if (player?.cardOverallRating != null) {
    return Math.round(player.cardOverallRating);
  }

  if (player?.averageRating != null) {
    return Math.round(player.averageRating);
  }

  return Math.round(player?.rating ?? ((player?.score ?? 0) / 10));
}

function getTotwCardAttributes(player) {
  return {
    shooting: clampTotwCardStat(player?.cardShooting ?? ((player?.goals ?? 0) * 18) + ((player?.shotsOnTarget ?? 0) * 7) + 35),
    dribbling: clampTotwCardStat(player?.cardDribbling ?? ((player?.passes ?? 0) * 1.2) + ((player?.keyPasses ?? 0) * 4) + 34 - ((player?.possessionsLost ?? 0) * 0.2)),
    defence: clampTotwCardStat(player?.cardDefence ?? ((player?.tackles ?? 0) * 4) + ((player?.interceptions ?? 0) * 5) + ((player?.saves ?? 0) * 6) + 30),
  };
}

function clampTotwCardStat(value) {
  return Math.round(Math.max(20, Math.min(99, Number.isFinite(value) ? value : 20)));
}

function formatTotwMatchSpecifics(player) {
  const parts = [`S ${player?.score ?? 0}`];
  if ((player?.goals ?? 0) > 0) parts.push(`G ${player.goals}`);
  if ((player?.assists ?? 0) > 0) parts.push(`A ${player.assists}`);
  if ((player?.saves ?? 0) > 0) parts.push(`SV ${player.saves}`);
  return parts.join(" · ");
}

function getTotwCardPhoto(player) {
  return resolveCardPhotoUrl(player?.cardImageURL) || player?.avatarURL || "";
}

function resolveCardPhotoUrl(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return "";
  if (/^(https?:|data:)/i.test(raw) || raw.startsWith("/")) return raw;
  if (raw.startsWith("api/bot/users/card-photos/")) return `/${raw}`;
  if (/^user-\d+-\d+\.(png|jpe?g|webp|gif)$/i.test(raw)) {
    return `/api/bot/users/card-photos/${raw}`;
  }
  return raw;
}

function normalizePosition(position) {
  return String(position ?? "").trim().toUpperCase();
}

function TotwPlayerDrawer({ player, onClose }) {
  return (
    <>
      <button
        type="button"
        aria-label="Close player stats"
        onClick={onClose}
        style={{
          ...s.drawerBackdrop,
          ...(player ? s.drawerBackdropOpen : s.drawerBackdropClosed),
        }}
      />
      <aside
        style={{
          ...s.drawer,
          ...(player ? s.drawerOpen : s.drawerClosed),
        }}
      >
        <div style={s.drawerTop}>
          <div style={s.drawerTopCopy}>
            <p style={s.drawerKicker}>Matchday performance</p>
            <AutoFitText
              text={player?.username ?? "Select a TOTW player"}
              maxFontSize={24}
              minFontSize={13}
              style={s.drawerTitle}
            />
            {player ? (
              <div style={s.drawerMetaRow}>
                <p style={s.drawerMeta}>{`${player.slotLabel} · Score ${player.score ?? 0}`}</p>
                <span style={s.drawerMetaOverall}>{formatTotwCardOverall(player)} OVR</span>
              </div>
            ) : (
              <p style={s.drawerMeta}>Click a player on the lineup to inspect match stats.</p>
            )}
          </div>
          <button type="button" onClick={onClose} style={s.drawerClose}>
            Close
          </button>
        </div>

        {player ? (
          <>
            <div style={s.drawerHero}>
              {player.avatarURL ? (
                <img src={player.avatarURL} alt={player.username} style={s.drawerAvatar} />
              ) : (
                <div style={s.drawerFallback}>{getInitials(player.username)}</div>
              )}
              <div style={s.drawerHeroCopy}>
                <AutoFitText
                  text={player.username}
                  maxFontSize={16}
                  minFontSize={11}
                  style={s.drawerName}
                />
                {player.teamId ? (
                  <Link to={`/teams/${player.teamId}`} style={s.drawerTeamLink}>
                    {player.teamName ?? "Free agent"}
                  </Link>
                ) : (
                  <span style={s.drawerTeam}>{player.teamName ?? "Free agent"}</span>
                )}
                <div style={s.drawerChipRow}>
                  <span style={s.drawerPrimaryChip}>{player.position}</span>
                </div>
              </div>
            </div>

            <div style={s.drawerActions}>
              <Link to={`/profile/${player.userId}`} style={s.drawerActionPrimary}>Player profile</Link>
            </div>

            <div style={s.drawerStatsGrid}>
              {[
                ["Goals", player.goals],
                ["Assists", player.assists],
                ["Passes", player.passes],
                ["Key passes", player.keyPasses],
                ["Shots", player.shots],
                ["On target", player.shotsOnTarget],
                ["Tackles", player.tackles],
                ["Key tackles", player.keyTackles],
                ["Interceptions", player.interceptions],
                ["Key interceptions", player.keyInterceptions],
                ["Possession lost", player.possessionsLost],
                ["Saves", player.saves],
                ["Catches", player.catches],
              ].map(([label, value]) => (
                <div key={label} style={s.drawerStatCard}>
                  <span style={s.drawerStatLabel}>{label}</span>
                  <strong style={s.drawerStatValue}>{value ?? 0}</strong>
                </div>
              ))}
            </div>
          </>
        ) : (
          <div style={s.drawerEmpty}>Select any lineup player to open a right-side stat panel.</div>
        )}
      </aside>
    </>
  );
}

const s = {
  root: { minHeight: "100vh", background: "#060a06", fontFamily: "'DM Sans', sans-serif", color: "#e5e7eb" },
  main: { position: "relative", zIndex: 1, maxWidth: "1180px", margin: "0 auto", padding: "120px 2rem 4rem" },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-end",
    gap: "1rem",
    marginBottom: "1.2rem",
    flexWrap: "wrap",
  },
  title: { fontSize: "clamp(28px,4vw,42px)", fontWeight: 700, margin: "0 0 8px", color: "#f9fafb" },
  sub: { margin: 0, color: "#6b7280", fontSize: "14px", maxWidth: "760px", lineHeight: 1.6 },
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
  winnerCard: {
    background: "rgba(255,255,255,0.03)",
    border: "1px solid rgba(255,255,255,0.06)",
    borderRadius: "18px",
    padding: "1rem 1.1rem",
    marginBottom: "1rem",
  },
  badge: {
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
  totwHeader: {
    display: "flex",
    justifyContent: "space-between",
    gap: "16px",
    flexWrap: "wrap",
    alignItems: "center",
  },
  headerCopy: { minWidth: 0, flex: 1 },
  winnerRow: {
    display: "flex",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: "16px",
    alignItems: "center",
  },
  identity: { display: "flex", alignItems: "center", gap: "12px", minWidth: 0 },
  identityCopy: { minWidth: 0, flex: 1 },
  avatar: { width: "58px", height: "58px", borderRadius: "50%", objectFit: "cover" },
  fallback: {
    width: "58px",
    height: "58px",
    borderRadius: "14px",
    display: "grid",
    placeItems: "center",
    background: "rgba(22,163,74,0.14)",
    color: "#dcfce7",
    fontWeight: 800,
    border: "1px solid rgba(74,222,128,0.18)",
  },
  name: { color: "#f9fafb", fontSize: "16px", fontWeight: 700 },
  meta: { margin: "4px 0 0", color: "#6b7280", fontSize: "12px" },
  stats: { display: "flex", gap: "10px", flexWrap: "wrap", justifyContent: "flex-end" },
  statBox: {
    minWidth: "82px",
    padding: "0.75rem 0.9rem",
    borderRadius: "14px",
    background: "rgba(255,255,255,0.04)",
    border: "1px solid rgba(255,255,255,0.06)",
    textAlign: "center",
  },
  statLabel: { display: "block", color: "#6b7280", fontSize: "11px", marginBottom: "4px" },
  statValue: { color: "#f9fafb", fontSize: "18px", lineHeight: 1 },
  statValueSmall: { color: "#f9fafb", fontSize: "15px", lineHeight: 1 },
  matchdayBlock: { marginTop: "1rem", paddingTop: "0.95rem", borderTop: "1px solid rgba(255,255,255,0.06)" },
  matchdayLabel: { display: "block", marginBottom: "0.7rem", color: "#6b7280", fontSize: "11px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em" },
  matchdayRail: { display: "flex", gap: "10px", overflowX: "auto", paddingBottom: "4px" },
  matchdayChip: {
    minWidth: "72px",
    borderRadius: "16px",
    border: "1px solid rgba(255,255,255,0.08)",
    background: "rgba(255,255,255,0.03)",
    color: "#d1d5db",
    padding: "0.7rem 0.8rem",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "8px",
    flexShrink: 0,
  },
  matchdayChipActive: {
    borderColor: "rgba(74,222,128,0.24)",
    background: "linear-gradient(135deg, rgba(22,163,74,0.16), rgba(10,16,12,0.94))",
    color: "#f0fdf4",
    boxShadow: "0 0 0 1px rgba(74,222,128,0.08), 0 12px 24px rgba(0,0,0,0.12)",
  },
  matchdayChipMeta: { fontSize: "10px", fontWeight: 800, letterSpacing: "0.12em", textTransform: "uppercase", color: "#86efac" },
  matchdayChipValue: { fontSize: "18px", lineHeight: 1, fontWeight: 800 },
  pitchCard: {
    padding: "1rem",
    borderRadius: "24px",
    border: "1px solid rgba(255,255,255,0.06)",
    background: "rgba(255,255,255,0.03)",
    marginBottom: "1rem",
  },
  pitch: {
    position: "relative",
    minHeight: "780px",
    borderRadius: "28px",
    overflow: "hidden",
    background:
      "radial-gradient(circle at center, rgba(34,197,94,0.12), transparent 55%), linear-gradient(180deg, rgba(9,47,24,0.95), rgba(4,25,12,0.98))",
    border: "1px solid rgba(74,222,128,0.15)",
    boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.03)",
  },
  pitchCenterCircle: {
    position: "absolute",
    left: "50%",
    top: "50%",
    width: "180px",
    height: "180px",
    transform: "translate(-50%, -50%)",
    borderRadius: "50%",
    border: "2px solid rgba(220,252,231,0.14)",
  },
  pitchHalfLine: {
    position: "absolute",
    left: 0,
    right: 0,
    top: "50%",
    height: "2px",
    background: "rgba(220,252,231,0.14)",
    transform: "translateY(-50%)",
  },
  pitchBoxTop: {
    position: "absolute",
    left: "50%",
    top: 0,
    width: "42%",
    height: "18%",
    transform: "translateX(-50%)",
    border: "2px solid rgba(220,252,231,0.14)",
    borderTop: "none",
    borderBottomLeftRadius: "22px",
    borderBottomRightRadius: "22px",
  },
  pitchBoxBottom: {
    position: "absolute",
    left: "50%",
    bottom: 0,
    width: "42%",
    height: "18%",
    transform: "translateX(-50%)",
    border: "2px solid rgba(220,252,231,0.14)",
    borderBottom: "none",
    borderTopLeftRadius: "22px",
    borderTopRightRadius: "22px",
  },
  pitchPlayer: {
    position: "absolute",
    transform: "translate(-50%, -50%)",
    width: "164px",
    minHeight: "220px",
    padding: 0,
    borderRadius: "18px",
    border: "none",
    background: "transparent",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    textAlign: "center",
    justifyContent: "center",
    boxShadow: "none",
    outline: "none",
    appearance: "none",
    WebkitTapHighlightColor: "transparent",
  },
  pitchPlayerActive: {
    zIndex: 3,
  },
  totwFutWrap: { width: "188px", display: "flex", flexDirection: "column", alignItems: "center", gap: "0.4rem" },
  totwRoleLabel: {
    color: "#86efac",
    fontSize: "11px",
    fontWeight: 800,
    letterSpacing: "0.12em",
    textTransform: "uppercase",
    textShadow: "0 0 10px rgba(134,239,172,0.24)",
  },
  totwFutCard: {
    width: "154px",
    aspectRatio: "540 / 820",
    position: "relative",
    isolation: "isolate",
    transform: "translateZ(0)",
    filter: "drop-shadow(0 0 13px rgba(255,255,255,0.18)) drop-shadow(0 14px 18px rgba(0,0,0,0.55))",
    transition: "filter 160ms ease, transform 160ms ease",
  },
  totwFutCardActive: {
    filter: "drop-shadow(0 0 20px rgba(255,255,255,0.42)) drop-shadow(0 18px 24px rgba(0,0,0,0.6))",
    transform: "translateZ(0) scale(1.04)",
  },
  totwFutBackground: {
    position: "absolute",
    inset: 0,
    zIndex: 0,
    backgroundImage: "url('/fut-card-europa-live.png?v=20260421')",
    backgroundSize: "100% 100%",
    backgroundRepeat: "no-repeat",
  },
  totwFutRatingBox: {
    position: "absolute",
    zIndex: 2,
    top: "12.2%",
    left: "17.2%",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    color: "#ffffff",
    textShadow: "0 0 8px rgba(255,255,255,0.34), 0 2px 5px rgba(0,0,0,0.86)",
  },
  totwFutRating: { fontSize: "28px", fontWeight: 900, lineHeight: 0.9, letterSpacing: "-0.04em" },
  totwFutPosition: { marginTop: "2px", fontSize: "10.5px", fontWeight: 900, letterSpacing: "0.06em" },
  totwFutPhotoWrap: {
    position: "absolute",
    zIndex: 1,
    top: "17.2%",
    left: "38.5%",
    width: "42.5%",
    height: "37.5%",
    display: "grid",
    placeItems: "end center",
    overflow: "hidden",
  },
  totwFutPhoto: {
    width: "100%",
    height: "100%",
    objectFit: "cover",
    objectPosition: "center top",
    borderRadius: "44% 44% 18% 18%",
    filter: "drop-shadow(0 4px 4px rgba(0,0,0,0.34))",
  },
  totwFutTeamBadge: {
    position: "absolute",
    zIndex: 4,
    top: "31.5%",
    left: "16.2%",
    width: "28px",
    height: "28px",
    borderRadius: "50%",
    display: "grid",
    placeItems: "center",
    background: "rgba(4,8,6,0.72)",
    border: "1px solid rgba(255,255,255,0.58)",
    boxShadow: "0 0 10px rgba(255,255,255,0.22), 0 4px 8px rgba(0,0,0,0.55)",
    overflow: "hidden",
  },
  totwFutTeamLogo: {
    width: "24px",
    height: "24px",
    borderRadius: "50%",
    objectFit: "cover",
    background: "rgba(255,255,255,0.9)",
  },
  totwFutTeamFallback: {
    color: "#fff",
    fontSize: "7.4px",
    fontWeight: 950,
    lineHeight: 1,
    letterSpacing: "0.02em",
    textShadow: "0 1px 4px rgba(0,0,0,0.9)",
  },
  totwFutInitials: {
    width: "48px",
    height: "48px",
    borderRadius: "50%",
    display: "grid",
    placeItems: "center",
    background: "rgba(10,19,12,0.84)",
    color: "#ffffff",
    fontSize: "14px",
    fontWeight: 900,
  },
  totwFutName: {
    position: "absolute",
    zIndex: 3,
    left: "16%",
    right: "16%",
    top: "57.8%",
    textAlign: "center",
    lineHeight: 1,
    color: "#ffffff",
    fontSize: "11px",
    fontWeight: 900,
    textTransform: "uppercase",
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
  },
  totwFutStats: {
    position: "absolute",
    zIndex: 3,
    left: "16%",
    right: "16%",
    bottom: "16.2%",
    display: "grid",
    gridTemplateColumns: "repeat(3, 1fr)",
    gap: "1px",
    color: "#ffffff",
    fontSize: "7.6px",
    fontWeight: 900,
    textAlign: "center",
    textTransform: "uppercase",
    lineHeight: 1,
    textShadow: "0 0 8px rgba(255,255,255,0.34), 0 2px 5px rgba(0,0,0,0.88)",
  },
  totwFutStat: {
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: "1px",
  },
  totwFutStatValue: {
    display: "block",
    fontSize: "9.2px",
    lineHeight: 0.95,
    letterSpacing: "-0.02em",
  },
  totwFutStatLabel: {
    display: "block",
    fontStyle: "normal",
    fontSize: "6.1px",
    lineHeight: 0.95,
    letterSpacing: "0.08em",
    opacity: 0.94,
  },
  totwFutMatchStrip: {
    maxWidth: "170px",
    padding: "3px 8px",
    borderRadius: "999px",
    background: "rgba(5,12,8,0.82)",
    border: "1px solid rgba(255,255,255,0.08)",
    color: "#9dffb0",
    fontSize: "9.5px",
    fontWeight: 900,
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
    textShadow: "0 0 10px rgba(134,239,172,0.35)",
    boxShadow: "0 8px 16px rgba(0,0,0,0.28)",
  },
  pitchRole: {
    color: "#86efac",
    fontSize: "10px",
    fontWeight: 800,
    letterSpacing: "0.12em",
    textTransform: "uppercase",
  },
  pitchAvatar: {
    width: "46px",
    height: "46px",
    borderRadius: "50%",
    objectFit: "cover",
    border: "2px solid rgba(74,222,128,0.16)",
  },
  pitchFallback: {
    width: "46px",
    height: "46px",
    borderRadius: "50%",
    display: "grid",
    placeItems: "center",
    background: "rgba(22,163,74,0.14)",
    color: "#dcfce7",
    fontWeight: 800,
    border: "2px solid rgba(74,222,128,0.16)",
  },
  pitchName: {
    color: "#f9fafb",
    fontSize: "13px",
    fontWeight: 700,
    lineHeight: 1.2,
    minHeight: "28px",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  },
  pitchMeta: {
    color: "#9ca3af",
    fontSize: "10px",
    lineHeight: 1.3,
    minHeight: "20px",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  },
  pitchStatRow: {
    marginTop: "auto",
    display: "flex",
    gap: "6px",
    flexWrap: "wrap",
    justifyContent: "center",
  },
  pitchScorePill: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    minHeight: "24px",
    padding: "0.2rem 0.55rem",
    borderRadius: "999px",
    background: "rgba(22,163,74,0.18)",
    border: "1px solid rgba(74,222,128,0.18)",
    color: "#dcfce7",
    fontSize: "10px",
    fontWeight: 800,
    letterSpacing: "0.04em",
  },
  pitchOverallPill: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    minHeight: "24px",
    padding: "0.2rem 0.55rem",
    borderRadius: "999px",
    background: "rgba(255,255,255,0.08)",
    border: "1px solid rgba(255,255,255,0.08)",
    color: "#f9fafb",
    fontSize: "10px",
    fontWeight: 800,
    letterSpacing: "0.04em",
  },
  sectionHeader: { marginBottom: "0.85rem" },
  sectionTitle: { margin: 0, fontSize: "18px", fontWeight: 700, color: "#f3f4f6" },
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
    width: "100%",
    textAlign: "left",
    outline: "none",
    appearance: "none",
    WebkitTapHighlightColor: "transparent",
  },
  rowActive: {
    borderColor: "rgba(74,222,128,0.16)",
    background: "rgba(22,163,74,0.09)",
  },
  rowLeft: { display: "flex", alignItems: "center", gap: "12px", minWidth: 0, flex: 1 },
  rowCopy: { minWidth: 0, flex: 1 },
  rank: { width: "24px", color: "#16a34a", fontSize: "13px", fontWeight: 800, flexShrink: 0 },
  rowAvatar: { width: "42px", height: "42px", borderRadius: "50%", objectFit: "cover", flexShrink: 0 },
  rowFallback: {
    width: "42px",
    height: "42px",
    borderRadius: "10px",
    display: "grid",
    placeItems: "center",
    background: "rgba(22,163,74,0.14)",
    color: "#dcfce7",
    fontSize: "12px",
    fontWeight: 800,
    border: "1px solid rgba(74,222,128,0.18)",
    flexShrink: 0,
  },
  rowName: { color: "#f9fafb", fontSize: "14px", fontWeight: 700 },
  rowMeta: { display: "block", marginTop: "3px", color: "#6b7280", fontSize: "12px" },
  rowMetrics: { display: "flex", alignItems: "center", gap: "10px", flexShrink: 0 },
  rowScore: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    minHeight: "28px",
    padding: "0.25rem 0.7rem",
    borderRadius: "999px",
    background: "rgba(22,163,74,0.14)",
    border: "1px solid rgba(74,222,128,0.16)",
    color: "#bbf7d0",
    fontSize: "11px",
    fontWeight: 800,
    letterSpacing: "0.04em",
  },
  rowValue: { color: "#f9fafb", fontSize: "18px", lineHeight: 1 },
  drawerBackdrop: {
    position: "fixed",
    inset: 0,
    border: "none",
    background: "rgba(3,8,5,0.16)",
    zIndex: 29,
    transition: "opacity 180ms ease",
  },
  drawerBackdropOpen: {
    opacity: 1,
    pointerEvents: "auto",
  },
  drawerBackdropClosed: {
    opacity: 0,
    pointerEvents: "none",
  },
  drawer: {
    position: "fixed",
    top: "94px",
    right: "18px",
    bottom: "18px",
    width: "min(380px, calc(100vw - 36px))",
    borderRadius: "26px",
    border: "1px solid rgba(255,255,255,0.08)",
    background: "linear-gradient(180deg, rgba(8,15,10,0.96), rgba(7,11,8,0.98))",
    boxShadow: "0 28px 56px rgba(0,0,0,0.35)",
    zIndex: 30,
    padding: "1rem",
    display: "flex",
    flexDirection: "column",
    gap: "1rem",
    overflowY: "auto",
    overflowX: "hidden",
    transition: "transform 200ms ease, opacity 200ms ease",
  },
  drawerOpen: {
    transform: "translateX(0)",
    opacity: 1,
    pointerEvents: "auto",
  },
  drawerClosed: {
    transform: "translateX(calc(100% + 24px))",
    opacity: 0,
    pointerEvents: "none",
  },
  drawerTop: {
    display: "flex",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: "12px",
  },
  drawerTopCopy: {
    minWidth: 0,
    flex: 1,
  },
  drawerKicker: {
    margin: 0,
    color: "#86efac",
    fontSize: "11px",
    fontWeight: 800,
    textTransform: "uppercase",
    letterSpacing: "0.12em",
  },
  drawerTitle: {
    margin: "0.35rem 0 0",
    color: "#f9fafb",
    fontSize: "24px",
    lineHeight: 1.05,
    minWidth: 0,
  },
  drawerMeta: {
    margin: 0,
    color: "#9ca3af",
    fontSize: "12px",
    lineHeight: 1.5,
  },
  drawerMetaRow: {
    marginTop: "0.5rem",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "10px",
    flexWrap: "wrap",
  },
  drawerMetaOverall: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    minHeight: "28px",
    padding: "0.25rem 0.75rem",
    borderRadius: "999px",
    background: "rgba(255,255,255,0.07)",
    border: "1px solid rgba(255,255,255,0.08)",
    color: "#f9fafb",
    fontSize: "11px",
    fontWeight: 800,
    flexShrink: 0,
  },
  drawerClose: {
    border: "1px solid rgba(255,255,255,0.08)",
    borderRadius: "999px",
    background: "rgba(255,255,255,0.04)",
    color: "#e5e7eb",
    padding: "0.7rem 0.95rem",
    fontSize: "12px",
    fontWeight: 700,
    outline: "none",
    flexShrink: 0,
    appearance: "none",
    WebkitTapHighlightColor: "transparent",
  },
  drawerHero: {
    display: "flex",
    gap: "12px",
    alignItems: "center",
    padding: "0.95rem",
    borderRadius: "20px",
    border: "1px solid rgba(255,255,255,0.06)",
    background: "rgba(255,255,255,0.03)",
  },
  drawerAvatar: {
    width: "68px",
    height: "68px",
    borderRadius: "50%",
    objectFit: "cover",
    border: "2px solid rgba(74,222,128,0.16)",
    flexShrink: 0,
  },
  drawerFallback: {
    width: "68px",
    height: "68px",
    borderRadius: "18px",
    display: "grid",
    placeItems: "center",
    background: "rgba(22,163,74,0.14)",
    color: "#dcfce7",
    fontWeight: 800,
    border: "1px solid rgba(74,222,128,0.18)",
    flexShrink: 0,
  },
  drawerHeroCopy: {
    minWidth: 0,
    flex: 1,
    display: "flex",
    flexDirection: "column",
    gap: "6px",
  },
  drawerName: {
    color: "#f9fafb",
    fontSize: "16px",
    fontWeight: 700,
    lineHeight: 1.25,
    minWidth: 0,
  },
  drawerTeam: {
    color: "#9ca3af",
    fontSize: "12px",
    lineHeight: 1.4,
  },
  drawerTeamLink: {
    color: "#86efac",
    fontSize: "12px",
    lineHeight: 1.4,
    fontWeight: 600,
    textDecoration: "none",
  },
  drawerChipRow: {
    display: "flex",
    gap: "8px",
    flexWrap: "wrap",
  },
  drawerPrimaryChip: {
    display: "inline-flex",
    alignItems: "center",
    minHeight: "28px",
    padding: "0.25rem 0.75rem",
    borderRadius: "999px",
    background: "rgba(22,163,74,0.16)",
    border: "1px solid rgba(74,222,128,0.18)",
    color: "#dcfce7",
    fontSize: "11px",
    fontWeight: 800,
    letterSpacing: "0.08em",
  },
  drawerActions: {
    display: "flex",
    gap: "10px",
    flexWrap: "wrap",
  },
  drawerActionPrimary: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    minHeight: "42px",
    padding: "0 14px",
    borderRadius: "999px",
    background: "linear-gradient(135deg, #166534, #16a34a)",
    border: "1px solid rgba(74,222,128,0.18)",
    color: "#f0fdf4",
    fontSize: "13px",
    fontWeight: 700,
  },
  drawerStatsGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    gap: "10px",
  },
  drawerStatCard: {
    padding: "0.85rem 0.9rem",
    borderRadius: "18px",
    border: "1px solid rgba(255,255,255,0.06)",
    background: "rgba(255,255,255,0.03)",
  },
  drawerStatLabel: {
    display: "block",
    color: "#9ca3af",
    fontSize: "11px",
    marginBottom: "6px",
  },
  drawerStatValue: {
    color: "#f9fafb",
    fontSize: "20px",
    lineHeight: 1,
  },
  drawerEmpty: {
    borderRadius: "18px",
    border: "1px solid rgba(255,255,255,0.06)",
    background: "rgba(255,255,255,0.03)",
    color: "#9ca3af",
    fontSize: "13px",
    lineHeight: 1.6,
    padding: "1rem",
  },
};
