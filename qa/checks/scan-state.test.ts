import { describe, expect, test } from "bun:test";
import { needsScan, requireSuccessfulScan } from "../../src/lib/arb/scan-state";
const now = Date.parse("2026-12-23T06:00:00Z");
describe("live scan recovery", () => {
  test("starts a scan when the engine has no history", () => {
    expect(needsScan(null, now)).toBe(true);
  });
  test("recovers a stale engine without duplicating recent scheduler scans", () => {
    expect(needsScan(new Date(now - 20_000).toISOString(), now)).toBe(true);
    expect(needsScan(new Date(now - 19_999).toISOString(), now)).toBe(false);
  });
  test("does not call a failed scan successful", () => {
    expect(() => requireSuccessfulScan({ ok: false, error: "No live odds sources" })).toThrow("No live odds sources");
    expect(() => requireSuccessfulScan({ ok: true, error: "Storage failed" })).toThrow("Storage failed");
    expect(() => requireSuccessfulScan({ ok: true })).not.toThrow();
  });
});