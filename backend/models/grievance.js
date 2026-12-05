const crypto = require("node:crypto");
const mongoose = require("mongoose");

// "Resolution Provided" is what both apps use for a closed grievance;
// "Resolved" is kept so older records still validate.
const STATUSES = ["Complaint Filed", "Under Review", "Investigation", "Resolution Provided", "Resolved", "Rejected"];

const GrievanceSchema = new mongoose.Schema({
  grievanceCode: { type: String, unique: true },
  complainantName: String,
  complainantEmail: String,
  dateOfReceipt: Date,
  department: { type: String, required: true, trim: true, maxlength: 200 },
  category: { type: String, trim: true, maxlength: 100 },
  subcategory: { type: String, trim: true, maxlength: 100 },
  remarks: { type: String, trim: true, maxlength: 1000 },
  percentageCompletion: Number,
  isSpam: { type: Boolean, default: false },
  aiResolved: { type: Boolean, default: false },
  description: { type: String, required: true, trim: true, maxlength: 5000 },
  fileName: { type: String, trim: true, maxlength: 200 },
  currentStatus: { type: String, enum: STATUSES, default: "Complaint Filed" },
}, { timestamps: true });

// A random suffix makes tracking codes hard to guess; anyone with a code can
// read the grievance, because the public tracking page needs no login.
GrievanceSchema.pre("save", function () {
  if (!this.grievanceCode) {
    this.grievanceCode = `GRV-${Date.now()}-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
  }
});

const Grievance = mongoose.model("Grievance", GrievanceSchema);
module.exports = Grievance;
module.exports.STATUSES = STATUSES;
