import { useCallback, useEffect, useState } from "react";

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
    <section className="mb-6 p-4 rounded-xl bg-green-50 border border-green-200" aria-label="AI summary">
      <h3 className="text-sm font-semibold uppercase tracking-wide text-green-800 mb-1">AI summary</h3>
      {state === "loading" && <p className="text-gray-500">Summarising…</p>}
      {state === "ready" && <p className="text-gray-800 leading-7">{summary}</p>}
      {state === "spam" && (
        <p className="text-gray-600">
          Not summarised because this grievance is flagged as possible spam.{" "}
          <button type="button" onClick={() => load(true)} className="text-green-800 font-semibold underline cursor-pointer">
            Summarise anyway
          </button>
        </p>
      )}
      {state === "error" && (
        <p className="text-red-600">
          {error}{" "}
          <button type="button" onClick={() => load()} className="text-green-800 font-semibold underline cursor-pointer">
            Try again
          </button>
        </p>
      )}
    </section>
  );
};

export default GrievanceSummary;
