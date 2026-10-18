REVOKE ALL ON public.arb_stability_observations FROM anon, authenticated;
GRANT ALL ON public.arb_stability_observations TO service_role;