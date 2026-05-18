let authInterceptorInstalled = false;

export function getStoredToken() {
  try {
    return localStorage.getItem("token") || "";
  } catch {
    return "";
  }
}

export function getStoredUser() {
  try {
    const raw = localStorage.getItem("user");
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function isAdminUser(user = getStoredUser()) {
  return user?.isAdmin === true;
}

export function parseJwtPayload(token = getStoredToken()) {
  try {
    const [, payload] = String(token).split(".");
    if (!payload) return null;
    const normalized = payload.replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), "=");
    return JSON.parse(atob(padded));
  } catch {
    return null;
  }
}

export function isTokenExpired(token = getStoredToken(), skewSeconds = 15) {
  if (!token) return true;

  const payload = parseJwtPayload(token);
  const exp = Number(payload?.exp);
  if (!Number.isFinite(exp) || exp <= 0) {
    return false;
  }

  return (Date.now() / 1000) >= (exp - skewSeconds);
}

export function clearAuthSession({ redirect = true } = {}) {
  try {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
  } catch {
    // ignore storage issues and still continue with redirect/event dispatch
  }

  window.dispatchEvent(new Event("user-updated"));

  if (!redirect) {
    return;
  }

  const currentPath = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (window.location.pathname !== "/login") {
    const next = encodeURIComponent(currentPath || "/");
    window.location.replace(`/login?expired=1&next=${next}`);
  }
}

export function installAuthFetchInterceptor() {
  if (authInterceptorInstalled || typeof window === "undefined" || typeof window.fetch !== "function") {
    return;
  }

  const originalFetch = window.fetch.bind(window);

  window.fetch = async (...args) => {
    const [input, init] = args;
    const requestUrl = typeof input === "string" ? input : input?.url ?? "";
    const token = getStoredToken();

    if (token && isTokenExpired(token)) {
      clearAuthSession();
      throw new Error("Session expired");
    }

    const response = await originalFetch(...args);
    const isApiRequest = typeof requestUrl === "string" && requestUrl.startsWith("/api/");
    const isAuthEndpoint = /\/api\/users\/(login|register)$/i.test(requestUrl);
    const hasAuthHeader = Boolean(init?.headers?.Authorization || init?.headers?.authorization || token);

    if (response.status === 401 && isApiRequest && !isAuthEndpoint && hasAuthHeader) {
      clearAuthSession();
    }

    return response;
  };

  authInterceptorInstalled = true;
}

export function startAuthExpiryWatcher(intervalMs = 30000) {
  if (typeof window === "undefined") {
    return () => {};
  }

  const check = () => {
    const token = getStoredToken();
    if (token && isTokenExpired(token)) {
      clearAuthSession();
    }
  };

  check();

  const intervalId = window.setInterval(check, intervalMs);
  const onFocus = () => check();
  const onVisibility = () => {
    if (document.visibilityState === "visible") {
      check();
    }
  };

  window.addEventListener("focus", onFocus);
  document.addEventListener("visibilitychange", onVisibility);

  return () => {
    window.clearInterval(intervalId);
    window.removeEventListener("focus", onFocus);
    document.removeEventListener("visibilitychange", onVisibility);
  };
}

export function canManageTeam(team, user = getStoredUser()) {
  if (!user || !team) return false;
  return user.isAdmin === true || user.id === team.ownerId || user.id === team.coOwnerId;
}

export function getAuthHeaders(extraHeaders = {}) {
  const token = getStoredToken();

  return {
    ...extraHeaders,
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}
