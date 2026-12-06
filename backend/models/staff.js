const mongoose = require("mongoose");
const { DEPARTMENT_KEYS } = require("../departments");

// A staff member reviews grievances for one department, or for any department
// ("all") chosen at login. "all" accounts can also manage other staff.
// The first account is created with `npm run create-staff`.
const staffSchema = new mongoose.Schema({
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 200 },
    password: { type: String, required: true },
    department: { type: String, required: true, enum: [...DEPARTMENT_KEYS, "all"] },
    active: { type: Boolean, default: true },
    // The shared demo officer (npm run seed-demo): any department, but no
    // staff management or contact messages.
    demo: { type: Boolean, default: false },
}, { timestamps: true });

module.exports = mongoose.model("Staff", staffSchema);
