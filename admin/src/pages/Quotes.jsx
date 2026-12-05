import { useState, useEffect } from "react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, LineChart, Line, CartesianGrid } from "recharts";
import { BarChart3 } from "lucide-react";
import PageTitle from "../ui/PageTitle";

// One measure per chart, so one hue: neel. Axes and grid stay quiet.
const NEEL = "#0d7f86";
const INK_SOFT = "#5b6478";
const GRID = "#e3e7ee";
const AXIS = { stroke: GRID, tick: { fill: INK_SOFT, fontSize: 13 }, tickLine: false };
const TOOLTIP = {
  cursor: { fill: "rgba(13, 127, 134, 0.08)" },
  contentStyle: { borderRadius: 6, border: "1px solid #e3e7ee", boxShadow: "0 8px 24px -12px rgba(16,24,40,.25)", fontFamily: "inherit" },
  labelStyle: { fontWeight: 600, color: "#101828" },
};

function Empty({ children = "No grievances yet." }) {
  return <p className="flex h-[260px] items-center justify-center text-sub">{children}</p>;
}

function ChartPanel({ title, description, rows, children }) {
  return (
    <section className="card p-6">
      <h2 className="text-lg font-bold">{title}</h2>
      <p className="mb-4 text-sub">{description}</p>
      {children}
      {rows?.length > 0 && (
        <details className="mt-3">
          <summary className="cursor-pointer font-semibold text-peacock-dark">Show the numbers</summary>
          <table className="table mt-2">
            <tbody>
              {rows.map((row) => (
                <tr key={row.name}><th scope="row" className="!border-b !border-line !font-normal">{row.name}</th><td className="text-right tabular-nums">{row.value}</td></tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </section>
  );
}

function HorizontalBars({ data, name }) {
  return (
    <ResponsiveContainer width="100%" height={Math.max(160, data.length * 44 + 30)}>
      <BarChart data={data} layout="vertical" margin={{ left: 8, right: 24 }} barCategoryGap={10}>
        <CartesianGrid horizontal={false} stroke={GRID} />
        <XAxis type="number" allowDecimals={false} {...AXIS} />
        <YAxis type="category" dataKey="name" width={170} {...AXIS} axisLine={false} />
        <Tooltip {...TOOLTIP} />
        <Bar dataKey="value" name={name} fill={NEEL} radius={[0, 4, 4, 0]} maxBarSize={26} />
      </BarChart>
    </ResponsiveContainer>
  );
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
      .catch(() => { if (active) setError("Insights could not be loaded. Reload the page to try again."); });
    return () => { active = false; };
  }, []);

  if (error) return <p role="alert" className="alert alert-error">{error}</p>;
  if (!stats) return <p className="text-sub">Loading insights…</p>;

  const statusData = [...stats.byStatus, { name: "Possible spam", value: stats.spamFlagged }];
  const resolvedNone = stats.resolutionTime.every((bucket) => bucket.value === 0);
  const figures = [
    ["Grievances", stats.total],
    ["Pending", stats.pending],
    ["Closed", stats.closed],
    ["Average days to resolve", stats.averageResolutionDays ?? "None yet"],
  ];

  return (
    <>
      <PageTitle icon={BarChart3} title="Insights" lede="Your department's grievances: where they stand, what they are about, and how fast they are resolved." />

      <dl className="mb-6 grid grid-cols-2 gap-3 xl:grid-cols-4">
        {figures.map(([label, value]) => (
          <div key={label} className="card p-5">
            <dt className="text-sub">{label}</dt>
            <dd className={`leading-tight font-extrabold tabular-nums ${typeof value === "number" ? "text-[2.2rem]" : "pt-2 text-xl"}`}>{value}</dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-6 xl:grid-cols-2">
        <ChartPanel title="Status" description="How many grievances are at each stage." rows={stats.total ? statusData : []}>
          {stats.total === 0 ? <Empty /> : <HorizontalBars data={statusData} name="Grievances" />}
        </ChartPanel>

        <ChartPanel title="Categories" description="What the grievances are about." rows={stats.byCategory}>
          {stats.total === 0 ? <Empty /> : <HorizontalBars data={stats.byCategory} name="Grievances" />}
        </ChartPanel>

        <ChartPanel title="Filed each month" description="Grievances received over the last eight months." rows={stats.monthly}>
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={stats.monthly} margin={{ left: -10, right: 16, top: 8 }}>
              <CartesianGrid vertical={false} stroke={GRID} />
              <XAxis dataKey="name" {...AXIS} />
              <YAxis allowDecimals={false} {...AXIS} axisLine={false} />
              <Tooltip {...TOOLTIP} cursor={{ stroke: INK_SOFT, strokeDasharray: "3 3" }} />
              <Line type="linear" dataKey="value" name="Filed" stroke={NEEL} strokeWidth={2}
                dot={{ r: 4, fill: NEEL, stroke: "#fff", strokeWidth: 2 }} activeDot={{ r: 6 }} />
            </LineChart>
          </ResponsiveContainer>
        </ChartPanel>

        <ChartPanel title="Time to resolution" description="Days from filing to Resolution Provided." rows={resolvedNone ? [] : stats.resolutionTime}>
          {resolvedNone ? <Empty>No resolved grievances yet.</Empty> : (
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={stats.resolutionTime} margin={{ left: -10, right: 16, top: 8 }} barCategoryGap="28%">
                <CartesianGrid vertical={false} stroke={GRID} />
                <XAxis dataKey="name" {...AXIS} />
                <YAxis allowDecimals={false} {...AXIS} axisLine={false} />
                <Tooltip {...TOOLTIP} />
                <Bar dataKey="value" name="Resolved grievances" fill={NEEL} radius={[4, 4, 0, 0]} maxBarSize={48} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartPanel>
      </div>
    </>
  );
};

export default AdminDashboard;
