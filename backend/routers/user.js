const express = require('express');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const User = require('../models/user');
const { setUser, getUser, toSafeUser, SESSION_MS } = require('../authservice');
const { checkLogin } = require('../middlewares/auth');
const asyncHandler = require('../utils/async-handler');

const router = express.Router();

// The citizen app reads this cookie from JavaScript to decide whether the user
// is logged in, so it cannot be HttpOnly until the frontend changes.
const cookieOptions = { httpOnly: false, secure: true, sameSite: "None", path: "/" };

const SIGNUP_FIELDS = ["name", "email", "password", "gender", "phone", "address", "city", "state", "pincode"];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+?\d{7,15}$/;
const PINCODE = /^\d{6}$/;

// Accepts plain strings and numbers only, so objects such as {"$ne": null}
// can never reach a MongoDB query.
function text(value) {
    if (typeof value === "string") return value.trim();
    if (typeof value === "number" && Number.isFinite(value)) return String(value);
    return "";
}

function issueSession(res, user) {
    const token = setUser(user);
    res.cookie("token", token, { ...cookieOptions, maxAge: SESSION_MS });
    return token;
}

router.post('/signup', asyncHandler(async (req, res) => {
    const body = req.body || {};
    const fields = Object.fromEntries(SIGNUP_FIELDS.map((field) => [field, text(body[field])]));
    fields.email = fields.email.toLowerCase();
    fields.password = typeof body.password === "string" ? body.password : "";

    const missing = SIGNUP_FIELDS.filter((field) => !fields[field] || fields[field] === "choose");
    if (missing.length) {
        return res.status(422).json({ message: `Fill in: ${missing.join(", ")}.`, fields: missing });
    }
    const invalid = [
        !EMAIL.test(fields.email) && "email",
        !PHONE.test(fields.phone.replace(/[\s-]/g, "")) && "phone",
        !PINCODE.test(fields.pincode) && "pincode",
    ].filter(Boolean);
    if (invalid.length) {
        return res.status(422).json({ message: `Check: ${invalid.join(", ")}.`, fields: invalid });
    }

    try {
        const user = await User.create({
            ...fields,
            phone: Number(fields.phone.replace(/[\s+-]/g, "")),
            pincode: Number(fields.pincode),
            password: await bcrypt.hash(fields.password, 10),
        });
        return res.status(200).json(toSafeUser(user));
    } catch (error) {
        if (error?.code === 11000) {
            // The signup page shows "User already exists" for a 400.
            return res.status(400).json({ message: "User already exists" });
        }
        if (error instanceof mongoose.Error.ValidationError) {
            return res.status(422).json({ message: "Check the signup details.", fields: Object.keys(error.errors) });
        }
        throw error;
    }
}));

router.post('/login', asyncHandler(async (req, res) => {
    const email = text(req.body?.email).toLowerCase();
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    if (!email || !password) {
        return res.status(400).json({ message: "Enter your email and password." });
    }
    const user = await User.findOne({ email });
    if (!user) {
        return res.status(404).json({ message: "User not found" });
    }
    if (!(await bcrypt.compare(password, user.password))) {
        // Must not be 200: the login page treats any 200 as a successful login.
        return res.status(401).json({ message: "Invalid password" });
    }
    const token = issueSession(res, user);
    return res.status(200).json({ token });
}));

// The citizen app's Account page passes the token in the URL; keep the route
// but answer from the database, never from the (possibly stale) token.
router.get('/token/:token', asyncHandler(async (req, res) => {
    const session = getUser(req.params.token);
    if (!session) return res.status(401).json({ message: "Please log in again." });
    const user = await User.findById(session.user._id);
    if (!user) return res.status(404).json({ message: "User not found" });
    return res.json(toSafeUser(user));
}));

router.get("/logout", (_req, res) => {
    res.clearCookie("token", cookieOptions);
    res.status(200).json({ message: "Logged out successfully" });
});

router.put("/profileUpdate", checkLogin, asyncHandler(async (req, res) => {
    const body = req.body || {};
    // Blank fields mean "leave unchanged": the profile form starts empty.
    const candidates = {
        name: text(body.name),
        gender: text(body.gender),
        state: text(body.state),
        city: text(body.district) || text(body.city),
        address: text(body.address),
        pincode: text(body.pincode),
        phone: text(body.mobile).replace(/[\s-]/g, ""),
    };
    const updates = Object.fromEntries(Object.entries(candidates).filter(([, value]) => value));
    if (!Object.keys(updates).length) {
        return res.status(400).json({ message: "Enter at least one detail to update." });
    }
    if (updates.pincode && !PINCODE.test(updates.pincode)) {
        return res.status(422).json({ message: "Pincode must be 6 digits.", fields: ["pincode"] });
    }
    if (updates.phone && !PHONE.test(updates.phone)) {
        return res.status(422).json({ message: "Enter a valid mobile number.", fields: ["mobile"] });
    }
    if (updates.pincode) updates.pincode = Number(updates.pincode);
    if (updates.phone) updates.phone = Number(updates.phone.replace("+", ""));

    const updatedUser = await User.findByIdAndUpdate(req.user.user._id, { $set: updates },
        { new: true, runValidators: true });
    if (!updatedUser) {
        return res.status(404).json({ message: "User not found" });
    }
    issueSession(res, updatedUser);
    return res.status(200).json({ message: "Profile updated successfully", user: toSafeUser(updatedUser) });
}));

router.get("/username", checkLogin, asyncHandler(async (req, res) => {
    const user = await User.findById(req.user.user._id);
    if (!user) return res.status(404).json({ message: "User not found" });
    return res.json(toSafeUser(user));
}));

module.exports = router;
