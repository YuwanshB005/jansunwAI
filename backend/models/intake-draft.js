const mongoose = require("mongoose");
module.exports = mongoose.model("IntakeDraft", new mongoose.Schema({
    owner: { type: String, required: true, index: true }, original: String,
    files: [String], result: mongoose.Schema.Types.Mixed, expires: { type: Date, expires: 0 },
}));
