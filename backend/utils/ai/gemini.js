const { GoogleGenAI } = require("@google/genai");
const { MissingKeyError } = require("../providers");

function client() {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) throw new MissingKeyError("GEMINI_API_KEY");
    return new GoogleGenAI({ apiKey, httpOptions: { retryOptions: {
        attempts: 3, initialDelay: 1, maxDelay: 4, expBase: 2, httpStatusCodes: [429, 503],
    } } });
}

function turn({ system, parts, history = [], maxOutputTokens = 700, timeout = 25000, config = {} }) {
    return client().models.generateContent({
        model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
        contents: [...history, { role: "user", parts }],
        config: { systemInstruction: system, maxOutputTokens, httpOptions: { timeout }, ...config },
    });
}

async function geminiGenerate(request) {
    const response = await turn(request);
    if (!response.text?.trim()) throw new Error("Empty Gemini response");
    return response.text.trim();
}

async function structured(request, responseJsonSchema) {
    return JSON.parse(await geminiGenerate({ ...request, config: { responseMimeType: "application/json", responseJsonSchema } }));
}

async function embed(texts, taskType) {
    if (!texts.length) return [];
    const result = await client().models.embedContent({
        model: process.env.GEMINI_EMBED_MODEL || "gemini-embedding-001",
        contents: texts.map(text => ({ parts: [{ text }] })),
        config: { outputDimensionality: 768, taskType, httpOptions: { timeout: 30000 } },
    });
    const vectors = (result.embeddings || []).map(entry => entry.values);
    if (vectors.length !== texts.length || vectors.some(v => v?.length !== 768 || !v.every(Number.isFinite))) {
        throw new Error("Invalid embedding response");
    }
    return vectors;
}

module.exports = { geminiGenerate, structured, turn, embed };
