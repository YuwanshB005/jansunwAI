import { useEffect, useState, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { AlertCircle, ArrowUp, Mic, MicOff, RotateCcw, Sparkles } from "lucide-react";
import DOMPurify from "dompurify";
import Sources from "../ui/Sources";
import { loadChat, saveChat } from "../utilities/chat-storage";

// Only the latest turns go back to the server; it keeps the last 20 too.
const HISTORY_SENT = 20;

// Convert the assistant's light Markdown (bold, italics, "-" or "*" bullets)
// to safe HTML: consecutive bullet lines become one list.
function formatResponse(text) {
  const inline = (line) => line
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*(?!\s)(.+?)\*(?!\*)/g, "$1<em>$2</em>");
  const html = [];
  let list = [];
  const flush = () => {
    if (list.length) html.push(`<ul class="my-1 list-disc space-y-1 pl-5">${list.map((item) => `<li>${inline(item)}</li>`).join("")}</ul>`);
    list = [];
  };
  for (const line of text.split("\n")) {
    const bullet = line.match(/^\s*[-*•]\s+(.*)$/);
    if (bullet) { list.push(bullet[1]); continue; }
    flush();
    if (line.trim()) html.push(`<p>${inline(line)}</p>`);
  }
  flush();
  return DOMPurify.sanitize(html.join(""));
}

async function callLocalAI(path, body, type) {
  const response = await fetch(`/api/ai/${path}`, {
    method: "POST",
    headers: { "Content-Type": type, "X-Jansunwai-Local": "1" },
    body,
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.message || "The AI service is unavailable. Please try again.");
  return result;
}

const SUGGESTIONS = [
  "My Speed Post parcel was never delivered. Where do I file it?",
  "मेरी पेंशन इस महीने खाते में नहीं आई। कौन सा विभाग चुनूँ?",
  "What should I attach for a wrong income tax demand?",
];

const Chatbot = () => {
  const [searchParams] = useSearchParams();
  const [question, setQuestion] = useState(() => (searchParams.get("q") || "").slice(0, 2000));
  // [{ role: "user" | "assistant", text }], oldest first.
  const [messages, setMessages] = useState(loadChat);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const mediaRecorderRef = useRef(null);
  const openingMic = useRef(false);
  const threadEndRef = useRef(null);

  useEffect(() => {
    saveChat(messages);
    threadEndRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [messages, loading]);

  useEffect(() => () => {
    const active = mediaRecorderRef.current;
    if (active) {
      window.clearTimeout(active.timer);
      active.recorder.onstop = null;
      active.stream.getTracks().forEach(track => track.stop());
      mediaRecorderRef.current = null;
    }
  }, []);

  async function handleVoiceInput() {
    if (mediaRecorderRef.current?.recorder.state === "recording") {
      mediaRecorderRef.current.recorder.stop();
      return;
    }
    if (loading || openingMic.current) return;
    openingMic.current = true;
    let stream;
    setError("");
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks = [];
      recorder.ondataavailable = ({ data }) => { if (data.size) chunks.push(data); };
      recorder.onstop = async () => {
        window.clearTimeout(mediaRecorderRef.current?.timer);
        mediaRecorderRef.current = null;
        stream.getTracks().forEach(track => track.stop());
        setIsRecording(false);
        if (!chunks.length) {
          setError("No audio was recorded. Please try again.");
          return;
        }
        setLoading(true);
        try {
          const audio = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
          const { text } = await callLocalAI("voice", audio, audio.type);
          if (text) setQuestion(previous => `${previous} ${text}`.trim().slice(0, 2000));
          else setError("No speech was detected.");
        } catch (error) {
          setError(error.message);
        } finally {
          setLoading(false);
        }
      };
      recorder.start();
      const timer = window.setTimeout(() => {
        if (recorder.state === "recording") recorder.stop();
      }, 30000);
      mediaRecorderRef.current = { recorder, stream, timer };
      setIsRecording(true);
    } catch {
      stream?.getTracks().forEach(track => track.stop());
      setError("Could not access the microphone. You can still type your question.");
    } finally {
      openingMic.current = false;
    }
  }

  async function sendQuestion() {
    const text = question.trim();
    if (!text || loading) return;
    const history = messages.slice(-HISTORY_SENT);
    setMessages((previous) => [...previous, { role: "user", text }]);
    setQuestion("");
    setError("");
    setLoading(true);
    try {
      const { answer, sources } = await callLocalAI("chat", JSON.stringify({ question: text, history }), "application/json");
      setMessages((previous) => [...previous, { role: "assistant", text: answer, sources }]);
    } catch (failure) {
      // Take the unanswered question back out so it can be sent again.
      setMessages((previous) => previous.slice(0, -1));
      setQuestion(text);
      setError(failure.message);
    } finally {
      setLoading(false);
    }
  }

  function startNewConversation() {
    setMessages([]);
    setError("");
  }

  return (
    <div className="mx-auto flex h-[calc(100vh-13rem)] min-h-[520px] max-w-4xl flex-col">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="eyebrow-icon bg-[#efe9ff] text-[#6a46d1]"><Sparkles size={20} aria-hidden /></span>
          <div>
            <h1 className="text-[1.6rem] font-bold">Assistant</h1>
            <p className="text-sub" style={{ fontSize: "0.92rem" }}>Knows every department and category on Jansunwai. English or Hindi.</p>
          </div>
        </div>
        <button type="button" onClick={startNewConversation} disabled={loading || !messages.length} className="btn btn-outline py-2">
          <RotateCcw size={15} aria-hidden /> New conversation
        </button>
      </div>

      <div className="card flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-6 sm:px-8" aria-live="polite">
          {messages.length === 0 && !loading && (
            <div className="mx-auto flex h-full max-w-lg flex-col items-center justify-center text-center">
              <span className="eyebrow-icon h-14 w-14 bg-[#efe9ff] text-[#6a46d1]"><Sparkles size={26} aria-hidden /></span>
              <p className="mt-4 text-xl font-bold">How can I help?</p>
              <p className="mt-1 text-sub">Describe the problem and I will tell you exactly which department, category and subcategory to choose.</p>
              <div className="mt-6 grid w-full gap-2">
                {SUGGESTIONS.map((suggestion) => (
                  <button key={suggestion} type="button" onClick={() => setQuestion(suggestion)}
                    className="cursor-pointer rounded-xl border border-line bg-white px-4 py-2.5 text-left hover:border-peacock hover:bg-peacock-wash"
                    style={{ fontSize: "0.92rem" }}>{suggestion}</button>
                ))}
              </div>
            </div>
          )}
          {messages.map((message, index) => (
            message.role === "user" ? (
              <div key={index} className="flex justify-end">
                <p className="max-w-[80%] rounded-2xl rounded-br-md bg-night px-4 py-2.5 whitespace-pre-wrap text-white">{message.text}</p>
              </div>
            ) : (
              <div key={index} className="flex items-start gap-3">
                <span className="mt-0.5 flex h-8 w-8 flex-none items-center justify-center rounded-full bg-[#efe9ff] text-[#6a46d1]"><Sparkles size={15} aria-hidden /></span>
                <div className="min-w-0 max-w-[85%] space-y-2 leading-relaxed">
                  <div dangerouslySetInnerHTML={{ __html: formatResponse(message.text) }} />
                  <Sources sources={message.sources} />
                </div>
              </div>
            )
          ))}
          {loading && (
            <p className="flex items-center gap-3 text-sub" aria-label="Waiting for the answer">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#efe9ff]"><span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[#6a46d1] border-t-transparent" aria-hidden /></span>
              Thinking…
            </p>
          )}
          <div ref={threadEndRef} />
        </div>

        <div className="border-t border-line bg-canvas/50 p-3 sm:p-4">
          {error && <p role="alert" className="alert alert-error mb-3"><AlertCircle size={18} className="mt-0.5 flex-none text-bad" aria-hidden />{error}</p>}
          <label htmlFor="chat-question" className="sr-only">Your question</label>
          <div className="flex items-end gap-2 rounded-2xl border border-line-strong bg-white p-2 focus-within:border-peacock focus-within:shadow-[0_0_0_4px_rgba(13,127,134,0.14)]">
            <button
              type="button"
              onClick={handleVoiceInput}
              aria-label={isRecording ? "Stop recording" : "Record in Hindi"}
              aria-pressed={isRecording}
              disabled={loading}
              className={`flex h-10 w-10 flex-none cursor-pointer items-center justify-center rounded-xl transition-colors disabled:opacity-50 ${isRecording ? "animate-pulse bg-bad text-white" : "text-sub hover:bg-canvas hover:text-text"}`}
            >
              {isRecording ? <MicOff size={19} aria-hidden /> : <Mic size={19} aria-hidden />}
            </button>
            <textarea
              id="chat-question"
              className="max-h-40 min-h-10 flex-1 resize-none bg-transparent px-1 py-2 outline-none"
              placeholder={messages.length ? "Ask a follow-up question" : "Describe your problem or ask a question"}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  if (!isRecording) sendQuestion();
                }
              }}
              rows={1}
              maxLength={2000}
            />
            <button className="btn btn-primary h-10 flex-none px-3.5" onClick={sendQuestion} disabled={loading || isRecording || !question.trim()}
              aria-label={messages.length ? "Send" : "Get help"}>
              <ArrowUp size={18} aria-hidden />
            </button>
          </div>
          <p className="mt-2 px-1 text-sub" style={{ fontSize: "0.78rem" }}>
            {isRecording ? "Recording in Hindi. Press the microphone again to stop (30 seconds at most)." :
              "Enter sends, Shift+Enter adds a line. The microphone understands Hindi. Answers can be wrong, so check before acting."}
          </p>
        </div>
      </div>
    </div>
  );
};

export default Chatbot;
