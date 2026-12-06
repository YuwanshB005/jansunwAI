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
const isText = (value) => typeof value === "string" && value.trim().length > 0;
const strings = (value, max) => (Array.isArray(value) ? value : [])
    .filter((item) => typeof item === "string" && item.trim()).map((item) => item.slice(0, 1000)).slice(0, max);

// Gemini's structured reply is repaired where possible, so one imperfect field
// doesn't fail the whole request: an unknown category is blanked for the
// citizen to choose, lists are trimmed, urgency defaults to "normal". Only an
// unusable department or description is an error.
function repair(result, attachmentCount) {
    if (!DEPARTMENT_NAMES.includes(result?.department) || !isText(result.description)) {
        throw new Error("Invalid intake response");
    }
    const categories = CATEGORIES_BY_NAME[result.department];
    const category = Object.hasOwn(categories, result.category) ? result.category : "";
    const subcategory = category && categories[category].includes(result.subcategory) ? result.subcategory : "";
    const confidence = Number.isFinite(result.confidence) ? Math.min(1, Math.max(0, result.confidence)) : 0.5;
    const notes = strings(result.attachmentNotes, attachmentCount);
    return {
        department: result.department,
        category,
        subcategory,
        confidence: category && subcategory ? confidence : Math.min(confidence, 0.5),
        reason: isText(result.reason) ? result.reason.slice(0, 1000) : `This looks like a ${result.department} grievance.`,
        description: result.description.slice(0, 5000),
        facts: Object.fromEntries(factKeys.map((key) => [key, strings(result.facts?.[key], 30)])),
        followUps: strings(result.followUps, 5),
        urgency: levels.includes(result.urgency) ? result.urgency : "normal",
        urgencyReason: isText(result.urgencyReason) ? result.urgencyReason.slice(0, 1000) : "No urgency signals found.",
        attachmentNotes: [...notes, ...Array(attachmentCount - notes.length).fill("")],
    };
}

async function analyze(description, parts = []) {
    const result = await structured({
        system: prompt("intake") + "\n" + JSON.stringify(CATEGORIES_BY_NAME),
        parts: [...parts, { text: description || "Read the attached evidence." }],
        maxOutputTokens: 2200,
        timeout: 45000,
    }, schema);
    return repair(result, parts.length);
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

module.exports = { analyze, repair, prepareDraft, levels };
