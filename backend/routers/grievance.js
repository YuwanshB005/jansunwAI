const express = require("express");
const mongoose = require("mongoose");
const Grievance = require("../models/grievance");
const { checkLogin, checkStaff } = require("../middlewares/auth");
const { CATEGORIES_BY_NAME } = require("../departments");
const { attachmentNames, ownedUploads, describeFile, claimUploads, releaseUploads } = require("../utils/attachments");
const { assessSpam } = require("../utils/spam");
const asyncHandler = require("../utils/async-handler");

const { STATUSES, CLOSED_STATUSES } = Grievance;
const router = express.Router();

// What anyone holding a tracking code may see: no name, email or description.
const PUBLIC_FIELDS = ["grievanceCode", "department", "category", "subcategory", "currentStatus", "createdAt", "updatedAt"];
// Staff-only details hidden from the citizen's own view.
const STAFF_ONLY_FIELDS = ["isSpam", "spamScore", "spamReasons", "aiSummary", "aiSummaryAt", "urgency", "urgencyReason", "intakeConfidence", "extractedFacts", "intakeDraftId", "pendingMessage", "embedding", "embeddingModel"];

function text(value) {
    return typeof value === "string" ? value.trim() : "";
}

function codeParam(req) {
    return text(req.params.grievanceCode).toUpperCase();
}

function citizenView(grievance) {
    const plain = grievance.toObject ? grievance.toObject() : { ...grievance };
    for (const field of STAFF_ONLY_FIELDS) delete plain[field];
    if (plain.attachments) plain.attachments = plain.attachments.map(({ fileName, kind, originalName, size }) =>
        ({ fileName, kind, originalName, size }));
    plain.statusHistory = (plain.statusHistory || []).map(({ status, at }) => ({ status, at }));
    return plain;
}

// Create Grievance
router.post("/", checkLogin, asyncHandler(async (req, res) => {
    const body = req.body || {};
    const department = text(body.department);
    const description = text(body.description);
    const category = text(body.category) || undefined;
    const subcategory = text(body.subcategory) || undefined;
    const categories = CATEGORIES_BY_NAME[department];
    if (!categories) {
        return res.status(400).json({ error: "Choose a department from the list." });
    }
    if (!description || description.length > 5000) {
        return res.status(400).json({ error: "Enter a description of up to 5,000 characters.", fields: ["description"] });
    }
    if ((category && !categories[category]) || (subcategory && !categories[category]?.includes(subcategory))) {
        return res.status(400).json({ error: "Choose a category and subcategory from the list.", fields: ["category"] });
    }

    const names = attachmentNames(body);
    if (!names) return res.status(400).json({ error: "Choose up to three different attachments." });
    let draft;
    if (body.draftId !== undefined) {
        const Draft = require("../models/intake-draft");
        if (!mongoose.isObjectIdOrHexString(body.draftId)) return res.status(400).json({ error: "Invalid draft." });
        draft = await Draft.findOne({ _id: body.draftId, owner: req.user.user.email, expires: { $gt: new Date() } });
        if (!draft) return res.status(404).json({ error: "Draft expired or unavailable." });
        if (JSON.stringify(names) !== JSON.stringify(draft.files)) return res.status(400).json({ error: "Review the attachments again." });
        const existing = await Grievance.findOne({ intakeDraftId: draft.id, complainantEmail: req.user.user.email });
        if (existing) return res.status(201).json(citizenView(existing));
    }
    const files = await ownedUploads(names, req.user.user.email);
    if (!files) return res.status(400).json({ error: "Upload the document again before submitting." });

    // Possible spam is flagged for staff review, never rejected: the model
    // misclassifies many genuine complaints.
    const spam = assessSpam(description);
    const grievance = new Grievance({
        complainantName: req.user.user.name,
        complainantEmail: req.user.user.email,
        department,
        category,
        subcategory,
        remarks: text(body.remarks) || undefined,
        description,
        fileName: body.fileName ? names[0] : undefined,
        attachments: files.length ? files.map((f,i) => ({ ...describeFile(f), extracted: draft?.result.attachmentNotes[i] })) : undefined,
        originalDescription: draft?.original, intakeDraftId: draft?.id, intakeConfidence: draft?.result.confidence,
        urgency: draft?.result.urgency, urgencyReason: draft?.result.urgencyReason, extractedFacts: draft?.result.facts,
        isSpam: spam.spam,
        spamScore: Math.round(spam.probability * 1000) / 1000,
        spamReasons: spam.reasons,
        statusHistory: [{ status: "Complaint Filed", byName: req.user.user.name }],
    });
    const similar = require("../utils/ai/similar");
    try { [grievance.embedding] = await similar.vectors([grievance]); grievance.embeddingModel = similar.model(); }
    catch (e) { console.warn("Case embedding deferred (" + (e.status || e.name) + ")."); }
    if (!await claimUploads(files, grievance._id)) return res.status(400).json({ error: "This upload has already been used." });
    let saved;
    try {
        saved = await grievance.save();
    } catch (error) {
        if (files.length) await releaseUploads(grievance._id);
        if (error instanceof mongoose.Error.ValidationError) {
            return res.status(400).json({ error: "Check the grievance details.", fields: Object.keys(error.errors) });
        }
        throw error;
    }
    res.status(201).json(citizenView(saved));
}));

// Fetch the logged-in citizen's grievances
router.get("/", checkLogin, asyncHandler(async (req, res) => {
    const grievances = await Grievance.find({ complainantEmail: req.user.user.email }).sort({ createdAt: -1 });
    res.json(grievances.map(citizenView));
}));

// Insights for the logged-in staff member's department (admin app)
router.get("/stats", checkStaff, asyncHandler(async (req, res) => {
    const grievances = await Grievance.find({ department: req.staff.departmentName })
        .select("currentStatus category isSpam createdAt statusHistory").lean();

    const count = (items, key) => items.reduce((totals, item) => {
        const name = key(item);
        totals[name] = (totals[name] || 0) + 1;
        return totals;
    }, {});

    const now = new Date();
    const months = Array.from({ length: 8 }, (_, index) => {
        const date = new Date(now.getFullYear(), now.getMonth() - 7 + index, 1);
        return { key: `${date.getFullYear()}-${date.getMonth()}`, name: date.toLocaleString("en-IN", { month: "short" }), value: 0 };
    });
    for (const grievance of grievances) {
        const created = new Date(grievance.createdAt);
        const month = months.find((entry) => entry.key === `${created.getFullYear()}-${created.getMonth()}`);
        if (month) month.value += 1;
    }

    const buckets = [
        { name: "0–2 days", max: 2 }, { name: "3–7 days", max: 7 }, { name: "8–14 days", max: 14 },
        { name: "15–30 days", max: 30 }, { name: "31+ days", max: Infinity },
    ].map((bucket) => ({ ...bucket, value: 0 }));
    const resolutionDays = [];
    for (const grievance of grievances) {
        if (!["Resolution Provided", "Resolved"].includes(grievance.currentStatus)) continue;
        const resolved = (grievance.statusHistory || []).find((entry) => ["Resolution Provided", "Resolved"].includes(entry.status));
        if (!resolved) continue;
        const days = Math.max(0, (new Date(resolved.at) - new Date(grievance.createdAt)) / 86400000);
        resolutionDays.push(days);
        buckets.find((bucket) => days <= bucket.max).value += 1;
    }

    const byStatus = count(grievances, (g) => g.currentStatus);
    res.json({
        total: grievances.length,
        pending: grievances.filter((g) => !CLOSED_STATUSES.includes(g.currentStatus)).length,
        closed: grievances.filter((g) => CLOSED_STATUSES.includes(g.currentStatus)).length,
        spamFlagged: grievances.filter((g) => g.isSpam).length,
        byStatus: STATUSES.filter((status) => byStatus[status]).map((status) => ({ name: status, value: byStatus[status] })),
        byCategory: Object.entries(count(grievances, (g) => g.category || "Uncategorised"))
            .map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value),
        monthly: months.map(({ name, value }) => ({ name, value })),
        resolutionTime: buckets.map(({ name, value }) => ({ name, value })),
        averageResolutionDays: resolutionDays.length
            ? Math.round((resolutionDays.reduce((a, b) => a + b, 0) / resolutionDays.length) * 10) / 10 : null,
    });
}));

// Track a grievance by code. The complainant and staff of its department see
// everything; anyone else with the code sees only its status.
router.get("/grievanceCode/:grievanceCode", (req, res, next) => req.staff ? checkStaff(req, res, next) : next(), asyncHandler(async (req, res) => {
    const filter = { grievanceCode: codeParam(req) };
    if (req.staff) filter.department = req.staff.departmentName;
    const grievance = await Grievance.findOne(filter);
    if (!grievance) return res.status(404).json({ message: "Grievance not found" });
    if (req.staff && grievance.department === req.staff.departmentName) return res.json(grievance);
    if (req.user && grievance.complainantEmail === req.user.user.email) return res.json(citizenView(grievance));
    res.json(Object.fromEntries(PUBLIC_FIELDS.map((field) => [field, grievance[field]])));
}));

// Update status and/or the AI-assistance flag (staff of the grievance's department)
router.put("/grievanceCode/:grievanceCode", checkStaff, asyncHandler(async (req, res) => {
    const { currentStatus, aiResolved } = req.body || {};
    if (currentStatus === undefined && aiResolved === undefined) {
        return res.status(400).json({ message: "Send currentStatus, aiResolved, or both." });
    }
    if (currentStatus !== undefined && !STATUSES.includes(currentStatus)) {
        return res.status(400).json({ message: `currentStatus must be one of: ${STATUSES.join(", ")}` });
    }
    if (aiResolved !== undefined && typeof aiResolved !== "boolean") {
        return res.status(400).json({ message: "aiResolved must be true or false" });
    }
    const updateFields = {};
    if (currentStatus !== undefined) updateFields.currentStatus = currentStatus;
    if (aiResolved !== undefined) updateFields.aiResolved = aiResolved;
    const entry = { ...updateFields, status: currentStatus, byName: req.staffAccount.name, byEmail: req.staffAccount.email };
    delete entry.currentStatus;

    const grievance = await Grievance.findOneAndUpdate(
        { grievanceCode: codeParam(req), department: req.staff.departmentName },
        { $set: updateFields, $push: { statusHistory: entry } },
        { new: true, runValidators: true },
    );
    if (!grievance) return res.status(404).json({ message: "Grievance not found" });
    res.json(grievance);
}));

// Grievances for the logged-in staff member's department (admin app)
router.get("/allGrievances", checkStaff, asyncHandler(async (req, res) => {
    const grievances = await Grievance.find({ department: req.staff.departmentName }).sort({ createdAt: -1 });
    res.json(grievances);
}));

module.exports = router;
