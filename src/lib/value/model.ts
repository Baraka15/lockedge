import type { NormalizedOdds } from "../odds/types";
import { isEligibleQuote, IN_PLAY_WINDOW_MS } from "../arb/long-term";

export const VALUE_QUOTE_MS = 30_000;
const BOOKS = new Set([
  "betpawa",
  "betika",
  "22bet",
  "odibets",
  "1win",
  "1xbet",
  "melbet",
  "bangbet",
]);
export interface ValueQuote {
  dedup_key: string;
  signature: string;
  quote_at: string;
  event_name: string;
  event_date: string;
  market_type: string;
  selection: string;
  bookmaker: string;
  odds: number;
  fair_probability: number;
  edge_pct: number;
  reference_count: number;
  reference_spread: number;
}
export interface ValueRow extends ValueQuote {
  first_seen: string;
  verified_at: string;
  expires_at: string;
}

const median = (values: number[]) => {
  const a = [...values].sort((x, y) => x - y);
  return a.length
    ? ((a[Math.floor((a.length - 1) / 2)] ?? 0) + (a[Math.floor(a.length / 2)] ?? 0)) / 2
    : 0;
};
export function valueFresh(q: NormalizedOdds, now: number) {
  return (
    BOOKS.has(q.bookmaker.toLowerCase()) &&
    q.marketType === "h2h" &&
    Number.isFinite(q.fetchedAt) &&
    q.fetchedAt <= now &&
    now - q.fetchedAt <= VALUE_QUOTE_MS &&
    isEligibleQuote(q, now)
  );
}
/** Leave target bookmaker out, remove each reference's overround, then normalise median probabilities.
 * Market consensus is an estimate, not a trained probability of winning. */
export function findValueQuotes(groups: Map<string, NormalizedOdds[]>, now: number): ValueQuote[] {
  const found: ValueQuote[] = [];
  for (const [key, list] of groups) {
    const unique = new Map<string, NormalizedOdds>();
    for (const q of list)
      if (
        valueFresh(q, now) &&
        (!unique.has(q.bookmaker) || (unique.get(q.bookmaker)?.fetchedAt ?? 0) < q.fetchedAt)
      )
        unique.set(q.bookmaker, q);
    const books = [...unique.values()];
    for (const target of books) {
      const names = target.outcomes.map((o) => o.name).sort();
      const required =
        target.sport.includes("soccer") || target.sport.includes("football")
          ? [target.homeTeam, "draw", target.awayTeam].sort()
          : [target.homeTeam, target.awayTeam].sort();
      if (JSON.stringify(names) !== JSON.stringify(required)) continue;
      const complete = books.filter(
        (q) =>
          q.outcomes.every((o) => Number.isFinite(o.price) && o.price > 1) &&
          JSON.stringify(q.outcomes.map((o) => o.name).sort()) === JSON.stringify(names),
      );
      if (!complete.includes(target)) continue;
      const refs = complete.filter(
        (q) =>
          q.bookmaker !== target.bookmaker &&
          Math.abs(Date.parse(q.eventDate) - Date.parse(target.eventDate)) <= 300_000,
      );
      if (refs.length < 2) continue;
      const reference = refs
        .map((q) => {
          const sum = q.outcomes.reduce((s, o) => s + 1 / o.price, 0);
          return { q, sum };
        })
        .filter((r) => r.sum >= 0.98 && r.sum <= 1.2);
      if (reference.length < 2) continue;
      if (
        names.some((name) => {
          const ps = reference.map(
            (r) => 1 / (r.q.outcomes.find((o) => o.name === name)!.price * r.sum),
          );
          return Math.max(...ps) - Math.min(...ps) > 0.05;
        })
      )
        continue;
      const medians = names.map((name) =>
        median(
          reference.map((r) => 1 / (r.q.outcomes.find((o) => o.name === name)!.price * r.sum)),
        ),
      );
      const norm = medians.reduce((s, p) => s + p, 0);
      for (const o of target.outcomes) {
        const p = (medians[names.indexOf(o.name)] ?? 0) / norm;
        const probabilities = reference.map(
          (r) => 1 / (r.q.outcomes.find((x) => x.name === o.name)!.price * r.sum),
        );
        const spread = Math.max(...probabilities) - Math.min(...probabilities);
        const edge = (o.price * p - 1) * 100;
        // Reject optimistic discrepancies rather than inflate the feed with outliers.
        if (
          spread > 0.05 ||
          edge < 2 ||
          edge > 15 ||
          o.price >
            1.25 * median(reference.map((r) => r.q.outcomes.find((x) => x.name === o.name)!.price))
        )
          continue;
        const quoteAt = Math.min(target.fetchedAt, ...reference.map((r) => r.q.fetchedAt));
        const signature = JSON.stringify([
          o.price,
          ...reference
            .sort((a, b) => a.q.bookmaker.localeCompare(b.q.bookmaker))
            .map((r) => [r.q.bookmaker, ...r.q.outcomes.map((x) => [x.name, x.price]).sort()]),
        ]);
        found.push({
          dedup_key: JSON.stringify([key, target.bookmaker, o.name]),
          signature,
          quote_at: new Date(quoteAt).toISOString(),
          event_name: `${target.homeTeam} vs ${target.awayTeam}`,
          event_date: target.eventDate,
          market_type: target.marketType,
          selection: o.name,
          bookmaker: target.bookmaker,
          odds: o.price,
          fair_probability: p,
          edge_pct: edge,
          reference_count: reference.length,
          reference_spread: spread,
        });
      }
    }
  }
  return found.sort((a, b) => b.edge_pct - a.edge_pct || a.dedup_key.localeCompare(b.dedup_key));
}
export function valueRank(row: ValueRow, now: number) {
  return (
    row.edge_pct *
    (1 - Math.min(1, row.reference_spread / 0.1)) *
    (1 + Math.min(300_000, Math.max(0, now - Date.parse(row.first_seen))) / 600_000)
  );
}
export function verifyValueRow(row: ValueRow | null, originalOdds: number, now: number) {
  return (
    !!row &&
    Number.isFinite(originalOdds) &&
    row.odds === originalOdds &&
    row.edge_pct >= 2 &&
    row.reference_count >= 2 &&
    row.reference_spread <= 0.05 &&
    Date.parse(row.expires_at) > now &&
    Date.parse(row.verified_at) <= now &&
    now - Date.parse(row.verified_at) <= VALUE_QUOTE_MS &&
    Date.parse(row.event_date) >= now - IN_PLAY_WINDOW_MS
  );
}
