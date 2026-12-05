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

// Answers with both `message` and `detail`, since callers read either.
function reportFailure(res, provider, error) {
    if (error instanceof MissingKeyError) {
        return res.status(503).json({ message: error.message, detail: error.message });
    }
    const status = error.status || error.name;
    console.error(`${provider} request failed (${status}).`);
    const message = status === 429 ? "The AI provider limit was reached. Try again later."
        : `${provider} is unavailable. Check your local settings or try again.`;
    return res.status(status === 429 ? 429 : 502).json({ message, detail: message });
}

module.exports = { ProviderError, MissingKeyError, providerJson, reportFailure };
