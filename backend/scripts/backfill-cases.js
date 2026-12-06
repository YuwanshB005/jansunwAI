// Adds or refreshes the embedding of every grievance that lacks one for the
// current embedding model (used by "Similar cases"). Run from backend/:
//   npm run backfill-cases
const path = require("node:path");
require("dotenv").config({ path: path.resolve(__dirname, "../../.env.local"), quiet: true });
const mongoose = require("mongoose");
const Grievance = require("../models/grievance");
const { model, vectors } = require("../utils/ai/similar");

const BATCH = 16;
const PAUSE_MS = 12000; // Gemini's free tier allows few embedding requests a minute.

async function main() {
    await mongoose.connect(process.env.MONGO_URI);
    const filter = { embeddingModel: { $ne: model() } };
    let total = 0;
    for (;;) {
        const rows = await Grievance.find(filter).limit(BATCH).lean();
        if (!rows.length) break;
        const values = await vectors(rows);
        await Grievance.bulkWrite(rows.map((grievance, i) => ({
            updateOne: {
                filter: { _id: grievance._id, ...filter },
                update: { $set: { embedding: values[i], embeddingModel: model() } },
                timestamps: false,
            },
        })));
        total += rows.length;
        await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
    }
    console.log("Updated embeddings:", total);
}

main()
    .catch((error) => { console.error(`Backfill failed (${error.status || error.name}).`); process.exitCode = 1; })
    .finally(() => mongoose.disconnect());
