# Jansunwai · जनसुनवाई

**A grievance portal where citizens describe a problem once and AI files it with the right government department, and officers resolve it with answers grounded in the official rules.**

Citizens file and track grievances with eight central government departments in English or Hindi. Officers review their department's cases, talk to the citizen, and send resolution checklists that the citizen can accept or reopen. AI sits at each step, from reading a photo of a receipt to drafting resolution steps from similar past cases, and every AI suggestion is reviewed by a person before it is acted on.

> **Live demo:** _coming soon_ · Use **Explore the demo account** on the citizen app or **Open the demo** on the officer portal. No sign-up needed.

> Jansunwai is a portfolio project. It is not an official government service.

![The Jansunwai home page](docs/screenshots/home.png)

## Contents

- [What it does](#what-it-does)
- [AI features](#ai-features)
- [Screenshots](#screenshots)
- [Architecture](#architecture)
- [Design decisions](#design-decisions)
- [Tech stack](#tech-stack)
- [Run it locally](#run-it-locally)
- [Tests and evaluation](#tests-and-evaluation)
- [Deployment](#deployment)
- [Project structure](#project-structure)
- [Credits](#credits)

## What it does

**For citizens** (`client/`)

- **Describe it once.** Type, speak in Hindi, or attach up to three photos or PDFs. AI picks the department, category and subcategory, pulls out reference numbers, amounts, places and dates, and asks for any missing details. The citizen checks and edits everything before filing.
- **Track it.** Every grievance gets a `GRV-` code and a public tracking page that shows each stage it has passed through.
- **Talk to the officer.** A private conversation on each grievance. When the officer sends resolution steps, they arrive as a checklist with two buttons: *This solved it* or *Still not solved*, which reopens the case.
- **Ask the assistant.** A chat assistant that knows every department, can look up the citizen's own cases, cites the official rules it relies on, and can prepare a draft grievance. Answers can be read aloud in English or Hindi.

**For officers** (`admin/`)

- **Department inbox** with search, status and urgency filters, spam flags, unread-message badges and PDF reports.
- **Case file** with an AI summary, the citizen's original words, what AI read from each attachment, and an AI chat about the case.
- **Similar cases** from the same department, with the steps that resolved them.
- **Suggest steps** drafts a reply from the case, the official rules and similar cases. The officer edits it before anything is sent.
- **Insights** (status, categories, monthly volume, time to resolution) and **Ask AI** across the whole department.
- **Administrators** can manage staff accounts and read contact-form messages.

## AI features

All generation and embeddings use Google Gemini through the Google Gen AI SDK (`@google/genai`). Prompts live in [`backend/prompts/`](backend/prompts).

| Feature | How it works | Stack |
|---|---|---|
| **Describe once, AI files it** | The description and attachments go to Gemini with a JSON schema. The server checks the department, category and subcategory against the portal directory and repairs invalid output before showing it to the citizen. | Gemini structured output, GridFS, Mongoose review drafts |
| **Reading photos and PDFs** | Images and PDFs are sent to Gemini alongside the text. Reference numbers and amounts it finds are shown for review, and the officer sees what was read from each file. | Gemini multimodal input |
| **Hindi voice input** | Recordings are transcribed, then go through the same intake. | AssemblyAI |
| **Answers grounded in official rules (RAG)** | Nine official documents (citizens' charters, the RBI Ombudsman Scheme, telecom regulations, PM-JAY guidelines and others) are split into 517 passages and embedded. Questions retrieve passages from the right department and answers cite them as `[1]`, `[2]`, linked to the exact PDF page. | `gemini-embedding-001` (768 dimensions), Atlas Vector Search with a department filter, PDF.js |
| **Citizen assistant with tools** | Gemini can call three server-side tools: read my grievances, search the rules, draft a grievance. Each turn allows up to four calls, and tool errors are reported back to the model. | Gemini function calling, Web Speech API for Listen |
| **AI case summary and case chat** | Gemini reads the case with its attachments. The summary is cached on the grievance. | Gemini |
| **Similar cases** | Each grievance is embedded when filed. MongoDB ranks the department's other cases by cosine similarity and returns the resolution steps of closed ones. | Normalized embeddings, MongoDB aggregation |
| **Suggest steps** | A draft reply grounded in the rules and in how similar cases were resolved. Citations attached by the officer are re-verified against the rulebook on the server. | RAG + similar-case precedent |
| **Department-wide Ask AI** | Gemini answers questions about the department's recent grievances from a compact table of them. | Gemini |
| **Spam flagging** | A small TF-IDF + Naive Bayes model plus rules for links, promotional wording and repeated text. Grievances are flagged for review, never blocked. | scikit-learn model exported to JSON |

## Screenshots

| | |
|---|---|
| ![The demo citizen's grievances](docs/screenshots/citizen-dashboard.png) | ![A resolution checklist waiting for the citizen's feedback](docs/screenshots/citizen-conversation.png) |
| **My grievances**: status of every case, with unread replies | **Conversation**: the officer's steps arrive as a checklist |
| ![The assistant answering with a citation](docs/screenshots/assistant.png) | ![The officer's grievance inbox](docs/screenshots/officer-grievances.png) |
| **Assistant**: answers cite the official rulebook page | **Officer inbox**: urgency, spam flags and unread badges |
| ![An officer case file with AI summary and similar cases](docs/screenshots/officer-case.png) | ![Department insights](docs/screenshots/officer-insights.png) |
| **Case file**: AI summary and how similar cases were resolved | **Insights**: where the department's cases stand |

## Architecture

```mermaid
flowchart LR
  Citizen[Citizen app<br/>React + Vite] -->|/api rewrite| API
  Officer[Officer portal<br/>React + Vite] -->|/api rewrite| API
  API[Express API<br/>one Vercel function] --> DB[(MongoDB Atlas<br/>cases, messages, GridFS files)]
  API --> Index[(Atlas Vector Search<br/>rulebook passages)]
  API --> Gemini[Gemini<br/>generation + embeddings]
  API --> Voice[AssemblyAI<br/>Hindi transcription]
  Docs[Official PDFs] --> Ingest[npm run ingest-knowledge] --> Index
```

The two frontends never call the API across origins. Each one rewrites `/api/*` to the API, so session cookies stay first-party and `HttpOnly`.

## Design decisions

- **AI proposes, people decide.** Intake results, suggested steps and drafts are always editable and nothing is sent or filed without a click. Every AI panel says it can be wrong.
- **Grounded, not guessed.** Rule answers retrieve from official documents filtered by department and cite the page. If the rules don't cover something, the assistant says so instead of inventing an entitlement.
- **Polling instead of WebSockets.** The conversation refreshes every 8 seconds and unread badges every 30. It suits serverless hosting, needs no extra infrastructure, and is fast enough for messages that officers answer in hours.
- **Private by default.** Citizens can only reach their own grievances, files and messages, and officers only their department's. Email addresses are stripped from text before it goes to the AI. Officer-attached citations are re-checked on the server.
- **Flag, don't block.** Spam detection only marks a grievance for review, because a false positive should never silence a real complaint.
- **Works when AI doesn't.** Filing by choosing a department manually, tracking and conversations all work if Gemini or the rulebook is unavailable. Embeddings that fail at filing time are backfilled later.
- **Bounded cost.** AI requests are rate-limited per account (20 per 10 minutes for citizens, 60 for officers), and Atlas Vector Search keeps retrieval in the database.

## Tech stack

| Layer | Technology |
|---|---|
| Citizen app | React 18, React Router, Vite 6, Tailwind CSS 4, lucide-react, react-hot-toast |
| Officer portal | React 19, React Router, Vite 6, Tailwind CSS 4, Recharts, jsPDF |
| API | Node.js 22, Express 4, Mongoose 8, JWT in HttpOnly cookies, bcrypt, multer |
| Data | MongoDB Atlas, GridFS for attachments, Atlas Vector Search |
| AI | Google Gemini (`@google/genai`), `gemini-embedding-001`, AssemblyAI, PDF.js |
| Testing | `node:test` with an in-memory fake Gemini, Vitest + Testing Library, a live evaluation suite |
| CI and hosting | GitHub Actions, Vercel (three projects) |

Shared React components (the conversation, Markdown rendering and Listen) live in [`shared/`](shared) and are used by both apps.

## Run it locally

You need Node.js 22 or newer, a MongoDB Atlas cluster (the free tier works), and a Gemini API key. An AssemblyAI key is only needed for Hindi voice input.

1. Copy the settings template and fill in `MONGO_URI` and `GEMINI_API_KEY` (and `ASSEMBLYAI_API_KEY` for voice input):

   ```bash
   cp .env.example .env.local
   ```

2. Start everything. The first run installs dependencies, generates a JWT secret, and loads the rulebook in the background.

   ```bash
   ./start.sh
   ```

   The citizen app opens on [localhost:5173](http://localhost:5173), the officer portal on [localhost:5174](http://localhost:5174) and the API on port 5050. Stop everything with `./kill.sh`.

3. Load the demo data: a demo citizen, a demo officer and 46 grievances across all eight departments, with conversations, resolution checklists, a reopened case and spam examples. It is safe to run again and only touches `@demo.jansunwai.test` records.

   ```bash
   cd backend && npm run seed-demo
   ```

   Then use **Explore the demo account** on the citizen login page, or **Open the demo** on the officer login page and choose a department. The demo accounts can't change their password or profile, and the demo officer can't manage staff or read contact messages.

4. To create a real officer account (you are asked for a password; use `all` for an administrator):

   ```bash
   cd backend && npm run create-staff -- --email officer@example.gov.in --name "A. Officer" --department posts
   ```

More detail on intake, knowledge loading and a manual test guide is in [PROJECT_OVERVIEW.md](PROJECT_OVERVIEW.md).

## Tests and evaluation

| Package | Commands | Coverage |
|---|---|---|
| `backend` | `npm test` | API, sessions, privacy boundaries, conversations, demo accounts, intake repair and citations, with a fake Gemini and a throwaway MongoDB |
| `client`, `admin` | `npm run lint`, `npm test`, `npm run build` | Components and flows with Testing Library |

GitHub Actions runs all of these on pushes to `main` and on pull requests, plus `npm audit`.

`npm run eval` in `backend/` calls the real models (it is not part of CI). Latest results, 6 December 2026:

| Suite | Result |
|---|---|
| Intake routing: 40 complaints in English, Hindi and Hinglish | **40/40**, department and category both correct |
| Rulebook citations: 15 questions | **15/15**, the expected official document among the citations shown |

## Deployment

The repository deploys as three Vercel projects: the API (`backend/`, an Express app in one Node.js function), the citizen app (`client/`) and the officer portal (`admin/`). The frontends proxy `/api/*` to the API. Step-by-step instructions, including environment variables and Atlas network access, are in [PROJECT_OVERVIEW.md](PROJECT_OVERVIEW.md#deploy-to-vercel).

## Project structure

```
client/      Citizen app: filing, tracking, conversations, assistant
admin/       Officer portal: inbox, case file, insights, Ask AI, staff
shared/      Components both apps use (conversation, Markdown, Listen)
backend/
  routers/   REST endpoints (grievances, conversations, assistant, staff, users)
  utils/ai/  Gemini client, intake, rulebook retrieval, similar cases, agent tools
  prompts/   System prompts, one Markdown file per feature
  scripts/   Knowledge ingestion, demo seed, embedding backfill, staff setup
  evals/     Live intake and citation evaluation
  test/      API tests with a fake Gemini
knowledge/   Manifest of the official documents in the rulebook
```

## Credits

Jansunwai began as a 2025 hackathon project. The original contributors are listed in [CONTRIBUTORS.md](CONTRIBUTORS.md). This version rebuilds it with a new interface, the AI features above, a hardened API and tests.

Official documents in the rulebook belong to their publishing departments and are fetched from their official sources rather than stored in this repository. All people and cases in the demo data are fictional.
