import { useState, useEffect } from "react";
import SummaryCards from "../components/SummaryCards";
import ClientTable from "../components/ClientTable";
import { Inbox } from "lucide-react";
import PageTitle from "../ui/PageTitle";

const Clients = () => {
  const [grievances, setGrievances] = useState(null);

  useEffect(() => {
    let active = true;
    fetch("/api/local/grievance/allGrievances", { credentials: "include" })
      .then((response) => (response.ok ? response.json() : []))
      .then((data) => { if (active) setGrievances(data); })
      .catch(() => { if (active) setGrievances([]); });
    return () => { active = false; };
  }, []);

  return (
    <>
      <PageTitle icon={Inbox} title="Grievances" lede="Open a grievance to read it, update its status, or ask the AI assistant about it." />
      <SummaryCards grievances={grievances || []} />
      {grievances === null ? <p className="text-sub">Loading grievances…</p> : <ClientTable grievances={grievances} />}
    </>
  );
};

export default Clients;
