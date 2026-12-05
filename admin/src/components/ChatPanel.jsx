import { useEffect, useRef, useState } from "react";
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
    const history = messages.slice(-HISTORY_SENT);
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
      setMessages((previous) => [...previous, { role: "assistant", text: result.answer }]);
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
    <div className="p-5 bg-white border border-gray-200 rounded-xl shadow-sm flex flex-col">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-lg font-semibold text-gray-700">{title}</h3>
        <button
          type="button"
          onClick={() => { setMessages([]); setError(""); }}
          disabled={loading || !messages.length}
          className="text-sm font-semibold text-green-700 hover:text-green-900 disabled:text-gray-400 cursor-pointer disabled:cursor-default"
        >
          New conversation
        </button>
      </div>

      {children}

      <div className="h-80 overflow-y-auto bg-gray-50 border border-gray-200 rounded-lg p-3 space-y-3" aria-live="polite">
        {messages.length === 0 && !loading && <p className="text-sm text-gray-500">{emptyText}</p>}
        {messages.map((message, index) => (
          <div key={index} className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}>
            <p className={`max-w-[85%] rounded-lg px-3 py-2 text-sm leading-6 whitespace-pre-wrap ${
              message.role === "user" ? "bg-green-700 text-white" : "bg-white border border-gray-200 text-gray-800"
            }`}>
              {message.text}
            </p>
          </div>
        ))}
        {loading && (
          <div className="flex justify-start" aria-label="Waiting for the answer">
            <span className="w-5 h-5 border-2 border-green-700 border-t-transparent rounded-full animate-spin"></span>
          </div>
        )}
        <div ref={threadEndRef} />
      </div>

      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}

      <div className="mt-3 flex gap-2">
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
          className="flex-1 p-2 border border-gray-300 rounded-lg text-sm resize-none focus:outline-none focus:ring-2 focus:ring-green-600"
        />
        <button
          type="button"
          onClick={send}
          disabled={loading || !question.trim()}
          className="px-5 bg-green-700 hover:bg-green-800 disabled:bg-gray-400 text-white font-semibold rounded-lg cursor-pointer disabled:cursor-default"
        >
          Send
        </button>
      </div>
      <p className="mt-1 text-xs text-gray-500">Enter to send, Shift+Enter for a new line. AI answers can be wrong; check before acting.</p>
    </div>
  );
};

export default ChatPanel;
