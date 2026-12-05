// Staff AI features for the admin app, all scoped to the department the
// officer logged in to:
// - a short summary of each genuine grievance (stored after the first request);
// - a chat about one grievance, which reads its attached PDF plus any extra
//   PDFs the officer adds (".../documents", kept 30 minutes per login);
// - a chat across the department's grievances (the "Ask AI" page).
const express = require("express");
const multer = require("multer");
const AnalyzerSession = require("../models/analyzer-session");
const Grievance = require("../models/grievance");
const { checkStaff } = require("../middlewares/auth");
const { MAX_UPLOAD_BYTES, isPdf } = require("../utils/files");
const { geminiGenerate, reportFailure } = require("../utils/providers");
const { readChatRequest } = require("../utils/chat");
const { attachedPdfPart, describeGrievance, summarizeGrievance, describeDepartment } = require("../utils/grievance-ai");
const { isLimited, recordHit, limitMessage } = require("../utils/rate-limit");
const asyncHandler = require("../utils/async-handler");

const router = express.Router();
const SESSION_TTL_MS = 30 * 60 * 1000;
const MAX_FILES = 3;

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_UPLOAD_BYTES, files: MAX_FILES },
});

router.use(checkStaff, (_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
});

// Every call that reaches Gemini counts towards the officer's limit.
async function withinAiLimit(req, res) {
    const id = String(req.staffAccount._id);
    if (await isLimited("staffAi", id)) {
        res.status(429).json({ message: limitMessage("staffAi") });
        return false;
    }
    await recordHit("staffAi", id);
    return true;
}

// The grievance, if it belongs to the officer's department; otherwise 404.
async function departmentGrievance(req, res) {
    const grievanceCode = String(req.params.grievanceCode || "").trim().toUpperCase();
    const grievance = await Grievance.findOne({ grievanceCode, department: req.staff.departmentName });
    if (!grievance) res.status(404).json({ message: "Grievance not found" });
    return grievance;
}

router.post("/grievance/:grievanceCode/summary", asyncHandler(async (req, res) => {
    const grievance = await departmentGrievance(req, res);
    if (!grievance) return;
    if (grievance.aiSummary) return res.json({ summary: grievance.aiSummary });
    // Possible spam is summarised only when the officer asks for it.
    if (grievance.isSpam && req.body?.includeSpam !== true) {
        return res.json({ summary: null, skipped: "spam" });
    }
    if (!await withinAiLimit(req, res)) return;
    try {
        res.json({ summary: await summarizeGrievance(grievance) });
    } catch (error) {
        reportFailure(res, "Gemini", error);
    }
}));

router.post("/grievance/:grievanceCode/documents", upload.array("pdf_files", MAX_FILES), asyncHandler(async (req, res) => {
    const grievance = await departmentGrievance(req, res);
    if (!grievance) return;
    const files = req.files || [];
    if (!files.length) {
        return res.status(400).json({ message: "Choose a PDF first." });
    }
    if (!files.every((file) => isPdf(file.buffer))) {
        return res.status(400).json({ message: "Only PDF files can be added." });
    }
    if (files.reduce((total, file) => total + file.size, 0) > MAX_UPLOAD_BYTES) {
        return res.status(413).json({ message: "PDF files must total 4 MB or less." });
    }
    await AnalyzerSession.findOneAndUpdate(
        { sid: req.staff.sid },
        {
            grievanceCode: grievance.grievanceCode,
            documents: files.map((file) => file.buffer),
            expiresAt: new Date(Date.now() + SESSION_TTL_MS),
        },
        { upsert: true },
    );
    res.json({ message: `Added ${files.length} PDF${files.length > 1 ? "s" : ""}. Ask about ${files.length > 1 ? "them" : "it"} in the chat.`, count: files.length });
}));

router.post("/grievance/:grievanceCode/chat", asyncHandler(async (req, res) => {
    const chat = readChatRequest(req, res);
    if (!chat) return;
    const grievance = await departmentGrievance(req, res);
    if (!grievance) return;
    if (!await withinAiLimit(req, res)) return;

    const attached = await attachedPdfPart(grievance);
    // Extra PDFs count only for the grievance they were added to, and only
    // until the session expires (TTL deletion runs about once a minute).
    const session = await AnalyzerSession.findOneAndUpdate(
        { sid: req.staff.sid, grievanceCode: grievance.grievanceCode, expiresAt: { $gt: new Date() } },
        { expiresAt: new Date(Date.now() + SESSION_TTL_MS) },
        { new: true },
    );
    const extra = (session?.documents || [])
        .map((data) => ({ inlineData: { mimeType: "application/pdf", data: data.toString("base64") } }));
    try {
        const answer = await geminiGenerate({
            system: "You help a government grievance officer work on one grievance. "
                + "Answer from the grievance details below and the attached PDF documents"
                + (extra.length ? ` (the citizen's document${attached ? " first, then " : ""}${extra.length} more added by the officer)` : "")
                + ". If the answer is not in them, say so in one sentence. Only when the officer asks how to handle "
                + "or respond to the grievance may you add general advice, marked as general advice. Use earlier "
                + "messages to understand follow-up questions. Be concise, plain text without Markdown. Answer in "
                + "the language of the officer's latest question: English unless that question is written in Hindi.\n\n"
                + describeGrievance(grievance, Boolean(attached)),
            history: chat.history,
            parts: [...(attached ? [attached] : []), ...extra, { text: chat.question }],
            maxOutputTokens: 900,
            timeout: 45000,
        });
        res.json({ answer });
    } catch (error) {
        reportFailure(res, "Gemini", error);
    }
}));

router.post("/department/chat", asyncHandler(async (req, res) => {
    const chat = readChatRequest(req, res);
    if (!chat) return;
    if (!await withinAiLimit(req, res)) return;
    const overview = await describeDepartment(req.staff.departmentName);
    try {
        const answer = await geminiGenerate({
            system: "You help a government grievance officer understand their department's grievances. "
                + "Answer only from the grievance list below: counts, trends, the oldest or most urgent cases, "
                + "and summaries of particular grievances. Mention grievance codes so the officer can open them. "
                + "If the list does not contain the answer, say so. When asked what to do, suggest practical next "
                + "steps for the officer based on the grievance's details (for example whom to contact, what to "
                + "check, and the citizen's deadline). Grievances marked possible spam may not be "
                + "genuine; say so when you include them. Use earlier messages to understand follow-up questions. "
                + "Be concise, plain text without Markdown. Answer in the language of the officer's latest question: "
                + "English unless that question is written in Hindi.\n\n" + overview,
            history: chat.history,
            parts: [{ text: chat.question }],
            maxOutputTokens: 1200,
            timeout: 45000,
        });
        res.json({ answer });
    } catch (error) {
        reportFailure(res, "Gemini", error);
    }
}));

module.exports = router;
