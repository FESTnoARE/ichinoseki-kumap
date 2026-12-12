# Deployment and environment configuration

## Runtime
- Node.js 20.9 or later
- Next.js 16.5.x
- PostgreSQL with PostGIS, using a Supabase-compatible project

## Environment variables

Copy `.env.example` to `.env.local` for local development.

| Variable | Purpose |
| --- | --- |
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only credential used by API reads, live source health, and permission-gated ingestion writes |

**Security requirements**
- Never prefix the service-role key with `NEXT_PUBLIC_`.
- Never commit a real key or include it in client-side code.
- The feed API applies validated filters, excludes withdrawn records, and caps each response at 100 rows. The same server-only key is also used for live source health and ingestion writes only after the source registry permission gate passes.
- The current migration deliberately does not enable public table reads or define permissive RLS policies.
- Before production, replace the broad service-role credential with a least-privilege read-only database role or a vetted server-side view/RPC, and add request rate limiting and monitoring.

## Database setup
1. Create a Supabase project with PostGIS enabled.
2. Apply migrations in order: `0001_initial_schema.sql`, `0002_ingestion_audit.sql`, then `0003_persist_sightings.sql`.
3. The third migration adds the atomic `persist_sighting(jsonb)` RPC. It constructs PostGIS geography server-side, serializes identity matching to avoid duplicate races, and is executable only by `service_role`. The audit trigger and RPC explicitly include the Supabase `extensions` schema in their restricted search paths so PostGIS functions can be resolved.
4. Configure the two environment variables above in the server environment.
5. Keep all source adapters disabled until written reuse permission is documented.
6. After permission approval, enable only the relevant source and verify ingestion run metrics, audit events, and source status.
7. Confirm the API returns only approved, non-withdrawn records.

Without the environment variables, the API returns an honest empty feed and does not show demo or fabricated sightings. The UI and PWA remain usable.

## Database migration verification
- `npm test` includes static migration-contract checks for enum/constraint alignment, PostGIS search paths, audit/RLS setup, RPC grants, identity matching, withdrawal protection, and persistence metrics.
- These checks do not execute SQL against PostgreSQL and are not a substitute for applying migrations to a disposable Supabase/PostGIS project.
- Before production rollout, apply all migrations to a non-production project and run insert, update, duplicate, conflicting-identity, withdrawn-record, and audit-trigger smoke tests. Do not use real sightings or enable source ingestion for this verification.

## CI
The GitHub Actions workflow runs the application checks and starts a disposable local Supabase/PostGIS stack to apply all migrations from an empty database. The application checks include:
- `npm install`
- `npm run lint`
- `npm test`
- `npm audit --audit-level=moderate`
- `npm run build`

A dependency vulnerability at moderate severity or above fails CI.
