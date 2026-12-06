// Similar past cases for officers: each grievance's description and routing
// is embedded when filed, and cases in the same department are ranked by
// cosine similarity. Resolved cases bring the officer's resolution steps.
const Grievance = require("../../models/grievance");
const Message = require("../../models/grievance-message");
const { embed } = require("./gemini");

const model = () => process.env.GEMINI_EMBED_MODEL || "gemini-embedding-001";
const MAX_RESULTS = 4;

// Unit-length embeddings, so a dot product is the cosine similarity.
async function vectors(cases) {
    const texts = cases.map((grievance) => [grievance.department, grievance.category, grievance.subcategory, grievance.description]
        .filter(Boolean).join("\n")
        .replaceAll(grievance.complainantEmail || "\u0000", "[email]"));
    const values = await embed(texts, "RETRIEVAL_DOCUMENT");
    return values.map((vector) => {
        const norm = Math.hypot(...vector) || 1;
        return vector.map((x) => x / norm);
    });
}

async function similarCases(grievance) {
    const match = { department: grievance.department, _id: { $ne: grievance._id }, embeddingModel: model() };
    if (!await Grievance.exists(match)) return [];

    const current = await Grievance.findById(grievance._id).select("+embedding +embeddingModel").lean();
    const vector = current.embeddingModel === model() && current.embedding?.length
        ? current.embedding
        : (await vectors([grievance]))[0];

    // Dot product computed in MongoDB, so only the top matches leave the database.
    const dotProduct = {
        $sum: {
            $map: {
                input: { $zip: { inputs: ["$embedding", { $literal: vector }] } },
                as: "pair",
                in: { $multiply: [{ $arrayElemAt: ["$$pair", 0] }, { $arrayElemAt: ["$$pair", 1] }] },
            },
        },
    };
    const rows = await Grievance.aggregate([
        { $match: match },
        { $set: { score: dotProduct } },
        { $sort: { score: -1 } },
        { $limit: MAX_RESULTS },
        { $project: { grievanceCode: 1, category: 1, description: 1, currentStatus: 1 } },
    ]);

    for (const row of rows) {
        if (["Resolved", "Resolution Provided"].includes(row.currentStatus)) {
            const last = await Message.findOne({ grievanceCode: row.grievanceCode, department: grievance.department, kind: "guidance" })
                .sort({ createdAt: -1 });
            row.steps = last?.steps || [];
        }
    }
    return rows;
}

module.exports = { model, vectors, similarCases };
