-- Rings Umbrella Sky shared-map schema and RPCs.
-- Review-only proposal. Do not apply until independently audited.
-- Raw public.runs policies remain unchanged.

-- Support keyset refresh batches without scanning every user's route rows.
create index if not exists runs_umbrella_sky_refresh_idx
  on public.runs (user_id, id)
  where deleted_at is null;

create table if not exists public.umbrella_sky_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  nickname text not null check (char_length(btrim(nickname)) between 1 and 24),
  color text not null check (color ~ '^#[0-9a-f]{6}$'),
  sharing_enabled boolean not null default false,
  consented_at timestamptz not null default now()
);

create table if not exists public.umbrella_sky_cells (
  user_id uuid not null references auth.users(id) on delete cascade,
  cell_y integer not null,
  cell_x integer not null,
  center_lat double precision not null check (center_lat between -90 and 90),
  center_lon double precision not null check (center_lon between -180 and 180),
  primary key (user_id, cell_y, cell_x)
);
create index if not exists umbrella_sky_cells_viewport_idx
  on public.umbrella_sky_cells (center_lat, center_lon);

-- A private per-user refresh cursor keeps each database request bounded.
create table if not exists public.umbrella_sky_refresh_jobs (
  user_id uuid primary key references auth.users(id) on delete cascade,
  last_run_id bigint not null default 0
);
create table if not exists public.umbrella_sky_staging_cells (
  user_id uuid not null references auth.users(id) on delete cascade,
  cell_y integer not null,
  cell_x integer not null,
  center_lat double precision not null,
  center_lon double precision not null,
  primary key (user_id, cell_y, cell_x)
);

alter table public.umbrella_sky_profiles enable row level security;
alter table public.umbrella_sky_cells enable row level security;
alter table public.umbrella_sky_refresh_jobs enable row level security;
alter table public.umbrella_sky_staging_cells enable row level security;
revoke all on table public.umbrella_sky_profiles from public, anon, authenticated;
revoke all on table public.umbrella_sky_cells from public, anon, authenticated;
revoke all on table public.umbrella_sky_refresh_jobs from public, anon, authenticated;
revoke all on table public.umbrella_sky_staging_cells from public, anon, authenticated;

-- Deterministic approximately 500 m ground grid; source coordinates are [latitude, longitude].
create or replace function public.rr_umbrella_sky_cell(p_lat double precision, p_lon double precision)
returns table (cell_x integer, cell_y integer, center_lat double precision, center_lon double precision)
language plpgsql immutable set search_path = ''
as $$
declare
  v_r constant double precision := 6371008.8;
  v_y integer;
  v_x integer;
  v_lat double precision;
  v_cos double precision;
  v_lon double precision;
begin
  if p_lat is null or p_lon is null or p_lat < -89.9 or p_lat > 89.9
     or p_lon < -180 or p_lon > 180 then return; end if;
  v_y := floor(radians(p_lat) * v_r / 500.0)::integer;
  v_lat := ((v_y + 0.5) * 500.0 / v_r) * 180.0 / pi();
  v_cos := cos(radians(v_lat));
  if v_cos <= 0.001 then return; end if;
  v_x := floor(radians(p_lon) * v_r * v_cos / 500.0)::integer;
  v_lon := ((v_x + 0.5) * 500.0 / (v_r * v_cos)) * 180.0 / pi();
  cell_x := v_x;
  cell_y := v_y;
  center_lat := v_lat;
  center_lon := degrees(atan2(sin(radians(v_lon)), cos(radians(v_lon))));
  return next;
end;
$$;

-- Distinguish a real account from a Supabase anonymous-auth session.
create or replace function public.rr_umbrella_sky_user_id()
returns uuid language sql stable set search_path = ''
as $$
  select case
    when auth.uid() is not null and (auth.jwt() ->> 'is_anonymous') is distinct from 'true'
      then auth.uid()
    else null
  end;
$$;

create or replace function public.start_my_umbrella_sky_refresh()
returns void language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid := public.rr_umbrella_sky_user_id(); v_enabled boolean;
begin
  if v_uid is null then raise exception 'Authentication required'; end if;
  select p.sharing_enabled into v_enabled
  from public.umbrella_sky_profiles p where p.user_id = v_uid for update;
  if v_enabled is distinct from true then raise exception 'Sharing is not enabled'; end if;
  delete from public.umbrella_sky_staging_cells s where s.user_id = v_uid;
  delete from public.umbrella_sky_refresh_jobs j where j.user_id = v_uid;
  insert into public.umbrella_sky_refresh_jobs(user_id,last_run_id)
  values(v_uid,0);
end;
$$;

-- Process at most 10 active runs per call. Completed cells replace the old set atomically.
create or replace function public.process_my_umbrella_sky_refresh()
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := public.rr_umbrella_sky_user_id();
  v_enabled boolean;
  v_cursor bigint;
  v_batch jsonb;
  v_count integer := 0;
  v_last bigint;
begin
  if v_uid is null then raise exception 'Authentication required'; end if;
  select p.sharing_enabled into v_enabled
  from public.umbrella_sky_profiles p where p.user_id = v_uid for update;
  if v_enabled is distinct from true then raise exception 'Sharing is not enabled'; end if;
  select j.last_run_id into v_cursor
  from public.umbrella_sky_refresh_jobs j where j.user_id = v_uid for update;
  if not found then raise exception 'Refresh has not been started'; end if;

  select coalesce(
    pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id',q.id,'route',q.route) order by q.id),
    '[]'::jsonb
  ) into v_batch
  from (
    select r.id,r.route from public.runs r
    where r.user_id = v_uid and r.deleted_at is null and r.id > v_cursor
    order by r.id limit 10
  ) q;

  select count(*), max((e.value ->> 'id')::bigint)
  into v_count,v_last
  from pg_catalog.jsonb_array_elements(v_batch) e;

  if v_count > 0 then
    insert into public.umbrella_sky_staging_cells(user_id,cell_y,cell_x,center_lat,center_lon)
    select distinct v_uid,g.cell_y,g.cell_x,g.center_lat,g.center_lon
    from pg_catalog.jsonb_array_elements(v_batch) e
    cross join lateral pg_catalog.jsonb_array_elements(
      case when pg_catalog.jsonb_typeof(e.value -> 'route') = 'array'
        then e.value -> 'route' else '[]'::jsonb end
    ) as pt(value)
    cross join lateral public.rr_umbrella_sky_cell(
      case when pg_catalog.jsonb_typeof(pt.value -> 0) = 'number' then (pt.value ->> 0)::double precision end,
      case when pg_catalog.jsonb_typeof(pt.value -> 1) = 'number' then (pt.value ->> 1)::double precision end
    ) as g
    where pg_catalog.jsonb_typeof(pt.value) = 'array'
      and pg_catalog.jsonb_array_length(pt.value) >= 2
      and pg_catalog.jsonb_typeof(pt.value -> 0) = 'number'
      and pg_catalog.jsonb_typeof(pt.value -> 1) = 'number'
    on conflict (user_id,cell_y,cell_x) do nothing;

    update public.umbrella_sky_refresh_jobs
    set last_run_id = v_last
    where user_id = v_uid;
  end if;

  if v_count = 10 then
    return pg_catalog.jsonb_build_object('done',false,'processed',v_count);
  end if;

  delete from public.umbrella_sky_cells c where c.user_id = v_uid;
  insert into public.umbrella_sky_cells(user_id,cell_y,cell_x,center_lat,center_lon)
  select s.user_id,s.cell_y,s.cell_x,s.center_lat,s.center_lon
  from public.umbrella_sky_staging_cells s where s.user_id = v_uid;
  delete from public.umbrella_sky_staging_cells s where s.user_id = v_uid;
  delete from public.umbrella_sky_refresh_jobs j where j.user_id = v_uid;
   return pg_catalog.jsonb_build_object('done',true,'processed',v_count);
end;
$$;

create or replace function public.enable_umbrella_sky(p_nickname text,p_color text,p_consent boolean)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid := public.rr_umbrella_sky_user_id();
begin
  if v_uid is null then raise exception 'Authentication required'; end if;
  if p_consent is distinct from true then raise exception 'Explicit consent is required'; end if;
  if p_nickname is null or char_length(btrim(p_nickname)) not between 1 and 24 then
    raise exception 'Nickname must contain 1 to 24 characters';
  end if;
  if p_color is null or lower(p_color) !~ '^#[0-9a-f]{6}$' then raise exception 'Invalid color'; end if;
  insert into public.umbrella_sky_profiles(user_id,nickname,color,sharing_enabled,consented_at)
  values(v_uid,btrim(p_nickname),lower(p_color),true,now())
  on conflict (user_id) do update set nickname=excluded.nickname,color=excluded.color,
    sharing_enabled=true,consented_at=now();
  perform public.start_my_umbrella_sky_refresh();
end;
$$;

create or replace function public.disable_umbrella_sky()
returns void language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid := public.rr_umbrella_sky_user_id();
begin
  if v_uid is null then raise exception 'Authentication required'; end if;
  perform 1 from public.umbrella_sky_profiles p where p.user_id=v_uid for update;
  delete from public.umbrella_sky_cells c where c.user_id=v_uid;
  delete from public.umbrella_sky_staging_cells s where s.user_id=v_uid;
  delete from public.umbrella_sky_refresh_jobs j where j.user_id=v_uid;
  delete from public.umbrella_sky_profiles p where p.user_id=v_uid;
end;
$$;

create or replace function public.get_my_umbrella_sky_profile()
returns table(nickname text,color text,sharing_enabled boolean)
language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid := public.rr_umbrella_sky_user_id();
begin
  if v_uid is null then raise exception 'Authentication required'; end if;
  return query select p.nickname,p.color,p.sharing_enabled
    from public.umbrella_sky_profiles p where p.user_id=v_uid;
end;
$$;

create or replace function public.get_umbrella_sky_points(
  p_south double precision,p_north double precision,p_west double precision,p_east double precision
)
returns table(nickname text,color text,latitude double precision,longitude double precision)
language plpgsql security definer set search_path = ''
as $$
begin
  if public.rr_umbrella_sky_user_id() is null then raise exception 'Authentication required'; end if;
  if p_south is null or p_north is null or p_west is null or p_east is null
     or p_south < -90 or p_north > 90 or p_south >= p_north
     or p_west < -180 or p_west > 180 or p_east < -180 or p_east > 180
     or p_north-p_south > 60
     or (case when p_west<=p_east then p_east-p_west else 360-p_west+p_east end)>120 then
    raise exception 'Zoom in to a smaller map area';
  end if;
  return query select p.nickname,p.color,c.center_lat,c.center_lon
    from public.umbrella_sky_cells c
    join public.umbrella_sky_profiles p on p.user_id=c.user_id
    where p.sharing_enabled and c.center_lat between p_south and p_north
      and (case when p_west<=p_east then c.center_lon between p_west and p_east
        else c.center_lon>=p_west or c.center_lon<=p_east end)
    limit 20000;
end;
$$;

revoke all on function public.rr_umbrella_sky_user_id() from public,anon,authenticated;
revoke all on function public.rr_umbrella_sky_cell(double precision,double precision) from public,anon,authenticated;
revoke all on function public.start_my_umbrella_sky_refresh() from public,anon,authenticated;
revoke all on function public.process_my_umbrella_sky_refresh() from public,anon,authenticated;
revoke all on function public.enable_umbrella_sky(text,text,boolean) from public,anon,authenticated;
revoke all on function public.disable_umbrella_sky() from public,anon,authenticated;
revoke all on function public.get_my_umbrella_sky_profile() from public,anon,authenticated;
revoke all on function public.get_umbrella_sky_points(double precision,double precision,double precision,double precision) from public,anon,authenticated;
grant execute on function public.start_my_umbrella_sky_refresh() to authenticated;
grant execute on function public.process_my_umbrella_sky_refresh() to authenticated;
grant execute on function public.enable_umbrella_sky(text,text,boolean) to authenticated;
grant execute on function public.disable_umbrella_sky() to authenticated;
grant execute on function public.get_my_umbrella_sky_profile() to authenticated;
grant execute on function public.get_umbrella_sky_points(double precision,double precision,double precision,double precision) to authenticated;
