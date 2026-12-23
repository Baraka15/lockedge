import { describe, expect, test } from "bun:test";
import { expiryNotice, isEligibleQuote, stabilityCandidate, MAX_OBSERVATION_GAP_MS } from "../../src/lib/arb/long-term";
import type { NormalizedOdds } from "../../src/lib/odds/types";

const now = Date.parse("2026-10-17T02:45:00Z");
const q: NormalizedOdds = { bookmaker: "betpawa", eventKey: "match", sport: "football", homeTeam: "A", awayTeam: "B", marketType: "h2h", eventDate: new Date(now + 3600000).toISOString(), fetchedAt: now, outcomes: [{ name: "A", price: 2.1 }] };
describe("immediate scan rules", () => {
  test("keeps a 30-second quote freshness guard without a stability wait", () => {
    expect(MAX_OBSERVATION_GAP_MS).toBe(30000);
  });
  test("accepts imminent and in-play fixtures without an hour lead", () => {
    expect(isEligibleQuote(q, now)).toBe(true);
    expect(isEligibleQuote({ ...q, eventDate: new Date(now + 10_000).toISOString() }, now)).toBe(true);
    expect(isEligibleQuote({ ...q, eventDate: new Date(now - 60_000).toISOString() }, now)).toBe(true);
    expect(isEligibleQuote({ ...q, eventDate: new Date(now - 7_200_001).toISOString() }, now)).toBe(false);
  });
  test("rejects stale and future-dated quotes", () => {
    expect(isEligibleQuote({ ...q, fetchedAt: now - 30001 }, now)).toBe(false);
    expect(isEligibleQuote({ ...q, fetchedAt: now + 1 }, now)).toBe(false);
  });
  test("qualifies sure bets on their first fresh observation", () => {
    const arb = { tier: "sure" as const, dedupKey: "match", outcomes: [{ name: "A", bookmaker: "betpawa", odds: 2.1, stake: 50 }] };
    const initial = stabilityCandidate(arb, [q], now);
    expect(initial?.quote_at).toBe(new Date(now).toISOString());
    expect(stabilityCandidate({ ...arb, tier: "value" }, [q], now)).toBeNull();
    const moved = stabilityCandidate({ ...arb, outcomes: [{ ...arb.outcomes[0], odds: 2.2 }] }, [{ ...q, outcomes: [{ name: "A", price: 2.2 }] }], now);
    expect(moved?.signature).not.toBe(initial?.signature);
  });
  test("Telegram expiry seconds reflect send time and clamp expired quotes", () => {
    expect(expiryNotice(new Date(now + 90000).toISOString(), now + 7000)).toContain("83 seconds remaining");
    expect(expiryNotice(new Date(now - 1000).toISOString(), now)).toContain("0 seconds remaining");
  });
});