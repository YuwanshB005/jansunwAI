// The private conversation between a citizen and the department's officers on
// one grievance. The same router serves both sides: mounted with
// `officer = true` it is scoped to the officer's department, otherwise to the
// signed-in citizen's own grievances.
const express = require("express");
const mongoose = require("mongoose");
const Grievance = require("../models/grievance");
const Message = require("../models/grievance-message");
const { checkStaff, checkLogin } = require("../middlewares/auth");
const asyncHandler = require("../utils/async-handler");
const { isLimited, recordHit, limitMessage } = require("../utils/rate-limit");
const { grounded } = require("../utils/ai/knowledge");
const { similarCases } = require("../utils/ai/similar");
const { describeGrievance, attachmentParts } = require("../utils/grievance-ai");
const { reportFailure } = require("../utils/providers");
const prompt = require("../utils/ai/prompt");

const MAX_MESSAGE = 2000;
const MAX_SOURCES = 6;

// One checklist step per line, without any "-", "*", "•" or "1." markers.
function checklist(text) {
    return text.trim().split(/\n+/)
        .map((line) => line.trim().replace(/^(?:[-*•]|\d+[.)])\s+/, ""))
        .filter(Boolean);
}

// Guidance and feedback change the grievance and add a message. The message is
// first stored on the grievance ("pending") in the same atomic update as the
// status change, then copied into the messages collection, so a crash between
// the two writes is completed by the next request.
async function flush(grievance) {
    const item = grievance.pendingMessage;
    if (!item) return;
    await Message.updateOne({ _id: item._id }, { $setOnInsert: item }, { upsert: true });
    await Grievance.updateOne({ _id: grievance._id, "pendingMessage._id": item._id }, { $unset: { pendingMessage: 1 } });
}

// Officer-attached citations are re-read from the rulebook, never trusted as sent.
async function verifiedSources(sources, department) {
    const { Chunk } = require("../models/knowledge");
    const verified = [];
    for (const source of sources.slice(0, MAX_SOURCES)) {
        if (!source || typeof source.sourceId !== "string" || !Number.isInteger(source.page) || !Number.isInteger(source.n)) continue;
        const passage = await Chunk.findOne({ department, sourceId: source.sourceId, page: source.page })
            .select("title url page sourceId -_id").lean();
        if (passage) verified.push({ ...passage, n: source.n });
    }
    return verified;
}

module.exports = function conversation(officer) {
    const router = express.Router();
    const sender = officer ? "officer" : "citizen";
    const readField = officer ? "readByOfficerAt" : "readByCitizenAt";
    const scope = (req) => (officer
        ? { department: req.staff.departmentName }
        : { complainantEmail: req.user.user.email });

    router.use(officer ? checkStaff : checkLogin, (_req, res, next) => {
        res.set("Cache-Control", "no-store");
        next();
    });

    // Unread messages per grievance code, for badges.
    router.get("/unread", asyncHandler(async (req, res) => {
        const codes = await Grievance.find(scope(req)).distinct("grievanceCode");
        const rows = await Message.aggregate([
            { $match: { grievanceCode: { $in: codes }, [readField]: null } },
            { $group: { _id: "$grievanceCode", count: { $sum: 1 } } },
        ]);
        res.json(Object.fromEntries(rows.map((row) => [row._id, row.count])));
    }));

    // Every route below works on one grievance the caller may see.
    router.use("/:code", asyncHandler(async (req, res, next) => {
        req.case = await Grievance.findOne({ ...scope(req), grievanceCode: req.params.code.toUpperCase() });
        if (!req.case) return res.status(404).json({ message: "Grievance not found" });
        await flush(req.case);
        next();
    }));

    // The conversation, which also marks it as read for the caller's side.
    router.get("/:code", asyncHandler(async (req, res) => {
        const grievance = req.case;
        const messages = await Message.find({ grievanceCode: grievance.grievanceCode }).sort({ createdAt: 1, _id: 1 }).lean();
        const unread = messages.filter((message) => !message[readField]).map((message) => message._id);
        await Message.updateMany({ _id: { $in: unread }, [readField]: null }, { $set: { [readField]: new Date() } });
        res.json({
            messages,
            currentStatus: grievance.currentStatus,
            feedback: grievance.feedback,
            department: grievance.department,
            description: grievance.description,
            awaitingFeedback: grievance.awaitingFeedback === true && grievance.currentStatus === "Resolution Provided",
        });
    }));

    if (officer) {
        router.get("/:code/similar", asyncHandler(async (req, res) => {
            res.json(await similarCases(req.case));
        }));

        // An AI draft of guidance for the officer to edit; nothing is sent.
        router.post("/:code/suggest", asyncHandler(async (req, res) => {
            const officerId = String(req.staffAccount._id);
            if (await isLimited("staffAi", officerId)) return res.status(429).json({ message: limitMessage("staffAi") });
            await recordHit("staffAi", officerId);
            const grievance = req.case;
            try {
                const parts = await attachmentParts(grievance);
                const precedent = (await similarCases(grievance))
                    .filter((row) => row.steps?.length)
                    .map((row) => ({ category: row.category, steps: row.steps }));
                const result = await grounded({
                    system: prompt("guidance") + "\n" + describeGrievance(grievance, parts.length > 0)
                        + "\nPrevious resolution examples: " + JSON.stringify(precedent),
                    parts: [...parts, { text: grievance.description.replaceAll(grievance.complainantEmail || "\u0000", "[email]") }],
                    maxOutputTokens: 900,
                }, grievance.department);
                res.json(result);
            } catch (error) {
                reportFailure(res, "Gemini", error);
            }
        }));
    }

    // Send a message. Officers may also send guidance (closing the grievance);
    // citizens may answer guidance with "solved" or "reopen".
    router.post("/:code", asyncHandler(async (req, res) => {
        const grievance = req.case;
        const { action = "message" } = req.body || {};
        const allowed = officer ? ["message", "guidance"] : ["message", "solved", "reopen"];
        if (!allowed.includes(action)) return res.status(400).json({ message: "Invalid conversation action." });

        const body = action === "solved" ? "This solved it" : action === "reopen" ? "Still not solved" : req.body?.body;
        if (typeof body !== "string" || !body.trim() || body.length > MAX_MESSAGE) {
            return res.status(400).json({ message: "Enter a message of up to 2,000 characters." });
        }
        const account = officer ? req.staffAccount : req.user.user;
        const accountId = String(account._id);
        if (await isLimited("message", accountId)) return res.status(429).json({ message: limitMessage("message") });

        const now = new Date();
        const item = {
            _id: new mongoose.Types.ObjectId(),
            grievanceCode: grievance.grievanceCode,
            department: grievance.department,
            sender,
            authorName: account.name,
            body: body.trim(),
            kind: action === "solved" ? "message" : action,
            steps: action === "guidance" ? checklist(body) : [],
            [readField]: now,
            createdAt: now,
        };
        if (officer && Array.isArray(req.body.sources)) item.sources = await verifiedSources(req.body.sources, grievance.department);

        if (action === "message") {
            await Message.create(item);
        } else {
            // Guidance closes an open grievance; feedback answers guidance that
            // is waiting for it. The filter makes each transition happen once.
            const filter = { _id: grievance._id, pendingMessage: null, ...scope(req) };
            if (action === "guidance") filter.currentStatus = { $nin: Grievance.CLOSED_STATUSES };
            else Object.assign(filter, { awaitingFeedback: true, currentStatus: "Resolution Provided" });
            const status = action === "reopen" ? "Under Review" : "Resolution Provided";
            const update = {
                $set: {
                    pendingMessage: item,
                    awaitingFeedback: action === "guidance",
                    feedback: action === "guidance" ? null : action,
                    currentStatus: status,
                },
                $push: { statusHistory: { status, byName: account.name, at: now } },
            };
            const updated = await Grievance.findOneAndUpdate(filter, update, { new: true });
            if (!updated) return res.status(409).json({ message: "This case has changed. Refresh the conversation." });
            await flush(updated);
        }
        await recordHit("message", accountId);
        res.status(201).json({ message: "Sent" });
    }));

    return router;
};
