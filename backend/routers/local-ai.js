const express = require("express");
const { providerJson, geminiGenerate, reportFailure } = require("../utils/providers");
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
const PORTAL_GUIDE = [
    "This portal is Jansunwai. Citizens file a grievance from their dashboard: open "
        + "\"File a grievance\", choose the department, then pick a main category and a subcategory, "
        + "describe the problem, and optionally attach a PDF of up to 4 MB. Each grievance gets a code "
        + "starting with GRV- that can be tracked under \"Track a grievance\", with or without logging in.",
    "These are the only departments on this portal, with their main categories and subcategories:",
    ...DEPARTMENT_LIST.map(({ name, categories }) => `- ${name}: ${Object.entries(categories)
        .map(([category, subcategories]) => `${category} (${subcategories.join(", ")})`).join("; ")}`),
    "When the citizen asks where or how to file, name the exact department, main category and subcategory "
        + "from this list, spelled as above. Never invent a department or category.",
    "If nothing on the list fits (for example an electricity bill), tell the citizen directly that Jansunwai "
        + "has no department for it, and point them to where such complaints usually go, such as their state "
        + "electricity distribution company or the national CPGRAMS portal (pgportal.gov.in).",
    "When asked what to attach, name the documents that prove this citizen's particular problem, "
        + "tailored to it rather than a generic list (for a lost speed post parcel, say: the booking receipt "
        + "with the tracking number and a screenshot of the tracking status). Remind them to combine the "
        + "documents into one PDF of up to 4 MB.",
].join("\n");

const CHAT_INSTRUCTIONS = [
    "You are a chat assistant that explains general steps for filing a grievance in India.",
    "Use the earlier messages in the conversation to understand follow-up questions.",
    "Keep the answer brief and do not invent official contact details.",
    "Reply in the same language and script as the question: English for an English question, "
        + "Hindi for a Hindi question. Keep department, category and subcategory names exactly as listed.",
    PORTAL_GUIDE,
].join("\n\n");

router.post("/chat", async (req, res) => {
    const chat = readChatRequest(req, res);
    if (!chat) return;
    const { question, history } = chat;
    try {
        const answer = await geminiGenerate({
            history,
            system: CHAT_INSTRUCTIONS,
            parts: [{ text: question }],
        });
        res.json({ answer });
    } catch (error) {
        reportFailure(res, "Gemini", error);
    }
});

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
