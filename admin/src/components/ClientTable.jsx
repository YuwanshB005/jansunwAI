import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Download } from "lucide-react";
import StatusTag from "../ui/StatusTag";
import FilterTabs from "./FilterTabs";

import { useUnread } from "../../../shared/Conversation";

const ENTRIES_PER_PAGE = 5;
const URGENCY_STYLE = { high: "bg-bad-wash text-bad", medium: "bg-warn-wash text-warn", low: "bg-idle-wash text-idle" };

function Tag({ className, children }) {
    return (
        <span className={`rounded px-2 py-0.5 font-semibold whitespace-nowrap ${className}`} style={{ fontSize: "0.8rem" }}>
            {children}
        </span>
    );
}

// The PDF libraries are large, so they load only when a report is downloaded.
async function generatePDF(grievance) {
    const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text("Grievance Report", 14, 20);
    const rows = [
        ["Grievance Code", grievance.grievanceCode],
        ["Complainant Name", grievance.complainantName],
        ["Complainant Email", grievance.complainantEmail],
        ["Department", grievance.department],
        ["Category", [grievance.category, grievance.subcategory].filter(Boolean).join(" > ") || "Not given"],
        ["Description", grievance.description || "No description available"],
        ["Date of Receipt", new Date(grievance.createdAt).toISOString().split("T")[0]],
        ["AI Resolved", grievance.aiResolved ? "Yes" : "No"],
        ["Current Status", grievance.currentStatus],
    ];
    autoTable(doc, { startY: 30, head: [["Field", "Value"]], body: rows });
    doc.save(`Grievance_${grievance.grievanceCode}.pdf`);
}

const ClientTable = ({ grievances }) => {
    const unread=useUnread("staff");
    const navigate = useNavigate();
    const [filteredGrievances, setFilteredGrievances] = useState(grievances);
    const [currentPage, setCurrentPage] = useState(1);

    useEffect(() => {
        setFilteredGrievances(grievances);
    }, [grievances]);

    useEffect(() => {
        setCurrentPage(1);
    }, [filteredGrievances]);

    const pageCount = Math.max(1, Math.ceil(filteredGrievances.length / ENTRIES_PER_PAGE));
    const indexOfFirstItem = (currentPage - 1) * ENTRIES_PER_PAGE;
    const currentGrievances = filteredGrievances.slice(indexOfFirstItem, indexOfFirstItem + ENTRIES_PER_PAGE);

    return (
        <>
            <FilterTabs grievances={grievances} setFilteredGrievances={setFilteredGrievances} />

            <div className="overflow-x-auto rounded-lg border border-line bg-white">
                <table className="table">
                    <thead className="bg-white">
                        <tr>
                            {["Registration number", "Complainant", "Problem", "Filed", "Status", ""].map((header) => (
                                <th key={header || "actions"} scope="col">{header || <span className="sr-only">Actions</span>}</th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {currentGrievances.length > 0 ? (
                            currentGrievances.map((client) => (
                                <tr key={client.grievanceCode} className="cursor-pointer hover:bg-peacock-wash/60"
                                    onClick={() => navigate(`/grievance/${client.grievanceCode}`)}>
                                    <td className="whitespace-nowrap">
                                        <Link to={`/grievance/${client.grievanceCode}`} className="font-semibold tabular-nums"
                                            onClick={(e) => e.stopPropagation()}>
                                            {client.grievanceCode}
                                        </Link>
                                        {unread[client.grievanceCode] > 0 && (
                                            <Tag className="mt-1.5 block w-fit bg-peacock-wash text-peacock-dark">
                                                {unread[client.grievanceCode]} unread
                                            </Tag>
                                        )}
                                    </td>
                                    <td>
                                        <span className="block font-semibold">{client.complainantName}</span>
                                        <span className="block text-sub [overflow-wrap:anywhere]" style={{ fontSize: "0.9rem" }}>{client.complainantEmail}</span>
                                    </td>
                                    <td className="min-w-56">
                                        {client.category && (
                                            <span className="block font-semibold">{client.category}{client.subcategory ? ` › ${client.subcategory}` : ""}</span>
                                        )}
                                        <span className="line-clamp-2 max-w-md text-sub">{client.description}</span>
                                    </td>
                                    <td className="whitespace-nowrap tabular-nums">
                                        {new Date(client.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                                    </td>
                                    <td>
                                        <div className="flex flex-col items-start gap-1">
                                            <StatusTag status={client.currentStatus} />
                                            {client.isSpam && <Tag className="border border-warn/40 text-warn">Possible spam</Tag>}
                                            {client.urgency && (
                                                <Tag className={URGENCY_STYLE[client.urgency] || URGENCY_STYLE.low}>
                                                    {client.urgency[0].toUpperCase() + client.urgency.slice(1)} urgency
                                                </Tag>
                                            )}
                                            {client.aiResolved && <Tag className="bg-idle-wash text-idle">AI assisted</Tag>}
                                        </div>
                                    </td>
                                    <td>
                                        <button type="button" className="btn btn-ghost px-2 py-1.5" title="Download PDF report"
                                            onClick={(e) => { e.stopPropagation(); generatePDF(client); }}
                                            aria-label={`Download PDF report for ${client.grievanceCode}`}>
                                            <Download size={17} aria-hidden />
                                        </button>
                                    </td>
                                </tr>
                            ))
                        ) : (
                            <tr>
                                <td colSpan="6" className="py-10 text-center text-sub">No grievances found</td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>

            {pageCount > 1 && (
                <nav aria-label="Pages" className="mt-5 flex items-center justify-between">
                    <button type="button" className="btn btn-ghost" onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
                        disabled={currentPage === 1}>Prev</button>
                    <p className="text-sub">Page {currentPage} of {pageCount}</p>
                    <button type="button" className="btn btn-ghost" onClick={() => setCurrentPage((page) => Math.min(pageCount, page + 1))}
                        disabled={currentPage === pageCount}>Next</button>
                </nav>
            )}
        </>
    );
};

export default ClientTable;
