const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const multer = require("multer");
const { GridFSBucket } = mongoose.mongo;
const userRouter = require("./routers/user");
const grievanceRouter = require("./routers/grievance");
const localAiRouter = require("./routers/local-ai");
const { checkLogin } = require("./middlewares/auth");
const asyncHandler = require("./utils/async-handler");

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

const app = express();

app.use(cookieParser());
app.use(cors({
    origin: ["http://localhost:5173", "http://localhost:5174"],
    credentials: true,
    optionsSuccessStatus: 200,
}));
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

function uploadsBucket() {
    if (mongoose.connection.readyState !== 1) return null;
    return new GridFSBucket(mongoose.connection.db, { bucketName: "uploads" });
}

// Keep the stored name safe to echo back in a Content-Disposition header.
function safeFileName(name) {
    const cleaned = String(name || "").normalize("NFKC").replace(/[^\w.\- ]+/g, "_").trim().slice(0, 120);
    return cleaned || "document.pdf";
}

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
});

app.post("/upload", checkLogin, upload.single("file"), asyncHandler(async (req, res) => {
    if (!req.file) {
        return res.status(400).json({ error: "No file uploaded" });
    }
    if (req.file.buffer.subarray(0, 5).toString("latin1") !== "%PDF-") {
        return res.status(400).json({ error: "Only PDF files can be uploaded" });
    }
    const bucket = uploadsBucket();
    if (!bucket) return res.status(503).json({ error: "File storage is not ready. Try again shortly." });

    const filename = safeFileName(req.file.originalname);
    await new Promise((resolve, reject) => {
        bucket.openUploadStream(filename, {
            metadata: { contentType: "application/pdf", uploadedBy: req.user.user.email },
        })
            .on("finish", resolve)
            .on("error", reject)
            .end(req.file.buffer);
    });
    res.status(201).json({ message: "File uploaded successfully", filename });
}));

function sendFile(disposition) {
    return asyncHandler(async (req, res) => {
        const bucket = uploadsBucket();
        if (!bucket) return res.status(503).json({ error: "File storage is not ready. Try again shortly." });
        const [file] = await bucket.find({ filename: req.params.filename }).sort({ uploadDate: -1 }).limit(1).toArray();
        if (!file) return res.status(404).json({ error: "File not found" });

        res.set("Content-Type", "application/pdf");
        res.set("Content-Disposition", `${disposition}; filename="${safeFileName(file.filename)}"`);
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

app.get("/health", (_req, res) => {
    const ready = mongoose.connection.readyState === 1;
    res.status(ready ? 200 : 503).json({ status: ready ? "ok" : "connecting" });
});
app.use("/user", userRouter);
app.use("/grievance", grievanceRouter);
app.use("/api/ai", localAiRouter);

app.use((_req, res) => res.status(404).json({ message: "Not found" }));

// Every error ends here as JSON instead of an HTML page or a crashed process.
app.use((error, _req, res, _next) => {
    if (error.type === "entity.parse.failed") {
        return res.status(400).json({ message: "The request body is not valid JSON." });
    }
    if (error.type === "entity.too.large") {
        return res.status(413).json({ message: "The request is too large." });
    }
    if (error instanceof multer.MulterError) {
        const tooLarge = error.code === "LIMIT_FILE_SIZE";
        return res.status(tooLarge ? 413 : 400).json({
            error: tooLarge ? "PDF files must be 5 MB or smaller" : "Upload one PDF in the \"file\" field",
        });
    }
    if (error instanceof mongoose.Error.CastError) {
        return res.status(400).json({ message: `Invalid value for ${error.path}.` });
    }
    console.error("Unhandled request error:", error);
    if (res.headersSent) return res.destroy();
    res.status(500).json({ message: "Something went wrong. Please try again." });
});

module.exports = app;
