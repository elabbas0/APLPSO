import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import Aurora from "../components/Aurora";
import AutoFitText from "../components/AutoFitText";
import Navbar from "../components/Navbar";
import TeamMark from "../components/TeamMark";
import { canManageTeam, getAuthHeaders } from "../lib/auth";
import { formatTurkishDateTime } from "../lib/time";
import { normalizeDivision, DIVISION_LABEL, DIVISION_COLOR } from "./Teams";

function formatDate(value) {
  return `${formatTurkishDateTime(value)} TR`;
}

export default function TeamProfile() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [team, setTeam] = useState(null);
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    loadTeamProfile();
  }, [id]);

  async function loadTeamProfile() {
    setLoading(true);
    setError("");

    try {
      const [teamRes, matchesRes] = await Promise.all([
        fetch(`/api/teams/${id}`),
        fetch("/api/matches", { headers: getAuthHeaders() }),
      ]);

      const teamBody = await teamRes.json().catch(() => null);
      const matchesBody = await matchesRes.json().catch(() => []);

      if (!teamRes.ok) throw new Error(teamBody?.message ?? "Could not load this team.");
      if (!matchesRes.ok) throw new Error("Could not load this team's matches.");

      setTeam(teamBody);
      setMatches(Array.isArray(matchesBody) ? matchesBody : []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  const division = normalizeDivision(team?.division);
  const divisionColor = DIVISION_COLOR[division] ?? "#4ade80";
  const teamMatches = useMemo(() => {
    return matches
      .filter((match) => match.homeTeam?.id === Number(id) || match.awayTeam?.id === Number(id))
      .sort((left, right) => new Date(left.matchDate) - new Date(right.matchDate))
      .slice(0, 12);
  }, [matches, id]);

  return (
    <div style={s.root}>
      <Aurora />
      <Navbar />
      <main style={s.main}>
        {error && <div style={s.error}>{error}</div>}

        {loading ? (
          <p style={s.empty}>Loading team...</p>
        ) : !team ? (
          <p style={s.empty}>Team not found.</p>
        ) : (
          <>
            <section style={{ ...s.hero, borderColor: `${divisionColor}26` }} className="apl-hover-card">
              <div style={s.heroLeft}>
                {team.teamLogo ? (
                  <img src={team.teamLogo} alt={team.teamName} style={s.teamLogo} />
                ) : (
                  <div style={{ ...s.teamLogoFallback, color: divisionColor, background: `${divisionColor}14` }}>
                    <TeamMark
                      teamName={team.teamName}
                      teamAbbreviation={team.teamAbbreviation}
                      color={divisionColor}
                      maxFontSize={28}
                      minFontSize={10}
                    />
                  </div>
                )}

                <div style={s.heroCopy}>
                  <p style={{ ...s.kicker, color: divisionColor }}>{DIVISION_LABEL[division] ?? division}</p>
                  <AutoFitText as="h1" text={team.teamName} maxFontSize={58} minFontSize={24} style={s.title} />
                  <p style={s.subtitle}>{team.members?.length ?? 0} players in squad</p>
                </div>
              </div>

              {canManageTeam(team) && (
                <button
                  type="button"
                  className="apl-hover-button"
                  style={s.editButton}
                  onClick={() => navigate(`/teams/${team.id}/edit`)}
                >
                  Edit team
                </button>
              )}
            </section>

            <section style={s.layout}>
              <div style={s.leftStack}>
                <article style={s.panel} className="apl-hover-card">
                  <p style={s.kicker}>Leadership</p>
                  <div style={s.leadershipStack}>
                    <Link to={`/profile/${team.owner.id}`} style={{ ...s.ownerCard, marginTop: 0 }}>
                      {team.owner.avatarURL ? (
                        <img src={team.owner.avatarURL} alt={team.owner.username} style={s.ownerAvatar} />
                      ) : (
                        <span style={s.ownerFallback}>{team.owner.username.slice(0, 2).toUpperCase()}</span>
                      )}
                      <div style={s.ownerCopy}>
                        <strong style={s.ownerName}>{team.owner.username}</strong>
                        <span style={s.ownerMeta}>Captain / PSO ID: {team.owner.psoid}</span>
                      </div>
                    </Link>

                    {team.coOwner && (
                      <Link to={`/profile/${team.coOwner.id}`} style={{ ...s.ownerCard, marginTop: 0 }}>
                        {team.coOwner.avatarURL ? (
                          <img src={team.coOwner.avatarURL} alt={team.coOwner.username} style={s.ownerAvatar} />
                        ) : (
                          <span style={s.ownerFallback}>{team.coOwner.username.slice(0, 2).toUpperCase()}</span>
                        )}
                        <div style={s.ownerCopy}>
                          <strong style={s.ownerName}>{team.coOwner.username}</strong>
                          <span style={s.ownerMeta}>Co-captain / PSO ID: {team.coOwner.psoid}</span>
                        </div>
                      </Link>
                    )}
                  </div>
                </article>

                <article style={s.panel} className="apl-hover-card">
                  <p style={s.kicker}>Squad</p>
                  <div style={s.memberGrid}>
                    {(team.members ?? []).map((member) => (
                      <Link key={member.id} to={`/profile/${member.id}`} style={s.memberCard}>
                        {member.avatarURL ? (
                          <img src={member.avatarURL} alt={member.username} style={s.memberAvatar} />
                        ) : (
                          <span style={s.memberFallback}>{member.username.slice(0, 2).toUpperCase()}</span>
                        )}
                        <div style={s.memberCopy}>
                          <AutoFitText text={member.username} maxFontSize={14} minFontSize={10} style={s.memberName} />
                          <span style={s.memberMeta}>
                            {getMemberRoleLabel(member)} / {member.psoid}
                          </span>
                        </div>
                      </Link>
                    ))}
                  </div>
                </article>
              </div>

              <aside style={s.panel} className="apl-hover-card">
                <p style={s.kicker}>Matches</p>
                <h2 style={s.panelTitle}>Team results</h2>
                <div style={s.matchList}>
                  {teamMatches.length === 0 ? (
                    <p style={s.emptySmall}>No matches found for this team.</p>
                  ) : teamMatches.map((match) => (
                    <Link key={match.id} to={`/matches/${match.id}`} style={s.matchCard}>
                      <div style={s.matchTop}>
                        <span style={s.matchDate}>{formatDate(match.matchDate)}</span>
                        <strong style={s.matchScore}>{match.homeScore ?? "-"} : {match.awayScore ?? "-"}</strong>
                      </div>
                      <AutoFitText
                        as="div"
                        text={`${match.homeTeam.teamName} vs ${match.awayTeam.teamName}`}
                        maxFontSize={15}
                        minFontSize={11}
                        style={s.matchTeams}
                      />
                      <p style={s.matchMeta}>
                        Matchday {match.matchday} / {match.status}
                      </p>
                    </Link>
                  ))}
                </div>
              </aside>
            </section>
          </>
        )}
      </main>
    </div>
  );
}

function getMemberRoleLabel(member) {
  if (member.isOwner) return "Captain";
  if (member.isCoOwner) return "Co-captain";
  return "Player";
}

const s = {
  root: { minHeight: "100vh", background: "#060a06", color: "#e5e7eb", fontFamily: "'DM Sans', sans-serif" },
  main: { position: "relative", zIndex: 1, maxWidth: "1320px", margin: "0 auto", padding: "128px 2rem 4rem" },
  error: { marginBottom: "1rem", background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.2)", borderRadius: "14px", color: "#fca5a5", padding: "12px 14px", fontSize: "13px" },
  empty: { color: "#a7b4ab", fontSize: "14px" },
  emptySmall: { color: "#a7b4ab", fontSize: "13px", margin: 0 },
  hero: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem", padding: "1.25rem", borderRadius: "26px", border: "1px solid rgba(255,255,255,0.08)", background: "rgba(9,16,11,0.94)", marginBottom: "1rem", flexWrap: "wrap" },
  heroLeft: { display: "flex", alignItems: "center", gap: "1rem", minWidth: 0 },
  teamLogo: { width: "84px", height: "84px", borderRadius: "24px", objectFit: "cover", border: "1px solid rgba(255,255,255,0.08)" },
  teamLogoFallback: { width: "84px", height: "84px", borderRadius: "24px", display: "grid", placeItems: "center", fontSize: "28px", fontWeight: 900, border: "1px solid rgba(255,255,255,0.08)" },
  heroCopy: { minWidth: 0 },
  kicker: { margin: 0, color: "#7ff0a0", fontSize: "12px", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.14em" },
  title: { margin: "0.4rem 0 0", color: "#f8fef9", fontSize: "clamp(38px, 5vw, 58px)", lineHeight: 0.95, letterSpacing: "-0.05em" },
  subtitle: { marginTop: "0.7rem", color: "#9aa8a0", fontSize: "14px" },
  editButton: { border: "1px solid rgba(74,222,128,0.22)", borderRadius: "999px", background: "rgba(22,163,74,0.14)", color: "#dcfce7", padding: "12px 20px", fontSize: "13px", fontWeight: 800 },
  layout: { display: "grid", gridTemplateColumns: "minmax(0, 1.6fr) 380px", gap: "1rem", alignItems: "start" },
  leftStack: { display: "flex", flexDirection: "column", gap: "1rem" },
  panel: { borderRadius: "24px", border: "1px solid rgba(255,255,255,0.08)", background: "rgba(9,16,11,0.94)", padding: "1.2rem" },
  panelTitle: { margin: "0.4rem 0 1rem", color: "#f2f8f3", fontSize: "24px", lineHeight: 1, letterSpacing: "-0.04em" },
  leadershipStack: { marginTop: "1rem", display: "flex", flexDirection: "column", gap: "0.8rem" },
  ownerCard: { marginTop: "1rem", display: "flex", alignItems: "center", gap: "0.9rem", padding: "0.95rem", borderRadius: "18px", border: "1px solid rgba(255,255,255,0.07)", background: "rgba(255,255,255,0.03)" },
  ownerAvatar: { width: "56px", height: "56px", borderRadius: "50%", objectFit: "cover", border: "1px solid rgba(74,222,128,0.2)" },
  ownerFallback: { width: "56px", height: "56px", borderRadius: "50%", display: "grid", placeItems: "center", background: "rgba(22,163,74,0.14)", color: "#dcfce7", fontSize: "16px", fontWeight: 800 },
  ownerCopy: { minWidth: 0 },
  ownerName: { display: "block", color: "#f8fef9", fontSize: "18px", lineHeight: 1.1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" },
  ownerMeta: { display: "block", marginTop: "0.35rem", color: "#8c9b91", fontSize: "12px" },
  memberGrid: { marginTop: "1rem", display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: "0.8rem" },
  memberCard: { display: "flex", alignItems: "center", gap: "0.75rem", padding: "0.8rem", borderRadius: "18px", border: "1px solid rgba(255,255,255,0.07)", background: "rgba(255,255,255,0.03)" },
  memberAvatar: { width: "44px", height: "44px", borderRadius: "50%", objectFit: "cover", border: "1px solid rgba(74,222,128,0.2)" },
  memberFallback: { width: "44px", height: "44px", borderRadius: "50%", display: "grid", placeItems: "center", background: "rgba(22,163,74,0.14)", color: "#dcfce7", fontSize: "13px", fontWeight: 800 },
  memberCopy: { minWidth: 0 },
  memberName: { display: "block", color: "#f8fef9", fontSize: "14px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" },
  memberMeta: { display: "block", marginTop: "0.25rem", color: "#87958c", fontSize: "11px", textTransform: "uppercase", letterSpacing: "0.06em" },
  matchList: { display: "flex", flexDirection: "column", gap: "0.75rem", maxHeight: "72vh", overflowY: "auto", paddingRight: "4px" },
  matchCard: { display: "block", padding: "0.95rem", borderRadius: "18px", border: "1px solid rgba(255,255,255,0.07)", background: "rgba(255,255,255,0.03)" },
  matchTop: { display: "flex", justifyContent: "space-between", gap: "0.75rem", alignItems: "center" },
  matchDate: { color: "#8a998f", fontSize: "11px", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em" },
  matchScore: { color: "#f8fef9", fontSize: "20px" },
  matchTeams: { marginTop: "0.75rem", color: "#eef8f0", fontSize: "15px", fontWeight: 700, lineHeight: 1.35 },
  matchMeta: { margin: "0.55rem 0 0", color: "#87958c", fontSize: "12px" },
};
