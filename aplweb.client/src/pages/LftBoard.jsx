import { useEffect, useState } from "react";
import Aurora from "../components/Aurora";
import Navbar from "../components/Navbar";
import { getAuthHeaders } from "../lib/auth";
import { formatTurkishDate } from "../lib/time";

const POSITIONS = ["LB", "CB", "RB", "LW", "RW", "CM", "GK"];

export default function LftBoard() {
  const [listings, setListings] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [adminRemovingId, setAdminRemovingId] = useState(null);
  const [error, setError] = useState(null);
  const [me, setMe] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ positions: [], description: "" });

  useEffect(() => {
    loadListings(page);
  }, [page]);

  useEffect(() => {
    if (!localStorage.getItem("token")) return;

    fetch("/api/users/me", { headers: getAuthHeaders() })
      .then(async (res) => {
        if (!res.ok) throw new Error("Could not load your account context.");
        return res.json();
      })
      .then((body) => {
        setMe(body);
        if (body.myLftListing) {
          setForm({
            positions: body.myLftListing.positions ?? [],
            description: body.myLftListing.description ?? "",
          });
        }
      })
      .catch(() => {});
  }, []);

  async function loadListings(nextPage) {
    setLoading(true);
    setError(null);

    try {
      const res = await fetch(`/api/recruitment/lft?page=${nextPage}&pageSize=8`);
      if (!res.ok) throw new Error("Could not load LFT listings.");
      const body = await res.json();
      setListings(body.items ?? []);
      setTotalPages(body.totalPages ?? 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function togglePosition(position) {
    setForm((prev) => ({
      ...prev,
      positions: prev.positions.includes(position)
        ? prev.positions.filter((item) => item !== position)
        : [...prev.positions, position],
    }));
  }

  async function saveListing() {
    setSaving(true);
    setError(null);

    try {
      const res = await fetch("/api/recruitment/lft", {
        method: "POST",
        headers: getAuthHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(form),
      });

      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.message ?? "Could not save LFT card.");

      setModalOpen(false);
      setPage(1);
      await loadListings(1);

      if (me) {
        setMe({ ...me, myLftListing: body });
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function removeListing() {
    setRemoving(true);
    setError(null);

    try {
      const res = await fetch("/api/recruitment/lft", {
        method: "DELETE",
        headers: getAuthHeaders(),
      });

      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.message ?? "Could not remove LFT card.");

      setModalOpen(false);
      setForm({ positions: [], description: "" });
      setPage(1);
      await loadListings(1);

      setMe((prev) => prev ? { ...prev, myLftListing: null } : prev);
    } catch (err) {
      setError(err.message);
    } finally {
      setRemoving(false);
    }
  }

  async function removeListingAsAdmin(listing) {
    const confirmed = window.confirm(`Remove ${listing.username}'s LFT card?`);
    if (!confirmed) return;

    setAdminRemovingId(listing.id);
    setError(null);

    try {
      const res = await fetch(`/api/recruitment/lft/${listing.id}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });

      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.message ?? "Could not remove this LFT card.");

      const nextPage = listings.length === 1 && page > 1 ? page - 1 : page;
      if (nextPage !== page) {
        setPage(nextPage);
        await loadListings(nextPage);
      } else {
        await loadListings(page);
      }

      if (me?.id === listing.userId) {
        setMe((prev) => prev ? { ...prev, myLftListing: null } : prev);
        setForm({ positions: [], description: "" });
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setAdminRemovingId(null);
    }
  }

  const canCreate = Boolean(me) && !me.teamId;
  const buttonLabel = me?.myLftListing ? "Edit your LFT card" : "Create LFT card";

  return (
    <div style={s.root}>
      <Aurora />
      <Navbar />
      <main style={s.main}>
        <div style={s.header}>
          <div>
            <p style={s.eyebrow}>Transfers · LFT</p>
            <h1 style={s.title}>Looking for team</h1>
            <p style={s.copy}>Players without a team can put themselves on the board, list multiple positions, and show PSO hours when Steam is linked.</p>
          </div>
          {canCreate && (
            <div style={s.headerActions}>
              {me?.myLftListing && (
                <button
                  className="apl-hover-button"
                  style={s.dangerBtn}
                  onClick={removeListing}
                  disabled={removing}
                >
                  {removing ? "Removing..." : "Remove your card"}
                </button>
              )}
              <button className="apl-hover-button" style={s.actionBtn} onClick={() => setModalOpen(true)} disabled={saving || removing}>
                {buttonLabel}
              </button>
            </div>
          )}
        </div>

        {error && <div style={s.error}>{error}</div>}

        {loading ? (
          <div style={s.emptyCard}>Loading listings...</div>
        ) : listings.length === 0 ? (
          <div style={s.emptyCard}>No LFT cards yet.</div>
        ) : (
          <div style={s.grid}>
            {listings.map((listing) => (
              <div key={listing.id} style={s.card} className="apl-hover-card">
                <div style={s.cardTopRow}>
                  <div style={s.identity}>
                    {listing.avatarURL ? (
                      <img src={listing.avatarURL} alt={listing.username} style={s.avatar} />
                    ) : (
                      <div style={s.avatarFallback}>{listing.username.slice(0, 2).toUpperCase()}</div>
                    )}
                    <div>
                      <h2 style={s.cardTitle}>{listing.username}</h2>
                      <p style={s.cardMeta}>Updated {formatTurkishDate(listing.updatedAt)}</p>
                    </div>
                  </div>
                  {me?.isAdmin === true && (
                    <button
                      type="button"
                      className="apl-hover-button"
                      style={s.cardRemoveBtn}
                      onClick={() => removeListingAsAdmin(listing)}
                      disabled={adminRemovingId === listing.id}
                    >
                      {adminRemovingId === listing.id ? "Removing..." : "Remove"}
                    </button>
                  )}
                </div>

                <div style={s.tagRow}>
                  {listing.positions.map((position) => (
                    <span key={position} style={s.tag}>{position}</span>
                  ))}
                </div>

                <p style={s.description}>{listing.description || "No description added yet."}</p>

                {listing.steamLinked && listing.steamHours != null && (
                  <p style={s.hours}>Pro Soccer Online: {listing.steamHours}h</p>
                )}
              </div>
            ))}
          </div>
        )}

        <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
      </main>

      {modalOpen && (
        <div className="apl-modal-backdrop">
          <div style={s.modal} className="apl-modal-card">
            <div style={s.modalHead}>
              <div>
                <p style={s.eyebrow}>LFT Setup</p>
                <h2 style={s.modalTitle}>{buttonLabel}</h2>
              </div>
              <button style={s.closeBtn} onClick={() => setModalOpen(false)}>Close</button>
            </div>

            <div style={s.field}>
              <label style={s.label}>Positions</label>
              <div style={s.selectorRow}>
                {POSITIONS.map((position) => (
                  <button
                    key={position}
                    type="button"
                    onClick={() => togglePosition(position)}
                    style={{
                      ...s.selectorBtn,
                      background: form.positions.includes(position) ? "rgba(22,163,74,0.14)" : "rgba(255,255,255,0.03)",
                      borderColor: form.positions.includes(position) ? "rgba(74,222,128,0.2)" : "rgba(255,255,255,0.08)",
                      color: form.positions.includes(position) ? "#dcfce7" : "#9ca3af",
                    }}
                  >
                    {position}
                  </button>
                ))}
              </div>
            </div>

            <div style={s.field}>
              <label style={s.label}>Description</label>
              <textarea
                value={form.description}
                maxLength={600}
                onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
                placeholder="Playstyle, activity, what kind of team you want, mic/language, anything useful."
                style={s.textarea}
              />
            </div>

            <div style={s.modalActions}>
              <button className="apl-hover-button" style={s.secondaryBtn} onClick={() => setModalOpen(false)}>Cancel</button>
              <button className="apl-hover-button" style={s.actionBtn} onClick={saveListing} disabled={saving}>
                {saving ? "Saving..." : "Save card"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Pagination({ page, totalPages, onPageChange }) {
  return (
    <div style={s.pagination}>
      <button className="apl-hover-button" style={s.pageBtn} disabled={page <= 1} onClick={() => onPageChange(page - 1)}>Previous</button>
      <span style={s.pageLabel}>Page {page} / {totalPages}</span>
      <button className="apl-hover-button" style={s.pageBtn} disabled={page >= totalPages} onClick={() => onPageChange(page + 1)}>Next</button>
    </div>
  );
}

const s = {
  root: { minHeight: "100vh", background: "#060a06", color: "#e5e7eb", fontFamily: "'DM Sans', sans-serif" },
  main: { position: "relative", zIndex: 1, maxWidth: "1080px", margin: "0 auto", padding: "128px 2rem 4rem" },
  header: { display: "flex", justifyContent: "space-between", alignItems: "end", gap: "1rem", marginBottom: "1.5rem", flexWrap: "wrap" },
  headerActions: { display: "flex", gap: "10px", flexWrap: "wrap" },
  eyebrow: { color: "#4ade80", fontSize: "12px", textTransform: "uppercase", letterSpacing: "0.12em", fontWeight: 700, marginBottom: "0.65rem" },
  title: { fontSize: "clamp(32px,4.4vw,46px)", color: "#f0fdf4", margin: 0 },
  copy: { color: "#7c8b82", lineHeight: 1.7, maxWidth: "680px", marginTop: "0.8rem" },
  actionBtn: { border: "1px solid rgba(22,163,74,0.18)", borderRadius: "999px", background: "linear-gradient(135deg, #166534, #16a34a)", color: "#f0fdf4", padding: "12px 18px", fontSize: "13px", fontWeight: 700 },
  dangerBtn: { border: "1px solid rgba(248,113,113,0.18)", borderRadius: "999px", background: "rgba(127,29,29,0.28)", color: "#fecaca", padding: "12px 18px", fontSize: "13px", fontWeight: 700 },
  secondaryBtn: { border: "1px solid rgba(255,255,255,0.1)", borderRadius: "999px", background: "rgba(255,255,255,0.03)", color: "#d1d5db", padding: "12px 18px", fontSize: "13px", fontWeight: 700 },
  error: { background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.2)", borderRadius: "10px", color: "#fca5a5", padding: "12px 14px", fontSize: "13px", marginBottom: "1rem" },
  emptyCard: { padding: "1.4rem", borderRadius: "18px", border: "1px solid rgba(255,255,255,0.06)", background: "rgba(8,15,10,0.86)", color: "#7c8b82" },
  grid: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "14px" },
  card: { padding: "1rem", borderRadius: "18px", border: "1px solid rgba(255,255,255,0.06)", background: "rgba(8,15,10,0.86)", display: "flex", flexDirection: "column", gap: "12px" },
  cardTopRow: { display: "flex", justifyContent: "space-between", alignItems: "start", gap: "12px" },
  identity: { display: "flex", alignItems: "center", gap: "12px" },
  avatar: { width: "52px", height: "52px", borderRadius: "50%", objectFit: "cover", border: "1px solid rgba(74,222,128,0.16)" },
  avatarFallback: { width: "52px", height: "52px", borderRadius: "50%", display: "grid", placeItems: "center", background: "rgba(22,163,74,0.12)", color: "#bbf7d0", fontWeight: 800 },
  cardTitle: { fontSize: "18px", color: "#f0fdf4", margin: 0 },
  cardMeta: { color: "#6b7280", fontSize: "12px", marginTop: "3px" },
  cardRemoveBtn: {
    flexShrink: 0,
    border: "1px solid rgba(248,113,113,0.2)",
    borderRadius: "999px",
    background: "rgba(127,29,29,0.22)",
    color: "#fecaca",
    padding: "9px 12px",
    fontSize: "11px",
    fontWeight: 800,
  },
  tagRow: { display: "flex", flexWrap: "wrap", gap: "8px" },
  tag: { padding: "5px 10px", borderRadius: "999px", background: "rgba(22,163,74,0.12)", border: "1px solid rgba(74,222,128,0.14)", color: "#dcfce7", fontSize: "11px", fontWeight: 700 },
  description: { color: "#c7d0cb", lineHeight: 1.65, fontSize: "14px", minHeight: "72px" },
  hours: { marginTop: "auto", color: "#86efac", fontSize: "12px", fontWeight: 700, paddingTop: "8px", borderTop: "1px solid rgba(255,255,255,0.05)" },
  pagination: { display: "flex", justifyContent: "center", alignItems: "center", gap: "12px", marginTop: "1.6rem" },
  pageBtn: { border: "1px solid rgba(255,255,255,0.1)", borderRadius: "999px", background: "rgba(255,255,255,0.03)", color: "#d1d5db", padding: "10px 16px", fontSize: "13px", fontWeight: 700 },
  pageLabel: { color: "#6b7280", fontSize: "13px", fontWeight: 600 },
  modal: { width: "min(680px, calc(100vw - 2rem))" },
  modalHead: { display: "flex", justifyContent: "space-between", alignItems: "start", gap: "1rem", marginBottom: "1.2rem" },
  modalTitle: { margin: 0, fontSize: "28px", color: "#f0fdf4" },
  closeBtn: { background: "transparent", border: "none", color: "#6b7280", fontSize: "13px" },
  field: { marginBottom: "1.2rem" },
  label: { display: "block", color: "#d1d5db", fontSize: "13px", fontWeight: 600, marginBottom: "8px" },
  selectorRow: { display: "flex", flexWrap: "wrap", gap: "8px" },
  selectorBtn: { padding: "10px 12px", borderRadius: "999px", border: "1px solid", fontSize: "12px", fontWeight: 700 },
  textarea: { width: "100%", minHeight: "140px", resize: "vertical", background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: "16px", color: "#f3f4f6", padding: "14px 16px", lineHeight: 1.6 },
  modalActions: { display: "flex", justifyContent: "flex-end", gap: "10px" },
};
