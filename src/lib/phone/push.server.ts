import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { valueAlertsAllowed } from "./eligibility";
export interface PushAlert {
  kind: "sure" | "value";
  key: string;
  title: string;
  body: string;
  edge: number;
  expiresAt: string;
}
export async function claimAlert(key: string) {
  const { data, error } = await (supabaseAdmin as any).rpc("claim_opportunity_alert", {
    delivery_key: key,
  });
  return !error && data === true;
}
export async function sendOpportunityPush(alert: PushAlert) {
  const apiKey = process.env["LOVABLE_API_KEY"];
  const connection = process.env["FIREBASE_MESSAGING_API_KEY"];
  if (!apiKey || !connection || Date.parse(alert.expiresAt) <= Date.now()) return;
  let cursor: string | undefined;
  while (Date.parse(alert.expiresAt) > Date.now()) {
    let query = (supabaseAdmin as any)
      .from("phone_alert_devices")
      .select("token,user_id,value_enabled,min_value_edge")
      .eq("enabled", true)
      .order("token")
      .limit(100);
    if (cursor) query = query.gt("token", cursor);
    const { data, error } = await query;
    if (error) {
      console.error("[push] devices unavailable", error.code);
      return;
    }
    if (!data?.length) return;
    cursor = data[data.length - 1].token;
    const devices = (data ?? []).filter(
      (d: any) =>
        alert.kind === "sure" || valueAlertsAllowed(alert.edge, d.value_enabled, Number(d.min_value_edge)),
    );
    for (let i = 0; i < devices.length; i += 6)
      await Promise.allSettled(
        devices.slice(i, i + 6).map(async (d: any) => {
          if (
            Date.parse(alert.expiresAt) <= Date.now() ||
            !(await claimAlert(JSON.stringify(["push", d.token, alert.kind, alert.key])))
          )
            return;
          const remaining = Math.floor((Date.parse(alert.expiresAt) - Date.now()) / 1000);
          if (remaining <= 0) return;
          try {
            const res = await fetch(
              "https://connector-gateway.lovable.dev/firebase_messaging/v1/projects/_/messages:send",
              {
                method: "POST",
                headers: {
                  Authorization: `Bearer ${apiKey}`,
                  "X-Connection-Api-Key": connection,
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({
                  message: {
                    token: d.token,
                    notification: {
                      title: alert.title,
                      body: `${alert.body}\nEstimated quote expiry: ${remaining}s. Odds may change sooner.`,
                    },
                    data: { path: "/dashboard", kind: alert.kind },
                    webpush: { headers: { TTL: String(remaining), Urgency: "high" } },
                  },
                }),
                signal: AbortSignal.timeout(8000),
              },
            );
            if (!res.ok) {
              const text = await res.text();
              console.error(`[push] provider failed [${res.status}]: ${text}`);
              if (
                text.includes("UNREGISTERED") ||
                (res.status === 400 && text.includes("INVALID_ARGUMENT"))
              )
                await (supabaseAdmin as any)
                  .from("phone_alert_devices")
                  .delete()
                  .eq("token", d.token);
              else
                await (supabaseAdmin as any)
                  .from("phone_alert_devices")
                  .update({ last_error: `Push delivery failed (${res.status})` })
                  .eq("token", d.token);
            } else
              await (supabaseAdmin as any)
                .from("phone_alert_devices")
                .update({ last_error: null })
                .eq("token", d.token);
          } catch {
            console.error("[push] request unavailable");
            await (supabaseAdmin as any)
              .from("phone_alert_devices")
              .update({ last_error: "Phone delivery could not reach the messaging service." })
              .eq("token", d.token);
          }
        }),
      );
  }
}
