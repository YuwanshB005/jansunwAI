import { CLOSED_STATUSES } from "../ui/statuses";

// The department's caseload at a glance.
const SummaryCards = ({ grievances }) => {
  const open = grievances.filter((g) => !CLOSED_STATUSES.includes(g.currentStatus)).length;
  const figures = [
    ["Total", grievances.length, "text-text"],
    ["Open", open, "text-warn"],
    ["Closed", grievances.length - open, "text-ok"],
    ["Flagged as possible spam", grievances.filter((g) => g.isSpam).length, "text-bad"],
  ];
  return (
    <dl className="mb-6 grid grid-cols-2 gap-3 xl:grid-cols-4">
      {figures.map(([label, value, tone]) => (
        <div key={label} className="card p-5">
          <dt className="text-sub" style={{ fontSize: "0.88rem" }}>{label}</dt>
          <dd className={`nums mt-1 text-[2.1rem] leading-none font-bold ${tone}`}>{value}</dd>
        </div>
      ))}
    </dl>
  );
};

export default SummaryCards;
