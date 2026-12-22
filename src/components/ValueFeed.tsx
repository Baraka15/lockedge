import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { type ValueRow, valueRank } from "@/lib/value/model";
import { verifyValue } from "@/lib/value/verify.functions";
import { Button } from "./ui/button";
import { useEffect, useState } from "react";
import { watchPhoneForeground } from "@/lib/phone/register";
export function ValueFeed({ now }: { now: number }) {
  const cache = useQueryClient();
  useEffect(() => {
    let stop: (() => void) | undefined;
    let ended = false;
    void watchPhoneForeground((fn) => {
      if (ended) fn();
      else stop = fn;
    }).catch(() => {});
    return () => {
      ended = true;
      stop?.();
    };
  }, []);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let connected = false;
    const refresh = () => {
      if (!timer)
        timer = setTimeout(() => {
          timer = undefined;
          void cache.invalidateQueries({ queryKey: ["value-quotes"] });
        }, 300);
    };
    const channel = supabase
      .channel("value-feed", { config: { private: true } })
      .on("broadcast", { event: "changed" }, refresh)
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          const state = cache.getQueryState(["value-quotes"]);
          if (
            connected ||
            ((!state?.fetchStatus || state.fetchStatus !== "fetching") &&
              Date.now() - (state?.dataUpdatedAt ?? 0) > 10_000)
          )
            refresh();
          connected = true;
        }
      });
    return () => {
      if (timer) clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [cache]);
  const query = useQuery({
    queryKey: ["value-quotes"],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("value_opportunities")
        .select("*")
        .gt("expires_at", new Date().toISOString())
        .order("edge_pct", { ascending: false })
        .order("dedup_key")
        .limit(100);
      if (error)
        throw new Error("Value feed unavailable. It may still need activation on this deployment.");
      return (data ?? []) as ValueRow[];
    },
    refetchInterval: 5000,
    retry: 1,
  });
  const rows = (query.data ?? [])
    .filter((r) => Date.parse(r.expires_at) > now)
    .sort((a, b) => valueRank(b, now) - valueRank(a, now));
  return (
    <section className="mt-8 space-y-3" aria-label="Value-bet finder">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold">
          Value-bet finder <span className="ml-2 text-primary">{rows.length}</span>
        </h2>
        <span className="text-xs text-muted-foreground">Fair-market estimates · not sure bets</span>
      </div>
      <p className="text-sm text-muted-foreground">
        Prices compared with at least two other bookmakers, with bookmaker margin removed. Exact
        reference prices must hold for two minutes. Ranked by estimated edge, agreement and observed
        duration. No guaranteed return or fixed placement window.
      </p>
      {query.error ? (
        <p role="alert" className="rounded-lg border border-destructive/40 p-4 text-sm">
          {query.error.message}
        </p>
      ) : !rows.length ? (
        <p className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          {query.isPending
            ? "Loading value estimates…"
            : "No qualified value bets right now. Thin or stale reference markets are excluded, not filled with invented opportunities."}
        </p>
      ) : (
        rows.map((r) => <ValueCard key={r.dedup_key} row={r} now={now} />)
      )}
    </section>
  );
}
function ValueCard({ row, now }: { row: ValueRow; now: number }) {
  const verify = useServerFn(verifyValue);
  const cache = useQueryClient();
  const [message, setMessage] = useState("");
  const [verifiedUrl, setVerifiedUrl] = useState<string | null>(null);
  useEffect(() => {
    setMessage("");
    setVerifiedUrl(null);
  }, [row.signature]);
  const mutation = useMutation({
    mutationFn: () => {
      setVerifiedUrl(null);
      return verify({ data: { key: row.dedup_key, odds: row.odds } });
    },
    onSuccess: (r) => {
      setMessage(r.message);
      setVerifiedUrl(r.ok ? r.url : null);
      void cache.invalidateQueries({ queryKey: ["value-quotes"] });
    },
    onError: () => setMessage("Verification unavailable. Do not rely on this quote."),
  });
  const seconds = Math.max(0, Math.floor((Date.parse(row.expires_at) - now) / 1000));
  return (
    <article className="space-y-3 rounded-xl border border-border bg-card p-4">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
        <div className="min-w-0">
          <h3 className="font-semibold capitalize">{row.event_name}</h3>
          <p className="text-xs text-muted-foreground">
            {row.market_type} · {row.bookmaker} · {row.selection}
          </p>
        </div>
        <strong className="text-primary tabular-nums">+{row.edge_pct.toFixed(2)}% EV</strong>
      </div>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-sm">
        <div>
          <dt className="text-xs text-muted-foreground">Bookmaker odds</dt>
          <dd>{row.odds.toFixed(2)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Estimated fair odds</dt>
          <dd>{(1 / row.fair_probability).toFixed(2)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Market probability</dt>
          <dd>{(row.fair_probability * 100).toFixed(1)}%</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Reference books</dt>
          <dd>{row.reference_count}</dd>
        </div>
      </dl>
      <p className="text-xs tabular-nums text-muted-foreground">
        Observed hold{" "}
        {Math.max(
          120,
          Math.floor((Date.parse(row.verified_at) - Date.parse(row.first_seen)) / 1000),
        )}
        s · Quote expiry estimate {seconds}s · reference disagreement{" "}
        {(row.reference_spread * 100).toFixed(1)} percentage points
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          disabled={mutation.isPending || seconds <= 0}
          onClick={() => mutation.mutate()}
        >
          {mutation.isPending ? "Checking…" : "Verify latest price"}
        </Button>
        {verifiedUrl && seconds > 0 && (
          <Button asChild>
            <a href={verifiedUrl} target="_blank" rel="noopener noreferrer">
              Open verified bookmaker search
            </a>
          </Button>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        Opens the official match-search page, not a bet slip. Verify the price there and place
        manually. You can lose your stake.
      </p>
      {message && (
        <p role="status" className="text-sm">
          {message}
        </p>
      )}
    </article>
  );
}
