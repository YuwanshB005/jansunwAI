const { createHash } = require("node:crypto");

function vector(text) {
    const hash = createHash("sha256").update(text).digest();
    return Array.from({ length: 768 }, (_, i) => (hash[i % hash.length] - 128) / 128);
}

function fakeGemini(body) {
    if (body.requests) return { embeddings: body.requests.map(r => ({ values: vector(r.content.parts[0].text) })) };
    const question = body.contents.at(-1).parts.at(-1).text || "";
    let part = { text: "Answer to: " + question };
    if (body.generationConfig?.responseMimeType === "application/json") part = { text: JSON.stringify({ answer: question }) };
    if (body.generationConfig?.responseJsonSchema?.properties?.urgency) {
        part = { text: JSON.stringify({ department: "Posts", category: "Delivery", subcategory: "Delayed delivery",
            confidence: 0.9, reason: "Postal delivery", description: question, urgency: "normal", urgencyReason: "Delayed parcel",
            facts: { referenceNumbers: ["EI123456789IN"], dates: [], amounts: [], places: [] }, followUps: ["When did you book it?"],
            attachmentNotes: body.contents.at(-1).parts.filter(p => p.inlineData).map(() => "Receipt EI123456789IN") }) };
    }
    if (body.tools?.length && question === "Call the test tool") part = { functionCall: { name: "lookup", args: {} } };
    return { candidates: [{ content: { role: "model", parts: [part] } }] };
}

module.exports = { fakeGemini };
