// Shared by the citizen chatbot and the staff assistants: the earlier turns a
// client sends back so follow-up questions have context. Only the most recent
// turns are kept, to bound the cost of each request.
const MAX_HISTORY = 20;
const MAX_TURN_CHARS = 4000;
const MAX_QUESTION_CHARS = 2000;

// Returns Gemini contents ({ role: "user" | "model", parts }), or null when
// the history is malformed.
function conversationHistory(raw) {
    if (raw === undefined) return [];
    if (!Array.isArray(raw)) return null;
    const turns = raw.slice(-MAX_HISTORY);
    if (turns.some((turn) => !["user", "assistant"].includes(turn?.role)
        || typeof turn.text !== "string" || !turn.text.trim() || turn.text.length > MAX_TURN_CHARS)) {
        return null;
    }
    const history = turns.map((turn) => ({ role: turn.role === "user" ? "user" : "model", parts: [{ text: turn.text }] }));
    // Gemini expects the conversation to start with the user.
    while (history[0]?.role === "model") history.shift();
    return history;
}

// Reads { question, history } from a request body, or answers 400 and
// returns null.
function readChatRequest(req, res) {
    const question = typeof req.body?.question === "string" ? req.body.question.trim() : "";
    if (!question || question.length > MAX_QUESTION_CHARS) {
        res.status(400).json({ message: "Enter a question up to 2,000 characters." });
        return null;
    }
    const history = conversationHistory(req.body.history);
    if (!history) {
        res.status(400).json({ message: "The conversation could not be read. Start a new conversation." });
        return null;
    }
    return { question, history };
}

module.exports = { conversationHistory, readChatRequest };
