import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { detectArbs } from "./arb/detector";
import { matchFixtures } from "./odds/matcher";
import { normalizeOdds } from "./odds/normalizer";
import { fetchTheOddsApi } from "./odds/providers/theoddsapi-provider.server";
import { fetchAllAfricanOddsAsRaw } from "./odds/scrapers";
import { notify, notifySubscribers } from "./notifications.server";
import { matchPageUrl } from "./arb/bookmaker-links";
import { isLongTermQuote, stabilityCandidate } from "./arb/long-term";
import { scanValues, alertValues } from "./value/scanner.server";
import type { ValueRow } from "./value/model";
import { sendOpportunityPush } from "./phone/push.server";

import type { MasterFixture, RawOdds } from "./odds/types";

export interface PollResult {
  arbsDetected: number;
  durationMs: number;
  providers: string[];
  error?: string;
}

/**
 * Runs one arbitrage scan cycle:
 *  1. Fetches raw odds from all enabled providers in parallel
 *  2. Normalizes & fuzzy-matches them against master_fixtures
 *  3. Detects arbitrage opportunities
 *  4. Upserts results to the `arbs` table (deduped per 10s window)
 *  5. Records the run in `engine_runs`
 */
export async function runPollCycle(): Promise<PollResult> {
  const started = Date.now();
  const providers: string[] = [];
  let arbsDetected = 0;
  let errorMsg: string | undefined;

  try {
    const totalInvestment = Number(process.env.TOTAL_INVESTMENT ?? 100);
    // Arb lifetime in seconds. Bumped from the previous 10s window because
    // manual placement realistically needs 60-120s to open two tabs, log in,
    // enter stakes, and confirm. Every re-detection refreshes this window
    // (see the upsert below) so a persistently live arb stays on-screen.
    const expirySeconds = Number(process.env.ARB_EXPIRY_SECONDS ?? 90);

    const hasRealKey = !!(process.env.THEODDSAPI_KEY || process.env.ODDS_API_KEY);
    const disableScrapers = process.env.DISABLE_AFRICAN_SCRAPERS === "true";
    const tasks: Promise<RawOdds[]>[] = [];
    const providerOrder: string[] = [];
    if (hasRealKey) {
      providerOrder.push("theoddsapi");
      tasks.push(fetchTheOddsApi());
    }
    if (!disableScrapers) {
      providerOrder.push("african_scrapers");
      tasks.push(fetchAllAfricanOddsAsRaw().then((r) => {
        const okCount = r.summary.results.filter((x) => x.ok).length;
        console.log(
          `[engine] african scrapers: ${okCount}/${r.summary.totalCount} live, ${r.raw.length} odds rows`,
        );
        return r.raw;
      }));
    }
    providers.length = 0;
    providers.push(...providerOrder);
    const results = await Promise.all(tasks);
    const raw = results.flat();
    if (hasRealKey) {
      const idx = providerOrder.indexOf("theoddsapi");
      const realCount = idx >= 0 ? results[idx].length : 0;
      console.log(`[engine] theoddsapi contributed ${realCount} raw odds rows`);
    }

    const normalized = raw.map(normalizeOdds);

    // Long-term mode: fresh pre-match quotes, kickoff at least one hour away.
    const nowMs = Date.now();
    const upcoming = normalized.filter((n) => isLongTermQuote(n, nowMs));

    // Dedupe per (bookmaker, event, market, outcome) — keep latest fetch.
    const dedupMap = new Map<string, typeof upcoming[number]>();
    for (const n of upcoming) {
      const key = `${n.bookmaker}|${n.eventKey}|${n.marketType}`;
      const prev = dedupMap.get(key);
      if (!prev || n.fetchedAt > prev.fetchedAt) dedupMap.set(key, n);
    }
    const deduped = Array.from(dedupMap.values());

    const { data: fixturesData } = await supabaseAdmin
      .from("master_fixtures")
      .select("id, sport, home_team, away_team, event_date, is_completed")
      .eq("is_completed", false);
    const fixtures = (fixturesData ?? []) as MasterFixture[];

    // Upsert any newly seen events into master_fixtures so future runs can fuzzy-match
    const fixturePayload = Array.from(
      new Map(
        deduped.map((n) => [
          `${n.sport}|${n.homeTeam}|${n.awayTeam}|${new Date(n.eventDate)
            .toISOString()
            .slice(0, 10)}`,
          {
            sport: n.sport,
            home_team: n.homeTeam,
            away_team: n.awayTeam,
            event_date: n.eventDate,
          },
        ]),
      ).values(),
    );
    if (fixturePayload.length) {
      await supabaseAdmin
        .from("master_fixtures")
        .upsert(fixturePayload, {
          onConflict: "sport,home_team,away_team,event_date",
          ignoreDuplicates: true,
        });
    }

    // Mark stale fixtures completed (defence-in-depth alongside the pg_cron job).
    const staleCutoff = new Date(nowMs - 3 * 60 * 60 * 1000).toISOString();
    await supabaseAdmin
      .from("master_fixtures")
      .update({ is_completed: true })
      .lt("event_date", staleCutoff)
      .eq("is_completed", false);

    const groups = matchFixtures(deduped, fixtures);
    // Value estimates have separate qualification and persistence; a missing
    // optional schema must never prevent the existing arb scan from running.
    let valueRows: ValueRow[] = [];
    try { valueRows = await scanValues(groups, Date.now()); } catch (e) { console.error("[value] scan unavailable", e); }
    const candidates = detectArbs(groups, totalInvestment);
    const observedAt = Date.now();
    const observations = candidates.flatMap(a => {
      const candidate = stabilityCandidate(a, groups.get(a.dedupKey) ?? [], observedAt);
      return candidate ? [candidate] : [];
    });
    const { data: confirmed, error: stabilityError } = await supabaseAdmin.rpc("confirm_long_term_arbs", {
      candidates: observations, observed_at: new Date(observedAt).toISOString(),
    });
    if (stabilityError) throw new Error("Long-term stability verification unavailable");
    const confirmedKeys = new Set((confirmed ?? []).map(r => r.dedup_key));
    const arbs = candidates.filter(a => a.tier === "sure" && confirmedKeys.has(a.dedupKey));
    arbsDetected = arbs.length;

    for (const a of arbs) {
      console.log(
        `[engine] ARB ${a.eventName} (${a.marketType}) arb%=${a.totalArbPercent} ` +
          a.outcomes
            .map((o) => `${o.name}@${o.odds}[${o.bookmaker}]`)
            .join(" / "),
      );
    }

    // Upsert a snapshot of every scanned event so the dashboard can show
    // live odds, not just confirmed arbs. Best price per outcome across
    // bookmakers, plus a count of distinct bookmakers per event.
    const liveRows: {
      event_key: string;
      sport: string;
      event_name: string;
      event_date: string;
      market_type: string;
      bookmaker_count: number;
      outcomes: { name: string; bestPrice: number; bookmaker: string; bookmakerCount: number }[];
      updated_at: string;
    }[] = [];
    const nowIso = new Date().toISOString();
    for (const [groupKey, list] of groups) {
      if (!list.length) continue;
      const first = list[0];
      const bestByOutcome = new Map<
        string,
        { name: string; bestPrice: number; bookmaker: string; bookmakerCount: number }
      >();
      for (const odds of list) {
        for (const o of odds.outcomes) {
          const ex = bestByOutcome.get(o.name);
          if (!ex) {
            bestByOutcome.set(o.name, {
              name: o.name,
              bestPrice: o.price,
              bookmaker: odds.bookmaker,
              bookmakerCount: 1,
            });
          } else {
            ex.bookmakerCount += 1;
            if (o.price > ex.bestPrice) {
              ex.bestPrice = o.price;
              ex.bookmaker = odds.bookmaker;
            }
          }
        }
      }
      const distinctBookmakers = new Set(list.map((l) => l.bookmaker)).size;
      const eventName = `${first.homeTeam} vs ${first.awayTeam}`;
      liveRows.push({
        event_key: groupKey,
        sport: first.sport,
        event_name: eventName,
        event_date: first.eventDate,
        market_type: first.marketType,
        bookmaker_count: distinctBookmakers,
        outcomes: Array.from(bestByOutcome.values()),
        updated_at: nowIso,
      });
    }
    if (liveRows.length) {
      const { error: liveErr } = await supabaseAdmin
        .from("live_events")
        .upsert(liveRows, { onConflict: "event_key" });
      if (liveErr) console.error("[engine] live_events upsert failed", liveErr);
    }
    // Prune snapshots not seen in the last 5 minutes so stale matches drop off.
    const cutoff = new Date(Date.now() - 5 * 60 * 1000).toISOString();
    await supabaseAdmin.from("live_events").delete().lt("updated_at", cutoff);

    if (arbs.length) {
      const now = new Date();
      const expires = new Date(now.getTime() + expirySeconds * 1000);
      // Never revive arbs the user has already acknowledged.
      const dedupKeys = arbs.map((a) => a.dedupKey);
      const { data: acked } = await supabaseAdmin
        .from("arbs")
        .select("dedup_key")
        .eq("is_acknowledged", true)
        .in("dedup_key", dedupKeys);
      const ackedSet = new Set(
        (acked ?? []).map((r: { dedup_key: string }) => r.dedup_key),
      );
      const rows = arbs
        .filter((a) => !ackedSet.has(a.dedupKey))
        .map((a) => ({
          event_name: a.eventName,
          market_type: a.marketType,
          outcomes: a.outcomes,
          total_arb_percent: a.totalArbPercent,
          required_total_stake: a.requiredTotalStake,
          detected_at: now.toISOString(),
          expires_at: expires.toISOString(),
          dedup_key: a.dedupKey,
          is_acknowledged: false,
          tier: a.tier,
          book_margin_pct: a.bookMarginPct,
        }));
      if (rows.length) {
      // Refresh expires_at on re-detection: if the same opportunity is still
      // priced across bookmakers, we want the countdown to reset, not the row
      // to be ignored. We only overwrite mutable columns; we never resurrect
      // an arb the user has already acknowledged.
      const { error } = await supabaseAdmin.from("arbs").upsert(rows, {
        onConflict: "dedup_key",
        ignoreDuplicates: false,
      });
      if (error) throw new Error("Verified opportunity storage failed");
      // Guard against reviving acknowledged rows by re-setting the flag only
      // for rows we just refreshed (Postgres upsert overwrites is_acknowledged
      // back to false, so we don't need extra work — but the pg_cron sweep
      // still filters acknowledged/expired ones out of the UI).

      // Notify on true sure bets only (threshold from risk_settings).
      // Value / near-arb cover bets are never alerted — dashboard only.
      try {
        const { data: rs } = await supabaseAdmin
          .from("risk_settings").select("notify_enabled, notify_min_edge_pct")
          .eq("account_label", "primary").maybeSingle();
        const enabled = (rs as { notify_enabled?: boolean } | null)?.notify_enabled ?? true;
        const minEdge = Number((rs as { notify_min_edge_pct?: number } | null)?.notify_min_edge_pct ?? 2);
        if (enabled) {
          for (const a of arbs) {
            if (ackedSet.has(a.dedupKey)) continue;
            // Real edge, not the inverse-sum: 99.1% book => 0.9% edge. Only
            // true sure bets are worth an alert; value plays stay on-screen.
            const edgePct = 100 - a.totalArbPercent;
            if (a.tier !== "sure" || edgePct < minEdge) continue;

            const legs = a.outcomes.map((o, i) => {
              const url = matchPageUrl(o.bookmaker, a.eventName);
              const line =
                `${i + 1}. *${o.name}* @ *${o.odds.toFixed(2)}* — ${o.bookmaker}\n` +
                `   Stake: *${Math.round(o.stake).toLocaleString()}*`;
              return url ? `${line}\n   [Open ${o.bookmaker} match page](${url})` : line;
            });

            const alertTitle = `🎯 SURE BET +${edgePct.toFixed(2)}%`;
            const alertBody = [
                `${a.eventName}`,
                `Market: ${a.marketType}`,
                `Arb: ${a.totalArbPercent.toFixed(2)}% (edge +${edgePct.toFixed(2)}%)`,
                `Total stake: ${Math.round(a.requiredTotalStake).toLocaleString()}`,
                "Edge confirmed for at least 60 seconds; kickoff at least one hour away.",
                "",
                ...legs,
                "",
                "_Place both legs manually — links open the match page, not a prefilled slip._",
              ].join("\n");
            await sendOpportunityPush({ kind: "sure", key: a.dedupKey, title: alertTitle, body: alertBody, edge: edgePct, expiresAt: expires.toISOString() });
            await notifySubscribers(edgePct, alertTitle, alertBody, expires.toISOString());
            await notify({
              kind: "arb_detected",
              title: alertTitle,
              body: alertBody,
              expiresAt: expires.toISOString(),
              payload: { dedupKey: a.dedupKey, edgePct, outcomes: a.outcomes, expiresAt: expires.toISOString() },
            });
          }
        }
      } catch (e) {
        console.error("[engine] notify failed", e);
      }

      }
    }

    // Note: a pg_cron job ('arbs-cleanup-stale') prunes expired arbs and
    await alertValues(valueRows);
    // anything older than 30min, so we keep recently-expired rows around
    // long enough for the Settlement tab to surface them.
  } catch (err) {
    errorMsg = err instanceof Error ? err.message : String(err);
    console.error(`[engine] ${new Date().toISOString()} poll cycle failed`, err);
  }

  const durationMs = Date.now() - started;
  try {
    await supabaseAdmin.from("engine_runs").insert({
      arbs_detected: arbsDetected,
      duration_ms: durationMs,
      providers,
      error: errorMsg ?? null,
    });
  } catch (err) {
    console.error("[engine] failed to record run", err);
  }

  return { arbsDetected, durationMs, providers, error: errorMsg };
}