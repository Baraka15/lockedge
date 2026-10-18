CREATE TABLE public.arb_stability_observations (
 dedup_key text PRIMARY KEY,
 signature text NOT NULL,
 first_seen timestamptz NOT NULL,
 last_seen timestamptz NOT NULL,
 quote_at timestamptz NOT NULL
);
GRANT ALL ON public.arb_stability_observations TO service_role;
ALTER TABLE public.arb_stability_observations ENABLE ROW LEVEL SECURITY;
CREATE POLICY service_stability_access ON public.arb_stability_observations FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE OR REPLACE FUNCTION public.confirm_long_term_arbs(candidates jsonb, observed_at timestamptz)
RETURNS TABLE(dedup_key text)
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public
AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(71826017);
 IF EXISTS (SELECT 1 FROM public.arb_stability_observations s WHERE s.last_seen > observed_at) THEN
   RETURN;
 END IF;
 DELETE FROM public.arb_stability_observations s WHERE NOT EXISTS (
   SELECT 1 FROM jsonb_to_recordset(candidates) AS c(dedup_key text, signature text, quote_at timestamptz) WHERE c.dedup_key = s.dedup_key
 );
 INSERT INTO public.arb_stability_observations AS s (dedup_key, signature, first_seen, last_seen, quote_at)
 SELECT c.dedup_key, c.signature, observed_at, observed_at, c.quote_at
 FROM jsonb_to_recordset(candidates) AS c(dedup_key text, signature text, quote_at timestamptz)
 ON CONFLICT ON CONSTRAINT arb_stability_observations_pkey DO UPDATE SET
 first_seen = CASE WHEN s.signature = EXCLUDED.signature AND EXCLUDED.last_seen - s.last_seen <= interval '30 seconds' AND EXCLUDED.quote_at > s.quote_at THEN s.first_seen ELSE EXCLUDED.first_seen END,
 signature = EXCLUDED.signature, last_seen = EXCLUDED.last_seen, quote_at = EXCLUDED.quote_at;
 UPDATE public.arbs a SET expires_at = observed_at WHERE a.expires_at > observed_at AND NOT EXISTS (
 SELECT 1 FROM public.arb_stability_observations s WHERE s.dedup_key = a.dedup_key AND s.last_seen - s.first_seen >= interval '60 seconds'
 );
 RETURN QUERY SELECT s.dedup_key FROM public.arb_stability_observations s WHERE s.last_seen = observed_at AND s.last_seen - s.first_seen >= interval '60 seconds';
END;
$$;
REVOKE ALL ON FUNCTION public.confirm_long_term_arbs(jsonb, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_long_term_arbs(jsonb, timestamptz) TO service_role;