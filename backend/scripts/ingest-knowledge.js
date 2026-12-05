const fs = require("node:fs/promises");
const path = require("node:path");
const { createHash, randomUUID } = require("node:crypto");
const { execFileSync } = require("node:child_process");
const mongoose = require("mongoose");
const { Chunk, Library } = require("../models/knowledge");
const { embed } = require("../utils/ai/gemini");
const { index, localDatabase } = require("../utils/ai/knowledge");
const root = path.resolve(__dirname, "../../knowledge");
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function readSource(doc) {
    const file = path.join(root, "sources", doc.id + ".pdf");
    let bytes;
    try { bytes = await fs.readFile(file); } catch (error) {
        if (error.code !== "ENOENT") throw error;
        bytes = execFileSync("curl", ["-A", "Mozilla/5.0", "-fsSL", "--max-time", "75", doc.url], { maxBuffer: 32 * 1024 * 1024 });
        if (bytes.subarray(0,5).toString() !== "%PDF-") throw new Error("Publisher did not return a PDF for " + doc.id);
        await fs.mkdir(path.dirname(file), { recursive: true });
        const temp = file + "." + randomUUID();
        await fs.writeFile(temp, bytes);
        await fs.rename(temp, file);
    }
    return bytes;
}

async function passages(bytes, doc) {
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const pdf = await pdfjs.getDocument({ data: new Uint8Array(bytes), isEvalSupported: false, useSystemFonts: true }).promise;
    const chunks = [];
    try {
        for (let page = 1; page <= pdf.numPages; page++) {
            const content = await (await pdf.getPage(page)).getTextContent();
            const words = content.items.map(item => item.str).join(" ").trim().split(/\s+/);
            if (words.join("").length < 15) continue;
            for (let start = 0; start < words.length; start += 205) {
                chunks.push({ sourceId: doc.id, title: doc.title, url: doc.url, department: doc.department, page,
                    ordinal: chunks.length, text: words.slice(start,start+160).join(" ") });
                if (start + 240 >= words.length) break;
            }
        }
    } finally { await pdf.destroy(); }
    if (!chunks.length) throw new Error("No readable passages in " + doc.id);
    return chunks;
}

async function ensureIndex() {
    if (localDatabase()) return;
    const collection = Chunk.collection;
    let existing = await collection.listSearchIndexes(index).toArray();
    if (!existing.length) await collection.createSearchIndex({ name: index, type: "vectorSearch", definition: { fields: [
        { type: "vector", path: "embedding", numDimensions: 768, similarity: "cosine" }, { type: "filter", path: "department" },
    ] } });
    const deadline = Date.now() + 180000;
    while (!existing[0]?.queryable) {
        if (Date.now() > deadline || existing[0]?.status === "FAILED") throw new Error("Vector index is not queryable");
        await wait(2000);
        existing = await collection.listSearchIndexes(index).toArray();
    }
}

async function ingest() {
    const manifest = await fs.readFile(path.join(root, "manifest.json"), "utf8");
    const docs = JSON.parse(manifest);
    const entries = await Promise.all(docs.map(async doc => {
        const bytes = await readSource(doc);
        const revision = sha(Buffer.concat([Buffer.from(JSON.stringify(doc) + (process.env.GEMINI_EMBED_MODEL || "gemini-embedding-001")), bytes]));
        return { doc, bytes, revision };
    }));
    const fingerprint = sha(manifest + entries.map(entry => entry.revision).join(""));
    const state = await Library.findById("library").lean();
    if (state?.fingerprint === fingerprint) { console.log("Library unchanged."); return; }
    const lease = randomUUID();
    try {
        try {
            await Library.findOneAndUpdate({ _id: "library", $or: [{ lease: null }, { expires: { $lt: new Date() } }] },
                { $set: { lease, expires: new Date(Date.now()+600000) } }, { upsert: true });
        } catch (e) { if (e.code === 11000) { console.log("Another ingestion is running."); return; } throw e; }
        await Chunk.init();
        await ensureIndex();
        for (const { doc, bytes, revision } of entries) {
            if (state?.revisions?.[doc.id] === revision) continue;
            const rows = await passages(bytes, doc);
            for (let start=0; start<rows.length; start+=16) {
                const batch = rows.slice(start,start+16);
                const saved = await Chunk.find({ sourceId: doc.id, revision, ordinal: { $in: batch.map(p=>p.ordinal) } }).distinct("ordinal");
                const pending = batch.filter(row => !saved.includes(row.ordinal));
                if (!pending.length) continue;
                let vectors;
                for (let attempt = 0; ; attempt++) {
                    try {
                        vectors = await embed(pending.map(p => p.title + "\n" + p.text), "RETRIEVAL_DOCUMENT");
                        break;
                    } catch (error) {
                        if (error.status !== 429 || attempt >= 2) throw error;
                        console.log("Embedding quota reached. Resuming this batch after one minute.");
                        await wait(61000);
                    }
                }
                await Chunk.bulkWrite(pending.map((row,i) => ({ updateOne: { filter: { sourceId: doc.id, ordinal: row.ordinal },
                    update: { $set: { ...row, revision, embedding: vectors[i] } }, upsert: true } })));
                await Library.updateOne({ _id: "library", lease }, { $set: { expires: new Date(Date.now()+600000) } });
                await wait(12000);
            }
            await Chunk.deleteMany({ sourceId: doc.id, revision: { $ne: revision } });
            await Library.updateOne({ _id: "library", lease }, { $set: { ["revisions."+doc.id]: revision } });
            console.log(doc.id + ": " + rows.length + " passages");
        }
        const removed = Object.keys(state?.revisions || {}).filter(id => !docs.some(doc => doc.id === id));
        if (removed.length) await Chunk.deleteMany({ sourceId: { $in: removed } });
        await Library.updateOne({ _id: "library", lease }, { $set: { fingerprint } });
    } finally { await Library.updateOne({ _id: "library", lease }, { $unset: { lease: "", expires: "" } }); }
}

if (require.main === module) {
    require("dotenv").config({ path: path.resolve(root, "../.env.local") });
    mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 }).then(ingest)
        .catch(error => { console.error("Knowledge loading failed (" + (error.status || error.codeName || error.name) + ")."); process.exitCode = 1; })
        .finally(() => mongoose.disconnect());
}
module.exports = { ingest, passages };
