import { describe, it, expect } from "bun:test";
import { findValueQuotes, verifyValueRow, type ValueRow } from "../../src/lib/value/model";
import type { NormalizedOdds } from "../../src/lib/odds/types";
const now = Date.parse("2026-12-21T10:00:00Z");
function quote(bookmaker: string, home = 2, draw = 3.5, away = 4): NormalizedOdds {
  return {
    eventKey: "game",
    bookmaker,
    sport: "soccer",
    homeTeam: "alpha",
    awayTeam: "beta",
    eventDate: new Date(now + 7_200_000).toISOString(),
    marketType: "h2h",
    outcomes: [
      { name: "alpha", price: home },
      { name: "draw", price: draw },
      { name: "beta", price: away },
    ],
    fetchedAt: now,
  };
}
const scan = (quotes: NormalizedOdds[]) => findValueQuotes(new Map([["game::h2h", quotes]]), now);
describe("conservative value estimates", () => {
  it("removes reference margins and leaves target bookmaker out", () => {
    const q = scan([quote("betpawa", 2.25), quote("betika"), quote("22bet")]).find(
      (q) => q.bookmaker === "betpawa" && q.selection === "alpha",
    )!;
    expect(q).toBeDefined();
    expect(q.fair_probability).toBeCloseTo(1 / 2 / (1 / 2 + 1 / 3.5 + 1 / 4), 10);
    expect(q.edge_pct).toBeCloseTo((2.25 * q.fair_probability - 1) * 100, 10);
    expect(q.reference_count).toBe(2);
  });
  it("requires at least two other independent reference bookmakers", () => {
    expect(scan([quote("betpawa", 2.25), quote("betika")])).toHaveLength(0);
    expect(scan([quote("betpawa", 2.25), quote("betika"), quote("betika")])).toHaveLength(0);
  });
  it("excludes stale, future-dated, old events and disabled source quotes", () => {
    for (const change of [
      { fetchedAt: now - 30_001 },
      { fetchedAt: now + 1 },
      { eventDate: new Date(now - 7_200_001).toISOString() },
      { bookmaker: "sportybet" },
    ])
      expect(
        scan([{ ...quote("betpawa", 2.25), ...change }, quote("betika"), quote("22bet")]),
      ).toHaveLength(0);
  });
  it("rejects incomplete soccer and mismatched lines", () => {
    const q = quote("betpawa", 2.25);
    q.outcomes = q.outcomes.filter((o) => o.name !== "draw");
    expect(scan([q, quote("betika"), quote("22bet")])).toHaveLength(0);
    expect(
      scan([{ ...quote("betpawa", 2.25), marketType: "totals" }, quote("betika"), quote("22bet")]),
    ).toHaveLength(0);
  });
  it("rejects implausible high-return outliers and reference disagreement", () => {
    expect(scan([quote("betpawa", 10), quote("betika"), quote("22bet")])).toHaveLength(0);
    expect(scan([quote("betpawa", 2.25), quote("betika"), quote("22bet", 3, 3, 3)])).toHaveLength(
      0,
    );
  });
  it("finds imminent and in-play value estimates on the first fresh scan", () => {
    for (const offset of [10_000, -60_000]) {
      const quotes = [quote("betpawa", 2.25), quote("betika"), quote("22bet")]
        .map(q => ({ ...q, eventDate: new Date(now + offset).toISOString() }));
      expect(scan(quotes).some(q => q.bookmaker === "betpawa")).toBe(true);
    }
  });
  it("changes observation signature when target or reference odds change", () => {
    const before = scan([quote("betpawa", 2.25), quote("betika"), quote("22bet")])[0]!;
    const after = scan([quote("betpawa", 2.26), quote("betika"), quote("22bet")])[0]!;
    expect(before.signature).not.toBe(after.signature);
  });
  it("blocks manual opening when odds move or quote expires", () => {
    const q = scan([quote("betpawa", 2.25), quote("betika"), quote("22bet")])[0]!;
    const row: ValueRow = {
      ...q,
      first_seen: new Date(now).toISOString(),
      verified_at: new Date(now).toISOString(),
      expires_at: new Date(now + 30_000).toISOString(),
    };
    expect(verifyValueRow(row, row.odds, now)).toBe(true);
    expect(verifyValueRow(row, row.odds + 0.01, now)).toBe(false);
    expect(verifyValueRow(row, row.odds, now + 30_000)).toBe(false);
    expect(verifyValueRow(null, row.odds, now)).toBe(false);
  });
});
