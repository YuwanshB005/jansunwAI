const { getUser, getStaff } = require('../authservice');
const { DEPARTMENTS } = require('../departments');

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

function checkStaff(req, res, next) {
    if (!req.staff) {
        return res.status(401).json({ message: "Staff login required." });
    }
    next();
}

module.exports = { readSessions, checkLogin, checkStaff };
