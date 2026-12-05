const crypto = require("node:crypto");
const mongoose = require("mongoose");

// Vercel rejects request bodies over 4.5 MB, so uploads stay under that.
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
const UNATTACHED_TTL_MS = 24 * 60 * 60 * 1000;

function uploadsBucket() {
    if (mongoose.connection.readyState !== 1) return null;
    return new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: "uploads" });
}

function isPdf(buffer) {
    return buffer.subarray(0, 5).toString("latin1") === "%PDF-";
}

// Letters, digits, dot, dash and underscore only: safe in a URL path and in a
// Content-Disposition header.
function safeFileName(name) {
    const cleaned = String(name || "").normalize("NFKC").replace(/[^\w.-]+/g, "_").replace(/^[._]+/, "").slice(0, 100);
    return cleaned || "document.pdf";
}

// Stored names get a random prefix so two uploads never share a name.
function storedFileName(originalName) {
    return `${crypto.randomBytes(8).toString("hex")}-${safeFileName(originalName)}`;
}

async function findStoredFile(filename) {
    const bucket = uploadsBucket();
    if (!bucket || typeof filename !== "string" || !filename) return null;
    const [file] = await bucket.find({ filename }).sort({ uploadDate: -1 }).limit(1).toArray();
    return file || null;
}

function markAttached(filename) {
    return mongoose.connection.db.collection("uploads.files")
        .updateOne({ filename }, { $set: { "metadata.attached": true } });
}

// Uploads never attached to a grievance (for example an abandoned form) are
// deleted after a day. Runs on each new upload; no scheduler needed.
async function deleteStaleUploads(limit = 20) {
    const bucket = uploadsBucket();
    if (!bucket) return 0;
    const cutoff = new Date(Date.now() - UNATTACHED_TTL_MS);
    const stale = await bucket.find({ "metadata.attached": false, uploadDate: { $lt: cutoff } }).limit(limit).toArray();
    for (const file of stale) await bucket.delete(file._id);
    return stale.length;
}

module.exports = {
    MAX_UPLOAD_BYTES, uploadsBucket, isPdf, safeFileName, storedFileName, findStoredFile, markAttached, deleteStaleUploads,
};
