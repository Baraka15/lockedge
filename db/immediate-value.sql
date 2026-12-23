-- Existing deployments: apply after value-phone.sql. Removes waiting periods, preserves atomic freshness and service-only access.
CREATE OR REPLACE FUNCTION public.persist_value_scan(candidates jsonb, scan_at timestamptz)
RETURNS SETOF public.value_opportunities LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(71826018);
 IF EXISTS (SELECT 1 FROM public.value_scan_state WHERE observed_at >= scan_at) THEN RETURN; END IF;
 INSERT INTO public.value_scan_state VALUES (true, scan_at) ON CONFLICT (id) DO UPDATE SET observed_at = EXCLUDED.observed_at;
 DELETE FROM public.value_observations s WHERE NOT EXISTS (SELECT 1 FROM jsonb_to_recordset(candidates) c(dedup_key text) WHERE c.dedup_key = s.dedup_key);
 INSERT INTO public.value_observations AS s (dedup_key,signature,first_seen,last_seen,quote_at)
 SELECT c.dedup_key,c.signature,scan_at,scan_at,c.quote_at FROM jsonb_to_recordset(candidates) c(dedup_key text,signature text,quote_at timestamptz)
 WHERE c.quote_at <= scan_at AND c.quote_at >= scan_at - interval '30 seconds'
 ON CONFLICT (dedup_key) DO UPDATE SET
 first_seen = CASE WHEN EXCLUDED.last_seen - s.last_seen <= interval '30 seconds' THEN s.first_seen ELSE EXCLUDED.first_seen END,
 last_seen = EXCLUDED.last_seen,
 quote_at = GREATEST(s.quote_at,EXCLUDED.quote_at), signature = EXCLUDED.signature;
 UPDATE public.value_opportunities v SET expires_at = scan_at WHERE expires_at > scan_at AND NOT EXISTS
 (SELECT 1 FROM public.value_observations s WHERE s.dedup_key=v.dedup_key AND s.last_seen=scan_at);
 RETURN QUERY INSERT INTO public.value_opportunities AS v
 SELECT c.dedup_key,c.signature,c.event_name,c.event_date,c.market_type,c.selection,c.bookmaker,c.odds,c.fair_probability,c.edge_pct,c.reference_count,c.reference_spread,s.first_seen,c.quote_at,c.quote_at+interval '30 seconds'
 FROM jsonb_to_recordset(candidates) c(dedup_key text,signature text,quote_at timestamptz,event_name text,event_date timestamptz,market_type text,selection text,bookmaker text,odds double precision,fair_probability double precision,edge_pct double precision,reference_count integer,reference_spread double precision)
 JOIN public.value_observations s ON s.dedup_key=c.dedup_key
 WHERE s.last_seen=scan_at
 ON CONFLICT (dedup_key) DO UPDATE SET signature=EXCLUDED.signature,odds=EXCLUDED.odds,fair_probability=EXCLUDED.fair_probability,edge_pct=EXCLUDED.edge_pct,reference_count=EXCLUDED.reference_count,reference_spread=EXCLUDED.reference_spread,first_seen=EXCLUDED.first_seen,verified_at=EXCLUDED.verified_at,expires_at=EXCLUDED.expires_at
 RETURNING v.*;
 DELETE FROM public.value_opportunities WHERE expires_at < scan_at-interval '1 day';
END; $$;
REVOKE ALL ON FUNCTION public.persist_value_scan(jsonb,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.persist_value_scan(jsonb,timestamptz) TO service_role;
