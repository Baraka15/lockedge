import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Activity, AlertTriangle, Lock, LogOut, RefreshCw, Shield, Zap } from "lucide-react";
import { describeNetworkError, fetchJson } from "@/lib/net";
import { Button } from "@/components/ui/button";
import { ArbCard } from "@/components/ArbCard";
import { ProfitGapTracker } from "@/components/ProfitGapTracker";
import { AccountSafetyPanel } from "@/components/AccountSafetyPanel";
import { PinSettingsCard } from "@/components/PinSettingsCard";
import { ExecutionLog } from "@/components/ExecutionLog";
import { ValueFeed } from "@/components/ValueFeed";
import { useLiveArbs } from "@/hooks/useLiveArbs";
import { useHourlyMetrics } from "@/hooks/useHourlyMetrics";
import { countdownLabel, secondsUntil } from "@/lib/arb/live-metrics";
import { supabase } from "@/integrations/supabase/client";
import { isPinEnabled, lockNow } from "@/lib/pin-lock";

export const Route = createFileRoute("/_protected/dashboard")({
  head: () => ({ meta: [
    { title: "LockEdge — Live Arbs & Hourly Profit" },
    { name: "description", content: "Live arbitrage quote countdowns, rolling potential profit and recorded settlement results for manual betting." },
    { property: "og:title", content: "LockEdge — Live Arbs & Hourly Profit" },
    { property: "og:description", content: "Track live arbitrage quotes and distinguish potential returns from recorded profits." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: Dashboard,
});

interface EngineStatus {
  running: boolean;
  lastPollAt: string | null;
  arbsDetectedTotal: number;
}
interface LiveEventOutcome {
  name: string;
  bestPrice: number;
  bookmaker: string;
  bookmakerCount: number;
}
interface LiveEvent {
  event_key: string;
  sport: string;
  event_name: string;
  event_date: string;
  market_type: string;
  bookmaker_count: number;
  outcomes: LiveEventOutcome[];
  updated_at: string;
}

interface SettlementArb {
  id: string;
  event_name: string;
  market_type: string;
  total_arb_percent: number;
  required_total_stake: number;
  detected_at: string;
  expires_at: string;
  is_acknowledged: boolean;
  outcomes: { name: string; odds: number; bookmaker: string; stake: number }[];
}

function Dashboard() {
  const { arbs, acknowledgeArb, now, error: arbError, isPending: arbsPending, refetch: refreshArbs } = useLiveArbs();
  const hourly = useHourlyMetrics(now);
  const sureArbs = arbs.filter((a) => a.tier === "sure");
  const nextExpiry = sureArbs.length ? Math.min(...sureArbs.map((a) => secondsUntil(a.expiresAt, now))) : null;
  const [scanning, setScanning] = useState(false);
  const navigate = useNavigate();

  // First sign-in: send the user to the Telegram alert setup.
  useEffect(() => {
    (supabase as unknown as { from: (t: string) => any })
      .from("user_alert_settings").select("user_id").maybeSingle()
      .then(({ data, error }: any) => {
        if (!error && !data && !sessionStorage.getItem("setup_skipped")) {
          sessionStorage.setItem("setup_skipped", "1");
          navigate({ to: "/setup" });
        }
      });
  }, [navigate]);

  const statusQuery = useQuery<EngineStatus>({
    queryKey: ["engine-status"],
    queryFn: () => fetchJson<EngineStatus>("/api/engine-status"),
    refetchInterval: 5000,
    retry: 1,
  });

  const liveEventsQuery = useQuery<{ ok: boolean; events: LiveEvent[] }>({
    queryKey: ["live-events"],
    queryFn: () => fetchJson<{ ok: boolean; events: LiveEvent[] }>("/api/live-events"),
    refetchInterval: 5000,
    retry: 1,
  });
  const liveEvents = liveEventsQuery.data?.events ?? [];

  const settlementQuery = useQuery<{ ok: boolean; arbs: SettlementArb[] }>({
    queryKey: ["settlement"],
    queryFn: () => fetchJson<{ ok: boolean; arbs: SettlementArb[] }>("/api/settlement"),
    refetchInterval: 15000,
    retry: 1,
  });
  const settlementArbs = settlementQuery.data?.arbs ?? [];

  const connectionError = [arbError, hourly.error, statusQuery.error, liveEventsQuery.error, settlementQuery.error]
    .filter(Boolean)
    .map((e) => describeNetworkError(e))[0];

  const runNow = async () => {
    setScanning(true);
    try {
      // A full multi-bookmaker scan can take up to a minute.
      const { data: sess } = await supabase.auth.getSession();
      const token = sess.session?.access_token;
      await fetchJson<{ ok: boolean }>("/api/public/poll", {
        timeoutMs: 90_000,
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      toast.success("Scan complete");
    } catch (err) {
      toast.error(`Scan failed: ${describeNetworkError(err)}`);
    } finally {
      setScanning(false);
      statusQuery.refetch();
      hourly.refetch();
      refreshArbs();
      liveEventsQuery.refetch();
    }
  };

  const signOut = async () => {
    try {
      await supabase.auth.signOut();
    } catch (err) {
      toast.error(describeNetworkError(err));
    } finally {
      window.location.href = "/login";
    }
  };

  const lockScreen = () => {
    lockNow();
    window.location.href = "/login";
  };

  const lastPollSeconds = statusQuery.data?.lastPollAt
    ? Math.max(0, Math.round((now - new Date(statusQuery.data.lastPollAt).getTime()) / 1000))
    : null;

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-10 border-b border-border bg-background/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3">
          <div className="flex items-center gap-2">
            <Zap className="h-5 w-5 text-emerald-500" />
            <h1 className="text-lg font-semibold text-foreground">Sure Bets</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link to="/setup">Phone & Telegram alerts</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link to="/agent">
                <Shield className="h-4 w-4" />
                Agent
              </Link>
            </Button>
            <Button variant="outline" size="sm" onClick={runNow} disabled={scanning}>
              <RefreshCw className={`h-4 w-4 ${scanning ? "animate-spin" : ""}`} />
              {scanning ? "Scanning..." : "Scan now"}
            </Button>
            {isPinEnabled() && (
              <Button variant="outline" size="sm" onClick={lockScreen}>
                <Lock className="h-4 w-4" />
                Lock
              </Button>
            )}
            <Button variant="ghost" size="sm" onClick={signOut}>
              <LogOut className="h-4 w-4" />
              Sign out
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6">
        {connectionError && (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{connectionError} Live figures below may be out of date.</span>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile
            label="Engine"
            value={statusQuery.data?.running ? "Running" : "Idle"}
            tone={statusQuery.data?.running ? "ok" : "warn"}
            icon={<Activity className="h-4 w-4" />}
          />
          <StatTile
            label="Last poll"
            value={lastPollSeconds !== null ? `${lastPollSeconds}s ago` : "—"}
          />
          <StatTile
            label="Unique quotes (1h)"
            value={hourly.data ? String(hourly.metrics.count) : "—"}
          />
          <StatTile
            label="Potential profit (1h)"
            value={
              hourly.data
                ? `+${hourly.metrics.potential.toFixed(2)}`
                : "—"
            }
            tone="ok"
          />
        </div>

        <section className="mt-6 border-y border-border py-5">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-base font-semibold">Hourly profit</h2>
            <span className="text-xs text-muted-foreground">{hourly.error ? "Update unavailable" : hourly.dataUpdatedAt ? `Updated ${Math.max(0, Math.floor((now - hourly.dataUpdatedAt) / 1000))}s ago` : "Loading…"}</span>
          </div>
          <div className="mb-4 flex flex-wrap gap-x-8 gap-y-2 text-sm">
            <span>Recorded settlements (1h) <strong className="ml-2 tabular-nums text-success">{hourly.data && hourly.canReadSettlements ? `${hourly.metrics.realised >= 0 ? "+" : ""}${hourly.metrics.realised.toFixed(2)}` : "Not available"}</strong></span>
            <span className="text-muted-foreground">Latest unique sure-bet quotes · not earnings</span>
          </div>
          <div className="grid grid-cols-2 divide-border gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {hourly.metrics.buckets.map((bucket) => (
              <div key={bucket.at} className="border-l-2 border-success/40 pl-3">
                <div className="text-xs text-muted-foreground">{new Date(bucket.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}{bucket.at <= now && now < bucket.at + 3_600_000 ? " · now" : ""}</div>
                <div className="mt-1 font-semibold tabular-nums text-success">{hourly.data ? `+${bucket.potential.toFixed(2)}` : "—"}</div>
                <div className="text-[11px] text-muted-foreground">Potential · {bucket.count} quotes</div>
                <div className="mt-1 text-xs tabular-nums">Settled {hourly.data && hourly.canReadSettlements ? `${bucket.realised >= 0 ? "+" : ""}${bucket.realised.toFixed(2)}` : "—"}</div>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-6 space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-base font-semibold">Live opportunities <span className="ml-2 text-success">{sureArbs.length}</span></h2>
            <span className="text-xs tabular-nums text-muted-foreground">{nextExpiry === null ? "No active sure-bet quotes" : `Next quote expiry ${countdownLabel(nextExpiry)}`}</span>
          </div>
          {arbs.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border bg-card/50 py-16">
              <span className="relative flex h-3 w-3">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-3 w-3 rounded-full bg-emerald-500" />
              </span>
              <p className="text-sm text-muted-foreground">{arbsPending ? "Loading live quotes…" : arbError ? "Live quotes unavailable. Retrying…" : "No verified sure bets available right now."}</p>
            </div>
          ) : (
            arbs.map((arb) => <ArbCard key={arb.id} arb={arb} now={now} onAcknowledge={acknowledgeArb} />)
          )}
        </section>

        <ValueFeed now={now} />

        <section className="mt-10">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="text-base font-semibold text-foreground">Execution log</h2>
            <span className="text-xs text-muted-foreground">
              verification records — placement is manual
            </span>
          </div>
          <ExecutionLog />
        </section>

        <section className="mt-10">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="text-base font-semibold text-foreground">Live events</h2>
            <span className="text-xs text-muted-foreground">
              {liveEvents.length} match{liveEvents.length === 1 ? "" : "es"} scanned
            </span>
          </div>
          {liveEvents.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-card/50 py-10 text-center text-sm text-muted-foreground">
              No live events yet. Run a scan to populate the feed.
            </div>
          ) : (
            <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
              {liveEvents.map((ev) => (
                <LiveEventRow key={ev.event_key} ev={ev} />
              ))}
            </div>
          )}
        </section>

        <section className="mt-10">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="text-base font-semibold text-foreground">Settlement</h2>
            <span className="text-xs text-muted-foreground">
              {settlementArbs.length} record{settlementArbs.length === 1 ? "" : "s"}
            </span>
          </div>
          {settlementArbs.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-card/50 py-10 text-center text-sm text-muted-foreground">
              No acknowledged or expired arbs yet.
            </div>
          ) : (
            <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
              {settlementArbs.map((a) => (
                <SettlementRow key={a.id} a={a} />
              ))}
            </div>
          )}
        </section>

        <section className="mt-10">
          <h2 className="mb-3 text-base font-semibold text-foreground">Realised vs theoretical</h2>
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <ProfitGapTracker />
            </div>
            <AccountSafetyPanel />
          </div>
        </section>

        <section className="mt-10">
          <h2 className="mb-3 text-base font-semibold text-foreground">Access</h2>
          <PinSettingsCard />
        </section>
      </main>
    </div>
  );
}

function SettlementRow({ a }: { a: SettlementArb }) {
  const detected = new Date(a.detected_at);
  const status = a.is_acknowledged ? "Acknowledged" : "Expired";
  return (
    <div className="px-4 py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <div className="text-sm font-medium capitalize text-foreground">
            {a.event_name}
          </div>
          <div className="text-xs text-muted-foreground">
            {detected.toLocaleString()} · {a.market_type}
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
            +{(100 - Number(a.total_arb_percent)).toFixed(2)}%
          </span>
          <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
            {status}
          </span>
        </div>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {a.outcomes.map((o) => (
          <div
            key={`${o.name}-${o.bookmaker}`}
            className="rounded-md border border-border bg-background/40 px-2 py-1.5"
          >
            <div className="truncate text-xs capitalize text-muted-foreground">
              {o.name}
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-sm font-semibold tabular-nums text-foreground">
                {Number(o.odds).toFixed(2)}
              </span>
              <span className="truncate text-[10px] text-muted-foreground">
                {o.bookmaker}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function LiveEventRow({ ev }: { ev: LiveEvent }) {
  const when = new Date(ev.event_date);
  const whenLabel = when.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  // Implied book = sum(1/bestPrice). <1 means a guaranteed-profit arb exists.
  const impliedSum = ev.outcomes.reduce(
    (s, o) => (o.bestPrice > 0 ? s + 1 / o.bestPrice : s),
    0,
  );
  const hasArb = ev.outcomes.length >= 2 && ev.bookmaker_count >= 2 && ev.outcomes.every((o) => Number.isFinite(o.bestPrice) && o.bestPrice > 1) && impliedSum >= 0.88 && impliedSum < 1;
  const profitPct = hasArb ? (1 / impliedSum - 1) * 100 : 0;
  const marginPct = !hasArb && impliedSum > 0 ? (impliedSum - 1) * 100 : 0;
  return (
    <div className="px-4 py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <div className="text-sm font-medium capitalize text-foreground">
            {ev.event_name}
          </div>
          <div className="text-xs text-muted-foreground">
            {ev.sport.replace(/_/g, " ")} · {whenLabel} · {ev.bookmaker_count} bookmaker
            {ev.bookmaker_count === 1 ? "" : "s"}
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          {hasArb ? (
            <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
              Price edge +{profitPct.toFixed(2)}%
            </span>
          ) : (
            <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
              Margin {marginPct.toFixed(2)}%
            </span>
          )}
          <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
            {ev.market_type}
          </span>
        </div>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {ev.outcomes.map((o) => (
          <div
            key={o.name}
            className="rounded-md border border-border bg-background/40 px-2 py-1.5"
          >
            <div className="truncate text-xs capitalize text-muted-foreground">
              {o.name}
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-sm font-semibold tabular-nums text-foreground">
                {o.bestPrice.toFixed(2)}
              </span>
              <span className="truncate text-[10px] text-muted-foreground">
                {o.bookmaker}
              </span>
            </div>
          </div>
        ))}
      </div>
      {hasArb && (
        <div className="mt-2 text-[11px] text-emerald-600 dark:text-emerald-400">
          Implied book {(impliedSum * 100).toFixed(2)}% · awaiting full arb validation
        </div>
      )}
    </div>
  );
}

function StatTile({
  label,
  value,
  tone,
  icon,
}: {
  label: string;
  value: string;
  tone?: "ok" | "warn";
  icon?: React.ReactNode;
}) {
  const toneClass =
    tone === "ok"
      ? "text-emerald-600 dark:text-emerald-400"
      : tone === "warn"
        ? "text-amber-600 dark:text-amber-400"
        : "text-foreground";
  return (
    <div className="rounded-xl border border-border bg-card px-4 py-3">
      <div className="flex items-center gap-1.5 text-xs uppercase tracking-wide text-muted-foreground">
        {icon}
        {label}
      </div>
      <div className={`mt-1 text-xl font-semibold tabular-nums ${toneClass}`}>{value}</div>
    </div>
  );
}