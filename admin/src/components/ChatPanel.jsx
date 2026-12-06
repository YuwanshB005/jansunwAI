import { useEffect, useRef, useState } from "react";
import { Bot } from "lucide-react";
import Listen from "../../../shared/Listen";
import RichText from "../../../shared/RichText";
import Sources from "../ui/Sources";
import { loadChat, saveChat } from "../utilities/chat-storage";

// Only the latest turns go back to the server; it keeps the last 20 too.
const HISTORY_SENT = 20;

// A chat with one of the staff AI endpoints. The conversation is kept per
// `storageKey` for this browser tab; earlier turns go with each question so
// follow-ups have context.
const ChatPanel = ({ endpoint, storageKey, title, emptyText, placeholder, children }) => {
  const [messages, setMessages] = useState(() => loadChat(storageKey));
  const [question, setQuestion] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const threadEndRef = useRef(null);

  useEffect(() => {
    saveChat(storageKey, messages);
    threadEndRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [storageKey, messages, loading]);

  async function send() {
    const text = question.trim();
    if (!text || loading) return;
    const history = messages.slice(-HISTORY_SENT).map(({role,text})=>({role,text}));
    setMessages((previous) => [...previous, { role: "user", text }]);
    setQuestion("");
    setError("");
    setLoading(true);
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ question: text, history }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.message || result.detail || "The AI assistant is unavailable. Please try again.");
      setMessages((previous) => [...previous, { role: "assistant", text: result.answer, sources: result.sources }]);
    } catch (failure) {
      // Take the unanswered question back out so it can be sent again.
      setMessages((previous) => previous.slice(0, -1));
      setQuestion(text);
      setError(failure.message === "Failed to fetch" ? "Could not reach the server." : failure.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="card flex flex-col">
      <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-3">
        <h2 className="flex items-center gap-2 text-lg font-bold"><Bot size={20} className="text-peacock-dark" aria-hidden />{title}</h2>
        <button
          type="button"
          onClick={() => { setMessages([]); setError(""); }}
          disabled={loading || !messages.length}
          className="btn btn-ghost py-1.5"
        >
          New conversation
        </button>
      </div>

      {children && <div className="border-b border-line px-5 py-3">{children}</div>}

      <div className="h-96 space-y-3 overflow-y-auto bg-canvas px-5 py-4" aria-live="polite">
        {messages.length === 0 && !loading && <p className="text-sub">{emptyText}</p>}
        {messages.map((message, index) => (
          <div key={index} className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}>
            <div className={`max-w-[88%] rounded-lg px-4 py-2.5 leading-relaxed ${
              message.role === "user" ? "bg-peacock text-white whitespace-pre-wrap" : "border border-line bg-white text-text"
            }`}>
              {message.role === "user" ? message.text : <RichText text={message.text} />}
              <Sources sources={message.sources} />
              {message.role==="assistant" && <Listen text={message.text}/>}
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex justify-start" aria-label="Waiting for the answer">
            <span className="flex items-center gap-2 text-sub"><span className="h-4 w-4 animate-spin rounded-full border-2 border-peacock border-t-transparent" aria-hidden />Thinking…</span>
          </div>
        )}
        <div ref={threadEndRef} />
      </div>

      <div className="border-t border-line p-4">
        {error && <p role="alert" className="alert alert-error mb-3">{error}</p>}
        <div className="flex items-end gap-2">
        <textarea
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              send();
            }
          }}
          placeholder={placeholder}
          aria-label="Question for the AI assistant"
          rows={2}
          maxLength={2000}
          className="field resize-none"
        />
        <button
          type="button"
          onClick={send}
          disabled={loading || !question.trim()}
          className="btn btn-primary flex-none"
        >
          Send
        </button>
        </div>
        <p className="mt-2 text-sub" style={{ fontSize: "0.88rem" }}>Enter sends; Shift+Enter starts a new line. AI answers can be wrong, so check before acting.</p>
      </div>
    </div>
  );
};

export default ChatPanel;
