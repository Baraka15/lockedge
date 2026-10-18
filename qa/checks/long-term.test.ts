import { describe, expect, test } from "bun:test";
import { expiryNotice, isLongTermQuote, stabilityCandidate, MIN_STABILITY_MS, MAX_OBSERVATION_GAP_MS } from "../../src/lib/arb/long-term";
import type { NormalizedOdds } from "../../src/lib/odds/types";

const now = Date.parse("2026-10-17T02:45:00Z");
const q: NormalizedOdds = { bookmaker: "betpawa", eventKey: "match", sport: "football", homeTeam: "A", awayTeam: "B", marketType: "h2h", eventDate: new Date(now + 3600000).toISOString(), fetchedAt: now, outcomes: [{ name: "A", price: 2.1 }] };
describe("long-term scan rules", () => {
  test("requires 60 seconds of stability with observation gaps no longer than 30 seconds", () => {
    expect(MIN_STABILITY_MS).toBe(60000);
    expect(MAX_OBSERVATION_GAP_MS).toBe(30000);
  });
  test("requires kickoff at least one hour away", () => {
    expect(isLongTermQuote(q, now)).toBe(true);
    expect(isLongTermQuote({ ...q, eventDate: new Date(now + 3599999).toISOString() }, now)).toBe(false);
  });
  test("rejects stale and future-dated quotes", () => {
    expect(isLongTermQuote({ ...q, fetchedAt: now - 30001 }, now)).toBe(false);
    expect(isLongTermQuote({ ...q, fetchedAt: now + 1 }, now)).toBe(false);
  });
  test("only observes sure bets and resets signature when winning prices move", () => {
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