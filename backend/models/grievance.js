const crypto = require("node:crypto");
const mongoose = require("mongoose");

// "Resolution Provided" is what both apps use for a closed grievance;
// "Resolved" is kept so older records still validate.
const STATUSES = ["Complaint Filed", "Under Review", "Investigation", "Resolution Provided", "Resolved", "Rejected"];
const CLOSED_STATUSES = ["Resolution Provided", "Resolved", "Rejected"];

// One entry per change: who changed what, and when (audit trail).
const historySchema = new mongoose.Schema({
  status: { type: String, enum: STATUSES },
  aiResolved: Boolean,
  byName: String,
  byEmail: String,
  at: { type: Date, default: Date.now },
}, { _id: false });

const GrievanceSchema = new mongoose.Schema({
  grievanceCode: { type: String, unique: true },
  complainantName: String,
  complainantEmail: { type: String, index: true },
  dateOfReceipt: Date,
  department: { type: String, required: true, trim: true, maxlength: 200, index: true },
  category: { type: String, trim: true, maxlength: 100 },
  subcategory: { type: String, trim: true, maxlength: 100 },
  remarks: { type: String, trim: true, maxlength: 1000 },
  percentageCompletion: Number,
  // Set by the server's spam assessment; grievances are flagged, never blocked.
  isSpam: { type: Boolean, default: false },
  spamScore: Number,
  spamReasons: [String],
  aiResolved: { type: Boolean, default: false },
  // Short AI summary for staff, made the first time staff open the grievance.
  aiSummary: { type: String, maxlength: 3000 },
  aiSummaryAt: Date,
  description: { type: String, required: true, trim: true, maxlength: 5000 },
  embedding: { type: [Number], default: undefined, select: false }, embeddingModel: { type: String, select: false },
  originalDescription: String, intakeConfidence: Number, urgency: String, urgencyReason: String,
  extractedFacts: mongoose.Schema.Types.Mixed, intakeDraftId: { type: String, unique: true, sparse: true },
  attachments: { type: [new mongoose.Schema({
    fileName: String, kind: String, originalName: String, size: Number, extracted: mongoose.Schema.Types.Mixed,
  }, { _id: false })], default: undefined },
  fileName: { type: String, trim: true, maxlength: 200 },
  pendingMessage: mongoose.Schema.Types.Mixed, awaitingFeedback: Boolean, feedback: String,
  currentStatus: { type: String, enum: STATUSES, default: "Complaint Filed" },
  statusHistory: [historySchema],
}, { timestamps: true });

// A random suffix makes tracking codes hard to guess; anyone with a code can
// read the grievance's status, because the public tracking page needs no login.
GrievanceSchema.pre("save", function () {
  if (!this.grievanceCode) {
    this.grievanceCode = `GRV-${Date.now()}-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
  }
});

const Grievance = mongoose.model("Grievance", GrievanceSchema);
module.exports = Grievance;
module.exports.STATUSES = STATUSES;
module.exports.CLOSED_STATUSES = CLOSED_STATUSES;
