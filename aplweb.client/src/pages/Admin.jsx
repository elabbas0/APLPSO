import { useEffect, useMemo, useState } from "react";
import Aurora from "../components/Aurora";
import Navbar from "../components/Navbar";
import { getAuthHeaders } from "../lib/auth";

let cleanupAlarmAudio = null;
let cleanupLastAlarmAt = 0;
let cleanupAlarmTimeout = null;

export default function Admin() {
  const [settings, setSettings] = useState(null);
  const [users, setUsers] = useState([]);
  const [userQuery, setUserQuery] = useState("");
  const [fixtureBusy, setFixtureBusy] = useState(false);
  const [currentCleanupBusy, setCurrentCleanupBusy] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [resetPasswordValue, setResetPasswordValue] = useState("");
  const [resetPasswordBusy, setResetPasswordBusy] = useState(false);
  const [resetPasswordResult, setResetPasswordResult] = useState(null);
  const [deleteUserBusy, setDeleteUserBusy] = useState(false);
  const [deleteUserResult, setDeleteUserResult] = useState(null);
  const [adminAccessBusy, setAdminAccessBusy] = useState(false);
  const [adminAccessResult, setAdminAccessResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [cleanupHovering, setCleanupHovering] = useState(false);

  useEffect(() => {
    loadAdminData()
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  async function loadAdminData() {
    const settingsData = await fetch("/api/admin/settings", { headers: getAuthHeaders() }).then(async (res) => {
      if (!res.ok) throw new Error("Could not load admin settings.");
      return res.json();
    });

    const [usersData, adminUsersData] = await Promise.all([
      loadUserRemovalOptions(),
      loadUserAdminOptions(),
    ]);

    setSettings(settingsData);
    setUsers(buildManagedUsers(Array.isArray(usersData) ? usersData : [], Array.isArray(adminUsersData) ? adminUsersData : []));
  }

  async function loadUserRemovalOptions() {
    try {
      const res = await fetch("/api/admin/user-removal-options", { headers: getAuthHeaders() });
      if (res.ok) {
        return await res.json();
      }
    } catch {
      // Fallback below handles older backend instances.
    }

    const res = await fetch("/api/users/directory", { headers: getAuthHeaders() });
    if (!res.ok) {
      throw new Error("Could not load user removal options.");
    }

    const usersData = await res.json();
    const currentRaw = localStorage.getItem("user");
    const currentUser = currentRaw ? JSON.parse(currentRaw) : null;

    return (Array.isArray(usersData) ? usersData : []).map((user) => {
      const isCurrentUser = Number(currentUser?.id) === Number(user.id);
      const canDelete = !isCurrentUser && user.isAdmin !== true;
      const deleteReason = isCurrentUser
        ? "Current session account"
        : user.isAdmin === true
          ? "Admin account"
          : "Can be removed";

      return {
        ...user,
        ownsTeam: false,
        canDelete,
        deleteReason,
      };
    });
  }

  async function loadUserAdminOptions() {
    try {
      const res = await fetch("/api/admin/user-admin-options", { headers: getAuthHeaders() });
      if (res.ok) {
        return await res.json();
      }
    } catch {
      // Fallback below handles older backend instances.
    }

    const res = await fetch("/api/users/directory", { headers: getAuthHeaders() });
    if (!res.ok) {
      throw new Error("Could not load admin access options.");
    }

    const usersData = await res.json();
    const currentRaw = localStorage.getItem("user");
    const currentUser = currentRaw ? JSON.parse(currentRaw) : null;
    const adminCount = (Array.isArray(usersData) ? usersData : []).filter((user) => user.isAdmin === true).length;

    return (Array.isArray(usersData) ? usersData : []).map((user) => {
      const isCurrentUser = Number(currentUser?.id) === Number(user.id);
      const canGrantAdmin = user.isAdmin !== true;
      const canRevokeAdmin = user.isAdmin === true && !isCurrentUser && adminCount > 1;
      const adminReason = user.isAdmin === true
        ? isCurrentUser
          ? "Current session admin"
          : adminCount <= 1
            ? "Last remaining admin"
            : "Admin access can be removed"
        : "Admin access can be granted";

      return {
        ...user,
        canGrantAdmin,
        canRevokeAdmin,
        adminReason,
      };
    });
  }

  function buildManagedUsers(removalUsersData, adminUsersData) {
    const byId = new Map();

    removalUsersData.forEach((user) => {
      byId.set(String(user.id), { ...user });
    });

    const adminSource = adminUsersData.length > 0
      ? adminUsersData
      : removalUsersData.map((user) => ({
          ...user,
          canGrantAdmin: user.isAdmin !== true,
          canRevokeAdmin: false,
          adminReason: user.isAdmin ? "Admin account" : "Admin access can be granted",
        }));

    adminSource.forEach((user) => {
      const current = byId.get(String(user.id)) ?? {};
      byId.set(String(user.id), {
        ...current,
        ...user,
        canDelete: current.canDelete ?? false,
        ownsTeam: current.ownsTeam ?? false,
        deleteReason: current.deleteReason ?? "Unavailable",
        adminReason: user.adminReason ?? "Unavailable",
      });
    });

    return Array.from(byId.values());
  }

  async function toggle(field) {
    if (!settings) return;

    const next = { ...settings, [field]: !settings[field] };
    setSettings(next);
    setSaving(true);
    setError(null);

    try {
      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: getAuthHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(next),
      });

      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.message ?? "Could not save admin settings.");
      setSettings(body);
    } catch (err) {
      setError(err.message);
      setSettings(settings);
    } finally {
      setSaving(false);
    }
  }

  async function decideFixtures() {
    setFixtureBusy(true);
    setError(null);

    try {
      const res = await fetch("/api/matches/fixtures/decide", {
        method: "POST",
        headers: getAuthHeaders(),
      });

      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.message ?? "Could not decide fixtures.");
    } catch (err) {
      setError(err.message);
    } finally {
      setFixtureBusy(false);
    }
  }

  async function cleanupCurrentLeagueData() {
    if (!window.confirm("Remove all current matches, teams, transfers, listings, and non-admin users? Admin accounts stay.")) {
      return;
    }

    setCurrentCleanupBusy(true);
    setError(null);

    try {
      const res = await fetch("/api/admin/current-league-data", {
        method: "DELETE",
        headers: getAuthHeaders(),
      });

      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.message ?? "Could not clean up current league data.");
      await loadAdminData();
    } catch (err) {
      setError(err.message);
    } finally {
      setCurrentCleanupBusy(false);
    }
  }

  async function deleteUser() {
    if (!selectedUserId) {
      setError("Choose a user first.");
      return;
    }

    const selectedUser = users.find((entry) => String(entry.id) === String(selectedUserId));
    if (!selectedUser) {
      setError("Selected user could not be found.");
      return;
    }

    if (!window.confirm(`Delete user "${selectedUser.username}"? This will also remove related stats, transfers, and listings.`)) {
      return;
    }

    setDeleteUserBusy(true);
    setDeleteUserResult(null);
    setError(null);

    try {
      const res = await fetch(`/api/admin/users/${selectedUserId}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });

      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.message ?? "Could not delete user.");

      setDeleteUserResult(body?.message ?? "User deleted.");
      setSelectedUserId("");
      setUserQuery("");
      await loadAdminData();
    } catch (err) {
      setError(err.message);
    } finally {
      setDeleteUserBusy(false);
    }
  }

  async function resetUserPassword() {
    if (!selectedUserId) {
      setError("Choose a user first.");
      return;
    }

    const selectedUser = users.find((entry) => String(entry.id) === String(selectedUserId));
    if (!selectedUser) {
      setError("Selected user could not be found.");
      return;
    }

    const nextPassword = resetPasswordValue.trim();
    if (!nextPassword) {
      setError("Enter a new password first.");
      return;
    }

    if (!window.confirm(`Set a new password for "${selectedUser.username}"?`)) {
      return;
    }

    setResetPasswordBusy(true);
    setResetPasswordResult(null);
    setError(null);

    try {
      const res = await fetch(`/api/admin/users/${selectedUserId}/reset-password`, {
        method: "POST",
        headers: getAuthHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ password: nextPassword }),
      });

      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.message ?? "Could not reset password.");

      setResetPasswordResult(body?.message ?? "Password updated.");
      setResetPasswordValue("");
    } catch (err) {
      setError(err.message);
    } finally {
      setResetPasswordBusy(false);
    }
  }

  async function updateAdminAccess(mode) {
    if (!selectedUserId) {
      setError("Choose a user first.");
      return;
    }

    const selectedUser = users.find((entry) => String(entry.id) === String(selectedUserId));
    if (!selectedUser) {
      setError("Selected user could not be found.");
      return;
    }

    if (mode === "grant" && !selectedUser.canGrantAdmin) {
      setError("This user cannot receive admin access right now.");
      return;
    }

    if (mode === "revoke" && !selectedUser.canRevokeAdmin) {
      setError("This user's admin access cannot be removed.");
      return;
    }

    const verb = mode === "grant" ? "give admin access to" : "remove admin access from";
    if (!window.confirm(`Are you sure you want to ${verb} "${selectedUser.username}"?`)) {
      return;
    }

    setAdminAccessBusy(true);
    setAdminAccessResult(null);
    setError(null);

    try {
      const res = await fetch(`/api/admin/users/${selectedUserId}/${mode === "grant" ? "grant-admin" : "revoke-admin"}`, {
        method: "POST",
        headers: getAuthHeaders(),
      });

      const body = await res.json().catch(() => null);
      if (res.status === 404) {
        throw new Error("Admin access endpoint is not live yet. Refresh after the backend restarts.");
      }
      if (!res.ok) throw new Error(body?.message ?? "Could not update admin access.");

      setAdminAccessResult(body?.message ?? "Admin access updated.");
      await loadAdminData();
    } catch (err) {
      setError(err.message);
    } finally {
      setAdminAccessBusy(false);
    }
  }

  const filteredUsers = useMemo(() => {
    const query = userQuery.trim().toLowerCase();
    const base = users.filter((user) => query.length === 0 || user.username.toLowerCase().includes(query));

    return [...base].sort((a, b) => {
      const aInteractive = a.canDelete || a.canGrantAdmin || a.canRevokeAdmin;
      const bInteractive = b.canDelete || b.canGrantAdmin || b.canRevokeAdmin;

      if (aInteractive !== bInteractive) {
        return aInteractive ? -1 : 1;
      }

      if (a.isAdmin !== b.isAdmin) {
        return a.isAdmin ? -1 : 1;
      }

      return a.username.localeCompare(b.username);
    });
  }, [userQuery, users]);

  const selectedUser = users.find((user) => String(user.id) === String(selectedUserId)) ?? null;
  const playerCount = useMemo(() => users.filter((user) => user.isAdmin !== true).length, [users]);
  const adminCount = useMemo(() => users.filter((user) => user.isAdmin === true).length, [users]);
  const teamMemberCount = useMemo(() => users.filter((user) => user.teamId != null).length, [users]);

  function playCleanupAlarm() {
    if (typeof window === "undefined") {
      return;
    }

    const now = Date.now();
    if (now - cleanupLastAlarmAt < 900) {
      return;
    }

    if (!cleanupAlarmAudio) {
      cleanupAlarmAudio = new Audio("/sounds/cleanup-warning.webm");
      cleanupAlarmAudio.preload = "auto";
      cleanupAlarmAudio.volume = 0.78;
    }

    if (!cleanupAlarmAudio) {
      return;
    }

    cleanupLastAlarmAt = now;

    if (cleanupAlarmTimeout) {
      window.clearTimeout(cleanupAlarmTimeout);
    }

    cleanupAlarmAudio.pause();
    cleanupAlarmAudio.currentTime = 0;
    cleanupAlarmAudio.play().catch(() => {});
    cleanupAlarmTimeout = window.setTimeout(() => {
      if (!cleanupAlarmAudio) {
        return;
      }

      cleanupAlarmAudio.pause();
      cleanupAlarmAudio.currentTime = 0;
      cleanupAlarmTimeout = null;
    }, 1350);
  }

  return (
    <div style={s.root}>
      <Aurora />
      <Navbar />
      <main style={s.main}>
        <div style={s.header}>
          <h1 style={s.title}>Admin Panel</h1>
          <p style={s.sub}>Control league-wide transfer and deletion rules.</p>
        </div>

        {!loading && (
          <div style={s.statsGrid}>
            <div style={s.statCard} className="apl-hover-card">
              <span style={s.statLabel}>Players</span>
              <strong style={s.statValue}>{playerCount}</strong>
              <span style={s.statHint}>Non-admin league accounts</span>
            </div>
            <div style={s.statCard} className="apl-hover-card">
              <span style={s.statLabel}>Admins</span>
              <strong style={s.statValue}>{adminCount}</strong>
              <span style={s.statHint}>Accounts with control-panel access</span>
            </div>
            <div style={s.statCard} className="apl-hover-card">
              <span style={s.statLabel}>On Teams</span>
              <strong style={s.statValue}>{teamMemberCount}</strong>
              <span style={s.statHint}>Users currently assigned to a squad</span>
            </div>
          </div>
        )}

        {error && <div style={s.error}>{error}</div>}

        {loading || !settings ? (
          <div style={s.card}>Loading settings...</div>
        ) : (
          <>
            <div style={s.grid}>
              <SettingCard
                title="Transfer Window"
                description="When closed, no owner changes, team assignments, or player transfers can happen."
                checked={settings.isTransferWindowOpen}
                disabled={saving}
                onToggle={() => toggle("isTransferWindowOpen")}
              />
              <SettingCard
                title="Team Deletion"
                description="When disabled, no team can be deleted, including by admins."
                checked={settings.areTeamsDeletable}
                disabled={saving}
                onToggle={() => toggle("areTeamsDeletable")}
              />
            </div>

            <div style={{ ...s.card, marginTop: "16px", alignItems: "start" }} className="apl-hover-card">
              <div>
                <h2 style={s.cardTitle}>League Fixtures</h2>
                <p style={s.cardText}>When all 8 teams are filled with at least 5 players, generate the full round-robin schedule here.</p>
              </div>
              <button
                type="button"
                className="apl-hover-button"
                style={{ ...s.toggleAction, opacity: fixtureBusy ? 0.6 : 1 }}
                disabled={fixtureBusy}
                onClick={decideFixtures}
              >
                {fixtureBusy ? "Generating..." : "Decide fixtures"}
              </button>
            </div>

            <div style={{ ...s.card, marginTop: "16px", alignItems: "start" }} className="apl-hover-card">
              <div style={s.cardContentWide}>
                <div>
                  <h2 style={s.cardTitle}>User Management</h2>
                  <p style={s.cardText}>
                    Manage one selected user from a single panel. You can grant admin access, remove admin access,
                    reset their password, or delete the account if the built-in protections allow it.
                  </p>
                  {(adminAccessResult || resetPasswordResult || deleteUserResult) && (
                    <p style={{ ...s.cardText, marginTop: "8px", color: "#bbf7d0" }}>
                      {[adminAccessResult, resetPasswordResult, deleteUserResult].filter(Boolean).join(" ")}
                    </p>
                  )}
                </div>
                <div style={s.userDeleteRow}>
                  <input
                    type="text"
                    value={userQuery}
                    onChange={(event) => setUserQuery(event.target.value)}
                    placeholder="Search username"
                    style={s.searchInput}
                  />
                  <div style={s.userList}>
                    {filteredUsers.length === 0 ? (
                      <div style={s.userEmpty}>No users match this search.</div>
                    ) : filteredUsers.slice(0, 12).map((user) => (
                      <button
                        key={user.id}
                        type="button"
                        onClick={() => setSelectedUserId((current) => String(current) === String(user.id) ? "" : String(user.id))}
                        style={{
                          ...s.userOption,
                          ...(String(user.id) === String(selectedUserId) ? s.userOptionActive : null),
                          ...((user.canDelete || user.canGrantAdmin || user.canRevokeAdmin) ? null : s.userOptionLocked),
                        }}
                      >
                        <div>
                          <strong style={s.userOptionName}>{user.username}</strong>
                          <div style={s.userOptionMeta}>
                            {user.isAdmin ? "Admin" : "Player"}
                            {user.teamId ? ` · Team ${user.teamId}` : " · No team"}
                            {user.ownsTeam ? " · Owner" : ""}
                          </div>
                        </div>
                        <span style={(user.canDelete || user.canGrantAdmin || user.canRevokeAdmin) ? s.userOptionBadgeOk : s.userOptionBadgeBlocked}>
                          {user.adminReason ?? user.deleteReason ?? "Unavailable"}
                        </span>
                      </button>
                    ))}
                  </div>
                  <div style={s.passwordResetRow}>
                    <input
                      type="text"
                      value={resetPasswordValue}
                      onChange={(event) => setResetPasswordValue(event.target.value)}
                      placeholder="New password for selected user"
                      style={s.searchInput}
                    />
                    <button
                      type="button"
                      className="apl-hover-button"
                      style={{ ...s.toggleAction, opacity: resetPasswordBusy ? 0.6 : 1 }}
                      disabled={resetPasswordBusy || !selectedUser}
                      onClick={resetUserPassword}
                    >
                      {resetPasswordBusy ? "Resetting..." : "Reset password"}
                    </button>
                  </div>
                  <div style={s.inlineActions}>
                    <button
                      type="button"
                      className="apl-hover-button"
                      style={{ ...s.toggleAction, opacity: adminAccessBusy ? 0.6 : 1 }}
                      disabled={adminAccessBusy || !selectedUser?.canGrantAdmin}
                      onClick={() => updateAdminAccess("grant")}
                    >
                      {adminAccessBusy ? "Updating..." : "Make admin"}
                    </button>
                    <button
                      type="button"
                      className="apl-hover-button"
                      style={{ ...s.cleanupAction, opacity: adminAccessBusy ? 0.6 : 1 }}
                      disabled={adminAccessBusy || !selectedUser?.canRevokeAdmin}
                      onClick={() => updateAdminAccess("revoke")}
                    >
                      {adminAccessBusy ? "Updating..." : "Remove admin"}
                    </button>
                    <button
                      type="button"
                      className="apl-hover-button"
                      style={{ ...s.cleanupAction, opacity: deleteUserBusy ? 0.6 : 1 }}
                      disabled={deleteUserBusy || !selectedUser?.canDelete}
                      onClick={deleteUser}
                    >
                      {deleteUserBusy ? "Deleting..." : "Delete user"}
                    </button>
                  </div>
                </div>
                {selectedUser && (
                  <div style={(selectedUser.canDelete || selectedUser.canGrantAdmin || selectedUser.canRevokeAdmin) ? s.selectedStateOk : s.selectedStateBlocked}>
                    Selected: {selectedUser.username}
                    {" · "}Admin: {selectedUser.adminReason ?? "Unavailable"}
                    {" · "}Delete: {selectedUser.deleteReason ?? "Unavailable"}
                  </div>
                )}
              </div>
            </div>

            <div style={{ ...s.card, ...s.cleanupCard, marginTop: "16px", alignItems: "start" }} className="apl-hover-card">
              <div>
                <div style={s.cleanupTitleRow}>
                  <span style={s.cleanupEmoji}>☢</span>
                  <h2 style={{ ...s.cardTitle, ...s.cleanupTitle }}>Current League Cleanup</h2>
                  <span style={s.cleanupEmoji}>☠</span>
                </div>
                <div style={s.cleanupHazardTape}>
                  <span style={s.cleanupHazardTapeText}>DANGER ZONE • NUCLEAR OPTION • NO UNDO •</span>
                </div>
                <p style={{ ...s.cardText, ...s.cleanupText }}>
                  Removes current matches, player/team stats, transfers, recruitment listings, teams, and all non-admin users. Admin accounts and settings stay.
                </p>
              </div>
              <button
                type="button"
                className="apl-hover-button"
                data-hover-sound="off"
                style={{ ...s.cleanupAction, ...(cleanupHovering ? s.cleanupActionHover : null), opacity: currentCleanupBusy ? 0.6 : 1 }}
                disabled={currentCleanupBusy}
                onMouseEnter={() => {
                  setCleanupHovering(true);
                  playCleanupAlarm();
                }}
                onMouseLeave={() => setCleanupHovering(false)}
                onClick={cleanupCurrentLeagueData}
              >
                {currentCleanupBusy ? "⚠ PURGING..." : "☢ Cleanup current league data ☢"}
              </button>
            </div>
          </>
        )}
      </main>
    </div>
  );
}

function SettingCard({ title, description, checked, disabled, onToggle }) {
  return (
    <div style={s.card}>
      <div>
        <h2 style={s.cardTitle}>{title}</h2>
        <p style={s.cardText}>{description}</p>
      </div>
      <button
        type="button"
        onClick={onToggle}
        disabled={disabled}
        style={{
          ...s.toggle,
          justifyContent: checked ? "flex-end" : "flex-start",
          opacity: disabled ? 0.6 : 1,
          background: checked ? "rgba(22,163,74,0.22)" : "rgba(255,255,255,0.08)",
          borderColor: checked ? "rgba(22,163,74,0.35)" : "rgba(255,255,255,0.08)",
        }}
      >
        <span
          style={{
            ...s.toggleKnob,
            background: checked ? "#16a34a" : "#6b7280",
            boxShadow: checked ? "0 0 16px rgba(22,163,74,0.35)" : "none",
          }}
        />
      </button>
    </div>
  );
}

const s = {
  root: { minHeight: "100vh", background: "#060a06", fontFamily: "'DM Sans', sans-serif", color: "#e5e7eb" },
  main: { position: "relative", zIndex: 1, maxWidth: "980px", margin: "0 auto", padding: "120px 2rem 4rem" },
  header: { marginBottom: "2rem" },
  title: { fontSize: "clamp(28px,4vw,42px)", fontWeight: 700, margin: "0 0 8px", color: "#f9fafb" },
  sub: { margin: 0, color: "#6b7280", fontSize: "14px" },
  statsGrid: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, max-content))", gap: "18px", marginBottom: "18px", justifyContent: "center" },
  statCard: {
    background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)",
    borderRadius: "50%", width: "170px", height: "170px", padding: "1.1rem", display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", gap: "6px", textAlign: "center",
  },
  statLabel: { color: "#6b7280", fontSize: "11px", textTransform: "uppercase", letterSpacing: "0.1em", fontWeight: 700 },
  statValue: { color: "#f3f4f6", fontSize: "32px", lineHeight: 1, letterSpacing: "-0.04em" },
  statHint: { color: "#93a39a", fontSize: "12px", lineHeight: 1.45, maxWidth: "122px" },
  error: {
    background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.2)",
    borderRadius: "8px", color: "#f87171", fontSize: "13px", padding: "10px 14px", marginBottom: "1rem",
  },
  grid: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "16px" },
  card: {
    background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)",
    borderRadius: "16px", padding: "1.25rem", display: "flex", justifyContent: "space-between", gap: "18px", alignItems: "center",
  },
  cleanupCard: {
    background: "linear-gradient(135deg, rgba(40,8,8,0.92), rgba(23,8,8,0.9))",
    border: "1px solid rgba(239,68,68,0.2)",
    boxShadow: "0 0 0 1px rgba(127,29,29,0.2), 0 22px 50px rgba(80, 7, 7, 0.18)",
  },
  cardTitle: { margin: "0 0 8px", fontSize: "18px", color: "#f3f4f6" },
  cardText: { margin: 0, fontSize: "13px", color: "#6b7280", lineHeight: 1.6 },
  cleanupTitleRow: { display: "flex", alignItems: "center", gap: "10px", marginBottom: "6px" },
  cleanupTitle: { marginBottom: 0, color: "#fee2e2", textTransform: "uppercase", letterSpacing: "0.04em" },
  cleanupEmoji: { fontSize: "19px", lineHeight: 1, filter: "drop-shadow(0 0 10px rgba(248,113,113,0.4))" },
  cleanupHazardTape: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    minHeight: "28px",
    padding: "0 10px",
    borderRadius: "999px",
    marginBottom: "10px",
    background: "repeating-linear-gradient(135deg, rgba(255,190,32,0.95) 0 10px, rgba(31,20,6,0.95) 10px 20px)",
  },
  cleanupHazardTapeText: {
    color: "#ffffff",
    textShadow: "0 1px 6px rgba(0,0,0,0.45)",
    fontSize: "10px",
    fontWeight: 900,
    letterSpacing: "0.14em",
    textTransform: "uppercase",
  },
  cleanupText: { color: "#fff7f7", textShadow: "0 1px 6px rgba(0,0,0,0.28)" },
  toggle: {
    width: "68px", height: "38px", borderRadius: "999px", border: "1px solid", display: "flex",
    alignItems: "center", padding: "4px", flexShrink: 0,
  },
  toggleKnob: { width: "26px", height: "26px", borderRadius: "50%" },
  toggleAction: {
    border: "1px solid rgba(22,163,74,0.18)",
    borderRadius: "999px",
    background: "linear-gradient(135deg, #166534, #16a34a)",
    color: "#f0fdf4",
    padding: "11px 16px",
    fontWeight: 700,
    fontSize: "13px",
    outline: "none",
    boxShadow: "none",
  },
  inlineActions: {
    display: "flex",
    flexWrap: "wrap",
    gap: "10px",
  },
  passwordResetRow: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr) auto",
    gap: "10px",
    width: "100%",
  },
  cardContentWide: {
    width: "100%",
    display: "flex",
    flexDirection: "column",
    gap: "14px",
  },
  userDeleteRow: {
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    width: "100%",
  },
  searchInput: {
    width: "100%",
    minHeight: "44px",
    borderRadius: "12px",
    border: "1px solid rgba(255,255,255,0.08)",
    background: "rgba(255,255,255,0.04)",
    color: "#f3f4f6",
    padding: "0 14px",
    fontSize: "13px",
    outline: "none",
    boxShadow: "none",
  },
  userList: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    maxHeight: "280px",
    overflowY: "auto",
    paddingRight: "4px",
  },
  userOption: {
    width: "100%",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: "12px",
    textAlign: "left",
    padding: "12px 14px",
    borderRadius: "12px",
    border: "1px solid rgba(255,255,255,0.08)",
    background: "rgba(255,255,255,0.03)",
    color: "#f3f4f6",
    outline: "none",
    boxShadow: "none",
  },
  userOptionActive: {
    borderColor: "rgba(22,163,74,0.35)",
    background: "rgba(22,163,74,0.12)",
  },
  userOptionLocked: {
    opacity: 0.72,
  },
  userOptionName: {
    display: "block",
    fontSize: "14px",
    marginBottom: "4px",
  },
  userOptionMeta: {
    color: "#6b7280",
    fontSize: "12px",
    lineHeight: 1.4,
  },
  userOptionBadgeOk: {
    flexShrink: 0,
    padding: "6px 10px",
    borderRadius: "999px",
    background: "rgba(22,163,74,0.14)",
    border: "1px solid rgba(22,163,74,0.22)",
    color: "#86efac",
    fontSize: "11px",
    fontWeight: 700,
  },
  userOptionBadgeBlocked: {
    flexShrink: 0,
    padding: "6px 10px",
    borderRadius: "999px",
    background: "rgba(255,255,255,0.06)",
    border: "1px solid rgba(255,255,255,0.1)",
    color: "#d1d5db",
    fontSize: "11px",
    fontWeight: 700,
  },
  userEmpty: {
    padding: "12px 14px",
    borderRadius: "12px",
    border: "1px solid rgba(255,255,255,0.06)",
    background: "rgba(255,255,255,0.03)",
    color: "#6b7280",
    fontSize: "13px",
  },
  selectedStateOk: {
    padding: "10px 12px",
    borderRadius: "12px",
    background: "rgba(22,163,74,0.1)",
    border: "1px solid rgba(22,163,74,0.16)",
    color: "#bbf7d0",
    fontSize: "12px",
    fontWeight: 600,
  },
  selectedStateBlocked: {
    padding: "10px 12px",
    borderRadius: "12px",
    background: "rgba(255,255,255,0.04)",
    border: "1px solid rgba(255,255,255,0.08)",
    color: "#d1d5db",
    fontSize: "12px",
    fontWeight: 600,
  },
  cleanupAction: {
    border: "1px solid rgba(248,113,113,0.34)",
    borderRadius: "999px",
    background: "linear-gradient(135deg, rgba(127,29,29,0.92), rgba(185,28,28,0.9))",
    color: "#fff1f2",
    padding: "12px 18px",
    fontWeight: 900,
    fontSize: "13px",
    letterSpacing: "0.03em",
    outline: "none",
    boxShadow: "0 0 0 1px rgba(127,29,29,0.2), 0 0 18px rgba(239,68,68,0.14)",
  },
  cleanupActionHover: {
    transform: "translateY(-1px) scale(1.02)",
    boxShadow: "0 0 0 1px rgba(248,113,113,0.35), 0 0 24px rgba(239,68,68,0.28), 0 0 46px rgba(127,29,29,0.24)",
    filter: "saturate(1.14)",
  },
};

