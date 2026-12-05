import ChatPanel from "../components/ChatPanel";

const EXAMPLES = [
  "Which pending grievances are the oldest?",
  "How many grievances were filed this month, and in which categories?",
  "Summarise the grievances still under review.",
];

// Questions across all of the department's grievances.
const AskAI = () => (
  <div className="max-w-4xl mx-auto">
    <h2 className="text-2xl font-bold text-gray-800 mb-2">Ask AI</h2>
    <p className="text-gray-600 mb-4">
      Ask about your department&apos;s grievances: counts, trends, the oldest or most urgent cases, or a summary of any of them.
    </p>
    <ChatPanel
      endpoint="/api/analyzer/department/chat"
      storageKey="department"
      title="🤖 Department assistant"
      emptyText={`Try: ${EXAMPLES.map((example) => `"${example}"`).join(" · ")}`}
      placeholder="Ask about your department's grievances…"
    />
  </div>
);

export default AskAI;
