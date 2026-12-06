const mongoose = require("mongoose");
const { Chunk } = require("../../models/knowledge");
const { DEPARTMENT_NAMES } = require("../../departments");
const { embed, geminiGenerate } = require("./gemini");
const prompt = require("./prompt");
const index = "knowledge_by_department";
const unavailable = "The official rulebook isn't available yet.";

function localDatabase() {
    const host = mongoose.connection.host;
    return ["localhost", "127.0.0.1", "::1", "mongo"].includes(host) || process.env.NODE_ENV === "test";
}

function cosine(a, b) {
    let product = 0, aa = 0, bb = 0;
    for (let i = 0; i < a.length; i++) {
        product += a[i] * b[i]; aa += a[i] ** 2; bb += b[i] ** 2;
    }
    return product / (Math.sqrt(aa * bb) || 1);
}

async function searchRules(question, department, limit = 6) {
    const filter = { department: department || { $in: DEPARTMENT_NAMES } };
    if (!await Chunk.exists(filter)) return { available: false, passages: [] };
    const [queryVector] = await embed([question], "RETRIEVAL_QUERY");
    let passages;
    if (localDatabase()) {
        passages = (await Chunk.find(filter).lean()).map(p => ({ ...p, score: cosine(queryVector, p.embedding) }))
            .sort((a, b) => b.score - a.score).slice(0, limit);
    } else {
        passages = await Chunk.aggregate([{ $vectorSearch: { index, path: "embedding", queryVector, filter,
            numCandidates: Math.max(100, limit * 20), limit } }, { $project: { embedding: 0 } }]);
    }
    return { available: passages.length > 0, passages: passages.map(({ title, url, page, text, sourceId }) =>
        ({ title, url, page, text, sourceId })) };
}

async function lookup(question, department) {
    try { return await searchRules(question, department); }
    catch (error) {
        console.warn("Rulebook lookup unavailable (" + (error.status || error.name) + ").");
        return { available: false, passages: [] };
    }
}

function sourceContext(result) {
    return prompt("rules") + "\n" + (result.available ? result.passages.map((p,i) =>
        `[${i+1}] ${p.title}, page ${p.page}\n${p.text}`).join("\n\n") : unavailable);
}

function citedAnswer(answer, passages) {
    const used = new Set();
    // Markers may list several sources, e.g. [1, 3]; unknown numbers are dropped.
    const text = answer.replace(/\[(\d+(?:\s*,\s*\d+)*)\]/g, (_marker, list) => {
        const known = list.split(",").map(Number).filter((n) => passages[n - 1]);
        known.forEach((n) => used.add(n));
        return known.length ? `[${known.join(", ")}]` : "";
    });
    return { answer: text, sources: [...used].sort((a,b) => a-b).map(n => {
        const { sourceId, title, page, url } = passages[n-1]; return { n, sourceId, title, page, url };
    }) };
}

async function grounded(request, department) {
    const result = await lookup(request.parts.at(-1).text, department);
    const answer = await geminiGenerate({ ...request, system: request.system + "\n\n" + sourceContext(result) });
    return citedAnswer(answer, result.passages);
}

module.exports = { index, localDatabase, cosine, searchRules, lookup, sourceContext, citedAnswer, grounded, unavailable };
