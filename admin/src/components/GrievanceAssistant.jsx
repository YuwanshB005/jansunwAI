import { useState } from "react";
import ChatPanel from "./ChatPanel";

// Chat about one grievance. The AI already has the grievance and its attached
// PDF; officers may add up to three more PDFs (kept for 30 minutes).
const GrievanceAssistant = ({ grievance }) => {
  const code = encodeURIComponent(grievance.grievanceCode);
  const [files, setFiles] = useState([]);
  const [adding, setAdding] = useState(false);
  const [note, setNote] = useState("");

  async function addDocuments() {
    if (!files.length) return;
    setAdding(true);
    setNote("");
    try {
      const data = new FormData();
      for (const file of files) data.append("pdf_files", file);
      const response = await fetch(`/api/analyzer/grievance/${code}/documents`, {
        method: "POST", body: data, credentials: "include",
      });
      const result = await response.json().catch(() => ({}));
      setNote(result.message || (response.ok ? "Added." : "The PDFs could not be added."));
    } catch {
      setNote("Could not reach the server.");
    } finally {
      setAdding(false);
    }
  }

  return (
    <ChatPanel
      endpoint={`/api/analyzer/grievance/${code}/chat`}
      storageKey={`grievance:${grievance.grievanceCode}`}
      title="🤖 Ask AI about this grievance"
      emptyText={grievance.fileName
        ? "The assistant has read this grievance and its attached document. Ask what it says, what is missing, or how to respond."
        : "The assistant has read this grievance. Ask what it is about or how to respond. Add PDFs below if you have more documents."}
      placeholder="e.g. What is the citizen asking for?"
    >
      <details className="mb-3 text-sm text-gray-600">
        <summary className="cursor-pointer select-none">Add more PDFs (optional, up to 3, 4 MB in total)</summary>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <input
            type="file"
            accept="application/pdf"
            multiple
            aria-label="PDFs to add"
            onChange={(e) => setFiles(Array.from(e.target.files).slice(0, 3))}
            className="flex-1 p-1 border border-gray-300 rounded"
          />
          <button
            type="button"
            onClick={addDocuments}
            disabled={adding || !files.length}
            className="px-3 py-1 bg-green-700 hover:bg-green-800 disabled:bg-gray-400 text-white rounded cursor-pointer disabled:cursor-default"
          >
            {adding ? "Adding…" : "Add"}
          </button>
        </div>
        {note && <p className="mt-1">{note}</p>}
      </details>
    </ChatPanel>
  );
};

export default GrievanceAssistant;
