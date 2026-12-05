import { Suspense, lazy, useEffect, useState } from "react";
import { BrowserRouter as Router, Route, Routes, Navigate, useNavigate } from "react-router-dom";
import Sidebar from "./components/Sidebar";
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
        <div className="flex h-screen bg-gray-100">
            <Sidebar staff={staff} />
            <div className="flex-1 flex flex-col overflow-y-auto">
                <Header staff={staff} />
                <div className="p-6">
                    <Suspense fallback={<p className="text-center text-gray-500">Loading…</p>}>{children}</Suspense>
                </div>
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
