import ChatPanel from "../components/ChatPanel";
import { Sparkles } from "lucide-react";
import PageTitle from "../ui/PageTitle";

const EXAMPLES = [
  "Which pending grievances are the oldest?",
  "How many grievances were filed this month, and in which categories?",
  "Summarise the grievances still under review.",
];

// Questions across all of the department's grievances.
const AskAI = () => (
  <div className="max-w-4xl">
    <PageTitle icon={Sparkles} title="Ask AI"
      lede="Ask about your department's grievances: counts, trends, the oldest or most urgent cases, or a summary of any of them." />
    <ChatPanel
      endpoint="/api/analyzer/department/chat"
      storageKey="department"
      title="Department assistant"
      emptyText={`Try asking: ${EXAMPLES.map((example) => `"${example}"`).join(" or ")}`}
      placeholder="Ask about your department's grievances"
    />
  </div>
);

export default AskAI;
