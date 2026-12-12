import { assertSourceAdapterMayRun, type AdapterRecord, type AdapterResult } from "./adapter.ts";
import { normalizeAdapterResult } from "./normalize.ts";

type FetchLike = typeof fetch;
type ExistingSighting = { id: string; external_id: string | null; content_hash: string };

type IngestionSummary = {
  runId: string;
  recordsSeen: number;
  recordsInserted: number;
  recordsUpdated: number;
  recordsRejected: number;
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

async function findExisting(
  fetcher: FetchLike,
  url: string,
  key: string,
  sourceId: string,
  record: AdapterRecord,
): Promise<ExistingSighting | null> {
  const lookup = async (column: "external_id" | "content_hash", value: string) => {
    const params = new URLSearchParams({
      select: "id,external_id,content_hash",
      source_id: `eq.${sourceId}`,
      [column]: `eq.${value}`,
      limit: "2",
    });
    const response = await databaseRequest(fetcher, url, key, `sightings?${params}`);
    if (!response.ok) throw new Error(`Sighting lookup failed with status ${response.status}`);
    const rows = await response.json() as ExistingSighting[];
    if (rows.length > 1) throw new Error(`Multiple existing sightings match ${column} for source ${sourceId}.`);
    return rows[0] ?? null;
  };

  const byExternalId = record.externalId ? await lookup("external_id", record.externalId) : null;
  const byHash = await lookup("content_hash", record.contentHash);
  if (byExternalId && byHash && byExternalId.id !== byHash.id) {
    throw new Error("External ID and content hash resolve to different existing records; manual reconciliation is required.");
  }
  return byExternalId ?? byHash;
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
    withdrawn_at: null,
  };
}

/**
 * Persist one normalized source batch. This is intentionally callable only by
 * a trusted server-side worker after the source registry grants ingestion.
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
  let recordsRejected = normalized.rejectedCount;
  const warnings = [...normalized.warnings];

  try {
    for (const record of normalized.records) {
      try {
        const existing = await findExisting(fetcher, url, key, sourceId, record);
        const row = toDatabaseRow(sourceId, normalized.fetchedAt, record);
        const response = existing
          ? await databaseRequest(fetcher, url, key, `sightings?id=eq.${encodeURIComponent(existing.id)}`, {
              method: "PATCH",
              headers: { Prefer: "return=minimal" },
              body: JSON.stringify(row),
            })
          : await databaseRequest(fetcher, url, key, "sightings", {
              method: "POST",
              headers: { Prefer: "return=minimal" },
              body: JSON.stringify(row),
            });

        if (!response.ok) throw new Error(`Sighting write failed with status ${response.status}`);
        if (existing) recordsUpdated += 1;
        else recordsInserted += 1;
      } catch (error) {
        recordsRejected += 1;
        warnings.push(error instanceof Error ? error.message.slice(0, 500) : "Unknown record persistence error.");
      }
    }

    const completeness = normalized.completeness === "complete" && recordsRejected === 0
      ? "complete"
      : "partial";
    const finishResponse = await databaseRequest(fetcher, url, key, `ingestion_runs?id=eq.${encodeURIComponent(runId)}`, {
      method: "PATCH",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({
        finished_at: new Date().toISOString(),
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
        last_success_at: new Date().toISOString(),
        last_attempt_at: new Date().toISOString(),
        last_error: null,
        updated_at: new Date().toISOString(),
      }),
    });
    if (!sourceStatusResponse.ok) throw new Error(`Could not update source health: ${sourceStatusResponse.status}`);

    return {
      runId,
      recordsSeen: result.records.length,
      recordsInserted,
      recordsUpdated,
      recordsRejected,
      completeness,
      warnings: warnings.slice(0, 50),
    };
  } catch (error) {
    await databaseRequest(fetcher, url, key, `data_sources?id=eq.${encodeURIComponent(sourceId)}`, {
      method: "PATCH",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({
        status: "unavailable",
        last_attempt_at: new Date().toISOString(),
        last_error: error instanceof Error ? error.message.slice(0, 500) : "Unknown ingestion failure.",
        updated_at: new Date().toISOString(),
      }),
    }).catch(() => undefined);
    await databaseRequest(fetcher, url, key, `ingestion_runs?id=eq.${encodeURIComponent(runId)}`, {
      method: "PATCH",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({
        finished_at: new Date().toISOString(),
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
