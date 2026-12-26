# Deploying to Render with your own Supabase

Primary external deployment path: the web app runs on Render, the database and
auth live in **your** Supabase project, and the recurring odds scan runs on a
scheduler you control. No credentials belong in this file or anywhere in the repo.

> Do not switch production over until your own Supabase project is connected and
> its migrations are applied. Until then, keep using the current hosted backend.

---

## 1. Connect your own Supabase

1. Create a project at supabase.com (pick a region close to your users).
2. In this app's **Project Settings → Supabase/Backend**, connect that project so
   the generated client and types point at it.
3. Copy its API URL, publishable (anon) key and service-role key. Paste them only
   into Render's Environment tab — never into files in this repository.

## 2. Apply the database schema

All schema lives in `supabase/migrations/` and applies in filename order.

```bash
npm i -g supabase           # or: brew install supabase/tap/supabase
supabase login
supabase link --project-ref <your-project-ref>
supabase db push            # applies every migration in order
```

Then verify in your project:

- the tables exist (`arbs`, `live_events`, `master_fixtures`, `executions`,
  `risk_settings`, `user_roles`, …) and RLS is enabled on each;
- your account has a row in `user_roles` with role `operator` or `admin` — most
  dashboard reads and all execution writes are gated on `public.is_operator()`;
- Realtime is enabled for `arbs`, `live_events` and `executions`.

## 3. Import the repo on Render

1. Push this repository to GitHub.
2. Render → **New → Blueprint**, select the repo. `render.yaml` at the root
   defines the service, so Render fills everything in. (Prefer manual setup?
   New → Web Service, runtime **Node**, and use the commands below.)

| Setting | Value |
| --- | --- |
| Build command | `npm install && npm run build` |
| Start command | `npm run start` |
| Health check path | `/api/engine-status` |
| Node version | 22 (`NODE_VERSION`) |

The build reads `DEPLOY_TARGET=node-server` (already set in `render.yaml`) and
produces a standard Node server at `.output/server/index.mjs`, which `npm run start`
launches on Render's `PORT`. Nothing in the runtime depends on Lovable Cloud —
all backend access goes through `@supabase/supabase-js` and the environment
variables below.

## 4. Environment variables

Set these in Render → your service → **Environment**. `render.yaml` lists them
with `sync: false`, meaning you supply the values in the dashboard.

| Name | Scope | Notes |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | browser | Your project's API URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | browser | Publishable/anon key (safe to expose) |
| `VITE_SUPABASE_PROJECT_ID` | browser | Project ref |
| `SUPABASE_URL` | server | Same URL, read by server code |
| `SUPABASE_PUBLISHABLE_KEY` | server | Verifies user bearer tokens |
| `SUPABASE_SERVICE_ROLE_KEY` | server | **Secret.** Bypasses RLS — server only |
| `POLL_SECRET` | server | Recommended; protects the scan endpoint (step 5) |
| `POLL_INTERVAL_MS` | server | Optional, default `2000` |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | server | Optional alerts |
| `THEODDSAPI_KEY` | server | Optional odds provider |
| `NODE_VERSION` | build | `22` |
| `DEPLOY_TARGET` | build | `node-server` |

`VITE_*` values are inlined at build time — after changing one, trigger a
redeploy so the browser bundle picks it up. `.env.example` mirrors this list for
local development.

## 5. Where the recurring scan runs

**Render's free instance type sleeps after ~15 minutes without traffic and cold
starts on the next request.** A sleeping service cannot scan reliably: cycles are
missed, and the first request after a sleep is slow enough to lose short-lived
opportunities. Two honest options:

- **Paid always-on instance** (Starter or above) — no sleeping, and the health
  check keeps the service warm. This is what `render.yaml` sets (`plan: starter`).
- **Free instance for the dashboard only**, accepting that scans lag and gap.

Either way, the scan is triggered over HTTP by a scheduler you operate — the web
service itself does not loop forever in the background:

```
POST https://<your-service>.onrender.com/api/public/poll
Authorization: Bearer <POLL_SECRET>
```

Each call runs repeated scan cycles for roughly 50 seconds, then returns. Set
`POLL_SECRET` in Render; unauthenticated calls are rejected with 401.

Pick one scheduler:

**a) Supabase pg_cron + pg_net** (recommended — lives beside your data). In the
Supabase SQL editor enable `pg_cron` and `pg_net`, then schedule a job that runs
every minute and `net.http_post`s to the poll URL with the Authorization header
and a ~55 s timeout. Keep the secret in Supabase Vault, not inline in the job.
Running every minute means 1,440 calls a day; that cadence is what keeps the feed
real-time, and it does keep the database busy continuously, so expect steady
usage rather than idle. A 5-minute cadence costs far less but can miss edges that
only live for seconds.

**b) Supabase scheduled Edge Function** — a tiny function that `fetch`es the poll
URL with the header, scheduled every minute. Useful if you prefer keeping the
secret in Edge Function secrets.

**c) Render Cron Job** (paid) or any user-operated scheduler — GitHub Actions
cron, a small VPS with `cron`, Upstash QStash, cron-job.org. All do the same
thing: one authenticated HTTP call per minute.

Confirm it is live via `GET /api/engine-status` (`running: true` with a recent
`lastPollAt`) or the dashboard's engine panel.

## 6. Custom domain

Render → service → **Settings → Custom Domains → Add**. Add the hostname, then
create the DNS record Render shows: `CNAME` → `<service>.onrender.com` for a
subdomain such as `app.example.com`, or an `ALIAS`/`ANAME`/`A` record at the apex
if your DNS provider supports flattening. TLS certificates are issued and renewed
automatically once DNS resolves. Afterwards, add the domain to your Supabase
project's **Authentication → URL Configuration** (Site URL plus redirect URLs) so
sign-in and password-reset links point at the new host.

## 7. Puppeteer QA stays local

`qa/` drives only your own deployed app (sign-in, dashboard, realtime rendering,
PLACE BET validation, ABORT, bookmaker-link URL validation). Run it from your
machine with `bun run qa` — see `qa/README.md`. It is a devDependency, is never
invoked by the Render build or runtime, and must not be deployed as a background
or scheduled job. Render cannot host a persistent 24/7 browser process for this,
and it never automates bookmaker sites.

## 8. Notes

- Placement remains manual everywhere: no automated bookmaker login, slip
  filling, stake entry or wager submission exists in the codebase.
- Deploying to Vercel instead? See `DEPLOY_VERCEL.md`. Same environment
  variables; the same scheduler caveat applies, and Vercel additionally cannot
  host any persistent process at all.

## 9. Value finder + phone push (new additive deployment)

The separate value feed does not replace sure bets. It uses leave-one-bookmaker-out
median no-margin probabilities from at least two other complete H2H markets,
publishes immediately on a fresh qualifying scan without an exact-price waiting period,
and excludes disagreement, stale quotes and implausibly large price outliers.
The 30-second countdown is quote freshness, not a guarantee of odds availability.
It is not a trained predictive model, and neither returns nor opportunity volume
are guaranteed. No automated bookmaker actions are included.

The current hosted backend was unavailable while this upgrade was prepared.
**The new schema is not applied there.** Apply `db/value-phone.sql` once to the
actual database used by Render, after all existing project migrations. It is
additive; do not re-run it if already applied. It contains private phone-device
registration, value observation/storage and alert cooldown functions. Keep RLS
and service-only function grants intact. Both the existing `supabase/migrations`
and previously applied `drizzle/migrations` history must be accounted for when
provisioning a fresh user-owned database; `supabase db push` alone does not apply
files under `drizzle/migrations`. Never duplicate already-applied changes.

Firebase messaging is connected in Lovable. On Render, set the following public
build variables from your own Firebase web app and the connected configuration:

- `VITE_LOVABLE_CONNECTOR_FIREBASE_MESSAGING_WEB_API_KEY`
- `VITE_LOVABLE_CONNECTOR_FIREBASE_MESSAGING_PROJECT_ID`
- `VITE_LOVABLE_CONNECTOR_FIREBASE_MESSAGING_APP_ID`
- `VITE_LOVABLE_CONNECTOR_FIREBASE_MESSAGING_VAPID_KEY`

Server push uses the connected messaging gateway. Configure `LOVABLE_API_KEY` and
`FIREBASE_MESSAGING_API_KEY` only as private server environment variables using
the linked connection's credentials. Do not copy service-account JSON into the
app. This messaging integration requires the connection; the existing odds
scanner and Telegram are otherwise unchanged. If those server credentials are
unavailable on Render, phone delivery remains disabled, not silently rerouted.
Redeploy after public environment changes.

Use the HTTPS Render/custom-domain app in its own tab. Open **Phone & Telegram
alerts** after sign-in. Android users can install from the browser menu. iPhone
users need iOS 16.4+ and Safari → Share → Add to Home Screen, then enable alerts
inside that installed app. Permission, network conditions and battery settings
can delay delivery; Telegram is retained as backup. Value alerts are off until
explicitly enabled, separately for phone and Telegram. Disabling all phone
alerts deletes only the current user's registrations. A registered device cannot
be reassigned to another account; disable it on the previous account first.

No offline odds/app-shell caching is added. The messaging worker handles only
notifications and opens your own dashboard on a tap. Repeated same-opportunity
alerts are limited to one claim per recipient/channel per ten minutes; failed
sends are visible as delivery errors and are not tight-loop retried. Quotes
remain visible and update even when duplicate alerts are suppressed.

## 10. Immediate live scanning and connection recovery

Arbs no longer wait for 60 seconds of stability or a one-hour kickoff lead.
Value estimates no longer wait two minutes for exact reference prices. Upcoming
and in-play events (up to two hours after kickoff) qualify while quotes remain
fresh; matching, independent references and price-quality checks stay enforced.
Telegram and phone value alerts still require opt-in; duplicate-alert cooldowns
remain in place and never delay the first qualifying alert.

For a database with the value schema already installed, apply
`db/immediate-value.sql` (safe to reapply) to replace the old persistence function.
For one without that schema, apply the updated `db/value-phone.sql` once instead.
Do not edit or replay historical migrations that already ran.

Deploy the latest commit on the existing Render service. Browser reads now use
the signed-in data client for scan history, live events and settlements, with
three-second refresh and scan-completion invalidation. A visible dashboard
starts authenticated single scan cycles when the latest run is over 20 seconds
old. This is a recovery path, not a replacement for the scheduler when the app
is closed. Set the scheduler URL to the actual Render service URL, not the
Lovable deployment. The scheduler's POLL_SECRET must match Render's private
POLL_SECRET; signed-in dashboard users instead send their own session token.

Confirm the browser VITE_SUPABASE_URL and server SUPABASE_URL refer to the SAME
active project, and that both publishable keys and the server service-role key
belong to it. Do not copy keys from the Lovable Cloud project if Render uses a
different user-owned project. Check Render logs for data-service errors and
`[engine]` scan results. The status endpoint now reports read failures instead
of disguising them as Idle with a blank last poll. No app can display live odds
when its data service or enabled odds sources are unreachable.

### Verified Render blocker

At `https://lockedge.onrender.com`, the public auth settings request succeeded
and allowed that origin, but a read of `public.engine_runs` returned HTTP 404
with `PGRST205` (table missing from the schema cache). This is not a confirmed
CORS failure. The browser bundle targets a separate user-owned data project,
not this project's Lovable Cloud database. Complete the schema in that selected
project and check that Render's server variables target that same project.
If the table already exists there, inspect its schema exposure/cache rather than
creating a duplicate. This project's newly applied migrations do not migrate
that separate project. Signed-in Render dashboard verification remains pending.
