const { test } = require("node:test");
const assert = require("node:assert/strict");
const { repair } = require("../utils/ai/intake");

const good = {
    department: "Labour and Employment", category: "Provident fund (EPF)", subcategory: "Withdrawal or claim",
    confidence: 0.95, reason: "EPF claim", description: "My EPF claim is pending.", urgency: "normal", urgencyReason: "Delay",
    facts: { referenceNumbers: ["100123456789"], amounts: [], dates: [], places: [] }, followUps: ["When did you apply?"], attachmentNotes: [],
};

test("a valid intake reply passes through unchanged in substance", () => {
    const result = repair(good, 0);
    assert.equal(result.category, "Provident fund (EPF)");
    assert.equal(result.subcategory, "Withdrawal or claim");
    assert.deepEqual(result.facts.referenceNumbers, ["100123456789"]);
});

test("an unknown category is blanked for the citizen to choose, with lower confidence", () => {
    const result = repair({ ...good, category: "EPF claims", subcategory: "Pending" }, 0);
    assert.equal(result.category, "");
    assert.equal(result.subcategory, "");
    assert.ok(result.confidence <= 0.5);
    assert.equal(result.department, "Labour and Employment");
});

test("over-long lists are trimmed and missing fields get safe defaults", () => {
    const result = repair({ ...good, followUps: Array(9).fill("Question?"), urgency: "urgent!", facts: undefined, reason: "" }, 2);
    assert.equal(result.followUps.length, 5);
    assert.equal(result.urgency, "normal");
    assert.deepEqual(result.facts.amounts, []);
    assert.equal(result.attachmentNotes.length, 2, "one note per attachment");
    assert.ok(result.reason.length > 0);
});

test("an unknown department or an empty description is still an error", () => {
    assert.throws(() => repair({ ...good, department: "Railways" }, 0), /Invalid intake response/);
    assert.throws(() => repair({ ...good, description: "  " }, 0), /Invalid intake response/);
});
