import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AlertCircle, Check, Radar, Search, X } from "lucide-react";
import PageHeader from "../ui/PageHeader";
import StatusTag from "../ui/StatusTag";

const STEPS = ["Complaint Filed", "Under Review", "Investigation", "Resolution Provided"];

function formatDateTime(value) {
  return new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}

// Where the grievance is, as a four-step tracker (two steps when rejected).
export function Tracker({ grievance }) {
  const rejected = grievance.currentStatus === "Rejected";
  const steps = rejected ? ["Complaint Filed", "Rejected"] : STEPS;
  const reached = rejected ? 1 : Math.max(0, STEPS.indexOf(grievance.currentStatus));
  const finished = rejected || grievance.currentStatus === "Resolution Provided";
  return (
    <ol className={`mt-6 grid gap-2 ${rejected ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-4"}`} aria-label="Progress">
      {steps.map((step, index) => {
        const done = index < reached || (finished && index === reached);
        const current = index === reached && !finished;
        const bar = rejected && index === 1 ? "bg-bad" : done ? "bg-peacock" : current ? "bg-marigold" : "bg-line";
        return (
          <li key={step}>
            <span aria-hidden className={`block h-2 rounded-full ${bar}`} />
            <span className={`mt-2.5 flex items-center gap-1.5 ${done || current ? "font-semibold" : "text-sub"}`} style={{ fontSize: "0.88rem" }}>
              {done && (rejected && index === 1 ? <X size={14} className="text-bad" aria-hidden /> : <Check size={14} className="text-peacock" aria-hidden />)}
              {step}{current && <span className="sr-only"> (current step)</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export default function Status() {
  const [searchParams] = useSearchParams();
  const [code, setCode] = useState(searchParams.get("code") || "");
  const [grievance, setGrievance] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  const lookUp = useCallback(async (value) => {
    const wanted = value.trim().toUpperCase();
    if (!wanted) return;
    setError(null);
    setLoading(true);
    try {
      const response = await fetch(`/api/local/grievance/grievanceCode/${encodeURIComponent(wanted)}`, { credentials: "include" });
      if (!response.ok) throw new Error();
      setGrievance(await response.json());
    } catch {
      setGrievance(null);
      setError(`No grievance has the registration number ${wanted}. Check it against your confirmation and try again.`);
    } finally {
      setLoading(false);
    }
  }, []);

  // A number passed in the link is looked up straight away.
  const initial = searchParams.get("code");
  useEffect(() => { if (initial) { setCode(initial); lookUp(initial); } }, [initial, lookUp]);

  return (
    <div className="max-w-3xl">
      <PageHeader icon={Radar} title="Track a grievance" lede="Enter the registration number to see where it is. No login needed." />

      <form className="card flex flex-col gap-3 p-3 sm:flex-row" onSubmit={(event) => { event.preventDefault(); lookUp(code); }}>
        <label htmlFor="grievance-code" className="sr-only">Registration number</label>
        <div className="relative flex-1">
          <Search size={18} aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-sub" />
          <input id="grievance-code" className="field nums border-transparent pl-10 shadow-none focus:border-peacock" value={code}
            onChange={(event) => setCode(event.target.value)} placeholder="Registration number, e.g. GRV-1796491709257-947A4810"
            autoComplete="off" spellCheck={false} required />
        </div>
        <button type="submit" className="btn btn-primary px-6" disabled={loading}>{loading ? "Looking up…" : "Track"}</button>
      </form>

      {error && <p role="alert" className="alert alert-error mt-5"><AlertCircle size={18} className="mt-0.5 flex-none text-bad" aria-hidden />{error}</p>}

      {grievance && (
        <section className="card mt-6 p-6 sm:p-7" aria-label="Grievance status">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-sub" style={{ fontSize: "0.82rem" }}>Registration number</p>
              <p className="nums text-xl font-bold tracking-tight">{grievance.grievanceCode}</p>
            </div>
            <StatusTag status={grievance.currentStatus} />
          </div>
          <Tracker grievance={grievance} />
          <dl className="mt-7 grid gap-x-8 gap-y-4 border-t border-line pt-6 sm:grid-cols-2" style={{ fontSize: "0.94rem" }}>
            <div><dt className="text-sub">Department</dt><dd className="font-semibold">{grievance.department}</dd></div>
            {grievance.category && (
              <div><dt className="text-sub">Problem</dt><dd className="font-semibold">{grievance.category}{grievance.subcategory ? ` › ${grievance.subcategory}` : ""}</dd></div>
            )}
            <div><dt className="text-sub">Filed</dt><dd>{formatDateTime(grievance.createdAt)}</dd></div>
            <div><dt className="text-sub">Last updated</dt><dd>{formatDateTime(grievance.updatedAt)}</dd></div>
          </dl>
        </section>
      )}
    </div>
  );
}
