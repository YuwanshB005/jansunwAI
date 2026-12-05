const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');

const secretkey = process.env.JWT_SECRET;
if (!secretkey) throw new Error('JWT_SECRET must be set');

const SESSION_SECONDS = 2 * 60 * 60;
const SESSION_MS = SESSION_SECONDS * 1000;
const STAFF_SESSION_SECONDS = 8 * 60 * 60;
const STAFF_SESSION_MS = STAFF_SESSION_SECONDS * 1000;

// Both apps are served through same-origin dev proxies, so Lax cookies work
// and block cross-site posts. Secure is on in production (HTTPS).
const cookieOptions = {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
};

// The user record without its password hash, safe to put in a token or a response.
function toSafeUser(user) {
    const plain = typeof user?.toObject === 'function' ? user.toObject() : { ...user };
    delete plain.password;
    delete plain.__v;
    return plain;
}

function sign(payload, audience, expiresIn) {
    return jwt.sign(payload, secretkey, { algorithm: 'HS256', audience, expiresIn });
}

function verify(token, audience) {
    if (!token || typeof token !== 'string') return null;
    try {
        const payload = jwt.verify(token, secretkey, { algorithms: ['HS256'], audience });
        return payload?.exp ? payload : null;
    } catch {
        return null;
    }
}

function setUser(user) {
    return sign({ user: toSafeUser(user) }, 'citizen', SESSION_SECONDS);
}

// Returns the citizen token payload, or null for a missing, invalid, expired,
// or staff token.
function getUser(token) {
    const payload = verify(token, 'citizen');
    return payload?.user?._id ? payload : null;
}

function setStaff(staff, department) {
    return sign({
        staff: { _id: String(staff._id), name: staff.name, email: staff.email, department },
        sid: crypto.randomUUID(),
    }, 'staff', STAFF_SESSION_SECONDS);
}

function getStaff(token) {
    const payload = verify(token, 'staff');
    return payload?.staff?._id && payload.sid ? payload : null;
}

module.exports = {
    setUser, getUser, setStaff, getStaff, toSafeUser, cookieOptions, SESSION_MS, STAFF_SESSION_MS,
};
