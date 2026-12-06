import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FilePlus2, Inbox, Radar } from "lucide-react";
import PageHeader from "../ui/PageHeader";
import StatusTag from "../ui/StatusTag";
import { CLOSED_STATUSES } from "../ui/statuses";
import { DEPARTMENTS } from "../ui/departments";
import { useSession } from "../app/session";

import { useUnread } from "../../../shared/Conversation";

const PER_PAGE = 6;

function formatDate(value) {
  return new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

// The citizen's own grievances: figures, then a list, newest first.
export default function Home() {
  const { user } = useSession();
  const [grievances, setGrievances] = useState(null);
  const unread = useUnread("citizen", Boolean(user));
  const [page, setPage] = useState(1);

  useEffect(() => {
    let active = true;
    fetch("/api/local/grievance", { credentials: "include" })
      .then((response) => (response.ok ? response.json() : []))
      .then((data) => { if (active) setGrievances(data); })
      .catch(() => { if (active) setGrievances([]); });
    return () => { active = false; };
  }, []);

  const firstName = user?.name?.split(" ")[0];
  const header = (
    <PageHeader icon={Inbox} title={firstName ? `Hello, ${firstName}` : "My grievances"} lede="Every grievance you have filed, newest first." />
  );

  if (grievances === null) return <>{header}<p className="text-sub">Loading your grievances…</p></>;

  const open = grievances.filter((g) => !CLOSED_STATUSES.includes(g.currentStatus)).length;
  const pages = Math.max(1, Math.ceil(grievances.length / PER_PAGE));
  const shown = grievances.slice((page - 1) * PER_PAGE, page * PER_PAGE);

  return (
    <>
      {header}
      <dl className="mb-6 grid gap-3 sm:grid-cols-3">
        {[["Filed", grievances.length, "text-text"], ["Open", open, "text-warn"], ["Closed", grievances.length - open, "text-ok"]].map(([label, value, tone]) => (
          <div key={label} className="card p-5">
            <dt className="text-sub" style={{ fontSize: "0.88rem" }}>{label}</dt>
            <dd className={`nums mt-1 text-[2.2rem] leading-none font-bold ${tone}`}>{value}</dd>
          </div>
        ))}
      </dl>

      {grievances.length === 0 ? (
        <div className="card p-10 text-center">
          <span className="eyebrow-icon mx-auto bg-peacock-wash text-peacock-dark"><FilePlus2 size={20} aria-hidden /></span>
          <h2 className="mt-4 text-xl font-bold">No grievances yet</h2>
          <p className="mx-auto mt-1 max-w-sm text-sub">When you file one, it appears here with its status. It takes a few minutes.</p>
          <Link to="/file" className="btn btn-primary mt-6">File your first grievance</Link>
        </div>
      ) : (
        <div className="card overflow-hidden">
          <ul>
            {shown.map((grievance) => {
              const dept = DEPARTMENTS.find((d) => d.name === grievance.department);
              const Icon = dept?.icon || Inbox;
              return (
                <li key={grievance.grievanceCode} className="flex flex-col gap-3 border-b border-line p-5 last:border-b-0 sm:flex-row sm:items-center">
                  <span className="eyebrow-icon" style={{ background: dept?.tint || "#eef1f5", color: dept?.ink || "#475467" }}><Icon size={19} aria-hidden /></span>
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="font-bold">{grievance.department}</span>
                      <span className="nums text-sub" style={{ fontSize: "0.85rem" }}>{grievance.grievanceCode}</span>
                    </p>
                    <p className="mt-0.5 line-clamp-1 text-sub" style={{ fontSize: "0.92rem" }}>{grievance.description}</p>
                  </div>
                  <div className="flex items-center gap-4 sm:flex-col sm:items-end sm:gap-1.5">
                    <StatusTag status={grievance.currentStatus} />
                    <span className="text-sub" style={{ fontSize: "0.82rem" }}>Filed {formatDate(grievance.createdAt)}</span>
                  </div>
                  <Link to={`/account/grievances/${encodeURIComponent(grievance.grievanceCode)}`} className="btn btn-ghost" aria-label={`Track ${grievance.grievanceCode}`}>
                    <Radar size={17} aria-hidden /> Open {unread[grievance.grievanceCode] ? "· " + unread[grievance.grievanceCode] + " unread" : ""}
                  </Link>
                </li>
              );
            })}
          </ul>
          {pages > 1 && (
            <nav aria-label="Pages" className="flex items-center justify-between border-t border-line px-5 py-3">
              <button type="button" className="btn btn-outline py-1.5" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
              <p className="text-sub" style={{ fontSize: "0.88rem" }}>Page {page} of {pages}</p>
              <button type="button" className="btn btn-outline py-1.5" disabled={page === pages} onClick={() => setPage(page + 1)}>Next</button>
            </nav>
          )}
        </div>
      )}
    </>
  );
}
