# NEXORA OS — secure starter architecture

NEXORA is a multi-tenant business operating-system starter for businesses worldwide.
It supports two workspace patterns:
- **Organization workspace:** an organization with multiple members and roles.
- **Personal workspace:** an individual user can create an organization with themselves as owner.

This is a **development starter**, not a production-certified system. It includes a responsive frontend, Supabase Auth/database schema with RLS, and a Cloudflare Worker API that validates Supabase access tokens and checks organization membership before using the server-side database key.

## Important security rules
- Never put `SUPABASE_SERVICE_ROLE_KEY`, `OPENAI_API_KEY`, or other secrets in frontend files, GitHub Pages, or public repositories.
- The browser only receives the Supabase project URL and anon/publishable key.
- The Worker keeps service-role and AI keys as server-side secrets.
- Do not enable autonomous payments, refunds, payroll, account deletion, or other high-impact actions without explicit human approval.
- Do not use real customer data until you have reviewed access controls, backups, privacy obligations, and security.

## Architecture

```text
Android browser / PWA
  ├── Static frontend (GitHub Pages during prototype)
  ├── Supabase Auth (user sign-in)
  └── Cloudflare Worker API
        ├── verifies Supabase JWT (JWKS)
        ├── checks organization membership and role
        ├── validates request data
        ├── writes audit events
        └── optionally calls an AI provider using a server-side secret

Supabase
  ├── Auth
  ├── organizations
  ├── memberships
  ├── tasks
  ├── agent_runs
  └── audit_logs
```

## Repository layout

```text
nexora-os/
├── index.html
├── manifest.webmanifest
├── sw.js
├── assets/
│   └── icon.svg
├── src/
│   ├── config.js
│   ├── supabase-client.js
│   ├── api.js
│   ├── app.js
│   └── styles.css
├── worker/
│   ├── package.json
│   ├── wrangler.toml
│   └── src/index.js
├── supabase/
│   └── migrations/001_initial.sql
└── .gitignore
```

## Build sequence for Android

### Stage 1 — Frontend preview
1. Copy the frontend files to the root of your GitHub repository, keeping the folder names.
2. Commit the changes.
3. GitHub Pages should serve `index.html`.
4. Open the published site on your phone.
5. Until Supabase settings are entered, the interface runs in **local demo mode**. Demo tasks are stored only in the browser and are not shared across devices.

### Stage 2 — Supabase setup
1. Create a project at https://supabase.com/.
2. Open **Project Settings → API**.
3. Copy the Project URL and anon/publishable key.
4. In `src/config.js`, replace the placeholders `YOUR_SUPABASE_URL` and `YOUR_SUPABASE_ANON_KEY`.
5. Open the Supabase SQL Editor and run `supabase/migrations/001_initial.sql`.
6. In Supabase Authentication settings, configure your site URL to your GitHub Pages URL and add that URL to allowed redirect URLs.

### Stage 3 — Deploy the Worker API
Use GitHub Codespaces on Android (or another computer) for the terminal steps. GitHub's normal file editor cannot run npm or deploy a Worker.

1. Open the repository in Codespaces.
2. In the terminal, enter the `worker` folder.
3. Run `npm install`.
4. Run `npx wrangler login`.
5. Create a Worker secret for each value:
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `SUPABASE_JWT_ISSUER` (usually `https://YOUR_PROJECT_REF.supabase.co/auth/v1`)
   - `OPENAI_API_KEY` (optional; only needed for real AI endpoint)
6. Set `ALLOWED_ORIGIN` in `worker/wrangler.toml` to your exact GitHub Pages origin, e.g. `https://YOUR_GITHUB_USERNAME.github.io`. Do not include a path.
7. Deploy with `npm run deploy`.
8. Copy the Worker URL and enter it in `src/config.js` as `API_BASE_URL`.
9. For local development, use `npm run dev`.

### Stage 4 — Verify
- Register a user.
- Create a workspace.
- Create a task.
- Refresh and confirm the task comes from the database.
- Add a second user and invite/join them only after an invitation workflow is implemented. This starter intentionally does not expose public membership mutation.
- Test with two separate organizations and confirm data is not visible across them.

## Current capabilities
- Responsive mobile-first dashboard.
- Supabase email/password authentication.
- Create a personal or organization workspace.
- Workspace selector.
- Task creation, completion and listing.
- Server API validates JWT and organization membership.
- Database RLS policies.
- Audit log records for task creation/completion.
- Optional AI endpoint is deliberately disabled until a provider secret is configured.

## Not included yet
- Billing/subscriptions.
- Team invitations and role management UI.
- Email delivery.
- External integrations.
- Production-grade AI agent execution.
- Data export/deletion workflows.
- Formal security audit, penetration testing, compliance certification, or SLA.

## Cost and limitations
The starter can be developed using free tiers, subject to provider limits and changes. Production workloads may require paid hosting, database, AI inference, monitoring, email, backups, and legal/security work. GitHub Pages is static hosting; it cannot securely hold secrets or run the backend.
