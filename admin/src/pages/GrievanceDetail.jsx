import { useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import Confetti from "react-confetti"; // 🎊 Import Confetti animation
import GrievanceAssistant from "../components/GrievanceAssistant";
import GrievanceSummary from "../components/GrievanceSummary";

const stageColors = {
    "Complaint Filed": {
        default: "bg-green-100 text-green-700 hover:bg-green-200",
        active: "bg-green-500 text-white",
    },
    "Under Review": {
        default: "bg-yellow-100 text-yellow-700 hover:bg-yellow-200",
        active: "bg-yellow-500 text-white",
    },
    "Investigation": {
        default: "bg-blue-100 text-blue-700 hover:bg-blue-200",
        active: "bg-blue-500 text-white",
    },
    "Resolution Provided": {
        default: "bg-gray-300 text-gray-800 hover:bg-gray-400",
        active: "bg-gray-700 text-white",
    },
    "Rejected": {
        default: "bg-red-100 text-red-700 hover:bg-red-200",
        active: "bg-red-600 text-white",
    },
};

function formatDateTime(value) {
    return new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}

function describeChange(entry) {
    const parts = [];
    if (entry.status) parts.push(entry.status);
    if (entry.aiResolved !== undefined && entry.aiResolved !== null) {
        parts.push(entry.aiResolved ? "AI assistance marked" : "AI assistance unmarked");
    }
    return parts.join(" · ") || "Updated";
}

function GrievanceDetail() {
    const { grievanceCode } = useParams();
    const [grievance, setGrievance] = useState(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [showPopup, setShowPopup] = useState(false); // Popup visibility
    const [showConfetti, setShowConfetti] = useState(false); // Confetti effect
    const navigate = useNavigate();

    useEffect(() => {
        const fetchGrievance = async () => {
            try {
                const response = await fetch(`/api/local/grievance/grievanceCode/${grievanceCode}`, {
                    credentials: "include",
                });
                if (response.ok) {
                    setGrievance(await response.json());
                } else {
                    console.error("Error fetching grievance:", response.statusText);
                }
            } catch (error) {
                console.error("Network error:", error);
            } finally {
                setLoading(false);
            }
        };
        fetchGrievance();
    }, [grievanceCode]);

    if (loading) {
        return (
            <div className="flex justify-center items-center min-h-screen">
                <div className="w-12 h-12 border-4 border-gray-300 border-t-blue-500 rounded-full animate-spin"></div>
            </div>
        );
    }

    // Staff of other departments only receive the public status fields.
    if (!grievance || !grievance.complainantEmail) {
        return (
            <div className="flex justify-center items-center min-h-screen text-gray-600 text-lg">
                ❌ No grievance found. Please check the reference ID.
            </div>
        );
    }

    const update = async (changes) => {
        setSaving(true);
        try {
            const response = await fetch(`/api/local/grievance/grievanceCode/${grievanceCode}`, {
                method: "PUT",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(changes),
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok) {
                alert(`❌ ${result.message || "Could not update the grievance."}`);
                return null;
            }
            setGrievance(result);
            return result;
        } catch (error) {
            console.error("❌ Error updating grievance:", error);
            alert("❌ Could not reach the server.");
            return null;
        } finally {
            setSaving(false);
        }
    };

    const showFile = async () => {
        try {
            const response = await fetch(`/api/local/download/${encodeURIComponent(grievance.fileName)}`, {
                credentials: "include",
            });
            if (response.ok) {
                const blob = await response.blob(); // Convert to a Blob
                const url = URL.createObjectURL(blob);
                window.open(url, "_blank"); // ✅ Opens the file in a new tab
            } else {
                alert("❌ File not found.");
            }
        } catch (error) {
            console.error("❌ Error fetching file:", error);
            alert("❌ Failed to open file.");
        }
    };

    const toggleAiResolved = () => update({ aiResolved: !grievance.aiResolved });

    const handleStageClick = async (stage) => {
        if (stage === grievance.currentStatus || saving) return;
        if (stage === "Rejected" && !window.confirm("Reject this grievance?")) return;
        const updated = await update({ currentStatus: stage });
        if (!updated) return;

        // Show confetti & popup when "Resolution Provided" is clicked 🎊
        if (stage === "Resolution Provided") {
            setShowPopup(true);
            setShowConfetti(true);
            setTimeout(() => {
                setShowPopup(false);
                setShowConfetti(false);
                navigate("/clients");
            }, 3000);
        } else {
            setTimeout(() => navigate("/clients"), 1200);
        }
    };

    return (
        <div className="w-full mx-auto mt-10 p-8 bg-white shadow-lg rounded-3xl border border-gray-200">

            {/* 🎊 Confetti Animation */}
            {showConfetti && (
                <div className="fixed inset-0 z-50 pointer-events-none">
                    <Confetti numberOfPieces={600} recycle={false} />
                </div>
            )}

            {/* Black Opaque Overlay */}
            {showPopup && <div className="fixed inset-0 bg-black opacity-50 z-40"></div>}

            {/* 🎉 Celebration Popup Message */}
            {showPopup && (
                <div className="fixed inset-0 flex justify-center items-center z-50">
                    <div className="p-6 bg-white rounded-xl shadow-lg text-center">
                        <h2 className="text-2xl font-bold text-green-600">🎉 Grievance Resolved! 🎉</h2>
                        <p className="mt-2 text-lg text-gray-700">The issue has been successfully addressed.</p>
                    </div>
                </div>
            )}

            {/* Header Section */}
            <h2 className="text-2xl font-bold text-gray-800 mb-6">📑 Grievance Details</h2>
            <p className="text-gray-500 text-sm mb-6">Tracking ID: <span className="font-medium">{grievance.grievanceCode}</span></p>

            {grievance.isSpam && (
                <p className="mb-6 p-3 rounded-lg bg-amber-100 text-amber-800 text-sm">
                    ⚠️ <strong>Possible spam:</strong> {(grievance.spamReasons || []).join(", ") || "flagged by the spam check"}.
                    Review it before acting; reject it if it is not a genuine grievance.
                </p>
            )}

            <GrievanceSummary grievanceCode={grievance.grievanceCode} initialSummary={grievance.aiSummary} />

            {/* Grid Layout */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-4">
                    <p className="text-lg"><strong>Complainant Name:</strong> {grievance.complainantName}</p>
                    <p className="text-lg"><strong>Registered Email:</strong> {grievance.complainantEmail}</p>
                    <p className="text-lg"><strong>Date of Filing:</strong> {new Date(grievance.createdAt).toISOString().split("T")[0]}</p>
                    {grievance.category && (
                        <p className="text-lg">
                            <strong>Category:</strong> {grievance.category}{grievance.subcategory ? ` › ${grievance.subcategory}` : ""}
                        </p>
                    )}
                    <p className="text-lg"><strong>Issue Description:</strong> {grievance.description}</p>
                    {grievance.remarks && <p className="text-lg"><strong>Remarks:</strong> {grievance.remarks}</p>}
                    <label className="text-lg flex items-center">
                        <strong>AI Assistance Used:</strong>
                        <input type="checkbox" checked={Boolean(grievance.aiResolved)} disabled={saving}
                            className="ml-2 w-5 h-5 cursor-pointer accent-green-500" onChange={toggleAiResolved} />
                    </label>
                    {grievance.fileName ? (
                        <p className="text-lg hover:text-blue-700 hover:underline cursor-pointer" onClick={showFile}>
                            <strong>View Uploaded Document</strong>
                        </p>
                    ) : (
                        <p className="text-lg text-gray-500">No document uploaded</p>
                    )}
                </div>

                <div className="space-y-6 ">
                    <div className="p-5 bg-gray-100 rounded-xl">
                        <h3 className="text-lg font-semibold text-gray-700 mb-3">📌 Grievance Progress</h3>
                        <div className="flex flex-wrap gap-3">
                            {Object.keys(stageColors).map((stage) => (
                                <button key={stage} onClick={() => handleStageClick(stage)} disabled={saving}
                                    className={`px-4 py-2 text-sm font-medium rounded-full transition cursor-pointer transform duration-200 ${
                                        grievance.currentStatus === stage ? `scale-105 shadow-lg ${stageColors[stage].active}` : `${stageColors[stage].default}`
                                    }`}
                                >{stage}</button>
                            ))}
                        </div>
                        {grievance.statusHistory?.length > 0 && (
                            <ol className="mt-4 space-y-1 text-sm text-gray-600">
                                {grievance.statusHistory.slice().reverse().map((entry, index) => (
                                    <li key={index}>
                                        <span className="font-medium text-gray-800">{describeChange(entry)}</span>
                                        {entry.byName ? ` by ${entry.byName}` : ""} — {formatDateTime(entry.at)}
                                    </li>
                                ))}
                            </ol>
                        )}
                    </div>

                    <GrievanceAssistant grievance={grievance} />
                </div>
            </div>
        </div>
    );
}

export default GrievanceDetail;
