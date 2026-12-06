const express = require("express");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const Staff = require("../models/staff");
const { setStaff, cookieOptions, STAFF_SESSION_MS } = require("../authservice");
const { checkStaff, checkStaffAdmin } = require("../middlewares/auth");
const { DEPARTMENTS, DEPARTMENT_KEYS } = require("../departments");
const { isLimited, recordHit, clearHits, limitMessage } = require("../utils/rate-limit");
const asyncHandler = require("../utils/async-handler");

const router = express.Router();
const MIN_PASSWORD = 10;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Compared against when the email is unknown, so both failures take as long.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 10);

function text(value) {
    return typeof value === "string" ? value.trim() : "";
}

function publicStaff(staff) {
    const { _id, name, email, department, active, createdAt } = staff;
    return { _id, name, email, department, departmentName: DEPARTMENTS[department] || "All departments", active, createdAt };
}

router.post("/login", asyncHandler(async (req, res) => {
    const email = text(req.body?.email).toLowerCase();
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    const department = text(req.body?.department);
    if (!email || !password || !department) {
        return res.status(400).json({ message: "Please fill in all fields." });
    }
    if (!DEPARTMENTS[department]) {
        return res.status(400).json({ message: "Choose a department from the list." });
    }
    if (await isLimited("login", `staff:${email}`)) {
        return res.status(429).json({ message: limitMessage("login") });
    }
    const staff = await Staff.findOne({ email });
    const valid = await bcrypt.compare(password, staff?.password || DUMMY_HASH);
    if (!staff || !valid || !staff.active) {
        await recordHit("login", `staff:${email}`);
        return res.status(401).json({ message: "Incorrect email or password." });
    }
    if (staff.department !== "all" && staff.department !== department) {
        return res.status(403).json({ message: `This account reviews ${DEPARTMENTS[staff.department]} only.` });
    }
    await clearHits("login", `staff:${email}`);
    res.cookie("staff_token", setStaff(staff, department), { ...cookieOptions, maxAge: STAFF_SESSION_MS });
    return res.json({ name: staff.name, email: staff.email, department, departmentName: DEPARTMENTS[department] });
}));

// One-click login to the shared demo officer, for any department.
router.post("/demo", asyncHandler(async (req, res) => {
    const department = text(req.body?.department) || "posts";
    if (!DEPARTMENTS[department]) {
        return res.status(400).json({ message: "Choose a department from the list." });
    }
    const staff = await Staff.findOne({ demo: true, active: true });
    if (!staff) return res.status(404).json({ message: "The demo isn't set up yet." });
    res.cookie("staff_token", setStaff(staff, department), { ...cookieOptions, maxAge: STAFF_SESSION_MS });
    return res.json({ name: staff.name, email: staff.email, department, departmentName: DEPARTMENTS[department] });
}));

router.get("/me", checkStaff, (req, res) => {
    const { department, departmentName } = req.staff;
    const { name, email, demo = false } = req.staffAccount;
    res.json({ name, email, department, departmentName, demo, canManageStaff: req.staffAccount.department === "all" && !demo });
});

function logout(_req, res) {
    res.clearCookie("staff_token", cookieOptions);
    res.json({ message: "Logged out" });
}
router.post("/logout", logout);
router.get("/logout", logout);

// Staff management (all-department administrators only)
router.get("/", checkStaff, checkStaffAdmin, asyncHandler(async (_req, res) => {
    const staff = await Staff.find({}).sort({ name: 1 }).lean();
    res.json(staff.map(publicStaff));
}));

router.post("/", checkStaff, checkStaffAdmin, asyncHandler(async (req, res) => {
    const name = text(req.body?.name);
    const email = text(req.body?.email).toLowerCase();
    const department = text(req.body?.department);
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    if (!name || !EMAIL.test(email)) {
        return res.status(422).json({ message: "Enter a name and a valid email." });
    }
    if (![...DEPARTMENT_KEYS, "all"].includes(department)) {
        return res.status(422).json({ message: "Choose a department." });
    }
    if (password.length < MIN_PASSWORD) {
        return res.status(422).json({ message: `Use a password of at least ${MIN_PASSWORD} characters.` });
    }
    try {
        const staff = await Staff.create({ name, email, department, password: await bcrypt.hash(password, 10) });
        res.status(201).json(publicStaff(staff));
    } catch (error) {
        if (error?.code === 11000) return res.status(409).json({ message: "A staff account with this email already exists." });
        throw error;
    }
}));

router.patch("/:id", checkStaff, checkStaffAdmin, asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: "Staff member not found." });
    const updates = {};
    if (req.body?.active !== undefined) {
        if (typeof req.body.active !== "boolean") return res.status(422).json({ message: "active must be true or false." });
        if (!req.body.active && String(req.params.id) === String(req.staffAccount._id)) {
            return res.status(422).json({ message: "You cannot deactivate your own account." });
        }
        updates.active = req.body.active;
    }
    if (req.body?.password !== undefined) {
        if (typeof req.body.password !== "string" || req.body.password.length < MIN_PASSWORD) {
            return res.status(422).json({ message: `Use a password of at least ${MIN_PASSWORD} characters.` });
        }
        updates.password = await bcrypt.hash(req.body.password, 10);
    }
    if (!Object.keys(updates).length) return res.status(400).json({ message: "Nothing to update." });
    const staff = await Staff.findByIdAndUpdate(req.params.id, { $set: updates }, { new: true, runValidators: true });
    if (!staff) return res.status(404).json({ message: "Staff member not found." });
    res.json(publicStaff(staff));
}));

module.exports = router;
