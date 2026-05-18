import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import aplLogo from "../assets/apl-logo-navbar.png";
import { getAuthHeaders, getStoredToken, isTokenExpired } from "../lib/auth";
import { useI18n } from "../lib/i18n";

export default function Navbar() {
  const [user, setUser] = useState(null);
  const [allUsers, setAllUsers] = useState([]);
  const [profileQuery, setProfileQuery] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const [directoryLoading, setDirectoryLoading] = useState(false);
  const [directoryLoaded, setDirectoryLoaded] = useState(false);
  const [matchesOpen, setMatchesOpen] = useState(false);
  const [awardsOpen, setAwardsOpen] = useState(false);
  const [transfersOpen, setTransfersOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const location = useLocation();
  const { language, setLanguage, t } = useI18n();
  const storedToken = getStoredToken();
  const token = storedToken && !isTokenExpired(storedToken) ? storedToken : "";
  const directoryRequestRef = useRef(null);

  useEffect(() => {
    const syncUser = () => {
      const stored = localStorage.getItem("user");
      setUser(stored ? JSON.parse(stored) : null);
    };

    syncUser();
    window.addEventListener("storage", syncUser);
    window.addEventListener("user-updated", syncUser);

    return () => {
      window.removeEventListener("storage", syncUser);
      window.removeEventListener("user-updated", syncUser);
    };
  }, []);

  async function loadDirectory(force = false) {
    if (!token) {
      setDirectoryLoading(false);
      return;
    }

    if (directoryLoaded && !force) {
      return directoryRequestRef.current ?? Promise.resolve();
    }

    if (directoryRequestRef.current) {
      return directoryRequestRef.current;
    }

    const request = (async () => {
      setDirectoryLoading(true);

      try {
        const res = await fetch("/api/users/directory", { headers: getAuthHeaders() });
        const body = await res.json().catch(() => []);

        if (!res.ok) {
          setAllUsers([]);
          setDirectoryLoaded(false);
          return;
        }

        setAllUsers(Array.isArray(body) ? body : []);
        setDirectoryLoaded(true);
      } catch {
        setAllUsers([]);
        setDirectoryLoaded(false);
      } finally {
        directoryRequestRef.current = null;
        setDirectoryLoading(false);
      }
    })();

    directoryRequestRef.current = request;
    return request;
  }

  useEffect(() => {
    if (!token) {
      setAllUsers([]);
      setProfileQuery("");
      setSearchFocused(false);
      setDirectoryLoading(false);
      setDirectoryLoaded(false);
      directoryRequestRef.current = null;
      setUser(null);
      return;
    }
  }, [token]);

  useEffect(() => {
    if (!token) return;

    let alive = true;

    async function hydrateNavbar() {
      try {
        const res = await fetch("/api/users/me", { headers: getAuthHeaders() });
        const body = await res.json().catch(() => null);

        if (alive && res.ok && body) {
          const raw = localStorage.getItem("user");
          const nextUser = {
            ...(raw ? JSON.parse(raw) : {}),
            id: body.id,
            username: body.username,
            avatarURL: body.avatarURL ?? "",
            teamId: body.teamId ?? null,
            isAdmin: body.isAdmin === true,
          };

          localStorage.setItem("user", JSON.stringify(nextUser));
          setUser(nextUser);
          window.dispatchEvent(new Event("user-updated"));
        }
      } catch {
        // Keep the existing local session snapshot if the refresh fails.
      }

      if (alive) {
        await loadDirectory();
      }
    }

    hydrateNavbar();

    return () => {
      alive = false;
    };
  }, [token]);

  const initials = user?.username?.slice(0, 2).toUpperCase() ?? "";
  const isAdmin = user?.isAdmin === true;
  const profileSearchResults = useMemo(() => {
    const query = profileQuery.trim();
    if (!query) return [];

    let matcher = null;
    try {
      matcher = new RegExp(query, "i");
    } catch {
      const lowered = query.toLowerCase();
      return allUsers
        .filter((entry) =>
          String(entry.username ?? "").toLowerCase().includes(lowered)
          || String(entry.psoid ?? "").toLowerCase().includes(lowered))
        .slice(0, 8);
    }

    return allUsers
      .filter((entry) =>
        matcher.test(String(entry.username ?? ""))
        || matcher.test(String(entry.psoid ?? "")))
      .slice(0, 8);
  }, [allUsers, profileQuery]);
  const transfersActive = useMemo(
    () => ["/transfers", "/transfers/log", "/transfers/lft", "/transfers/lfp"].includes(location.pathname),
    [location.pathname]
  );
  const matchesActive = useMemo(
    () => location.pathname === "/matches" || location.pathname.startsWith("/matches/"),
    [location.pathname]
  );
  const awardsActive = useMemo(
    () => location.pathname === "/awards" || location.pathname.startsWith("/awards/"),
    [location.pathname]
  );

  function navLinkClass(path, extraActive = false) {
    return `apl-nav-link ${(location.pathname === path || extraActive) ? "is-active" : ""}`;
  }

  function handleLogout() {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    window.location.href = "/login";
  }

  return (
    <nav className="apl-nav-shell">
      <div className="apl-nav-aurora" />
      <Link to="/" className="apl-nav-logo">
        <span className="apl-nav-logo-badge">
          <img src={aplLogo} alt="APL" className="apl-nav-logo-image" />
        </span>
        <span>
          <span className="apl-nav-logo-title">{t("nav.logoTitle")}</span>
          <span className="apl-nav-logo-sub">{t("nav.logoSub")}</span>
        </span>
      </Link>

      <div className="apl-nav-links">
        <Link to="/" className={navLinkClass("/")}>{t("nav.home")}</Link>
        <div
          className={`apl-nav-dropdown ${matchesOpen ? "is-open" : ""}`}
          onMouseEnter={() => setMatchesOpen(true)}
          onMouseLeave={() => setMatchesOpen(false)}
        >
          <Link to="/matches/upcoming" className={navLinkClass("/matches/upcoming", matchesActive)}>
            {t("nav.matches")}
            <span className="apl-nav-caret">▾</span>
          </Link>
          <div className="apl-nav-dropdown-card">
            <Link to="/matches/upcoming" className="apl-nav-dropdown-item">
              <span className="apl-nav-dropdown-title">{t("nav.matchesUpcoming")}</span>
              <span className="apl-nav-dropdown-meta">{t("nav.matchesUpcomingMeta")}</span>
            </Link>
            <Link to="/matches/results" className="apl-nav-dropdown-item">
              <span className="apl-nav-dropdown-title">{t("nav.matchesResults")}</span>
              <span className="apl-nav-dropdown-meta">{t("nav.matchesResultsMeta")}</span>
            </Link>
          </div>
        </div>
        <Link to="/standings" className={navLinkClass("/standings")}>{t("nav.standings")}</Link>
        <Link to="/teams" className={navLinkClass("/teams")}>{t("nav.teams")}</Link>
        <div
          className={`apl-nav-dropdown ${awardsOpen ? "is-open" : ""}`}
          onMouseEnter={() => setAwardsOpen(true)}
          onMouseLeave={() => setAwardsOpen(false)}
        >
          <Link to="/awards" className={navLinkClass("/awards", awardsActive)}>
            {t("nav.awards")}
            <span className="apl-nav-caret">▾</span>
          </Link>
          <div className="apl-nav-dropdown-card">
            <Link to="/awards/golden-boot" className="apl-nav-dropdown-item">
              <span className="apl-nav-dropdown-title">{t("nav.goldenBoot")}</span>
              <span className="apl-nav-dropdown-meta">{t("nav.topScorers")}</span>
            </Link>
            <Link to="/awards/playmaker-award" className="apl-nav-dropdown-item">
              <span className="apl-nav-dropdown-title">{t("nav.playmakerAward")}</span>
              <span className="apl-nav-dropdown-meta">{t("nav.assistLeaders")}</span>
            </Link>
            <Link to="/awards/golden-glove" className="apl-nav-dropdown-item">
              <span className="apl-nav-dropdown-title">{t("nav.goldenGlove")}</span>
              <span className="apl-nav-dropdown-meta">{t("nav.mostSaves")}</span>
            </Link>
            <Link to="/awards/team-of-the-week" className="apl-nav-dropdown-item">
              <span className="apl-nav-dropdown-title">{t("nav.teamOfWeek")}</span>
              <span className="apl-nav-dropdown-meta">{t("nav.bestWeeklyLineup")}</span>
            </Link>
            <Link to="/awards/player-of-the-month" className="apl-nav-dropdown-item">
              <span className="apl-nav-dropdown-title">{t("nav.playerOfMonth")}</span>
              <span className="apl-nav-dropdown-meta">{t("nav.monthlyStandout")}</span>
            </Link>
          </div>
        </div>
        <div
          className={`apl-nav-dropdown ${transfersOpen ? "is-open" : ""}`}
          onMouseEnter={() => setTransfersOpen(true)}
          onMouseLeave={() => setTransfersOpen(false)}
        >
          <Link to="/transfers" className={navLinkClass("/transfers", transfersActive)}>
            {t("nav.transfers")}
            <span className="apl-nav-caret">▾</span>
          </Link>
          <div className="apl-nav-dropdown-card">
            <Link to="/transfers/log" className="apl-nav-dropdown-item">{t("nav.transferLog")}</Link>
            <Link to="/transfers/lft" className="apl-nav-dropdown-item">{t("nav.lft")}</Link>
            <Link to="/transfers/lfp" className="apl-nav-dropdown-item">{t("nav.lfp")}</Link>
          </div>
        </div>
        {isAdmin && <Link to="/admin" className={navLinkClass("/admin")}>{t("nav.admin")}</Link>}
      </div>

      <div className="apl-nav-right">
        <div className="apl-nav-language-switch" aria-label={t("nav.language")}>
          <button
            type="button"
            className={`apl-nav-language-btn ${language === "en" ? "is-active" : ""}`}
            onClick={() => setLanguage("en")}
          >
            {t("nav.english")}
          </button>
          <button
            type="button"
            className={`apl-nav-language-btn ${language === "tr" ? "is-active" : ""}`}
            onClick={() => setLanguage("tr")}
          >
            {t("nav.turkish")}
          </button>
        </div>
        {user ? (
          <>
            <div className="apl-nav-profile-search-wrap">
              <input
                type="text"
                value={profileQuery}
                onChange={(event) => setProfileQuery(event.target.value)}
                onFocus={() => {
                  setSearchFocused(true);
                  if (!directoryLoaded && !directoryLoading) {
                    void loadDirectory();
                  }
                }}
                onBlur={() => setTimeout(() => setSearchFocused(false), 120)}
                placeholder={t("nav.searchPlaceholder")}
                className="apl-nav-profile-search"
              />
              {searchFocused && profileQuery.trim() && (
                <div className="apl-nav-search-card">
                  {directoryLoading ? (
                    <div className="apl-nav-search-empty">Loading...</div>
                  ) : profileSearchResults.length === 0 ? (
                    <div className="apl-nav-search-empty">{t("nav.noProfiles")}</div>
                  ) : profileSearchResults.map((entry) => (
                    <Link
                      key={entry.id}
                      to={`/profile/${entry.id}`}
                      className="apl-nav-search-item"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => {
                        setProfileQuery("");
                        setSearchFocused(false);
                      }}
                    >
                      {entry.avatarURL ? (
                        <img src={entry.avatarURL} alt={entry.username} className="apl-nav-search-avatar" />
                      ) : (
                        <span className="apl-nav-search-fallback">{String(entry.username ?? "??").slice(0, 2).toUpperCase()}</span>
                      )}
                      <span className="apl-nav-search-copy">
                        <strong>{entry.username}</strong>
                        <small>{entry.psoid || t("nav.noPsoId")}</small>
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </div>

            <div
              className={`apl-nav-dropdown apl-nav-account ${accountOpen ? "is-open" : ""}`}
              onMouseEnter={() => setAccountOpen(true)}
              onMouseLeave={() => setAccountOpen(false)}
            >
              <Link to="/profile" className="apl-nav-profile">
                {user.avatarURL ? (
                  <img src={user.avatarURL} alt={user.username} className="apl-nav-avatar-image" />
                ) : (
                  <div className="apl-nav-avatar">{initials}</div>
                )}
                <div>
                  <span className="apl-nav-profile-name">{user.username}</span>
                  <span className="apl-nav-profile-meta">{isAdmin ? t("nav.leagueAdmin") : t("nav.playerAccount")}</span>
                </div>
              </Link>
              <div className="apl-nav-dropdown-card apl-nav-account-card">
                <Link to="/profile" className="apl-nav-dropdown-item">{t("nav.profile")}</Link>
                <button type="button" className="apl-nav-dropdown-item apl-nav-dropdown-action" onClick={handleLogout}>
                  {t("nav.signOut")}
                </button>
              </div>
            </div>
          </>
        ) : (
          <Link to="/login" className="apl-nav-signin">{t("nav.signIn")}</Link>
        )}
      </div>
    </nav>
  );
}
