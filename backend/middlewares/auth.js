const { getUser, getStaff } = require('../authservice');
const { DEPARTMENTS } = require('../departments');
const Staff = require('../models/staff');
const asyncHandler = require('../utils/async-handler');

// Attach whichever sessions the request carries, without requiring either.
function readSessions(req, _res, next) {
    req.user = getUser(req.cookies?.token) || undefined;
    const staff = getStaff(req.cookies?.staff_token);
    if (staff) {
        req.staff = { ...staff.staff, sid: staff.sid, departmentName: DEPARTMENTS[staff.staff.department] };
    }
    next();
}

function checkLogin(req, res, next) {
    if (!req.user) {
        return res.status(401).json({ message: "Please log in again." });
    }
    next();
}

// Staff sessions are rechecked against the database, so deactivating an
// account (or moving it to another department) takes effect immediately.
const checkStaff = asyncHandler(async (req, res, next) => {
    const account = req.staff && await Staff.findById(req.staff._id).select("name email department active demo").lean();
    const coversDepartment = account && (account.department === "all" || account.department === req.staff.department);
    if (!account?.active || !coversDepartment) {
        return res.status(401).json({ message: "Staff login required." });
    }
    req.staffAccount = account;
    next();
});

// Only "all departments" accounts manage other staff.
function checkStaffAdmin(req, res, next) {
    if (req.staffAccount?.demo) {
        return res.status(403).json({ message: "Staff management isn't available in the demo." });
    }
    if (req.staffAccount?.department !== "all") {
        return res.status(403).json({ message: "Only all-department administrators can manage staff." });
    }
    next();
}

module.exports = { readSessions, checkLogin, checkStaff, checkStaffAdmin };
