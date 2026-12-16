-- REVIEW ONLY: temporary pause of shared map reads pending source verification.
-- Existing cells do not retain run-level provenance. Selectively removing
-- Strava-derived cells cannot be done reliably from the cells table alone.
-- Apply only after review and explicit production approval.
-- This leaves personal runs, profiles and cells unchanged.
begin;
revoke execute on function public.get_umbrella_sky_points(double precision,double precision,double precision,double precision)
  from public, anon, authenticated;
commit;

-- Recovery after provenance-aware rebuild and approval:
-- grant execute on function public.get_umbrella_sky_points(double precision,double precision,double precision,double precision) to authenticated;
-- Before recovery, verify existing and staged cells were rebuilt from eligible
-- records only, including upstream restrictions on Intervals.icu imports.
