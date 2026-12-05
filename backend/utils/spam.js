// Server-side copy of the citizen form's spam check, so it cannot be skipped
// by calling the API directly. Uses the local spam service (scripts/main.py).
const SPAM_SERVICE_URL = () => process.env.SPAM_SERVICE_URL || "http://127.0.0.1:8000/predict";

// Returns true or false, or null when the service could not be reached.
async function checkSpam(description) {
    try {
        const response = await fetch(SPAM_SERVICE_URL(), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ description }),
            signal: AbortSignal.timeout(5000),
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const result = await response.json();
        return result.spam === true;
    } catch (error) {
        console.warn(`Spam check unavailable (${error.name}: ${error.message}).`);
        return null;
    }
}

module.exports = { checkSpam };
