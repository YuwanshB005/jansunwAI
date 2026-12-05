// Backend regression tests. They start a throwaway local `mongod` (never the
// database in .env.local) and skip with a message when mongod is not installed.
// The spam service and Gemini are replaced by local stand-ins.
const { test, before, after, describe, mock } = require("node:test");
const assert = require("node:assert/strict");
const { spawn, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const http = require("node:http");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");

const hasMongod = spawnSync("mongod", ["--version"]).status === 0;
process.env.JWT_SECRET = "test-secret-not-for-real-use";
process.env.GEMINI_API_KEY = "test-key";

let mongod, dbPath, server, spamServer, base, mongoose, jwt, bcrypt;
const geminiRequests = [];

function freePort() {
    return new Promise((resolve, reject) => {
        const probe = net.createServer().listen(0, "127.0.0.1", () => {
            const { port } = probe.address();
            probe.close(() => resolve(port));
        }).on("error", reject);
    });
}

async function call(method, url, { body, cookie, staff, headers = {}, raw } = {}) {
    const cookies = [cookie && `token=${cookie}`, staff && `staff_token=${staff}`].filter(Boolean).join("; ");
    const response = await fetch(base + url, {
        method,
        headers: {
            ...(body !== undefined && !raw ? { "Content-Type": "application/json" } : {}),
            ...(cookies ? { Cookie: cookies } : {}),
            ...headers,
        },
        body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
    });
    const textBody = await response.text();
    let json;
    try { json = JSON.parse(textBody); } catch { json = undefined; }
    return { status: response.status, json, text: textBody, headers: response.headers };
}

function cookieFrom(response, name = "token") {
    return new RegExp(`${name}=([^;]*)`).exec(response.headers.get("set-cookie") || "")?.[1];
}

function form(field, files) {
    const data = new FormData();
    for (const [content, name] of files) data.append(field, new Blob([content]), name);
    return data;
}

const pdf = Buffer.from("%PDF-1.4\n% test document\n");
const citizen = {
    name: "Test Citizen", email: "Citizen@Example.test", password: "correct horse",
    gender: "Female", phone: "9876543210", address: "1 Test Street", city: "Patna", state: "Bihar", pincode: "800001",
};
const otherCitizen = { ...citizen, name: "Other Citizen", email: "other@example.test" };

describe("JansunwAI backend", { skip: !hasMongod && "mongod is not installed" }, () => {
    let token, otherToken, postsStaff, healthStaff;

    before(async () => {
        dbPath = fs.mkdtempSync(path.join(os.tmpdir(), "jansunwai-test-db-"));
        const port = await freePort();
        mongod = spawn("mongod", ["--dbpath", dbPath, "--port", String(port), "--bind_ip", "127.0.0.1", "--quiet"],
            { stdio: "ignore" });

        // Stand-in spam service: anything mentioning "lottery" is spam.
        spamServer = http.createServer((req, res) => {
            let data = "";
            req.on("data", (chunk) => { data += chunk; });
            req.on("end", () => {
                res.setHeader("Content-Type", "application/json");
                res.end(JSON.stringify({ spam: /lottery/i.test(JSON.parse(data).description) }));
            });
        });
        await new Promise((resolve) => spamServer.listen(0, "127.0.0.1", resolve));
        process.env.SPAM_SERVICE_URL = `http://127.0.0.1:${spamServer.address().port}/predict`;

        // Stand-in Gemini: records the request and echoes the question.
        const realFetch = globalThis.fetch;
        mock.method(globalThis, "fetch", async (url, options) => {
            if (String(url).startsWith("https://generativelanguage.googleapis.com/")) {
                const body = JSON.parse(options.body);
                geminiRequests.push(body);
                const question = body.contents[0].parts.at(-1).text;
                return Response.json({ candidates: [{ content: { parts: [{ text: `Answer to: ${question}` }] } }] });
            }
            return realFetch(url, options);
        });

        mongoose = require("mongoose");
        jwt = require("jsonwebtoken");
        bcrypt = require("bcryptjs");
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
        const Staff = require("../models/staff");
        const password = await bcrypt.hash("staff password 1", 4);
        await Staff.create([
            { name: "Posts Officer", email: "posts@example.test", password, department: "posts" },
            { name: "Health Officer", email: "health@example.test", password, department: "health_welfare" },
            { name: "Chief Officer", email: "chief@example.test", password, department: "all" },
        ]);
        const app = require("../app");
        await new Promise((resolve) => { server = app.listen(0, "127.0.0.1", resolve); });
        base = `http://127.0.0.1:${server.address().port}`;
    });

    after(async () => {
        mock.restoreAll();
        await new Promise((resolve) => server ? server.close(resolve) : resolve());
        await new Promise((resolve) => spamServer ? spamServer.close(resolve) : resolve());
        await mongoose?.disconnect();
        mongod?.kill();
        await new Promise((resolve) => mongod ? mongod.once("exit", resolve) : resolve());
        fs.rmSync(dbPath, { recursive: true, force: true });
    });

    describe("citizen accounts", () => {
        test("signup returns the user without the password hash", async () => {
            const response = await call("POST", "/user/signup", { body: citizen });
            assert.equal(response.status, 200);
            assert.equal(response.json.email, "citizen@example.test");
            assert.equal(response.json.password, undefined);
            assert.equal((await call("POST", "/user/signup", { body: otherCitizen })).status, 200);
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
            assert.equal(cookieFrom(response), undefined);
        });

        test("missing credentials and query objects are rejected", async () => {
            assert.equal((await call("POST", "/user/login", { body: { email: citizen.email } })).status, 400);
            assert.equal((await call("POST", "/user/login", { body: {} })).status, 400);
            const injection = await call("POST", "/user/login",
                { body: { email: { $ne: null }, password: citizen.password } });
            assert.equal(injection.status, 400);
            assert.equal((await call("POST", "/user/login", { body: { email: "nobody@example.test", password: "x" } })).status, 404);
        });

        test("login sets an HttpOnly, expiring cookie and never returns the token", async () => {
            const response = await call("POST", "/user/login",
                { body: { email: "CITIZEN@example.test", password: citizen.password } });
            assert.equal(response.status, 200);
            token = cookieFrom(response);
            assert.ok(token);
            assert.equal(response.json.token, undefined);
            assert.ok(!response.text.includes(token));
            assert.equal(response.json.user.password, undefined);
            const cookie = response.headers.get("set-cookie");
            assert.match(cookie, /HttpOnly/);
            assert.match(cookie, /SameSite=Lax/);
            assert.match(cookie, /Max-Age=7200/);
            const payload = jwt.decode(token);
            assert.equal(payload.user.password, undefined);
            assert.equal(payload.aud, "citizen");
            assert.equal(payload.exp - payload.iat, 2 * 60 * 60);

            const other = await call("POST", "/user/login", { body: { email: otherCitizen.email, password: citizen.password } });
            otherToken = cookieFrom(other);
        });

        test("legacy, forged and staff tokens are refused as citizen sessions", async () => {
            const { user } = jwt.decode(token);
            const legacy = jwt.sign({ user }, process.env.JWT_SECRET, { expiresIn: 60 });
            assert.equal((await call("GET", "/user/username", { cookie: legacy })).status, 401);
            const forged = jwt.sign({ user }, "another-secret", { audience: "citizen", expiresIn: 60 });
            assert.equal((await call("GET", "/user/username", { cookie: forged })).status, 401);
        });

        test("the session is checked through /user/username, not a token in the URL", async () => {
            const response = await call("GET", "/user/username", { cookie: token });
            assert.equal(response.status, 200);
            assert.equal(response.json.name, citizen.name);
            assert.equal(response.json.password, undefined);
            assert.equal((await call("GET", `/user/token/${token}`)).status, 404);
            assert.equal((await call("GET", "/user/username")).status, 401);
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
            token = cookieFrom(response);

            const empty = await call("PUT", "/user/profileUpdate", { cookie: token, body: { name: "" } });
            assert.equal(empty.status, 400);
            const badPin = await call("PUT", "/user/profileUpdate", { cookie: token, body: { pincode: "12ab" } });
            assert.equal(badPin.status, 422);
            assert.equal((await call("PUT", "/user/profileUpdate", { body: { name: "x" } })).status, 401);
        });

        test("logout clears the session cookie", async () => {
            const response = await call("GET", "/user/logout", { cookie: token });
            assert.equal(response.status, 200);
            assert.match(response.headers.get("set-cookie"), /token=;/);
        });
    });

    describe("staff login", () => {
        const login = (email, department, password = "staff password 1") =>
            call("POST", "/staff/login", { body: { email, password, department } });

        test("wrong password, unknown email and missing fields are refused", async () => {
            assert.equal((await login("posts@example.test", "posts", "nope")).status, 401);
            assert.equal((await login("nobody@example.test", "posts")).status, 401);
            assert.equal((await call("POST", "/staff/login", { body: { email: "posts@example.test" } })).status, 400);
            assert.equal((await login("posts@example.test", "agriculture")).status, 400);
        });

        test("staff can only log in to their own department", async () => {
            const response = await login("posts@example.test", "health_welfare");
            assert.equal(response.status, 403);
            assert.equal(cookieFrom(response, "staff_token"), undefined);
        });

        test("a valid login sets an HttpOnly staff cookie", async () => {
            const response = await login("POSTS@example.test", "posts");
            assert.equal(response.status, 200);
            assert.equal(response.json.departmentName, "Posts");
            postsStaff = cookieFrom(response, "staff_token");
            assert.match(response.headers.get("set-cookie"), /HttpOnly/);
            healthStaff = cookieFrom(await login("health@example.test", "health_welfare"), "staff_token");
            assert.ok(healthStaff);
        });

        test("an all-departments account works for any department", async () => {
            const response = await login("chief@example.test", "income_tax");
            assert.equal(response.status, 200);
            const me = await call("GET", "/staff/me", { staff: cookieFrom(response, "staff_token") });
            assert.equal(me.json.departmentName, "Central Board of Direct Taxes (Income Tax)");
        });

        test("/staff/me needs a staff session, and a citizen session is not one", async () => {
            assert.equal((await call("GET", "/staff/me", { staff: postsStaff })).json.email, "posts@example.test");
            assert.equal((await call("GET", "/staff/me")).status, 401);
            const login = await call("POST", "/user/login", { body: { email: citizen.email, password: citizen.password } });
            token = cookieFrom(login);
            assert.equal((await call("GET", "/staff/me", { staff: token })).status, 401);
            assert.equal((await call("GET", "/user/username", { cookie: postsStaff })).status, 401);
        });
    });

    describe("grievances", () => {
        let code;

        test("filing needs a login and a known department", async () => {
            assert.equal((await call("POST", "/grievance", { body: { department: "Posts", description: "x" } })).status, 401);
            const unknown = await call("POST", "/grievance", { cookie: token, body: { department: "Agriculture", description: "x" } });
            assert.equal(unknown.status, 400);
            assert.equal((await call("POST", "/grievance", { cookie: token, body: { department: "Posts" } })).status, 400);
        });

        test("spam is rejected by the server even when the browser check is skipped", async () => {
            const response = await call("POST", "/grievance", {
                cookie: token, body: { department: "Posts", description: "Win the lottery now, click here" },
            });
            assert.equal(response.status, 422);
            assert.equal((await call("GET", "/grievance", { cookie: token })).json.length, 0);
        });

        test("filing fails safely when the spam service is down", async () => {
            const working = process.env.SPAM_SERVICE_URL;
            process.env.SPAM_SERVICE_URL = "http://127.0.0.1:9/predict";
            try {
                const response = await call("POST", "/grievance", {
                    cookie: token, body: { department: "Posts", description: "Parcel not delivered" },
                });
                assert.equal(response.status, 503);
            } finally {
                process.env.SPAM_SERVICE_URL = working;
            }
        });

        test("filing stores category, subcategory and remarks", async () => {
            const response = await call("POST", "/grievance", {
                cookie: token,
                body: { department: "Posts", category: "billing", subcategory: "refund",
                    description: "Parcel not delivered", remarks: "Urgent" },
            });
            assert.equal(response.status, 201);
            assert.equal(response.json.category, "billing");
            assert.equal(response.json.subcategory, "refund");
            assert.equal(response.json.remarks, "Urgent");
            assert.equal(response.json.complainantEmail, "citizen@example.test");
            assert.match(response.json.grievanceCode, /^GRV-\d+-[0-9A-F]{8}$/);
            code = response.json.grievanceCode;
        });

        test("citizens see only their own grievances", async () => {
            assert.equal((await call("GET", "/grievance", { cookie: token })).json.length, 1);
            assert.equal((await call("GET", "/grievance", { cookie: otherToken })).json.length, 0);
        });

        test("tracking shows full details only to the owner and the department's staff", async () => {
            const owner = await call("GET", `/grievance/grievanceCode/${code.toLowerCase()}`, { cookie: token });
            assert.equal(owner.json.complainantEmail, "citizen@example.test");
            const staff = await call("GET", `/grievance/grievanceCode/${code}`, { staff: postsStaff });
            assert.equal(staff.json.description, "Parcel not delivered");

            for (const viewer of [{}, { cookie: otherToken }, { staff: healthStaff }]) {
                const response = await call("GET", `/grievance/grievanceCode/${code}`, viewer);
                assert.equal(response.status, 200);
                assert.equal(response.json.currentStatus, "Complaint Filed");
                assert.equal(response.json.complainantName, undefined);
                assert.equal(response.json.complainantEmail, undefined);
                assert.equal(response.json.description, undefined);
            }
            assert.equal((await call("GET", "/grievance/grievanceCode/GRV-0-NOPE")).status, 404);
        });

        test("the admin list needs staff and shows only their department", async () => {
            assert.equal((await call("GET", "/grievance/allGrievances")).status, 401);
            assert.equal((await call("GET", "/grievance/allGrievances", { cookie: token })).status, 401);
            assert.equal((await call("GET", "/grievance/allGrievances", { staff: postsStaff })).json.length, 1);
            assert.equal((await call("GET", "/grievance/allGrievances", { staff: healthStaff })).json.length, 0);
        });

        test("only the department's staff can change the status", async () => {
            const update = { currentStatus: "Resolution Provided", aiResolved: true };
            assert.equal((await call("PUT", `/grievance/grievanceCode/${code}`, { body: update })).status, 401);
            assert.equal((await call("PUT", `/grievance/grievanceCode/${code}`, { cookie: token, body: update })).status, 401);
            assert.equal((await call("PUT", `/grievance/grievanceCode/${code}`, { staff: healthStaff, body: update })).status, 404);
            const response = await call("PUT", `/grievance/grievanceCode/${code}`, { staff: postsStaff, body: update });
            assert.equal(response.status, 200);
            assert.equal(response.json.currentStatus, "Resolution Provided");
            assert.equal(response.json.aiResolved, true);
        });

        test("unknown statuses and non-boolean flags are rejected", async () => {
            const hacked = await call("PUT", `/grievance/grievanceCode/${code}`,
                { staff: postsStaff, body: { currentStatus: "HACKED" } });
            assert.equal(hacked.status, 400);
            const flag = await call("PUT", `/grievance/grievanceCode/${code}`,
                { staff: postsStaff, body: { currentStatus: "Rejected", aiResolved: "yes" } });
            assert.equal(flag.status, 400);
        });
    });

    describe("documents", () => {
        let fileName;

        test("upload needs a login, PDF content and at most 5 MB", async () => {
            assert.equal((await call("POST", "/upload", { raw: form("file", [[pdf, "a.pdf"]]) })).status, 401);
            assert.equal((await call("POST", "/upload", { cookie: token, raw: form("file", [["hello", "a.pdf"]]) })).status, 400);
            const big = Buffer.concat([pdf, Buffer.alloc(5 * 1024 * 1024)]);
            assert.equal((await call("POST", "/upload", { cookie: token, raw: form("file", [[big, "big.pdf"]]) })).status, 413);
        });

        test("an upload gets a unique, URL-safe stored name", async () => {
            const first = await call("POST", "/upload", { cookie: token, raw: form("file", [[pdf, "my \"report\".pdf"]]) });
            const second = await call("POST", "/upload", { cookie: token, raw: form("file", [[pdf, "my \"report\".pdf"]]) });
            assert.equal(first.status, 201);
            assert.match(first.json.filename, /^[0-9a-f]{16}-my_report_.pdf$/);
            assert.notEqual(first.json.filename, second.json.filename);
            fileName = first.json.filename;
        });

        test("a grievance can attach only the citizen's own, unused upload", async () => {
            const grievance = { department: "Posts", description: "Letter lost in transit", fileName };
            assert.equal((await call("POST", "/grievance", { cookie: otherToken, body: grievance })).status, 400);
            assert.equal((await call("POST", "/grievance", { cookie: token, body: { ...grievance, fileName: "nope.pdf" } })).status, 400);
            const created = await call("POST", "/grievance", { cookie: token, body: grievance });
            assert.equal(created.status, 201);
            assert.equal(created.json.fileName, fileName);
            assert.equal((await call("POST", "/grievance", { cookie: token, body: grievance })).status, 400);
        });

        test("the uploader and the department's staff can open it; others cannot", async () => {
            assert.equal((await call("GET", `/download/${fileName}`)).status, 401);
            assert.equal((await call("GET", `/download/${fileName}`, { cookie: otherToken })).status, 404);
            assert.equal((await call("GET", `/download/${fileName}`, { staff: healthStaff })).status, 404);
            const owner = await call("GET", `/file/${fileName}`, { cookie: token });
            assert.equal(owner.status, 200);
            const staff = await call("GET", `/download/${fileName}`, { staff: postsStaff });
            assert.equal(staff.status, 200);
            assert.equal(staff.headers.get("content-type"), "application/pdf");
            assert.equal(staff.headers.get("content-disposition"), `attachment; filename="${fileName}"`);
            assert.equal(staff.text, pdf.toString());
        });
    });

    describe("AI PDF analyzer", () => {
        test("needs a staff session", async () => {
            assert.equal((await call("POST", "/api/analyzer/init_rag", { raw: form("pdf_files", [[pdf, "a.pdf"]]) })).status, 401);
            const asCitizen = await call("POST", "/api/analyzer/ask_question", { cookie: token, body: { query: "hi" } });
            assert.equal(asCitizen.status, 401);
        });

        test("asks for a PDF before answering", async () => {
            const response = await call("POST", "/api/analyzer/ask_question", { staff: healthStaff, body: { query: "What is this?" } });
            assert.equal(response.status, 400);
            assert.ok(response.json.detail);
            const notPdf = await call("POST", "/api/analyzer/init_rag", { staff: healthStaff, raw: form("pdf_files", [["hello", "a.pdf"]]) });
            assert.equal(notPdf.status, 400);
            assert.ok(notPdf.json.message);
        });

        test("answers questions about the uploaded PDF", async () => {
            const init = await call("POST", "/api/analyzer/init_rag", { staff: postsStaff, raw: form("pdf_files", [[pdf, "a.pdf"]]) });
            assert.equal(init.status, 200);
            const response = await call("POST", "/api/analyzer/ask_question",
                { staff: postsStaff, body: { query: "Who is the complainant?" } });
            assert.equal(response.status, 200);
            assert.equal(response.json.answer, "Answer to: Who is the complainant?");
            const sent = geminiRequests.at(-1).contents[0].parts;
            assert.equal(sent[0].inlineData.mimeType, "application/pdf");
            assert.equal(Buffer.from(sent[0].inlineData.data, "base64").toString(), pdf.toString());
            // Another officer's session does not see this document.
            const other = await call("POST", "/api/analyzer/ask_question", { staff: healthStaff, body: { query: "Who?" } });
            assert.equal(other.status, 400);
        });
    });

    describe("errors", () => {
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
