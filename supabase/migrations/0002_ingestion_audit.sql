-- Persist ingestion quality metrics and an immutable audit trail for material sighting changes.

alter table public.ingestion_runs
  add column if not exists records_updated integer not null default 0 check (records_updated >= 0),
  add column if not exists records_rejected integer not null default 0 check (records_rejected >= 0),
  add column if not exists completeness text not null default 'complete'
    check (completeness in ('complete', 'partial')),
  add column if not exists warnings jsonb not null default '[]'::jsonb
    check (jsonb_typeof(warnings) = 'array');

create table if not exists public.sighting_audit_events (
  id uuid primary key default gen_random_uuid(),
  sighting_id uuid not null references public.sightings(id) on delete restrict,
  source_id text not null references public.data_sources(id),
  action text not null check (action in ('created', 'updated', 'corrected', 'withdrawn')),
  previous_state jsonb,
  next_state jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists sighting_audit_events_sighting_created_idx
  on public.sighting_audit_events (sighting_id, created_at desc);

alter table public.sighting_audit_events enable row level security;

create or replace function public.audit_sighting_change()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  old_state jsonb;
  new_state jsonb;
  event_action text;
begin
  new_state := jsonb_build_object(
    'category', new.category,
    'summary', new.summary,
    'locality', new.locality,
    'observed_at', new.observed_at,
    'published_at', new.published_at,
    'location', case when new.location is null then null else ST_AsGeoJSON(new.location)::jsonb end,
    'location_precision', new.location_precision,
    'verification', new.verification,
    'source_url', new.source_url,
    'content_hash', new.content_hash,
    'withdrawn_at', new.withdrawn_at
  );

  if tg_op = 'INSERT' then
    event_action := 'created';
    old_state := null;
  else
    old_state := jsonb_build_object(
      'category', old.category,
      'summary', old.summary,
      'locality', old.locality,
      'observed_at', old.observed_at,
      'published_at', old.published_at,
      'location', case when old.location is null then null else ST_AsGeoJSON(old.location)::jsonb end,
      'location_precision', old.location_precision,
      'verification', old.verification,
      'source_url', old.source_url,
      'content_hash', old.content_hash,
      'withdrawn_at', old.withdrawn_at
    );

    if (old.withdrawn_at is null and new.withdrawn_at is not null)
      or (old.verification <> 'withdrawn' and new.verification = 'withdrawn') then
      event_action := 'withdrawn';
    elsif (new.verification = 'corrected' and old.verification is distinct from new.verification)
      or old_state is distinct from new_state then
      event_action := 'corrected';
    else
      return new;
    end if;
  end if;

  insert into public.sighting_audit_events (sighting_id, source_id, action, previous_state, next_state)
  values (new.id, new.source_id, event_action, old_state, new_state);

  return new;
end;
$$;

drop trigger if exists sightings_audit_after_write on public.sightings;
create trigger sightings_audit_after_write
after insert or update on public.sightings
for each row execute function public.audit_sighting_change();

revoke all on function public.audit_sighting_change() from public;

comment on table public.sighting_audit_events is
  'Append-only snapshots of public-facing sighting changes; raw source payloads and reporter data are intentionally excluded.';
