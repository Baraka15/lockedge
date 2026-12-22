/**
 * Server-side notification service. Telegram via raw Bot API.
 * No-op silently if TELEGRAM_BOT_TOKEN is not set.
 * Always writes a row to public.notifications for the audit trail.
 */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { expiryNotice } from "./arb/long-term";
import { claimAlert } from "./phone/push.server";
import { valueAlertsAllowed } from "./phone/eligibility";

const DEFAULT_CHAT_ID = "7168775421";

export interface NotifyInput {
  kind: string;
  title?: string;
  body?: string;
  payload?: Record<string, unknown>;
  chatId?: string;
  expiresAt?: string;
}

/** Explicitly opted-in value estimates, never mislabelled as sure bets. */
export async function notifyValueSubscribers(edge: number, title: string, body: string, expiresAt: string, key: string) {
  let cursor: string | undefined;
  while (Date.parse(expiresAt)>Date.now()) {
  let query = (supabaseAdmin as any).from('user_alert_settings')
    .select('user_id,telegram_bot_token,telegram_chat_id,min_value_edge')
    .eq('enabled',true).eq('value_enabled',true)
    .not('telegram_bot_token','is',null).not('telegram_chat_id','is',null).order('user_id').limit(100);
  if (cursor) query=query.gt('user_id',cursor);
  const {data,error}=await query;
  if (error) return;
  if (!data?.length) return;
  cursor=data[data.length-1].user_id;
  const recipients = (data ?? []).filter((s: any) => valueAlertsAllowed(edge, true, Number(s.min_value_edge ?? 3)));
  for (let i=0; i<recipients.length; i+=6) await Promise.allSettled(recipients.slice(i,i+6).map(async (s: any) => {
    if (Date.parse(expiresAt)<=Date.now() || !await claimAlert(JSON.stringify(['telegram-value',s.user_id,key]))) return;
    try {
      const res = await fetch(`https://api.telegram.org/bot${s.telegram_bot_token}/sendMessage`, {
        method:'POST', headers:{'Content-Type':'application/json'}, signal:AbortSignal.timeout(8000),
        body:JSON.stringify({chat_id:s.telegram_chat_id,text:`${title}\n${body}\n\n${expiryNotice(expiresAt,Date.now())}`,disable_web_page_preview:true}),
      });
      await (supabaseAdmin as any).from('user_alert_settings').update(res.ok ? {last_sent_at:new Date().toISOString(),last_error:null} : {last_error:`Value alert delivery failed (${res.status})`}).eq('user_id',s.user_id);
    } catch { console.error('[notify] value delivery unavailable'); await (supabaseAdmin as any).from('user_alert_settings').update({last_error:'Value alert delivery could not reach Telegram.'}).eq('user_id',s.user_id); }
  }));
  }
}

export async function notify({ kind, title, body, payload = {}, chatId, expiresAt }: NotifyInput) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const target = chatId || process.env.TELEGRAM_CHAT_ID || DEFAULT_CHAT_ID;
  const timedBody = expiresAt ? `${body ?? ""}\n\n${expiryNotice(expiresAt, Date.now())}` : body;
  const text = `*${title ?? kind}*\n${timedBody ?? ""}`.trim();

  let status: "sent" | "failed" | "skipped" = "skipped";
  let error: string | null = null;

  if (!token) {
    error = "TELEGRAM_BOT_TOKEN not set";
  } else {
    try {
      const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: target, text, parse_mode: "Markdown" }),
      });
      if (!res.ok) {
        status = "failed";
        error = `HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`;
      } else {
        status = "sent";
      }
    } catch (e) {
      status = "failed";
      error = e instanceof Error ? e.message : String(e);
    }
  }

  try {
    await supabaseAdmin.from("notifications").insert({
      channel: "telegram",
      kind,
      title: title ?? kind,
      body: timedBody ?? null,
      payload: payload as never,
      status,
      error,
      sent_at: status === "sent" ? new Date().toISOString() : null,
    });
  } catch (e) {
    console.error("[notify] audit log failed", e);
  }
}

/**
 * Fan a sure-bet alert out to every user who connected their own Telegram bot.
 * Each user's bot token is used only to message that user's chat.
 */
export async function notifySubscribers(edgePct: number, title: string, body: string, expiresAt?: string) {
  const { data, error } = await (supabaseAdmin as any)
    .from("user_alert_settings")
    .select("user_id, telegram_bot_token, telegram_chat_id, min_edge_pct")
    .eq("enabled", true)
    .not("telegram_bot_token", "is", null)
    .not("telegram_chat_id", "is", null);
  if (error) { console.error("[notify] subscribers load failed", error); return; }
  const subscribers = (data ?? []).filter((s: any) => edgePct >= Number(s.min_edge_pct ?? 0));
  for (let offset = 0; offset < subscribers.length; offset += 6) {
  await Promise.allSettled(
    subscribers.slice(offset, offset + 6)
      .map(async (s: any) => {
        if (expiresAt && Date.parse(expiresAt) <= Date.now()) return;
        const timedBody = expiresAt ? `${body}\n\n${expiryNotice(expiresAt, Date.now())}` : body;
        const text = `*${title}*\n${timedBody}`.trim();
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), 8000);
        try {
          const res = await fetch(`https://api.telegram.org/bot${s.telegram_bot_token}/sendMessage`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ chat_id: s.telegram_chat_id, text, parse_mode: "Markdown", disable_web_page_preview: true }),
            signal: ctrl.signal,
          });
          const ok = res.ok;
          await (supabaseAdmin as any).from("user_alert_settings").update({
            last_sent_at: ok ? new Date().toISOString() : undefined,
            last_error: ok ? null : `HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`,
          }).eq("user_id", s.user_id);
        } catch (e) {
          console.error("[notify] subscriber send failed", s.user_id, e);
        } finally { clearTimeout(t); }
      }),
  );
  }
}