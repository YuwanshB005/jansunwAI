import { useState, useEffect } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
} from "recharts";

const COLORS = ["#6366F1", "#10B981", "#F59E0B", "#EF4444", "#6B7280", "#D946EF"];
const CARD = "bg-white p-6 rounded-2xl shadow-lg hover:shadow-xl transition-transform transform hover:scale-105";

function Empty() {
  return <p className="h-[250px] flex items-center justify-center text-gray-500">No grievances yet.</p>;
}

// Insights for the logged-in staff member's department, from /grievance/stats.
const AdminDashboard = () => {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    fetch("/api/local/grievance/stats", { credentials: "include" })
      .then((response) => (response.ok ? response.json() : Promise.reject(response)))
      .then((data) => { if (active) setStats(data); })
      .catch(() => { if (active) setError("Could not load insights."); });
    return () => { active = false; };
  }, []);

  if (error) return <p className="p-8 text-center text-red-600">{error}</p>;
  if (!stats) return <p className="p-8 text-center text-gray-500">Loading insights…</p>;

  const statusData = [...stats.byStatus, { name: "Possible spam", value: stats.spamFlagged }];

  return (
    <div className="p-8 overflow-y-hidden bg-gray-100">
      <h2 className="text-3xl font-bold text-gray-800 mb-2 text-center">
        🏛️ Insights
      </h2>
      <p className="text-center text-gray-600 mb-6">
        {stats.total} grievances · {stats.pending} pending · {stats.closed} closed
        {stats.averageResolutionDays !== null && ` · resolved in ${stats.averageResolutionDays} days on average`}
      </p>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

        {/* Grievance Status Overview */}
        <div className={CARD}>
          <h3 className="text-xl font-semibold text-gray-700 mb-4">📊 Grievance Status Overview</h3>
          {stats.total === 0 ? <Empty /> : (
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={statusData}>
                <XAxis dataKey="name" interval={0} tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="value" name="Grievances" fill="#4F46E5" />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Grievance Categories Breakdown */}
        <div className={CARD}>
          <h3 className="text-xl font-semibold text-gray-700 mb-4">📌 Grievance Categories</h3>
          {stats.total === 0 ? <Empty /> : (
            <ResponsiveContainer width="100%" height={250}>
              <PieChart>
                <Pie
                  data={stats.byCategory}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={100}
                  label={({ name, percent }) => `${name} (${(percent * 100).toFixed(0)}%)`}
                >
                  {stats.byCategory.map((entry, index) => (
                    <Cell
                      key={entry.name}
                      fill={COLORS[index % COLORS.length]}
                      className="transition-all duration-300 hover:opacity-75"
                    />
                  ))}
                </Pie>
                <Tooltip formatter={(value) => `${value} cases`} />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Monthly Grievance Trends */}
        <div className={CARD}>
          <h3 className="text-xl font-semibold text-gray-700 mb-4">📅 Monthly Grievance Trends</h3>
          <ResponsiveContainer width="100%" height={250}>
            <LineChart data={stats.monthly}>
              <XAxis dataKey="name" />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Line type="monotone" dataKey="value" name="Filed" stroke="#10B981" strokeWidth={3} />
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* Time to Resolution */}
        <div className={CARD}>
          <h3 className="text-xl font-semibold text-gray-700 mb-4">⏱️ Time to Resolution</h3>
          {stats.resolutionTime.every((bucket) => bucket.value === 0) ? (
            <p className="h-[250px] flex items-center justify-center text-gray-500">No resolved grievances yet.</p>
          ) : (
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={stats.resolutionTime}>
                <XAxis dataKey="name" />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="value" name="Resolved grievances" fill="#EF4444" />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

      </div>
    </div>
  );
};

export default AdminDashboard;
