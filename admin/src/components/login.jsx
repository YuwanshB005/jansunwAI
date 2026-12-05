import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertCircle, Check } from "lucide-react";
import { clearStaffChats } from "../utilities/chat-storage";
import Logo from "../ui/Logo";

const DEPARTMENTS = [
  ["posts", "Posts"],
  ["telecommunications", "Telecommunications"],
  ["housing_urban", "Housing and Urban Affairs"],
  ["health_welfare", "Health & Family Welfare"],
  ["financial_services", "Financial Services (Banking Division)"],
  ["income_tax", "Central Board of Direct Taxes (Income Tax)"],
  ["labour_employment", "Labour and Employment"],
  ["personnel_training", "Personnel and Training"],
];

const Login = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [department, setDepartment] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  const handleLogin = async (e) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const response = await fetch("/api/local/staff/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email, password, department }),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        setError(result.message || "Log in failed. Check your email, password and department.");
        return;
      }
      clearStaffChats();
      navigate("/clients");
    } catch {
      setError("Could not reach the server. Try again in a moment.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      <section className="on-night relative hidden overflow-hidden bg-night p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div aria-hidden className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage: "linear-gradient(rgba(255,255,255,.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.05) 1px, transparent 1px)",
            backgroundSize: "44px 44px",
            maskImage: "radial-gradient(ellipse at 30% 60%, black 15%, transparent 70%)",
            WebkitMaskImage: "radial-gradient(ellipse at 30% 60%, black 15%, transparent 70%)",
          }} />
        <div aria-hidden className="pointer-events-none absolute -bottom-48 -left-24 h-[520px] w-[520px] rounded-full opacity-60 blur-3xl"
          style={{ background: "radial-gradient(circle, rgba(43,198,198,.35), transparent 65%)" }} />
        <div className="relative flex items-center gap-3"><Logo size={36} /><span className="text-xl font-bold tracking-tight">Jansunwai</span>
          <span className="rounded-full border border-white/15 px-2 py-0.5 text-mute-on-night" style={{ fontSize: "0.75rem" }}>Officers</span></div>
        <div className="relative max-w-md">
          <p className="text-[2.3rem] leading-[1.08] font-bold tracking-[-0.03em]">Every grievance, its documents and its history in one place.</p>
          <ul className="mt-8 space-y-3 text-mute-on-night">
            {["AI summary of every genuine grievance", "Ask AI about one case or the whole department", "Every status change recorded with your name"].map((point) => (
              <li key={point} className="flex items-center gap-3">
                <span className="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-peacock/25 text-peacock-bright"><Check size={14} aria-hidden /></span>
                {point}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-mute-on-night/70" style={{ fontSize: "0.8rem" }}>A demonstration project, not an official government service.</p>
      </section>

      <section className="flex items-center bg-white px-6 py-12 sm:px-12">
        <div className="mx-auto w-full max-w-[420px]">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden"><Logo size={30} /><span className="text-lg font-bold">Jansunwai officers</span></div>
          <h1 className="text-[2rem] font-bold">Officer login</h1>
          <p className="mt-1.5 text-sub">Choose the department you are working in today.</p>
          {error && <p role="alert" className="alert alert-error mt-6"><AlertCircle size={18} className="mt-0.5 flex-none text-bad" aria-hidden />{error}</p>}
          <form onSubmit={handleLogin} className="mt-8 space-y-5">
            <div>
              <label htmlFor="staff-email" className="label">Email address</label>
              <input id="staff-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="field" required autoComplete="username" />
            </div>
            <div>
              <label htmlFor="staff-password" className="label">Password</label>
              <input id="staff-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="field" required autoComplete="current-password" />
            </div>
            <div>
              <label htmlFor="staff-department" className="label">Department</label>
              <select id="staff-department" value={department} onChange={(e) => setDepartment(e.target.value)} className="field" required>
                <option value="">Choose a department</option>
                {DEPARTMENTS.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
              </select>
            </div>
            <button type="submit" disabled={busy} className="btn btn-primary w-full py-3">{busy ? "Logging in…" : "Log in"}</button>
          </form>
        </div>
      </section>
    </div>
  );
};

export default Login;
