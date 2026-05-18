import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import Aurora from "../components/Aurora";
import AutoFitText from "../components/AutoFitText";
import Navbar from "../components/Navbar";
import TeamMark from "../components/TeamMark";
import { canManageTeam, getAuthHeaders, isAdminUser } from "../lib/auth";
import { useI18n } from "../lib/i18n";

// ── Shared division helpers ────────────────────────────────────────────────
export const DIVISION_MAP = { 0: "Premier", 1: "First", 2: "Second", 3: "Amateur" };
export const DIVISION_LABEL = { Premier: "Premier", First: "1st", Second: "2nd", Amateur: "Amateur" };
export const DIVISION_COLOR = {
  Premier: "#f59e0b",
  First:   "#16a34a",
  Second:  "#3b82f6",
  Amateur: "#8b5cf6",
};

export function normalizeDivision(val) {
  if (typeof val === "number") return DIVISION_MAP[val] ?? "Amateur";
  const map = { premier: "Premier", first: "First", second: "Second", amateur: "Amateur" };
  return map[String(val).toLowerCase()] ?? String(val);
}
// ──────────────────────────────────────────────────────────────────────────────

const TABS = ["All", "Premier", "First", "Second", "Amateur"];

export default function Teams() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const isAdmin = isAdminUser();

  const [teams,    setTeams]    = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [error,    setError]    = useState(null);
  const [tab,      setTab]      = useState("All");
  const [search,   setSearch]   = useState("");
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
      setTeams((prev) => prev.filter((t) => t.id !== team.id));
    } catch (e) {
      alert(`${t("teams.deleteFailed")}: ${e.message}`);
    } finally {
      setDeleting(null);
    }
  }

  const visible = teams.filter((t) => {
    const div = normalizeDivision(t.division);
    if (tab !== "All" && div !== tab) return false;
    if (search && !t.teamName.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const countOf = (name) =>
    name === "All"
      ? teams.length
      : teams.filter((t) => normalizeDivision(t.division) === name).length;

  return (
    <div style={s.root}>
      <Aurora />
      <Navbar />
      <main style={s.main}>

        {/* Header */}
        <div style={s.pageHeader}>
          <div>
            <h1 style={s.pageTitle}>{t("teams.title")}</h1>
            <p style={s.pageSub}>
              {loading ? "Loading…" : `${teams.length} club${teams.length !== 1 ? "s" : ""} across 4 divisions`}
            </p>
          </div>
          {isAdmin && (
            <button style={s.btnPrimary} onClick={() => navigate("/teams/new")}>
              + {t("teams.createTeam")}
            </button>
          )}
        </div>

        {/* Controls */}
        <div style={s.controls}>
          <div style={s.tabs}>
            {TABS.map((t) => (
              <button
                key={t}
                style={{ ...s.tab, ...(tab === t ? s.tabActive : {}) }}
                onClick={() => setTab(t)}
              >
                {DIVISION_LABEL[t] ?? t}
                <span style={{ ...s.tabCount, ...(tab === t ? s.tabCountActive : {}) }}>
                  {countOf(t)}
                </span>
              </button>
            ))}
          </div>
          <input
            style={s.searchInput}
            placeholder="Search teams…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {error && <div style={s.errorBanner}>Failed to load teams — {error}</div>}

        {/* Content */}
        {loading ? (
          <SkeletonGrid />
        ) : visible.length === 0 ? (
          <Empty
            search={search}
            tab={tab}
            canCreate={isAdmin}
            onCreate={() => navigate("/teams/new")}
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
              />
            ))}
          </div>
        )}

      </main>
    </div>
  );
}

// ── Team card ──────────────────────────────────────────────────────────────────

function TeamCard({ team, onOpen, onEdit, onDelete, deleting, canManage }) {
  const [imgErr, setImgErr] = useState(false);
  const div   = normalizeDivision(team.division);
  const color = DIVISION_COLOR[div] ?? "#6b7280";
  const label = DIVISION_LABEL[div] ?? div;

  return (
    <div style={{ ...s.card, borderColor: color + "28" }} onClick={onOpen} role="button" tabIndex={0}>
      {/* Logo */}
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

      {/* Info */}
      <div style={s.cardInfo}>
        <div style={s.cardRow}>
          <AutoFitText text={team.teamName} maxFontSize={15} minFontSize={11} style={s.teamName} />
          <DivBadge label={label} color={color} />
        </div>
        <p style={s.ownerLine}>
          {team.owner
            ? <>
                <span style={{ ...s.dot, color: "#16a34a" }}>●</span>
                {team.owner.username ?? `User #${team.ownerId}`}
              </>
            : <>
                <span style={{ ...s.dot, color: "#374151" }}>●</span>
                <span style={{ color: "#374151" }}>No owner assigned</span>
              </>
          }
        </p>
      </div>

      {canManage && (
        <div style={s.actions}>
          <button style={s.btnEdit} onClick={(event) => { event.stopPropagation(); onEdit(); }}>Edit</button>
          <button
            style={{ ...s.btnDel, opacity: deleting ? 0.5 : 1 }}
            onClick={(event) => { event.stopPropagation(); onDelete(); }}
            disabled={deleting}
          >
            {deleting ? "Deleting…" : "Delete"}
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

function Empty({ search, tab, onCreate, canCreate }) {
  const msg = search
    ? `No teams match "${search}"`
    : tab !== "All"
    ? `No teams in ${DIVISION_LABEL[tab]} yet`
    : "No teams registered yet";

  return (
    <div style={s.empty}>
      <p style={s.emptyMsg}>{msg}</p>
      {!search && tab === "All" && canCreate && (
        <button style={s.btnPrimary} onClick={onCreate}>Create the first team</button>
      )}
    </div>
  );
}

function SkeletonGrid() {
  return (
    <div style={s.grid}>
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} style={{ ...s.card, borderColor: "rgba(255,255,255,0.06)" }}>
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

// ── Styles ─────────────────────────────────────────────────────────────────────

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
    background: "transparent",
    border: "none",
    color: "#6b7280",
    fontSize: "13px",
    fontWeight: 500,
    padding: "6px 12px",
    borderRadius: "7px",
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    gap: "6px",
    fontFamily: "'DM Sans', sans-serif",
  },
  tabActive: { background: "rgba(255,255,255,0.08)", color: "#f3f4f6" },
  tabCount: {
    fontSize: "11px",
    background: "rgba(255,255,255,0.06)",
    color: "#4b5563",
    padding: "1px 6px",
    borderRadius: "10px",
  },
  tabCountActive: { background: "rgba(22,163,74,0.15)", color: "#16a34a" },
  searchInput: {
    marginLeft: "auto",
    background: "rgba(255,255,255,0.04)",
    border: "1px solid rgba(255,255,255,0.08)",
    borderRadius: "8px",
    color: "#e5e7eb",
    fontSize: "13px",
    padding: "8px 14px",
    outline: "none",
    width: "220px",
    fontFamily: "'DM Sans', sans-serif",
  },
  errorBanner: {
    background: "rgba(239,68,68,0.08)",
    border: "1px solid rgba(239,68,68,0.2)",
    borderRadius: "8px",
    color: "#f87171",
    fontSize: "13px",
    padding: "10px 16px",
    marginBottom: "1.5rem",
  },

  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(290px, 1fr))",
    gap: "14px",
  },
  card: {
    background: "rgba(255,255,255,0.03)",
    border: "1px solid",
    borderRadius: "14px",
    padding: "1.25rem",
    display: "flex",
    flexDirection: "column",
    gap: "14px",
    backdropFilter: "blur(8px)",
    cursor: "pointer",
  },
  logoBox: {
    width: "56px",
    height: "56px",
    borderRadius: "12px",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    flexShrink: 0,
  },
  logoImg: { width: "100%", height: "100%", objectFit: "cover" },
  cardInfo: { flex: 1 },
  cardRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: "8px",
    marginBottom: "6px",
  },
  teamName: { fontSize: "15px", fontWeight: 600, color: "#f3f4f6", lineHeight: 1.3 },
  ownerLine: {
    fontSize: "12px",
    color: "#6b7280",
    margin: 0,
    display: "flex",
    alignItems: "center",
    gap: "6px",
  },
  dot: { fontSize: "8px" },
  actions: {
    display: "flex",
    gap: "8px",
    borderTop: "1px solid rgba(255,255,255,0.05)",
    paddingTop: "12px",
  },
  btnEdit: {
    flex: 1,
    background: "rgba(255,255,255,0.05)",
    border: "1px solid rgba(255,255,255,0.08)",
    borderRadius: "7px",
    color: "#d1d5db",
    fontSize: "13px",
    fontWeight: 500,
    padding: "7px 0",
    cursor: "pointer",
    fontFamily: "'DM Sans', sans-serif",
  },
  btnDel: {
    flex: 1,
    background: "rgba(239,68,68,0.07)",
    border: "1px solid rgba(239,68,68,0.18)",
    borderRadius: "7px",
    color: "#f87171",
    fontSize: "13px",
    fontWeight: 500,
    padding: "7px 0",
    cursor: "pointer",
    fontFamily: "'DM Sans', sans-serif",
  },
  btnPrimary: {
    background: "#16a34a",
    color: "#fff",
    padding: "10px 22px",
    borderRadius: "9px",
    fontWeight: 600,
    fontSize: "14px",
    border: "none",
    cursor: "pointer",
    boxShadow: "0 0 20px rgba(22,163,74,0.3)",
    fontFamily: "'DM Sans', sans-serif",
    whiteSpace: "nowrap",
  },
  empty: {
    padding: "4rem 2rem",
    textAlign: "center",
    background: "rgba(255,255,255,0.02)",
    border: "1px solid rgba(255,255,255,0.05)",
    borderRadius: "14px",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "1.25rem",
  },
  emptyMsg: { fontSize: "14px", color: "#4b5563", margin: 0 },
  skeletonLine: {
    height: "13px",
    borderRadius: "6px",
    background: "rgba(255,255,255,0.06)",
    width: "70%",
  },
};
