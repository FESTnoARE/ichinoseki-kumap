create extension if not exists pgcrypto;
create extension if not exists postgis;

create type public.sighting_verification as enum (
  'official',
  'media',
  'unverified',
  'corroborated',
  'corrected',
  'withdrawn'
);

create type public.sighting_category as enum (
  'sighting',
  'trace',
  'damage',
  'advisory'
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

create table public.regions (
  id text primary key check (id in (
    'ichinoseki','hanaizumi','daito','senmaya',
    'higashiyama','murone','kawasaki','fujisawa'
  )),
  name text not null,
  sort_order smallint not null unique,
  center_lat double precision not null,
  center_lon double precision not null,
  default_zoom smallint not null
);

insert into public.regions (id, name, sort_order, center_lat, center_lon, default_zoom)
values
  ('ichinoseki', '一関', 1, 38.934, 141.126, 12),
  ('hanaizumi', '花泉', 2, 38.832, 141.176, 12),
  ('daito', '大東', 3, 39.027, 141.327, 12),
  ('senmaya', '千厩', 4, 38.927, 141.338, 12),
  ('higashiyama', '東山', 5, 38.993, 141.249, 12),
  ('murone', '室根', 6, 38.923, 141.454, 12),
  ('kawasaki', '川崎', 7, 38.899, 141.281, 12),
  ('fujisawa', '藤沢', 8, 38.858, 141.352, 12)
on conflict (id) do nothing;

create table public.region_aliases (
  alias text primary key,
  region_id text not null references public.regions(id) on delete cascade,
  match_mode text not null default 'prefix' check (match_mode in ('exact','prefix'))
);

insert into public.region_aliases (alias, region_id, match_mode)
values
  ('一関地域', 'ichinoseki', 'prefix'), ('一関', 'ichinoseki', 'prefix'),
  ('花泉町', 'hanaizumi', 'prefix'), ('花泉', 'hanaizumi', 'prefix'),
  ('大東町', 'daito', 'prefix'), ('大東', 'daito', 'prefix'),
  ('千厩町', 'senmaya', 'prefix'), ('千厩', 'senmaya', 'prefix'),
  ('東山町', 'higashiyama', 'prefix'), ('東山', 'higashiyama', 'prefix'),
  ('室根町', 'murone', 'prefix'), ('室根', 'murone', 'prefix'),
  ('川崎町', 'kawasaki', 'prefix'), ('川崎', 'kawasaki', 'prefix'),
  ('藤沢町', 'fujisawa', 'prefix'), ('藤沢', 'fujisawa', 'prefix')
on conflict (alias) do nothing;

create table public.sightings (
  id uuid primary key default gen_random_uuid(),
  source_id text not null references public.data_sources(id),
  external_id text,
  region text not null references public.regions(id),
  locality text,
  observed_at timestamptz,
  published_at timestamptz,
  fetched_at timestamptz not null default now(),
  category public.sighting_category not null,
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
    or (location is not null and location_precision in ('exact','block','area'))
  )
);

create index sightings_region_observed_idx
  on public.sightings (region, observed_at desc nulls last);
create index sightings_region_category_observed_idx
  on public.sightings (region, category, observed_at desc nulls last);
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
  ('ichinoseki-city', '一関市 公式情報', 'https://www.city.ichinoseki.iwate.jp/archive/contents-119728', 'pending'),
  ('ichinoseki-e-map', '一関市 いちのせきeマップ', 'https://ichinoseki.geogeo.jp/', 'restricted_personal_use_only'),
  ('iwate-bears', '岩手県 Bears', 'https://www.pref.iwate.jp/kurashikankyou/shizen/yasei/1049881/1096154.html', 'pending')
on conflict (id) do nothing;

-- Do not enable public read access until source redistribution rights and RLS policies are approved.
