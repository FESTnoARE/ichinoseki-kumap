-- Separate public, permission-filtered reads from privileged ingestion access.
-- Base tables are private to server-side roles; anonymous clients read only vetted views.

alter table public.sightings enable row level security;
alter table public.data_sources enable row level security;
alter table public.ingestion_runs enable row level security;
alter table public.regions enable row level security;
alter table public.region_aliases enable row level security;

revoke all on table
  public.sightings,
  public.data_sources,
  public.ingestion_runs,
  public.regions,
  public.region_aliases,
  public.sighting_audit_events
from public, anon, authenticated;

create or replace view public.public_sightings
with (security_barrier = true)
as
select
  s.id,
  s.region,
  s.category,
  s.summary,
  s.locality,
  s.observed_at,
  s.published_at,
  s.fetched_at,
  s.verification,
  s.source_url,
  s.location_precision,
  s.location,
  d.name as source_name
from public.sightings as s
join public.data_sources as d on d.id = s.source_id
where d.reuse_permission = 'approved'
  and s.withdrawn_at is null
  and s.verification <> 'withdrawn';

create or replace view public.public_source_status
with (security_barrier = true)
as
select id, status, last_success_at
from public.data_sources;

revoke all on public.public_sightings from public, anon, authenticated;
revoke all on public.public_source_status from public, anon, authenticated;
grant select on public.public_sightings to anon, authenticated;
grant select on public.public_source_status to anon, authenticated;

comment on view public.public_sightings is
  'Public feed projection. Includes only records from sources with documented reuse_permission=approved; withdrawn records are excluded.';
comment on view public.public_source_status is
  'Minimal public source health projection; excludes canonical URLs, permission notes, and internal error details.';

notify pgrst, 'reload schema';
