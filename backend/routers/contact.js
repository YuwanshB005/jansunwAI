// Messages from the citizen app's Contact page, read by staff administrators.
const express = require("express");
const mongoose = require("mongoose");
const { checkStaff, checkStaffAdmin } = require("../middlewares/auth");
const { isLimited, recordHit, limitMessage } = require("../utils/rate-limit");
const asyncHandler = require("../utils/async-handler");

const ContactMessage = mongoose.models.ContactMessage || mongoose.model("ContactMessage", new mongoose.Schema({
    name: { type: String, required: true, maxlength: 130 },
    email: { type: String, required: true, maxlength: 200 },
    phone: { type: String, maxlength: 25 },
    message: { type: String, required: true, maxlength: 2000 },
}, { timestamps: true }));

const router = express.Router();
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function text(value, max) {
    return typeof value === "string" ? value.trim().slice(0, max) : "";
}

router.post("/", asyncHandler(async (req, res) => {
    const body = req.body || {};
    const name = [text(body.firstName, 60), text(body.lastName, 60)].filter(Boolean).join(" ");
    const email = text(body.email, 200).toLowerCase();
    const digits = text(body.phone, 20).replace(/[\s-]/g, "");
    const message = text(body.message, 2000);
    if (!name || !EMAIL.test(email) || !message) {
        return res.status(422).json({ message: "Enter your name, a valid email and a message." });
    }
    if (digits && !/^\d{6,15}$/.test(digits)) {
        return res.status(422).json({ message: "Enter a valid phone number, or leave it blank." });
    }
    if (await isLimited("contact", email)) {
        return res.status(429).json({ message: limitMessage("contact") });
    }
    await recordHit("contact", email);
    const code = /^\+\d{1,3}$/.test(body.countryCode) ? body.countryCode : "";
    await ContactMessage.create({ name, email, phone: digits ? `${code} ${digits}`.trim() : undefined, message });
    res.status(201).json({ message: "Message sent" });
}));

router.get("/", checkStaff, checkStaffAdmin, asyncHandler(async (_req, res) => {
    res.json(await ContactMessage.find({}).sort({ createdAt: -1 }).limit(200).lean());
}));

module.exports = router;
