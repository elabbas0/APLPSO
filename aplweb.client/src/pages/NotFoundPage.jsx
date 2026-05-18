import Aurora from "../components/Aurora";
import Navbar from "../components/Navbar";

export default function NotFoundPage() {
  return (
    <div style={s.root}>
      <Aurora />
      <Navbar />

      <main style={s.main}>
        <section style={s.hero}>
          <div style={s.codeWrap} aria-hidden="true">
            <span style={s.codeBase}>404</span>
            <span style={s.codeGlow}>404</span>
            <span style={s.codeBlur}>404</span>
          </div>

          <p style={s.kicker}>Lost In The Grid</p>
          <h1 style={s.title}>This page does not exist.</h1>
          <p style={s.subtitle}>
            The route you followed is off the fixture list. Head back to the league hub and keep moving.
          </p>
          <div style={s.actions}>
            <a href="/" style={s.primaryAction}>Back home</a>
            <a href="/matches" style={s.secondaryAction}>View matches</a>
          </div>
        </section>
      </main>

      <style>{`
        @keyframes apl404-sweep {
          0% {
            background-position: -130% 50%;
            opacity: 0;
          }
          8% {
            opacity: 1;
          }
          42% {
            background-position: 50% 50%;
            opacity: 1;
          }
          72% {
            background-position: 125% 50%;
            opacity: 1;
          }
          100% {
            background-position: 150% 50%;
            opacity: 0.15;
          }
        }

        @keyframes apl404-blur {
          0% {
            background-position: -130% 50%;
            opacity: 0;
          }
          10% {
            opacity: 0.35;
          }
          42% {
            background-position: 50% 50%;
            opacity: 0.55;
          }
          72% {
            background-position: 125% 50%;
            opacity: 0.45;
          }
          100% {
            background-position: 150% 50%;
            opacity: 0;
          }
        }
      `}</style>
    </div>
  );
}

const neonGradient = "linear-gradient(90deg, rgba(167,255,190,0) 0%, rgba(167,255,190,0) 22%, rgba(167,255,190,0.45) 36%, rgba(187,255,203,0.98) 47%, rgba(255,255,255,1) 50%, rgba(187,255,203,0.98) 53%, rgba(167,255,190,0.45) 64%, rgba(167,255,190,0) 78%, rgba(167,255,190,0) 100%)";

const s = {
  root: {
    minHeight: "100vh",
    background: "#060a06",
    color: "#ecfdf3",
    fontFamily: "'DM Sans', sans-serif",
  },
  main: {
    position: "relative",
    zIndex: 1,
    minHeight: "100vh",
    display: "grid",
    placeItems: "center",
    padding: "120px 1.5rem 3rem",
  },
  hero: {
    width: "min(1180px, 100%)",
    display: "grid",
    justifyItems: "center",
    textAlign: "center",
    gap: "0.9rem",
  },
  codeWrap: {
    position: "relative",
    display: "grid",
    placeItems: "center",
    marginBottom: "0.75rem",
    userSelect: "none",
  },
  codeBase: {
    fontSize: "clamp(180px, 34vw, 420px)",
    lineHeight: 0.82,
    fontWeight: 900,
    letterSpacing: "0.02em",
    color: "rgba(255,255,255,0.08)",
    textShadow: "0 0 24px rgba(34,197,94,0.06)",
  },
  codeGlow: {
    position: "absolute",
    inset: 0,
    fontSize: "clamp(180px, 34vw, 420px)",
    lineHeight: 0.82,
    fontWeight: 900,
    letterSpacing: "0.02em",
    color: "transparent",
    backgroundImage: neonGradient,
    backgroundSize: "240% 100%",
    backgroundRepeat: "no-repeat",
    backgroundClip: "text",
    WebkitBackgroundClip: "text",
    animation: "apl404-sweep 8s ease-in-out infinite",
  },
  codeBlur: {
    position: "absolute",
    inset: 0,
    fontSize: "clamp(180px, 34vw, 420px)",
    lineHeight: 0.82,
    fontWeight: 900,
    letterSpacing: "0.02em",
    color: "transparent",
    backgroundImage: neonGradient,
    backgroundSize: "240% 100%",
    backgroundRepeat: "no-repeat",
    backgroundClip: "text",
    WebkitBackgroundClip: "text",
    filter: "blur(12px)",
    animation: "apl404-blur 8s ease-in-out infinite",
  },
  kicker: {
    margin: 0,
    color: "#7ff0a0",
    fontSize: "12px",
    fontWeight: 800,
    letterSpacing: "0.16em",
    textTransform: "uppercase",
  },
  title: {
    margin: 0,
    color: "#f8fff9",
    fontSize: "clamp(28px, 4vw, 52px)",
    lineHeight: 0.98,
    letterSpacing: "-0.05em",
  },
  subtitle: {
    margin: 0,
    maxWidth: "620px",
    color: "#96a69b",
    fontSize: "15px",
    lineHeight: 1.7,
  },
  actions: {
    marginTop: "0.7rem",
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: "0.9rem",
  },
  primaryAction: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    minWidth: "148px",
    padding: "0.95rem 1.35rem",
    borderRadius: "999px",
    background: "linear-gradient(135deg, rgba(34,197,94,0.94), rgba(74,222,128,0.78))",
    color: "#031108",
    fontSize: "14px",
    fontWeight: 800,
    textDecoration: "none",
    boxShadow: "0 18px 34px rgba(34,197,94,0.22)",
  },
  secondaryAction: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    minWidth: "148px",
    padding: "0.95rem 1.35rem",
    borderRadius: "999px",
    border: "1px solid rgba(255,255,255,0.1)",
    background: "rgba(255,255,255,0.03)",
    color: "#e7f7ec",
    fontSize: "14px",
    fontWeight: 700,
    textDecoration: "none",
  },
};
