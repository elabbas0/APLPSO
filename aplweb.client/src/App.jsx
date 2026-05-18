import { Suspense, lazy, useEffect, useState } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import Home from "./pages/HomeTranslated";
import {
    getAuthHeaders,
    getStoredToken,
    installAuthFetchInterceptor,
    isAdminUser,
    isTokenExpired,
    startAuthExpiryWatcher,
} from "./lib/auth";
import { BOARD_CONFIG } from "./lib/awards";
import HoverSoundEffect from "./components/HoverSoundEffect";

const Login = lazy(() => import("./pages/LoginTranslated"));
const Register = lazy(() => import("./pages/RegisterTranslated"));
const ProfileSimplePage = lazy(() => import("./pages/ProfileSimplePage"));
const Teams = lazy(() => import("./pages/TeamsTranslated"));
const TeamProfile = lazy(() => import("./pages/TeamProfile"));
const TeamEditor = lazy(() => import("./pages/TeamEditor"));
const Transfers = lazy(() => import("./pages/Transfers"));
const TransferLog = lazy(() => import("./pages/TransferLog"));
const Matches = lazy(() => import("./pages/Matches"));
const MatchDetail = lazy(() => import("./pages/MatchDetail"));
const Standings = lazy(() => import("./pages/Standings"));
const Awards = lazy(() => import("./pages/AwardsTranslated"));
const AwardLeaderboardPage = lazy(() => import("./pages/AwardLeaderboardPage"));
const AwardSpotlightPage = lazy(() => import("./pages/AwardSpotlightPage"));
const LftBoard = lazy(() => import("./pages/LftBoard"));
const LfpBoard = lazy(() => import("./pages/LfpBoard"));
const Admin = lazy(() => import("./pages/Admin"));
const NotFoundPage = lazy(() => import("./pages/NotFoundPage"));

function PrivateRoute({ children }) {
    const token = getStoredToken();
    return token && !isTokenExpired(token) ? children : <Navigate to="/login" replace />;
}

function AdminRoute({ children }) {
    const token = getStoredToken();
    const [allowed, setAllowed] = useState(() => isAdminUser());
    const [checking, setChecking] = useState(() => Boolean(token) && !isAdminUser());

    useEffect(() => {
        if (!token || allowed) return;

        let alive = true;

        async function syncAdminState() {
            try {
                const res = await fetch("/api/users/me", { headers: getAuthHeaders() });
                const body = await res.json().catch(() => null);

                if (!alive || !res.ok || !body) {
                    setChecking(false);
                    return;
                }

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
                window.dispatchEvent(new Event("user-updated"));
                setAllowed(nextUser.isAdmin === true);
            } catch {
                setAllowed(false);
            } finally {
                if (alive) setChecking(false);
            }
        }

        syncAdminState();

        return () => {
            alive = false;
        };
    }, [allowed, token]);

    if (!token) {
        return <Navigate to="/login" replace />;
    }

    if (checking) {
        return null;
    }

    return allowed ? children : <Navigate to="/teams" replace />;
}

export default function App() {
    useEffect(() => {
        installAuthFetchInterceptor();
        return startAuthExpiryWatcher();
    }, []);

    return (
        <BrowserRouter>
            <HoverSoundEffect />
            <Suspense fallback={<RouteLoading />}>
                <Routes>
                    <Route path="/" element={<Home />} />
                    <Route path="/login" element={<Login />} />
                    <Route path="/register" element={<Register />} />
                    <Route path="/profile" element={<PrivateRoute><ProfileSimplePage /></PrivateRoute>} />
                    <Route path="/profile/:userId" element={<PrivateRoute><ProfileSimplePage /></PrivateRoute>} />
                    <Route path="/matches" element={<Navigate to="/matches/upcoming" replace />} />
                    <Route path="/matches/upcoming" element={<Matches view="upcoming" />} />
                    <Route path="/matches/results" element={<Matches view="results" />} />
                    <Route path="/matches/:id" element={<MatchDetail />} />
                    <Route path="/standings" element={<Standings />} />
                    <Route path="/awards" element={<Awards />} />
                    <Route path="/awards/golden-boot" element={<AwardLeaderboardPage config={BOARD_CONFIG[0]} />} />
                    <Route path="/awards/playmaker-award" element={<AwardLeaderboardPage config={BOARD_CONFIG[1]} />} />
                    <Route path="/awards/golden-glove" element={<AwardLeaderboardPage config={BOARD_CONFIG[2]} />} />
                    <Route path="/awards/team-of-the-week" element={<AwardSpotlightPage type="team" />} />
                    <Route path="/awards/player-of-the-month" element={<AwardSpotlightPage type="player" />} />
                    <Route path="/teams" element={<Teams />} />
                    <Route path="/teams/:id" element={<TeamProfile />} />
                    <Route path="/teams/new" element={<AdminRoute><TeamEditor /></AdminRoute>} />
                    <Route path="/teams/:id/edit" element={<PrivateRoute><TeamEditor /></PrivateRoute>} />
                    <Route path="/transfers" element={<Transfers />} />
                    <Route path="/transfers/log" element={<TransferLog />} />
                    <Route path="/transfers/lft" element={<LftBoard />} />
                    <Route path="/transfers/lfp" element={<LfpBoard />} />
                    <Route path="/admin" element={<AdminRoute><Admin /></AdminRoute>} />
                    <Route path="*" element={<NotFoundPage />} />
                </Routes>
            </Suspense>
        </BrowserRouter>
    );
}

function RouteLoading() {
    return (
        <div style={{
            minHeight: "100vh",
            display: "grid",
            placeItems: "center",
            background: "#060a06",
            color: "#dce6de",
            fontSize: "14px",
            letterSpacing: "0.08em",
            textTransform: "uppercase",
        }}>
            Loading
        </div>
    );
}
