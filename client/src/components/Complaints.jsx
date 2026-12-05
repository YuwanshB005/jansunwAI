import { FilePlus2 } from "lucide-react";
import NewGrievanceOrganisation from "./NewGrievanceOrganisation";
import PageHeader from "../ui/PageHeader";

export default function Complaints() {
  return (
    <>
      <PageHeader icon={FilePlus2} title="File a grievance"
        lede="Choose the department your grievance is about. You will need to be logged in, and you can attach a PDF of up to 4 MB." />
      <NewGrievanceOrganisation />
    </>
  );
}
