// Live accuracy check, run by hand (it makes real Gemini calls):
//   npm run eval              start a fresh run
//   npm run eval -- --resume  keep earlier answers and retry only the failures
// Intake: does the structured intake pick the expected department and category?
// Rules: does a rulebook answer cite the expected official document?
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const mongoose = require("mongoose");

const root = path.resolve(__dirname, "../..");
require("dotenv").config({ path: path.join(root, ".env.local"), quiet: true });
const { analyze } = require("../utils/ai/intake");
const { grounded } = require("../utils/ai/knowledge");
const { DEPARTMENTS } = require("../departments");
const complaints = require("./complaints.json");
const rules = require("./rules.json");

const output = path.join(root, ".local-run/eval-results.json");
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function runIntake(example) {
    const result = await analyze(example.text);
    const expected = [DEPARTMENTS[example.department], example.category];
    const actual = [result.department, result.category];
    return { expected, actual, hit: expected.every((value, i) => value === actual[i]) };
}

async function runRules(example) {
    if (mongoose.connection.readyState !== 1) {
        await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 12000 });
    }
    const result = await grounded({
        system: "Answer the citizen's question in its language using the official rules.",
        parts: [{ text: example.text }],
    });
    const actual = result.sources.map((source) => source.sourceId);
    return { expected: example.sourceId, actual, hit: actual.includes(example.sourceId) };
}

// Up to three tries; a rate limit (429) waits a minute before retrying.
async function attempt(kind, example) {
    for (let tryNo = 0; tryNo < 3; tryNo++) {
        try {
            return await (kind === "intake" ? runIntake(example) : runRules(example));
        } catch (error) {
            if (error.status === 429 && tryNo < 2) { await wait(61000); continue; }
            return { error: String(error.status || error.name), hit: false };
        }
    }
    return { error: "429", hit: false };
}

function save(model, signature, rows) {
    const temporary = output + ".tmp";
    fs.writeFileSync(temporary, JSON.stringify({ model, signature, rows }, null, 2));
    fs.renameSync(temporary, output);
}

async function main() {
    const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
    // A resume only reuses answers from the same model and the same questions.
    const signature = createHash("sha256").update(JSON.stringify([model, complaints, rules])).digest("hex");
    const previous = process.argv.includes("--resume") && fs.existsSync(output) && JSON.parse(fs.readFileSync(output));
    const results = previous?.signature === signature ? previous.rows.filter((row) => !row.error) : [];
    fs.mkdirSync(path.dirname(output), { recursive: true });

    for (const [kind, examples] of [["intake", complaints], ["rules", rules]]) {
        for (const [i, example] of examples.entries()) {
            if (results.some((row) => row.kind === kind && row.i === i)) continue;
            const row = { kind, i, text: example.text, ...await attempt(kind, example) };
            results.push(row);
            save(model, signature, results);
            console.log(kind, i + 1, row.hit ? "hit" : row.error || JSON.stringify(row.actual));
            await wait(3000);
        }
    }
    for (const kind of ["intake", "rules"]) {
        const rows = results.filter((row) => row.kind === kind);
        console.log(kind, `${rows.filter((row) => row.hit).length}/${rows.length}`,
            "misses", rows.filter((row) => !row.hit).map((row) => row.i + 1));
    }
}

main()
    .catch((error) => { console.error(error.name); process.exitCode = 1; })
    .finally(() => mongoose.disconnect());
