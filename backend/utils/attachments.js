const { findStoredFile, uploadsBucket } = require("./files");
const mongoose = require("mongoose");

function attachmentNames(body) {
    const names = body.attachments ?? (body.fileName ? [body.fileName] : []);
    if (!Array.isArray(names) || names.length > 3 || new Set(names).size !== names.length ||
        !names.every(name => typeof name === "string" && name.length && name.length <= 200)) return null;
    return names;
}

async function ownedUploads(names, email) {
    const files = await Promise.all(names.map(findStoredFile));
    if (files.some(file => !file || file.metadata?.uploadedBy !== email || file.metadata.attached)) return null;
    return files;
}

function describeFile(file) {
    return { fileName: file.filename, originalName: file.metadata.originalName || file.filename,
        size: file.length, kind: file.metadata.contentType || "application/pdf" };
}

async function filePart(file) {
    const chunks = [];
    for await (const chunk of uploadsBucket().openDownloadStream(file._id)) chunks.push(chunk);
    return { inlineData: { mimeType: describeFile(file).kind, data: Buffer.concat(chunks).toString("base64") } };
}

// Each claim is conditional. Only release this filing's claims if another filing wins.
async function claimUploads(files, filingId) {
    if (!files.length) return true;
    const result = await mongoose.connection.db.collection("uploads.files").updateMany({
        _id: { $in: files.map(f => f._id) }, "metadata.attached": false,
    }, { $set: { "metadata.attached": true, "metadata.filingId": filingId } });
    if (result.modifiedCount === files.length) return true;
    await releaseUploads(filingId);
    return false;
}

function releaseUploads(filingId) {
    return mongoose.connection.db.collection("uploads.files").updateMany({ "metadata.filingId": filingId },
        { $set: { "metadata.attached": false }, $unset: { "metadata.filingId": "" } });
}

module.exports = { attachmentNames, ownedUploads, describeFile, filePart, claimUploads, releaseUploads };
