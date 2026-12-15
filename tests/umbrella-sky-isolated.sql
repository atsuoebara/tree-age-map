\set ON_ERROR_STOP on
-- Synthetic-only PostgreSQL fixture. This file is run only by the isolated workflow.
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE SCHEMA auth;
CREATE TABLE auth.users (id uuid PRIMARY KEY);
CREATE FUNCTION auth.uid()
RETURNS uuid LANGUAGE sql STABLE
AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
CREATE FUNCTION auth.jwt()
RETURNS jsonb LANGUAGE sql STABLE
AS $$ SELECT coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;

CREATE TABLE public.runs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL,
  route jsonb NOT NULL,
  deleted_at timestamptz
);

\ir ../umbrella-sky-setup.sql

INSERT INTO auth.users(id) VALUES
  ('00000000-0000-0000-0000-000000000001'),
  ('00000000-0000-0000-0000-000000000002'),
  ('00000000-0000-0000-0000-000000000003'),
  ('00000000-0000-0000-0000-000000000004');

INSERT INTO public.runs(user_id, route) VALUES
  ('00000000-0000-0000-0000-000000000001', '[[35.0,139.0],[35.0,139.0]]'::jsonb),
  ('00000000-0000-0000-0000-000000000002', '[[35.0,139.0],[35.0,139.0]]'::jsonb);

-- An unauthenticated database role, with no JWT claims, cannot read the shared map.
SET ROLE anon;
DO $test$
DECLARE rejected boolean := false;
BEGIN
  BEGIN
    PERFORM 1 FROM public.get_umbrella_sky_points(30,40,130,140);
  EXCEPTION WHEN insufficient_privilege THEN
    rejected := true;
  END;
  IF NOT rejected THEN RAISE EXCEPTION 'anon unexpectedly called the shared-map RPC'; END IF;
END
$test$;
RESET ROLE;

-- A Supabase anonymous-auth session is rejected even with the authenticated database role.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
SELECT set_config('request.jwt.claims', '{"is_anonymous":true}', false);
DO $test$
DECLARE rejected boolean := false;
BEGIN
  BEGIN
    PERFORM 1 FROM public.get_my_umbrella_sky_profile();
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM = 'Authentication required' THEN rejected := true; ELSE RAISE; END IF;
  END;
  IF NOT rejected THEN RAISE EXCEPTION 'anonymous-auth session read was not rejected'; END IF;
END
$test$;
RESET ROLE;

-- Direct table reads remain unavailable to signed-in clients.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
SELECT set_config('request.jwt.claims', '{"is_anonymous":false}', false);
DO $test$
DECLARE rejected boolean := false;
BEGIN
  BEGIN
    EXECUTE 'SELECT 1 FROM public.umbrella_sky_cells';
  EXCEPTION WHEN insufficient_privilege THEN
    rejected := true;
  END;
  IF NOT rejected THEN RAISE EXCEPTION 'authenticated role read the backing table directly'; END IF;
END
$test$;

-- Sharing starts OFF, then opt-in processes a synthetic route; duplicate samples in one cell yield one point.
DO $test$
DECLARE n integer; result jsonb;
BEGIN
  SELECT count(*) INTO n FROM public.get_umbrella_sky_points(30,40,130,140);
  IF n <> 0 THEN RAISE EXCEPTION 'map was not empty before opt-in: % points', n; END IF;
  PERFORM public.enable_umbrella_sky('Atsuo-A', '#ff4f8b', true);
  result := public.process_my_umbrella_sky_refresh();
  IF result->>'done' <> 'true' THEN RAISE EXCEPTION 'single-run refresh did not finish: %', result; END IF;
  SELECT count(*) INTO n FROM public.get_umbrella_sky_points(30,40,130,140);
  IF n <> 1 THEN RAISE EXCEPTION 'same-cell samples were not deduplicated: % points', n; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.get_my_umbrella_sky_profile()
    WHERE nickname='Atsuo-A' AND color='#ff4f8b' AND sharing_enabled
  ) THEN RAISE EXCEPTION 'opt-in profile is not visible to its owner'; END IF;
END
$test$;

-- A second participant in the same cell is represented once with their own selected color.
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', false);
DO $test$
DECLARE n integer; names integer; result jsonb;
BEGIN
  PERFORM public.enable_umbrella_sky('Runner-B', '#3d96ff', true);
  result := public.process_my_umbrella_sky_refresh();
  IF result->>'done' <> 'true' THEN RAISE EXCEPTION 'second refresh did not finish: %', result; END IF;
  SELECT count(*), count(DISTINCT nickname) INTO n,names
  FROM public.get_umbrella_sky_points(30,40,130,140);
  IF n <> 2 OR names <> 2 THEN RAISE EXCEPTION 'shared participants/cell count mismatch: %, %', n,names; END IF;
END
$test$;
RESET ROLE;

-- A's own-profile RPC never returns B's profile, even while B is sharing.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
SELECT set_config('request.jwt.claims', '{"is_anonymous":false}', false);
DO $test$
DECLARE n integer; nickname_value text;
BEGIN
  SELECT count(*), min(nickname) INTO n,nickname_value FROM public.get_my_umbrella_sky_profile();
  IF n <> 1 OR nickname_value <> 'Atsuo-A' THEN
    RAISE EXCEPTION 'owner profile lookup crossed to another uid: %, %', n,nickname_value;
  END IF;
END
$test$;
RESET ROLE;

-- A can stop sharing without affecting B; stopping removes A's profile and cells.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
SELECT set_config('request.jwt.claims', '{"is_anonymous":false}', false);
SELECT public.disable_umbrella_sky();
DO $test$
DECLARE n integer;
BEGIN
  SELECT count(*) INTO n FROM public.get_umbrella_sky_points(30,40,130,140);
  IF n <> 1 THEN RAISE EXCEPTION 'stopping A did not preserve only B: % points', n; END IF;
  IF EXISTS (SELECT 1 FROM public.get_umbrella_sky_points(30,40,130,140) WHERE nickname <> 'Runner-B') THEN
    RAISE EXCEPTION 'stopping A left A visible or removed B';
  END IF;
END
$test$;
RESET ROLE;
DO $test$
BEGIN
  IF EXISTS (SELECT 1 FROM public.umbrella_sky_profiles WHERE user_id='00000000-0000-0000-0000-000000000001')
     OR EXISTS (SELECT 1 FROM public.umbrella_sky_cells WHERE user_id='00000000-0000-0000-0000-000000000001')
     OR EXISTS (SELECT 1 FROM public.umbrella_sky_refresh_jobs WHERE user_id='00000000-0000-0000-0000-000000000001')
     OR EXISTS (SELECT 1 FROM public.umbrella_sky_staging_cells WHERE user_id='00000000-0000-0000-0000-000000000001') THEN
    RAISE EXCEPTION 'stopping A left shared state behind';
  END IF;
END
$test$;

-- B can also stop; the shared map then returns no points.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', false);
SELECT set_config('request.jwt.claims', '{"is_anonymous":false}', false);
SELECT public.disable_umbrella_sky();
DO $test$
DECLARE n integer;
BEGIN
  SELECT count(*) INTO n FROM public.get_umbrella_sky_points(30,40,130,140);
  IF n <> 0 THEN RAISE EXCEPTION 'map still showed points after all participants stopped: %', n; END IF;
END
$test$;
RESET ROLE;

-- C's 12 synthetic runs require two pages: 10 then 2, with the second page completing.
INSERT INTO public.runs(user_id, route)
SELECT '00000000-0000-0000-0000-000000000003', '[[35.0,139.0]]'::jsonb
FROM generate_series(1,12);
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000003', false);
SELECT set_config('request.jwt.claims', '{"is_anonymous":false}', false);
DO $test$
DECLARE result jsonb; n integer;
BEGIN
  PERFORM public.enable_umbrella_sky('Runner-C', '#39c88a', true);
  result := public.process_my_umbrella_sky_refresh();
  IF result->>'done' <> 'false' OR result->>'processed' <> '10' THEN
    RAISE EXCEPTION 'first page was not bounded to 10 runs: %', result;
  END IF;
  result := public.process_my_umbrella_sky_refresh();
  IF result->>'done' <> 'true' OR result->>'processed' <> '2' THEN
    RAISE EXCEPTION 'second page did not complete the 12-run refresh: %', result;
  END IF;
  SELECT count(*) INTO n FROM public.get_umbrella_sky_points(30,40,130,140);
  IF n <> 1 THEN RAISE EXCEPTION 'completed multi-page refresh should show one deduplicated cell, got %', n; END IF;
END
$test$;
SELECT public.disable_umbrella_sky();
RESET ROLE;
DO $test$
BEGIN
  IF EXISTS (SELECT 1 FROM public.umbrella_sky_profiles WHERE user_id='00000000-0000-0000-0000-000000000003')
     OR EXISTS (SELECT 1 FROM public.umbrella_sky_cells WHERE user_id='00000000-0000-0000-0000-000000000003')
     OR EXISTS (SELECT 1 FROM public.umbrella_sky_refresh_jobs WHERE user_id='00000000-0000-0000-0000-000000000003')
     OR EXISTS (SELECT 1 FROM public.umbrella_sky_staging_cells WHERE user_id='00000000-0000-0000-0000-000000000003') THEN
    RAISE EXCEPTION 'completed refresh withdrawal left shared state behind';
  END IF;
END
$test$;

-- D stops after the first full page; withdrawal must clear the still-pending job and staging rows.
INSERT INTO public.runs(user_id, route)
SELECT '00000000-0000-0000-0000-000000000004', '[[35.0,139.0]]'::jsonb
FROM generate_series(1,10);
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000004', false);
SELECT set_config('request.jwt.claims', '{"is_anonymous":false}', false);
DO $test$
DECLARE result jsonb;
BEGIN
  PERFORM public.enable_umbrella_sky('Runner-D', '#ffb027', true);
  result := public.process_my_umbrella_sky_refresh();
  IF result->>'done' <> 'false' OR result->>'processed' <> '10' THEN
    RAISE EXCEPTION 'expected a pending 10-run page before stop, got %', result;
  END IF;
END
$test$;
SELECT public.disable_umbrella_sky();
RESET ROLE;
DO $test$
BEGIN
  IF EXISTS (SELECT 1 FROM public.umbrella_sky_profiles WHERE user_id='00000000-0000-0000-0000-000000000004')
     OR EXISTS (SELECT 1 FROM public.umbrella_sky_cells WHERE user_id='00000000-0000-0000-0000-000000000004')
     OR EXISTS (SELECT 1 FROM public.umbrella_sky_refresh_jobs WHERE user_id='00000000-0000-0000-0000-000000000004')
     OR EXISTS (SELECT 1 FROM public.umbrella_sky_staging_cells WHERE user_id='00000000-0000-0000-0000-000000000004') THEN
    RAISE EXCEPTION 'withdrawal during pending refresh left shared state behind';
  END IF;
END
$test$;

\echo 'PASS: unauthenticated and anonymous-auth rejection, uid isolation, opt-in display, cell deduplication, two-page completion, and stop cleanup'
