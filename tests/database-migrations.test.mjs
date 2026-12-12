import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = (name) => readFileSync(new URL(`../supabase/migrations/${name}`, import.meta.url), "utf8");
const initial = migration("0001_initial_schema.sql");
const audit = migration("0002_ingestion_audit.sql");
const persistence = migration("0003_persist_sightings.sql");
const publicReads = migration("0004_public_read_views.sql");
const sourceFreshness = migration("0005_source_freshness.sql");
const feedRepository = readFileSync(new URL("../src/lib/sightings/repository.ts", import.meta.url), "utf8");
const sourceRegistry = readFileSync(new URL("../src/lib/sources/registry.ts", import.meta.url), "utf8");

test("database migrations define the values used by ingestion and public source health", () => {
  for (const value of ["'official'", "'media'", "'unverified'", "'corroborated'", "'corrected'", "'withdrawn'"]) {
    assert.ok(initial.includes(value), `missing verification value ${value}`);
  }
  for (const value of ["'sighting'", "'trace'", "'damage'", "'advisory'"]) {
    assert.ok(initial.includes(value), `missing category value ${value}`);
  }
  for (const value of ["'exact'", "'block'", "'area'", "'region'", "'unknown'"]) {
    assert.ok(initial.includes(value), `missing location precision ${value}`);
  }
  for (const value of ["'healthy'", "'stale'", "'unavailable'", "'not_connected'"]) {
    assert.ok(initial.includes(value), `missing source status ${value}`);
  }
  assert.match(initial, /unique\s*\(source_id, external_id\)/i);
  assert.match(initial, /unique\s*\(source_id, content_hash\)/i);
});

test("audit trigger can resolve PostGIS functions under its restricted search path", () => {
  assert.match(audit, /security definer\s+set search_path = public, extensions/i);
  assert.match(audit, /create trigger sightings_audit_after_write/i);
  assert.match(audit, /alter table public\.sighting_audit_events enable row level security/i);
  assert.match(audit, /revoke all on function public\.audit_sighting_change\(\) from public/i);
});

test("persistence RPC is service-role-only and protects identity and withdrawal invariants", () => {
  assert.match(persistence, /security definer\s+set search_path = public, extensions/i);
  assert.match(persistence, /revoke all on function public\.persist_sighting\(jsonb\) from public, anon, authenticated/i);
  assert.match(persistence, /grant execute on function public\.persist_sighting\(jsonb\) to service_role/i);
  assert.match(persistence, /external ID and content hash identify different sightings/i);
  assert.match(persistence, /v_existing\.withdrawn_at is not null or v_existing\.verification = 'withdrawn'/i);
  assert.match(persistence, /coordinates'\)->>0\)::double precision/i);
  assert.match(persistence, /coordinates'\)->>1\)::double precision/i);
  assert.match(persistence, /order by keys\.lock_key/i);
});

test("ingestion audit metrics match the fields written by the persistence service", () => {
  for (const column of ["records_updated", "records_rejected", "completeness", "warnings"]) {
    assert.match(audit, new RegExp(`add column if not exists ${column}\\b`, "i"));
  }
  assert.match(audit, /completeness in \('complete', 'partial'\)/i);
});

test("PL/pgSQL function bodies use balanced dollar-quote delimiters", () => {
  assert.match(audit, /as \$\$[\s\S]*?end;\s*\$\$;/i);
  assert.match(persistence, /as \$\$[\s\S]*?end;\s*\$\$;/i);
  assert.doesNotMatch(audit, /as \$\s*\n\s*declare/i);
});

test("public read migration keeps base tables private and exposes permission-filtered views only", () => {
  for (const table of ["sightings", "data_sources", "ingestion_runs", "regions", "region_aliases"]) {
    assert.ok(publicReads.includes(`alter table public.${table} enable row level security`));
  }
  assert.ok(publicReads.includes("revoke all on table"));
  assert.ok(publicReads.includes("from public, anon, authenticated"));
  assert.ok(publicReads.includes("create or replace view public.public_sightings"));
  assert.ok(publicReads.includes("s.region"));
  assert.ok(publicReads.includes("reuse_permission = 'approved'"));
  assert.ok(publicReads.includes("s.withdrawn_at is null"));
  assert.ok(publicReads.includes("s.verification <> 'withdrawn'"));
  assert.ok(publicReads.includes("create or replace view public.public_source_status"));
  assert.ok(publicReads.includes("select id, status, last_success_at"));
  assert.ok(publicReads.includes("grant select on public.public_sightings to anon, authenticated"));
  assert.ok(publicReads.includes("grant select on public.public_source_status to anon, authenticated"));
});

test("public API reads use only the anon key and approved projection views", () => {
  assert.ok(feedRepository.includes("process.env.SUPABASE_ANON_KEY"));
  assert.doesNotMatch(feedRepository, /SUPABASE_SERVICE_ROLE_KEY/);
  assert.ok(feedRepository.includes("rest/v1/public_sightings"));
  assert.ok(sourceRegistry.includes("process.env.SUPABASE_ANON_KEY"));
  assert.doesNotMatch(sourceRegistry, /SUPABASE_SERVICE_ROLE_KEY/);
  assert.ok(sourceRegistry.includes("rest/v1/public_source_status"));
});

test("source freshness is derived only from explicitly configured thresholds", () => {
  assert.match(sourceFreshness, /add column if not exists freshness_sla_minutes integer/i);
  assert.match(sourceFreshness, /freshness_sla_minutes is null or freshness_sla_minutes between 1 and 43200/i);
  assert.match(sourceFreshness, /status = 'healthy'/i);
  assert.match(sourceFreshness, /drop view public\.public_source_status/i);
  assert.match(sourceFreshness, /create view public\.public_source_status/i);
  assert.match(sourceFreshness, /then 'freshness_unconfigured'::text/i);
  assert.match(sourceFreshness, /then 'freshness_unconfigured'::text/i);
  assert.match(sourceFreshness, /then 'stale'::text/i);
  assert.match(sourceFreshness, /else status::text/i);
  assert.match(sourceFreshness, /last_success_at < now\(\) - make_interval\(mins => freshness_sla_minutes\)/i);
  assert.match(sourceFreshness, /NULL means no agreed freshness threshold/i);
  assert.match(sourceFreshness, /select\s+id,[\s\S]*last_success_at[\s\S]*from public\.data_sources/i);
});
