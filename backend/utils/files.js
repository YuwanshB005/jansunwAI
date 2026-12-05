const crypto = require("node:crypto");
const mongoose = require("mongoose");

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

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

module.exports = { MAX_UPLOAD_BYTES, uploadsBucket, isPdf, safeFileName, storedFileName, findStoredFile };
