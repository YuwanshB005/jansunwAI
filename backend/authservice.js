const jwt = require('jsonwebtoken');

const secretkey = process.env.JWT_SECRET;
if (!secretkey) throw new Error('JWT_SECRET must be set');

const SESSION_SECONDS = 2 * 60 * 60;
const SESSION_MS = SESSION_SECONDS * 1000;

// The user record without its password hash, safe to put in a token or a response.
function toSafeUser(user) {
    const plain = typeof user?.toObject === 'function' ? user.toObject() : { ...user };
    delete plain.password;
    delete plain.__v;
    return plain;
}

function setUser(user) {
    return jwt.sign({ user: toSafeUser(user) }, secretkey, { algorithm: 'HS256', expiresIn: SESSION_SECONDS });
}

// Returns the token payload, or null for a missing, invalid, or expired token.
// Tokens issued before expiry was added carry no `exp` and are refused.
function getUser(token) {
    if (!token || typeof token !== 'string') return null;
    try {
        const payload = jwt.verify(token, secretkey, { algorithms: ['HS256'] });
        return payload?.exp && payload.user?._id ? payload : null;
    } catch {
        return null;
    }
}

module.exports = { setUser, getUser, toSafeUser, SESSION_MS };
