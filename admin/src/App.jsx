import { Suspense, lazy, useCallback, useEffect, useState } from "react";
import { BrowserRouter as Router, Route, Routes, Navigate, useNavigate } from "react-router-dom";
import Sidebar, { CloseButton } from "./components/Sidebar";
import Header from "./components/Header";
import Clients from "./pages/Clients";
import Login from "./components/login";

// Heavier pages (charts, PDF tools) load only when opened.
const Quotes = lazy(() => import("./pages/Quotes"));
const GrievanceDetail = lazy(() => import("./pages/GrievanceDetail"));
const Staff = lazy(() => import("./pages/Staff"));
const Messages = lazy(() => import("./pages/Messages"));
const AskAI = lazy(() => import("./pages/AskAI"));

// Dashboard pages render only for a logged-in staff member; anyone else is
// sent to the login page. `adminOnly` pages need an all-departments account.
const Layout = ({ children, adminOnly = false }) => {
    const navigate = useNavigate();
    const [staff, setStaff] = useState(null);
    const [drawerOpen, setDrawerOpen] = useState(false);
    const closeDrawer = useCallback(() => setDrawerOpen(false), []);

    useEffect(() => {
        let active = true;
        fetch("/api/local/staff/me", { credentials: "include" })
            .then((response) => (response.ok ? response.json() : Promise.reject(response)))
            .then((data) => { if (active) setStaff(data); })
            .catch(() => { if (active) navigate("/login", { replace: true }); });
        return () => { active = false; };
    }, [navigate]);

    if (!staff) return null;
    if (adminOnly && !staff.canManageStaff) return <Navigate to="/clients" replace />;

    return (
        <div className="min-h-screen lg:grid lg:grid-cols-[260px_minmax(0,1fr)]">
            <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:font-semibold">
                Skip to main content
            </a>
            <aside className="sticky top-0 hidden h-screen lg:block"><Sidebar staff={staff} /></aside>
            {drawerOpen && (
                <div className="fixed inset-0 z-40 lg:hidden">
                    <div className="absolute inset-0 bg-night/60" onClick={closeDrawer} aria-hidden />
                    <div className="absolute inset-y-0 left-0 w-[86%] max-w-[290px]" role="dialog" aria-modal="true" aria-label="Menu">
                        <Sidebar staff={staff} onNavigate={closeDrawer} />
                        <CloseButton onClick={closeDrawer} />
                    </div>
                </div>
            )}
            <div className="flex min-h-screen min-w-0 flex-col">
                <Header staff={staff} onMenu={() => setDrawerOpen(true)} />
                <main id="main" className="flex-1 px-4 py-8 sm:px-8">
                    <div className="mx-auto w-full max-w-[1240px]">
                        <Suspense fallback={<p className="text-sub">Loading…</p>}>{children}</Suspense>
                    </div>
                </main>
            </div>
        </div>
    );
};

function App() {
    return (
        <Router>
            <Routes>
                <Route path="/" element={<Navigate to="/clients" />} />
                <Route path="/login" element={<Login />} />
                <Route path="/clients" element={<Layout><Clients /></Layout>} />
                <Route path="/quotes" element={<Layout><Quotes /></Layout>} />
                <Route path="/grievance/:grievanceCode" element={<Layout><GrievanceDetail /></Layout>} />
                <Route path="/ask-ai" element={<Layout><AskAI /></Layout>} />
                <Route path="/staff" element={<Layout adminOnly><Staff /></Layout>} />
                <Route path="/messages" element={<Layout adminOnly><Messages /></Layout>} />
                <Route path="*" element={<Navigate to="/clients" replace />} />
            </Routes>
        </Router>
    );
}

export default App;
