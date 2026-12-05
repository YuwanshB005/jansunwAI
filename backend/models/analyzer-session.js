const mongoose = require("mongoose");

// PDFs a staff member is asking the AI PDF Analyzer about. Stored in MongoDB
// (not memory) so it works across serverless instances; MongoDB deletes each
// session once `expiresAt` passes.
const analyzerSessionSchema = new mongoose.Schema({
    sid: { type: String, required: true, unique: true },
    documents: [Buffer],
    expiresAt: { type: Date, required: true, expires: 0 },
});

module.exports = mongoose.model("AnalyzerSession", analyzerSessionSchema);
