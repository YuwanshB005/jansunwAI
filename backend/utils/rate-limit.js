// Fixed-window rate limits stored in MongoDB, so they hold across serverless
// instances. Keys are per account (not per IP: behind the frontends' proxies
// many users can share one address).
const mongoose = require("mongoose");

const hitSchema = new mongoose.Schema({
    key: { type: String, required: true, index: true },
    at: { type: Date, default: Date.now, expires: 60 * 60 },
});
const RateLimitHit = mongoose.models.RateLimitHit || mongoose.model("RateLimitHit", hitSchema);

const LIMITS = {
    login: { limit: 5, windowMs: 15 * 60 * 1000, message: "Too many failed attempts. Try again in 15 minutes." },
    ai: { limit: 20, windowMs: 10 * 60 * 1000, message: "You have reached the AI assistant limit. Try again in a few minutes." },
    // Staff AI (summaries and both chats), per staff account.
    staffAi: { limit: 60, windowMs: 10 * 60 * 1000, message: "You have reached the AI assistant limit. Try again in a few minutes." },
    message: { limit: 30, windowMs: 10 * 60 * 1000, message: "Message limit reached. Try again in ten minutes." },
    contact: { limit: 3, windowMs: 60 * 60 * 1000, message: "You have sent several messages already. Please try again later." },
};

async function isLimited(kind, id) {
    const { limit, windowMs } = LIMITS[kind];
    const since = new Date(Date.now() - windowMs);
    return (await RateLimitHit.countDocuments({ key: `${kind}:${id}`, at: { $gt: since } })) >= limit;
}

function recordHit(kind, id) {
    return RateLimitHit.create({ key: `${kind}:${id}` });
}

function clearHits(kind, id) {
    return RateLimitHit.deleteMany({ key: `${kind}:${id}` });
}

function limitMessage(kind) {
    return LIMITS[kind].message;
}

module.exports = { isLimited, recordHit, clearHits, limitMessage, RateLimitHit };
