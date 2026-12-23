import type { ArbOpportunity, NormalizedOdds } from "../odds/types";

export const MAX_OBSERVATION_GAP_MS = 30 * 1000;
export const IN_PLAY_WINDOW_MS = 120 * 60 * 1000;

export function isEligibleQuote(quote: NormalizedOdds, now: number): boolean {
  const kickoff = Date.parse(quote.eventDate);
  return Number.isFinite(kickoff) && kickoff >= now - IN_PLAY_WINDOW_MS &&
    Number.isFinite(quote.fetchedAt) && quote.fetchedAt <= now && now - quote.fetchedAt <= MAX_OBSERVATION_GAP_MS;
}

type Candidate = Pick<ArbOpportunity, "tier" | "outcomes" | "dedupKey">;
export function stabilityCandidate(arb: Candidate, group: NormalizedOdds[], now: number) {
  if (arb.tier !== "sure" || !group.length || !group.every(q => isEligibleQuote(q, now))) return null;
  const selected = arb.outcomes.map(leg => group.find(q => q.bookmaker === leg.bookmaker &&
    q.outcomes.some(o => o.name === leg.name && o.price === leg.odds)));
  if (selected.some(q => !q)) return null;
  const quoteAt = Math.min(...selected.map(q => q?.fetchedAt ?? 0));
  const signature = JSON.stringify([...arb.outcomes].sort((a, b) => a.name.localeCompare(b.name))
    .map(o => [o.name, o.bookmaker, o.odds]));
  return { dedup_key: arb.dedupKey, signature, quote_at: new Date(quoteAt).toISOString() };
}

export function expiryNotice(expiresAt: string, now: number): string {
  const expiry = Date.parse(expiresAt);
  const seconds = Number.isFinite(expiry) ? Math.max(0, Math.floor((expiry - now) / 1000)) : 0;
  return `Estimated quote expiration: ${seconds} seconds remaining at send time.\nOdds may change sooner; revalidate before placing.`;
}