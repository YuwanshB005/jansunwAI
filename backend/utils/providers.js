// Shared helpers for calling external AI providers (Gemini, AssemblyAI).

class ProviderError extends Error {
    constructor(status) {
        super(`Provider returned HTTP ${status}`);
        this.status = status;
    }
}

class MissingKeyError extends Error {
    constructor(variable) {
        super(`Set ${variable} in .env.local.`);
        this.variable = variable;
    }
}

async function providerJson(url, options, timeout = 12000) {
    const result = await fetch(url, { ...options, signal: AbortSignal.timeout(timeout) });
    if (!result.ok) {
        await result.body?.cancel();
        throw new ProviderError(result.status);
    }
    return result.status === 204 ? null : result.json();
}

// Sends `parts` (text and inline files) to Gemini and returns the answer text.
// `history` holds earlier turns of a conversation as Gemini contents
// ({ role: "user" | "model", parts }), oldest first.
async function geminiGenerate({ system, parts, history = [], maxOutputTokens = 700, timeout = 25000 }) {
    const key = process.env.GEMINI_API_KEY;
    if (!key) throw new MissingKeyError("GEMINI_API_KEY");
    const model = encodeURIComponent(process.env.GEMINI_MODEL || "gemini-3.5-flash-lite");
    const result = await providerJson(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
            method: "POST",
            headers: { "Content-Type": "application/json", "x-goog-api-key": key },
            body: JSON.stringify({
                systemInstruction: { parts: [{ text: system }] },
                contents: [...history, { role: "user", parts }],
                generationConfig: { maxOutputTokens },
            }),
        }, timeout);
    const answer = result.candidates?.[0]?.content?.parts?.filter(part => !part.thought)
        .map(part => part.text || "").join("").trim();
    if (!answer) throw new Error("No answer");
    return answer;
}

// Answers with both `message` and `detail`, since callers read either.
function reportFailure(res, provider, error) {
    if (error instanceof MissingKeyError) {
        return res.status(503).json({ message: error.message, detail: error.message });
    }
    const status = error instanceof ProviderError ? error.status : error.name;
    console.error(`${provider} request failed (${status}).`);
    const message = status === 429 ? "The AI provider limit was reached. Try again later."
        : `${provider} is unavailable. Check your local settings or try again.`;
    return res.status(status === 429 ? 429 : 502).json({ message, detail: message });
}

module.exports = { ProviderError, MissingKeyError, providerJson, geminiGenerate, reportFailure };
