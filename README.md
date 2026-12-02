# Mountech Academy

An online IT and AI training platform: course catalog and enrollment, live classes,
lessons with video and documents, an in-browser Python sandbox, exams with grading,
certificates, and instructor and admin portals.

## Tech stack

- **Frontend:** React 19, Vite, Tailwind CSS 4, TypeScript (`src/`)
- **Backend:** Express 4 (`server/`, started from `server.ts`), SQLite via `better-sqlite3`
- **Integrations (optional):** Firebase Auth (Google / LinkedIn sign-in), Google Sheets,
  Gemini, Jitsi as a Service (live classes), Mux (video), Cloudflare R2 (files), SMTP email,
  GitLab webhooks

## Getting started

Requires Node.js 20 or newer.

```bash
npm install
```

```bash
cp .env.example .env
```

Edit `.env`. For local development you can leave most values empty; the important ones are:

| Variable | Purpose |
| --- | --- |
| `JWT_SECRET` | Signs login sessions. **Required in production** (32+ characters). In development a random secret is used if empty, so sessions reset on restart. |
| `ADMIN_EMAILS` / `INSTRUCTOR_EMAILS` | Comma-separated emails that automatically get the admin / instructor role. They still have to verify their email (or sign in with Google/LinkedIn). |
| `FIREBASE_PROJECT_ID` + `VITE_FIREBASE_*` | Enable Google / LinkedIn sign-in. The server verifies Firebase ID tokens against this project. |
| `SMTP_*` | Sends verification and password-reset emails. Without SMTP the links are printed in the server console. |
| `ENABLE_DEV_AUTH_SHORTCUTS` | Local development only. When `true`, the API also returns verification / reset links in responses and allows the "Codespace bypass" sign-in. Ignored in production. |
| `DEV_API_KEY` | Enables `GET /api/developer/logs` (24+ characters). Leave empty to disable. |
| `DATABASE_PATH` | SQLite file location (default `./mountech.db`). |

Run the app (API and frontend on http://localhost:3000):

```bash
npm run dev
```

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the server with Vite hot reload |
| `npm test` | Run the test suite (Vitest, uses an in-memory database) |
| `npm run lint` | Type-check the whole project |
| `npm run build` | Build the frontend to `dist/` and bundle the server to `dist/server.cjs` |
| `npm start` | Run the production build in production mode (`JWT_SECRET` required) |

## Project layout

```
server.ts                 Entry point: database setup, HTTP + WebSocket server, Vite / static files
server/
  app.ts                  Express app and route registration
  config/security.ts      JWT secret, role bootstrap, Firebase token verification
  controllers/            Request handlers (auth, catalog, enrollment, learning, live sessions, media, ...)
  routes/                 URL -> middleware -> controller wiring
  middlewares/            Authentication, role checks, validation, errors
  db/                     SQLite schema, migrations, cleanup
src/
  pages/                  Top-level screens (sign in, catalog, course detail, instructor portal)
  components/             UI components
  data/, utils/           Static content and pure helpers
tests/                    API and unit tests
APP_SCRIPT.gs             Google Apps Script for the enrollment Google Sheet
```

## Deploying

The app needs a host that runs a long-lived Node server with a persistent disk for the SQLite
database. Static/serverless hosts such as Vercel only serve the website, so login and the API
won't work there.

- **Railway (recommended):** see [docs/DEPLOY_RAILWAY.md](docs/DEPLOY_RAILWAY.md). `railway.json` is already set up.
- **Any other Node host:** run `npm run build`, then `npm start` (which sets production mode),
  with `PORT`, `JWT_SECRET`, `DATABASE_PATH` on a persistent disk, and the integration variables you use.
