const express = require("express");
const { providerJson, geminiGenerate, reportFailure } = require("../utils/providers");

const router = express.Router();
const assembly = "https://api.assemblyai.com/v2";
const localOrigins = new Set([
    "http://localhost:5173", "http://127.0.0.1:5173",
]);

router.use((req, res, next) => {
    const origin = req.get("Origin");
    if (!["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress)
        || req.get("X-Jansunwai-Local") !== "1" || (origin && !localOrigins.has(origin))) {
        return res.status(403).json({ message: "Open the local citizen app to use the chatbot." });
    }
    res.set("Cache-Control", "no-store");
    next();
});

router.post("/chat", async (req, res) => {
    const question = typeof req.body?.question === "string" ? req.body.question.trim() : "";
    if (!question || question.length > 2000) {
        return res.status(400).json({ message: "Enter a question up to 2,000 characters." });
    }
    try {
        const answer = await geminiGenerate({
            system: "Explain general steps for filing a grievance in India. "
                + "Keep the answer brief and do not invent official contact details. "
                + "Reply in the same language and script as the question: English for an English question, "
                + "Hindi for a Hindi question.",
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
