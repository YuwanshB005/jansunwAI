# JansunwAI: project overview

JansunwAI is a hackathon prototype for citizens to file grievances and for
staff to review them. It has a React citizen app, a React admin app, an Express
and MongoDB API, and separate Python experiments for spam and category models.

## Start and stop locally

Use Node.js 22 and Python 3.11, then run these from the project folder.

```sh
./start.sh
./kill.sh
```

`start.sh` installs dependencies on the first run and starts the
[citizen app](http://localhost:5173), [admin app](http://localhost:5174),
Express API on port 5050, and spam checker on port 8000. It reads the Atlas,
Gemini, and AssemblyAI settings from the ignored `.env.local` file and
generates a JWT signing secret if needed. Logs are in `.local-run/`.
Running `start.sh` again restarts the whole stack, first stopping leftover
project processes on those ports (such as a manual `npm run dev`). A service
that crashes is restarted automatically. `kill.sh` stops the four local
services, their subprocesses and any such leftovers. Atlas runs separately.

The admin app needs a staff account. Create one (you are asked for a
password) with a department key such as `posts`, or `all` for any department:

```sh
cd backend && npm run create-staff -- --email officer@example.gov.in --name "A. Officer" --department posts
```

Run the backend tests with `cd backend && npm test`. They start a throwaway
local `mongod` (never the Atlas database) and skip if `mongod` is not installed.

**Original assessment:** I reviewed the code and built both React apps successfully on
26 November 2026. I did not verify an end-to-end flow with MongoDB, AI providers,
or the Python services. “Partial” means the code path exists but is incomplete
or depends on a service that was not running during this review.

## Implemented features

### Citizen pages and department selection — Working as UI
Landing, FAQ, and department selection screens build and can navigate locally.
**Improve:** remove placeholder content and make the department list configurable.

### Citizen accounts and profile — Partial
Signup, login, profile read, and profile update routes exist. They require
MongoDB. Cookie settings and token handling need repair before a reliable local
or production login flow. **Improve:** use server-managed HttpOnly sessions,
validate input, and add account recovery.

### Grievance submission and spam check — Partial
The form calls a Python spam endpoint before the Express submission endpoint.
The spam service has a model file, but no dependency or startup instructions;
the form also sends category, remarks, and file fields that the API does not
persist. **Improve:** define one request schema, persist all intended fields,
and test the full submission flow.

### Citizen grievance dashboard and tracking — Partial
The API can list a user's grievances and find one by tracking code. The pages
render statuses, but a database is required. The tracking endpoint currently
returns personal details without authentication. **Improve:** restrict the
public response to safe status fields and add an authenticated detail view.

### Supporting document upload — Not working end to end
The API has GridFS upload and download routes, but the citizen form sends the
file inside JSON and never calls `/upload`. **Improve:** upload with `FormData`,
store the returned file ID on the grievance, and validate access and file type.

### Admin review and status updates — Partial
The admin app lists grievances and can update status through Express. Its login
only redirects to the dashboard, while admin read and update routes are open.
**Improve:** add real staff authentication, roles, and an audit trail.

### Admin analytics — Partial
Some status counts use grievance data. Category, monthly, and scatter charts
use fixed sample values; the spam count is hardcoded. **Improve:** derive all
charts from stored records and show the reporting period and filters.

### PDF grievance report — Partial
The admin app creates a PDF from grievance data. The AI solution request used
an exposed browser-side key, so that part is disabled. **Improve:** keep basic
report export and add AI summaries later through an authenticated server API.

### AI chatbot and Hindi voice input — Not working by default
The citizen app has Gemini chat and AssemblyAI transcription code, but no keys
are configured and both providers are called directly from the browser.
**Improve:** move provider calls and secrets to the server, then test Hindi
input, errors, and timeouts.

### AI document analysis and category prediction — Not working
The admin PDF analyzer calls a service on port 8001 that is absent from this
repository. The separate category service expects a missing model JSON file.
**Improve:** choose one maintained Python service, include its model artifacts,
and document its API and startup steps.

## Features to add

- Staff roles and department-based assignment
- Status history and accountability timeline
- Citizen email and SMS notifications
- Appeals and grievance reopening
- Secure document preview and retention rules
- Multilingual forms and accessible translations
- Search, filters, and service-level deadlines
- Real analytics and exportable reports
