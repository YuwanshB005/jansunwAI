const mongoose = require("mongoose");
module.exports = mongoose.model("GrievanceMessage", new mongoose.Schema({
    grievanceCode: { type: String, index: true }, department: String, sender: String, authorName: String,
    body: String, kind: { type: String, enum: ["message","guidance","reopen"] }, steps: [String], sources: [mongoose.Schema.Types.Mixed],
    readByCitizenAt: Date, readByOfficerAt: Date, createdAt: Date,
}));
