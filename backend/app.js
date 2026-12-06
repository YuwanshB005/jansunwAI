const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const multer = require("multer");
const userRouter = require("./routers/user");
const grievanceRouter = require("./routers/grievance");
const staffRouter = require("./routers/staff");
const analyzerRouter = require("./routers/analyzer");
const contactRouter = require("./routers/contact");
const localAiRouter = require("./routers/local-ai");
const Grievance = require("./models/grievance");
const Staff = require("./models/staff");
const { readSessions, checkLogin } = require("./middlewares/auth");
const { ensureConnected } = require("./connection");
const { DEPARTMENT_LIST } = require("./departments");
const {
    MAX_UPLOAD_BYTES, uploadsBucket, contentType, safeFileName, storedFileName, findStoredFile, deleteStaleUploads,
} = require("./utils/files");
const asyncHandler = require("./utils/async-handler");

const app = express();
app.disable("x-powered-by");

// The frontends call the API through same-origin proxies (Vite locally,
// Vercel rewrites in production), so CORS only matters for direct callers.
const allowedOrigins = (process.env.ALLOWED_ORIGINS || "http://localhost:5173,http://localhost:5174")
    .split(",").map((origin) => origin.trim()).filter(Boolean);

app.use(cookieParser());
app.use(cors({ origin: allowedOrigins, credentials: true, optionsSuccessStatus: 200 }));
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(readSessions);

app.get("/health", (_req, res) => {
    const ready = mongoose.connection.readyState === 1;
    res.status(ready ? 200 : 503).json({ status: ready ? "ok" : "connecting" });
});

// Serverless instances start without a connection; wait for it on every request.
app.use(asyncHandler(async (_req, _res, next) => {
    await ensureConnected();
    next();
}));

// Departments, categories and subcategories for the citizen grievance form.
app.get("/departments", (_req, res) => {
    res.set("Cache-Control", "public, max-age=3600");
    res.json(DEPARTMENT_LIST.map(({ key, name, categories }) => ({ key, name, categories })));
});

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
});

// Citizens upload a supporting PDF first, then send the returned filename
// with their grievance.
app.post("/upload", checkLogin, upload.single("file"), asyncHandler(async (req, res) => {
    if (!req.file) {
        return res.status(400).json({ error: "No file uploaded" });
    }
    const kind = contentType(req.file.buffer);
    if (!kind) {
        return res.status(400).json({ error: "Choose a PDF, JPEG, PNG or WebP file" });
    }
    const bucket = uploadsBucket();
    if (!bucket) return res.status(503).json({ error: "File storage is not ready. Try again shortly." });

    const filename = storedFileName("attachment." + kind.split("/")[1]);
    await new Promise((resolve, reject) => {
        bucket.openUploadStream(filename, {
            metadata: { contentType: kind, originalName: safeFileName(req.file.originalname), uploadedBy: req.user.user.email, attached: false },
        })
            .on("finish", resolve)
            .on("error", reject)
            .end(req.file.buffer);
    });
    res.status(201).json({ message: "File uploaded successfully", filename });
    deleteStaleUploads(req.user.user.email).catch((error) => console.warn(`Could not delete stale uploads (${error.name}).`));
}));

// The uploader, and staff of the department the file's grievance belongs to.
async function canReadFile(req, file) {
    if (req.user && file.metadata?.uploadedBy === req.user.user.email) return true;
    if (!req.staff || !(await Staff.exists({ _id: req.staff._id, active: true, department: { $in: ["all", req.staff.department] } }))) return false;
    return Boolean(await Grievance.exists({ $or: [{ fileName: file.filename }, { "attachments.fileName": file.filename }], department: req.staff.departmentName }));
}

function sendFile(disposition) {
    return asyncHandler(async (req, res) => {
        if (!req.user && !req.staff) return res.status(401).json({ error: "Please log in to view documents." });
        const bucket = uploadsBucket();
        if (!bucket) return res.status(503).json({ error: "File storage is not ready. Try again shortly." });
        const file = await findStoredFile(req.params.filename);
        if (!file || !(await canReadFile(req, file))) return res.status(404).json({ error: "File not found" });

        res.set("Content-Type", file.metadata?.contentType || "application/pdf");
        res.set("Cache-Control", "private, no-store");
        res.set("Content-Disposition", `${disposition}; filename="${file.filename}"`);
        res.set("X-Content-Type-Options", "nosniff");
        bucket.openDownloadStream(file._id)
            .on("error", (error) => {
                console.error(`Could not stream a stored file (${error.name}).`);
                if (!res.headersSent) res.status(500).json({ error: "Could not read the file" });
                else res.destroy();
            })
            .pipe(res);
    });
}

app.get("/file/:filename", sendFile("inline"));
app.get("/download/:filename", sendFile("attachment"));

app.use("/user", userRouter);
app.use("/staff", staffRouter);
app.use("/contact", contactRouter);
app.use("/grievance/conversation/staff", require("./routers/conversations")(true));
app.use("/grievance/conversation/citizen", require("./routers/conversations")(false));
app.use("/grievance", grievanceRouter);
app.use("/api/ai", localAiRouter);
app.use("/api/analyzer", analyzerRouter);

app.use((_req, res) => res.status(404).json({ message: "Not found" }));

// Every error ends here as JSON instead of an HTML page or a crashed process.
app.use((error, _req, res, _next) => {
    if (error.type === "entity.parse.failed") {
        return res.status(400).json({ message: "The request body is not valid JSON." });
    }
    if (error.type === "entity.too.large") {
        return res.status(413).json({ message: "The request is too large." });
    }
    if (error.databaseUnavailable) {
        console.error(`Database unavailable (${error.name}).`);
        return res.status(503).json({ message: "The service is temporarily unavailable. Please try again shortly." });
    }
    if (error instanceof multer.MulterError) {
        const tooLarge = error.code === "LIMIT_FILE_SIZE";
        const message = tooLarge ? "Files must be 4 MB or smaller" : "Upload PDF files in the expected field";
        return res.status(tooLarge ? 413 : 400).json({ error: message, message, detail: message });
    }
    if (error instanceof mongoose.Error.CastError) {
        return res.status(400).json({ message: `Invalid value for ${error.path}.` });
    }
    console.error("Unhandled request error:", error);
    if (res.headersSent) return res.destroy();
    res.status(500).json({ message: "Something went wrong. Please try again." });
});

module.exports = app;
