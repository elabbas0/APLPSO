import { Link } from "react-router-dom";
import Aurora from "../components/Aurora";
import Navbar from "../components/Navbar";

const CHANNELS = [
  {
    title: "Transfer Log",
    description: "completed moves across the league",
    href: "/transfers/log",
    accent: "#16a34a",
  },
  {
    title: "LFT",
    description: "players looking for a team",
    href: "/transfers/lft",
    accent: "#3b82f6",
  },
  {
    title: "LFP",
    description: "teams looking for players",
    href: "/transfers/lfp",
    accent: "#f59e0b",
  },
];

export default function Transfers() {
  return (
    <div style={s.root}>
      <Aurora />
      <Navbar />
      <main style={s.main}>
        <header style={s.header}>
          <p style={s.eyebrow}>Transfers</p>
          <h1 style={s.title}>Transfer Center</h1>
          <p style={s.copy}>Open the right board for transfer history, free agents, or squad recruitment.</p>
        </header>

        <section style={s.grid}>
          {CHANNELS.map((channel) => (
            <Link
              key={channel.href}
              to={channel.href}
              style={{ ...s.card, borderColor: `${channel.accent}2f` }}
              className="apl-hover-card"
            >
              <span style={{ ...s.cardDot, background: channel.accent, boxShadow: `0 0 18px ${channel.accent}55` }} />
              <span style={s.cardTitle}>{channel.title}</span>
              <span style={s.cardText}>{channel.description}</span>
              <span style={{ ...s.cardLink, color: channel.accent }}>Open →</span>
            </Link>
          ))}
        </section>
      </main>
    </div>
  );
}

const s = {
  root: {
    minHeight: "100vh",
    background: "#060a06",
    color: "#e5e7eb",
    fontFamily: "'DM Sans', sans-serif",
  },
  main: {
    position: "relative",
    zIndex: 1,
    maxWidth: "1080px",
    margin: "0 auto",
    padding: "128px 2rem 4rem",
  },
  header: {
    marginBottom: "1.75rem",
    maxWidth: "620px",
  },
  eyebrow: {
    margin: "0 0 0.65rem",
    color: "#4ade80",
    fontSize: "12px",
    fontWeight: 700,
    letterSpacing: "0.12em",
    textTransform: "uppercase",
  },
  title: {
    margin: 0,
    fontSize: "clamp(30px, 4.8vw, 46px)",
    color: "#f0fdf4",
  },
  copy: {
    margin: "0.9rem 0 0",
    color: "#7c8b82",
    lineHeight: 1.65,
    fontSize: "14px",
  },
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
    gap: "14px",
  },
  card: {
    minHeight: "180px",
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    padding: "1.25rem",
    borderRadius: "20px",
    background: "rgba(8,15,10,0.88)",
    border: "1px solid rgba(255,255,255,0.06)",
    textDecoration: "none",
    color: "#e5e7eb",
    backdropFilter: "blur(10px)",
  },
  cardDot: {
    width: "10px",
    height: "10px",
    borderRadius: "999px",
    marginBottom: "4px",
  },
  cardTitle: {
    fontSize: "20px",
    fontWeight: 700,
    color: "#f0fdf4",
  },
  cardText: {
    fontSize: "13px",
    lineHeight: 1.6,
    color: "#7c8b82",
    maxWidth: "22ch",
  },
  cardLink: {
    marginTop: "auto",
    fontSize: "13px",
    fontWeight: 700,
  },
};
