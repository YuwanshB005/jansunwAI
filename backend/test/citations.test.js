const { test } = require("node:test");
const assert = require("node:assert/strict");
const { citedAnswer } = require("../utils/ai/knowledge");

const passages = [8, 3, 5].map((page) => ({ sourceId: "epfo", title: "Citizen's Charter", page, url: "https://example.gov.in/charter.pdf", text: "…" }));

test("every source in a marker like [1, 3] gets a chip, and unknown numbers are dropped", () => {
    const { answer, sources } = citedAnswer("Seven working days [1, 3]. Escalate [2]. Invented [9].", passages);
    assert.equal(answer, "Seven working days [1, 3]. Escalate [2]. Invented .");
    assert.deepEqual(sources.map((s) => [s.n, s.page]), [[1, 8], [2, 3], [3, 5]]);
});

test("an answer without markers cites nothing", () => {
    assert.deepEqual(citedAnswer("No rules apply here.", passages).sources, []);
});
