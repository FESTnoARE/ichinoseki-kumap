import { pathToFileURL } from "node:url";

const VALID_STATUSES = new Set([
  "healthy",
  "stale",
  "unavailable",
  "not_connected",
  "freshness_unconfigured",
]);

export function inspectSourceHealth(payload) {
  if (!Array.isArray(payload) || payload.length === 0) {
    throw new Error("Source health response must be a non-empty array.");
  }

  const rows = payload.map((row) => {
    if (!row || typeof row !== "object" || Array.isArray(row)
      || typeof row.id !== "string" || row.id.length === 0
      || !VALID_STATUSES.has(row.status)
      || !(row.last_success_at === null
        || (typeof row.last_success_at === "string" && !Number.isNaN(Date.parse(row.last_success_at))))) {
      throw new Error("Source health response contains an invalid row.");
    }
    return {
      id: row.id,
      status: row.status,
      lastSuccessAt: row.last_success_at,
    };
  });

  const critical = rows.filter((row) => row.status === "stale" || row.status === "unavailable");
  const unconfigured = rows.filter((row) => row.status === "freshness_unconfigured");
  const disconnected = rows.filter((row) => row.status === "not_connected");

  return {
    rows,
    critical,
    unconfigured,
    disconnected,
    healthy: rows.filter((row) => row.status === "healthy"),
  };
}

export async function runSourceHealthCheck({
  url,
  anonKey,
  fetcher = fetch,
  now = new Date(),
}) {
  if (!url || !anonKey) {
    throw new Error("SUPABASE_URL and SUPABASE_ANON_KEY are required.");
  }

  const baseUrl = url.replace(/\\/$/, "");
  const response = await fetcher(
    `${baseUrl}/rest/v1/public_source_status?select=id,status,last_success_at&limit=100`,
    {
      headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` },
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    },
  );
  if (!response.ok) {
    throw new Error(`Source health endpoint returned HTTP ${response.status}.`);
  }

  const report = inspectSourceHealth(await response.json());
  const lines = [
    `Source health check: ${now.toISOString()}`,
    `- Healthy: ${report.healthy.length}`,
    `- Stale/unavailable: ${report.critical.length}`,
    `- Freshness not configured: ${report.unconfigured.length}`,
    `- Not connected: ${report.disconnected.length}`,
  ];
  for (const source of report.critical) {
    lines.push(`- ALERT ${source.id}: ${source.status} (last success: ${source.lastSuccessAt ?? "none"})`);
  }
  for (const source of report.unconfigured) {
    lines.push(`- NOTICE ${source.id}: freshness threshold is not configured`);
  }
  const summary = lines.join("\\n");
  if (report.critical.length > 0) {
    throw new Error(`${summary}\\nOne or more sources require operator attention.`);
  }
  return summary;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const summary = await runSourceHealthCheck({
      url: process.env.SUPABASE_URL,
      anonKey: process.env.SUPABASE_ANON_KEY,
    });
    process.stdout.write(`${summary}\\n`);
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : "Unknown source health check failure."}\\n`);
    process.exitCode = 1;
  }
}
