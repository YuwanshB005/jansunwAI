import { useParams } from "react-router-dom";
import Conversation from "../../../shared/Conversation";
import Sources from "../ui/Sources";
import { Tracker } from "./Status";

export default function CasePage() {
  const {code}=useParams();
  return <><h1 className="mb-5 text-2xl font-bold">Grievance {code}</h1><Conversation key={code} code={code} Tracker={Tracker} Sources={Sources}/></>;
}
