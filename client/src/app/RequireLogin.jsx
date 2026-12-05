import { Link } from "react-router-dom";
import { Lock } from "lucide-react";
import { useSession } from "./session";

// Account pages need a login; say so in place instead of bouncing the visitor.
export default function RequireLogin({ what = "see this page", children }) {
  const { user } = useSession();
  if (user === undefined) return <p className="text-sub">Checking your session…</p>;
  if (user) return children;
  return (
    <div className="card mx-auto max-w-lg p-8 text-center">
      <span className="eyebrow-icon mx-auto bg-peacock-wash text-peacock-dark"><Lock size={20} aria-hidden /></span>
      <h1 className="mt-4 text-2xl font-bold">Log in to {what}</h1>
      <p className="mt-2 text-sub">Your account keeps every grievance you file and the assistant&apos;s answers in one place.</p>
      <div className="mt-6 flex justify-center gap-3">
        <Link to="/login" className="btn btn-primary">Log in</Link>
        <Link to="/signup" className="btn btn-outline">Create an account</Link>
      </div>
    </div>
  );
}
