// AI PDF Analyzer for the admin app's grievance page. Staff upload up to three
// PDFs ("init_rag"), then ask questions about them ("ask_question"). Gemini
// reads the PDFs directly. Documents are held in memory per staff session for
// 30 minutes and are never written to the database.
const express = require("express");
const multer = require("multer");
const { checkStaff } = require("../middlewares/auth");
const { MAX_UPLOAD_BYTES, isPdf } = require("../utils/files");
const { geminiGenerate, reportFailure } = require("../utils/providers");
const asyncHandler = require("../utils/async-handler");

const router = express.Router();
const SESSION_TTL_MS = 30 * 60 * 1000;
const MAX_SESSIONS = 50;
const MAX_FILES = 3;
const sessions = new Map();

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_UPLOAD_BYTES, files: MAX_FILES },
});

function pruneSessions(now = Date.now()) {
    for (const [sid, session] of sessions) {
        if (session.expires <= now) sessions.delete(sid);
    }
}

router.use(checkStaff, (_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
});

router.post("/init_rag", upload.array("pdf_files", MAX_FILES), (req, res) => {
    const files = req.files || [];
    if (!files.length) {
        return res.status(400).json({ message: "Please upload a PDF first!" });
    }
    if (!files.every((file) => isPdf(file.buffer))) {
        return res.status(400).json({ message: "Only PDF files can be analysed." });
    }
    pruneSessions();
    const sid = req.staff.sid;
    sessions.delete(sid);
    while (sessions.size >= MAX_SESSIONS) sessions.delete(sessions.keys().next().value);
    sessions.set(sid, {
        documents: files.map((file) => file.buffer.toString("base64")),
        expires: Date.now() + SESSION_TTL_MS,
    });
    res.json({ message: "The document is ready. Ask a question about it." });
});

router.post("/ask_question", asyncHandler(async (req, res) => {
    const query = typeof req.body?.query === "string" ? req.body.query.trim() : "";
    if (!query || query.length > 2000) {
        return res.status(400).json({ detail: "Enter a question up to 2,000 characters." });
    }
    pruneSessions();
    const session = sessions.get(req.staff.sid);
    if (!session) {
        return res.status(400).json({ detail: "Initialize the AI with a PDF first." });
    }
    session.expires = Date.now() + SESSION_TTL_MS;
    try {
        const answer = await geminiGenerate({
            system: "You help government grievance officers understand documents submitted with a grievance. "
                + "Answer only from the attached PDF documents. If the answer is not in them, say so. "
                + "Be concise and reply in plain text without Markdown. "
                + "Reply in the same language as the question.",
            parts: [
                ...session.documents.map((data) => ({ inlineData: { mimeType: "application/pdf", data } })),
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
