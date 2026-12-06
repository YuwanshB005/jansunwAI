import { useEffect, useState, useRef } from "react";
import { callLocalAI } from "./local-ai";

export default function useVoice({ loading, setLoading, setError, onText }) {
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
          if (text) onText(text);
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

  return { isRecording, handleVoiceInput };
}
