# Roadmap

- [x] Restrict opportunities to confirmed 60-second edges with kickoff at least one hour away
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

- [x] Prepare conservative fair-market value detection and durable two-minute persistence SQL
- [x] Add separate value feed and authenticated manual price verification
- [x] Add installable app metadata and opt-in Firebase push with Telegram preserved
- [x] Verify calculation rules, controlled UI replay and compilation; document Render activation
- [ ] Apply value/phone schema — waits for a reachable current backend or confirmed Render backend
- [ ] Redeploy Render and verify real sign-in, persistence and phone delivery — waits for schema activation and real phone registration
