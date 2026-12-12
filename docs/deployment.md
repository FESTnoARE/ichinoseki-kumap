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
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only credential used by the API route to read approved sightings |

**Security requirements**
- Never prefix the service-role key with `NEXT_PUBLIC_`.
- Never commit a real key or include it in client-side code.
- The API route performs read-only queries, applies validated filters, excludes withdrawn records, and caps each response at 100 rows.
- The current migration deliberately does not enable public table reads or define permissive RLS policies.
- Before production, replace the broad service-role credential with a least-privilege read-only database role or a vetted server-side view/RPC, and add request rate limiting and monitoring.

## Database setup
1. Create a Supabase project with PostGIS enabled.
2. Apply `supabase/migrations/0001_initial_schema.sql`.
3. Configure the two environment variables above in the server environment.
4. Insert only records from sources whose reuse terms have been approved.
5. Confirm the API returns only approved, non-withdrawn records.

Without the environment variables, the API returns an honest empty feed and does not show demo or fabricated sightings. The UI and PWA remain usable.

## CI
The GitHub Actions workflow runs:
- `npm install`
- `npm run lint`
- `npm test`
- `npm audit --audit-level=moderate`
- `npm run build`

A dependency vulnerability at moderate severity or above fails CI.
