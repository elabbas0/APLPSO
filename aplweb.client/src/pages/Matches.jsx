import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import Aurora from "../components/Aurora";
import Navbar from "../components/Navbar";
import DateTimePicker from "../components/DateTimePicker";
import TeamMark from "../components/TeamMark";
import UserSearchSelect from "../components/UserSearchSelect";
import { getAuthHeaders, getStoredUser, isAdminUser } from "../lib/auth";
import { useI18n } from "../lib/i18n";
import { getTurkishTimestamp, parseApiDate, toTurkishInputValue, turkishInputToUtcIso } from "../lib/time";

const DEFAULT_FIXTURE_SLOTS = ["Thu 19:00 TR", "Thu 20:00 TR", "Thu 21:00 TR", "Thu 22:00 TR"];
const POSITION_ORDER = ["LW", "RW", "CM", "LB", "RB", "GK"];
const BENCH_ORDER = ["SUB1", "SUB2", "SUB3"];

function formatCountdown(dateStr, t) {
  const diff = parseApiDate(dateStr).getTime() - Date.now();
  if (diff <= 0) {
    return t("matches.liveWindow");
  }

  const totalMinutes = Math.round(diff / 60_000);
  const totalHours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (totalHours <= 0) {
    return `${minutes} ${t("matches.minutesShort")}`;
  }

  return `${totalHours}h ${minutes}m`;
}

function groupByMatchday(matches, descending = false) {
  const source = [...matches].sort((left, right) => descending
    ? parseApiDate(right.matchDate) - parseApiDate(left.matchDate)
    : parseApiDate(left.matchDate) - parseApiDate(right.matchDate));

  const map = new Map();
  source.forEach((match) => {
    const key = Number(match.matchday) || 0;
    if (!map.has(key)) {
      map.set(key, []);
    }

    map.get(key).push(match);
  });

  return Array.from(map.entries())
    .sort((left, right) => descending ? right[0] - left[0] : left[0] - right[0])
    .map(([matchday, items]) => ({ matchday, items }));
}

function getResultModeLabel(match, t) {
  const mode = String(match.resultMode ?? "");
  switch (mode) {
    case "UploadedStats":
      return t("matches.captainUpload");
    case "HomeWinByLaw":
      return t("matches.homeWinByLaw");
    case "AwayWinByLaw":
      return t("matches.awayWinByLaw");
    case "AdminDecision":
      return t("matches.adminDecision");
    default:
      return t("matches.resultRecorded");
  }
}

function getScheduleStatus(match, t) {
  if (match.isPostponed) {
    return t("matches.rescheduled");
  }

  if (match.startsWithinThirtyMinutes) {
    return t("matches.kickoffSoon");
  }

  return t("matches.scheduled");
}

function normalizePos(position) {
  return String(position || "").trim().toUpperCase();
}

function createEmptyLineupSelections() {
  return [...POSITION_ORDER, ...BENCH_ORDER].reduce((acc, position) => ({ ...acc, [position]: "" }), {});
}

function buildLineupSelections(match, teamId = null) {
  const targetTeamId = teamId ?? match?.editableLineupTeamId;
  const lineup = targetTeamId === match?.homeTeam?.id ? match?.homeLineup
    : targetTeamId === match?.awayTeam?.id ? match?.awayLineup
    : null;

  if (!lineup?.starters?.length) {
    return createEmptyLineupSelections();
  }

  const selections = POSITION_ORDER.reduce((acc, position) => {
    const starter = lineup.starters.find((player) => normalizePos(player.position) === position);
    acc[position] = starter ? String(starter.userId) : "";
    return acc;
  }, {});

  BENCH_ORDER.forEach((position) => {
    const sub = lineup.subs?.find((player) => normalizePos(player.position) === position);
    selections[position] = sub ? String(sub.userId) : "";
  });

  return selections;
}

function toLineupPlayerOptions(players) {
  return (players ?? []).map((player) => ({
    id: String(player.id),
    username: player.username,
    psoid: player.psoid,
    note: player.isOwner ? "Owner" : player.isCoOwner ? "Co-owner" : "",
  }));
}

export default function Matches({ view = "all" }) {
  const { t } = useI18n();
  const currentUser = getStoredUser();
  const isAdmin = isAdminUser(currentUser);
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState(null);
  const [scheduleDrafts, setScheduleDrafts] = useState({});
  const [decisionDrafts, setDecisionDrafts] = useState({});
  const [lineupDetails, setLineupDetails] = useState({});
  const [lineupDrafts, setLineupDrafts] = useState({});
  const [lineupTeamSelections, setLineupTeamSelections] = useState({});
  const [fixtureNotice, setFixtureNotice] = useState(null);

  async function loadMatches() {
    setLoading(true);
    try {
      const res = await fetch("/api/matches", { headers: getAuthHeaders() });
      if (!res.ok) throw new Error(t("matches.couldNotLoad"));
      const body = await res.json();
      setMatches(Array.isArray(body) ? body : []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadMatches();
  }, []);

  const upcoming = useMemo(
    () => matches.filter((match) => match.status === 0 || match.status === "Upcoming"),
    [matches]
  );

  const finished = useMemo(
    () => [...matches]
      .filter((match) => match.status === 2 || match.status === "Finished")
      .sort((left, right) => new Date(right.matchDate) - new Date(left.matchDate)),
    [matches]
  );

  const upcomingGroups = useMemo(() => groupByMatchday(upcoming, false), [upcoming]);
  const finishedGroups = useMemo(() => groupByMatchday(finished, true), [finished]);

  const nextKickoff = upcoming[0] ?? null;
  const isUpcomingView = view === "upcoming";
  const isResultsView = view === "results";
  const showUpcoming = !isResultsView;
  const showResults = !isUpcomingView;
  const pageTitle = isUpcomingView
    ? t("matches.upcomingPageTitle")
    : isResultsView
      ? t("matches.resultsPageTitle")
      : t("matches.title");
  const pageSubtitle = isUpcomingView
    ? t("matches.upcomingPageSubtitle")
    : isResultsView
      ? t("matches.resultsPageSubtitle")
      : t("matches.subtitle");
  const myAlert = useMemo(
    () => upcoming.find((match) => match.startsWithinThirtyMinutes),
    [upcoming]
  );

  const summary = useMemo(() => ({
    matchdays: new Set(matches.map((match) => match.matchday)).size,
    upcomingCount: upcoming.length,
    finishedCount: finished.length,
    nextKickoffLabel: nextKickoff ? formatCountdown(nextKickoff.matchDate, t) : t("matches.waiting"),
  }), [finished.length, matches, nextKickoff, upcoming.length]);

  async function decideFixtures() {
    setBusyId("fixtures");
    setError(null);

    try {
      const res = await fetch("/api/matches/fixtures/decide", {
        method: "POST",
        headers: getAuthHeaders(),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.message ?? "Could not generate fixtures.");
      setFixtureNotice(body);
      await loadMatches();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  async function rescheduleFixtures() {
    setBusyId("rebalance-fixtures");
    setError(null);

    try {
      const res = await fetch("/api/matches/fixtures/reschedule", {
        method: "POST",
        headers: getAuthHeaders(),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.message ?? "Could not rebalance fixtures.");
      setFixtureNotice(body);
      await loadMatches();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  async function deleteCurrentFixtures() {
    if (!window.confirm(t("matches.deleteFixturesConfirm"))) {
      return;
    }

    setBusyId("delete-fixtures");
    setError(null);

    try {
      const res = await fetch("/api/matches/fixtures/current", {
        method: "DELETE",
        headers: getAuthHeaders(),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.message ?? "Could not delete current fixtures.");
      setFixtureNotice(null);
      await loadMatches();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  async function saveSchedule(matchId) {
    const match = matches.find((item) => item.id === matchId);
    const draft = scheduleDrafts[matchId] || toTurkishInputValue(match.matchDate);
    setBusyId(`schedule-${matchId}`);
    setError(null);

    try {
      const res = await fetch(`/api/matches/${matchId}/schedule`, {
        method: "PUT",
        headers: getAuthHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ matchDate: turkishInputToUtcIso(draft) }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.message ?? "Could not update schedule.");
      setMatches((prev) => prev.map((item) => item.id === matchId ? body : item));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  async function applyDecision(matchId) {
    const draft = decisionDrafts[matchId] ?? { outcome: "home_win_by_law", reason: "No show" };
    setBusyId(`decision-${matchId}`);
    setError(null);

    try {
      const res = await fetch(`/api/matches/${matchId}/decision`, {
        method: "POST",
        headers: getAuthHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(draft),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.message ?? "Could not submit decision.");
      setMatches((prev) => prev.map((item) => item.id === matchId ? body : item));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  async function uploadResult(matchId, file) {
    const formData = new FormData();
    formData.append("file", file);
    setBusyId(`upload-${matchId}`);
    setError(null);

    try {
      const res = await fetch(`/api/matches/${matchId}/results`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: formData,
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.message ?? "Could not upload result file.");
      setMatches((prev) => prev.map((item) => item.id === matchId ? body : item));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  async function toggleLineup(matchId) {
    if (lineupDetails[matchId]) {
      setLineupDetails((prev) => {
        const next = { ...prev };
        delete next[matchId];
        return next;
      });
      return;
    }

    setBusyId(`lineup-load-${matchId}`);
    setError(null);

    try {
      const res = await fetch(`/api/matches/${matchId}`, { headers: getAuthHeaders() });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.message ?? "Could not load lineup tools.");
      setLineupDetails((prev) => ({ ...prev, [matchId]: body }));
      const initialTeamId = body.editableLineupTeamId
        ?? body.adminEditableLineupTeams?.[0]?.teamId
        ?? "";
      setLineupTeamSelections((prev) => ({ ...prev, [matchId]: initialTeamId ? String(initialTeamId) : "" }));
      setLineupDrafts((prev) => ({ ...prev, [matchId]: buildLineupSelections(body, initialTeamId) }));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  async function saveLineup(matchId) {
    const detail = lineupDetails[matchId];
    if (!detail) return;

    const selectedTeamId = Number(lineupTeamSelections[matchId] || detail.editableLineupTeamId || detail.adminEditableLineupTeams?.[0]?.teamId || 0);
    const useAdminOverride = Boolean(detail.canAdminOverrideLineup && selectedTeamId);
    if (!selectedTeamId) return;

    const draft = lineupDrafts[matchId] ?? createEmptyLineupSelections();
    const starters = POSITION_ORDER.map((position) => ({
      position,
      userId: Number(draft[position]),
    }));
    const subs = BENCH_ORDER.map((position) => ({
      position,
      userId: Number(draft[position]),
    })).filter((item) => item.userId > 0);

    setBusyId(`lineup-save-${matchId}`);
    setError(null);

    try {
      const res = await fetch(`/api/matches/${matchId}/${useAdminOverride ? "lineup/admin" : "lineup"}`, {
        method: "PUT",
        headers: getAuthHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(useAdminOverride ? { teamId: selectedTeamId, starters, subs } : { starters, subs }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.message ?? "Could not save lineup.");
      setLineupDetails((prev) => ({ ...prev, [matchId]: body }));
      setLineupDrafts((prev) => ({ ...prev, [matchId]: buildLineupSelections(body, selectedTeamId) }));
      setMatches((prev) => prev.map((item) => item.id === matchId ? { ...item, ...body } : item));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div style={s.root}>
      <Aurora />
      <Navbar />
      <main style={s.main}>
        <div style={s.hero}>
          <div style={s.heroCopy}>
            <p style={s.eyebrow}>{t("matches.eyebrow")}</p>
            <h1 style={s.title}>{pageTitle}</h1>
            <p style={s.sub}>
              {pageSubtitle}
            </p>
          </div>

          {isAdmin && !isResultsView && (
            <div style={s.heroActionCard} className="apl-hover-card">
              <div>
                <p style={s.heroActionEyebrow}>{t("matches.plannerEyebrow")}</p>
                <h2 style={s.heroActionTitle}>{t("matches.plannerTitle")}</h2>
                <p style={s.heroActionText}>
                  {t("matches.plannerText")}
                </p>
              </div>
              <div style={s.heroActionButtons}>
                <button className="apl-hover-button" style={s.primaryBtn} onClick={decideFixtures} disabled={busyId === "fixtures"}>
                  {busyId === "fixtures" ? t("matches.generating") : t("matches.decideFixtures")}
                </button>
                <button className="apl-hover-button" style={s.secondaryBtn} onClick={rescheduleFixtures} disabled={busyId === "rebalance-fixtures"}>
                  {busyId === "rebalance-fixtures" ? t("matches.saving") : t("matches.rescheduleFixtures")}
                </button>
                <button className="apl-hover-button" style={s.dangerBtn} onClick={deleteCurrentFixtures} disabled={busyId === "delete-fixtures"}>
                  {busyId === "delete-fixtures" ? t("matches.deletingFixtures") : t("matches.deleteCurrentFixtures")}
                </button>
              </div>
            </div>
          )}
        </div>

        <div style={s.metricGrid}>
          <MetricCard label={t("matches.upcoming")} value={summary.upcomingCount} hint={t("matches.upcomingHint")} />
          <MetricCard label={t("matches.completed")} value={summary.finishedCount} hint={t("matches.completedHint")} />
          <MetricCard label={t("matches.matchdays")} value={summary.matchdays} hint={t("matches.matchdaysHint")} />
          <MetricCard label={t("matches.nextKickoff")} value={summary.nextKickoffLabel} hint={nextKickoff ? `${nextKickoff.homeTeam.teamName} vs ${nextKickoff.awayTeam.teamName}` : t("matches.nextKickoffHint")} />
        </div>

        {fixtureNotice && <FixtureNotice notice={fixtureNotice} />}

        {myAlert && (
          <div style={s.alertCard} className="apl-hover-card">
            <div>
              <p style={s.alertEyebrow}>{t("matches.kickoffSoon")}</p>
              <h2 style={s.alertTitle}>{myAlert.homeTeam.teamName} vs {myAlert.awayTeam.teamName}</h2>
              <p style={s.alertCopy}>{t("matches.kickoffAlert")}</p>
            </div>
            <TimezonePair dateStr={myAlert.matchDate} compact />
          </div>
        )}

        {error && <div style={s.error}>{error}</div>}

        <div style={s.pageTabs}>
          <Link className="apl-hover-button" to="/matches" style={{ ...s.pageTab, ...(view === "all" ? s.pageTabActive : null) }}>
            {t("matches.allMatches")}
          </Link>
          <Link className="apl-hover-button" to="/matches/upcoming" style={{ ...s.pageTab, ...(isUpcomingView ? s.pageTabActive : null) }}>
            {t("matches.upcomingMatches")}
          </Link>
          <Link className="apl-hover-button" to="/matches/results" style={{ ...s.pageTab, ...(isResultsView ? s.pageTabActive : null) }}>
            {t("matches.matchResults")}
          </Link>
        </div>

        <div style={{ ...s.layout, gridTemplateColumns: isAdmin && !isResultsView ? s.layout.gridTemplateColumns : "minmax(0, 1fr)" }}>
          <section style={s.content}>
            {showUpcoming && (
              <SectionShell title={t("matches.upcomingSchedule")} eyebrow={t("matches.matchdayView")}>
                {loading ? (
                  <p style={s.empty}>{t("matches.loadingFixtures")}</p>
                ) : upcomingGroups.length === 0 ? (
                  <div style={s.zeroCard}>
                    <h3 style={s.zeroTitle}>{t("matches.noCalendar")}</h3>
                    <p style={s.zeroText}>
                      {t("matches.noCalendarText")}
                    </p>
                  </div>
                ) : upcomingGroups.map((group) => (
                  <div key={`upcoming-${group.matchday}`} style={s.matchdayGroup}>
                    <div style={s.matchdayHeader}>
                      <div>
                        <p style={s.matchdayEyebrow}>{t("matches.roundBlock")}</p>
                        <h3 style={s.matchdayTitle}>{t("matches.matchday")} {group.matchday}</h3>
                      </div>
                      <span style={s.matchdayCount}>{group.items.length} {t("matches.fixtures")}</span>
                    </div>
                    <div style={s.matchGrid}>
                      {group.items.map((match) => (
                        <UpcomingMatchCard
                          key={match.id}
                          match={match}
                          isAdmin={isAdmin}
                          busyId={busyId}
                          scheduleDraft={scheduleDrafts[match.id] ?? toTurkishInputValue(match.matchDate)}
                          onScheduleChange={(value) => setScheduleDrafts((prev) => ({ ...prev, [match.id]: value }))}
                          onSaveSchedule={() => saveSchedule(match.id)}
                          decisionDraft={decisionDrafts[match.id] ?? { outcome: "home_win_by_law", reason: "No show" }}
                          onDecisionChange={(next) => setDecisionDrafts((prev) => ({ ...prev, [match.id]: { ...(prev[match.id] ?? { outcome: "home_win_by_law", reason: "No show" }), ...next } }))}
                          onApplyDecision={() => applyDecision(match.id)}
                          onUploadResult={uploadResult}
                          lineupDetail={lineupDetails[match.id]}
                          lineupDraft={lineupDrafts[match.id] ?? createEmptyLineupSelections()}
                          lineupTeamId={lineupTeamSelections[match.id] ?? ""}
                          onToggleLineup={() => toggleLineup(match.id)}
                          onLineupTeamChange={(value) => {
                            setLineupTeamSelections((prev) => ({ ...prev, [match.id]: value }));
                            const detail = lineupDetails[match.id];
                            if (detail) {
                              setLineupDrafts((prev) => ({ ...prev, [match.id]: buildLineupSelections(detail, Number(value)) }));
                            }
                          }}
                          onLineupChange={(position, value) => setLineupDrafts((prev) => ({ ...prev, [match.id]: { ...(prev[match.id] ?? createEmptyLineupSelections()), [position]: value } }))}
                          onSaveLineup={() => saveLineup(match.id)}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </SectionShell>
            )}

            {showResults && (
              <SectionShell title={t("matches.recentResults")} eyebrow={t("matches.lockedIn")}>
                {loading ? (
                  <p style={s.empty}>{t("matches.loadingResults")}</p>
                ) : finishedGroups.length === 0 ? (
                  <p style={s.empty}>{t("matches.noCompleted")}</p>
                ) : finishedGroups.map((group) => (
                  <div key={`finished-${group.matchday}`} style={s.matchdayGroup}>
                    <div style={s.matchdayHeader}>
                      <div>
                        <p style={s.matchdayEyebrow}>{t("matches.completedSlate")}</p>
                        <h3 style={s.matchdayTitle}>{t("matches.matchday")} {group.matchday}</h3>
                      </div>
                      <span style={s.matchdayCount}>{group.items.length} {t("matches.results")}</span>
                    </div>
                    <div style={s.stack}>
                      {group.items.map((match) => (
                        <ResultMatchCard key={match.id} match={match} />
                      ))}
                    </div>
                  </div>
                ))}
              </SectionShell>
            )}
          </section>

          {isAdmin && !isResultsView && (
            <aside style={s.sidebar}>
              <div style={s.sidebarCard} className="apl-hover-card">
                <div style={s.sectionHead}>
                  <h2 style={s.sectionTitle}>{t("matches.fixtureRules")}</h2>
                </div>
                <p style={s.sidebarText}>{t("matches.fixtureRulesText")}</p>
                <div style={s.slotRail}>
                  {(fixtureNotice?.kickoffSlots ?? DEFAULT_FIXTURE_SLOTS).map((slot) => (
                    <span key={slot} style={s.slotChip}>{slot}</span>
                  ))}
                </div>
                <p style={s.sidebarSmall}>{fixtureNotice?.matchdayDateSpread ?? t("matches.fixtureRulesSmall")}</p>
                <div style={s.sidebarButtons}>
                  <button className="apl-hover-button" style={s.secondaryBtn} onClick={decideFixtures} disabled={busyId === "fixtures"}>
                    {busyId === "fixtures" ? t("matches.generating") : t("matches.generateRetry")}
                  </button>
                  <button className="apl-hover-button" style={s.ghostBtn} onClick={rescheduleFixtures} disabled={busyId === "rebalance-fixtures"}>
                    {busyId === "rebalance-fixtures" ? t("matches.saving") : t("matches.rescheduleFixtures")}
                  </button>
                  <button className="apl-hover-button" style={s.dangerGhostBtn} onClick={deleteCurrentFixtures} disabled={busyId === "delete-fixtures"}>
                    {busyId === "delete-fixtures" ? t("matches.deletingFixtures") : t("matches.deleteCurrentFixtures")}
                  </button>
                </div>
              </div>
            </aside>
          )}
        </div>
      </main>
    </div>
  );
}

function MetricCard({ label, value, hint }) {
  return (
    <div style={s.metricCard} className="apl-hover-card">
      <span style={s.metricLabel}>{label}</span>
      <strong style={s.metricValue}>{value}</strong>
      <span style={s.metricHint}>{hint}</span>
    </div>
  );
}

function SectionShell({ title, eyebrow, children }) {
  return (
    <section style={s.panel}>
      <div style={s.sectionHead}>
        <div>
          {eyebrow && <p style={s.panelEyebrow}>{eyebrow}</p>}
          <h2 style={s.sectionTitle}>{title}</h2>
        </div>
      </div>
      {children}
    </section>
  );
}

function FixtureNotice({ notice }) {
  const firstTR = notice.firstKickoffUtc ? getTurkishTimestamp(notice.firstKickoffUtc) : null;
  const lastTR = notice.lastKickoffUtc ? getTurkishTimestamp(notice.lastKickoffUtc) : null;

  return (
    <div style={s.noticeCard} className="apl-hover-card">
      <div>
        <p style={s.noticeEyebrow}>Fixture plan saved</p>
        <h2 style={s.noticeTitle}>{notice.matchCount} fixtures across {notice.matchdays} matchdays</h2>
        <p style={s.noticeText}>
          Turkish kickoff times only.
          {" "}{notice.matchdayDateSpread || "Weekly fixtures are split across different dates."}
        </p>
      </div>
      <div style={s.noticeTimes}>
        {firstTR && (
          <div style={s.noticeTimeBox}>
            <span style={s.noticeTimeLabel}>First kickoff</span>
            <span style={s.noticeTimeValue}>{firstTR.day} - {firstTR.time} TR</span>
          </div>
        )}
        {lastTR && (
          <div style={s.noticeTimeBox}>
            <span style={s.noticeTimeLabel}>Last kickoff</span>
            <span style={s.noticeTimeValue}>{lastTR.day} - {lastTR.time} TR</span>
          </div>
        )}
      </div>
    </div>
  );
}

function TimezonePair({ dateStr, compact = false }) {
  const tr = getTurkishTimestamp(dateStr);

  return (
    <div style={compact ? s.timezonePairCompact : s.timezonePair}>
      <div style={s.timezoneChip}>
        <span style={s.timezoneLabel}>TR</span>
        <strong style={s.timezoneValue}>{tr.day} - {tr.time}</strong>
      </div>
    </div>
  );
}

function formatOriginalKickoff(dateStr) {
  const stamp = getTurkishTimestamp(dateStr);
  return `${stamp.day} - ${stamp.time} TR`;
}

function TeamBadge({ team, size = 32, radius = 10, offsetY = 0 }) {
  const offsetStyle = offsetY ? { transform: `translateY(${offsetY}px)` } : null;

  if (team?.teamLogo) {
    return <img src={team.teamLogo} alt={team.teamName} style={{ ...s.teamLogo, width: `${size}px`, height: `${size}px`, borderRadius: `${radius}px`, ...offsetStyle }} />;
  }

  return (
    <div style={{ ...s.teamLogoFallback, width: `${size}px`, height: `${size}px`, borderRadius: `${radius}px`, ...offsetStyle }}>
      <TeamMark
        teamName={team?.teamName}
        teamAbbreviation={team?.teamAbbreviation}
        maxFontSize={Math.max(16, Math.round(size * 0.5))}
        minFontSize={Math.max(9, Math.round(size * 0.28))}
        color="#dcfce7"
      />
    </div>
  );
}

function UpcomingMatchCard({
  match,
  isAdmin,
  busyId,
  scheduleDraft,
  onScheduleChange,
  onSaveSchedule,
  decisionDraft,
  onDecisionChange,
  onApplyDecision,
  onUploadResult,
  lineupDetail,
  lineupDraft,
  lineupTeamId,
  onToggleLineup,
  onLineupTeamChange,
  onLineupChange,
  onSaveLineup,
}) {
  const { t } = useI18n();
  const [openAdminPanel, setOpenAdminPanel] = useState(null);
  const canUpload = match.canUploadResult;
  const showUploadBlock = canUpload || match.hasUploadedResult;
  const canManageLineup = Boolean((match.editableLineupTeamId || match.canAdminOverrideLineup) && (match.status === 0 || match.status === "Upcoming"));
  const selectedTeamId = Number(lineupTeamId || lineupDetail?.editableLineupTeamId || lineupDetail?.adminEditableLineupTeams?.[0]?.teamId || 0);
  const adminTeamOptions = lineupDetail?.adminEditableLineupTeams ?? [];
  const playerOptions = lineupDetail?.canAdminOverrideLineup
    ? adminTeamOptions.find((team) => team.teamId === selectedTeamId)?.players ?? []
    : lineupDetail?.editableLineupPlayers ?? [];
  const searchablePlayerOptions = toLineupPlayerOptions(playerOptions);

  return (
    <div style={s.matchCard} className="apl-hover-card">
      <div style={s.matchTop}>
        <div style={s.matchTopCopy}>
          <p style={s.matchday}>Matchday {match.matchday} - Leg {match.leg}</p>
          <Link to={`/matches/${match.id}`} style={s.matchLink}>
            <div style={s.fixtureTeams}>
              <div style={s.fixtureTeam}>
                <TeamBadge team={match.homeTeam} />
                <span style={s.fixtureTeamName}>{match.homeTeam.teamName}</span>
              </div>
              <span style={s.fixtureVs}>vs</span>
              <div style={s.fixtureTeam}>
                <TeamBadge team={match.awayTeam} />
                <span style={s.fixtureTeamName}>{match.awayTeam.teamName}</span>
              </div>
            </div>
          </Link>
          <p style={s.cardMeta}>
            {match.isPostponed && match.originalMatchDate
              ? `Originally ${formatOriginalKickoff(match.originalMatchDate)}`
              : "Awaiting kickoff"}
          </p>
        </div>
        <div style={s.statusPill}>{getScheduleStatus(match, t)}</div>
      </div>

      <TimezonePair dateStr={match.matchDate} />

      <div style={s.cardGrid}>
        {canManageLineup && (
          <button
            type="button"
            className="apl-hover-button"
            style={lineupDetail ? s.quickActionActive : s.quickAction}
            onClick={onToggleLineup}
            disabled={busyId === `lineup-load-${match.id}`}
          >
            {busyId === `lineup-load-${match.id}` ? "Loading lineup..." : lineupDetail ? "Hide lineup" : "Set lineup"}
          </button>
        )}
        {showUploadBlock && (
          <div style={s.cardBlock}>
            {canUpload && !match.hasUploadedResult ? (
              <label style={s.uploadBtn} className="apl-hover-button">
                <input type="file" accept=".txt,.json" hidden onChange={(event) => event.target.files?.[0] && onUploadResult(match.id, event.target.files[0])} />
                {busyId === `upload-${match.id}` ? "Uploading..." : "Upload stats file"}
              </label>
            ) : match.hasUploadedResult ? (
              <p style={s.blockValue}>Result already uploaded</p>
            ) : null}
          </div>
        )}
      </div>

      {lineupDetail && (
        <div style={s.lineupPanel}>
          <div style={s.lineupPanelHead}>
            <div>
              <p style={s.lineupEyebrow}>Starting lineup</p>
              <h4 style={s.lineupTitle}>
                {lineupDetail.canAdminOverrideLineup
                  ? `${adminTeamOptions.find((team) => team.teamId === selectedTeamId)?.teamName || "Selected team"} starting six + bench`
                  : `${lineupDetail.editableLineupTeamName || "Your team"} starting six + bench`}
              </h4>
            </div>
            <button
              type="button"
              className="apl-hover-button"
              style={s.primaryMiniBtn}
              onClick={onSaveLineup}
              disabled={busyId === `lineup-save-${match.id}`}
            >
              {busyId === `lineup-save-${match.id}` ? "Saving..." : lineupDetail.canAdminOverrideLineup ? "Save admin override" : "Save lineup"}
            </button>
          </div>
          {lineupDetail.canAdminOverrideLineup && (
            <label style={{ ...s.lineupField, marginBottom: "10px" }}>
              <span style={s.lineupLabel}>Team override</span>
              <select
                value={lineupTeamId ?? ""}
                onChange={(event) => onLineupTeamChange(event.target.value)}
                style={s.input}
              >
                {adminTeamOptions.map((team) => (
                  <option key={team.teamId} value={team.teamId}>
                    {team.teamName}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div style={s.lineupGrid}>
            {[...POSITION_ORDER, ...BENCH_ORDER].map((position) => (
              <label key={position} style={s.lineupField}>
                <span style={s.lineupLabel}>{position}</span>
                <div style={s.lineupSelectWrap}>
                  <UserSearchSelect
                    options={searchablePlayerOptions}
                    value={lineupDraft[position] ?? ""}
                    onChange={(value) => onLineupChange(position, value)}
                    placeholder={position.startsWith("SUB") ? "Optional sub" : "Player name or regex"}
                    allowClear={position.startsWith("SUB")}
                  />
                </div>
              </label>
            ))}
          </div>
          <p style={s.lineupHint}>
            {lineupDetail.canAdminOverrideLineup
              ? "Admin override bypasses the captain deadline, but still only saves players from the selected team."
              : "This uses the same Discord /matchlineup window: from 30 minutes before kickoff until 10 minutes after kickoff. Subs are optional, but teams should still send lineups before the match starts."}
          </p>
        </div>
      )}

      {isAdmin && (
        <>
          <div style={s.adminQuickRow}>
            <button
              className="apl-hover-button"
              style={openAdminPanel === "schedule" ? s.quickActionActive : s.quickAction}
              onClick={() => setOpenAdminPanel((current) => current === "schedule" ? null : "schedule")}
            >
              {openAdminPanel === "schedule" ? t("matches.hideReschedule") : t("matches.rescheduleMatch")}
            </button>
            <button
              className="apl-hover-button"
              style={openAdminPanel === "decision" ? s.quickActionActive : s.quickAction}
              onClick={() => setOpenAdminPanel((current) => current === "decision" ? null : "decision")}
            >
              {openAdminPanel === "decision" ? t("matches.hideAdminResult") : t("matches.adminResultOverride")}
            </button>
            <button
              className="apl-hover-button"
              style={lineupDetail ? s.quickActionActive : s.quickAction}
              onClick={onToggleLineup}
              disabled={busyId === `lineup-load-${match.id}`}
            >
              {busyId === `lineup-load-${match.id}` ? "Loading override..." : lineupDetail ? "Hide admin lineup" : "Admin lineup override"}
            </button>
          </div>

          {openAdminPanel && (
            <div style={s.adminStrip}>
              {openAdminPanel === "schedule" && (
                <div style={s.adminBlock}>
                  <div style={s.adminBlockHead}>
                    <h4 style={s.adminBlockTitle}>{t("matches.rescheduleMatch")}</h4>
                    <span style={s.adminBlockText}>{t("matches.savedUtc")}</span>
                  </div>
                  <div style={s.inlineFormWide}>
                    <DateTimePicker value={scheduleDraft} onChange={onScheduleChange} />
                    <button className="apl-hover-button" style={s.ghostBtn} onClick={onSaveSchedule} disabled={busyId === `schedule-${match.id}`}>
                      {busyId === `schedule-${match.id}` ? t("matches.saving") : t("matches.saveNewKickoff")}
                    </button>
                  </div>
                </div>
              )}

              {openAdminPanel === "decision" && (
                <div style={s.adminBlock}>
                  <div style={s.adminBlockHead}>
                    <h4 style={s.adminBlockTitle}>{t("matches.adminResultOverride")}</h4>
                    <span style={s.adminBlockText}>{t("matches.adminResultText")}</span>
                  </div>
                  <div style={s.inlineFormStack}>
                    <select value={decisionDraft.outcome} onChange={(event) => onDecisionChange({ outcome: event.target.value })} style={s.input}>
                      <option value="home_win_by_law">{t("matches.homeWinByLawFull")}</option>
                      <option value="away_win_by_law">{t("matches.awayWinByLawFull")}</option>
                      <option value="admin_decision">{t("matches.adminDecisionFull")}</option>
                    </select>
                    <input value={decisionDraft.reason} onChange={(event) => onDecisionChange({ reason: event.target.value })} placeholder={t("matches.reason")} style={s.input} />
                    <button className="apl-hover-button" style={s.ghostBtn} onClick={onApplyDecision} disabled={busyId === `decision-${match.id}`}>
                      {busyId === `decision-${match.id}` ? t("matches.applying") : t("matches.applyAdminResult")}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function ResultMatchCard({ match }) {
  const { t } = useI18n();
  return (
    <div style={s.resultCard} className="apl-hover-card">
      <div style={s.resultTop}>
        <div>
          <p style={s.resultMatchday}>Matchday {match.matchday} - Leg {match.leg}</p>
          <Link to={`/matches/${match.id}`} style={s.resultTitleLink}>
            <span style={s.resultTitleTeam}>
              <TeamBadge team={match.homeTeam} size={44} radius={13} offsetY={3} />
              <strong style={s.resultTeamName}>{match.homeTeam.teamName}</strong>
            </span>
            <span style={s.resultVs}>vs</span>
            <span style={{ ...s.resultTitleTeam, ...s.resultTitleTeamAway }}>
              <strong style={s.resultTeamName}>{match.awayTeam.teamName}</strong>
              <TeamBadge team={match.awayTeam} size={44} radius={13} offsetY={3} />
            </span>
          </Link>
        </div>
        <div style={s.scoreBox}>
          <span>{match.homeScore ?? 0}</span>
          <span style={{ color: "#4b5563" }}>:</span>
          <span>{match.awayScore ?? 0}</span>
        </div>
      </div>

      <TimezonePair dateStr={match.matchDate} compact />

      <div style={s.resultFooter}>
        <span style={s.resultModePill}>{getResultModeLabel(match, t)}</span>
        <span style={s.resultReason}>{match.resultReason || "Result locked in"}</span>
      </div>
    </div>
  );
}

const s = {
  root: { minHeight: "100vh", background: "#060a06", color: "#e5e7eb", fontFamily: "'DM Sans', sans-serif" },
  main: { position: "relative", zIndex: 1, maxWidth: "1280px", margin: "0 auto", padding: "124px 2rem 4rem" },
  hero: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "18px", alignItems: "stretch", marginBottom: "1.25rem" },
  heroCopy: { padding: "1.35rem 1.45rem", borderRadius: "26px", border: "1px solid rgba(74,222,128,0.12)", background: "linear-gradient(180deg, rgba(9,20,12,0.88), rgba(6,15,9,0.78))", boxShadow: "0 24px 48px rgba(0,0,0,0.22)" },
  eyebrow: { color: "#4ade80", fontSize: "12px", fontWeight: 800, letterSpacing: "0.14em", textTransform: "uppercase", marginBottom: "0.6rem" },
  title: { fontSize: "clamp(28px,4vw,46px)", lineHeight: 1.04, margin: 0, color: "#f0fdf4", letterSpacing: "-0.05em" },
  sub: { marginTop: "0.9rem", maxWidth: "720px", color: "#93a39a", fontSize: "15px", lineHeight: 1.7 },
  heroActionCard: { padding: "1.2rem", borderRadius: "26px", border: "1px solid rgba(74,222,128,0.12)", background: "linear-gradient(160deg, rgba(9,22,13,0.94), rgba(11,30,17,0.88))", display: "flex", flexDirection: "column", justifyContent: "space-between", gap: "18px" },
  heroActionEyebrow: { color: "#86efac", fontSize: "11px", fontWeight: 800, letterSpacing: "0.12em", textTransform: "uppercase", marginBottom: "0.55rem" },
  heroActionTitle: { margin: 0, color: "#f0fdf4", fontSize: "24px", lineHeight: 1.08 },
  heroActionText: { marginTop: "0.65rem", color: "#93a39a", fontSize: "13px", lineHeight: 1.6 },
  heroActionButtons: { display: "flex", flexWrap: "wrap", gap: "10px" },
  primaryBtn: { border: "none", borderRadius: "999px", background: "linear-gradient(135deg, #166534, #16a34a)", color: "#f0fdf4", padding: "13px 18px", fontWeight: 800, fontSize: "13px" },
  secondaryBtn: { border: "1px solid rgba(74,222,128,0.16)", borderRadius: "999px", background: "rgba(22,163,74,0.12)", color: "#dcfce7", padding: "12px 16px", fontWeight: 800, fontSize: "13px" },
  dangerBtn: { border: "1px solid rgba(248,113,113,0.16)", borderRadius: "999px", background: "rgba(127,29,29,0.82)", color: "#fee2e2", padding: "12px 16px", fontWeight: 800, fontSize: "13px" },
  metricGrid: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "12px", marginBottom: "1rem" },
  metricCard: { padding: "1rem 1.05rem", borderRadius: "20px", border: "1px solid rgba(255,255,255,0.06)", background: "rgba(8,15,10,0.86)", display: "flex", flexDirection: "column", gap: "6px" },
  metricLabel: { color: "#6b7280", fontSize: "11px", textTransform: "uppercase", letterSpacing: "0.1em", fontWeight: 700 },
  metricValue: { color: "#f0fdf4", fontSize: "28px", lineHeight: 1, letterSpacing: "-0.04em" },
  metricHint: { color: "#93a39a", fontSize: "12px", lineHeight: 1.5 },
  pageTabs: { display: "flex", flexWrap: "wrap", gap: "10px", margin: "0 0 1rem" },
  pageTab: { display: "inline-flex", alignItems: "center", justifyContent: "center", minHeight: "38px", padding: "0 16px", borderRadius: "999px", border: "1px solid rgba(255,255,255,0.08)", background: "rgba(255,255,255,0.03)", color: "#9aa8a0", textDecoration: "none", fontSize: "12px", fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase" },
  pageTabActive: { color: "#dcfce7", borderColor: "rgba(74,222,128,0.28)", background: "rgba(22,163,74,0.16)", boxShadow: "0 0 22px rgba(34,197,94,0.12)" },
  noticeCard: { marginBottom: "1rem", padding: "1.15rem 1.2rem", borderRadius: "22px", border: "1px solid rgba(74,222,128,0.16)", background: "linear-gradient(180deg, rgba(20,45,28,0.92), rgba(10,18,12,0.96))", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "18px", alignItems: "center" },
  noticeEyebrow: { color: "#86efac", fontSize: "11px", fontWeight: 800, letterSpacing: "0.12em", textTransform: "uppercase", marginBottom: "0.45rem" },
  noticeTitle: { margin: 0, color: "#f0fdf4", fontSize: "24px", lineHeight: 1.1 },
  noticeText: { marginTop: "0.65rem", color: "#a9b8b0", fontSize: "13px", lineHeight: 1.6, maxWidth: "700px" },
  noticeTimes: { display: "flex", flexWrap: "wrap", gap: "10px", justifyContent: "flex-end" },
  noticeTimeBox: { minWidth: "210px", padding: "0.85rem 0.95rem", borderRadius: "18px", background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" },
  noticeTimeLabel: { display: "block", color: "#86efac", fontSize: "10px", fontWeight: 800, letterSpacing: "0.12em", textTransform: "uppercase", marginBottom: "6px" },
  noticeTimeValue: { display: "block", color: "#f0fdf4", fontSize: "13px", fontWeight: 700 },
  noticeTimeSub: { display: "block", color: "#93a39a", fontSize: "12px", marginTop: "4px" },
  alertCard: { marginBottom: "1rem", padding: "1.1rem 1.2rem", borderRadius: "22px", border: "1px solid rgba(74, 222, 128, 0.18)", background: "linear-gradient(180deg, rgba(18, 42, 25, 0.9), rgba(9, 20, 13, 0.92))", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "14px", alignItems: "center" },
  alertEyebrow: { color: "#86efac", fontSize: "11px", fontWeight: 800, letterSpacing: "0.12em", textTransform: "uppercase" },
  alertTitle: { margin: "8px 0 4px", color: "#f0fdf4", fontSize: "22px" },
  alertCopy: { color: "#a3b3aa", fontSize: "14px", lineHeight: 1.6 },
  error: { marginBottom: "1rem", background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.2)", borderRadius: "12px", color: "#fca5a5", padding: "12px 14px", fontSize: "13px" },
  layout: { display: "grid", gridTemplateColumns: "minmax(0, 1fr) 320px", gap: "1.25rem", alignItems: "start" },
  content: { display: "flex", flexDirection: "column", gap: "1.25rem" },
  sidebar: { position: "sticky", top: "108px", display: "flex", flexDirection: "column", gap: "1rem" },
  sidebarCard: { padding: "1rem", borderRadius: "22px", border: "1px solid rgba(255,255,255,0.06)", background: "rgba(8,15,10,0.86)" },
  sidebarTeams: { color: "#f0fdf4", fontSize: "18px", lineHeight: 1.2, fontWeight: 700, marginBottom: "0.8rem" },
  sidebarText: { color: "#93a39a", fontSize: "13px", lineHeight: 1.65, marginBottom: "0.9rem" },
  sidebarSmall: { color: "#6b7280", fontSize: "12px", lineHeight: 1.55, marginTop: "0.9rem" },
  sidebarLink: { display: "inline-flex", marginTop: "0.9rem", color: "#86efac", fontSize: "13px", fontWeight: 700 },
  sideRuleList: { display: "flex", flexDirection: "column", gap: "8px" },
  sideRule: { display: "flex", justifyContent: "space-between", gap: "10px", padding: "10px 12px", borderRadius: "14px", background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.05)" },
  sideRuleLabel: { color: "#86efac", fontSize: "11px", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em" },
  sideRuleValue: { color: "#d1d5db", fontSize: "12px", textAlign: "right" },
  slotRail: { display: "flex", flexWrap: "wrap", gap: "8px", marginBottom: "0.5rem" },
  slotChip: { display: "inline-flex", minHeight: "30px", alignItems: "center", padding: "0 10px", borderRadius: "999px", background: "rgba(22,163,74,0.12)", border: "1px solid rgba(74,222,128,0.14)", color: "#bbf7d0", fontSize: "11px", fontWeight: 700 },
  sidebarButtons: { display: "flex", flexWrap: "wrap", gap: "10px" },
  dangerGhostBtn: { border: "1px solid rgba(248,113,113,0.18)", borderRadius: "999px", background: "rgba(127,29,29,0.12)", color: "#fecaca", padding: "12px 16px", fontWeight: 800, fontSize: "13px" },
  panel: { padding: "1rem", borderRadius: "22px", border: "1px solid rgba(255,255,255,0.06)", background: "rgba(8,15,10,0.86)" },
  panelEyebrow: { color: "#4ade80", fontSize: "11px", textTransform: "uppercase", letterSpacing: "0.12em", fontWeight: 800, marginBottom: "0.35rem" },
  sectionHead: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.9rem", gap: "12px" },
  sectionTitle: { margin: 0, fontSize: "18px", color: "#f3f4f6" },
  badge: { minWidth: "26px", height: "26px", borderRadius: "999px", display: "grid", placeItems: "center", background: "rgba(22,163,74,0.16)", color: "#86efac", fontSize: "12px", fontWeight: 700 },
  matchdayGroup: { display: "flex", flexDirection: "column", gap: "12px" },
  matchdayHeader: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", marginBottom: "2px" },
  matchdayEyebrow: { color: "#6b7280", fontSize: "10px", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.12em", marginBottom: "4px" },
  matchdayTitle: { margin: 0, color: "#f0fdf4", fontSize: "22px", lineHeight: 1.05 },
  matchdayCount: { display: "inline-flex", alignItems: "center", minHeight: "30px", padding: "0 12px", borderRadius: "999px", background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.06)", color: "#d1d5db", fontSize: "12px", fontWeight: 700 },
  stack: { display: "flex", flexDirection: "column", gap: "12px" },
  matchGrid: { display: "flex", flexDirection: "column", gap: "10px" },
  empty: { color: "#6b7280", fontSize: "13px", padding: "0.3rem 0" },
  zeroCard: { padding: "1rem", borderRadius: "18px", border: "1px dashed rgba(74,222,128,0.18)", background: "rgba(255,255,255,0.02)" },
  zeroTitle: { margin: 0, color: "#f0fdf4", fontSize: "18px" },
  zeroText: { marginTop: "0.65rem", color: "#8fa096", fontSize: "13px", lineHeight: 1.65, maxWidth: "640px" },
  matchCard: { padding: "0.9rem 1rem", borderRadius: "18px", border: "1px solid rgba(255,255,255,0.06)", background: "linear-gradient(180deg, rgba(11,20,13,0.92), rgba(10,17,12,0.84))" },
  matchTop: { display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto", gap: "14px", alignItems: "start", marginBottom: "0.8rem" },
  matchTopCopy: { minWidth: 0 },
  matchday: { color: "#4ade80", fontSize: "11px", textTransform: "uppercase", letterSpacing: "0.1em", fontWeight: 800, marginBottom: "0.35rem" },
  cardTitle: { fontSize: "22px", color: "#f9fafb", margin: 0, lineHeight: 1.08 },
  matchLink: { textDecoration: "none" },
  cardMeta: { marginTop: "7px", color: "#6b7280", fontSize: "13px", lineHeight: 1.55, textAlign: "center" },
  fixtureTeams: { display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto minmax(0, 1fr)", alignItems: "center", gap: "14px", minWidth: 0, width: "min(100%, 860px)", margin: "0.1rem auto 0" },
  fixtureTeam: { display: "flex", alignItems: "center", justifyContent: "center", gap: "10px", minWidth: 0 },
  fixtureTeamName: { color: "#f9fafb", fontSize: "20px", fontWeight: 800, lineHeight: 1.05, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
  fixtureVs: { color: "#4ade80", fontSize: "11px", fontWeight: 800, letterSpacing: "0.16em", textTransform: "uppercase", flexShrink: 0 },
  statusPill: { justifySelf: "end", alignSelf: "start", padding: "8px 10px", borderRadius: "999px", background: "rgba(22,163,74,0.12)", color: "#bbf7d0", fontSize: "11px", fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", flexShrink: 0 },
  timezonePair: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "10px", marginBottom: "0.95rem" },
  timezonePairCompact: { display: "flex", gap: "8px", flexWrap: "wrap", justifyContent: "flex-end", marginTop: "0.25rem" },
  timezoneChip: { padding: "0.8rem 0.9rem", borderRadius: "16px", background: "rgba(0,0,0,0.14)", border: "1px solid rgba(255,255,255,0.05)" },
  timezoneLabel: { display: "block", color: "#6b7280", fontSize: "10px", textTransform: "uppercase", letterSpacing: "0.1em", fontWeight: 800, marginBottom: "5px" },
  timezoneValue: { color: "#f0fdf4", fontSize: "13px", lineHeight: 1.4 },
  teamLogo: { width: "36px", height: "36px", objectFit: "cover", borderRadius: "999px", border: "1px solid rgba(255,255,255,0.1)", flexShrink: 0, background: "#08110b" },
  teamLogoFallback: { width: "36px", height: "36px", borderRadius: "999px", border: "1px solid rgba(255,255,255,0.1)", background: "radial-gradient(circle at 30% 30%, rgba(22,163,74,0.24), rgba(8,17,11,0.96))", flexShrink: 0, padding: "6px" },
  cardGrid: { display: "flex", justifyContent: "flex-end", alignItems: "center", flexWrap: "wrap", gap: "12px" },
  cardBlock: { padding: "12px", borderRadius: "16px", background: "rgba(0,0,0,0.16)", border: "1px solid rgba(255,255,255,0.04)" },
  blockLabel: { color: "#6b7280", fontSize: "11px", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: "0.35rem", fontWeight: 700 },
  blockValue: { color: "#e5e7eb", fontSize: "14px", lineHeight: 1.55 },
  uploadBtn: { display: "inline-flex", alignItems: "center", justifyContent: "center", minHeight: "40px", borderRadius: "12px", padding: "0 14px", background: "rgba(22,163,74,0.12)", border: "1px solid rgba(22,163,74,0.14)", color: "#dcfce7", fontSize: "13px", fontWeight: 700 },
  lineupPanel: { marginTop: "1rem", padding: "0.9rem", borderRadius: "18px", background: "rgba(4,12,7,0.68)", border: "1px solid rgba(74,222,128,0.12)" },
  lineupPanelHead: { display: "flex", justifyContent: "space-between", gap: "12px", alignItems: "center", flexWrap: "wrap", marginBottom: "0.8rem" },
  lineupEyebrow: { color: "#86efac", fontSize: "10px", fontWeight: 800, letterSpacing: "0.12em", textTransform: "uppercase", marginBottom: "4px" },
  lineupTitle: { margin: 0, color: "#f0fdf4", fontSize: "16px" },
  lineupGrid: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "10px" },
  lineupField: { display: "flex", flexDirection: "column", gap: "6px" },
  lineupSelectWrap: { width: "100%" },
  lineupLabel: { color: "#8ddfa2", fontSize: "11px", fontWeight: 800, letterSpacing: "0.1em" },
  lineupHint: { margin: "0.75rem 0 0", color: "#7f9187", fontSize: "12px", lineHeight: 1.5 },
  primaryMiniBtn: { border: "none", borderRadius: "999px", background: "linear-gradient(135deg, #166534, #16a34a)", color: "#f0fdf4", minHeight: "36px", padding: "0 14px", fontWeight: 800, fontSize: "12px" },
  adminQuickRow: { display: "flex", flexWrap: "wrap", gap: "10px", marginTop: "0.95rem" },
  quickAction: { border: "1px solid rgba(255,255,255,0.08)", borderRadius: "999px", background: "rgba(255,255,255,0.02)", color: "#d1d5db", padding: "8px 12px", fontWeight: 700, fontSize: "12px" },
  quickActionActive: { border: "1px solid rgba(74,222,128,0.16)", borderRadius: "999px", background: "rgba(22,163,74,0.14)", color: "#dcfce7", padding: "8px 12px", fontWeight: 700, fontSize: "12px" },
  adminStrip: { marginTop: "1rem", paddingTop: "1rem", borderTop: "1px solid rgba(255,255,255,0.06)", display: "flex", flexDirection: "column", gap: "12px" },
  adminBlock: { padding: "12px", borderRadius: "16px", background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.05)" },
  adminBlockHead: { marginBottom: "10px" },
  adminBlockTitle: { margin: 0, color: "#f0fdf4", fontSize: "14px" },
  adminBlockText: { display: "block", marginTop: "4px", color: "#6b7280", fontSize: "12px" },
  inlineFormWide: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "10px", alignItems: "center" },
  inlineFormStack: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "10px", alignItems: "center" },
  input: { width: "100%", background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: "12px", padding: "11px 12px", color: "#f3f4f6" },
  ghostBtn: { border: "1px solid rgba(255,255,255,0.1)", borderRadius: "12px", background: "rgba(255,255,255,0.03)", color: "#d1d5db", padding: "0 14px", minHeight: "42px", fontWeight: 700, fontSize: "13px" },
  resultCard: { padding: "1.05rem 1.15rem", borderRadius: "22px", border: "1px solid rgba(255,255,255,0.08)", background: "linear-gradient(135deg, rgba(255,255,255,0.045), rgba(9,18,12,0.86))" },
  resultTop: { display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto", gap: "0.85rem", alignItems: "center" },
  resultMatchday: { color: "#7ff0a0", fontSize: "12px", fontWeight: 900, textTransform: "uppercase", letterSpacing: "0.12em", margin: "0 0 0.75rem" },
  resultTitleLink: { display: "inline-flex", gap: "14px", alignItems: "center", maxWidth: "100%", color: "#f0fdf4", textDecoration: "none" },
  resultTitleTeam: { display: "inline-flex", alignItems: "center", gap: "10px", minWidth: 0, maxWidth: "320px" },
  resultTitleTeamAway: { justifyContent: "flex-end", textAlign: "right" },
  resultTeamName: { minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: "clamp(20px, 1.55vw, 26px)", lineHeight: 1.04, letterSpacing: "-0.045em" },
  resultVs: { color: "#7ff0a0", fontSize: "13px", fontWeight: 900, letterSpacing: "0.14em", textTransform: "uppercase", textShadow: "0 0 16px rgba(74,222,128,0.35)" },
  scoreBox: { display: "flex", gap: "8px", alignItems: "center", fontSize: "clamp(32px, 2.4vw, 44px)", color: "#f0fdf4", fontWeight: 900, letterSpacing: "-0.065em", flexShrink: 0 },
  resultFooter: { display: "flex", justifyContent: "space-between", gap: "12px", alignItems: "center", marginTop: "0.95rem", flexWrap: "wrap" },
  resultModePill: { display: "inline-flex", minHeight: "30px", alignItems: "center", padding: "0 12px", borderRadius: "999px", background: "rgba(22,163,74,0.12)", border: "1px solid rgba(74,222,128,0.14)", color: "#bbf7d0", fontSize: "11px", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em" },
  resultReason: { color: "#6b7280", fontSize: "13px" },
};
