import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertCircle } from "lucide-react";
import toast from "react-hot-toast";
import AuthLayout from "../app/AuthLayout";
import DemoButton from "../ui/DemoButton";
import { useSession } from "../app/session";
import { clearChat } from "../utilities/chat-storage";

export default function LoginForm() {
  const navigate = useNavigate();
  const { refresh } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(false);

  async function handleLogin(event) {
    event.preventDefault();
    setStatus(null);
    setBusy(true);
    try {
      const response = await fetch("/api/local/user/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
        credentials: "include",
      });
      // The server sets the session in an HttpOnly cookie.
      if (response.status === 200) {
        clearChat();
        await refresh();
        toast.success("You are logged in.");
        navigate("/account");
        return;
      }
      const result = await response.json().catch(() => ({}));
      setStatus(result.message || "Log in failed. Check your email and password.");
    } catch {
      setStatus("Could not reach the server. Try again in a moment.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout title="Log in" lede="Welcome back. Use the email and password you signed up with."
      footer={<>New to Jansunwai? <Link to="/signup" className="font-semibold">Create an account</Link></>}>
      {status && <p role="alert" className="alert alert-error mb-6"><AlertCircle size={18} className="mt-0.5 flex-none text-bad" aria-hidden />{status}</p>}
      <form className="space-y-5" onSubmit={handleLogin} noValidate>
        <div>
          <label htmlFor="email" className="label">Email address</label>
          <input id="email" name="email" type="email" autoComplete="email" className="field" required
            value={email} onChange={(event) => setEmail(event.target.value)} />
        </div>
        <div>
          <label htmlFor="password" className="label">Password</label>
          <input id="password" name="password" type="password" autoComplete="current-password" className="field" required
            value={password} onChange={(event) => setPassword(event.target.value)} />
        </div>
        <button type="submit" className="btn btn-primary w-full py-3" disabled={busy}>{busy ? "Logging in…" : "Log in"}</button>
      </form>
      <div className="my-6 flex items-center gap-3 text-sub" style={{ fontSize: "0.85rem" }}>
        <span className="h-px flex-1 bg-line" /> or <span className="h-px flex-1 bg-line" />
      </div>
      <DemoButton />
      <p className="mt-2 text-center text-sub" style={{ fontSize: "0.82rem" }}>A shared account with sample grievances. No sign-up needed.</p>
    </AuthLayout>
  );
}
