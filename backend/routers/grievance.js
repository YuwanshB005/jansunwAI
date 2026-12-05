const express = require("express");
const mongoose = require("mongoose");
const Grievance = require("../models/grievance");
const { checkLogin } = require("../middlewares/auth");
const asyncHandler = require("../utils/async-handler");

const { STATUSES } = Grievance;
const router = express.Router();

function text(value) {
    return typeof value === "string" ? value.trim() : "";
}

function codeParam(req) {
    return text(req.params.grievanceCode).toUpperCase();
}

// Create Grievance
router.post("/", checkLogin, asyncHandler(async (req, res) => {
    const body = req.body || {};
    const grievance = new Grievance({
        complainantName: req.user.user.name,
        complainantEmail: req.user.user.email,
        department: text(body.department),
        category: text(body.category) || undefined,
        subcategory: text(body.subcategory) || undefined,
        remarks: text(body.remarks) || undefined,
        description: text(body.description),
        fileName: text(body.fileName) || undefined,
    });
    try {
        const saved = await grievance.save();
        res.status(201).json(saved);
    } catch (error) {
        if (error instanceof mongoose.Error.ValidationError) {
            return res.status(400).json({ error: "Enter the department and a description of up to 5,000 characters.",
                fields: Object.keys(error.errors) });
        }
        throw error;
    }
}));

// Fetch the logged-in citizen's grievances
router.get("/", checkLogin, asyncHandler(async (req, res) => {
    const grievances = await Grievance.find({ complainantEmail: req.user.user.email }).sort({ createdAt: -1 });
    res.json(grievances);
}));

// Fetch a Single Grievance by Code (public: used by the tracking page and the admin app)
router.get("/grievanceCode/:grievanceCode", asyncHandler(async (req, res) => {
    const grievance = await Grievance.findOne({ grievanceCode: codeParam(req) });
    if (!grievance) return res.status(404).json({ message: "Grievance not found" });
    res.json(grievance);
}));

// Update Grievance Status (admin app)
router.put("/grievanceCode/:grievanceCode", asyncHandler(async (req, res) => {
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
        { grievanceCode: codeParam(req) },
        { $set: updateFields },
        { new: true, runValidators: true },
    );
    if (!grievance) return res.status(404).json({ message: "Grievance not found" });
    res.json(grievance);
}));

// All grievances (admin app)
router.get("/allGrievances", asyncHandler(async (_req, res) => {
    const grievances = await Grievance.find({}).sort({ createdAt: -1 });
    res.json(grievances);
}));

module.exports = router;
