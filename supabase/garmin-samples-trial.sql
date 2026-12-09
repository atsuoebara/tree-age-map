-- Candidate only. Do not apply to production before the audited PR is approved.
-- Apply after garmin-activity-inbox.sql and garmin-activity-reliability.sql.
-- Trial data and controls stay in the non-exposed garmin_private schema.
create schema if not exists garmin_private;
revoke all on schema garmin_private from public, anon, authenticated;
grant usage on schema garmin_private to service_role;

create table if not exists garmin_private.rings_now_samples_trial_control (
  singleton boolean primary key default true check (singleton),
  enabled boolean not null default false,
  owner_user_id uuid,
  connection_version uuid,
  consented_at timestamptz,
  starts_at timestamptz,
  expires_at timestamptz,
  recording_mode text check (recording_mode is null or recording_mode in ('smart','one_second')),
  auto_pause_enabled boolean,
  check (expires_at is null or starts_at is null or expires_at <= starts_at + interval '7 days')
);
alter table garmin_private.rings_now_samples_trial_control enable row level security;
revoke all on garmin_private.rings_now_samples_trial_control from public, anon, authenticated;
grant select, insert, update, delete on garmin_private.rings_now_samples_trial_control to service_role;
insert into garmin_private.rings_now_samples_trial_control(singleton, enabled)
values (true, false) on conflict (singleton) do nothing;

create table if not exists garmin_private.rings_now_samples_trial (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  activity_id text not null check (length(activity_id) between 1 and 256),
  activity_started_at timestamptz not null,
  activity_type text not null check (activity_type in ('RUNNING','STREET_RUNNING','TRACK_RUNNING','TRAIL_RUNNING','ULTRA_RUN')),
  device_name text,
  recording_mode text not null check (recording_mode in ('smart','one_second')),
  auto_pause_enabled boolean not null,
  input_sample_count integer not null check (input_sample_count between 1 and 20000),
  missing_timestamp_sample_count integer not null check (missing_timestamp_sample_count between 0 and input_sample_count),
  samples jsonb not null check (jsonb_typeof(samples) = 'array'),
  sample_field_presence jsonb not null check (jsonb_typeof(sample_field_presence) = 'object'),
  sample_field_units jsonb not null check (jsonb_typeof(sample_field_units) = 'object'),
  numeric_sample_key_names jsonb not null default '[]'::jsonb
    check (case when jsonb_typeof(numeric_sample_key_names)='array' then jsonb_array_length(numeric_sample_key_names)<=128 else false end),
  sample_count integer not null check (sample_count between 1 and 20000),
  payload_bytes integer not null check (payload_bytes between 1 and 2097152),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '8 days'),
  unique (user_id, activity_id),
  check (expires_at <= created_at + interval '8 days')
);
alter table garmin_private.rings_now_samples_trial enable row level security;
revoke all on garmin_private.rings_now_samples_trial from public, anon, authenticated;
grant select, insert, delete on garmin_private.rings_now_samples_trial to service_role;
grant usage, select on sequence garmin_private.rings_now_samples_trial_id_seq to service_role;

create or replace function public.garmin_samples_trial_enabled(p_expected_owner uuid) returns boolean
language plpgsql security invoker set search_path='' as $$
declare c garmin_private.rings_now_samples_trial_control%rowtype; conn public.garmin_api_connections%rowtype;
begin
  perform set_config('statement_timeout','500ms',true);
  select * into c from garmin_private.rings_now_samples_trial_control where singleton;
  if not found or not c.enabled or p_expected_owner is null or c.owner_user_id is distinct from p_expected_owner
    or c.connection_version is null or c.consented_at is null or c.starts_at is null or c.expires_at is null
    or c.starts_at < c.consented_at or c.expires_at <= c.starts_at
    or c.recording_mode is null or c.auto_pause_enabled is null
    or c.expires_at > c.starts_at + interval '7 days'
    or clock_timestamp() < c.starts_at or clock_timestamp() >= c.expires_at then return false; end if;
  if (select count(*) from public.garmin_api_connections where user_id=c.owner_user_id) <> 1 then return false; end if;
  select * into conn from public.garmin_api_connections where user_id=c.owner_user_id;
  return conn.import_enabled and public.garmin_has_export(conn.permissions)
    and conn.connection_version=c.connection_version
    and (select count(*) from public.garmin_api_connections where garmin_user_id=conn.garmin_user_id)=1;
end $$;
revoke all on function public.garmin_samples_trial_enabled(uuid) from public, anon, authenticated;
grant execute on function public.garmin_samples_trial_enabled(uuid) to service_role;

create or replace function public.garmin_store_samples_trial(p_expected_owner uuid,p_details jsonb) returns integer
language plpgsql security invoker set search_path='' as $$
declare
  d jsonb; c garmin_private.rings_now_samples_trial_control%rowtype;
  conn public.garmin_api_connections%rowtype; inbox public.garmin_activity_inbox%rowtype;
  aid text; started timestamptz; n integer := 0; sample_n integer; bytes_n integer; presence jsonb;
  numeric_keys jsonb;
  allowed_sample_keys text[] := array[
    'startTimeInSeconds','clockDurationInSeconds','timerDurationInSeconds',
    'totalDistanceInMeters','heartRate','stepsPerMinute','speedMetersPerSecond','elevationInMeters'
  ];
begin
  if jsonb_typeof(p_details) <> 'array' then return 0; end if;
  if jsonb_array_length(p_details) > 100 then return 0; end if;
  perform set_config('statement_timeout','2000ms',true);
  select * into c from garmin_private.rings_now_samples_trial_control where singleton for update;
  if not found or not c.enabled or p_expected_owner is null or c.owner_user_id is distinct from p_expected_owner
    or c.connection_version is null
    or c.consented_at is null or c.starts_at is null or c.expires_at is null
    or c.starts_at < c.consented_at or c.expires_at <= c.starts_at
    or c.recording_mode is null or c.auto_pause_enabled is null
    or c.expires_at > c.starts_at + interval '7 days'
    or clock_timestamp() < c.starts_at or clock_timestamp() >= c.expires_at then return 0; end if;

  -- The singleton lock serializes saves and OFF/consent updates with all capacity checks.
  delete from garmin_private.rings_now_samples_trial where expires_at <= clock_timestamp();
  for d in select value from jsonb_array_elements(p_details) loop
    if jsonb_typeof(d) <> 'object'
      or coalesce(jsonb_typeof(d->'numericSampleKeyNames'),'null') <> 'array'
      or jsonb_typeof(d->'garminUserId') <> 'string'
      or jsonb_typeof(d->'summaryId') <> 'string'
      or jsonb_typeof(d->'activityId') <> 'string'
      or jsonb_typeof(d->'activityStartTimeInSeconds') <> 'number'
      or jsonb_typeof(d->'activityType') <> 'string'
      or jsonb_typeof(d->'samples') <> 'array' then continue; end if;
    if jsonb_array_length(d->'numericSampleKeyNames') > 128 then continue; end if;
    if exists (
      select 1 from jsonb_array_elements(d->'numericSampleKeyNames') v
      where jsonb_typeof(v) <> 'string' or v #>> '{}' !~ '^[A-Za-z][A-Za-z0-9_]{0,63}$'
    ) then continue; end if;
    if (select count(*) from jsonb_array_elements(d->'numericSampleKeyNames')) <>
       (select count(distinct value) from jsonb_array_elements_text(d->'numericSampleKeyNames') as k(value)) then continue; end if;
    if exists (select 1 from jsonb_object_keys(d) as k(key_name)
      where key_name <> all(array['garminUserId','summaryId','activityId','activityStartTimeInSeconds','activityType','deviceName','inputSampleCount','missingTimestampSampleCount','numericSampleKeyNames','samples'])) then continue; end if;
    if jsonb_array_length(d->'samples') not between 1 and 20000 then continue; end if;
    aid := d->>'activityId';
    if length(aid) not between 1 and 256 or length(d->>'summaryId') not between 1 and 256
      or length(d->>'garminUserId') not between 1 and 256
      or d->>'activityType' not in ('RUNNING','STREET_RUNNING','TRACK_RUNNING','TRAIL_RUNNING','ULTRA_RUN') then continue; end if;
    if (d->>'activityStartTimeInSeconds')::numeric < 0
      or (d->>'activityStartTimeInSeconds')::numeric > 253402300799 then continue; end if;
    started := to_timestamp((d->>'activityStartTimeInSeconds')::double precision);
    if started < c.starts_at or started > clock_timestamp() then continue; end if;
    if coalesce((d->>'missingTimestampSampleCount')::integer, -1) < 0
      or coalesce((d->>'inputSampleCount')::integer, -1) < jsonb_array_length(d->'samples')
      or (d->>'inputSampleCount')::integer <> jsonb_array_length(d->'samples') + (d->>'missingTimestampSampleCount')::integer then continue; end if;

    -- Re-check owner, current connection generation, Activity Export consent, and the
    -- durable receipt written by garmin_receive_details. An old inbox generation fails closed.
    if (select count(*) from public.garmin_api_connections where garmin_user_id=d->>'garminUserId') <> 1 then continue; end if;
    select * into conn from public.garmin_api_connections where user_id=c.owner_user_id for update;
    if not found or not conn.import_enabled or not public.garmin_has_export(conn.permissions)
      or conn.connection_version is distinct from c.connection_version
      or conn.garmin_user_id is distinct from d->>'garminUserId' then continue; end if;
    select * into inbox from public.garmin_activity_inbox
      where user_id=conn.user_id and garmin_user_id=conn.garmin_user_id and summary_id=d->>'summaryId';
    if not found or inbox.connection_version is distinct from conn.connection_version then continue; end if;

    -- Database-side allowlist check protects the boundary even if a future caller bypasses JS.
    if exists (
      select 1 from jsonb_array_elements(d->'samples') x
      where case
        when jsonb_typeof(x) <> 'object' then true
        when jsonb_typeof(x->'startTimeInSeconds') <> 'number' then true
        else exists (select 1 from jsonb_object_keys(x) as keys(key_name) where not (key_name = any(allowed_sample_keys)))
      end
    ) then continue; end if;
    sample_n := jsonb_array_length(d->'samples');
    numeric_keys := d->'numericSampleKeyNames';
    bytes_n := pg_column_size(d);
    if bytes_n > 2097152 then continue; end if;
    if exists (select 1 from garmin_private.rings_now_samples_trial where user_id=c.owner_user_id and activity_id=aid) then continue; end if;
    if (select count(*) from garmin_private.rings_now_samples_trial where expires_at > clock_timestamp()) >= 4 then continue; end if;
    if (select coalesce(sum(payload_bytes),0) from garmin_private.rings_now_samples_trial where expires_at > clock_timestamp()) + bytes_n > 8388608 then continue; end if;

    select coalesce(jsonb_object_agg(f, jsonb_build_object(
      'presentCount', p.present_n, 'sampleCount', sample_n,
      'fraction', round(p.present_n::numeric / sample_n, 6)
    )), '{}'::jsonb) into presence
    from unnest(allowed_sample_keys) f
    cross join lateral (
      select count(*) filter (where x ? f) as present_n
      from jsonb_array_elements(d->'samples') x
    ) p;

    insert into garmin_private.rings_now_samples_trial(
      user_id,activity_id,activity_started_at,activity_type,device_name,recording_mode,auto_pause_enabled,
      input_sample_count,missing_timestamp_sample_count,samples,sample_field_presence,sample_field_units,numeric_sample_key_names,sample_count,payload_bytes
    ) values (
      c.owner_user_id,aid,started,d->>'activityType',left(nullif(d->>'deviceName',''),80),
      c.recording_mode,c.auto_pause_enabled,
      (d->>'inputSampleCount')::integer,(d->>'missingTimestampSampleCount')::integer,
      d->'samples',presence,
      '{"startTimeInSeconds":"Unix seconds","clockDurationInSeconds":"seconds","timerDurationInSeconds":"seconds","totalDistanceInMeters":"meters","heartRate":"beats/min","stepsPerMinute":"steps/min","speedMetersPerSecond":"meters/second","elevationInMeters":"meters"}'::jsonb,
      numeric_keys,sample_n,bytes_n
    ) on conflict (user_id,activity_id) do nothing;
    if found then n := n + 1; end if;
  end loop;
  return n;
end $$;
revoke all on function public.garmin_store_samples_trial(uuid,jsonb) from public, anon, authenticated;
grant execute on function public.garmin_store_samples_trial(uuid,jsonb) to service_role;

-- Reuse the existing two-minute Garmin worker for retention cleanup; no new cron job.
create or replace function public.garmin_worker_lease(p_token uuid,p_release boolean default false) returns boolean
language plpgsql security invoker set search_path='' as $$
begin
  if p_release then
    update garmin_private.worker_lease set expires_at='-infinity',token=null where id and token=p_token;
    return found;
  end if;
  update garmin_private.worker_lease set expires_at=now()+interval '5 minutes',token=p_token where id and expires_at<now();
  if not found then return false; end if;
  begin
    delete from garmin_private.rings_now_samples_trial where expires_at <= clock_timestamp();
  exception
    -- The trial table may be removed before this shared worker function is restored.
    when undefined_table then null;
  end;
  return true;
end $$;
revoke all on function public.garmin_worker_lease(uuid,boolean) from public,anon,authenticated;
grant execute on function public.garmin_worker_lease(uuid,boolean) to service_role;


    ) or (select count(*) from jsonb_array_elements(d->'numericSampleKeyNames')) <>
         (select count(distinct value) from jsonb_array_elements_text(d->'numericSampleKeyNames') as k(value)) then continue; end if;
    if exists (select 1 from jsonb_object_keys(d) as k(key_name)
      where key_name <> all(array['garminUserId','summaryId','activityId','activityStartTimeInSeconds','activityType','deviceName','inputSampleCount','missingTimestampSampleCount','numericSampleKeyNames','samples'])) then continue; end if;
    if jsonb_array_length(d->'samples') not between 1 and 20000 then continue; end if;
    aid := d->>'activityId';
    if length(aid) not between 1 and 256 or length(d->>'summaryId') not between 1 and 256
      or length(d->>'garminUserId') not between 1 and 256
      or d->>'activityType' not in ('RUNNING','STREET_RUNNING','TRACK_RUNNING','TRAIL_RUNNING','ULTRA_RUN') then continue; end if;
    if (d->>'activityStartTimeInSeconds')::numeric < 0
      or (d->>'activityStartTimeInSeconds')::numeric > 253402300799 then continue; end if;
    started := to_timestamp((d->>'activityStartTimeInSeconds')::double precision);
    if started < c.starts_at or started > clock_timestamp() then continue; end if;
    if coalesce((d->>'missingTimestampSampleCount')::integer, -1) < 0
      or coalesce((d->>'inputSampleCount')::integer, -1) < jsonb_array_length(d->'samples')
      or (d->>'inputSampleCount')::integer <> jsonb_array_length(d->'samples') + (d->>'missingTimestampSampleCount')::integer then continue; end if;

    -- Re-check owner, current connection generation, Activity Export consent, and the
    -- durable receipt written by garmin_receive_details. An old inbox generation fails closed.
    if (select count(*) from public.garmin_api_connections where garmin_user_id=d->>'garminUserId') <> 1 then continue; end if;
    select * into conn from public.garmin_api_connections where user_id=c.owner_user_id for update;
    if not found or not conn.import_enabled or not public.garmin_has_export(conn.permissions)
      or conn.connection_version is distinct from c.connection_version
      or conn.garmin_user_id is distinct from d->>'garminUserId' then continue; end if;
    select * into inbox from public.garmin_activity_inbox
      where user_id=conn.user_id and garmin_user_id=conn.garmin_user_id and summary_id=d->>'summaryId';
    if not found or inbox.connection_version is distinct from conn.connection_version then continue; end if;

    -- Database-side allowlist check protects the boundary even if a future caller bypasses JS.
    if exists (
      select 1 from jsonb_array_elements(d->'samples') x
      where case
        when jsonb_typeof(x) <> 'object' then true
        when jsonb_typeof(x->'startTimeInSeconds') <> 'number' then true
        else exists (select 1 from jsonb_object_keys(x) as keys(key_name) where not (key_name = any(allowed_sample_keys)))
      end
    ) then continue; end if;
    sample_n := jsonb_array_length(d->'samples');
    bytes_n := pg_column_size(d->'samples');
    if bytes_n > 2097152 then continue; end if;
    if exists (select 1 from garmin_private.rings_now_samples_trial where user_id=c.owner_user_id and activity_id=aid) then continue; end if;
    if (select count(*) from garmin_private.rings_now_samples_trial where expires_at > clock_timestamp()) >= 4 then continue; end if;
    if (select coalesce(sum(payload_bytes),0) from garmin_private.rings_now_samples_trial where expires_at > clock_timestamp()) + bytes_n > 8388608 then continue; end if;

    select coalesce(jsonb_object_agg(f, jsonb_build_object(
      'presentCount', p.present_n, 'sampleCount', sample_n,
      'fraction', round(p.present_n::numeric / sample_n, 6)
    )), '{}'::jsonb) into presence
    from unnest(allowed_sample_keys) f
    cross join lateral (
      select count(*) filter (where x ? f) as present_n
      from jsonb_array_elements(d->'samples') x
    ) p;

    insert into garmin_private.rings_now_samples_trial(
      user_id,activity_id,activity_started_at,activity_type,device_name,recording_mode,auto_pause_enabled,
      input_sample_count,missing_timestamp_sample_count,samples,sample_field_presence,sample_field_units,sample_count,payload_bytes
    ) values (
      c.owner_user_id,aid,started,d->>'activityType',left(nullif(d->>'deviceName',''),80),
      c.recording_mode,c.auto_pause_enabled,
      (d->>'inputSampleCount')::integer,(d->>'missingTimestampSampleCount')::integer,
      d->'samples',presence,
      '{"startTimeInSeconds":"Unix seconds","clockDurationInSeconds":"seconds","timerDurationInSeconds":"seconds","totalDistanceInMeters":"meters","heartRate":"beats/min","stepsPerMinute":"steps/min","speedMetersPerSecond":"meters/second","elevationInMeters":"meters"}'::jsonb,
      sample_n,bytes_n
    ) on conflict (user_id,activity_id) do nothing;
    if found then n := n + 1; end if;
  end loop;
  return n;
end $$;
revoke all on function public.garmin_store_samples_trial(uuid,jsonb) from public, anon, authenticated;
grant execute on function public.garmin_store_samples_trial(uuid,jsonb) to service_role;

-- Reuse the existing two-minute Garmin worker for retention cleanup; no new cron job.
create or replace function public.garmin_worker_lease(p_token uuid,p_release boolean default false) returns boolean
language plpgsql security invoker set search_path='' as $$
begin
  if p_release then
    update garmin_private.worker_lease set expires_at='-infinity',token=null where id and token=p_token;
    return found;
  end if;
  update garmin_private.worker_lease set expires_at=now()+interval '5 minutes',token=p_token where id and expires_at<now();
  if not found then return false; end if;
  begin
    delete from garmin_private.rings_now_samples_trial where expires_at <= clock_timestamp();
  exception
    -- The trial table may be removed before this shared worker function is restored.
    when undefined_table then null;
  end;
  return true;
end $$;
revoke all on function public.garmin_worker_lease(uuid,boolean) from public,anon,authenticated;
grant execute on function public.garmin_worker_lease(uuid,boolean) to service_role;

