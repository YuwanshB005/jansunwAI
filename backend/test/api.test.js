// Backend regression tests. They start a throwaway local `mongod` (never the
// database in .env.local) and skip with a message when mongod is not installed.
const { test, before, after, describe } = require("node:test");
const assert = require("node:assert/strict");
const { spawn, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");

const hasMongod = spawnSync("mongod", ["--version"]).status === 0;
process.env.JWT_SECRET = "test-secret-not-for-real-use";

let mongod, dbPath, server, base, mongoose, jwt;

function freePort() {
    return new Promise((resolve, reject) => {
        const probe = net.createServer().listen(0, "127.0.0.1", () => {
            const { port } = probe.address();
            probe.close(() => resolve(port));
        }).on("error", reject);
    });
}

async function call(method, url, { body, cookie, headers = {}, raw } = {}) {
    const response = await fetch(base + url, {
        method,
        headers: {
            ...(body !== undefined && !raw ? { "Content-Type": "application/json" } : {}),
            ...(cookie ? { Cookie: `token=${cookie}` } : {}),
            ...headers,
        },
        body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
    });
    const textBody = await response.text();
    let json;
    try { json = JSON.parse(textBody); } catch { json = undefined; }
    return { status: response.status, json, text: textBody, headers: response.headers };
}

function tokenFrom(response) {
    return /token=([^;]*)/.exec(response.headers.get("set-cookie") || "")?.[1];
}

const citizen = {
    name: "Test Citizen", email: "Citizen@Example.test", password: "correct horse",
    gender: "Female", phone: "9876543210", address: "1 Test Street", city: "Patna", state: "Bihar", pincode: "800001",
};

describe("JansunwAI backend", { skip: !hasMongod && "mongod is not installed" }, () => {
    let token;

    before(async () => {
        dbPath = fs.mkdtempSync(path.join(os.tmpdir(), "jansunwai-test-db-"));
        const port = await freePort();
        mongod = spawn("mongod", ["--dbpath", dbPath, "--port", String(port), "--bind_ip", "127.0.0.1", "--quiet"],
            { stdio: "ignore" });
        mongoose = require("mongoose");
        jwt = require("jsonwebtoken");
        const deadline = Date.now() + 20000;
        for (;;) {
            try {
                await mongoose.connect(`mongodb://127.0.0.1:${port}/jansunwai-test`, { serverSelectionTimeoutMS: 1000 });
                break;
            } catch (error) {
                if (Date.now() > deadline) throw error;
            }
        }
        await mongoose.connection.syncIndexes();
        const app = require("../app");
        await new Promise((resolve) => { server = app.listen(0, "127.0.0.1", resolve); });
        base = `http://127.0.0.1:${server.address().port}`;
    });

    after(async () => {
        await new Promise((resolve) => server ? server.close(resolve) : resolve());
        await mongoose?.disconnect();
        mongod?.kill();
        await new Promise((resolve) => mongod ? mongod.once("exit", resolve) : resolve());
        fs.rmSync(dbPath, { recursive: true, force: true });
    });

    describe("accounts", () => {
        test("signup returns the user without the password hash", async () => {
            const response = await call("POST", "/user/signup", { body: citizen });
            assert.equal(response.status, 200);
            assert.equal(response.json.email, "citizen@example.test");
            assert.equal(response.json.password, undefined);
        });

        test("duplicate signup is a 400 that the signup page reports", async () => {
            const response = await call("POST", "/user/signup", { body: citizen });
            assert.equal(response.status, 400);
            assert.equal(response.json.message, "User already exists");
        });

        test("signup with missing or invalid fields is a 422, not a crash", async () => {
            const missing = await call("POST", "/user/signup", { body: { email: "x@example.test", password: "p" } });
            assert.equal(missing.status, 422);
            assert.ok(missing.json.fields.includes("name"));
            const invalid = await call("POST", "/user/signup", { body: { ...citizen, email: "new@example.test", pincode: "12" } });
            assert.equal(invalid.status, 422);
            assert.deepEqual(invalid.json.fields, ["pincode"]);
        });

        test("wrong password is a 401 so the login page does not log in", async () => {
            const response = await call("POST", "/user/login", { body: { email: citizen.email, password: "wrong" } });
            assert.equal(response.status, 401);
            assert.equal(tokenFrom(response), undefined);
        });

        test("missing credentials and query objects are rejected", async () => {
            assert.equal((await call("POST", "/user/login", { body: { email: citizen.email } })).status, 400);
            assert.equal((await call("POST", "/user/login", { body: {} })).status, 400);
            const injection = await call("POST", "/user/login",
                { body: { email: { $ne: null }, password: citizen.password } });
            assert.equal(injection.status, 400);
            assert.equal((await call("POST", "/user/login", { body: { email: "nobody@example.test", password: "x" } })).status, 404);
        });

        test("login issues an expiring token without the password hash", async () => {
            const response = await call("POST", "/user/login",
                { body: { email: "CITIZEN@example.test", password: citizen.password } });
            assert.equal(response.status, 200);
            token = tokenFrom(response);
            assert.equal(response.json.token, token);
            const payload = jwt.decode(token);
            assert.equal(payload.user.password, undefined);
            assert.equal(payload.exp - payload.iat, 2 * 60 * 60);
            assert.match(response.headers.get("set-cookie"), /Max-Age=7200/);
        });

        test("old tokens without an expiry and forged tokens are refused", async () => {
            const legacy = jwt.sign({ user: jwt.decode(token).user }, process.env.JWT_SECRET);
            assert.equal((await call("GET", "/user/username", { cookie: legacy })).status, 401);
            const forged = jwt.sign({ user: jwt.decode(token).user }, "another-secret", { expiresIn: 60 });
            assert.equal((await call("GET", "/user/username", { cookie: forged })).status, 401);
        });

        test("token lookup answers 401 for a bad token instead of crashing", async () => {
            assert.equal((await call("GET", "/user/token/garbage")).status, 401);
            const response = await call("GET", `/user/token/${token}`);
            assert.equal(response.status, 200);
            assert.equal(response.json.name, citizen.name);
            assert.equal(response.json.password, undefined);
        });

        test("the user directory endpoint is gone", async () => {
            assert.equal((await call("GET", "/user/allusers/contact")).status, 404);
        });

        test("profile update keeps blank fields and maps district to city", async () => {
            const response = await call("PUT", "/user/profileUpdate", {
                cookie: token,
                body: { name: "", gender: "", state: "", district: "Gaya", pincode: "", address: "", mobile: "" },
            });
            assert.equal(response.status, 200);
            assert.equal(response.json.user.city, "Gaya");
            assert.equal(response.json.user.name, citizen.name);
            assert.equal(response.json.user.password, undefined);
            token = tokenFrom(response);

            const empty = await call("PUT", "/user/profileUpdate", { cookie: token, body: { name: "" } });
            assert.equal(empty.status, 400);
            const badPin = await call("PUT", "/user/profileUpdate", { cookie: token, body: { pincode: "12ab" } });
            assert.equal(badPin.status, 422);
            assert.equal((await call("PUT", "/user/profileUpdate", { body: { name: "x" } })).status, 401);
        });
    });

    describe("grievances", () => {
        let code;

        test("filing needs a login", async () => {
            const response = await call("POST", "/grievance", { body: { department: "Posts", description: "x" } });
            assert.equal(response.status, 401);
        });

        test("filing stores category, subcategory and remarks", async () => {
            const response = await call("POST", "/grievance", {
                cookie: token,
                body: { department: "Posts", category: "billing", subcategory: "refund",
                    description: "Parcel not delivered", remarks: "Urgent", file: {} },
            });
            assert.equal(response.status, 201);
            assert.equal(response.json.category, "billing");
            assert.equal(response.json.subcategory, "refund");
            assert.equal(response.json.remarks, "Urgent");
            assert.equal(response.json.complainantEmail, "citizen@example.test");
            assert.match(response.json.grievanceCode, /^GRV-\d+-[0-9A-F]{8}$/);
            code = response.json.grievanceCode;
        });

        test("filing without a description is a 400", async () => {
            const response = await call("POST", "/grievance", { cookie: token, body: { department: "Posts" } });
            assert.equal(response.status, 400);
        });

        test("citizens see their own grievances and can track by code", async () => {
            const mine = await call("GET", "/grievance", { cookie: token });
            assert.equal(mine.status, 200);
            assert.equal(mine.json.length, 1);
            const tracked = await call("GET", `/grievance/grievanceCode/${code.toLowerCase()}`);
            assert.equal(tracked.status, 200);
            assert.equal(tracked.json.grievanceCode, code);
            assert.equal((await call("GET", "/grievance/grievanceCode/GRV-0-NOPE")).status, 404);
        });

        test("the admin's Resolution Provided status is accepted", async () => {
            const response = await call("PUT", `/grievance/grievanceCode/${code}`,
                { body: { currentStatus: "Resolution Provided", aiResolved: true } });
            assert.equal(response.status, 200);
            assert.equal(response.json.currentStatus, "Resolution Provided");
            assert.equal(response.json.aiResolved, true);
        });

        test("unknown statuses and non-boolean flags are rejected", async () => {
            const hacked = await call("PUT", `/grievance/grievanceCode/${code}`, { body: { currentStatus: "HACKED" } });
            assert.equal(hacked.status, 400);
            const flag = await call("PUT", `/grievance/grievanceCode/${code}`,
                { body: { currentStatus: "Rejected", aiResolved: "yes" } });
            assert.equal(flag.status, 400);
            const current = await call("GET", `/grievance/grievanceCode/${code}`);
            assert.equal(current.json.currentStatus, "Resolution Provided");
        });

        test("the admin list returns every grievance", async () => {
            const response = await call("GET", "/grievance/allGrievances");
            assert.equal(response.status, 200);
            assert.equal(response.json.length, 1);
        });
    });

    describe("files and errors", () => {
        const pdf = Buffer.from("%PDF-1.4\n% test document\n");

        function form(content, name) {
            const data = new FormData();
            data.append("file", new Blob([content]), name);
            return data;
        }

        test("upload needs a login", async () => {
            const response = await call("POST", "/upload", { raw: form(pdf, "a.pdf") });
            assert.equal(response.status, 401);
        });

        test("only PDF content is accepted", async () => {
            const response = await call("POST", "/upload", { cookie: token, raw: form("hello", "notes.pdf") });
            assert.equal(response.status, 400);
        });

        test("files over 5 MB are refused", async () => {
            const big = Buffer.concat([pdf, Buffer.alloc(5 * 1024 * 1024)]);
            const response = await call("POST", "/upload", { cookie: token, raw: form(big, "big.pdf") });
            assert.equal(response.status, 413);
        });

        test("a PDF uploads and downloads with a safe name", async () => {
            const upload = await call("POST", "/upload", { cookie: token, raw: form(pdf, "my \"report\".pdf") });
            assert.equal(upload.status, 201);
            assert.equal(upload.json.filename, "my _report_.pdf");
            const download = await call("GET", `/download/${encodeURIComponent(upload.json.filename)}`);
            assert.equal(download.status, 200);
            assert.equal(download.headers.get("content-type"), "application/pdf");
            assert.match(download.headers.get("content-disposition"), /^attachment; filename="my _report_.pdf"$/);
            assert.equal(download.text, pdf.toString());
            assert.equal((await call("GET", "/file/missing.pdf")).status, 404);
        });

        test("malformed JSON gets a JSON 400 instead of an HTML error page", async () => {
            const response = await call("POST", "/user/login",
                { raw: "{not json", headers: { "Content-Type": "application/json" } });
            assert.equal(response.status, 400);
            assert.ok(response.json.message);
        });

        test("unknown routes answer JSON 404", async () => {
            const response = await call("GET", "/nope");
            assert.equal(response.status, 404);
            assert.equal(response.json.message, "Not found");
        });

        test("the server is still alive after every bad request above", async () => {
            assert.equal((await call("GET", "/health")).status, 200);
        });
    });
});
