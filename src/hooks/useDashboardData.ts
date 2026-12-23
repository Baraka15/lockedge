import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { fetchJson } from "@/lib/net";
import { needsScan, requireSuccessfulScan } from "@/lib/arb/scan-state";
import { IN_PLAY_WINDOW_MS } from "@/lib/arb/long-term";

export async function triggerAuthenticatedScan() {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  const token = data.session?.access_token;
  if (!token) throw new Error("Sign in again to run a scan.");
  const result = await fetchJson<{ ok: boolean; error?: string }>("/api/public/poll", {
    timeoutMs: 90_000, cache: "no-store", headers: { Authorization: `Bearer ${token}` },
  });
  requireSuccessfulScan(result);
}

/** Read through the same authenticated client as login, without server-role credentials. */
export function useDashboardData(now: number) {
  const cache = useQueryClient();
  const statusQuery = useQuery({
    queryKey: ["engine-status"],
    queryFn: async () => {
      const { data, error } = await supabase.from("engine_runs")
        .select("ran_at, error").order("ran_at", { ascending: false }).limit(1).maybeSingle();
      if (error) throw error;
      return { lastPollAt: data?.ran_at ?? null, error: data?.error ?? null };
    },
    refetchInterval: 3000, retry: 1,
  });
  const liveEventsQuery = useQuery({
    queryKey: ["live-events"],
    queryFn: async () => {
      const at = Date.now();
      const { data, error } = await supabase.from("live_events")
        .select("event_key, sport, event_name, event_date, market_type, bookmaker_count, outcomes, updated_at")
        .gte("event_date", new Date(at - IN_PLAY_WINDOW_MS).toISOString())
        .gt("updated_at", new Date(at - 90_000).toISOString())
        .order("event_date").order("event_key").limit(200);
      if (error) throw error;
      return { events: data ?? [] };
    },
    refetchInterval: 3000, retry: 1,
  });
  const settlementQuery = useQuery({
    queryKey: ["settlement"],
    queryFn: async () => {
      const { data, error } = await supabase.from("arbs")
        .select("id, event_name, market_type, outcomes, total_arb_percent, required_total_stake, detected_at, expires_at, is_acknowledged")
        .or(`is_acknowledged.eq.true,expires_at.lt.${new Date().toISOString()}`)
        .order("detected_at", { ascending: false }).order("id").limit(100);
      if (error) throw error;
      return { arbs: data ?? [] };
    },
    refetchInterval: 15_000, retry: 1,
  });
  const scanQuery = useQuery({
    queryKey: ["browser-scan"],
    queryFn: async () => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return null;
      await triggerAuthenticatedScan();
      for (const key of ["engine-status", "live-events", "active-arbs", "value-quotes", "hourly-profit-metrics"])
        void cache.invalidateQueries({ queryKey: [key] });
      return true;
    },
    enabled: !!statusQuery.data && needsScan(statusQuery.data.lastPollAt, now),
    refetchInterval: 15_000, refetchOnWindowFocus: true, retry: false,
  });
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      if (!timer) timer = setTimeout(() => {
        timer = undefined;
        for (const key of ["engine-status", "live-events", "active-arbs", "value-quotes", "hourly-profit-metrics"])
          void cache.invalidateQueries({ queryKey: [key] });
      }, 300);
    };
    const channel = supabase.channel(`dashboard-runs-${crypto.randomUUID()}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "engine_runs" }, refresh)
      .subscribe(status => { if (status === "SUBSCRIBED") refresh(); });
    return () => { if (timer) clearTimeout(timer); void supabase.removeChannel(channel); };
  }, [cache]);
  return { statusQuery, liveEventsQuery, settlementQuery, scanQuery };
}