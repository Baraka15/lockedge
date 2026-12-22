-- Additive schema for value estimates and private phone alert registration.
CREATE TABLE public.value_opportunities (
 dedup_key text PRIMARY KEY, signature text NOT NULL, event_name text NOT NULL,
 event_date timestamptz NOT NULL, market_type text NOT NULL, selection text NOT NULL,
 bookmaker text NOT NULL, odds double precision NOT NULL, fair_probability double precision NOT NULL,
 edge_pct double precision NOT NULL, reference_count integer NOT NULL,
 reference_spread double precision NOT NULL, first_seen timestamptz NOT NULL,
 verified_at timestamptz NOT NULL, expires_at timestamptz NOT NULL,
 CHECK (odds > 1 AND fair_probability > 0 AND fair_probability < 1)
);
GRANT SELECT ON public.value_opportunities TO authenticated;
GRANT ALL ON public.value_opportunities TO service_role;
REVOKE ALL ON public.value_opportunities FROM anon;
ALTER TABLE public.value_opportunities ENABLE ROW LEVEL SECURITY;
CREATE POLICY value_members_read ON public.value_opportunities FOR SELECT TO authenticated USING (true);
CREATE INDEX value_live_idx ON public.value_opportunities (expires_at, edge_pct DESC, dedup_key);
CREATE TABLE public.value_observations (
 dedup_key text PRIMARY KEY, signature text NOT NULL, first_seen timestamptz NOT NULL,
 last_seen timestamptz NOT NULL, quote_at timestamptz NOT NULL
);
CREATE TABLE public.value_scan_state (id boolean PRIMARY KEY DEFAULT true CHECK (id), observed_at timestamptz NOT NULL);
GRANT ALL ON public.value_observations, public.value_scan_state TO service_role;
REVOKE ALL ON public.value_observations, public.value_scan_state FROM PUBLIC, anon, authenticated;
ALTER TABLE public.value_observations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.value_scan_state ENABLE ROW LEVEL SECURITY;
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
 first_seen = CASE WHEN s.signature = EXCLUDED.signature AND EXCLUDED.last_seen - s.last_seen <= interval '30 seconds' THEN s.first_seen ELSE EXCLUDED.first_seen END,
 last_seen = CASE WHEN EXCLUDED.quote_at > s.quote_at THEN EXCLUDED.last_seen ELSE s.last_seen END,
 quote_at = GREATEST(s.quote_at,EXCLUDED.quote_at), signature = EXCLUDED.signature;
 UPDATE public.value_opportunities v SET expires_at = scan_at WHERE expires_at > scan_at AND NOT EXISTS
 (SELECT 1 FROM public.value_observations s WHERE s.dedup_key=v.dedup_key AND s.last_seen=scan_at AND s.last_seen-s.first_seen >= interval '120 seconds');
 RETURN QUERY INSERT INTO public.value_opportunities AS v
 SELECT c.dedup_key,c.signature,c.event_name,c.event_date,c.market_type,c.selection,c.bookmaker,c.odds,c.fair_probability,c.edge_pct,c.reference_count,c.reference_spread,s.first_seen,c.quote_at,LEAST(c.quote_at+interval '30 seconds',c.event_date)
 FROM jsonb_to_recordset(candidates) c(dedup_key text,signature text,quote_at timestamptz,event_name text,event_date timestamptz,market_type text,selection text,bookmaker text,odds double precision,fair_probability double precision,edge_pct double precision,reference_count integer,reference_spread double precision)
 JOIN public.value_observations s ON s.dedup_key=c.dedup_key
 WHERE s.last_seen=scan_at AND s.last_seen-s.first_seen >= interval '120 seconds'
 ON CONFLICT (dedup_key) DO UPDATE SET signature=EXCLUDED.signature,odds=EXCLUDED.odds,fair_probability=EXCLUDED.fair_probability,edge_pct=EXCLUDED.edge_pct,reference_count=EXCLUDED.reference_count,reference_spread=EXCLUDED.reference_spread,first_seen=EXCLUDED.first_seen,verified_at=EXCLUDED.verified_at,expires_at=EXCLUDED.expires_at
 RETURNING v.*;
 DELETE FROM public.value_opportunities WHERE expires_at < scan_at-interval '1 day';
END; $$;
REVOKE ALL ON FUNCTION public.persist_value_scan(jsonb,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.persist_value_scan(jsonb,timestamptz) TO service_role;
CREATE TABLE public.phone_alert_devices (
 token text PRIMARY KEY CHECK (length(token) BETWEEN 20 AND 4096), user_id uuid NOT NULL,
 enabled boolean NOT NULL DEFAULT true, value_enabled boolean NOT NULL DEFAULT false,
 min_value_edge double precision NOT NULL DEFAULT 3 CHECK (min_value_edge BETWEEN 2 AND 20),
 updated_at timestamptz NOT NULL DEFAULT now(), last_error text
);
GRANT SELECT,DELETE ON public.phone_alert_devices TO authenticated;
GRANT ALL ON public.phone_alert_devices TO service_role;
REVOKE ALL ON public.phone_alert_devices FROM anon;
ALTER TABLE public.phone_alert_devices ENABLE ROW LEVEL SECURITY;
CREATE POLICY phone_owner_read ON public.phone_alert_devices FOR SELECT TO authenticated USING (auth.uid()=user_id);
CREATE POLICY phone_owner_delete ON public.phone_alert_devices FOR DELETE TO authenticated USING (auth.uid()=user_id);
CREATE INDEX phone_owner_idx ON public.phone_alert_devices(user_id);
CREATE INDEX phone_enabled_idx ON public.phone_alert_devices(enabled) WHERE enabled;
ALTER TABLE public.user_alert_settings ADD COLUMN IF NOT EXISTS value_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE public.user_alert_settings ADD COLUMN IF NOT EXISTS min_value_edge double precision NOT NULL DEFAULT 3;
CREATE TABLE public.alert_delivery_claims (delivery_key text PRIMARY KEY, claimed_at timestamptz NOT NULL);
GRANT ALL ON public.alert_delivery_claims TO service_role;
REVOKE ALL ON public.alert_delivery_claims FROM PUBLIC,anon,authenticated;
ALTER TABLE public.alert_delivery_claims ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION public.claim_opportunity_alert(delivery_key text)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE accepted boolean;
BEGIN
 INSERT INTO public.alert_delivery_claims AS d VALUES(delivery_key,now()) ON CONFLICT (delivery_key) DO UPDATE SET claimed_at=EXCLUDED.claimed_at WHERE d.claimed_at < now()-interval '10 minutes';
 accepted := FOUND;
 DELETE FROM public.alert_delivery_claims WHERE claimed_at < now()-interval '2 days';
 RETURN accepted;
END; $$;
REVOKE ALL ON FUNCTION public.claim_opportunity_alert(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_opportunity_alert(text) TO service_role;
-- Reset any provider default privileges on new tables before granting narrow access.
REVOKE ALL ON public.value_opportunities FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.value_opportunities TO authenticated;
REVOKE ALL ON public.phone_alert_devices FROM PUBLIC, anon, authenticated;
GRANT SELECT,DELETE ON public.phone_alert_devices TO authenticated;
CREATE OR REPLACE FUNCTION public.register_phone_device(device_token text, owner_id uuid, value_opt_in boolean, minimum_edge double precision)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
BEGIN
 INSERT INTO public.phone_alert_devices AS d (token,user_id,enabled,value_enabled,min_value_edge,updated_at)
 VALUES(device_token,owner_id,true,value_opt_in,minimum_edge,now())
 ON CONFLICT (token) DO UPDATE SET enabled=true,value_enabled=EXCLUDED.value_enabled,min_value_edge=EXCLUDED.min_value_edge,updated_at=now()
 WHERE d.user_id=EXCLUDED.user_id;
 RETURN FOUND;
END; $$;
REVOKE ALL ON FUNCTION public.register_phone_device(text,uuid,boolean,double precision) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.register_phone_device(text,uuid,boolean,double precision) TO service_role;
-- Data-free private doorbell: one event per changed statement, not one per quote.
CREATE OR REPLACE FUNCTION public.value_feed_doorbell()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
 IF EXISTS (SELECT 1 FROM new_rows) THEN
  PERFORM realtime.send('{}'::jsonb,'changed','value-feed',true);
 END IF;
 RETURN NULL;
END; $$;
REVOKE ALL ON FUNCTION public.value_feed_doorbell() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER value_insert_doorbell AFTER INSERT ON public.value_opportunities REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION public.value_feed_doorbell();
CREATE TRIGGER value_update_doorbell AFTER UPDATE ON public.value_opportunities REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION public.value_feed_doorbell();
CREATE POLICY value_feed_members ON realtime.messages FOR SELECT TO authenticated USING (realtime.topic()='value-feed');
CREATE INDEX alert_claim_age_idx ON public.alert_delivery_claims(claimed_at);
