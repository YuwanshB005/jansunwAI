import { useEffect, useState } from "react";
import { Search } from "lucide-react";

const TABS = ["All", "Complaint Filed", "Under Review", "Investigation", "Resolution Provided", "Rejected", "Possible spam"];

function matchesTab(grievance, tab) {
  if (tab === "All") return true;
  if (tab === "Possible spam") return Boolean(grievance.isSpam);
  return grievance.currentStatus === tab;
}

function matchesSearch(grievance, query) {
  if (!query) return true;
  return [grievance.complainantName, grievance.grievanceCode, grievance.complainantEmail]
    .some((value) => (value || "").toLowerCase().includes(query));
}

// Status tab and search box combine: e.g. "Under Review" grievances matching "GRV-17".
const FilterTabs = ({ grievances, setFilteredGrievances }) => {
  const [selectedTab, setSelectedTab] = useState("All");
  const [urgency, setUrgency] = useState("");
  const [query, setQuery] = useState("");

  useEffect(() => {
    setFilteredGrievances(grievances.filter((g) => (!urgency || g.urgency === urgency) && matchesTab(g, selectedTab) && matchesSearch(g, query)));
  }, [grievances, selectedTab, urgency, query, setFilteredGrievances]);

  return (
    <div className="mb-5 flex flex-col-reverse gap-4">
      <div role="group" aria-label="Filter by status" className="flex flex-wrap gap-1.5">
        {TABS.map((tab) => {
          const count = grievances.filter((g) => matchesTab(g, tab)).length;
          const selected = selectedTab === tab;
          return (
            <button key={tab} type="button" onClick={() => setSelectedTab(tab)} aria-pressed={selected}
              className={`cursor-pointer rounded-md border px-3 py-1.5 font-semibold ${selected
                ? "border-night bg-night text-white" : "border-line bg-white text-text hover:border-line-strong"}`}>
              {tab} <span className={`ml-1 tabular-nums ${selected ? "text-white/75" : "text-sub"}`}>{count}</span>
            </button>
          );
        })}
      </div>
      <label className="label max-w-xs">Urgency
        <select className="field" value={urgency} onChange={e => setUrgency(e.target.value)}>
          <option value="">All urgency levels</option>
          {["low","normal","high","critical"].map(level => <option key={level} value={level}>{level}</option>)}
        </select>
      </label>
      <div className="relative w-full max-w-md">
        <Search size={18} aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sub" />
        <input type="search" aria-label="Search grievances" placeholder="Name, email or registration number"
          className="field pl-10" value={query} onChange={(e) => setQuery(e.target.value.trim().toLowerCase())} />
      </div>
    </div>
  );
};

export default FilterTabs;
