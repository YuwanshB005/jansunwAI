// Backend regression tests. They use MONGO_TEST_URI when set (CI), otherwise
// start a throwaway local `mongod` (never the database in .env.local), and skip
// with a message when neither is available. Gemini is replaced by a stand-in.
const { test, before, after, describe, mock } = require("node:test");
const assert = require("node:assert/strict");
const { spawn, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");

const externalMongo = process.env.MONGO_TEST_URI;
const hasMongod = Boolean(externalMongo) || spawnSync("mongod", ["--version"]).status === 0;
process.env.JWT_SECRET = "test-secret-not-for-real-use";
process.env.GEMINI_API_KEY = "test-key";

let mongod, dbPath, server, base, mongoose, jwt, bcrypt;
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
const lockedCitizen = { ...citizen, name: "Locked Citizen", email: "locked@example.test" };
const postsGrievance = { department: "Posts", category: "Delivery", subcategory: "Not delivered" };
const STAFF_PASSWORD = "staff password 1";

const citizenLogin = (who, password = who.password) =>
    call("POST", "/user/login", { body: { email: who.email, password } });
const staffLogin = (email, department, password = STAFF_PASSWORD) =>
    call("POST", "/staff/login", { body: { email, password, department } });

describe("Jansunwai backend", { skip: !hasMongod && "mongod is not installed and MONGO_TEST_URI is not set" }, () => {
    let token, otherToken, postsStaff, healthStaff, chiefStaff;

    before(async () => {
        let uri = externalMongo;
        if (!uri) {
            dbPath = fs.mkdtempSync(path.join(os.tmpdir(), "jansunwai-test-db-"));
            const port = await freePort();
            mongod = spawn("mongod", ["--dbpath", dbPath, "--port", String(port), "--bind_ip", "127.0.0.1", "--quiet"],
                { stdio: "ignore" });
            uri = `mongodb://127.0.0.1:${port}/jansunwai-test`;
        }

        // Stand-in Gemini: records the request and echoes the question.
        const realFetch = globalThis.fetch;
        mock.method(globalThis, "fetch", async (url, options) => {
            if (String(url).startsWith("https://generativelanguage.googleapis.com/")) {
                const body = JSON.parse(options.body);
                geminiRequests.push(body);
                return Response.json(require("./fake-gemini").fakeGemini(body));
            }
            return realFetch(url, options);
        });

        mongoose = require("mongoose");
        jwt = require("jsonwebtoken");
        bcrypt = require("bcryptjs");
        const deadline = Date.now() + 20000;
        for (;;) {
            try {
                await mongoose.connect(uri, { serverSelectionTimeoutMS: 1000 });
                break;
            } catch (error) {
                if (Date.now() > deadline) throw error;
            }
        }
        await mongoose.connection.dropDatabase();
        const app = require("../app");
        await mongoose.connection.syncIndexes();
        const Staff = require("../models/staff");
        const password = await bcrypt.hash(STAFF_PASSWORD, 4);
        await Staff.create([
            { name: "Posts Officer", email: "posts@example.test", password, department: "posts" },
            { name: "Health Officer", email: "health@example.test", password, department: "health_welfare" },
            { name: "Chief Officer", email: "chief@example.test", password, department: "all" },
        ]);
        await new Promise((resolve) => { server = app.listen(0, "127.0.0.1", resolve); });
        base = `http://127.0.0.1:${server.address().port}`;
    });

    after(async () => {
        mock.restoreAll();
        await new Promise((resolve) => server ? server.close(resolve) : resolve());
        if (externalMongo) await mongoose?.connection.dropDatabase();
        await mongoose?.disconnect();
        if (mongod) {
            mongod.kill();
            await new Promise((resolve) => mongod.once("exit", resolve));
            fs.rmSync(dbPath, { recursive: true, force: true });
        }
    });

    describe("spam assessment", () => {
        const { assessSpam, modelSpamProbability } = require("../utils/spam");
        const fixtures = require("./spam-fixtures.json");

        test("the JS model matches scikit-learn on every fixture", () => {
            for (const fixture of fixtures) {
                const probability = modelSpamProbability(fixture.text);
                assert.ok(Math.abs(probability - fixture.spamProbability) < 1e-9, fixture.text);
                assert.equal(probability >= 0.5, fixture.spam, fixture.text);
            }
        });

        test("obvious junk is flagged and ordinary complaints, including Hindi, are not", () => {
            for (const junk of ["buy cheap watches click here win free money lottery", "test test test", "hello",
                "Visit www.example.com for free gifts and offers"]) {
                assert.equal(assessSpam(junk).spam, true, junk);
            }
            for (const genuine of ["My EPF withdrawal claim was rejected without any reason.",
                "मेरे क्षेत्र में पिछले पांच दिनों से पानी की आपूर्ति बंद है।",
                "Sadak par bahut gaddhe hain, kripya marammat karein"]) {
                assert.equal(assessSpam(genuine).spam, false, genuine);
            }
        });
    });

    describe("citizen accounts", () => {
        test("signup returns the user without the password hash", async () => {
            const response = await call("POST", "/user/signup", { body: citizen });
            assert.equal(response.status, 200);
            assert.equal(response.json.email, "citizen@example.test");
            assert.equal(response.json.password, undefined);
            for (const who of [otherCitizen, lockedCitizen]) {
                assert.equal((await call("POST", "/user/signup", { body: who })).status, 200);
            }
        });

        test("duplicate signup is a 400 that the signup page reports", async () => {
            const response = await call("POST", "/user/signup", { body: citizen });
            assert.equal(response.status, 400);
            assert.equal(response.json.message, "User already exists");
        });

        test("signup problems are a 422 with a message the page can show", async () => {
            const missing = await call("POST", "/user/signup", { body: { email: "x@example.test", password: "p" } });
            assert.equal(missing.status, 422);
            assert.ok(missing.json.fields.includes("name"));
            const short = await call("POST", "/user/signup", { body: { ...citizen, email: "new@example.test", password: "short" } });
            assert.equal(short.status, 422);
            assert.match(short.json.message, /at least 8/);
            const invalid = await call("POST", "/user/signup", { body: { ...citizen, email: "new@example.test", pincode: "12" } });
            assert.equal(invalid.status, 422);
            assert.deepEqual(invalid.json.fields, ["pincode"]);
            const unchosen = await call("POST", "/user/signup", { body: { ...citizen, email: "new@example.test", city: "choose" } });
            assert.deepEqual(unchosen.json.fields, ["city"]);
        });

        test("wrong password is a 401 so the login page does not log in", async () => {
            const response = await citizenLogin(citizen, "wrong password");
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

        test("five failed logins lock the account for 15 minutes", async () => {
            for (let attempt = 0; attempt < 5; attempt += 1) {
                assert.equal((await citizenLogin(lockedCitizen, "wrong password")).status, 401);
            }
            const locked = await citizenLogin(lockedCitizen);
            assert.equal(locked.status, 429);
            assert.match(locked.json.message, /15 minutes/);
            assert.equal((await citizenLogin(citizen)).status, 200, "other accounts are unaffected");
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
            otherToken = cookieFrom(await citizenLogin(otherCitizen));
        });

        test("legacy and forged tokens are refused as citizen sessions", async () => {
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

        test("change password checks the current one and the new one's length", async () => {
            const change = (body, cookie = token) => call("PUT", "/user/password", { cookie, body });
            assert.equal((await change({ currentPassword: "x", newPassword: "new password 1" }, undefined)).status, 401);
            assert.equal((await change({ currentPassword: citizen.password })).status, 400);
            assert.equal((await change({ currentPassword: citizen.password, newPassword: "short" })).status, 422);
            assert.equal((await change({ currentPassword: citizen.password, newPassword: citizen.password })).status, 422);
            const wrong = await change({ currentPassword: "not my password", newPassword: "new password 1" });
            assert.equal(wrong.status, 401);
            assert.match(wrong.json.message, /current password/);

            const changed = await change({ currentPassword: citizen.password, newPassword: "new password 1" });
            assert.equal(changed.status, 200);
            token = cookieFrom(changed);
            assert.equal((await citizenLogin(citizen)).status, 401, "the old password stops working");
            assert.equal((await citizenLogin(citizen, "new password 1")).status, 200);
            const back = await change({ currentPassword: "new password 1", newPassword: citizen.password });
            assert.equal(back.status, 200);
            token = cookieFrom(back);
        });

        test("logout clears the session cookie", async () => {
            const response = await call("GET", "/user/logout", { cookie: token });
            assert.equal(response.status, 200);
            assert.match(response.headers.get("set-cookie"), /token=;/);
            token = cookieFrom(await citizenLogin(citizen));
        });
    });

    describe("staff accounts", () => {
        test("wrong password, unknown email and missing fields are refused", async () => {
            assert.equal((await staffLogin("posts@example.test", "posts", "nope")).status, 401);
            assert.equal((await staffLogin("nobody@example.test", "posts")).status, 401);
            assert.equal((await call("POST", "/staff/login", { body: { email: "posts@example.test" } })).status, 400);
            assert.equal((await staffLogin("posts@example.test", "agriculture")).status, 400);
        });

        test("staff can only log in to their own department", async () => {
            const response = await staffLogin("posts@example.test", "health_welfare");
            assert.equal(response.status, 403);
            assert.equal(cookieFrom(response, "staff_token"), undefined);
        });

        test("a valid login sets an HttpOnly staff cookie", async () => {
            const response = await staffLogin("POSTS@example.test", "posts");
            assert.equal(response.status, 200);
            assert.equal(response.json.departmentName, "Posts");
            postsStaff = cookieFrom(response, "staff_token");
            assert.match(response.headers.get("set-cookie"), /HttpOnly/);
            healthStaff = cookieFrom(await staffLogin("health@example.test", "health_welfare"), "staff_token");
            assert.ok(healthStaff);
        });

        test("an all-departments account works for any department and can manage staff", async () => {
            const response = await staffLogin("chief@example.test", "posts");
            assert.equal(response.status, 200);
            chiefStaff = cookieFrom(response, "staff_token");
            const me = await call("GET", "/staff/me", { staff: chiefStaff });
            assert.equal(me.json.departmentName, "Posts");
            assert.equal(me.json.canManageStaff, true);
            assert.equal((await call("GET", "/staff/me", { staff: postsStaff })).json.canManageStaff, false);
        });

        test("/staff/me needs a staff session, and a citizen session is not one", async () => {
            assert.equal((await call("GET", "/staff/me", { staff: postsStaff })).json.email, "posts@example.test");
            assert.equal((await call("GET", "/staff/me")).status, 401);
            assert.equal((await call("GET", "/staff/me", { staff: token })).status, 401);
            assert.equal((await call("GET", "/user/username", { cookie: postsStaff })).status, 401);
        });

        test("only all-department administrators can list and add staff", async () => {
            assert.equal((await call("GET", "/staff", { staff: postsStaff })).status, 403);
            const list = await call("GET", "/staff", { staff: chiefStaff });
            assert.equal(list.status, 200);
            assert.equal(list.json.length, 3);
            assert.equal(list.json[0].password, undefined);

            const newcomer = { name: "New Officer", email: "new@example.test", department: "posts", password: "short" };
            assert.equal((await call("POST", "/staff", { staff: chiefStaff, body: newcomer })).status, 422);
            const created = await call("POST", "/staff", { staff: chiefStaff, body: { ...newcomer, password: "a long password" } });
            assert.equal(created.status, 201);
            assert.equal(created.json.departmentName, "Posts");
            assert.equal((await call("POST", "/staff", { staff: chiefStaff, body: { ...newcomer, password: "a long password" } })).status, 409);
            assert.equal((await staffLogin("new@example.test", "posts", "a long password")).status, 200);
        });

        test("deactivating an account ends its sessions and blocks login; resetting a password works", async () => {
            const newcomer = (await call("GET", "/staff", { staff: chiefStaff })).json.find((s) => s.email === "new@example.test");
            const session = cookieFrom(await staffLogin("new@example.test", "posts", "a long password"), "staff_token");
            assert.equal((await call("GET", "/grievance/allGrievances", { staff: session })).status, 200);

            const off = await call("PATCH", `/staff/${newcomer._id}`, { staff: chiefStaff, body: { active: false } });
            assert.equal(off.json.active, false);
            assert.equal((await call("GET", "/grievance/allGrievances", { staff: session })).status, 401);
            assert.equal((await staffLogin("new@example.test", "posts", "a long password")).status, 401);

            await call("PATCH", `/staff/${newcomer._id}`, { staff: chiefStaff, body: { active: true, password: "another long one" } });
            assert.equal((await staffLogin("new@example.test", "posts", "another long one")).status, 200);

            const me = (await call("GET", "/staff", { staff: chiefStaff })).json.find((s) => s.email === "chief@example.test");
            assert.equal((await call("PATCH", `/staff/${me._id}`, { staff: chiefStaff, body: { active: false } })).status, 422);
            assert.equal((await call("PATCH", "/staff/not-an-id", { staff: chiefStaff, body: { active: false } })).status, 404);
        });
    });

    describe("grievances", () => {
        let code;

        test("the department list carries each department's categories", async () => {
            const response = await call("GET", "/departments");
            assert.equal(response.status, 200);
            assert.equal(response.json.length, 8);
            const posts = response.json.find((d) => d.name === "Posts");
            assert.ok(posts.categories.Delivery.includes("Not delivered"));
        });

        test("filing needs a login, a known department and a matching category", async () => {
            assert.equal((await call("POST", "/grievance", { body: { ...postsGrievance, description: "x" } })).status, 401);
            const unknown = await call("POST", "/grievance", { cookie: token, body: { department: "Agriculture", description: "Late" } });
            assert.equal(unknown.status, 400);
            assert.equal((await call("POST", "/grievance", { cookie: token, body: { department: "Posts" } })).status, 400);
            const wrongCategory = await call("POST", "/grievance",
                { cookie: token, body: { department: "Posts", category: "Billing", description: "Parcel not delivered" } });
            assert.equal(wrongCategory.status, 400);
            const wrongSub = await call("POST", "/grievance",
                { cookie: token, body: { ...postsGrievance, subcategory: "Refund", description: "Parcel not delivered" } });
            assert.equal(wrongSub.status, 400);
        });

        test("likely spam is accepted but flagged, and the flag is hidden from the citizen", async () => {
            const response = await call("POST", "/grievance", {
                cookie: token, body: { ...postsGrievance, description: "Win the lottery now, click here for a free prize" },
            });
            assert.equal(response.status, 201);
            assert.equal(response.json.isSpam, undefined);
            const stored = await call("GET", `/grievance/grievanceCode/${response.json.grievanceCode}`, { staff: postsStaff });
            assert.equal(stored.json.isSpam, true);
            assert.ok(stored.json.spamReasons.includes("Promotional wording"));
            const mine = await call("GET", "/grievance", { cookie: token });
            assert.ok(mine.json.every((g) => g.isSpam === undefined && g.spamReasons === undefined));
        });

        test("filing stores categories, remarks and a first history entry", async () => {
            const response = await call("POST", "/grievance", {
                cookie: token,
                body: { ...postsGrievance, description: "Parcel not delivered for two weeks", remarks: "Urgent" },
            });
            assert.equal(response.status, 201);
            assert.equal(response.json.category, "Delivery");
            assert.equal(response.json.subcategory, "Not delivered");
            assert.equal(response.json.remarks, "Urgent");
            assert.equal(response.json.complainantEmail, "citizen@example.test");
            assert.deepEqual(response.json.statusHistory.map((h) => h.status), ["Complaint Filed"]);
            assert.match(response.json.grievanceCode, /^GRV-\d+-[0-9A-F]{8}$/);
            code = response.json.grievanceCode;
            const stored = await call("GET", `/grievance/grievanceCode/${code}`, { staff: postsStaff });
            assert.equal(stored.json.isSpam, false);
        });

        test("citizens see only their own grievances", async () => {
            assert.equal((await call("GET", "/grievance", { cookie: token })).json.length, 2);
            assert.equal((await call("GET", "/grievance", { cookie: otherToken })).json.length, 0);
        });

        test("tracking shows full details only to the owner and the department's staff", async () => {
            const owner = await call("GET", `/grievance/grievanceCode/${code.toLowerCase()}`, { cookie: token });
            assert.equal(owner.json.complainantEmail, "citizen@example.test");
            assert.equal(owner.json.isSpam, undefined);
            const staff = await call("GET", `/grievance/grievanceCode/${code}`, { staff: postsStaff });
            assert.equal(staff.json.description, "Parcel not delivered for two weeks");

            assert.equal((await call("GET", `/grievance/grievanceCode/${code}`, { staff: healthStaff })).status, 404);
            for (const viewer of [{}, { cookie: otherToken }]) {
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
            assert.equal((await call("GET", "/grievance/allGrievances", { staff: postsStaff })).json.length, 2);
            assert.equal((await call("GET", "/grievance/allGrievances", { staff: healthStaff })).json.length, 0);
        });

        test("only the department's staff can change the status, and each change is recorded", async () => {
            const update = { currentStatus: "Resolution Provided" };
            assert.equal((await call("PUT", `/grievance/grievanceCode/${code}`, { body: update })).status, 401);
            assert.equal((await call("PUT", `/grievance/grievanceCode/${code}`, { cookie: token, body: update })).status, 401);
            assert.equal((await call("PUT", `/grievance/grievanceCode/${code}`, { staff: healthStaff, body: update })).status, 404);
            const response = await call("PUT", `/grievance/grievanceCode/${code}`, { staff: postsStaff, body: update });
            assert.equal(response.status, 200);
            assert.equal(response.json.currentStatus, "Resolution Provided");
            const last = response.json.statusHistory.at(-1);
            assert.equal(last.status, "Resolution Provided");
            assert.equal(last.byName, "Posts Officer");
            assert.equal(last.byEmail, "posts@example.test");

            const owner = await call("GET", `/grievance/grievanceCode/${code}`, { cookie: token });
            assert.equal(owner.json.statusHistory.at(-1).byEmail, undefined, "staff emails are hidden from citizens");
        });

        test("the AI flag can be toggled on its own, without changing the status", async () => {
            const on = await call("PUT", `/grievance/grievanceCode/${code}`, { staff: postsStaff, body: { aiResolved: true } });
            assert.equal(on.json.aiResolved, true);
            assert.equal(on.json.currentStatus, "Resolution Provided");
            const off = await call("PUT", `/grievance/grievanceCode/${code}`, { staff: postsStaff, body: { aiResolved: false } });
            assert.equal(off.json.aiResolved, false);
            assert.equal((await call("PUT", `/grievance/grievanceCode/${code}`, { staff: postsStaff, body: {} })).status, 400);
        });

        test("Rejected is a valid status; unknown statuses and non-boolean flags are not", async () => {
            const hacked = await call("PUT", `/grievance/grievanceCode/${code}`, { staff: postsStaff, body: { currentStatus: "HACKED" } });
            assert.equal(hacked.status, 400);
            const flag = await call("PUT", `/grievance/grievanceCode/${code}`,
                { staff: postsStaff, body: { currentStatus: "Rejected", aiResolved: "yes" } });
            assert.equal(flag.status, 400);
            const spamCode = (await call("GET", "/grievance/allGrievances", { staff: postsStaff })).json.find((g) => g.isSpam).grievanceCode;
            const rejected = await call("PUT", `/grievance/grievanceCode/${spamCode}`, { staff: postsStaff, body: { currentStatus: "Rejected" } });
            assert.equal(rejected.json.currentStatus, "Rejected");
        });

        test("Insights statistics come from the department's grievances", async () => {
            assert.equal((await call("GET", "/grievance/stats", { cookie: token })).status, 401);
            const stats = (await call("GET", "/grievance/stats", { staff: postsStaff })).json;
            assert.equal(stats.total, 2);
            assert.equal(stats.closed, 2);
            assert.equal(stats.pending, 0);
            assert.equal(stats.spamFlagged, 1);
            assert.deepEqual(stats.byStatus, [{ name: "Resolution Provided", value: 1 }, { name: "Rejected", value: 1 }]);
            assert.deepEqual(stats.byCategory, [{ name: "Delivery", value: 2 }]);
            assert.equal(stats.monthly.length, 8);
            assert.equal(stats.monthly.at(-1).value, 2);
            assert.equal(stats.resolutionTime[0].value, 1);
            assert.equal(typeof stats.averageResolutionDays, "number");
            const empty = (await call("GET", "/grievance/stats", { staff: healthStaff })).json;
            assert.equal(empty.total, 0);
            assert.equal(empty.averageResolutionDays, null);
        });
    });

    describe("documents", () => {
        let fileName;

        test("upload needs a login, PDF content and at most 4 MB", async () => {
            assert.equal((await call("POST", "/upload", { raw: form("file", [[pdf, "a.pdf"]]) })).status, 401);
            assert.equal((await call("POST", "/upload", { cookie: token, raw: form("file", [["hello", "a.pdf"]]) })).status, 400);
            const big = Buffer.concat([pdf, Buffer.alloc(4 * 1024 * 1024)]);
            const tooBig = await call("POST", "/upload", { cookie: token, raw: form("file", [[big, "big.pdf"]]) });
            assert.equal(tooBig.status, 413);
            assert.match(tooBig.json.error, /4 MB/);
        });

        test("an upload gets a unique, URL-safe stored name", async () => {
            const first = await call("POST", "/upload", { cookie: token, raw: form("file", [[pdf, "my \"report\".pdf"]]) });
            const second = await call("POST", "/upload", { cookie: token, raw: form("file", [[pdf, "my \"report\".pdf"]]) });
            assert.equal(first.status, 201);
            assert.match(first.json.filename, /^[0-9a-f]{16}-attachment.pdf$/);
            assert.notEqual(first.json.filename, second.json.filename);
            fileName = first.json.filename;
        });

        test("files three byte-checked formats with officer access scoped to the department", async () => {
            const files = [Buffer.from("89504e470d0a1a0a", "hex"), Buffer.from("ffd8ffe0", "hex"), Buffer.from("RIFF0000WEBPVP8L")];
            const names = [];
            for (const bytes of files) {
                const result = await call("POST", "/upload", { cookie: token, raw: form("file", [[bytes, "receipt.png"]]) });
                assert.equal(result.status, 201);
                names.push(result.json.filename);
            }
            const body = { ...postsGrievance, description: "Photos of delayed articles", attachments: names };
            assert.equal((await call("POST", "/grievance", { cookie: otherToken, body })).status, 400);
            assert.equal((await call("POST", "/grievance", { cookie: token, body: { ...body, attachments: [...names, "fourth"] } })).status, 400);
            const result = await call("POST", "/grievance", { cookie: token, body });
            assert.equal(result.status, 201);
            assert.deepEqual(result.json.attachments.map(f => f.kind), ["image/png", "image/jpeg", "image/webp"]);
            for (const name of names) {
                assert.equal((await call("GET", "/file/" + name, { staff: postsStaff })).status, 200);
                assert.equal((await call("GET", "/file/" + name, { staff: healthStaff })).status, 404);
            }
        });

        test("SDK handles structured output, tool calls and deterministic embeddings", async () => {
            const { structured, turn, embed } = require("../utils/ai/gemini");
            const req = { system: "Test", parts: [{ text: "Hello" }] };
            assert.deepEqual(await structured(req, { type: "object", properties: { answer: { type: "string" } } }), { answer: "Hello" });
            const response = await turn({ ...req, parts: [{ text: "Call the test tool" }],
                config: { tools: [{ functionDeclarations: [{ name: "lookup", description: "Test lookup" }] }] } });
            assert.equal(response.functionCalls[0].name, "lookup");
            const vectors = await embed(["alpha", "beta", "alpha"], "RETRIEVAL_DOCUMENT");
            assert.equal(vectors[0].length, 768);
            assert.deepEqual(vectors[0], vectors[2]);
            assert.notDeepEqual(vectors[0], vectors[1]);
        });

        test("a grievance can attach only the citizen's own, unused upload", async () => {
            const grievance = { ...postsGrievance, description: "Letter lost in transit", fileName };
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
            assert.equal((await call("GET", `/file/${fileName}`, { cookie: token })).status, 200);
            const staff = await call("GET", `/download/${fileName}`, { staff: postsStaff });
            assert.equal(staff.status, 200);
            assert.equal(staff.headers.get("content-type"), "application/pdf");
            assert.equal(staff.headers.get("content-disposition"), `attachment; filename="${fileName}"`);
            assert.equal(staff.text, pdf.toString());
        });

        test("uploads never attached to a grievance are deleted after a day", async () => {
            const files = mongoose.connection.db.collection("uploads.files");
            const stale = await call("POST", "/upload", { cookie: token, raw: form("file", [[pdf, "old.pdf"]]) });
            await files.updateOne({ filename: stale.json.filename }, { $set: { uploadDate: new Date(Date.now() - 2 * 86400000) } });
            await files.updateOne({ filename: fileName }, { $set: { uploadDate: new Date(Date.now() - 2 * 86400000) } });
            await call("POST", "/upload", { cookie: token, raw: form("file", [[pdf, "new.pdf"]]) });
            for (let i = 0; i < 20 && await files.countDocuments({ filename: stale.json.filename }); i += 1) {
                await new Promise((resolve) => setTimeout(resolve, 50));
            }
            assert.equal(await files.countDocuments({ filename: stale.json.filename }), 0);
            assert.equal(await files.countDocuments({ filename: fileName }), 1, "attached files are kept");
        });
    });

    describe("AI features", () => {
        const grievances = () => mongoose.connection.db.collection("grievances");
        const summaryOf = (code, staff, body = {}) =>
            call("POST", `/api/analyzer/grievance/${code}/summary`, { staff, body });

        test("staff AI needs a staff session from the grievance's department", async () => {
            const { grievanceCode } = await grievances().findOne({ department: "Posts" });
            assert.equal((await summaryOf(grievanceCode, undefined)).status, 401);
            const asCitizen = await call("POST", `/api/analyzer/grievance/${grievanceCode}/summary`, { cookie: token, body: {} });
            assert.equal(asCitizen.status, 401);
            assert.equal((await summaryOf(grievanceCode, healthStaff)).status, 404);
            const chat = await call("POST", `/api/analyzer/grievance/${grievanceCode}/chat`, { staff: healthStaff, body: { question: "Who?" } });
            assert.equal(chat.status, 404);
        });

        test("a summary reads the attached PDF, is stored, and is hidden from the citizen", async () => {
            const { grievanceCode } = await grievances().findOne({ department: "Posts", fileName: { $exists: true } });
            const first = await summaryOf(grievanceCode, postsStaff);
            assert.equal(first.status, 200);
            const request = geminiRequests.at(-1);
            assert.match(request.systemInstruction.parts[0].text, /summarise citizen grievances/);
            const [document, details] = request.contents.at(-1).parts;
            assert.equal(Buffer.from(document.inlineData.data, "base64").toString(), pdf.toString());
            assert.match(details.text, new RegExp(`Grievance ${grievanceCode}`));
            assert.match(details.text, /Description: Letter lost in transit/);
            assert.doesNotMatch(details.text, /example\.test/i, "no complainant email");
            assert.equal(first.json.summary, `Answer to: ${details.text}`);

            const sent = geminiRequests.length;
            const again = await summaryOf(grievanceCode, postsStaff);
            assert.equal(again.json.summary, first.json.summary);
            assert.equal(geminiRequests.length, sent, "the stored summary is reused");
            const asStaff = await call("GET", `/grievance/grievanceCode/${grievanceCode}`, { staff: postsStaff });
            assert.equal(asStaff.json.aiSummary, first.json.summary);
            const asCitizen = await call("GET", `/grievance/grievanceCode/${grievanceCode}`, { cookie: token });
            assert.equal(asCitizen.json.aiSummary, undefined);
        });

        test("possible spam is summarised only when the officer asks", async () => {
            const { grievanceCode } = await grievances().findOne({ department: "Posts", isSpam: true });
            const skipped = await summaryOf(grievanceCode, postsStaff);
            assert.deepEqual(skipped.json, { summary: null, skipped: "spam" });
            const forced = await summaryOf(grievanceCode, postsStaff, { includeSpam: true });
            assert.equal(forced.status, 200);
            assert.match(forced.json.summary, /^Answer to: /);
        });

        test("the grievance chat sends the grievance, its PDF, added PDFs and the conversation", async () => {
            const { grievanceCode } = await grievances().findOne({ department: "Posts", fileName: { $exists: true } });
            const extraPdf = Buffer.from("%PDF-1.4\n% inspection report\n");
            const notPdf = await call("POST", `/api/analyzer/grievance/${grievanceCode}/documents`,
                { staff: postsStaff, raw: form("pdf_files", [["hello", "a.pdf"]]) });
            assert.equal(notPdf.status, 400);
            const added = await call("POST", `/api/analyzer/grievance/${grievanceCode}/documents`,
                { staff: postsStaff, raw: form("pdf_files", [[extraPdf, "report.pdf"]]) });
            assert.equal(added.status, 200);

            const history = [
                { role: "user", text: "What was lost?" },
                { role: "assistant", text: "A letter." },
            ];
            const response = await call("POST", `/api/analyzer/grievance/${grievanceCode}/chat`,
                { staff: postsStaff, body: { question: "When was it filed?", history } });
            assert.equal(response.status, 200);
            assert.equal(response.json.answer, "Answer to: When was it filed?");
            const request = geminiRequests.at(-1);
            assert.match(request.systemInstruction.parts[0].text, new RegExp(`Grievance ${grievanceCode}`));
            assert.deepEqual(request.contents.slice(0, 2), [
                { role: "user", parts: [{ text: "What was lost?" }] },
                { role: "model", parts: [{ text: "A letter." }] },
            ]);
            const parts = request.contents.at(-1).parts;
            assert.deepEqual(parts.map((part) => part.inlineData && Buffer.from(part.inlineData.data, "base64").toString()),
                [pdf.toString(), extraPdf.toString(), undefined]);

            // Added PDFs belong to that grievance only.
            const other = await grievances().findOne({ department: "Posts", fileName: { $exists: false } });
            await call("POST", `/api/analyzer/grievance/${other.grievanceCode}/chat`, { staff: postsStaff, body: { question: "Status?" } });
            assert.deepEqual(geminiRequests.at(-1).contents.at(-1).parts, [{ text: "Status?" }]);

            const bad = await call("POST", `/api/analyzer/grievance/${grievanceCode}/chat`,
                { staff: postsStaff, body: { question: "q", history: "nope" } });
            assert.equal(bad.status, 400);
        });

        test("added PDFs may total at most 4 MB", async () => {
            const { grievanceCode } = await grievances().findOne({ department: "Posts" });
            const half = Buffer.concat([pdf, Buffer.alloc(2.5 * 1024 * 1024)]);
            const response = await call("POST", `/api/analyzer/grievance/${grievanceCode}/documents`,
                { staff: postsStaff, raw: form("pdf_files", [[half, "a.pdf"], [half, "b.pdf"]]) });
            assert.equal(response.status, 413);
        });

        test("Ask AI answers from the officer's own department only", async () => {
            const posts = await grievances().find({ department: "Posts" }).toArray();
            const response = await call("POST", "/api/analyzer/department/chat",
                { staff: postsStaff, body: { question: "Which grievance is oldest?" } });
            assert.equal(response.status, 200);
            const system = geminiRequests.at(-1).systemInstruction.parts[0].text;
            assert.match(system, /Department: Posts/);
            for (const grievance of posts) assert.ok(system.includes(grievance.grievanceCode));
            assert.match(system, /possible spam/);
            assert.doesNotMatch(system, /example\.test/i, "no complainant emails");

            await call("POST", "/api/analyzer/department/chat", { staff: healthStaff, body: { question: "How many?" } });
            const healthSystem = geminiRequests.at(-1).systemInstruction.parts[0].text;
            assert.match(healthSystem, /Department: Health & Family Welfare/);
            for (const grievance of posts) assert.ok(!healthSystem.includes(grievance.grievanceCode));
        });

        test("staff AI is limited to 60 requests per 10 minutes per officer", async () => {
            const { _id } = await mongoose.connection.db.collection("staffs").findOne({ email: "health@example.test" });
            await mongoose.connection.db.collection("ratelimithits").insertMany(
                Array.from({ length: 60 }, () => ({ key: `staffAi:${_id}`, at: new Date() })));
            const limited = await call("POST", "/api/analyzer/department/chat", { staff: healthStaff, body: { question: "q" } });
            assert.equal(limited.status, 429);
            assert.equal((await call("POST", "/api/analyzer/department/chat", { staff: postsStaff, body: { question: "q" } })).status, 200);
        });

        test("the chatbot needs a citizen login and is rate limited per user", async () => {
            assert.equal((await call("POST", "/api/ai/chat", { body: { question: "How do I file?" } })).status, 401);
            const answer = await call("POST", "/api/ai/chat", { cookie: otherToken, body: { question: "How do I file?" } });
            assert.equal(answer.status, 200);
            assert.equal(answer.json.answer, "Answer to: How do I file?");
            for (let i = 1; i < 20; i += 1) await call("POST", "/api/ai/chat", { cookie: otherToken, body: { question: "q" } });
            const limited = await call("POST", "/api/ai/chat", { cookie: otherToken, body: { question: "q" } });
            assert.equal(limited.status, 429);
            assert.equal((await call("POST", "/api/ai/chat", { cookie: token, body: { question: "q" } })).status, 200);
        });

        test("the chatbot sends earlier turns so follow-up questions have context", async () => {
            const history = [
                { role: "user", text: "My passport is delayed." },
                { role: "assistant", text: "File it with the Ministry of External Affairs." },
            ];
            const answer = await call("POST", "/api/ai/chat", { cookie: token, body: { question: "How long does it take?", history } });
            assert.equal(answer.status, 200);
            assert.deepEqual(geminiRequests.at(-1).contents, [
                { role: "user", parts: [{ text: "My passport is delayed." }] },
                { role: "model", parts: [{ text: "File it with the Ministry of External Affairs." }] },
                { role: "user", parts: [{ text: "How long does it take?" }] },
            ]);
            const system = geminiRequests.at(-1).systemInstruction.parts[0].text;
            assert.match(system, /- Posts: Delivery \(Not delivered, Delayed delivery, Wrong delivery, Other\)/);
            assert.match(system, /- Health & Family Welfare: Hospital services/);
            assert.match(system, /"File a grievance"/);
            const bad = await call("POST", "/api/ai/chat", { cookie: token, body: { question: "q", history: [{ role: "system", text: "x" }] } });
            assert.equal(bad.status, 400);
        });
    });

    test("intake drafts are private, validated and editable before filing", async () => {
        const url = "/api/ai/intake", body = { description: "My Speed Post parcel is delayed." };
        assert.equal((await call("POST", url, { body })).status, 401);
        assert.equal((await call("POST", url, { cookie: token, body: {} })).status, 400);
        const draft = await call("POST", url, { cookie: token, body });
        assert.equal(draft.status, 200);
        assert.equal(draft.json.urgency, undefined);
        const edited = { ...draft.json, description: "Edited by the citizen" };
        assert.equal((await call("POST","/grievance",{ cookie: otherToken, body: edited })).status,404);
        const filed = await call("POST","/grievance",{ cookie: token, body: edited });
        assert.equal(filed.status,201);
        assert.equal(filed.json.intakeConfidence,undefined);
        assert.equal(filed.json.extractedFacts,undefined);
        const stored = await require("../models/grievance").findOne({grievanceCode:filed.json.grievanceCode});
        assert.equal(stored.originalDescription, body.description);
        assert.equal(stored.urgency,"normal");
        assert.equal(stored.description,edited.description);
    });

    test("private messages, unread badges, resolution and citizen feedback", async () => {
        const { json:g }=await call("POST","/grievance",{cookie:token,body:{...postsGrievance,description:"Missing parcel delivery"}});
        const base="/grievance/conversation/", c=base+"citizen/"+g.grievanceCode, s=base+"staff/"+g.grievanceCode;
        assert.equal((await call("GET",c,{cookie:otherToken})).status,404);
        assert.equal((await call("POST",s+"/suggest",{staff:healthStaff,body:{}})).status,404);
        assert.equal((await call("POST",s,{staff:healthStaff,body:{body:"Hi"}})).status,404);
        assert.equal((await call("POST",c,{cookie:token,body:{body:"x".repeat(2001)}})).status,400);
        assert.equal((await call("POST",c,{cookie:token,body:{body:"Please help"}})).status,201);
        assert.equal((await call("GET",base+"staff/unread",{staff:postsStaff})).json[g.grievanceCode],1);
        assert.equal((await call("GET",s,{staff:postsStaff})).json.messages.length,1);
        assert.equal((await call("POST",s+"/suggest",{staff:postsStaff,body:{}})).status,200);
        assert.equal((await call("GET",c,{cookie:token})).json.messages.length,1);
        assert.equal((await call("POST",s,{staff:postsStaff,body:{action:"guidance",body:"- Check tracking\n2. Call the counter\n\n• Keep the receipt"}})).status,201);
        const resolved=(await call("GET",c,{cookie:token})).json;
        assert.equal(resolved.awaitingFeedback,true);
        assert.deepEqual(resolved.messages.at(-1).steps,["Check tracking","Call the counter","Keep the receipt"],"list markers are removed from checklist steps");
        assert.equal((await call("POST",c,{cookie:token,body:{action:"reopen"}})).status,201);
        assert.equal((await call("GET",s,{staff:postsStaff})).json.currentStatus,"Under Review");
        assert.equal((await call("POST",c,{cookie:token,body:{action:"solved"}})).status,409);
    });

    test("similar cases exclude the current case and other departments", async()=>{
        const G=require("../models/grievance"),g=await G.findOne({department:"Posts"});
        const url="/grievance/conversation/staff/"+g.grievanceCode+"/similar";
        assert.equal((await call("GET",url,{staff:healthStaff})).status,404);
        assert.equal((await call("GET",url,{cookie:token})).status,401);
        const r=await call("GET",url,{staff:postsStaff});assert.equal(r.status,200);
        assert(r.json.length>0);
        for(const row of r.json){assert.notEqual(row.grievanceCode,g.grievanceCode);assert.equal((await G.findById(row._id)).department,"Posts");}
    });

    test("agent tool loop scopes codes to the authenticated citizen and only prepares a draft",async()=>{
        const G=require("../models/grievance");
        const g=await G.findOne({complainantEmail:citizen.email.toLowerCase()});
        const ask=(cookie,question)=>call("POST","/api/ai/chat",{cookie,body:{question}});
        await require("../utils/rate-limit").clearHits("ai",jwt.decode(otherToken).user._id);
        const denied=await ask(otherToken,"My case lookup "+g.grievanceCode);
        assert.deepEqual(JSON.parse(denied.json.answer).cases,[]);
        const self=await ask(token,"My case lookup "+g.grievanceCode);
        assert.equal(JSON.parse(self.json.answer).cases[0].code,g.grievanceCode);
        const n=await G.countDocuments();const draft=await ask(token,"Draft this test case");
        assert(draft.json.draft.draftId);assert.equal(await G.countDocuments(),n);
    });

    describe("official rules", () => {
        test("retrieves within the selected department and validates page citations", async () => {
            const { Chunk } = require("../models/knowledge");
            const { embed } = require("../utils/ai/gemini");
            const { searchRules, citedAnswer } = require("../utils/ai/knowledge");
            const [embedding] = await embed(["Speed Post delivery"], "RETRIEVAL_DOCUMENT");
            for (const department of ["Posts", "Telecommunications"]) {
                await Chunk.create({ sourceId: department, ordinal: 0, title: department + " charter",
                    url: "https://example.test/charter.pdf", page: 4, department, text: "Service times", embedding });
            }
            const result = await searchRules("Speed Post delivery", "Posts");
            assert.deepEqual(result.passages.map(p => p.title), ["Posts charter"]);
            const response = citedAnswer("Read [1]. Ignore [29].", result.passages);
            assert.equal(response.sources[0].page, 4);
            assert.doesNotMatch(response.answer, /29/);
            assert.equal((await searchRules("health", "Health & Family Welfare")).available, false);
            await Chunk.deleteMany({ sourceId: { $in: ["Posts", "Telecommunications"] } });
        });
    });

    describe("demo accounts", () => {
        test("there is no demo login until the demo is seeded", async () => {
            assert.equal((await call("POST", "/user/demo", { body: {} })).status, 404);
            assert.equal((await call("POST", "/staff/demo", { body: { department: "posts" } })).status, 404);
        });

        test("the demo citizen logs in with one click but cannot change the shared account", async () => {
            const User = require("../models/user");
            await User.create({ ...citizen, email: "citizen@demo.jansunwai.test", name: "Demo Citizen", password: "x", demo: true });
            const login = await call("POST", "/user/demo", { body: {} });
            assert.equal(login.status, 200);
            const demo = cookieFrom(login);
            assert.equal((await call("GET", "/user/username", { cookie: demo })).json.email, "citizen@demo.jansunwai.test");
            const password = await call("PUT", "/user/password", { cookie: demo, body: { currentPassword: "x", newPassword: "a brand new password" } });
            assert.equal(password.status, 403);
            assert.equal((await call("PUT", "/user/profileUpdate", { cookie: demo, body: { name: "Changed" } })).status, 403);
            assert.equal((await call("GET", "/grievance", { cookie: demo })).status, 200, "everything else works");
        });

        test("the demo officer picks any department but cannot manage staff or read contact messages", async () => {
            const Staff = require("../models/staff");
            await Staff.create({ name: "Demo Officer", email: "officer@demo.jansunwai.test", password: "x", department: "all", demo: true });
            const bad = await call("POST", "/staff/demo", { body: { department: "nowhere" } });
            assert.equal(bad.status, 400);
            const login = await call("POST", "/staff/demo", { body: { department: "health_welfare" } });
            assert.equal(login.status, 200);
            const demo = cookieFrom(login, "staff_token");
            const me = (await call("GET", "/staff/me", { staff: demo })).json;
            assert.equal(me.departmentName, "Health & Family Welfare");
            assert.equal(me.demo, true);
            assert.equal(me.canManageStaff, false);
            assert.equal((await call("GET", "/staff", { staff: demo })).status, 403);
            assert.equal((await call("GET", "/contact", { staff: demo })).status, 403);
            assert.equal((await call("GET", "/grievance/allGrievances", { staff: demo })).status, 200);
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
