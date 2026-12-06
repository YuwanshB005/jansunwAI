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

### Demo accounts

`npm run seed-demo` (in `backend/`) creates a shared demo citizen, a demo
officer and 46 fictional grievances across all eight departments. It removes
and recreates only `@demo.jansunwai.test` records, so it is safe to run again,
including against the production database after deploying. The citizen login
page then offers **Explore with the demo account**, and the officer login page
**Open the demo** with a department picker. Demo accounts have random,
unusable passwords; they cannot change their password or profile, and the demo
officer cannot manage staff or read contact messages. The demo officer sees
every grievance in the chosen department, so keep real test data out of a
database that has the demo turned on.

## Tests and checks

| Package | Commands |
|---|---|
| `backend` | `npm test` (uses `MONGO_TEST_URI`, or starts a throwaway local `mongod`; never Atlas) |
| `client`, `admin` | `npm run lint`, `npm test`, `npm run build` |

GitHub Actions (`.github/workflows/ci.yml`) runs all of these on every push to
`main` and on pull requests, plus `npm audit --omit=dev`.

## Filing and reviewing a grievance

A citizen can describe a problem in English, Hindi or Hinglish, speak in Hindi, or attach a receipt. The manual department route is also available. Gemini returns a structured intake result. The server validates its department, category and subcategory against the portal directory. The citizen can review reference numbers, edit the description and routing, answer follow-up questions, and submit. The original description stays with the case. Officers see the urgency assessment and what the model read from each photo.

Citizens may attach up to three PDFs, JPEGs, PNGs or WebPs, each up to 4 MB. The browser resizes photos to a maximum side of 2,000 pixels and encodes them as JPEGs at 0.85 quality. Express checks the uploaded bytes and ownership before attaching GridFS files. Each upload uses a separate request. Older cases with a single PDF still open.

## AI features

| Feature | Implementation |
|---|---|
| Intake and photo reading | The Google Gen AI SDK sends the description and evidence to Gemini with a JSON schema. Mongoose stores a private, expiring review draft. AssemblyAI transcribes Hindi recordings. |
| Rulebook answers | Gemini embeds the question in 768 dimensions. Atlas Vector Search retrieves official passages with department filtering. Source chips link to the cited PDF page. |
| Case summary and officer chat | Gemini reads the case and its attachments. The case summary is cached. Officers can add temporary PDFs to case chat. Department-wide Ask AI uses the officer's department records. |
| Conversation and guidance | MongoDB stores citizen and officer messages. The conversation polls every eight seconds and unread counts refresh every thirty seconds. Suggested steps go into an editable message. Sending a resolution checklist closes the case. Citizen feedback can confirm the resolution or reopen the case. |
| Similar cases | Gemini creates normalized embeddings from grievance descriptions and routing. MongoDB scores other cases within the officer's department by cosine similarity. Resolved cases display the recorded guidance when available. |
| Citizen assistant | Gemini can call three server-side tools to read the citizen's cases and latest officer messages, find official rules, or prepare an editable draft. Each turn allows up to four calls. The browser displays the steps and can read an answer aloud using a Hindi or English speech-synthesis voice. |

```mermaid
flowchart LR
  Citizen[Citizen app] --> API[Express and cookie sessions]
  Officer[Officer app] --> API
  API --> DB[(MongoDB cases, messages and GridFS)]
  API --> Gemini[Gemini generation and embeddings]
  API --> Voice[AssemblyAI Hindi transcription]
  Docs[Approved official PDFs] --> Ingest[Page extraction and batch embedding]
  Ingest --> Index[(Atlas rulebook index)]
  API --> Index
```

### Knowledge loading

After the local services are ready, the supervisor starts the loader in a separate process and writes to `.local-run/knowledge.log`. To run it manually, use `npm run ingest-knowledge` in `backend/`. The nine approved sources are listed in `knowledge/manifest.json`. Missing PDFs are fetched into the ignored `knowledge/sources/` directory. The loader hashes the manifest, each document's metadata and bytes, and the embedding model. It skips previously indexed passages on retry and skips the whole batch when the saved fingerprint matches.

PDF.js extracts text by physical page. The loader splits it into overlapping passages and batches document embeddings with backoff. Atlas uses one cosine vector index with a department filter. Local MongoDB and CI use exact cosine search. The apps can still handle filing and case work when the rulebook is unavailable.

New cases are embedded during filing. When a provider error prevents embedding, filing still succeeds. From `backend/`, `npm run backfill-cases` writes missing or outdated embeddings in batches. It modifies case records and is a separate operator command.

### Manual test guide

1. Create a citizen and an officer for Posts using unique test email addresses. File from a narrow viewport and from a desktop browser.
2. Add a receipt with a known article number. Check its number and proposed routing in review, edit the description, and submit. Check the original text, photo, extraction and urgency in the officer case file.
3. Ask the citizen assistant about local Speed Post delivery. Open the citation to the relevant charter page. Ask about an entitlement the charter does not cover and check the response. Use Listen on an English and a Hindi answer.
4. Send a citizen message. Check the officer unread badge, open the conversation, and choose Suggest steps. Check that the citizen sees the draft only after the officer sends it. Send a resolution checklist and use Still not solved to reopen the case.
5. File a comparable case and open Similar cases. Ask the citizen assistant for the latest officer message and then for a grievance draft. Open Review and file and verify that a new case appears only after submission.
6. Check with a second citizen and a different department's officer that private messages, files and case details are inaccessible. Remove only the records belonging to the exact test accounts created for the run.

## Evaluation

Run `npm run eval` in `backend/` with Gemini configured and the rulebook loaded. The suite sends 40 multilingual complaints through the intake validator and asks 15 rule questions with an expected source document. An intake hit requires both department and category to match. A citation hit requires the expected document among the citations actually shown. These are live calls outside CI. Local results and individual misses are checkpointed in `.local-run/eval-results.json`. Use `npm run eval -- --resume` to retry provider errors or continue an interrupted run.

Latest results (6 December 2026, `gemini-3.5-flash-lite`):

| Suite | Result |
|---|---|
| Intake routing: 40 complaints in English, Hindi and Hinglish | **40/40** (100%), department and category both correct |
| Rulebook citations: 15 questions | **15/15** (100%), the expected official document was among the citations shown |

**Spam** is flagged for staff review, never blocked. The trained model
(`scripts/model.pkl`, exported to `backend/spam-model.json` by
`scripts/export_spam_model.py`, which needs Python with scikit-learn and only
has to run again if the model changes) misclassifies many genuine complaints, so it
only flags when very confident; simple rules catch links, promotional wording,
and repeated or very short text.

**Security**: sessions are HttpOnly cookies (2 hours for citizens, 8 for
staff); five failed logins lock an account for 15 minutes; AI features are
limited to 20 requests per 10 minutes per citizen and 60 per 10 minutes per
officer. Conversation messages are limited to 30 per ten minutes per account.

## Deploy to Vercel

The repository deploys as three Vercel projects:

| Project | Root directory | Notes |
|---|---|---|
| `jansunwai-api` | `backend` | Express app as one Node.js function (`api/index.js`, `vercel.json`) |
| `jansunwai-citizen` | `client` | Vite build; `vercel.json` proxies `/api/*` to the API project |
| `jansunwai-admin` | `admin` | Same as the citizen app |

1. Create the API project and set its environment variables: `MONGO_URI`,
   `JWT_SECRET` (a new long random value, not the local one), `GEMINI_API_KEY`,
   `ASSEMBLYAI_API_KEY`, and `NODE_ENV=production`. Optional: `GEMINI_MODEL`, `GEMINI_EMBED_MODEL`,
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
