const express = require("express");
const bcrypt = require("bcryptjs");
const Staff = require("../models/staff");
const { setStaff, cookieOptions, STAFF_SESSION_MS } = require("../authservice");
const { checkStaff } = require("../middlewares/auth");
const { DEPARTMENTS } = require("../departments");
const asyncHandler = require("../utils/async-handler");

const router = express.Router();
// Compared against when the email is unknown, so both failures take as long.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 10);

function text(value) {
    return typeof value === "string" ? value.trim() : "";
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
    const staff = await Staff.findOne({ email });
    const valid = await bcrypt.compare(password, staff?.password || DUMMY_HASH);
    if (!staff || !valid) {
        return res.status(401).json({ message: "Incorrect email or password." });
    }
    if (staff.department !== "all" && staff.department !== department) {
        return res.status(403).json({ message: `This account reviews ${DEPARTMENTS[staff.department]} only.` });
    }
    res.cookie("staff_token", setStaff(staff, department), { ...cookieOptions, maxAge: STAFF_SESSION_MS });
    return res.json({ name: staff.name, email: staff.email, department, departmentName: DEPARTMENTS[department] });
}));

router.get("/me", checkStaff, (req, res) => {
    const { name, email, department, departmentName } = req.staff;
    res.json({ name, email, department, departmentName });
});

function logout(_req, res) {
    res.clearCookie("staff_token", cookieOptions);
    res.json({ message: "Logged out" });
}
router.post("/logout", logout);
router.get("/logout", logout);

module.exports = router;
