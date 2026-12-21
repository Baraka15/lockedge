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

- [ ] Add conservative fair-market value detection with durable two-minute persistence
- [ ] Add separate live value feed and manual price verification
- [ ] Add installable phone app metadata and opt-in Firebase push with Telegram preserved
- [ ] Verify rules, security and UI; document Render deployment requirements
