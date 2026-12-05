import { useEffect, useState } from "react";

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
  const [query, setQuery] = useState("");

  useEffect(() => {
    setFilteredGrievances(grievances.filter((g) => matchesTab(g, selectedTab) && matchesSearch(g, query)));
  }, [grievances, selectedTab, query, setFilteredGrievances]);

  return (
    <div className="flex flex-col lg:flex-row justify-between items-center mb-6 gap-4">
      {/* Tabs */}
      <div className="flex flex-wrap gap-2 bg-gray-100 p-2 rounded-lg shadow-md ">
        {TABS.map((tab) => (
          <button
            key={tab}
            onClick={() => setSelectedTab(tab)}
            className={`py-2 px-4 rounded-lg text-sm font-semibold transition-all cursor-pointer ${
              selectedTab === tab
                ? "bg-gray-900 text-white shadow-lg"
                : "bg-gray-200 text-gray-700 hover:bg-gray-300"
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Search Bar */}
      <div className="relative w-full lg:w-80">
        <input
          type="text"
          placeholder="🔍 Search grievances..."
          aria-label="Search grievances"
          className="w-full p-3 pl-10 text-sm bg-white border border-gray-300 rounded-lg shadow-md focus:outline-none focus:ring-2 focus:ring-gray-800"
          value={query}
          onChange={(e) => setQuery(e.target.value.trim().toLowerCase())}
        />
      </div>
    </div>
  );
};

export default FilterTabs;
