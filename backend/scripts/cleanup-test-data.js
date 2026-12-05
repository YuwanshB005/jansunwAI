#!/usr/bin/env node
// Remove the data created while following docs/manual-testing/README.md.
// Only records tied to email addresses ending in "@example.test" are touched.
//
//   npm run cleanup-test-data            # preview: shows what would be deleted
//   npm run cleanup-test-data -- --yes   # delete it
const path = require("node:path");
require("dotenv").config({ path: [path.join(__dirname, "..", "..", ".env.local"), path.join(__dirname, "..", ".env")], quiet: true });
const mongoose = require("mongoose");

const TEST_EMAIL = /@example\.test$/i;
const apply = process.argv.includes("--yes");

async function main() {
    if (!process.env.MONGO_URI) throw new Error("Set MONGO_URI in .env.local first.");
    await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 15000 });
    const db = mongoose.connection.db;

    const files = await db.collection("uploads.files").find({ "metadata.uploadedBy": TEST_EMAIL }).project({ _id: 1 }).toArray();
    const fileIds = files.map((file) => file._id);
    const targets = [
        ["citizen accounts", "users", { email: TEST_EMAIL }],
        ["grievances", "grievances", { complainantEmail: TEST_EMAIL }],
        ["uploaded files", "uploads.files", { _id: { $in: fileIds } }],
        ["uploaded file chunks", "uploads.chunks", { files_id: { $in: fileIds } }],
        ["contact messages", "contactmessages", { email: TEST_EMAIL }],
        ["staff accounts", "staffs", { email: TEST_EMAIL }],
        ["rate-limit records", "ratelimithits", { key: /@example\.test$/i }],
    ];

    for (const [label, collection, filter] of targets) {
        const count = await db.collection(collection).countDocuments(filter);
        if (apply && count) await db.collection(collection).deleteMany(filter);
        console.log(`${apply ? "Deleted" : "Would delete"} ${count} ${label}`);
    }
    if (!apply) console.log("\nNothing was deleted. Run again with --yes to delete these records.");
    await mongoose.disconnect();
}

main().catch(async (error) => {
    console.error(error.message);
    await mongoose.disconnect().catch(() => {});
    process.exit(1);
});
