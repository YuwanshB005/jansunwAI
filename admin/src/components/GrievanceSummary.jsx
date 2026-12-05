import { useCallback, useEffect, useState } from "react";
import { Sparkles } from "lucide-react";

// The AI summary at the top of a grievance. The server makes it the first
// time and stores it; possible spam is summarised only on request.
const GrievanceSummary = ({ grievanceCode, initialSummary }) => {
  const [summary, setSummary] = useState(initialSummary || null);
  const [state, setState] = useState(initialSummary ? "ready" : "loading");
  const [error, setError] = useState("");

  const load = useCallback(async (includeSpam = false) => {
    setState("loading");
    setError("");
    try {
      const response = await fetch(`/api/analyzer/grievance/${encodeURIComponent(grievanceCode)}/summary`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(includeSpam ? { includeSpam: true } : {}),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.message || "The summary could not be made.");
      setSummary(result.summary);
      setState(result.skipped === "spam" ? "spam" : "ready");
    } catch (failure) {
      setError(failure.message === "Failed to fetch" ? "Could not reach the server." : failure.message);
      setState("error");
    }
  }, [grievanceCode]);

  useEffect(() => {
    if (!initialSummary) load();
  }, [initialSummary, load]);

  return (
    <section className="card relative mb-6 overflow-hidden px-6 py-5 pl-7" aria-label="AI summary"><span aria-hidden className="absolute inset-y-0 left-0 w-1 bg-peacock" />
      <h2 className="flex items-center gap-2 font-bold text-peacock-dark"><Sparkles size={18} aria-hidden /> AI summary</h2>
      {state === "loading" && <p className="mt-2 text-sub">Summarising…</p>}
      {state === "ready" && (
        <>
          <p className="mt-2 max-w-4xl text-lg leading-relaxed">{summary}</p>
          <p className="mt-2 text-sub" style={{ fontSize: "0.88rem" }}>Written by AI from the grievance and its document. Check the case file before acting.</p>
        </>
      )}
      {state === "spam" && (
        <p className="mt-2 text-sub">
          Not summarised because this grievance is flagged as possible spam.{" "}
          <button type="button" onClick={() => load(true)} className="cursor-pointer font-semibold text-peacock-dark underline">
            Summarise anyway
          </button>
        </p>
      )}
      {state === "error" && (
        <p className="mt-2 text-bad">
          {error}{" "}
          <button type="button" onClick={() => load()} className="cursor-pointer font-semibold text-peacock-dark underline">
            Try again
          </button>
        </p>
      )}
    </section>
  );
};

export default GrievanceSummary;
