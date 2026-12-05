# Jansunwai: project overview

Jansunwai lets citizens file grievances with government departments and lets
department staff review them. It has a React citizen app (`client/`), a React
admin app (`admin/`), and an Express + MongoDB API (`backend/`).

## Start and stop locally

Use Node.js 22 or newer, then run these from the project folder.

```sh
./start.sh
./kill.sh
```

`start.sh` installs dependencies on the first run and starts the
[citizen app](http://localhost:5173), the [admin app](http://localhost:5174),
and the Express API on port 5050. It reads the Atlas, Gemini, and AssemblyAI
settings from the ignored `.env.local` file and generates a JWT signing secret
if needed. Logs are in `.local-run/`. Running `start.sh` again restarts
everything, first stopping leftover project processes on those ports; a
service that crashes is restarted automatically. `kill.sh` stops everything.

The admin app needs a staff account. Create the first one (you are asked for a
password) with a department key such as `posts`, or `all` for an administrator
who can review any department and manage other staff from the admin app:

```sh
cd backend && npm run create-staff -- --email officer@example.gov.in --name "A. Officer" --department all
```

## Tests and checks

| Package | Commands |
|---|---|
| `backend` | `npm test` (uses `MONGO_TEST_URI`, or starts a throwaway local `mongod`; never Atlas) |
| `client`, `admin` | `npm run lint`, `npm test`, `npm run build` |

GitHub Actions (`.github/workflows/ci.yml`) runs all of these on every push to
`main` and on pull requests, plus `npm audit --omit=dev`.

To remove test data from the database, use addresses ending in
`@example.test` while testing, then run this. It previews first; `--yes`
deletes those citizens, grievances, uploads, messages, staff and rate-limit
records, and nothing else.

```sh
cd backend && npm run cleanup-test-data
npm run cleanup-test-data -- --yes
```

## What it does

**Citizens** sign up, log in, choose a department, pick a category and
subcategory, describe the problem, and may attach a PDF (up to 4 MB). Each
grievance gets a code such as `GRV-…`. The dashboard and Account Activity list
the citizen's grievances; anyone with a code can see its status only. Citizens
can edit their profile, change their password, and send a message from the
Contact page. The public pages show whether you are logged in, and the
grievance form shows which account it files under.

The **citizen chatbot** (Gemini) is a conversation: earlier messages go with
each question, so follow-ups work. It knows this portal's departments,
categories and subcategories (read from `backend/departments.js`), names the
exact ones to pick, and says so when no department fits. Questions can be
typed in English or Hindi, or spoken in Hindi (transcribed by AssemblyAI). The
conversation lasts for the browser tab and is cleared on login and logout.

**Staff** log in for one department and see only its grievances. They change
the status (including Rejected), mark AI assistance, open attached documents,
download a PDF report, and see Insights built from the department's data.
Every change is recorded with who made it. Administrators (department `all`)
also manage staff accounts and read Contact messages.

**Staff AI features** (Gemini), all limited to the officer's department:

- **AI summary**: each genuine grievance gets a two-to-three sentence summary,
  read from its description and attached PDF. It is made the first time staff
  open the grievance and then stored. Grievances flagged as possible spam are
  summarised only on request. Citizens never see summaries.
- **Grievance chat**: a conversation about one grievance that already knows
  its details and attached PDF. Officers may add up to three more PDFs (kept
  for 30 minutes per login), for example an inspection report.
- **Ask AI**: a conversation about all of the department's grievances, such as
  counts, the oldest open cases, summaries and suggested next steps.

Complainants' email addresses are never sent to the AI.

**Spam** is flagged for staff review, never blocked. The trained model
(`scripts/model.pkl`, exported to `backend/spam-model.json` by
`scripts/export_spam_model.py`, which needs Python with scikit-learn and only
has to run again if the model changes) misclassifies many genuine complaints, so it
only flags when very confident; simple rules catch links, promotional wording,
and repeated or very short text.

**Security**: sessions are HttpOnly cookies (2 hours for citizens, 8 for
staff); five failed logins lock an account for 15 minutes; AI features are
limited to 20 requests per 10 minutes per citizen and 60 per 10 minutes per
officer; uploads must be real PDFs.

## Deploy to Vercel

The repository deploys as three Vercel projects:

| Project | Root directory | Notes |
|---|---|---|
| `jansunwai-api` | `backend` | Express app as one Node.js function (`api/index.js`, `vercel.json`) |
| `jansunwai-citizen` | `client` | Vite build; `vercel.json` proxies `/api/*` to the API project |
| `jansunwai-admin` | `admin` | Same as the citizen app |

1. Create the API project and set its environment variables: `MONGO_URI`,
   `JWT_SECRET` (a new long random value, not the local one), `GEMINI_API_KEY`,
   `ASSEMBLYAI_API_KEY`, and `NODE_ENV=production`. Optional: `GEMINI_MODEL`,
   `ALLOWED_ORIGINS`.
2. In MongoDB Atlas → Network Access, allow Vercel to connect (Vercel uses
   dynamic IPs, so this usually means 0.0.0.0/0 with a strong database password).
3. If the API's production domain is not `jansunwai-api.vercel.app`, replace
   that domain in `client/vercel.json` and `admin/vercel.json`.
4. Create the two frontend projects. Keep "Include files outside the root
   directory" enabled: the Vite configs import `../local-proxy.mjs`.
5. Create the first staff account by running `create-staff` with the
   production `MONGO_URI`.

Because the frontends reach the API through rewrites, cookies are first-party
on each frontend's own domain. Uploads and the PDFs added to a grievance chat
stay under Vercel's 4.5 MB request limit.
