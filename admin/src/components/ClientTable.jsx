import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import FilterTabs from "./FilterTabs";

const ENTRIES_PER_PAGE = 5;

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
        <div className="container mx-auto px-4">
            <FilterTabs grievances={grievances} setFilteredGrievances={setFilteredGrievances} />

            <div className="overflow-x-auto bg-white shadow-lg rounded-lg">
                <table className="min-w-full border-collapse rounded-lg">
                    <thead className="bg-gray-800 text-white sticky top-0">
                        <tr>
                            {["Grievance Code", "Complainant", "Description", "Date of Receipt", "Email", "AI Resolved", "Status", "Download"]
                                .map((header) => (
                                    <th key={header} className="py-3 px-4 text-left font-medium">{header}</th>
                                ))}
                        </tr>
                    </thead>
                    <tbody>
                        {currentGrievances.length > 0 ? (
                            currentGrievances.map((client, index) => (
                                <tr
                                    key={client.grievanceCode}
                                    className={`border-b hover:bg-gray-100 transition duration-200 cursor-pointer ${
                                        index % 2 === 0 ? "bg-gray-50" : "bg-white"
                                    }`} // Striped Rows
                                    onClick={() => navigate(`/grievance/${client.grievanceCode}`)}
                                >
                                    <td className="py-3 px-4">{client.grievanceCode}</td>
                                    <td className="py-3 px-4">{client.complainantName}</td>
                                    <td className="py-3 px-4">{client.description?.slice(0, 20) + "..."}</td>
                                    <td className="py-3 px-4">{new Date(client.createdAt).toISOString().split("T")[0]}</td>
                                    <td className="py-3 px-4">{client.complainantEmail}</td>
                                    <td className="py-3 px-4 text-center">
                                        <input
                                            type="checkbox"
                                            checked={Boolean(client.aiResolved)}
                                            readOnly
                                            aria-label="AI assistance used"
                                            className="w-5 h-5 cursor-default"
                                        />
                                    </td>
                                    <td className="py-3 px-4">
                                        {client.currentStatus}
                                        {client.isSpam && (
                                            <span className="ml-2 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-semibold">
                                                Possible spam
                                            </span>
                                        )}
                                    </td>
                                    <td className="py-3 px-4">
                                        <button
                                            className="bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded flex items-center justify-center transition duration-200"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                generatePDF(client);
                                            }}
                                        >
                                            Download
                                        </button>
                                    </td>
                                </tr>
                            ))
                        ) : (
                            <tr>
                                <td colSpan="8" className="text-center py-4 text-gray-500">No grievances found</td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>

            {/* Pagination Controls */}
            <div className="mt-5 flex justify-between items-center">
                <button
                    onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
                    disabled={currentPage === 1}
                    className={`px-4 py-2 rounded-md font-semibold transition-colors ${
                        currentPage === 1
                            ? "bg-gray-300 text-gray-500 cursor-not-allowed"
                            : "bg-blue-500 hover:bg-blue-600 text-white"
                    }`}
                >
                    Prev
                </button>
                <p className="text-gray-700">
                    Page {currentPage} of {pageCount}
                </p>
                <button
                    onClick={() => setCurrentPage((page) => Math.min(pageCount, page + 1))}
                    disabled={currentPage === pageCount}
                    className={`px-4 py-2 rounded-md font-semibold transition-colors ${
                        currentPage === pageCount
                            ? "bg-gray-300 text-gray-500 cursor-not-allowed"
                            : "bg-blue-500 hover:bg-blue-600 text-white"
                    }`}
                >
                    Next
                </button>
            </div>
        </div>
    );
};

export default ClientTable;
