# Architecture rules

- Persist value observations through an atomic service-only database function, not process memory, so restarts and overlapping scans cannot manufacture observation history; observation duration never gates publication.
- Immediate quote eligibility and send-time expiry calculations live in a pure shared module so scanner rules can be tested without network calls.

- Live opportunities use authenticated browser reads with Realtime invalidation and polling fallback; this recovers missed events and refreshed expired rows without weakening RLS.
- Hourly metrics derive from deduplicated latest arb snapshots and role-authorized settlements; potential quotes are never presented as confirmed earnings or historical scan totals.
- Countdown rendering uses one shared wall clock; expiry remains an estimate of quote freshness, not a promise that odds remain available.
- Value-market estimates are a separate module using leave-one-bookmaker-out, de-vigged consensus and durable database observation windows; never count them as sure bets or realised profit.
- Phone notifications use Firebase messaging only (no app-shell cache); all device writes and alert claims are authenticated/service-only, with explicit value-alert opt-in.
