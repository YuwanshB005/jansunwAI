import { FilePlus2 } from "lucide-react";
import Intake from "./Intake";
import NewGrievanceOrganisation from "./NewGrievanceOrganisation";
import PageHeader from "../ui/PageHeader";

export default function Complaints() {
  return (
    <>
      <PageHeader icon={FilePlus2} title="File a grievance"
        lede="Describe the issue once, or choose a department to file manually." />
      <Intake />
      <h2 className="mb-3 text-xl font-bold">Choose a department</h2>
      <NewGrievanceOrganisation />
    </>
  );
}
