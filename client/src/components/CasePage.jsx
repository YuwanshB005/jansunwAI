import { Link, useParams } from "react-router-dom";
import { ChevronLeft, MessagesSquare } from "lucide-react";
import Conversation from "../../../shared/Conversation";
import PageHeader from "../ui/PageHeader";
import Sources from "../ui/Sources";
import { Tracker } from "./Status";

// One grievance: where it stands, and the conversation with the officer.
export default function CasePage() {
  const { code } = useParams();
  return (
    <div className="max-w-3xl">
      <Link to="/account" className="mb-5 inline-flex items-center gap-1 font-semibold no-underline">
        <ChevronLeft size={17} aria-hidden /> My grievances
      </Link>
      <PageHeader icon={MessagesSquare} title={<span className="nums">{code}</span>}
        lede="Message the officer handling your grievance. Their replies and any resolution steps appear here." />
      <Conversation key={code} code={code} Tracker={Tracker} Sources={Sources} />
    </div>
  );
}
