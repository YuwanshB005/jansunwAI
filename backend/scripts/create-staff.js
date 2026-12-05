#!/usr/bin/env node
// Create or update a staff account for the admin app.
//   npm run create-staff -- --email officer@example.gov.in --name "A. Officer" --department posts
// The password is asked for interactively (or read from STAFF_PASSWORD).
// Departments: financial_services, labour_employment, income_tax, posts,
// telecommunications, personnel_training, housing_urban, health_welfare, all.
const path = require("node:path");
const readline = require("node:readline");
const { parseArgs } = require("node:util");
require("dotenv").config({ path: [path.join(__dirname, "..", "..", ".env.local"), path.join(__dirname, "..", ".env")] });
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const Staff = require("../models/staff");
const { DEPARTMENT_KEYS } = require("../departments");

function askHidden(question) {
    return new Promise((resolve) => {
        const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
        rl._writeToOutput = (chunk) => { if (chunk.includes(question)) process.stdout.write(chunk); };
        rl.question(question, (answer) => {
            rl.close();
            process.stdout.write("\n");
            resolve(answer);
        });
    });
}

async function main() {
    const { values } = parseArgs({
        options: { email: { type: "string" }, name: { type: "string" }, department: { type: "string" } },
    });
    const email = values.email?.trim().toLowerCase();
    const department = values.department?.trim();
    if (!email || !values.name?.trim() || ![...DEPARTMENT_KEYS, "all"].includes(department)) {
        console.error(`Usage: npm run create-staff -- --email <email> --name "<full name>" --department <${[...DEPARTMENT_KEYS, "all"].join("|")}>`);
        process.exit(2);
    }
    const password = process.env.STAFF_PASSWORD || await askHidden("Password (min 10 characters): ");
    if (password.length < 10) {
        console.error("Use a password of at least 10 characters.");
        process.exit(2);
    }
    if (!process.env.MONGO_URI) throw new Error("Set MONGO_URI in .env.local first.");
    await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 12000 });
    const existing = await Staff.exists({ email });
    await Staff.findOneAndUpdate(
        { email },
        { name: values.name.trim(), email, department, active: true, password: await bcrypt.hash(password, 10) },
        { upsert: true, runValidators: true, setDefaultsOnInsert: true },
    );
    console.log(`${existing ? "Updated" : "Created"} staff account ${email} (${department}).`);
    await mongoose.disconnect();
}

main().catch(async (error) => {
    console.error(error.message);
    await mongoose.disconnect().catch(() => {});
    process.exit(1);
});
