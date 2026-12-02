# Deploying Mountech Academy on Railway

Railway runs the whole app (website + API server + live classroom sockets) as one service,
with a persistent volume for the SQLite database. The repo's `railway.json` already sets the
build command, start command and health check.

## 1. Create the service

1. Sign in at [railway.com](https://railway.com) with your GitHub account.
2. **New Project → Deploy from GitHub repo →** choose `mountech_academy_latest`, branch `main`.
3. The first deploy may fail until the variables below are set. That's expected.

## 2. Add a volume for the database

Without a volume, every deploy or restart wipes all users, enrollments and exam results.

1. In the project canvas, right-click the service (or use the command palette, `Ctrl/⌘ + K`) → **Add Volume**.
2. Set the **mount path** to `/data`.

## 3. Set variables

Open the service → **Variables** and add:

| Variable | Value |
| --- | --- |
| `DATABASE_PATH` | `/data/mountech.db` |
| `JWT_SECRET` | A long random value. Generate one with `openssl rand -hex 48`. |
| `ADMIN_EMAILS` | Your email (comma-separate several) |
| `APP_URL` | Your Railway URL from step 4, e.g. `https://mountech-academy-production.up.railway.app` |
| `FIREBASE_PROJECT_ID` | Firebase console → Project settings → General → Project ID |
| `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID` | Firebase console → Project settings → Your apps → Web app config |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM_EMAIL` | Your email provider. Needed so people can verify their email and reset passwords. |

Add the optional integrations you use (`GEMINI_API_KEY`, `JAAS_*`, `MUX_*`, `R2_*`,
`CLOUDFLARE_ACCOUNT_ID`, `GOOGLE_*`, `GITLAB_WEBHOOK_SECRET`) the same way.

Notes:
- **Do not set `NODE_ENV` yourself.** `npm start` already runs the server in production mode.
  Setting `NODE_ENV=production` as a variable would also apply to the build and skip the
  build tools it needs.
- `VITE_*` values are built into the website, so after changing one, **redeploy**.
- Railway blocks outgoing SMTP on its Free/Trial plans. Use a paid plan, or an email provider
  that works over port 2525 or an HTTPS API.

## 4. Get a public URL

Service → **Settings → Networking → Generate Domain**. Put that URL in `APP_URL` (step 3).

## 5. Allow the domain in Firebase

Firebase console → **Authentication → Settings → Authorized domains → Add domain** and enter
your Railway domain (without `https://`). Google sign-in only works on authorized domains.

## 6. Check it works

- `https://<your-domain>/api/courses` should show JSON starting with `{"success":true`.
- Sign in with Google, and with an email/password account.
- Service → **Deployments → View logs** shows the server output, including email delivery errors.

## Moving off Vercel

Once Railway works, delete the Vercel project, or point your custom domain at Railway
(service → Settings → Networking → Custom Domain), so visitors don't land on the
non-working copy. If you use a custom domain, add it to Firebase's authorized domains and use
it for `APP_URL`.
