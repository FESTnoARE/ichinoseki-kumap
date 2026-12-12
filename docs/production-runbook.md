# Production rollout runbook

This runbook prepares a controlled first deployment. It does not authorize source ingestion, public data reuse, or production database changes by itself.

## Current release gate

Do not announce the feed as live until all of the following are true:

- [ ] Both CI jobs pass, including the disposable Supabase/PostGIS integration test.
- [ ] A separate staging Supabase project has received migrations in order and passed the smoke test.
- [ ] The production data owner has approved the schema migration and a recoverable backup exists.
- [ ] Written reuse permission is recorded for every source to be ingested. A source remains disabled otherwise.
- [ ] Public feed behavior is verified with approved, pending, and withdrawn test records.
- [ ] Rate limiting, error monitoring, backup retention, and an incident contact are configured.
- [ ] A production rollback/recovery operator is identified.

## 1. Prepare Supabase

1. Create separate staging and production projects. Enable PostGIS in both.
2. Enable database backups and confirm the retention window and restore procedure.
3. Restrict database network access and Supabase organization access to necessary operators.
4. Apply migrations \`0001_initial_schema.sql\` through \`0004_public_read_views.sql\` to staging in order, using the Supabase CLI migration history workflow once linked. Never apply migrations out of order.
5. Run the SQL smoke test against staging using a privileged database connection:
   \`psql "$STAGING_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/persistence_smoke.sql\`
6. Confirm the test rolls back its fixture data and leaves no test sightings behind.

Do not run the smoke test against production. It is designed for disposable/non-production verification.

## 1.1 Repeatable staging migration commands

Run these from the repository root with the Supabase CLI authenticated as the staging project operator. Replace the placeholder with the staging project's project reference; never use the production reference during this exercise.

```sh
supabase login
supabase link --project-ref <STAGING_PROJECT_REF>
supabase migration list
supabase db push --dry-run
supabase db push
```

Review the dry-run output before applying. Confirm the linked project reference in the CLI output and dashboard before the real push. Then run the staging-only SQL smoke test from section 1 using a privileged database connection. Do not store the database password in shell history or commit it.

## 3.1 Verify the public API using the anon key

After staging migrations and fixture setup, verify the two public projections using only the anon key. The service-role key is not needed for these requests.

```sh
export STAGING_SUPABASE_URL="https://<STAGING_PROJECT_REF>.supabase.co"
export STAGING_SUPABASE_ANON_KEY="<STAGING_ANON_KEY>"

curl --fail-with-body --silent --show-error \
  "$STAGING_SUPABASE_URL/rest/v1/public_sightings?select=id,region,category,verification,source_name&limit=5" \
  -H "apikey: $STAGING_SUPABASE_ANON_KEY" \
  -H "Authorization: Bearer $STAGING_SUPABASE_ANON_KEY"

curl --fail-with-body --silent --show-error \
  "$STAGING_SUPABASE_URL/rest/v1/public_source_status?select=id,status,last_success_at&limit=20" \
  -H "apikey: $STAGING_SUPABASE_ANON_KEY" \
  -H "Authorization: Bearer $STAGING_SUPABASE_ANON_KEY"
```

Use non-sensitive staging fixtures to verify that an unapproved source and withdrawn records do not appear in the first response. The second response must contain only source ID, status, and last successful retrieval time. A successful HTTP response alone is not proof that the row-level publication rules are correct; compare the results with the staging fixtures.

## 2. Configure application secrets

Set these as server-side deployment secrets:

- \`SUPABASE_URL\`: project API URL.
- \`SUPABASE_ANON_KEY\`: public/anon key used by server-side read requests to the two sanitized views.
- \`SUPABASE_SERVICE_ROLE_KEY\`: service-role secret used by server-side ingestion persistence only.

Never set the service-role secret as a \`NEXT_PUBLIC_*\` variable, commit it, print it in logs, or provide it to browser code. Do not use a database password as an application API key. Rotate any credential that may have been exposed.

Deploy first with all source adapters disabled. With no approved source, the public feed is expected to be empty; this is safer than publishing unverified or unauthorized records.

## 3. Verify the public access boundary

Use a staging project and non-sensitive fixture data.

- Anonymous requests can select from \`public.public_sightings\` and \`public.public_source_status\`.
- Anonymous and authenticated roles cannot select from base tables such as \`sightings\`, \`data_sources\`, \`ingestion_runs\`, or \`sighting_audit_events\`.
- The public sighting projection contains only the documented UI fields.
- A source whose \`reuse_permission\` is not \`approved\` contributes no public sightings.
- Records with \`withdrawn_at\` set or \`verification = 'withdrawn'\` are absent from the public view.
- The source status projection contains no canonical URLs, permission notes, or internal error details.
- The service-role key is absent from browser bundles and public runtime configuration.

Do not weaken the view predicates or grant direct table access to fix a public API query. Change the projection deliberately and add a regression test instead.

## 4. Enable a source

For each source independently:

1. Record written permission, permitted fields, allowed purpose, attribution, retention, update frequency, and redistribution restrictions in the source assessment documentation.
2. Implement and test an adapter that respects the source's documented access method and rate limits. Do not scrape a source whose terms or permission do not allow it.
3. Keep the adapter disabled until the permission gate and review are complete.
4. Run a small staging ingestion and inspect \`ingestion_runs\`, \`sighting_audit_events\`, and source health.
5. Verify location precision, dates, duplicates, correction/withdrawal behavior, and public projection output.
6. Enable production ingestion only after separate approval and verify the first run manually.

An empty feed, delayed source, or failed ingestion must never be described as evidence that an area is safe.

## 5. Operate and monitor

Monitor at minimum:

- ingestion run status, completeness, rejected records, and last successful retrieval;
- configured `data_sources.freshness_sla_minutes` for each enabled source, including the documented basis for its threshold;
- source status transitions: complete successful run -> healthy, incomplete run -> stale, failed run -> unavailable, and elapsed configured freshness SLA -> stale;
- alert on stale/unavailable enabled sources and on a missing successful run; never interpret a NULL freshness threshold as proof of freshness;
- API error rates and response latency;
- database availability, connection pressure, and backup status;
- unexpected changes to source permission or adapter enablement.

Keep raw source payloads and personal information out of logs. Limit retention of operational warnings and avoid exposing internal error text through public views. Add request rate limiting at the application or edge layer before inviting broad public traffic.

## 6. Rollback and incident response

- For an ingestion problem, disable the affected adapter first. Do not delete source records or rewrite audit history as an initial response.
- For a bad public release, roll back the application deployment to the previous known-good build.
- For a schema problem, stop ingestion and assess a forward-fix or restore with the database operator. Do not assume a migration can be safely reversed.
- If a credential is exposed, revoke/rotate it immediately, update deployment secrets, and review access logs.
- If a source requests correction or withdrawal, preserve the audit trail and use the controlled withdrawal/correction path. Verify the public view no longer exposes withdrawn material.
- Record the incident timeline, affected source/records, user impact, and remediation.

## 7. Go-live decision

The product owner and deployment operator should explicitly approve the first public release after staging verification. Until then, this repository is a deployable foundation, not a live bear-alert service. It does not replace official emergency guidance or guarantee complete/real-time sightings.

## 5.1 Configure and verify source freshness

Set `freshness_sla_minutes` only after confirming the source's actual publication cadence, permitted polling frequency, and operational expectations. Do not choose a shorter polling interval than the source permits. Keep it NULL while those facts are unknown.

The public `public_source_status` projection computes stale status from the configured threshold without exposing internal error details. Verify in staging that:
- a healthy source with a last success older than its threshold is returned as stale;
- a new complete successful retrieval updates `last_success_at` and returns the source to healthy;
- partial retrieval does not advance `last_success_at`;
- failed retrieval is unavailable and retains the previous successful timestamp.

The current application does not yet include an alert delivery channel. Until monitoring/alerting is configured, an operator must inspect source status and ingestion runs as part of the agreed operational schedule. Do not describe automatic alerting as active.

## 5.2 Scheduled source health monitoring

The repository includes `.github/workflows/source-health-monitor.yml`. It checks the sanitized `public_source_status` projection every 30 minutes and can also be started with `workflow_dispatch`.

Before expecting a result, configure repository Actions secrets:

- `SUPABASE_URL`: the staging or production project's API URL.
- `SUPABASE_ANON_KEY`: that project's anon key. The monitor does not require the service-role key.

The monitor:
- queries only `id,status,last_success_at` from the public projection;
- fails the workflow when any source is `stale` or `unavailable`;
- reports `freshness_unconfigured` and `not_connected` separately as notices, not as healthy/current;
- fails closed for HTTP errors, malformed responses, and empty status results;
- uses an 8-second request timeout and does not write to the database.

GitHub Actions scheduled workflows run from the repository's default branch. The workflow is present on `main`, so GitHub's scheduled trigger is eligible to run from the default branch. Configure `SUPABASE_URL` and `SUPABASE_ANON_KEY` repository secrets before relying on it; without them, the workflow exits successfully with an explicit skipped notice. Use **Actions → Source health monitor → Run workflow** to test it manually after configuring the secrets.

A failed workflow is a monitoring signal, not a guaranteed page or message. Configure GitHub Actions failure notifications for the responsible operators, or connect an approved alert destination before production launch. The monitor is intentionally read-only and does not retry ingestion, alter source status, or enable any adapter.

When repository secrets are absent, the workflow records a skipped check rather than generating a misleading failure. Configure secrets before relying on monitoring. The current registry has all ingestion adapters disabled; the monitor can validate database connectivity and source-state reporting, but it cannot prove that external feeds are being collected.

## 4.1 Source onboarding approval record

Use `docs/source-assessment-template.md` for every source before implementing or enabling its adapter. Keep permission evidence in an access-controlled operational location; do not commit private correspondence, credentials, or personal data.

The runtime permission gate requires both:
- `reusePermission === "approved"` plus a complete `reuseApproval` record containing a valid approval date, reviewer, access-controlled evidence reference, and all five scopes (collection, storage, processing, publication, redistribution); and
- `ingestionEnabled === true`, an explicit operational enablement.

Setting only one cannot run an adapter. The adapter registry and runner both filter on both conditions, and persistence repeats the permission check before making a database request. Keep these changes separate: first deploy an approved-but-disabled adapter and its tests, then enable it only after staging verification and an explicit operator decision.

For permission changes or expiry, disable ingestion first, remove or suspend the adapter registration as appropriate, and review already published records and retention obligations. Do not assume that permission to view a source implies permission to republish its contents.

## 2.1 Global ingestion kill switch

Set `SOURCE_INGESTION_ENABLED` only as a server-side runtime environment variable. The application fails closed unless its value is exactly `true`. Leave it unset in development, CI, and every deployment that has not passed source-specific approval and staging verification.

This global switch is an additional stop control; it does not replace the per-source written permission evidence, the five approved reuse scopes, or `ingestionEnabled`. Even direct adapter execution and persistence are blocked while the global switch is off. To stop all source collection during an incident, remove the variable or set it to `false` and redeploy/restart the runtime so the process receives the change. Verify the internal readiness report shows `global_ingestion_disabled` for otherwise-ready sources.

Do not set the switch to true merely to test the deployment. Tests temporarily enable it only inside isolated test processes and restore the previous environment.
