const mongoose = require("mongoose");

// The AI's intake result while the citizen reviews it. Filing checks the
// draft belongs to them; MongoDB deletes it after a day.
const intakeDraftSchema = new mongoose.Schema({
    owner: { type: String, required: true, index: true },
    original: String, // the citizen's own words
    files: [String],
    result: mongoose.Schema.Types.Mixed,
    expires: { type: Date, expires: 0 },
});

module.exports = mongoose.model("IntakeDraft", intakeDraftSchema);
