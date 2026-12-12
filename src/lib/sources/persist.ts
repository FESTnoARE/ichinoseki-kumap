import "server-only";
import { assertSourceAdapterMayRun, type AdapterRecord, type AdapterResult } from "./adapter.ts";
import { normalizeAdapterResult } from "./normalize.ts";

type FetchLike = typeof fetch;
type IngestionSummary = {
  runId: string;
  recordsSeen: number;
  recordsInserted: number;
  recordsUpdated: number;
  recordsRejected: number;
  recordsIgnoredWithdrawn: number;
  completeness: "complete" | "partial";
  warnings: string[];
};

function databaseConfig() {
  const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Sighting database is not configured.");
  return { url, key };
}

function databaseRequest(fetcher: FetchLike, url: string, key: string, path: string, init: RequestInit = {}) {
  return fetcher(`${url}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      ...init.headers,
    },
    cache: "no-store",
  });
}

function toDatabaseRow(sourceId: string, fetchedAt: string, record: AdapterRecord) {
  return {
    source_id: sourceId,
    external_id: record.externalId,
    region: record.region,
    locality: record.locality,
    observed_at: record.observedAt,
    published_at: record.publishedAt,
    fetched_at: fetchedAt,
    category: record.category,
    summary: record.summary,
    location: record.location
      ? {
          type: "Point",
          coordinates: [record.location.longitude, record.location.latitude],
        }
      : null,
    location_precision: record.location?.precision ?? "region",
    verification: record.verification,
    source_url: record.sourceUrl,
    content_hash: record.contentHash,
  };
}

/**
 * Persist a normalized source batch. Each record is atomically matched and
 * written by the database RPC; permission is checked before any DB request.
 */
export async function persistAdapterResult(
  sourceId: string,
  result: AdapterResult,
  fetcher: FetchLike = fetch,
): Promise<IngestionSummary> {
  assertSourceAdapterMayRun(sourceId);
  const normalized = normalizeAdapterResult(sourceId, result);
  const { url, key } = databaseConfig();

  const startResponse = await databaseRequest(fetcher, url, key, "ingestion_runs", {
    method: "POST",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({
      source_id: sourceId,
      started_at: new Date().toISOString(),
      status: "running",
      records_seen: result.records.length,
    }),
  });
  if (!startResponse.ok) throw new Error(`Could not start ingestion run: ${startResponse.status}`);
  const started = await startResponse.json() as Array<{ id: string }>;
  const runId = started[0]?.id;
  if (!runId) throw new Error("Database did not return an ingestion run ID.");

  let recordsInserted = 0;
  let recordsUpdated = 0;
  let recordsIgnoredWithdrawn = 0;
  let recordsRejected = normalized.rejectedCount;
  const warnings = [...normalized.warnings];

  try {
    for (const record of normalized.records) {
      try {
        const response = await databaseRequest(fetcher, url, key, "rpc/persist_sighting", {
          method: "POST",
          headers: { Prefer: "return=representation" },
          body: JSON.stringify({ p_sighting: toDatabaseRow(sourceId, normalized.fetchedAt, record) }),
        });
        if (!response.ok) throw new Error(`Atomic sighting persistence failed with status ${response.status}`);
        const resultRows = await response.json() as Array<{ sighting_id: string; operation: string }>;
        const operation = resultRows[0]?.operation;
        if (operation === "inserted") recordsInserted += 1;
        else if (operation === "updated") recordsUpdated += 1;
        else if (operation === "ignored_withdrawn") recordsIgnoredWithdrawn += 1;
        else throw new Error("Database returned an unknown persistence operation.");
      } catch (error) {
        recordsRejected += 1;
        warnings.push(error instanceof Error ? error.message.slice(0, 500) : "Unknown record persistence error.");
      }
    }

    const completeness = normalized.completeness === "complete" && recordsRejected === 0
      ? "complete"
      : "partial";
    const now = new Date().toISOString();
    const finishResponse = await databaseRequest(fetcher, url, key, `ingestion_runs?id=eq.${encodeURIComponent(runId)}`, {
      method: "PATCH",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({
        finished_at: now,
        status: "succeeded",
        records_inserted: recordsInserted,
        records_updated: recordsUpdated,
        records_rejected: recordsRejected,
        completeness,
        warnings: warnings.slice(0, 50),
      }),
    });
    if (!finishResponse.ok) throw new Error(`Could not finish ingestion run: ${finishResponse.status}`);

    const sourceStatusResponse = await databaseRequest(fetcher, url, key, `data_sources?id=eq.${encodeURIComponent(sourceId)}`, {
      method: "PATCH",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({
        status: "healthy",
        last_success_at: now,
        last_attempt_at: now,
        last_error: null,
        updated_at: now,
      }),
    });
    if (!sourceStatusResponse.ok) throw new Error(`Could not update source health: ${sourceStatusResponse.status}`);

    return {
      runId,
      recordsSeen: result.records.length,
      recordsInserted,
      recordsUpdated,
      recordsRejected,
      recordsIgnoredWithdrawn,
      completeness,
      warnings: warnings.slice(0, 50),
    };
  } catch (error) {
    const now = new Date().toISOString();
    await databaseRequest(fetcher, url, key, `data_sources?id=eq.${encodeURIComponent(sourceId)}`, {
      method: "PATCH",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({
        status: "unavailable",
        last_attempt_at: now,
        last_error: error instanceof Error ? error.message.slice(0, 500) : "Unknown ingestion failure.",
        updated_at: now,
      }),
    }).catch(() => undefined);
    await databaseRequest(fetcher, url, key, `ingestion_runs?id=eq.${encodeURIComponent(runId)}`, {
      method: "PATCH",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({
        finished_at: now,
        status: "failed",
        records_inserted: recordsInserted,
        records_updated: recordsUpdated,
        records_rejected: recordsRejected,
        completeness: "partial",
        warnings: [...warnings, error instanceof Error ? error.message.slice(0, 500) : "Unknown ingestion failure."].slice(0, 50),
      }),
    }).catch(() => undefined);
    throw error;
  }
}
