const { geminiGenerate } = require("./ai/gemini");
const prompt = require("./ai/prompt");
// What the staff AI features tell Gemini about grievances: one grievance in
// full (with its attached PDF) for summaries and the grievance chat, or a
// compact table of a department's grievances for the "Ask AI" page.
const Grievance = require("../models/grievance");
const { findStoredFile } = require("./files");


const { filePart } = require("./attachments");

const DAY_MS = 24 * 60 * 60 * 1000;
// The department chat sees at most this many grievances, newest first.
const MAX_DEPARTMENT_GRIEVANCES = 400;
const MAX_LINE_TEXT = 400;

function isoDate(value) {
    return value ? new Date(value).toISOString().slice(0, 10) : "unknown";
}

function oneLine(value, limit) {
    const flat = String(value || "").replace(/\s+/g, " ").trim();
    return flat.length > limit ? `${flat.slice(0, limit - 1)}…` : flat;
}

async function attachmentParts(grievance) {
    const names = grievance.attachments?.length ? grievance.attachments.map(item => item.fileName)
        : grievance.fileName ? [grievance.fileName] : [];
    const files = await Promise.all(names.map(findStoredFile));
    return Promise.all(files.filter(Boolean).map(filePart));
}

// Everything staff can see about one grievance, as plain text. The
// complainant's email is left out: the AI does not need it.
function describeGrievance(grievance, hasDocument) {
    const history = (grievance.statusHistory || [])
        .map((entry) => `- ${isoDate(entry.at)}: ${[entry.status, entry.aiResolved === undefined || entry.aiResolved === null
            ? "" : `AI assistance ${entry.aiResolved ? "marked" : "unmarked"}`].filter(Boolean).join(", ") || "updated"}`
            + (entry.byName ? ` by ${entry.byName}` : ""));
    return [
        `Grievance ${grievance.grievanceCode}`,
        `Filed on ${isoDate(grievance.createdAt)} by ${grievance.complainantName || "unknown"}`,
        `Department: ${grievance.department}`,
        `Category: ${[grievance.category, grievance.subcategory].filter(Boolean).join(" › ") || "not given"}`,
        `Current status: ${grievance.currentStatus}`,
        `Flagged as possible spam: ${grievance.isSpam ? `yes (${(grievance.spamReasons || []).join(", ") || "spam check"})` : "no"}`,
        `Description: ${grievance.description}`,
        grievance.remarks ? `Remarks: ${grievance.remarks}` : "",
        `Attached document: ${hasDocument ? "yes, included" : "none"}`,
        history.length ? `Status history:\n${history.join("\n")}` : "",
    ].filter(Boolean).join("\n").replaceAll(grievance.complainantEmail || "\u0000", "[email]");
}

// Generates, stores and returns a short summary of one grievance.
async function summarizeGrievance(grievance) {
    const documents = await attachmentParts(grievance);
    const summary = await geminiGenerate({
        system: prompt("summary"),
        parts: [...documents, { text: describeGrievance(grievance, documents.length > 0) }],
        maxOutputTokens: 300,
        timeout: 45000,
    });
    await Grievance.updateOne({ _id: grievance._id }, { $set: { aiSummary: summary, aiSummaryAt: new Date() } });
    return summary;
}

// A compact table of the department's grievances for the "Ask AI" page.
async function describeDepartment(departmentName, now = new Date()) {
    const grievances = await Grievance.find({ department: departmentName })
        .sort({ createdAt: -1 }).limit(MAX_DEPARTMENT_GRIEVANCES)
        .select("grievanceCode complainantEmail complainantName category subcategory currentStatus isSpam description aiSummary createdAt updatedAt")
        .lean();
    const total = await Grievance.countDocuments({ department: departmentName });
    const byStatus = {};
    for (const grievance of grievances) byStatus[grievance.currentStatus] = (byStatus[grievance.currentStatus] || 0) + 1;
    const lines = grievances.map((grievance) => [
        grievance.grievanceCode,
        `filed ${isoDate(grievance.createdAt)} (${Math.floor((now - new Date(grievance.createdAt)) / DAY_MS)} days ago)`,
        grievance.complainantName || "unknown",
        [grievance.category, grievance.subcategory].filter(Boolean).join(" › ") || "no category",
        grievance.currentStatus,
        `last updated ${isoDate(grievance.updatedAt)}`,
        grievance.isSpam ? "possible spam" : "genuine",
        grievance.aiSummary ? `summary: ${oneLine(grievance.aiSummary, MAX_LINE_TEXT)}`
            : `description: ${oneLine(grievance.description, MAX_LINE_TEXT)}`,
    ].join(" | ").replaceAll(grievance.complainantEmail || "\u0000", "[email]"));
    return [
        `Department: ${departmentName}`,
        `Today: ${isoDate(now)}`,
        `Grievances in the department: ${total}${total > grievances.length ? ` (the ${grievances.length} newest are listed)` : ""}`,
        `By status (listed grievances): ${Object.entries(byStatus).map(([status, count]) => `${status} ${count}`).join(", ") || "none"}`,
        "Columns: code | filed | complainant | category › subcategory | status | last updated | spam flag | summary or description",
        ...lines,
    ].join("\n");
}

module.exports = { attachmentParts, describeGrievance, summarizeGrievance, describeDepartment };
