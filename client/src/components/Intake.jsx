import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Mic, Paperclip } from "lucide-react";
import useVoice from "../utilities/useVoice";
import { fileTypes, uploadFiles } from "../utilities/uploads";
import { callLocalAI } from "../utilities/local-ai";
import { useSession } from "../app/session";

const FACT_LABELS = { referenceNumbers: "Reference numbers", amounts: "Amounts", places: "Places", dates: "Dates" };

export function Review({ draft, onBack }) {
  const [form, setForm] = useState(draft);
  const [answers, setAnswers] = useState({});
  const [departments, setDepartments] = useState([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  useEffect(() => {
    let active = true;
    fetch("/api/local/departments").then(r => r.json()).then(d => { if (active) setDepartments(d); })
      .catch(() => { if (active) setError("Could not load departments."); });
    return () => { active = false; };
  }, []);
  const categories = departments.find(d => d.name === form.department)?.categories || {};
  function change(key, value) {
    setForm(previous => ({ ...previous, [key]: value, ...(key === "department" ? { category: "", subcategory: "" }
      : key === "category" ? { subcategory: "" } : {}) }));
  }
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const remarks = draft.followUps.flatMap((q,i) => answers[i]?.trim() ? [q + " " + answers[i].trim()] : []).join("\n");
      if (remarks.length > 1000) throw new Error("Keep the follow-up answers under 1,000 characters in total.");
      const { department, category, subcategory, description, draftId, attachments } = form;
      const r = await fetch("/api/local/grievance", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ department, category, subcategory, description, draftId, attachments, remarks }) });
      const result = await r.json();
      if (!r.ok) throw new Error(result.error || result.message);
      navigate("/track?code=" + encodeURIComponent(result.grievanceCode));
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  return <form onSubmit={submit} className="card mb-6 space-y-4 p-5 sm:p-7">
    <div>
      <h2 className="text-xl font-bold">Check before filing</h2>
      <p className="mt-1 text-sub">AI prepared this from your description. Change anything that is wrong, then submit.</p>
    </div>
    <p className="alert alert-info">{draft.reason}</p>
    <div className="grid gap-3 md:grid-cols-3">{[
      ["department","Department",departments.map(d => d.name)], ["category","Category",Object.keys(categories)],
      ["subcategory","Subcategory",categories[form.category] || []],
    ].map(([key,label,values]) => <label className="label min-w-0" key={key}>{label}
      <select required className="field" value={form[key]} onChange={e => change(key,e.target.value)}>
        <option value="">Choose one</option>{values.map(v => <option key={v}>{v}</option>)}
      </select></label>)}</div>
    <label className="label">Description<textarea required className="field" rows={5} maxLength={5000}
      value={form.description} onChange={e => change("description",e.target.value)} /></label>
    {Object.values(draft.facts || {}).some((v) => v?.length) && (
      <div className="rounded-xl bg-canvas p-4">
        <p className="font-semibold">What AI picked out</p>
        <dl className="mt-2 grid gap-x-6 gap-y-2 sm:grid-cols-2">
          {Object.entries(draft.facts).filter(([, v]) => v?.length).map(([key, v]) => (
            <div key={key}>
              <dt className="text-sub" style={{ fontSize: "0.85rem" }}>{FACT_LABELS[key] || key}</dt>
              <dd className="nums font-medium [overflow-wrap:anywhere]">{v.join(", ")}</dd>
            </div>
          ))}
        </dl>
      </div>
    )}
    {draft.fileLabels?.length > 0 && (
      <p className="text-sub"><span className="font-semibold text-text">Attached:</span> {draft.fileLabels.join(", ")}</p>
    )}
    {draft.followUps.length > 0 && <p className="font-semibold">A few details would help the officer (optional)</p>}
    {draft.followUps.map((q,i) => <label className="label font-normal" key={i}>{q}
      <input className="field" value={answers[i] || ""} maxLength={450} onChange={e => setAnswers({ ...answers, [i]: e.target.value })} /></label>)}
    {error && <p className="alert alert-error" role="alert">{error}</p>}
    <div className="flex gap-3"><button type="button" className="btn btn-outline" onClick={onBack}>Back</button>
      <button className="btn btn-primary" disabled={busy || !departments.length}>{busy ? "Filing…" : "Submit grievance"}</button></div>
  </form>;
}

export default function Intake() {
  const { user } = useSession();
  const location = useLocation();
  const [draft,setDraft] = useState(location.state?.draft);
  const [description,setDescription] = useState("");
  const [files,setFiles] = useState([]);
  const [error,setError] = useState("");
  const [loading,setLoading] = useState(false);
  const { isRecording,handleVoiceInput } = useVoice({ loading,setLoading,setError,
    onText: text => setDescription(prev => (prev+" "+text).trim().slice(0,5000)) });
  async function prepare() {
    setError(""); setLoading(true);
    try {
      const attachments = await uploadFiles(files);
      setDraft(await callLocalAI("intake",JSON.stringify({ description,attachments }),"application/json"));
    } catch(e) { setError(e.message); } finally { setLoading(false); }
  }
  if (draft) return <Review draft={draft} onBack={() => setDraft(null)} />;
  return <section className="card mb-8 space-y-4 p-5 sm:p-7">
    <div>
      <label className="text-xl font-bold" htmlFor="intake-description">Describe your problem once</label>
      <p className="mt-1 text-sub">AI picks the department and category, pulls out reference numbers and dates, and lets you check everything before filing. Or choose a department below.</p>
    </div>
    <textarea id="intake-description" className="field" rows={4} maxLength={5000} value={description}
      onChange={e=>setDescription(e.target.value)} placeholder="What happened, and when?" />
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className="btn btn-outline" disabled={loading || !user} onClick={handleVoiceInput}>
        <Mic size={16} />{isRecording ? "Finish recording" : "Speak in Hindi"}</button>
      <label className="btn btn-outline cursor-pointer"><Paperclip size={16} />Add photos or PDFs
        <input type="file" className="sr-only" multiple accept={fileTypes} onChange={e=>setFiles(Array.from(e.target.files))} /></label>
      <span className="hint">{files.length ? files.map(f=>f.name).join(", ") : "Up to three files"}</span>
    </div>
    {error && <p role="alert" className="alert alert-error">{error}</p>}
    {user ? <button type="button" className="btn btn-primary" disabled={loading || isRecording || (!description.trim() && !files.length)}
      onClick={prepare}>{loading ? "Preparing…" : "Prepare grievance"}</button>
      : <Link to="/login" className="btn btn-primary">Log in to prepare a grievance</Link>}
  </section>;
}
