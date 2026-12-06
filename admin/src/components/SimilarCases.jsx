import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Layers } from "lucide-react";
import StatusTag from "../ui/StatusTag";

// Grievances in this department that read like this one, and how resolved
// ones were solved.
export default function SimilarCases({ code }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setRows(null);
    setError("");
    fetch(`/api/local/grievance/conversation/staff/${encodeURIComponent(code)}/similar`, { credentials: "include" })
      .then((response) => { if (!response.ok) throw new Error(); return response.json(); })
      .then((data) => { if (active) setRows(data); })
      .catch(() => { if (active) setError("Similar cases are unavailable right now."); });
    return () => { active = false; };
  }, [code]);

  return (
    <section className="card overflow-hidden" aria-labelledby="similar-cases">
      <h2 id="similar-cases" className="flex items-center gap-2 border-b border-line px-6 py-4 font-bold">
        <Layers size={18} className="text-peacock-dark" aria-hidden /> Similar cases
      </h2>
      <div className="divide-y divide-line">
        {error && <p className="px-6 py-4 text-sub">{error}</p>}
        {!error && rows === null && <p className="px-6 py-4 text-sub">Looking for similar cases…</p>}
        {!error && rows?.length === 0 && <p className="px-6 py-4 text-sub">No similar cases in this department yet.</p>}
        {rows?.map((row) => (
          <article key={row.grievanceCode} className="px-6 py-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Link to={`/grievance/${row.grievanceCode}`} className="nums font-semibold">{row.grievanceCode}</Link>
              <StatusTag status={row.currentStatus} />
            </div>
            {row.category && <p className="mt-1 font-medium">{row.category}</p>}
            {row.description && <p className="mt-1 line-clamp-2 text-sub [overflow-wrap:anywhere]">{row.description}</p>}
            {row.steps?.length > 0 && (
              <div className="mt-3 rounded-lg bg-ok-wash/60 p-3">
                <p className="font-semibold text-ok" style={{ fontSize: "0.88rem" }}>How it was resolved</p>
                <ol className="mt-1 list-decimal space-y-0.5 pl-5" style={{ fontSize: "0.92rem" }}>
                  {row.steps.map((step, index) => <li key={index}>{step}</li>)}
                </ol>
              </div>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}
