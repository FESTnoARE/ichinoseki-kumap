# Deployment and environment configuration

## Runtime
- Node.js 20.9 or later
- Next.js 16.5.x
- PostgreSQL with PostGIS, using a Supabase-compatible project

## Environment variables

Copy `.env.example` to `.env.local` for local development.

| Variable | Purpose |
| --- | --- |
| `SUPABASE_URL` | Supabase project URL for the current server runtime |
| `SUPABASE_ANON_KEY` | Public/anon key used server-side to read the permission-filtered public views |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL embedded in the GitHub Pages static build |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public/anon key embedded in the GitHub Pages static build to read only the permission-filtered public views |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only credential used only for permission-gated ingestion writes |

For GitHub Pages, configure the two `NEXT_PUBLIC_` values as repository Actions variables or build environment values. They are public by design and must never grant access beyond the sanitized read views. If they are absent, the static app shows an honest unconfigured empty feed.

**Security requirements**
- Never prefix the service-role key with `NEXT_PUBLIC_`.
- Never commit a real key or include it in client-side code.
- The feed uses `SUPABASE_ANON_KEY` or its Pages build-time public counterpart against narrowly scoped public views. The feed view returns only records whose source has `reuse_permission = 'approved'`, and it excludes withdrawn records. Both public views expose only the fields required by the UI.
- `SUPABASE_SERVICE_ROLE_KEY` is reserved for server-side ingestion writes after the source registry permission gate passes; it is not used by public read endpoints.
- Migration `0004_public_read_views.sql` enables RLS on base tables, revokes direct table access from `anon` and `authenticated`, and grants read access only to sanitized views. The public feed view is empty until a source's reuse permission is explicitly recorded as `approved`.
- Before production, keep the public anon key limited to the two vetted views, retain the service-role key only in server-side secrets, and add request rate limiting and monitoring.

## Database setup
1. Create a Supabase project with PostGIS enabled.
2. Apply migrations in order: `0001_initial_schema.sql`, `0002_ingestion_audit.sql`, `0003_persist_sightings.sql`, `0004_public_read_views.sql`, and finally `0005_source_freshness.sql`.
3. The third migration adds the atomic `persist_sighting(jsonb)` RPC. It constructs PostGIS geography server-side, serializes identity matching to avoid duplicate races, and is executable only by `service_role`. The audit trigger and RPC explicitly include the Supabase `extensions` schema in their restricted search paths so PostGIS functions can be resolved.
4. Configure `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` in the server environment. Only the anon key is used by public read endpoints.
5. Apply `0005_source_freshness.sql` to configure optional per-source freshness SLAs. Leave the SLA NULL until the source's real publication cadence and permitted polling frequency are verified; NULL is not equivalent to fresh.
6. Keep all source adapters disabled until written reuse permission is documented.
7. After permission approval, enable only the relevant source and verify ingestion run metrics, audit events, and source status.
8. Confirm the API returns only approved, non-withdrawn records.

Without the environment variables, the API or static app returns an honest empty feed and does not show demo or fabricated sightings. The UI and PWA remain usable.

## GitHub Pages static build
The GitHub Pages build uses Next.js static export and the project-site base path `/ichinoseki-kumap/`. It reads the public Supabase views directly from the browser using only the two `NEXT_PUBLIC_` values above. Server-only Route Handlers are not available on GitHub Pages. The existing runtime build remains separate.

## Database migration verification
- `npm test` includes static migration-contract checks for enum/constraint alignment, PostGIS search paths, audit/RLS setup, RPC grants, identity matching, withdrawal protection, and public-view permissions.
- CI starts a disposable Supabase/PostGIS database, applies all migrations from an empty database, then runs `supabase/tests/persistence_smoke.sql` against it. This verifies inserts, updates, GeoJSON coordinate order, conflicting identities, withdrawn-record protection, audit events, approved-source filtering, and anonymous-role access restrictions.
- Before production rollout, repeat the smoke test against a separate non-production project. Do not use real sightings or enable source ingestion for this verification.

## CI
The GitHub Actions workflow runs the application checks, a GitHub Pages static-export build, and a separate disposable local Supabase/PostGIS migration-and-permission smoke-test job. The application checks include:
- `npm install`
- `npm run lint`
- `npm test`
- `npm audit --audit-level=moderate`
- `npm run build`
- `npm run build:pages`

A dependency vulnerability at moderate severity or above fails CI.
