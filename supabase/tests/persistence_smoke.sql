-- Disposable local-database smoke test. All writes are rolled back.
begin;

do $$
declare
  v_payload jsonb;
  v_conflict jsonb;
  v_id uuid;
  v_second_id uuid;
  v_operation text;
  v_audit_count integer;
  v_summary text;
  v_lon double precision;
  v_lat double precision;
  v_conflict_seen boolean := false;
begin
  if has_function_privilege('anon', 'public.persist_sighting(jsonb)', 'EXECUTE') then
    raise exception 'anon must not execute persist_sighting';
  end if;
  if has_function_privilege('authenticated', 'public.persist_sighting(jsonb)', 'EXECUTE') then
    raise exception 'authenticated must not execute persist_sighting';
  end if;
  if not has_function_privilege('service_role', 'public.persist_sighting(jsonb)', 'EXECUTE') then
    raise exception 'service_role must execute persist_sighting';
  end if;
  if exists (
    select 1
    from unnest(array[
      'public.sightings',
      'public.data_sources',
      'public.ingestion_runs',
      'public.regions',
      'public.region_aliases',
      'public.sighting_audit_events'
    ]) as private_table(table_name)
    where has_table_privilege('anon', private_table.table_name, 'SELECT')
       or has_table_privilege('authenticated', private_table.table_name, 'SELECT')
  ) then
    raise exception 'base tables must not be directly readable by public roles';
  end if;
  if not has_table_privilege('anon', 'public.public_sightings', 'SELECT') or
     not has_table_privilege('anon', 'public.public_source_status', 'SELECT') then
    raise exception 'anon must read the public projection views';
  end if;

  if (select array_agg(column_name::text order by ordinal_position)
      from information_schema.columns
      where table_schema = 'public' and table_name = 'public_sightings')
     <> array[
       'id', 'region', 'category', 'summary', 'locality', 'observed_at',
       'published_at', 'fetched_at', 'verification', 'source_url',
       'location_precision', 'location', 'source_name'
     ]::text[] then
    raise exception 'public sightings view exposes an unexpected column projection';
  end if;
  if (select array_agg(column_name::text order by ordinal_position)
      from information_schema.columns
      where table_schema = 'public' and table_name = 'public_source_status')
     <> array['id', 'status', 'last_success_at']::text[] then
    raise exception 'public source status view exposes an unexpected column projection';
  end if;

  -- Without an SLA, do not label a successful source as current.
  update public.data_sources
  set status = 'healthy',
      freshness_sla_minutes = null,
      last_success_at = now()
  where id = 'ichinoseki-city';
  if (select status from public.public_source_status where id = 'ichinoseki-city') <> 'freshness_unconfigured' then
    raise exception 'source without a configured freshness threshold must be reported as freshness_unconfigured';
  end if;

  -- A source becomes stale only after an explicitly configured freshness SLA.
  update public.data_sources
  set status = 'healthy',
      freshness_sla_minutes = 60,
      last_success_at = now() - interval '2 hours'
  where id = 'ichinoseki-city';
  if (select status from public.public_source_status where id = 'ichinoseki-city') <> 'stale' then
    raise exception 'source should be stale after its configured freshness threshold';
  end if;
  update public.data_sources
  set last_success_at = now()
  where id = 'ichinoseki-city';
  if (select status from public.public_source_status where id = 'ichinoseki-city') <> 'healthy' then
    raise exception 'source should recover to healthy after a fresh successful retrieval';
  end if;

  v_payload := jsonb_build_object(
    'source_id', 'ichinoseki-city',
    'external_id', 'ci-smoke-001',
    'region', 'ichinoseki',
    'locality', '一関',
    'observed_at', now(),
    'published_at', now(),
    'fetched_at', now(),
    'category', 'sighting',
    'summary', 'CI smoke test initial',
    'location', jsonb_build_object('type', 'Point', 'coordinates', jsonb_build_array(141.1, 38.9)),
    'location_precision', 'area',
    'verification', 'official',
    'source_url', 'https://example.org/ci-smoke-001',
    'content_hash', 'ci-smoke-hash-001'
  );

  select sighting_id, operation into v_id, v_operation
  from public.persist_sighting(v_payload);
  if v_operation <> 'inserted' then
    raise exception 'expected inserted operation, got %', v_operation;
  end if;

  select ST_X(location::geometry), ST_Y(location::geometry)
  into v_lon, v_lat from public.sightings where id = v_id;
  if abs(v_lon - 141.1) > 0.000001 or abs(v_lat - 38.9) > 0.000001 then
    raise exception 'GeoJSON coordinates were not persisted as longitude/latitude';
  end if;

  select count(*) into v_audit_count
  from public.sighting_audit_events
  where sighting_id = v_id and action = 'created';
  if v_audit_count <> 1 then
    raise exception 'expected one created audit event, got %', v_audit_count;
  end if;

  if exists (select 1 from public.public_sightings where id = v_id) then
    raise exception 'unapproved source data must not appear in public feed';
  end if;
  update public.data_sources set reuse_permission = 'approved' where id = 'ichinoseki-city';
  if not exists (select 1 from public.public_sightings where id = v_id) then
    raise exception 'approved source data must appear in public feed';
  end if;

  v_payload := jsonb_set(v_payload, '{summary}', '"CI smoke test updated"');
  v_payload := jsonb_set(v_payload, '{content_hash}', '"ci-smoke-hash-002"');
  select sighting_id, operation into v_id, v_operation
  from public.persist_sighting(v_payload);
  if v_operation <> 'updated' then
    raise exception 'expected updated operation, got %', v_operation;
  end if;

  update public.sightings
  set verification = 'withdrawn', withdrawn_at = now()
  where id = v_id;

  select sighting_id, operation into v_id, v_operation
  from public.persist_sighting(jsonb_set(v_payload, '{summary}', '"must not revive withdrawal"'));
  if v_operation <> 'ignored_withdrawn' then
    raise exception 'expected ignored_withdrawn operation, got %', v_operation;
  end if;

  select summary into v_summary from public.sightings where id = v_id;
  if v_summary <> 'CI smoke test updated' then
    raise exception 'withdrawn record was unexpectedly modified';
  end if;
  if exists (select 1 from public.public_sightings where id = v_id) then
    raise exception 'withdrawn record must not appear in public feed';
  end if;

  select count(*) into v_audit_count
  from public.sighting_audit_events
  where sighting_id = v_id and action = 'withdrawn';
  if v_audit_count <> 1 then
    raise exception 'expected one withdrawal audit event, got %', v_audit_count;
  end if;

  v_conflict := jsonb_set(v_payload, '{external_id}', '"ci-smoke-002"');
  v_conflict := jsonb_set(v_conflict, '{content_hash}', '"ci-smoke-hash-003"');
  v_conflict := jsonb_set(v_conflict, '{summary}', '"second sighting"');
  select sighting_id, operation into v_second_id, v_operation
  from public.persist_sighting(v_conflict);
  if v_operation <> 'inserted' then
    raise exception 'expected second inserted operation, got %', v_operation;
  end if;

  v_conflict := jsonb_set(v_payload, '{content_hash}', '"ci-smoke-hash-003"');
  begin
    perform * from public.persist_sighting(v_conflict);
  exception when raise_exception then
    if sqlerrm = 'External ID and content hash identify different sightings' then
      v_conflict_seen := true;
    else
      raise;
    end if;
  end;
  if not v_conflict_seen then
    raise exception 'expected conflicting identity to be rejected';
  end if;

  if not (select relrowsecurity from pg_class where oid = 'public.sighting_audit_events'::regclass) then
    raise exception 'audit events table must have row-level security enabled';
  end if;
  if exists (
    select 1 from pg_class
    where oid in ('public.sightings'::regclass, 'public.data_sources'::regclass,
                  'public.ingestion_runs'::regclass, 'public.regions'::regclass,
                  'public.region_aliases'::regclass)
      and not relrowsecurity
  ) then
    raise exception 'all internal base tables must have RLS enabled';
  end if;
end;
$$;


-- Exercise the public views as an actual anonymous API role, not only via grants.
set local role anon;
do $$
declare
  v_visible_count integer;
  v_base_table_denied boolean := false;
begin
  select count(*) into v_visible_count from public.public_sightings;
  if v_visible_count <> 1 then
    raise exception 'anon should see only the one approved, active smoke record; got %', v_visible_count;
  end if;

  begin
    perform 1 from public.sightings limit 1;
  exception when insufficient_privilege then
    v_base_table_denied := true;
  end;
  if not v_base_table_denied then
    raise exception 'anon unexpectedly read the private base sightings table';
  end if;
end;
$$;
reset role;

rollback;
