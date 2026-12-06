const { structured } = require("./gemini");
const prompt = require("./prompt");
const { CATEGORIES_BY_NAME, DEPARTMENT_NAMES } = require("../../departments");
const { attachmentNames, ownedUploads, filePart } = require("../attachments");
const Draft = require("../../models/intake-draft");

const string = { type: "string" };
const list = { type: "array", items: string };
const levels = ["low", "normal", "high", "critical"];
const factKeys = ["referenceNumbers", "amounts", "dates", "places"];
function object(properties) { return { type: "object", properties, required: Object.keys(properties), additionalProperties: false }; }
const schema = object({
    department: { type: "string", enum: DEPARTMENT_NAMES }, category: string, subcategory: string,
    confidence: { type: "number", minimum: 0, maximum: 1 }, reason: string, description: string,
    facts: object(Object.fromEntries(factKeys.map(key => [key, list]))), followUps: list,
    urgency: { type: "string", enum: levels }, urgencyReason: string, attachmentNotes: list,
});
const validList = (value, max) => Array.isArray(value) && value.length <= max && value.every(s => typeof s === "string" && s.length <= 1000);

async function analyze(description, parts = []) {
    const result = await structured({ system: prompt("intake") + "\n" + JSON.stringify(CATEGORIES_BY_NAME),
        parts: [...parts, { text: description || "Read the attached evidence." }], maxOutputTokens: 2200, timeout: 45000 }, schema);
    if (!DEPARTMENT_NAMES.includes(result.department) || !Object.hasOwn(CATEGORIES_BY_NAME[result.department], result.category) ||
        !CATEGORIES_BY_NAME[result.department][result.category].includes(result.subcategory) ||
        !Number.isFinite(result.confidence) || result.confidence < 0 || result.confidence > 1 ||
        !levels.includes(result.urgency) || ![result.description,result.reason,result.urgencyReason].every(s => typeof s === "string" && s.trim() && s.length <= 5000) ||
        !validList(result.followUps, 5) || !validList(result.attachmentNotes, 3) || result.attachmentNotes.length !== parts.length ||
        !factKeys.every(k => validList(result.facts?.[k], 30))) throw new Error("Invalid intake response");
    return result;
}

async function prepareDraft(body, owner) {
    const original = typeof body.description === "string" ? body.description.trim() : "";
    const names = attachmentNames(body);
    if (!names || (!original && !names.length) || original.length > 5000)
        throw Object.assign(new Error("Describe your problem in up to 5,000 characters or attach evidence."), { input: true });
    const files = await ownedUploads(names, owner);
    if (!files) throw Object.assign(new Error("Choose your own unused uploads."), { input: true });
    const result = await analyze(original.replaceAll(owner, "[email]"), await Promise.all(files.map(filePart)));
    const doc = await Draft.create({ owner, original, files: names, result, expires: new Date(Date.now()+86400000) });
    const { department, category, subcategory, reason, description, facts, followUps } = result;
    return { draftId: doc.id, department, category, subcategory, reason, description, facts, followUps,
        attachments: names, fileLabels: files.map(f => f.metadata.originalName || f.filename) };
}

module.exports = { analyze, prepareDraft, levels };
