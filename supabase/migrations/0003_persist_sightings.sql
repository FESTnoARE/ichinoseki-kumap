-- Atomic, idempotent single-record persistence with PostGIS-safe geometry handling.
-- Called only with the Supabase service-role key from trusted server code.

create or replace function public.persist_sighting(p_sighting jsonb)
returns table (sighting_id uuid, operation text)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_source_id text;
  v_external_id text;
  v_content_hash text;
  v_existing public.sightings%rowtype;
  v_location geography(point, 4326);
  v_external_lock bigint;
  v_hash_lock bigint;
  v_operation text;
  v_id uuid;
begin
  v_source_id := p_sighting->>'source_id';
  v_external_id := nullif(p_sighting->>'external_id', '');
  v_content_hash := p_sighting->>'content_hash';

  if v_source_id is null or v_content_hash is null or length(v_content_hash) > 128 then
    raise exception 'Invalid source identity or content hash';
  end if;

  -- Acquire both identity locks in numeric order. Sorting avoids deadlocks
  -- even if a hash collision makes different records contend across key types.
  v_external_lock := hashtextextended(
    v_source_id || ':external:' || coalesce(v_external_id, ''), 0
  );
  v_hash_lock := hashtextextended(
    v_source_id || ':hash:' || v_content_hash, 0
  );
  perform pg_advisory_xact_lock(lock_key)
  from (
    select distinct keys.lock_key
    from unnest(array[v_external_lock, v_hash_lock]) as keys(lock_key)
    order by keys.lock_key
  ) as ordered_locks;

  if v_external_id is not null then
    select * into v_existing
    from public.sightings
    where source_id = v_source_id and external_id = v_external_id
    limit 1;
  end if;

  if v_existing.id is null then
    select * into v_existing
    from public.sightings
    where source_id = v_source_id and content_hash = v_content_hash
    limit 1;
  elsif exists (
    select 1 from public.sightings
    where source_id = v_source_id
      and content_hash = v_content_hash
      and id <> v_existing.id
  ) then
    raise exception 'External ID and content hash identify different sightings';
  end if;

  if v_existing.id is not null then
    -- An explicit withdrawal is never undone by a later routine feed refresh.
    if v_existing.withdrawn_at is not null or v_existing.verification = 'withdrawn' then
      return query select v_existing.id, 'ignored_withdrawn'::text;
      return;
    end if;
    v_id := v_existing.id;
    v_operation := 'updated';
  else
    v_id := gen_random_uuid();
    v_operation := 'inserted';
  end if;

  if jsonb_typeof(p_sighting->'location') = 'object' then
    v_location := ST_SetSRID(
      ST_MakePoint(
        ((p_sighting->'location'->'coordinates')->>0)::double precision,
        ((p_sighting->'location'->'coordinates')->>1)::double precision
      ),
      4326
    )::geography;
  else
    v_location := null;
  end if;

  if v_operation = 'inserted' then
    insert into public.sightings (
      id, source_id, external_id, region, locality, observed_at, published_at,
      fetched_at, category, summary, location, location_precision, verification,
      source_url, content_hash
    ) values (
      v_id, v_source_id, v_external_id, p_sighting->>'region',
      nullif(p_sighting->>'locality', ''),
      nullif(p_sighting->>'observed_at', '')::timestamptz,
      nullif(p_sighting->>'published_at', '')::timestamptz,
      (p_sighting->>'fetched_at')::timestamptz,
      (p_sighting->>'category')::public.sighting_category,
      p_sighting->>'summary', v_location,
      (p_sighting->>'location_precision')::public.location_precision,
      (p_sighting->>'verification')::public.sighting_verification,
      p_sighting->>'source_url', v_content_hash
    );
  else
    update public.sightings set
      external_id = coalesce(v_external_id, external_id),
      region = p_sighting->>'region',
      locality = nullif(p_sighting->>'locality', ''),
      observed_at = nullif(p_sighting->>'observed_at', '')::timestamptz,
      published_at = nullif(p_sighting->>'published_at', '')::timestamptz,
      fetched_at = (p_sighting->>'fetched_at')::timestamptz,
      category = (p_sighting->>'category')::public.sighting_category,
      summary = p_sighting->>'summary',
      location = v_location,
      location_precision = (p_sighting->>'location_precision')::public.location_precision,
      verification = (p_sighting->>'verification')::public.sighting_verification,
      source_url = p_sighting->>'source_url',
      content_hash = v_content_hash,
      updated_at = now()
    where id = v_id;
  end if;

  return query select v_id, v_operation;
end;
$$;

revoke all on function public.persist_sighting(jsonb) from public, anon, authenticated;
grant execute on function public.persist_sighting(jsonb) to service_role;

comment on function public.persist_sighting(jsonb) is
  'Atomically matches and persists one normalized source record; preserves withdrawn records and constructs PostGIS geography server-side.';
