const express = require("express");
const mongoose = require("mongoose");
const Grievance = require("../models/grievance");
const { checkLogin, checkStaff } = require("../middlewares/auth");
const { DEPARTMENT_NAMES } = require("../departments");
const { findStoredFile } = require("../utils/files");
const { checkSpam } = require("../utils/spam");
const asyncHandler = require("../utils/async-handler");

const { STATUSES } = Grievance;
const router = express.Router();

// What anyone holding a tracking code may see: no name, email or description.
const PUBLIC_FIELDS = ["grievanceCode", "department", "category", "subcategory", "currentStatus", "createdAt", "updatedAt"];

function text(value) {
    return typeof value === "string" ? value.trim() : "";
}

function codeParam(req) {
    return text(req.params.grievanceCode).toUpperCase();
}

function canSeeEverything(req, grievance) {
    return (req.staff && grievance.department === req.staff.departmentName)
        || (req.user && grievance.complainantEmail === req.user.user.email);
}

// Create Grievance
router.post("/", checkLogin, asyncHandler(async (req, res) => {
    const body = req.body || {};
    const department = text(body.department);
    const description = text(body.description);
    if (!DEPARTMENT_NAMES.includes(department)) {
        return res.status(400).json({ error: "Choose a department from the list." });
    }
    if (!description || description.length > 5000) {
        return res.status(400).json({ error: "Enter a description of up to 5,000 characters.", fields: ["description"] });
    }

    const fileName = text(body.fileName) || undefined;
    if (fileName) {
        const file = await findStoredFile(fileName);
        if (!file || file.metadata?.uploadedBy !== req.user.user.email) {
            return res.status(400).json({ error: "Upload the document again before submitting." });
        }
        if (await Grievance.exists({ fileName })) {
            return res.status(400).json({ error: "That document is already attached to another grievance." });
        }
    }

    const spam = await checkSpam(description);
    if (spam === null) {
        return res.status(503).json({ error: "The spam check is unavailable. Please try again shortly." });
    }
    if (spam) {
        return res.status(422).json({ error: "Spam detected! Cannot submit grievance." });
    }

    const grievance = new Grievance({
        complainantName: req.user.user.name,
        complainantEmail: req.user.user.email,
        department,
        category: text(body.category) || undefined,
        subcategory: text(body.subcategory) || undefined,
        remarks: text(body.remarks) || undefined,
        description,
        fileName,
    });
    try {
        res.status(201).json(await grievance.save());
    } catch (error) {
        if (error instanceof mongoose.Error.ValidationError) {
            return res.status(400).json({ error: "Check the grievance details.", fields: Object.keys(error.errors) });
        }
        throw error;
    }
}));

// Fetch the logged-in citizen's grievances
router.get("/", checkLogin, asyncHandler(async (req, res) => {
    const grievances = await Grievance.find({ complainantEmail: req.user.user.email }).sort({ createdAt: -1 });
    res.json(grievances);
}));

// Track a grievance by code. The complainant and staff of its department see
// everything; anyone else with the code sees only its status.
router.get("/grievanceCode/:grievanceCode", asyncHandler(async (req, res) => {
    const grievance = await Grievance.findOne({ grievanceCode: codeParam(req) });
    if (!grievance) return res.status(404).json({ message: "Grievance not found" });
    if (canSeeEverything(req, grievance)) return res.json(grievance);
    res.json(Object.fromEntries(PUBLIC_FIELDS.map((field) => [field, grievance[field]])));
}));

// Update Grievance Status (staff of the grievance's department)
router.put("/grievanceCode/:grievanceCode", checkStaff, asyncHandler(async (req, res) => {
    const { currentStatus, aiResolved } = req.body || {};
    if (!STATUSES.includes(currentStatus)) {
        return res.status(400).json({ message: `currentStatus must be one of: ${STATUSES.join(", ")}` });
    }
    if (aiResolved !== undefined && typeof aiResolved !== "boolean") {
        return res.status(400).json({ message: "aiResolved must be true or false" });
    }
    const updateFields = { currentStatus };
    if (aiResolved !== undefined) updateFields.aiResolved = aiResolved;

    const grievance = await Grievance.findOneAndUpdate(
        { grievanceCode: codeParam(req), department: req.staff.departmentName },
        { $set: updateFields },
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
