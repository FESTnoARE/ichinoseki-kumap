-- Derive public stale status from a source-specific freshness threshold.
-- NULL means no freshness SLA has been agreed/configured; never invent one.
alter table public.data_sources
  add column if not exists freshness_sla_minutes integer
  check (freshness_sla_minutes is null or freshness_sla_minutes between 1 and 43200);

create or replace view public.public_source_status
with (security_barrier = true)
as
select
  id,
  case
    when status = 'healthy' and freshness_sla_minutes is null
    then 'freshness_unconfigured'
    when status = 'healthy'
      and freshness_sla_minutes is not null
      and (
        last_success_at is null
        or last_success_at < now() - make_interval(mins => freshness_sla_minutes)
      )
    then 'stale'::public.source_status
    else status::text
  end as status,
  last_success_at
from public.data_sources;

comment on column public.data_sources.freshness_sla_minutes is
  'Configured maximum age of a successful retrieval in minutes. NULL means no agreed freshness threshold; it does not imply current data.';

comment on view public.public_source_status is
  'Minimal public source health projection. Healthy sources are reported stale after their configured freshness threshold; NULL thresholds are not inferred.';
notify pgrst, 'reload schema';
