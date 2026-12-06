import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Mic, Paperclip } from "lucide-react";
import useVoice from "../utilities/useVoice";
import { fileTypes, uploadFiles } from "../utilities/uploads";
import { callLocalAI } from "../utilities/local-ai";
import { useSession } from "../app/session";

// "Describe your problem once": the citizen types, speaks (Hindi) or attaches
// photos and PDFs; AI prepares a draft that they check and edit before filing.

const FACT_LABELS = { referenceNumbers: "Reference numbers", amounts: "Amounts", places: "Places", dates: "Dates" };
const MAX_DESCRIPTION = 5000;
const MAX_REMARKS = 1000;

export function Review({ draft, onBack }) {
  const [form, setForm] = useState(draft);
  const [answers, setAnswers] = useState({});
  const [departments, setDepartments] = useState([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    fetch("/api/local/departments")
      .then((response) => response.json())
      .then((data) => { if (active) setDepartments(data); })
      .catch(() => { if (active) setError("The department list could not be loaded. Reload the page."); });
    return () => { active = false; };
  }, []);

  const categories = departments.find((d) => d.name === form.department)?.categories || {};

  // Changing the department or category clears the choices below it.
  function change(key, value) {
    setForm((previous) => ({
      ...previous,
      [key]: value,
      ...(key === "department" ? { category: "", subcategory: "" } : {}),
      ...(key === "category" ? { subcategory: "" } : {}),
    }));
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      // Answers to the follow-up questions travel as remarks for the officer.
      const remarks = draft.followUps
        .flatMap((question, i) => (answers[i]?.trim() ? [`${question} ${answers[i].trim()}`] : []))
        .join("\n");
      if (remarks.length > MAX_REMARKS) throw new Error("Keep the follow-up answers under 1,000 characters in total.");
      const { department, category, subcategory, description, draftId, attachments } = form;
      const response = await fetch("/api/local/grievance", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ department, category, subcategory, description, draftId, attachments, remarks }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || result.message);
      navigate(`/track?code=${encodeURIComponent(result.grievanceCode)}`);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  const routing = [
    ["department", "Department", departments.map((d) => d.name)],
    ["category", "Category", Object.keys(categories)],
    ["subcategory", "Subcategory", categories[form.category] || []],
  ];
  const facts = Object.entries(draft.facts || {}).filter(([, values]) => values?.length);

  return (
    <form onSubmit={submit} className="card mb-6 space-y-4 p-5 sm:p-7">
      <div>
        <h2 className="text-xl font-bold">Check before filing</h2>
        <p className="mt-1 text-sub">AI prepared this from your description. Change anything that is wrong, then submit.</p>
      </div>
      <p className="alert alert-info">{draft.reason}</p>

      <div className="grid gap-3 md:grid-cols-3">
        {routing.map(([key, label, values]) => (
          <div key={key} className="min-w-0">
            <label htmlFor={`review-${key}`} className="label">{label}</label>
            <select id={`review-${key}`} required className="field" value={form[key]} onChange={(e) => change(key, e.target.value)}>
              <option value="">Choose one</option>
              {values.map((value) => <option key={value}>{value}</option>)}
            </select>
          </div>
        ))}
      </div>

      <div>
        <label htmlFor="review-description" className="label">Description</label>
        <textarea id="review-description" required className="field" rows={5} maxLength={MAX_DESCRIPTION}
          value={form.description} onChange={(e) => change("description", e.target.value)} />
      </div>

      {facts.length > 0 && (
        <div className="rounded-xl bg-canvas p-4">
          <p className="font-semibold">What AI picked out</p>
          <dl className="mt-2 grid gap-x-6 gap-y-2 sm:grid-cols-2">
            {facts.map(([key, values]) => (
              <div key={key}>
                <dt className="text-sub" style={{ fontSize: "0.85rem" }}>{FACT_LABELS[key] || key}</dt>
                <dd className="nums font-medium [overflow-wrap:anywhere]">{values.join(", ")}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}

      {draft.fileLabels?.length > 0 && (
        <p className="text-sub"><span className="font-semibold text-text">Attached:</span> {draft.fileLabels.join(", ")}</p>
      )}

      {draft.followUps.length > 0 && <p className="font-semibold">A few details would help the officer (optional)</p>}
      {draft.followUps.map((question, i) => (
        <div key={i}>
          <label htmlFor={`follow-up-${i}`} className="label font-normal">{question}</label>
          <input id={`follow-up-${i}`} className="field" value={answers[i] || ""} maxLength={450}
            onChange={(e) => setAnswers({ ...answers, [i]: e.target.value })} />
        </div>
      ))}

      {error && <p className="alert alert-error" role="alert">{error}</p>}
      <div className="flex gap-3">
        <button type="button" className="btn btn-outline" onClick={onBack}>Back</button>
        <button className="btn btn-primary" disabled={busy || !departments.length}>{busy ? "Filing…" : "Submit grievance"}</button>
      </div>
    </form>
  );
}

export default function Intake() {
  const { user } = useSession();
  const location = useLocation();
  // A draft can also arrive from the assistant's "Review and file" card.
  const [draft, setDraft] = useState(location.state?.draft);
  const [description, setDescription] = useState("");
  const [files, setFiles] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const { isRecording, handleVoiceInput } = useVoice({
    loading,
    setLoading,
    setError,
    onText: (text) => setDescription((previous) => `${previous} ${text}`.trim().slice(0, MAX_DESCRIPTION)),
  });

  async function prepare() {
    setError("");
    setLoading(true);
    try {
      const attachments = await uploadFiles(files);
      setDraft(await callLocalAI("intake", JSON.stringify({ description, attachments }), "application/json"));
    } catch (failure) {
      setError(failure.message);
    } finally {
      setLoading(false);
    }
  }

  if (draft) return <Review draft={draft} onBack={() => setDraft(null)} />;

  return (
    <section className="card mb-8 space-y-4 p-5 sm:p-7">
      <div>
        <label className="text-xl font-bold" htmlFor="intake-description">Describe your problem once</label>
        <p className="mt-1 text-sub">
          AI picks the department and category, pulls out reference numbers and dates, and lets you check everything before filing.
          Or choose a department below.
        </p>
      </div>
      <textarea id="intake-description" className="field" rows={4} maxLength={MAX_DESCRIPTION} value={description}
        onChange={(e) => setDescription(e.target.value)} placeholder="What happened, and when?" />
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn btn-outline" disabled={loading || !user} onClick={handleVoiceInput}>
          <Mic size={16} aria-hidden />{isRecording ? "Finish recording" : "Speak in Hindi"}
        </button>
        <label className="btn btn-outline cursor-pointer">
          <Paperclip size={16} aria-hidden />Add photos or PDFs
          <input type="file" className="sr-only" multiple accept={fileTypes} onChange={(e) => setFiles(Array.from(e.target.files))} />
        </label>
        <span className="hint">{files.length ? files.map((file) => file.name).join(", ") : "Up to three files"}</span>
      </div>
      {error && <p role="alert" className="alert alert-error">{error}</p>}
      {user ? (
        <button type="button" className="btn btn-primary" onClick={prepare}
          disabled={loading || isRecording || (!description.trim() && !files.length)}>
          {loading ? "Preparing…" : "Prepare grievance"}
        </button>
      ) : (
        <Link to="/login" className="btn btn-primary">Log in to prepare a grievance</Link>
      )}
    </section>
  );
}
