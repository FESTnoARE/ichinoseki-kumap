create extension if not exists pgcrypto;
create extension if not exists postgis;

create type public.sighting_verification as enum (
  'official',
  'unverified',
  'corrected',
  'withdrawn'
);

create type public.location_precision as enum (
  'exact',
  'block',
  'area',
  'region',
  'unknown'
);

create type public.source_status as enum (
  'healthy',
  'stale',
  'unavailable',
  'not_connected'
);

create table public.data_sources (
  id text primary key,
  name text not null,
  canonical_url text not null,
  status public.source_status not null default 'not_connected',
  last_success_at timestamptz,
  last_attempt_at timestamptz,
  last_error text,
  reuse_permission text not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.sightings (
  id uuid primary key default gen_random_uuid(),
  source_id text not null references public.data_sources(id),
  external_id text,
  region text not null check (region in (
    'ichinoseki','hanaizumi','daito','senmaya',
    'higashiyama','murone','kawasaki','fujisawa'
  )),
  locality text,
  observed_at timestamptz,
  published_at timestamptz,
  fetched_at timestamptz not null default now(),
  summary text not null,
  raw_text text,
  location public.geography(point, 4326),
  location_precision public.location_precision not null default 'unknown',
  verification public.sighting_verification not null default 'official',
  source_url text not null,
  content_hash text not null,
  withdrawn_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (source_id, external_id),
  unique (source_id, content_hash),
  check (
    (location is null and location_precision in ('region','unknown'))
    or location is not null
  )
);

create index sightings_region_observed_idx
  on public.sightings (region, observed_at desc nulls last);
create index sightings_location_idx
  on public.sightings using gist (location);
create index sightings_source_fetched_idx
  on public.sightings (source_id, fetched_at desc);

create table public.ingestion_runs (
  id uuid primary key default gen_random_uuid(),
  source_id text not null references public.data_sources(id),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null check (status in ('running','succeeded','failed','skipped')),
  records_seen integer not null default 0,
  records_inserted integer not null default 0,
  error_message text
);

insert into public.data_sources (id, name, canonical_url, reuse_permission)
values
  ('ichinoseki-city-mail', '一関市 いちのせきメール', 'https://www.city.ichinoseki.iwate.jp/syobo/119/syutsuzyou.html', 'pending'),
  ('ichinoseki-e-map', '一関市 いちのせきeマップ', 'https://ichinoseki.geogeo.jp/', 'restricted_personal_use_only'),
  ('iwate-bears', '岩手県 Bears', 'https://www.pref.iwate.jp/kurashikankyou/shizen/yasei/1049881/1096154.html', 'pending')
on conflict (id) do nothing;

-- Do not enable public read access until source redistribution rights and RLS policies are approved.
