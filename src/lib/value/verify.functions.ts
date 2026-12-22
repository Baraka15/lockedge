import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { verifyValueRow, type ValueRow } from "./model";
import { matchPageUrl } from "../arb/bookmaker-links";
export const verifyValue = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({ key: z.string().max(1000), odds: z.number().finite().gt(1) }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { data: row, error } = await (context.supabase as any)
      .from("value_opportunities")
      .select("*")
      .eq("dedup_key", data.key)
      .maybeSingle();
    if (error || !verifyValueRow(row as ValueRow | null, data.odds, Date.now()))
      return { ok: false, url: null, message: "VALUE INVALID — PRICE CHANGED OR QUOTE EXPIRED." };
    const url = matchPageUrl(row.bookmaker, row.event_name);
    return {
      ok: !!url,
      url,
      message: url
        ? "Latest scanned price verified. Confirm the price on the bookmaker site before placing manually."
        : "No supported official match-search link.",
    };
  });
