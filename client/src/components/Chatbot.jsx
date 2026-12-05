import { useEffect, useState, useRef } from "react";
import { Mic, MicOff } from "lucide-react";
import DOMPurify from "dompurify";
import { loadChat, saveChat } from "../utilities/chat-storage";

// Only the latest turns go back to the server; it keeps the last 20 too.
const HISTORY_SENT = 20;

// Convert Markdown-style answers to safe HTML.
function formatResponse(text) {
  return DOMPurify.sanitize(
    text
      .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>") // **bold**
      .replace(/\*(.*?)\*/g, "<em>$1</em>") // *italic*
      .replace(/- (.*?)\n/g, "<li>$1</li>") // "- " list items
      .replace(/\n/g, "<br>") // line breaks
  );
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

const Chatbot = () => {
  const [question, setQuestion] = useState("");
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
      const { answer } = await callLocalAI("chat", JSON.stringify({ question: text, history }), "application/json");
      setMessages((previous) => [...previous, { role: "assistant", text: answer }]);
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
    <div className="flex justify-center items-center min-h-screen bg-gray-100">
      <div className="bg-white shadow-lg rounded-xl p-6 w-250 border-5">
        <div className="flex items-center justify-between mb-4">
          <h1 className="text-2xl font-semibold text-gray-900">
            Government Grievance Chatbot
          </h1>
          <button
            type="button"
            onClick={startNewConversation}
            disabled={loading || !messages.length}
            className="text-blue-600 hover:text-blue-800 disabled:text-gray-400 text-sm font-semibold"
          >
            New conversation
          </button>
        </div>

        {/* Conversation */}
        <div
          className="mb-4 bg-gray-50 border border-gray-300 p-4 rounded-lg text-gray-800 h-[45vh] overflow-y-auto space-y-3"
          aria-live="polite"
        >
          {messages.length === 0 && !loading && (
            <p className="text-gray-500">
              Ask about any grievance, then ask follow-up questions. Your conversation will appear here...
            </p>
          )}
          {messages.map((message, index) => (
            message.role === "user" ? (
              <div key={index} className="flex justify-end">
                <p className="max-w-[80%] bg-blue-500 text-white rounded-lg px-4 py-2 whitespace-pre-wrap text-sm leading-6">
                  {message.text}
                </p>
              </div>
            ) : (
              <div key={index} className="flex justify-start">
                <div
                  className="max-w-[80%] bg-white border border-gray-200 rounded-lg px-4 py-2 whitespace-pre-wrap text-sm leading-6"
                  dangerouslySetInnerHTML={{ __html: formatResponse(message.text) }}
                />
              </div>
            )
          ))}
          {loading && (
            <div className="flex justify-start" aria-label="Waiting for the answer">
              <span className="w-5 h-5 border-2 border-blue-500 border-t-transparent rounded-full animate-spin"></span>
            </div>
          )}
          <div ref={threadEndRef} />
        </div>

        {error && <p className="mb-3 text-sm text-red-600">{error}</p>}

        <div className="flex items-center border border-gray-300 rounded-lg p-4">
          {/* Mic Button (Toggle Recording) */}
          <button
            onClick={handleVoiceInput}
            aria-label={isRecording ? "Stop recording" : "Record in Hindi"}
            disabled={loading}
            className={`mr-5 text-gray-600 transition duration-300 p-5 border rounded-2xl ${
              isRecording ? "text-red-500 animate-pulse" : "hover:text-blue-500"
            }`}
          >
            {isRecording ? <MicOff size={24} /> : <Mic size={24} />}
          </button>
          <textarea
            className="w-full p-2 border-none outline-none resize-none text-xl"
            placeholder={messages.length
              ? "Ask a follow-up question... (Enter to send, Shift+Enter for a new line)"
              : "Describe your issue (e.g., passport delay, electricity problem, etc.)"}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                if (!isRecording) sendQuestion();
              }
            }}
            rows={3}
            maxLength={2000}
          ></textarea>
        </div>
        <button
          className="w-full h-15 mt-4 bg-blue-500  hover:bg-blue-600 text-white font-semibold py-2 px-4 rounded-lg transition duration-300 flex justify-center items-center"
          onClick={sendQuestion}
          disabled={loading || isRecording || !question.trim()}
        >
          {loading ? (
            <span className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
          ) : (
            messages.length ? "Send" : "Get Help"
          )}
        </button>
      </div>
    </div>
  );
};

export default Chatbot;
