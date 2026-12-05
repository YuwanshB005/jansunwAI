const mongoose = require("mongoose");

// Extra PDFs a staff member added to one grievance's AI chat. Stored in MongoDB
// (not memory) so it works across serverless instances; MongoDB deletes each
// session once `expiresAt` passes.
const analyzerSessionSchema = new mongoose.Schema({
    sid: { type: String, required: true, unique: true },
    grievanceCode: { type: String, required: true },
    documents: [Buffer],
    expiresAt: { type: Date, required: true, expires: 0 },
});

module.exports = mongoose.model("AnalyzerSession", analyzerSessionSchema);
