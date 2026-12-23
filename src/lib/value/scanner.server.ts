import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { findValueQuotes, type ValueRow } from "./model";
import type { NormalizedOdds } from "../odds/types";
import { sendOpportunityPush } from "../phone/push.server";
import { notifyValueSubscribers } from "../notifications.server";

export async function scanValues(groups: Map<string, NormalizedOdds[]>, now: number) {
  const candidates = findValueQuotes(groups, now);
  const { data, error } = await (supabaseAdmin as any).rpc("persist_value_scan", {
    candidates,
    scan_at: new Date(now).toISOString(),
  });
  if (error) {
    console.error("[value] storage unavailable", error.code);
    return [];
  }
  return (data ?? []) as ValueRow[];
}
export async function alertValues(rows: ValueRow[]) {
  for (const row of rows) {
    const title = `VALUE ESTIMATE +${row.edge_pct.toFixed(1)}%`;
    const body = `${row.event_name}\n${row.selection} @ ${row.odds.toFixed(2)} — ${row.bookmaker}\nEstimated fair odds ${(1 / row.fair_probability).toFixed(2)} (${(row.fair_probability * 100).toFixed(1)}% market estimate). ${row.reference_count} independent reference books.\nDetected from fresh prices, without a waiting period. Not a sure bet; your stake can be lost. Place manually.`;
    await sendOpportunityPush({
      kind: "value",
      key: row.dedup_key,
      title,
      body,
      edge: row.edge_pct,
      expiresAt: row.expires_at,
    });
    await notifyValueSubscribers(row.edge_pct, title, body, row.expires_at, row.dedup_key);
  }
}
