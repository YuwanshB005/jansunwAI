const { grounded } = require("../utils/ai/knowledge");
const prompt = require("../utils/ai/prompt");
const express = require("express");
const { providerJson, reportFailure } = require("../utils/providers");
const { checkLogin } = require("../middlewares/auth");
const { isLimited, recordHit, limitMessage } = require("../utils/rate-limit");
const asyncHandler = require("../utils/async-handler");
const { DEPARTMENT_LIST } = require("../departments");
const { readChatRequest } = require("../utils/chat");

const router = express.Router();
const assembly = "https://api.assemblyai.com/v2";

// Logged-in citizens only, with a per-user limit, since every call costs money.
router.use(checkLogin, asyncHandler(async (req, res, next) => {
    res.set("Cache-Control", "no-store");
    const userId = String(req.user.user._id);
    if (await isLimited("ai", userId)) {
        return res.status(429).json({ message: limitMessage("ai") });
    }
    await recordHit("ai", userId);
    next();
}));

// What the chatbot knows about this portal, built from the same department
// list the grievance form uses so the two always agree.
const CHAT_INSTRUCTIONS = [prompt("citizen"), ...DEPARTMENT_LIST.map(({ name, categories }) =>
    `- ${name}: ${Object.entries(categories).map(([key, values]) => `${key} (${values.join(", ")})`).join("; ")}`)].join("\n");

router.post("/chat", async (req, res) => {
    const chat = readChatRequest(req, res);
    if (!chat) return;
    const { question, history } = chat;
    try {
        const result = await grounded({
            history,
            system: CHAT_INSTRUCTIONS,
            parts: [{ text: question }],
        });
        res.json(result);
    } catch (error) {
        reportFailure(res, "Gemini", error);
    }
});

router.post("/intake", asyncHandler(async (req, res) => {
    try {
        res.json(await require("../utils/ai/intake").prepareDraft(req.body || {}, req.user.user.email));
    } catch (error) {
        if (error.input) return res.status(400).json({ message: error.message });
        reportFailure(res, "Gemini", error);
    }
}));

router.post("/voice", express.raw({ type: ["audio/*", "video/webm", "application/octet-stream"], limit: "4mb" }),
    async (req, res) => {
        if (!Buffer.isBuffer(req.body) || !req.body.length) {
            return res.status(400).json({ message: "Record a short audio clip first." });
        }
        const key = process.env.ASSEMBLYAI_API_KEY;
        if (!key) return res.status(503).json({ message: "Set ASSEMBLYAI_API_KEY in .env.local." });
        const headers = { authorization: key };
        let endpoint;
        try {
            const upload = await providerJson(`${assembly}/upload`, {
                method: "POST", headers: { ...headers, "Content-Type": "application/octet-stream" }, body: req.body,
            });
            const started = await providerJson(`${assembly}/transcript`, {
                method: "POST", headers: { ...headers, "Content-Type": "application/json" },
                body: JSON.stringify({ audio_url: upload.upload_url, language_code: "hi", speech_models: ["universal-2"] }),
            });
            if (!started.id) throw new Error("No transcript ID");
            endpoint = `${assembly}/transcript/${encodeURIComponent(started.id)}`;
            const deadline = Date.now() + 45000;
            while (Date.now() < deadline) {
                const transcript = await providerJson(endpoint, { headers }, Math.min(8000, deadline - Date.now()));
                if (transcript.status === "completed") return res.json({ text: transcript.text || "" });
                if (transcript.status === "error") throw new Error("Transcription failed");
                await new Promise(resolve => setTimeout(resolve, 1500));
            }
            throw new Error("Transcription timed out");
        } catch (error) {
            reportFailure(res, "AssemblyAI", error);
        } finally {
            if (endpoint) {
                await providerJson(endpoint, { method: "DELETE", headers }, 4000)
                    .catch(() => console.warn("AssemblyAI transcript cleanup could not complete."));
            }
        }
    });

router.use((error, _req, res, next) => {
    if (error.type !== "entity.too.large") return next(error);
    res.status(413).json({ message: "Record a shorter audio clip." });
});

module.exports = router;
