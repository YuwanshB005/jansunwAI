// The citizen assistant as a tool-using agent. Gemini may call three tools,
// at most four calls in total per question. Every tool runs on the server and
// only ever sees the signed-in citizen's own data.
const Grievance = require("../../models/grievance");
const Message = require("../../models/grievance-message");
const { DEPARTMENT_NAMES } = require("../../departments");
const { turn } = require("./gemini");
const { lookup, citedAnswer, unavailable } = require("./knowledge");
const { prepareDraft } = require("./intake");
const prompt = require("./prompt");

const MAX_TOOL_CALLS = 4;
const string = { type: "STRING" };

function declaration(name, description, properties, required = []) {
    return { name, description, parameters: { type: "OBJECT", properties, required } };
}

const tools = [{
    functionDeclarations: [
        declaration("my_grievances",
            "Read the signed-in citizen's cases and latest officer messages. Optionally select one code.",
            { code: string }),
        declaration("search_rules",
            "Find official passages for a rule, deadline, escalation or entitlement.",
            { question: string, department: { type: "STRING", enum: DEPARTMENT_NAMES } }, ["question"]),
        declaration("draft_grievance",
            "Prepare an editable draft from the citizen's description. Filing requires citizen review.",
            { description: string }, ["description"]),
    ],
}];

// The citizen's own grievances (optionally one code), each with the latest
// officer message. The citizen's email is never passed to the model.
async function myGrievances(owner, code) {
    const filter = { complainantEmail: owner };
    if (code) filter.grievanceCode = String(code).trim().toUpperCase();
    const cases = await Grievance.find(filter).select("grievanceCode department currentStatus")
        .sort({ createdAt: -1 }).limit(30).lean();
    return Promise.all(cases.map(async (grievance) => {
        const last = await Message.findOne({ grievanceCode: grievance.grievanceCode, sender: "officer" })
            .sort({ createdAt: -1 }).select("body").lean();
        return {
            code: grievance.grievanceCode,
            department: grievance.department,
            status: grievance.currentStatus,
            latestOfficerMessage: last?.body?.replaceAll(owner, "[email]"),
        };
    }));
}

const hideEmail = (text, owner) => text.replaceAll(owner, "[email]");

async function agent(chat, owner, instructions) {
    const history = chat.history.map((entry) => ({
        ...entry,
        parts: entry.parts.map((part) => ({ text: hideEmail(part.text, owner) })),
    }));
    let parts = [{ text: hideEmail(chat.question, owner) }];
    const passages = [];
    const steps = [];
    let draft;
    let used = 0;

    for (let round = 0; round <= MAX_TOOL_CALLS; round++) {
        const result = await turn({
            system: instructions + "\n" + prompt("agent"),
            history,
            parts,
            config: used < MAX_TOOL_CALLS ? { tools } : {},
            maxOutputTokens: 1400,
        });
        const calls = result.functionCalls || [];
        if (!calls.length) {
            if (!result.text?.trim()) throw Error("Empty agent answer");
            return { ...citedAnswer(result.text, passages), steps, draft };
        }
        if (used + calls.length > MAX_TOOL_CALLS) break;

        history.push({ role: "user", parts }, result.candidates[0].content);
        parts = [];
        for (const call of calls) {
            used++;
            const args = call.args || {};
            let response;
            try {
                if (call.name === "my_grievances") {
                    response = { cases: await myGrievances(owner, args.code) };
                    steps.push("Checked your grievances");
                } else if (call.name === "search_rules" && typeof args.question === "string") {
                    const department = DEPARTMENT_NAMES.includes(args.department) ? args.department : undefined;
                    const found = await lookup(args.question.slice(0, 2000), department);
                    response = {
                        passages: found.passages.map((passage) => {
                            // The same passage found twice keeps its first number.
                            let n = passages.findIndex((seen) => seen.sourceId === passage.sourceId
                                && seen.page === passage.page && seen.text === passage.text) + 1;
                            if (!n) n = passages.push(passage);
                            return { n, title: passage.title, page: passage.page, text: passage.text };
                        }),
                        available: found.available,
                        message: found.available ? undefined : unavailable,
                    };
                    steps.push(`Searched ${args.department || "official"} rules`);
                } else if (call.name === "draft_grievance" && typeof args.description === "string") {
                    draft = await prepareDraft({ description: args.description.slice(0, 5000) }, owner);
                    response = { department: draft.department, category: draft.category, prepared: true };
                    steps.push("Prepared a grievance for review");
                } else {
                    response = { error: "Unknown tool or invalid arguments" };
                }
            } catch (error) {
                // A failing tool is reported to the model, which can still answer.
                console.warn(`Assistant tool ${call.name} failed (${error.status || error.message}).`);
                response = { error: "This tool is unavailable right now. Answer without it and suggest the citizen try again." };
            }
            parts.push({ functionResponse: { name: call.name, id: call.id, response } });
        }
    }
    return { answer: "I reached the four-step limit. Please ask a more specific question.", steps, sources: [], draft };
}

module.exports = { agent, myGrievances };
