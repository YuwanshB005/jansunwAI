// AI PDF Analyzer for the admin app's grievance page. Staff upload up to three
// PDFs ("init_rag"), then ask questions about them ("ask_question"). Gemini
// reads the PDFs directly. Documents are kept for 30 minutes per staff session
// in MongoDB, which deletes them automatically.
const express = require("express");
const multer = require("multer");
const AnalyzerSession = require("../models/analyzer-session");
const { checkStaff } = require("../middlewares/auth");
const { MAX_UPLOAD_BYTES, isPdf } = require("../utils/files");
const { geminiGenerate, reportFailure } = require("../utils/providers");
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

router.post("/init_rag", upload.array("pdf_files", MAX_FILES), asyncHandler(async (req, res) => {
    const files = req.files || [];
    if (!files.length) {
        return res.status(400).json({ message: "Please upload a PDF first!" });
    }
    if (!files.every((file) => isPdf(file.buffer))) {
        return res.status(400).json({ message: "Only PDF files can be analysed." });
    }
    if (files.reduce((total, file) => total + file.size, 0) > MAX_UPLOAD_BYTES) {
        return res.status(413).json({ message: "PDF files must total 4 MB or less." });
    }
    await AnalyzerSession.findOneAndUpdate(
        { sid: req.staff.sid },
        { documents: files.map((file) => file.buffer), expiresAt: new Date(Date.now() + SESSION_TTL_MS) },
        { upsert: true },
    );
    res.json({ message: "The document is ready. Ask a question about it." });
}));

router.post("/ask_question", asyncHandler(async (req, res) => {
    const query = typeof req.body?.query === "string" ? req.body.query.trim() : "";
    if (!query || query.length > 2000) {
        return res.status(400).json({ detail: "Enter a question up to 2,000 characters." });
    }
    // TTL deletion runs about once a minute, so check expiry here as well.
    const session = await AnalyzerSession.findOneAndUpdate(
        { sid: req.staff.sid, expiresAt: { $gt: new Date() } },
        { expiresAt: new Date(Date.now() + SESSION_TTL_MS) },
        { new: true },
    );
    if (!session) {
        return res.status(400).json({ detail: "Initialize the AI with a PDF first." });
    }
    try {
        const answer = await geminiGenerate({
            system: "You help government grievance officers understand documents submitted with a grievance. "
                + "Answer only from the attached PDF documents. If the answer is not in them, say so. "
                + "Be concise and reply in plain text without Markdown. "
                + "Reply in the same language as the question.",
            parts: [
                ...session.documents.map((data) => ({ inlineData: { mimeType: "application/pdf", data: data.toString("base64") } })),
                { text: query },
            ],
            maxOutputTokens: 900,
            timeout: 45000,
        });
        res.json({ answer });
    } catch (error) {
        reportFailure(res, "Gemini", error);
    }
}));

module.exports = router;
