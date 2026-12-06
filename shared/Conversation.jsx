import { useCallback, useEffect, useRef, useState } from "react";
import RichText, { plainText } from "./RichText";

// The private conversation between a citizen and the department's officers on
// one grievance. Used by both apps; it imports only React, because this folder
// sits outside either app's node_modules.

async function request(url, body) {
  const response = await fetch(url, {
    credentials: "include",
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || "The conversation is unavailable. Try again in a moment.");
  return data;
}

// Unread message counts per grievance code, refreshed every 30 seconds and
// whenever a conversation is read.
export function useUnread(role, enabled = true) {
  const [counts, setCounts] = useState({});
  useEffect(() => {
    if (!enabled) return undefined;
    let active = true;
    const load = () => request(`/api/local/grievance/conversation/${role}/unread`)
      .then((data) => { if (active) setCounts(data); })
      .catch(() => {});
    load();
    const timer = setInterval(load, 30000);
    window.addEventListener("conversation-read", load);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("conversation-read", load);
    };
  }, [role, enabled]);
  return enabled ? counts : {};
}

function formatTime(value) {
  if (!value) return "";
  return new Date(value).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

// A citizen's ticks on a guidance checklist are remembered in this browser.
function useTicks(messageId) {
  const key = `jansunwai-steps:${messageId}`;
  const [ticks, setTicks] = useState(() => {
    try { return JSON.parse(localStorage.getItem(key)) || []; } catch { return []; }
  });
  const toggle = (index) => setTicks((previous) => {
    const next = previous.includes(index) ? previous.filter((i) => i !== index) : [...previous, index];
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* storage full or blocked */ }
    return next;
  });
  return [ticks, toggle];
}

function Guidance({ message, officer, Sources }) {
  const [ticks, toggle] = useTicks(message._id);
  const steps = message.steps || [];
  return (
    <article className="rounded-xl border border-peacock/30 bg-peacock-wash/60 p-4">
      <p className="font-semibold text-peacock-dark">
        {officer ? "Resolution steps sent" : "Steps to resolve your grievance"}
      </p>
      <p className="text-sub" style={{ fontSize: "0.8rem" }}>
        {message.authorName ? `From ${message.authorName}, ` : ""}{formatTime(message.createdAt)}
      </p>
      <ol className="mt-3 space-y-2">
        {steps.map((step, index) => (
          <li key={index}>
            <label className={`flex items-start gap-3 ${officer ? "" : "cursor-pointer"}`}>
              <input type="checkbox" className="mt-1 h-4 w-4 flex-none accent-[#0d7f86]" disabled={officer}
                checked={ticks.includes(index)} onChange={() => toggle(index)} />
              <span className={ticks.includes(index) ? "text-sub line-through" : ""}>{step}</span>
            </label>
          </li>
        ))}
      </ol>
      {Sources && <Sources sources={message.sources} />}
    </article>
  );
}

function Bubble({ message, mine, officer, Sources }) {
  if (message.kind === "reopen") {
    return (
      <p className="text-center text-sub" style={{ fontSize: "0.85rem" }}>
        {officer ? "The citizen said the steps did not solve it, and the grievance was reopened." : "You reopened the grievance."}{" "}
        {formatTime(message.createdAt)}
      </p>
    );
  }
  const who = mine ? "You" : message.sender === "officer" ? `${message.authorName || "Officer"}, officer` : message.authorName || "Citizen";
  return (
    <div className={`flex ${mine ? "justify-end" : "justify-start"}`}>
      <div className="max-w-[85%]">
        <p className={`mb-1 text-sub ${mine ? "text-right" : ""}`} style={{ fontSize: "0.78rem" }}>
          {who}, {formatTime(message.createdAt)}
        </p>
        <div className={`rounded-2xl px-4 py-2.5 [overflow-wrap:anywhere] ${mine
          ? "rounded-br-md bg-night text-white" : "rounded-bl-md border border-line bg-white"}`}>
          <RichText text={message.body} />
        </div>
        {Sources && <Sources sources={message.sources} />}
      </div>
    </div>
  );
}

export default function Conversation({ code, officer = false, onUpdate, Tracker, Sources }) {
  const url = `/api/local/grievance/conversation/${officer ? "staff" : "citizen"}/${encodeURIComponent(code)}`;
  const [thread, setThread] = useState(null);
  const [body, setBody] = useState("");
  const [sources, setSources] = useState([]);
  const [drafted, setDrafted] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const sequence = useRef(0);
  const endRef = useRef(null);
  const count = thread?.messages?.length || 0;

  // Polling: only the newest request may update the screen.
  const refresh = useCallback(async () => {
    const id = ++sequence.current;
    try {
      const result = await request(url);
      if (id !== sequence.current) return;
      setThread(result);
      setError("");
      window.dispatchEvent(new Event("conversation-read"));
    } catch (failure) {
      if (id === sequence.current) setError(failure.message);
    }
  }, [url]);

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, 8000);
    return () => { sequence.current++; clearInterval(timer); };
  }, [refresh]);

  useEffect(() => { endRef.current?.scrollIntoView?.({ block: "nearest" }); }, [count]);

  async function act(action) {
    setError("");
    setBusy(true);
    try {
      if (action === "suggest") {
        const draft = await request(`${url}/suggest`, {});
        setBody(plainText(draft.answer || ""));
        setSources(draft.sources || []);
        setDrafted(true);
      } else {
        await request(url, { body, action, sources });
        setBody("");
        setSources([]);
        setDrafted(false);
        setResolving(false);
        await refresh();
        onUpdate?.(action);
      }
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  // A drafted message becomes a checklist: keep only its list items, if it has any.
  function startResolving() {
    const items = body.split("\n").map((line) => line.trim()).filter((line) => /^(?:[-*•]|\d+[.)])\s+/.test(line))
      .map((line) => line.replace(/^(?:[-*•]|\d+[.)])\s+/, ""));
    if (items.length) setBody(items.join("\n"));
    setResolving(true);
  }

  const messages = thread?.messages || [];
  return (
    <section className="card overflow-hidden" aria-label={officer ? "Citizen conversation" : "Conversation with the officer"}>
      {!officer && thread && (
        <div className="border-b border-line p-5 sm:p-6">
          <p className="text-sub" style={{ fontSize: "0.85rem" }}>{thread.department}</p>
          <p className="mt-1 [overflow-wrap:anywhere]">{thread.description}</p>
          {Tracker && <Tracker grievance={thread} />}
        </div>
      )}

      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
        <h2 className="font-bold">{officer ? "Conversation with the citizen" : "Conversation with the officer"}</h2>
        <p className="text-sub" style={{ fontSize: "0.8rem" }}>Updates every few seconds</p>
      </div>

      <div className="max-h-[32rem] space-y-4 overflow-y-auto bg-canvas/50 px-5 py-5" aria-live="polite">
        {thread === null && !error && <p className="text-sub">Loading the conversation…</p>}
        {thread && messages.length === 0 && (
          <p className="text-sub">
            {officer ? "No messages yet. Ask the citizen for details, or send resolution steps."
              : "No messages yet. Write to the officer if you have a question or more details."}
          </p>
        )}
        {messages.map((message) => (message.kind === "guidance"
          ? <Guidance key={message._id} message={message} officer={officer} Sources={Sources} />
          : <Bubble key={message._id} message={message} mine={message.sender === (officer ? "officer" : "citizen")}
            officer={officer} Sources={Sources} />))}
        <div ref={endRef} />
      </div>

      {!officer && thread?.awaitingFeedback && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-marigold-wash/60 px-5 py-4">
          <p className="font-semibold">Did these steps solve your problem?</p>
          <div className="flex gap-2">
            <button type="button" className="btn btn-primary py-2" disabled={busy} onClick={() => act("solved")}>This solved it</button>
            <button type="button" className="btn btn-outline py-2" disabled={busy} onClick={() => act("reopen")}>Still not solved</button>
          </div>
        </div>
      )}

      <div className="space-y-3 border-t border-line p-4 sm:p-5">
        {error && <p role="alert" className="alert alert-error">{error}</p>}
        {drafted && (
          <p className="alert alert-info">AI drafted this from the case, the official rules and similar cases. Check and edit it before sending.</p>
        )}
        <label className="label" htmlFor={`message-${code}`}>Message</label>
        <textarea id={`message-${code}`} className="field" rows={3} maxLength={2000} value={body}
          onChange={(event) => setBody(event.target.value)} />
        {Sources && <Sources sources={sources} />}
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-primary" disabled={busy || !body.trim()} onClick={() => act("message")}>Send</button>
          {officer && (
            <>
              <button type="button" className="btn btn-outline" disabled={busy} onClick={() => act("suggest")}>
                {busy ? "Working…" : "Suggest steps"}
              </button>
              <button type="button" className="btn btn-outline" disabled={busy} onClick={startResolving}>Resolve with guidance</button>
            </>
          )}
        </div>
      </div>

      {resolving && (
        <div role="dialog" aria-label="Resolve with guidance" className="space-y-3 border-t border-line bg-peacock-wash/40 p-5">
          <p className="font-bold">Resolve with guidance</p>
          <p className="text-sub" style={{ fontSize: "0.9rem" }}>
            The citizen receives these steps as a checklist, and the grievance closes as Resolution Provided. If they say it did not work, it reopens.
          </p>
          <label className="label" htmlFor={`steps-${code}`}>Resolution checklist, one step per line</label>
          <textarea id={`steps-${code}`} className="field" rows={5} maxLength={2000} value={body}
            onChange={(event) => setBody(event.target.value)} />
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary" disabled={busy || !body.trim()} onClick={() => act("guidance")}>Send guidance and close</button>
            <button type="button" className="btn btn-outline" onClick={() => setResolving(false)}>Cancel</button>
          </div>
        </div>
      )}
    </section>
  );
}
