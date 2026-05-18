import { useState } from "react";
import Aurora from "../components/Aurora";
import { useI18n } from "../lib/i18n";

const API_BASE = "/api/users";

export default function RegisterTranslated() {
  const [form, setForm] = useState({ username: "", password: "", psoid: "" });
  const [confirm, setConfirm] = useState("");
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(false);
  const { t } = useI18n();

  const update = (field) => (event) =>
    setForm((prev) => ({ ...prev, [field]: event.target.value }));

  const handleSubmit = async () => {
    setStatus(null);

    if (!form.username || !form.password || !form.psoid) {
      setStatus({ type: "error", message: t("register.allFieldsRequired") });
      return;
    }

    if (form.password !== confirm) {
      setStatus({ type: "error", message: t("register.passwordsNoMatch") });
      return;
    }

    if (form.password.length < 6) {
      setStatus({ type: "error", message: t("register.passwordMin") });
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(`${API_BASE}/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: form.username,
          password: form.password,
          psoid: form.psoid,
        }),
      });
      const data = await response.json();

      if (!response.ok) {
        setStatus({ type: "error", message: data.message || t("register.registrationFailed") });
      } else {
        setStatus({ type: "success", message: t("register.accountCreated") });
        setTimeout(() => {
          window.location.href = "/login";
        }, 1200);
      }
    } catch {
      setStatus({ type: "error", message: t("register.serverError") });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={styles.page}>
      <Aurora />
      <div style={styles.card}>
        <div style={styles.header}>
          <div style={styles.badge}>APL</div>
          <h1 style={styles.title}>{t("register.title")}</h1>
          <p style={styles.sub}>{t("register.subtitle")}</p>
        </div>

        <div style={styles.fields}>
          <Field
            label={t("register.username")}
            type="text"
            value={form.username}
            onChange={update("username")}
            placeholder={t("register.usernamePlaceholder")}
          />
          <Field
            label={t("register.psoId")}
            type="text"
            value={form.psoid}
            onChange={update("psoid")}
            placeholder={t("register.psoPlaceholder")}
          />
          <Field
            label={t("register.password")}
            type="password"
            value={form.password}
            onChange={update("password")}
            placeholder={t("register.passwordPlaceholder")}
          />
          <Field
            label={t("register.confirmPassword")}
            type="password"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            placeholder={t("register.confirmPlaceholder")}
          />
        </div>

        {status && (
          <div
            style={{
              fontSize: "13px",
              padding: "10px 14px",
              borderRadius: "8px",
              border: "1px solid",
              marginBottom: "1rem",
              background: status.type === "error" ? "rgba(127,29,29,0.3)" : "rgba(20,83,45,0.3)",
              borderColor: status.type === "error" ? "rgba(127,29,29,0.6)" : "rgba(20,83,45,0.6)",
              color: status.type === "error" ? "#fca5a5" : "#86efac",
            }}
          >
            {status.message}
          </div>
        )}

        <button style={{ ...styles.btn, opacity: loading ? 0.6 : 1 }} onClick={handleSubmit} disabled={loading}>
          {loading ? t("register.creatingAccount") : t("register.register")}
        </button>

        <p style={styles.footer}>
          {t("register.alreadyHaveAccount")} <a href="/login" style={styles.link}>{t("register.signIn")}</a>
        </p>
      </div>
    </div>
  );
}

function Field({ label, type, value, onChange, placeholder }) {
  const [focused, setFocused] = useState(false);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
      <label style={styles.label}>{label}</label>
      <input
        type={type}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={{
          ...styles.input,
          borderColor: focused ? "#16a34a" : "rgba(255,255,255,0.08)",
          outline: "none",
        }}
      />
    </div>
  );
}

const styles = {
  page: {
    minHeight: "100vh",
    background: "#060a06",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontFamily: "'DM Sans', sans-serif",
    padding: "2rem 1rem",
    position: "relative",
  },
  card: {
    position: "relative",
    zIndex: 1,
    width: "100%",
    maxWidth: "420px",
    background: "rgba(10,15,10,0.8)",
    border: "1px solid rgba(22,163,74,0.15)",
    borderRadius: "16px",
    padding: "2.5rem 2rem",
    backdropFilter: "blur(20px)",
    boxShadow: "0 0 60px rgba(22,163,74,0.06), inset 0 1px 0 rgba(255,255,255,0.05)",
  },
  header: { textAlign: "center", marginBottom: "2rem" },
  badge: {
    display: "inline-block",
    background: "#16a34a",
    color: "#fff",
    fontWeight: 700,
    fontSize: "12px",
    letterSpacing: "0.1em",
    padding: "4px 12px",
    borderRadius: "6px",
    marginBottom: "1rem",
    boxShadow: "0 0 16px rgba(22,163,74,0.5)",
  },
  title: { margin: "0 0 6px", fontSize: "22px", fontWeight: 600, color: "#f9fafb" },
  sub: { margin: 0, fontSize: "14px", color: "#6b7280" },
  fields: { display: "flex", flexDirection: "column", gap: "1rem", marginBottom: "1.25rem" },
  label: { fontSize: "13px", color: "#6b7280", fontWeight: 500 },
  input: {
    background: "rgba(0,0,0,0.3)",
    border: "1px solid rgba(255,255,255,0.08)",
    borderRadius: "8px",
    padding: "10px 14px",
    fontSize: "14px",
    color: "#f0f0f0",
    transition: "border-color 0.15s",
    width: "100%",
    boxSizing: "border-box",
  },
  btn: {
    width: "100%",
    background: "#16a34a",
    color: "#fff",
    border: "none",
    borderRadius: "8px",
    padding: "11px",
    fontSize: "14px",
    fontWeight: 600,
    cursor: "pointer",
    marginBottom: "1.25rem",
    boxShadow: "0 0 20px rgba(22,163,74,0.3)",
  },
  footer: { textAlign: "center", fontSize: "13px", color: "#4b5563", margin: 0 },
  link: { color: "#16a34a", textDecoration: "none", fontWeight: 500 },
};
