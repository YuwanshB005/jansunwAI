const mongoose = require("mongoose");

const Chunk = mongoose.model("KnowledgeChunk", new mongoose.Schema({
    sourceId: { type: String, index: true }, department: String, title: String, url: String,
    page: Number, ordinal: Number, text: String, embedding: [Number], revision: String,
}));
Chunk.schema.index({ sourceId: 1, ordinal: 1 }, { unique: true });
const Library = mongoose.model("KnowledgeLibrary", new mongoose.Schema({
    _id: String, fingerprint: String, revisions: { type: Map, of: String },
    lease: String, expires: Date,
}));
module.exports = { Chunk, Library };
