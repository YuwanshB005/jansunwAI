import { useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { useSession } from "../app/session";
import { clearChat } from "../utilities/chat-storage";

// One click into the shared demo citizen, which has sample grievances,
// conversations with officers and resolved cases.
export default function DemoButton({ className = "btn btn-outline w-full", children = "Explore with the demo account" }) {
  const { refresh } = useSession();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function start() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/local/user/demo", { method: "POST", credentials: "include" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.message || "The demo is unavailable right now.");
      clearChat();
      await refresh();
      toast.success("You are in the demo account.");
      navigate("/account");
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className={className} onClick={start} disabled={busy}>{busy ? "Opening the demo…" : children}</button>
      {error && <p role="alert" className="alert alert-error mt-3">{error}</p>}
    </>
  );
}
