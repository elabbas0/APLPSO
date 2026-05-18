import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import Aurora from "../components/Aurora";
import Navbar from "../components/Navbar";
import AutoFitText from "../components/AutoFitText";
import TeamMark from "../components/TeamMark";
import UserSearchSelect from "../components/UserSearchSelect";
import { DIVISION_COLOR, DIVISION_LABEL, normalizeDivision } from "./Teams";
import { canManageTeam, getAuthHeaders, getStoredUser, isAdminUser } from "../lib/auth";
import { deriveTeamAbbreviation, normalizeTeamAbbreviation, sanitizeTeamAbbreviationInput } from "../lib/teamBranding";

const DIVISION_OPTIONS = [
  { value: 0, key: "Premier", label: "Premier" },
  { value: 1, key: "First", label: "1st Division" },
  { value: 2, key: "Second", label: "2nd Division" },
  { value: 3, key: "Amateur", label: "Amateur" },
];

const EMPTY_FORM = { teamName: "", teamAbbreviation: "", teamLogo: "", division: 3, ownerId: "", coOwnerId: "" };

export default function TeamEditor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isEdit = Boolean(id);
  const currentUser = getStoredUser();
  const isAdmin = isAdminUser(currentUser);

  const [form, setForm] = useState(EMPTY_FORM);
  const [team, setTeam] = useState(null);
  const [users, setUsers] = useState([]);
  const [selectedMemberId, setSelectedMemberId] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [memberSaving, setMemberSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState(null);
  const [logoErr, setLogoErr] = useState(false);

  const canManage = isEdit ? canManageTeam(team, currentUser) : isAdmin;
  const effectiveOwnerId = Number(form.ownerId || team?.ownerId || 0);
  const effectiveCoOwnerId = Number(form.coOwnerId || team?.coOwnerId || 0);

  useEffect(() => {
    async function load() {
      setLoading(true);
      setApiError(null);

      try {
        const directoryPromise = localStorage.getItem("token")
          ? fetch("/api/users/directory", { headers: getAuthHeaders() }).then(async (res) => {
              if (!res.ok) throw new Error("Could not load users.");
              return res.json();
            })
          : Promise.resolve([]);

        const teamPromise = isEdit
          ? fetch(`/api/teams/${id}`).then(async (res) => {
              if (!res.ok) throw new Error("Could not load team.");
              return res.json();
            })
          : Promise.resolve(null);

        const [directory, loadedTeam] = await Promise.all([directoryPromise, teamPromise]);

        setUsers(directory);

        if (loadedTeam) {
          const divKey = normalizeDivision(loadedTeam.division);
          const divInt = DIVISION_OPTIONS.find((item) => item.key === divKey)?.value ?? 3;

          setTeam(loadedTeam);
          setForm({
            teamName: loadedTeam.teamName ?? "",
            teamAbbreviation: loadedTeam.teamAbbreviation ?? deriveTeamAbbreviation(loadedTeam.teamName ?? ""),
            teamLogo: loadedTeam.teamLogo ?? "",
            division: divInt,
            ownerId: String(loadedTeam.ownerId ?? ""),
            coOwnerId: String(loadedTeam.coOwnerId ?? ""),
          });
        }
      } catch (err) {
        setApiError(err.message);
      } finally {
        setLoading(false);
      }
    }

    load();
  }, [id, isEdit]);

  useEffect(() => {
    setLogoErr(false);
  }, [form.teamLogo]);

  const availableOwners = useMemo(
    () => users
      .filter((user) => user.teamId == null || user.teamId === Number(id))
      .map((user) => ({
        ...user,
        note: user.isAdmin ? "admin" : user.teamId === Number(id) ? "current team" : "available",
      })),
    [users, id]
  );

  const availableCoOwners = useMemo(
    () => users
      .filter((user) => user.id !== effectiveOwnerId)
      .filter((user) => user.teamId == null || user.teamId === Number(id))
      .map((user) => ({
        ...user,
        note: user.isAdmin ? "admin" : user.teamId === Number(id) ? "current team" : "available",
      })),
    [users, id, effectiveOwnerId]
  );

  const availableMembers = useMemo(() => {
    if (!team) return [];

    return users.filter((user) =>
      user.id !== team.ownerId && (user.teamId == null || user.teamId === team.id)
    ).map((user) => ({
      ...user,
      note: user.teamId === team.id ? "already on this team" : user.isAdmin ? "admin" : "available",
    }));
  }, [team, users]);

  function updateField(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: null }));
    }
  }

  function updateTeamName(value) {
    setForm((prev) => {
      const previousDerived = deriveTeamAbbreviation(prev.teamName);
      const shouldSyncAbbreviation = !prev.teamAbbreviation || prev.teamAbbreviation === previousDerived;

      return {
        ...prev,
        teamName: value,
        teamAbbreviation: shouldSyncAbbreviation
          ? normalizeTeamAbbreviation(prev.teamAbbreviation, value)
          : prev.teamAbbreviation,
      };
    });

    if (errors.teamName || errors.teamAbbreviation) {
      setErrors((prev) => ({ ...prev, teamName: null, teamAbbreviation: null }));
    }
  }

  function updateTeamAbbreviation(value) {
    updateField("teamAbbreviation", sanitizeTeamAbbreviationInput(value));
  }

  function validate() {
    const nextErrors = {};

    if (!form.teamName.trim()) nextErrors.teamName = "Team name is required.";
    if (form.teamName.trim().length > 60) nextErrors.teamName = "Max 60 characters.";
    if (!form.teamAbbreviation.trim()) nextErrors.teamAbbreviation = "Team abbreviation is required.";
    if (!isEdit && !form.teamLogo.trim()) nextErrors.teamLogo = "Team logo is required.";
    if (form.teamLogo && !/^https?:\/\/.+/.test(form.teamLogo)) {
      nextErrors.teamLogo = "Must be a valid http/https URL.";
    }
    if (isAdmin && !form.ownerId) {
      nextErrors.ownerId = "Choose an owner for this team.";
    }
    if (isAdmin && form.coOwnerId && Number(form.coOwnerId) === Number(form.ownerId)) {
      nextErrors.coOwnerId = "Co-owner must be different from owner.";
    }

    return nextErrors;
  }

  async function handleSubmit() {
    const nextErrors = validate();
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    setApiError(null);

    try {
      const res = await fetch(isEdit ? `/api/teams/${id}` : "/api/teams", {
        method: isEdit ? "PUT" : "POST",
        headers: getAuthHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          teamName: form.teamName.trim(),
          teamAbbreviation: normalizeTeamAbbreviation(form.teamAbbreviation, form.teamName),
          teamLogo: form.teamLogo.trim() || null,
          division: form.division,
          ownerId: effectiveOwnerId,
          coOwnerId: form.coOwnerId ? Number(form.coOwnerId) : null,
        }),
      });

      const body = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(body?.message ?? body?.title ?? res.statusText);
      }

      if (isEdit) {
        setTeam(body);
      } else {
        navigate(`/teams/${body.id}/edit`);
      }
    } catch (err) {
      setApiError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAddMember() {
    if (!selectedMemberId) return;

    setMemberSaving(true);
    setApiError(null);

    try {
      const res = await fetch(`/api/teams/${id}/members`, {
        method: "POST",
        headers: getAuthHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ userId: Number(selectedMemberId) }),
      });

      const body = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(body?.message ?? res.statusText);
      }

      setTeam(body);
      setSelectedMemberId("");
    } catch (err) {
      setApiError(err.message);
    } finally {
      setMemberSaving(false);
    }
  }

  async function handleRemoveMember(memberId) {
    setMemberSaving(true);
    setApiError(null);

    try {
      const res = await fetch(`/api/teams/${id}/members/${memberId}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });

      const body = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(body?.message ?? res.statusText);
      }

      setTeam(body);
    } catch (err) {
      setApiError(err.message);
    } finally {
      setMemberSaving(false);
    }
  }

  const divKey = DIVISION_OPTIONS.find((item) => item.value === form.division)?.key ?? "Amateur";
  const divColor = DIVISION_COLOR[divKey] ?? "#8b5cf6";
  const previewOwner = users.find((user) => user.id === effectiveOwnerId) ?? team?.owner ?? null;
  const previewCoOwner = users.find((user) => user.id === effectiveCoOwnerId) ?? team?.coOwner ?? null;

  if (loading) {
    return (
      <div style={{ minHeight: "100vh", background: "#060a06" }}>
        <Aurora />
        <Navbar />
        <main style={{ ...s.main, paddingTop: 200, textAlign: "center" }}>
          <p style={{ color: "#4b5563", fontFamily: "'DM Sans', sans-serif" }}>Loading team...</p>
        </main>
      </div>
    );
  }

  if (!canManage) {
    return (
      <div style={s.root}>
        <Aurora />
        <Navbar />
        <main style={s.main}>
          <div style={s.deniedBox}>
            <h1 style={s.pageTitle}>You cannot manage this team</h1>
            <p style={s.pageSub}>Only admins, the owner, and the co-owner can edit this team.</p>
            <button style={s.btnPrimary} onClick={() => navigate("/teams")}>Back to teams</button>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div style={s.root}>
      <Aurora />
      <Navbar />
      <main style={s.main}>
        <button style={s.back} onClick={() => navigate("/teams")}>Back to teams</button>

        <div style={s.layout}>
          <div>
            <h1 style={s.pageTitle}>{isEdit ? "Edit team" : "Create a team"}</h1>
            <p style={s.pageSub}>
              {isAdmin
                ? "Admins choose the owner, optional co-owner, and control division settings."
                : "Owners and co-owners can update the team and manage team members."}
            </p>

            {apiError && <div style={s.errorBanner}>{apiError}</div>}

            <div style={s.field}>
              <div style={s.labelRow}>
                <label style={s.label}>Team name <span style={{ color: "#f87171" }}>*</span></label>
              </div>
              <div style={{ position: "relative" }}>
                <input
                  style={{ ...s.input, ...(errors.teamName ? s.inputErr : {}) }}
                  placeholder="e.g. Red Storm FC"
                  value={form.teamName}
                  maxLength={60}
                  onChange={(e) => updateTeamName(e.target.value)}
                />
                <span style={s.charCount}>{form.teamName.length}/60</span>
              </div>
              {errors.teamName && <p style={s.fieldErr}>{errors.teamName}</p>}
            </div>

            <div style={s.field}>
              <div style={s.labelRow}>
                <label style={s.label}>Team abbreviation <span style={{ color: "#f87171" }}>*</span></label>
                <span style={s.hint}>Up to 5 characters, used on fallback team marks</span>
              </div>
              <div style={{ position: "relative" }}>
                <input
                  style={{ ...s.input, ...s.inputUpper, ...(errors.teamAbbreviation ? s.inputErr : {}) }}
                  placeholder="RSTFC"
                  value={form.teamAbbreviation}
                  maxLength={5}
                  onChange={(e) => updateTeamAbbreviation(e.target.value)}
                />
                <span style={s.charCount}>{form.teamAbbreviation.length}/5</span>
              </div>
              {errors.teamAbbreviation && <p style={s.fieldErr}>{errors.teamAbbreviation}</p>}
            </div>

            <div style={s.field}>
              <div style={s.labelRow}>
                <label style={s.label}>Logo URL {!isEdit && <span style={{ color: "#f87171" }}>*</span>}</label>
                <span style={s.hint}>
                  {isEdit ? "Direct image link" : "Direct image link, required for new teams"}
                </span>
              </div>
              <input
                style={{ ...s.input, ...(errors.teamLogo ? s.inputErr : {}) }}
                placeholder="https://example.com/logo.png"
                value={form.teamLogo}
                onChange={(e) => updateField("teamLogo", e.target.value)}
              />
              {errors.teamLogo && <p style={s.fieldErr}>{errors.teamLogo}</p>}
            </div>

            <div style={s.field}>
              <div style={s.labelRow}>
                <label style={s.label}>Owner</label>
                {!isAdmin && <span style={s.hint}>Only admins can change owner</span>}
              </div>
              <div style={s.searchSelectWrap}>
                <UserSearchSelect
                  options={availableOwners}
                  value={form.ownerId}
                  onChange={(nextValue) => updateField("ownerId", nextValue)}
                  placeholder="Search by username or PSO ID"
                  disabled={!isAdmin}
                  error={Boolean(errors.ownerId)}
                />
              </div>
              {errors.ownerId && <p style={s.fieldErr}>{errors.ownerId}</p>}
            </div>

            <div style={s.field}>
              <div style={s.labelRow}>
                <label style={s.label}>Co-owner</label>
                {!isAdmin && <span style={s.hint}>Only admins can change co-owner</span>}
              </div>
              <div style={s.searchSelectWrap}>
                <UserSearchSelect
                  options={availableCoOwners}
                  value={form.coOwnerId}
                  onChange={(nextValue) => updateField("coOwnerId", nextValue)}
                  placeholder="Optional co-owner"
                  disabled={!isAdmin}
                  allowClear
                  error={Boolean(errors.coOwnerId)}
                />
              </div>
              {errors.coOwnerId && <p style={s.fieldErr}>{errors.coOwnerId}</p>}
            </div>

            <div style={s.field}>
              <div style={s.labelRow}>
                <label style={s.label}>Division</label>
                {!isAdmin && <span style={s.hint}>Only admins can change division</span>}
              </div>
              <div style={s.divGrid}>
                {DIVISION_OPTIONS.map((option) => {
                  const optionColor = DIVISION_COLOR[option.key];
                  const active = form.division === option.value;

                  return (
                    <button
                      key={option.value}
                      type="button"
                      disabled={!isAdmin}
                      style={{
                        ...s.divBtn,
                        opacity: isAdmin ? 1 : 0.6,
                        cursor: isAdmin ? "pointer" : "default",
                        borderColor: active ? optionColor : "rgba(255,255,255,0.08)",
                        background: active ? `${optionColor}18` : "rgba(255,255,255,0.03)",
                        color: active ? optionColor : "#6b7280",
                      }}
                      onClick={() => isAdmin && updateField("division", option.value)}
                    >
                      <span style={{
                        display: "block",
                        width: 8,
                        height: 8,
                        borderRadius: "50%",
                        background: active ? optionColor : "#374151",
                        margin: "0 auto 6px",
                      }} />
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {isEdit && (
              <div style={s.section}>
                <div style={s.labelRow}>
                  <label style={s.label}>Team members</label>
                  <span style={s.hint}>Owners and admins can add or remove members</span>
                </div>

                <div style={s.memberComposer}>
                  <div style={s.searchSelectWrap}>
                    <UserSearchSelect
                      options={availableMembers}
                      value={selectedMemberId}
                      onChange={setSelectedMemberId}
                      placeholder="Regex search username or PSO ID"
                      disabled={memberSaving}
                    />
                  </div>
                  <button
                    type="button"
                    style={{ ...s.btnPrimary, minWidth: 120, opacity: memberSaving ? 0.6 : 1 }}
                    onClick={handleAddMember}
                    disabled={memberSaving || !selectedMemberId}
                  >
                    {memberSaving ? "Saving..." : "Add user"}
                  </button>
                </div>

                <div style={s.memberList}>
                  {team?.members?.length ? team.members.map((member) => (
                    <div key={member.id} style={s.memberCard}>
                      <div>
                        <p style={s.memberName}>
                          {member.username}
                          {member.isOwner ? " (Owner)" : ""}
                          {member.isCoOwner ? " (Co-owner)" : ""}
                        </p>
                        <p style={s.memberMeta}>
                          PSO ID: {member.psoid}{member.isAdmin ? " | Admin" : ""}
                        </p>
                      </div>
                      {!member.isOwner && (
                        <button
                          type="button"
                          style={s.btnRemove}
                          onClick={() => handleRemoveMember(member.id)}
                          disabled={memberSaving}
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  )) : (
                    <p style={s.emptyMembers}>No team members yet.</p>
                  )}
                </div>
              </div>
            )}

            <div style={s.footer}>
              <button style={s.btnGhost} type="button" onClick={() => navigate("/teams")}>Cancel</button>
              <button
                style={{ ...s.btnPrimary, opacity: submitting ? 0.6 : 1 }}
                type="button"
                disabled={submitting}
                onClick={handleSubmit}
              >
                {submitting ? (isEdit ? "Saving..." : "Creating...") : (isEdit ? "Save changes" : "Create team")}
              </button>
            </div>
          </div>

          <div style={s.previewCol}>
            <p style={s.previewLabel}>Live preview</p>

            <div style={{ ...s.previewCard, borderColor: `${divColor}28` }}>
              <div style={{ ...s.previewLogo, background: `${divColor}18` }}>
                {form.teamLogo && !logoErr ? (
                  <img
                    src={form.teamLogo}
                    alt="logo preview"
                    style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: "16px" }}
                    onError={() => setLogoErr(true)}
                  />
                ) : (
                  <TeamMark
                    teamName={form.teamName}
                    teamAbbreviation={form.teamAbbreviation}
                    color={divColor}
                    maxFontSize={34}
                    minFontSize={14}
                  />
                )}
              </div>

              <AutoFitText
                as="p"
                text={form.teamName || "Your team name"}
                maxFontSize={18}
                minFontSize={11}
                style={s.previewName}
              />
              <span style={{ ...s.previewBadge, color: divColor, border: `1px solid ${divColor}33`, background: `${divColor}1a` }}>
                {DIVISION_LABEL[divKey]}
              </span>
              <p style={s.previewMeta}>Owner: {previewOwner?.username || "Choose an owner"}</p>
              <p style={s.previewMeta}>Co-owner: {previewCoOwner?.username || "Optional"}</p>
              <p style={s.previewMeta}>Members: {team?.members?.length ?? 0}</p>
            </div>

            <div style={s.infoBox}>
              <p style={s.infoTitle}>Management rules</p>
              <ul style={s.infoList}>
                <li>Admins create teams and select the initial owner.</li>
                <li>Admins can optionally assign one co-owner to help manage the squad.</li>
                <li>Owners and co-owners can edit the team, add users, and delete the team.</li>
                <li>Only admins can change owner, co-owner, or division.</li>
              </ul>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

const s = {
  root: { minHeight: "100vh", background: "#060a06", fontFamily: "'DM Sans', sans-serif", color: "#e5e7eb" },
  main: { position: "relative", zIndex: 1, maxWidth: "980px", margin: "0 auto", padding: "110px 2rem 4rem" },
  back: {
    background: "none", border: "none", color: "#4b5563", fontSize: "13px",
    cursor: "pointer", fontFamily: "'DM Sans', sans-serif", padding: 0, marginBottom: "2rem", display: "block",
  },
  layout: { display: "grid", gridTemplateColumns: "1fr 320px", gap: "3rem", alignItems: "start" },
  pageTitle: { fontSize: "clamp(24px,3.5vw,36px)", fontWeight: 700, color: "#f9fafb", margin: "0 0 8px", letterSpacing: "-0.02em" },
  pageSub: { fontSize: "14px", color: "#6b7280", margin: "0 0 2rem", lineHeight: 1.6 },
  errorBanner: {
    background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.2)",
    borderRadius: "8px", color: "#f87171", fontSize: "13px", padding: "10px 14px", marginBottom: "1.5rem",
  },
  deniedBox: {
    maxWidth: 520, margin: "0 auto", background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)",
    borderRadius: "16px", padding: "2rem", textAlign: "center",
  },
  field: { marginBottom: "1.5rem" },
  section: { marginTop: "2rem", paddingTop: "1.5rem", borderTop: "1px solid rgba(255,255,255,0.06)" },
  labelRow: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px", gap: "12px" },
  label: { fontSize: "13px", fontWeight: 500, color: "#d1d5db" },
  hint: { fontSize: "11px", color: "#4b5563", textAlign: "right" },
  input: {
    width: "100%", background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.1)",
    borderRadius: "9px", color: "#f3f4f6", fontSize: "14px", padding: "10px 14px", outline: "none",
    fontFamily: "'DM Sans', sans-serif", boxSizing: "border-box",
  },
  inputUpper: { textTransform: "uppercase", letterSpacing: "0.12em", paddingRight: "58px" },
  inputErr: { borderColor: "rgba(239,68,68,0.4)" },
  fieldErr: { fontSize: "12px", color: "#f87171", margin: "5px 0 0" },
  charCount: { position: "absolute", right: 12, bottom: 11, fontSize: "11px", color: "#374151", pointerEvents: "none" },
  divGrid: { display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: "8px" },
  divBtn: {
    padding: "12px 6px", border: "1px solid", borderRadius: "9px",
    fontSize: "12px", fontWeight: 600, textAlign: "center", fontFamily: "'DM Sans', sans-serif",
  },
  memberComposer: { display: "grid", gridTemplateColumns: "1fr auto", gap: "10px", marginBottom: "1rem" },
  searchSelectWrap: { width: "100%" },
  memberList: { display: "flex", flexDirection: "column", gap: "10px" },
  memberCard: {
    display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px",
    padding: "12px 14px", borderRadius: "10px", background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)",
  },
  memberName: { margin: 0, color: "#f3f4f6", fontSize: "14px", fontWeight: 600 },
  memberMeta: { margin: "4px 0 0", color: "#6b7280", fontSize: "12px" },
  emptyMembers: { margin: 0, color: "#4b5563", fontSize: "13px" },
  footer: { display: "flex", gap: "10px", justifyContent: "flex-end", marginTop: "2rem", paddingTop: "1.5rem", borderTop: "1px solid rgba(255,255,255,0.06)" },
  btnPrimary: {
    background: "#16a34a", color: "#fff", padding: "10px 24px", borderRadius: "9px", fontWeight: 600,
    fontSize: "14px", border: "none", cursor: "pointer", boxShadow: "0 0 20px rgba(22,163,74,0.3)", fontFamily: "'DM Sans', sans-serif",
  },
  btnGhost: {
    background: "transparent", border: "1px solid rgba(255,255,255,0.1)", borderRadius: "9px", color: "#6b7280",
    padding: "10px 20px", fontSize: "14px", fontWeight: 500, cursor: "pointer", fontFamily: "'DM Sans', sans-serif",
  },
  btnRemove: {
    background: "rgba(239,68,68,0.07)", border: "1px solid rgba(239,68,68,0.18)", borderRadius: "7px",
    color: "#f87171", fontSize: "13px", fontWeight: 500, padding: "7px 12px", cursor: "pointer", fontFamily: "'DM Sans', sans-serif",
  },
  previewCol: { position: "sticky", top: "100px" },
  previewLabel: { fontSize: "11px", fontWeight: 600, color: "#374151", letterSpacing: "0.08em", textTransform: "uppercase", margin: "0 0 12px" },
  previewCard: {
    background: "rgba(255,255,255,0.03)", border: "1px solid", borderRadius: "16px", padding: "1.75rem 1.5rem",
    display: "flex", flexDirection: "column", alignItems: "center", gap: "10px", backdropFilter: "blur(8px)", textAlign: "center", marginBottom: "1rem",
  },
  previewLogo: { width: "80px", height: "80px", borderRadius: "16px", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden", marginBottom: "4px" },
  previewName: { width: "100%", fontSize: "18px", fontWeight: 700, color: "#f9fafb", margin: 0, letterSpacing: "-0.01em" },
  previewBadge: { fontSize: "12px", fontWeight: 600, padding: "3px 10px", borderRadius: "5px" },
  previewMeta: { fontSize: "12px", color: "#6b7280", margin: 0 },
  infoBox: { background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.06)", borderRadius: "10px", padding: "1rem 1.25rem" },
  infoTitle: { fontSize: "12px", fontWeight: 600, color: "#6b7280", margin: "0 0 8px" },
  infoList: { margin: 0, paddingLeft: "1.1rem", fontSize: "12px", color: "#4b5563", lineHeight: 1.9 },
};
