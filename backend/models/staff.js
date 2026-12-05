const mongoose = require("mongoose");
const { DEPARTMENT_KEYS } = require("../departments");

// A staff member reviews grievances for one department, or for any department
// ("all") chosen at login. Accounts are created with `npm run create-staff`.
const staffSchema = new mongoose.Schema({
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true },
    department: { type: String, required: true, enum: [...DEPARTMENT_KEYS, "all"] },
}, { timestamps: true });

module.exports = mongoose.model("Staff", staffSchema);
