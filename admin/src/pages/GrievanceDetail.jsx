import { useState, useEffect } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { FileText } from "lucide-react";
import GrievanceAssistant from "../components/GrievanceAssistant";
import SimilarCases from "../components/SimilarCases";
import GrievanceSummary from "../components/GrievanceSummary";
import StatusTag from "../ui/StatusTag";

import Conversation from "../../../shared/Conversation";
import Sources from "../ui/Sources";

const STAGES = ["Complaint Filed", "Under Review", "Investigation", "Resolution Provided", "Rejected"];

function formatDateTime(value) {
    return new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}

function describeChange(entry) {
    const parts = [];
    if (entry.status) parts.push(entry.status);
    if (entry.aiResolved !== undefined && entry.aiResolved !== null) {
        parts.push(entry.aiResolved ? "AI assistance marked" : "AI assistance unmarked");
    }
    return parts.join(", ") || "Updated";
}

function Row({ label, children }) {
    return (
        <div className="grid gap-1 border-b border-line py-3 sm:grid-cols-[170px_1fr]">
            <dt className="font-semibold">{label}</dt>
            <dd className="min-w-0 [overflow-wrap:anywhere]">{children}</dd>
        </div>
    );
}

function GrievanceDetail() {
    const { grievanceCode } = useParams();
    const [grievance, setGrievance] = useState(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [tab,setTab] = useState("ai");
    const [notice, setNotice] = useState(null);
    const navigate = useNavigate();

    useEffect(() => {
        let active = true;
        fetch(`/api/local/grievance/grievanceCode/${grievanceCode}`, { credentials: "include" })
            .then((response) => (response.ok ? response.json() : null))
            .then((data) => { if (active) setGrievance(data); })
            .catch(() => {})
            .finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, [grievanceCode]);

    if (loading) return <p className="text-sub">Loading grievance…</p>;

    // Staff of other departments only receive the public status fields.
    if (!grievance || !grievance.complainantEmail) {
        return (
            <div className="alert alert-error max-w-2xl">
                <p className="font-semibold">No grievance found. Please check the reference ID.</p>
                <p className="mt-1">It may belong to another department. <Link to="/clients">Back to grievances</Link></p>
            </div>
        );
    }

    const update = async (changes) => {
        setSaving(true);
        setNotice(null);
        try {
            const response = await fetch(`/api/local/grievance/grievanceCode/${grievanceCode}`, {
                method: "PUT",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(changes),
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok) {
                setNotice({ ok: false, text: result.message || "The grievance could not be updated." });
                return null;
            }
            setGrievance(result);
            return result;
        } catch {
            setNotice({ ok: false, text: "Could not reach the server." });
            return null;
        } finally {
            setSaving(false);
        }
    };

    const attachments = grievance.attachments?.length ? grievance.attachments
        : grievance.fileName ? [{ fileName: grievance.fileName, originalName: "View Uploaded Document" }] : [];

    const toggleAiResolved = () => update({ aiResolved: !grievance.aiResolved });

    const handleStageClick = async (stage) => {
        if (stage === grievance.currentStatus || saving) return;
        if (stage === "Rejected" && !window.confirm("Reject this grievance? The citizen will see it as Rejected.")) return;
        const updated = await update({ currentStatus: stage });
        if (!updated) return;
        setNotice({ ok: true, text: stage === "Resolution Provided" ? "Grievance resolved. Returning to the list…" : `Status changed to ${stage}. Returning to the list…` });
        setTimeout(() => navigate("/clients"), stage === "Resolution Provided" ? 2000 : 1200);
    };

    return (
        <div>
            <nav aria-label="Breadcrumb" className="text-sub">
                <ol className="flex flex-wrap gap-2">
                    <li><Link to="/clients">Grievances</Link></li>
                    <li aria-hidden>›</li>
                    <li aria-current="page" className="tabular-nums">{grievance.grievanceCode}</li>
                </ol>
            </nav>

            <div className="mt-3 mb-6 flex flex-wrap items-center gap-3">
                <h1 className="text-[1.9rem] font-extrabold tabular-nums">{grievance.grievanceCode}</h1>
                <StatusTag status={grievance.currentStatus} />
            </div>

            {notice && <p role="status" className={`alert mb-6 ${notice.ok ? "alert-success" : "alert-error"}`}>{notice.text}</p>}

            {grievance.isSpam && (
                <div className="alert mb-6 border-warn bg-warn-wash">
                    <p><strong>Possible spam:</strong> {(grievance.spamReasons || []).join(", ") || "flagged by the spam check"}.</p>
                    <p className="mt-1">Review it before acting; reject it if it is not a genuine grievance.</p>
                </div>
            )}

            <GrievanceSummary grievanceCode={grievance.grievanceCode} initialSummary={grievance.aiSummary} />

            <div className="grid gap-8 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
                <div className="space-y-8">
                    <section className="card p-6" aria-labelledby="case-file">
                        <h2 id="case-file" className="border-b border-line pb-3 text-lg font-bold">Case file</h2>
                        <dl>
                            <Row label="Complainant">{grievance.complainantName}</Row>
                            <Row label="Email"><a href={`mailto:${grievance.complainantEmail}`}>{grievance.complainantEmail}</a></Row>
                            <Row label="Filed">{formatDateTime(grievance.createdAt)}</Row>
                            {grievance.category && (
                                <Row label="Category">{grievance.category}{grievance.subcategory ? ` › ${grievance.subcategory}` : ""}</Row>
                            )}
                            <Row label="Description"><p className="whitespace-pre-wrap">{grievance.description}</p></Row>
                            {grievance.remarks && <Row label="Remarks">{grievance.remarks}</Row>}
                            {grievance.urgency && <Row label="Urgency">{[grievance.urgency, grievance.urgencyReason].filter(Boolean).join(" · ")}</Row>}
                            {grievance.originalDescription && <Row label="Original description">{grievance.originalDescription}</Row>}
                            <Row label="Document">
                                {attachments.map(file => (
                                    <div key={file.fileName} className="mb-2"><a className="flex items-center gap-2" target="_blank" rel="noreferrer"
                                        href={`/api/local/file/${encodeURIComponent(file.fileName)}`}>
                                        {file.kind?.startsWith("image/") ? <img className="h-16 w-20 rounded object-cover" alt="" src={`/api/local/file/${encodeURIComponent(file.fileName)}`} /> : <FileText size={18} aria-hidden />} {file.originalName}
                                    </a>{file.extracted && <p className="mt-1 text-sm text-sub"><strong>What AI read from this photo</strong> · {file.extracted}</p>}</div>
                                ))}
                                {!attachments.length && <span className="text-sub">No document uploaded</span>}
                            </Row>
                            <Row label="AI assistance">
                                <label className="inline-flex cursor-pointer items-center gap-2">
                                    <input type="checkbox" checked={Boolean(grievance.aiResolved)} disabled={saving}
                                        className="h-5 w-5 accent-[#0d7f86]" onChange={toggleAiResolved} />
                                    AI assistance used to handle this grievance
                                </label>
                            </Row>
                        </dl>
                    </section>

                    <SimilarCases code={grievance.grievanceCode} />
                    <section className="card p-6" aria-labelledby="progress">
                        <h2 id="progress" className="border-b border-line pb-3 text-lg font-bold">Progress</h2>
                        <p className="mt-3 text-sub">Set the status. The citizen sees each change in their account.</p>
                        <div role="group" aria-label="Status" className="mt-4 flex flex-wrap gap-2">
                            {STAGES.map((stage) => {
                                const current = grievance.currentStatus === stage;
                                const reject = stage === "Rejected";
                                return (
                                    <button key={stage} type="button" onClick={() => handleStageClick(stage)} disabled={saving}
                                        aria-pressed={current}
                                        className={`btn py-2 ${current
                                            ? (reject ? "bg-bad text-white" : "bg-peacock text-white")
                                            : (reject ? "btn-danger" : "btn-outline")}`}>
                                        {stage}
                                    </button>
                                );
                            })}
                        </div>

                        {grievance.statusHistory?.length > 0 && (
                            <>
                                <h3 className="mt-7 font-bold">History, newest first</h3>
                                <ol className="mt-3">
                                    {grievance.statusHistory.slice().reverse().map((entry, index, list) => (
                                        <li key={index} className="relative flex gap-4 pb-4 last:pb-0">
                                            {index < list.length - 1 && <span aria-hidden className="absolute top-4 left-[5px] h-full w-0.5 bg-rule" />}
                                            <span aria-hidden className={`relative mt-1.5 h-3 w-3 flex-none rounded-full ${index === 0 ? "bg-peacock" : "bg-night-soft/50"}`} />
                                            <div>
                                                <span className="font-semibold">{describeChange(entry)}</span>
                                                <span className="block text-sub" style={{ fontSize: "0.9rem" }}>
                                                    {entry.byName ? `by ${entry.byName}, ` : ""}{formatDateTime(entry.at)}
                                                </span>
                                            </div>
                                        </li>
                                    ))}
                                </ol>
                            </>
                        )}
                    </section>
                </div>

                <div className="xl:sticky xl:top-6 xl:self-start">
                    <div className="mb-3 flex gap-2" role="tablist" aria-label="Case conversations">
                      {[["conversation","Citizen conversation"],["ai","Ask AI"]].map(([key,label])=><button key={key} role="tab"
                        aria-selected={tab===key} className={tab===key?"btn btn-primary":"btn btn-outline"} onClick={()=>setTab(key)}>{label}</button>)}
                    </div>
                    {tab==="ai" ? <GrievanceAssistant grievance={grievance} /> : <Conversation officer code={grievanceCode}
                      Sources={Sources} onUpdate={action=>{if(action==="guidance")setGrievance(g=>({...g,currentStatus:"Resolution Provided"}));}}/>}
                </div>
            </div>
        </div>
    );
}

export default GrievanceDetail;
