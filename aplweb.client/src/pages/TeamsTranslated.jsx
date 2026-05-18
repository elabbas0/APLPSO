import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import Aurora from "../components/Aurora";
import AutoFitText from "../components/AutoFitText";
import Navbar from "../components/Navbar";
import TeamMark from "../components/TeamMark";
import { canManageTeam, getAuthHeaders, isAdminUser } from "../lib/auth";
import { useI18n } from "../lib/i18n";

export const DIVISION_MAP = { 0: "Premier", 1: "First", 2: "Second", 3: "Amateur" };
export const DIVISION_LABEL = { Premier: "Premier", First: "1st", Second: "2nd", Amateur: "Amateur" };
export const DIVISION_COLOR = {
  Premier: "#f59e0b",
  First: "#16a34a",
  Second: "#3b82f6",
  Amateur: "#8b5cf6",
};

export function normalizeDivision(val) {
  if (typeof val === "number") return DIVISION_MAP[val] ?? "Amateur";
  const map = { premier: "Premier", first: "First", second: "Second", amateur: "Amateur" };
  return map[String(val).toLowerCase()] ?? String(val);
}

const TABS = ["All", "Premier", "First", "Second", "Amateur"];

function getTabLabel(tab, t) {
  const map = {
    All: t("teams.all"),
    Premier: t("teams.premier"),
    First: t("teams.first"),
    Second: t("teams.second"),
    Amateur: t("teams.amateur"),
  };
  return map[tab] ?? tab;
}

export default function TeamsTranslated() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const isAdmin = isAdminUser();

  const [teams, setTeams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [tab, setTab] = useState("All");
  const [search, setSearch] = useState("");
  const [deleting, setDeleting] = useState(null);

  useEffect(() => { loadTeams(); }, []);

  async function loadTeams() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/teams");
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
      setTeams(await res.json());
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete(team) {
    if (!window.confirm(`${t("teams.deleteConfirmPrefix")} "${team.teamName}"? ${t("teams.deleteConfirmSuffix")}`)) return;
    setDeleting(team.id);
    try {
      const res = await fetch(`/api/teams/${team.id}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });
      if (!res.ok) throw new Error(res.statusText);
      setTeams((prev) => prev.filter((item) => item.id !== team.id));
    } catch (e) {
      alert(`${t("teams.deleteFailed")}: ${e.message}`);
    } finally {
      setDeleting(null);
    }
  }

  const visible = teams.filter((team) => {
    const div = normalizeDivision(team.division);
    if (tab !== "All" && div !== tab) return false;
    if (search && !team.teamName.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const countOf = (name) =>
    name === "All"
      ? teams.length
      : teams.filter((team) => normalizeDivision(team.division) === name).length;

  return (
    <div style={s.root}>
      <Aurora />
      <Navbar />
      <main style={s.main}>
        <div style={s.pageHeader}>
          <div>
            <h1 style={s.pageTitle}>{t("teams.title")}</h1>
            <p style={s.pageSub}>
              {loading ? t("teams.loading") : `${teams.length} ${t("teams.clubsAcross")}`}
            </p>
          </div>
          {isAdmin && (
            <button style={s.btnPrimary} onClick={() => navigate("/teams/new")}>
              + {t("teams.createTeam")}
            </button>
          )}
        </div>

        <div style={s.controls}>
          <div style={s.tabs}>
            {TABS.map((item) => (
              <button
                key={item}
                style={{ ...s.tab, ...(tab === item ? s.tabActive : {}) }}
                onClick={() => setTab(item)}
              >
                {getTabLabel(item, t)}
                <span style={{ ...s.tabCount, ...(tab === item ? s.tabCountActive : {}) }}>
                  {countOf(item)}
                </span>
              </button>
            ))}
          </div>
          <input
            style={s.searchInput}
            placeholder={t("teams.searchPlaceholder")}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>

        {error && <div style={s.errorBanner}>{t("teams.failedToLoad")} - {error}</div>}

        {loading ? (
          <SkeletonGrid />
        ) : visible.length === 0 ? (
          <Empty
            search={search}
            tab={tab}
            canCreate={isAdmin}
            onCreate={() => navigate("/teams/new")}
            t={t}
          />
        ) : (
          <div style={s.grid}>
            {visible.map((team) => (
              <TeamCard
                key={team.id}
                team={team}
                canManage={canManageTeam(team)}
                deleting={deleting === team.id}
                onOpen={() => navigate(`/teams/${team.id}`)}
                onEdit={() => navigate(`/teams/${team.id}/edit`)}
                onDelete={() => handleDelete(team)}
                t={t}
              />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

function TeamCard({ team, onOpen, onEdit, onDelete, deleting, canManage, t }) {
  const [imgErr, setImgErr] = useState(false);
  const div = normalizeDivision(team.division);
  const color = DIVISION_COLOR[div] ?? "#6b7280";
  const label = DIVISION_LABEL[div] ?? div;

  return (
    <div style={{ ...s.card, borderColor: color + "28" }} onClick={onOpen} role="button" tabIndex={0}>
      <div style={{ ...s.logoBox, background: color + "18" }}>
        {team.teamLogo && !imgErr ? (
          <img
            src={team.teamLogo}
            alt={team.teamName}
            style={s.logoImg}
            onError={() => setImgErr(true)}
          />
        ) : (
          <TeamMark
            teamName={team.teamName}
            teamAbbreviation={team.teamAbbreviation}
            color={color}
            maxFontSize={24}
            minFontSize={10}
          />
        )}
      </div>

      <div style={s.cardInfo}>
        <div style={s.cardRow}>
          <AutoFitText text={team.teamName} maxFontSize={15} minFontSize={11} style={s.teamName} />
          <DivBadge label={label} color={color} />
        </div>
        <p style={s.ownerLine}>
          {team.owner ? (
            <>
              <span style={{ ...s.dot, color: "#16a34a" }}>•</span>
              {team.owner.username ?? `User #${team.ownerId}`}
            </>
          ) : (
            <>
              <span style={{ ...s.dot, color: "#374151" }}>•</span>
              <span style={{ color: "#374151" }}>{t("teams.noOwnerAssigned")}</span>
            </>
          )}
        </p>
      </div>

      {canManage && (
        <div style={s.actions}>
          <button style={s.btnEdit} onClick={(event) => { event.stopPropagation(); onEdit(); }}>{t("teams.edit")}</button>
          <button
            style={{ ...s.btnDel, opacity: deleting ? 0.5 : 1 }}
            onClick={(event) => { event.stopPropagation(); onDelete(); }}
            disabled={deleting}
          >
            {deleting ? t("teams.deleting") : t("teams.delete")}
          </button>
        </div>
      )}
    </div>
  );
}

function DivBadge({ label, color }) {
  return (
    <span style={{
      fontSize: "11px", fontWeight: 600, padding: "2px 8px",
      borderRadius: "4px", background: color + "1a", color,
      border: `1px solid ${color}33`, letterSpacing: "0.04em", whiteSpace: "nowrap",
    }}>
      {label}
    </span>
  );
}

function Empty({ search, tab, onCreate, canCreate, t }) {
  const msg = search
    ? `${t("teams.noTeamsMatch")} "${search}"`
    : tab !== "All"
      ? `${t("teams.noTeamsIn")} ${getTabLabel(tab, t)} ${t("teams.yet")}`
      : t("teams.noTeamsRegistered");

  return (
    <div style={s.empty}>
      <p style={s.emptyMsg}>{msg}</p>
      {!search && tab === "All" && canCreate && (
        <button style={s.btnPrimary} onClick={onCreate}>{t("teams.createFirstTeam")}</button>
      )}
    </div>
  );
}

function SkeletonGrid() {
  return (
    <div style={s.grid}>
      {Array.from({ length: 6 }).map((_, index) => (
        <div key={index} style={{ ...s.card, borderColor: "rgba(255,255,255,0.06)" }}>
          <div style={{ ...s.logoBox, background: "rgba(255,255,255,0.05)" }} />
          <div style={s.cardInfo}>
            <div style={s.skeletonLine} />
            <div style={{ ...s.skeletonLine, width: "45%", marginTop: 8 }} />
          </div>
        </div>
      ))}
    </div>
  );
}

const s = {
  root: {
    minHeight: "100vh",
    background: "#060a06",
    fontFamily: "'DM Sans', sans-serif",
    color: "#e5e7eb",
  },
  main: {
    position: "relative",
    zIndex: 1,
    maxWidth: "1100px",
    margin: "0 auto",
    padding: "120px 2rem 4rem",
  },
  pageHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-end",
    marginBottom: "2rem",
    flexWrap: "wrap",
    gap: "1rem",
  },
  pageTitle: {
    fontSize: "clamp(28px,4vw,42px)",
    fontWeight: 700,
    color: "#f9fafb",
    margin: "0 0 4px",
    letterSpacing: "-0.02em",
  },
  pageSub: { fontSize: "13px", color: "#4b5563", margin: 0 },
  controls: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    marginBottom: "1.75rem",
    flexWrap: "wrap",
  },
  tabs: {
    display: "flex",
    gap: "3px",
    background: "rgba(255,255,255,0.04)",
    border: "1px solid rgba(255,255,255,0.07)",
    borderRadius: "10px",
    padding: "4px",
    flexWrap: "wrap",
  },
  tab: {
    border: "none",
    background: "transparent",
    color: "#9ca3af",
    padding: "10px 14px",
    borderRadius: "8px",
    fontSize: "13px",
    fontWeight: 600,
    display: "inline-flex",
    alignItems: "center",
    gap: "8px",
  },
  tabActive: {
    background: "rgba(22,163,74,0.14)",
    color: "#dcfce7",
  },
  tabCount: {
    minWidth: "22px",
    height: "22px",
    borderRadius: "999px",
    display: "grid",
    placeItems: "center",
    background: "rgba(255,255,255,0.06)",
    color: "#9ca3af",
    fontSize: "11px",
    fontWeight: 700,
  },
  tabCountActive: {
    background: "rgba(74,222,128,0.18)",
    color: "#dcfce7",
  },
  searchInput: {
    minWidth: "240px",
    flex: 1,
    maxWidth: "340px",
    background: "rgba(255,255,255,0.04)",
    border: "1px solid rgba(255,255,255,0.08)",
    borderRadius: "10px",
    padding: "11px 14px",
    color: "#f9fafb",
    fontSize: "13px",
  },
  errorBanner: {
    marginBottom: "1.25rem",
    background: "rgba(239,68,68,0.08)",
    border: "1px solid rgba(239,68,68,0.2)",
    borderRadius: "12px",
    color: "#f87171",
    fontSize: "13px",
    padding: "12px 14px",
  },
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
    gap: "14px",
  },
  card: {
    display: "flex",
    gap: "14px",
    alignItems: "center",
    background: "rgba(255,255,255,0.03)",
    border: "1px solid rgba(255,255,255,0.06)",
    borderRadius: "16px",
    padding: "14px",
    cursor: "pointer",
  },
  logoBox: {
    width: "66px",
    height: "66px",
    borderRadius: "14px",
    display: "grid",
    placeItems: "center",
    flexShrink: 0,
    overflow: "hidden",
  },
  logoImg: { width: "100%", height: "100%", objectFit: "cover" },
  cardInfo: { minWidth: 0, flex: 1 },
  cardRow: {
    display: "flex",
    justifyContent: "space-between",
    gap: "10px",
    alignItems: "center",
    marginBottom: "6px",
  },
  teamName: { color: "#f9fafb", fontWeight: 700 },
  ownerLine: { margin: 0, color: "#9ca3af", fontSize: "13px", display: "flex", alignItems: "center", gap: "6px" },
  dot: { fontSize: "11px" },
  actions: { display: "flex", gap: "8px", flexShrink: 0 },
  btnPrimary: {
    border: "none",
    borderRadius: "10px",
    background: "linear-gradient(135deg, #166534, #16a34a)",
    color: "#f0fdf4",
    padding: "11px 15px",
    fontSize: "13px",
    fontWeight: 700,
  },
  btnEdit: {
    border: "1px solid rgba(255,255,255,0.08)",
    background: "rgba(255,255,255,0.04)",
    color: "#d1d5db",
    borderRadius: "9px",
    padding: "8px 11px",
    fontSize: "12px",
    fontWeight: 600,
  },
  btnDel: {
    border: "1px solid rgba(239,68,68,0.18)",
    background: "rgba(239,68,68,0.08)",
    color: "#fca5a5",
    borderRadius: "9px",
    padding: "8px 11px",
    fontSize: "12px",
    fontWeight: 600,
  },
  empty: {
    padding: "2rem",
    borderRadius: "18px",
    border: "1px dashed rgba(255,255,255,0.08)",
    background: "rgba(255,255,255,0.02)",
    textAlign: "center",
  },
  emptyMsg: { margin: "0 0 1rem", color: "#9ca3af", fontSize: "14px" },
  skeletonLine: {
    width: "70%",
    height: "12px",
    borderRadius: "999px",
    background: "rgba(255,255,255,0.06)",
  },
};
