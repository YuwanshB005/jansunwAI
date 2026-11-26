import { useEffect, useState, useRef } from "react";
import { Mic, MicOff } from "lucide-react";
import DOMPurify from "dompurify";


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
  const [answer, setAnswer] = useState("");
  const [loading, setLoading] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const mediaRecorderRef = useRef(null);
  const openingMic = useRef(false);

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
          setAnswer("No audio was recorded. Please try again.");
          return;
        }
        setLoading(true);
        try {
          const audio = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
          const { text } = await callLocalAI("voice", audio, audio.type);
          if (text) setQuestion(previous => `${previous} ${text}`.trim().slice(0, 2000));
          else setAnswer("No speech was detected.");
        } catch (error) {
          setAnswer(DOMPurify.sanitize(error.message));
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
      setAnswer("Could not access the microphone. You can still type your question.");
    } finally {
      openingMic.current = false;
    }
  }

  async function fetchGrievanceResponse() {
    if (!question.trim()) return;
    setAnswer("");
    setLoading(true);
    try {
      const { answer: text } = await callLocalAI("chat", JSON.stringify({ question }), "application/json");
      setAnswer(formatResponse(text));
    } catch (error) {
      setAnswer(DOMPurify.sanitize(error.message));
    } finally {
      setLoading(false);
    }
  }

  // Convert Markdown-style response to proper HTML
  const formatResponse = (text) => {
    return DOMPurify.sanitize(
      text
        .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>") // Convert **bold** to <strong>
        .replace(/\*(.*?)\*/g, "<em>$1</em>") // Convert *italic* to <em>
        .replace(/- (.*?)\n/g, "<li>$1</li>") // Convert "- " to <li> (for lists)
        .replace(/\n/g, "<br>") // Preserve line breaks
    );
  };

  return (
    <div className="flex justify-center items-center min-h-screen bg-gray-100">
      <div className="bg-white shadow-lg rounded-xl p-6 w-250 border-5">
        <h1 className="text-2xl font-semibold text-gray-900 mb-4 text-center">
          Government Grievance Chatbot
        </h1>
        <div className="flex items-center border border-gray-300 rounded-lg p-10">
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
            className="w-full p-2 border-none outline-none resize-none text-2xl mt-12"
            placeholder="Describe your issue (e.g., passport delay, electricity problem, etc.)"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            rows={3}
            maxLength={2000}
          ></textarea>
        </div>
        <button
          className="w-full h-15 mt-4 bg-blue-500  hover:bg-blue-600 text-white font-semibold py-2 px-4 rounded-lg transition duration-300 flex justify-center items-center"
          onClick={fetchGrievanceResponse}
          disabled={loading || isRecording || !question.trim()}
        >
          {loading ? (
            <span className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
          ) : (
            "Get Help"
          )}
        </button>

        {/* Stylized Response Section */}
        <div className="mt-4 bg-gray-50 border border-gray-300 p-4 rounded-lg text-gray-800">
          {answer ? (
            <div
              className="whitespace-pre-wrap text-sm leading-6"
              dangerouslySetInnerHTML={{ __html: answer }} // Properly renders formatted text
            />
          ) : (
            <p className="text-gray-500">Your response will appear here...</p>
          )}
        </div>
      </div>
    </div>
  );
};

export default Chatbot;
