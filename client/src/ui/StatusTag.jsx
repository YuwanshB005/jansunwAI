// The status of a grievance as a pill, the same everywhere it appears.
const STYLES = {
  "Complaint Filed": ["bg-idle-wash text-idle", "bg-idle"],
  "Under Review": ["bg-warn-wash text-warn", "bg-marigold"],
  "Investigation": ["bg-warn-wash text-warn", "bg-marigold"],
  "Resolution Provided": ["bg-ok-wash text-ok", "bg-ok"],
  "Resolved": ["bg-ok-wash text-ok", "bg-ok"],
  "Rejected": ["bg-bad-wash text-bad", "bg-bad"],
};

export default function StatusTag({ status }) {
  const [pill, dot] = STYLES[status] || STYLES["Complaint Filed"];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-semibold whitespace-nowrap ${pill}`} style={{ fontSize: "0.8rem" }}>
      <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${dot}`} />
      {status}
    </span>
  );
}
