const mongoose = require("mongoose");

// One message in a citizen–officer conversation. "guidance" carries the
// officer's resolution checklist; "reopen" records "Still not solved".
const grievanceMessageSchema = new mongoose.Schema({
    grievanceCode: { type: String, index: true },
    department: String,
    sender: String, // "citizen" or "officer"
    authorName: String,
    body: String,
    kind: { type: String, enum: ["message", "guidance", "reopen"] },
    steps: [String],
    sources: [mongoose.Schema.Types.Mixed], // verified rulebook citations
    readByCitizenAt: Date,
    readByOfficerAt: Date,
    createdAt: Date,
});

module.exports = mongoose.model("GrievanceMessage", grievanceMessageSchema);
