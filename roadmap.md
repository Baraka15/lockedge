# Roadmap

- [x] Remove arb and value waiting-period gates across detection, verification, storage and alert text
- [x] Include estimated expiry seconds in Telegram and test eligibility/timing

- [x] Restore reliable live arb refresh and synchronized countdowns
- [x] Render rolling hourly potential and recorded settlement profits with freshness indicators
- [x] Verify live dashboard and financial calculations

- [x] Manual-placement execution assistant (PLACE BET revalidation, ABORT, executions audit)
- [x] Local-only Puppeteer QA under `qa/`
- [x] Vercel deployment config + DEPLOY_VERCEL.md (secondary option)
- [x] Render as primary external deploy target: `render.yaml`, DEPLOY_RENDER.md, node-server build target, `npm run start`
- [x] Verify build stays deployable for both targets
- [ ] Actual move waits until the user connects their own Supabase project

- [x] Prepare fair-market value detection and atomic immediate-publishing SQL
- [x] Add separate value feed and authenticated manual price verification
- [x] Add installable app metadata and opt-in Firebase push with Telegram preserved
- [x] Verify calculation rules, controlled UI replay and compilation; document Render activation
- [x] Apply immediate value/phone schema to the current Lovable Cloud backend
- [ ] Redeploy Render and verify real sign-in, persistence and phone delivery — waits for schema activation and real phone registration

- [x] Repair authenticated dashboard reads, live refresh and visible-session scan recovery
- [x] Test https://lockedge.onrender.com — its public data service reports missing engine_runs (PGRST205); auth and CORS respond
- [x] Verify immediate eligibility, scanner persistence path, real member scanning, controlled dashboard recovery and compilation

- [ ] Restore Render live data — waits for schema application to its separate user-owned data project and matching server/browser credentials; no external database or Render admin connection is available here
