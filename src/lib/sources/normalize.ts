import type { AdapterRecord, AdapterResult } from "./adapter.ts";
import { SOURCE_REGISTRY } from "./registry.ts";
import { SIGHTING_CATEGORIES } from "../sightings/types.ts";
import { REGIONS } from "../regions.ts";

export type NormalizedAdapterResult = {
  fetchedAt: string;
  completeness: "complete" | "partial";
  records: AdapterRecord[];
  warnings: string[];
  rejectedCount: number;
};

function isValidDate(value: string | null): boolean {
  return value === null || (Number.isFinite(Date.parse(value)) && !Number.isNaN(Date.parse(value)));
}

function normalizeSourceUrl(value: string, canonicalUrl: string | null): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password) return null;
    if (canonicalUrl) {
      const canonical = new URL(canonicalUrl);
      if (url.origin !== canonical.origin) return null;
    }
    return url.toString();
  } catch {
    return null;
  }
}

function normalizeRecord(input: unknown, canonicalUrl: string | null): AdapterRecord | null {
  if (!input || typeof input !== "object") return null;
  const record = input as AdapterRecord;
  if (!SIGHTING_CATEGORIES.includes(record.category)) return null;
  if (!REGIONS.some((region) => region.id === record.region)) return null;
  if (!["official", "media", "unverified", "corroborated"].includes(record.verification)) return null;
  const summary = typeof record.summary === "string" ? record.summary.trim() : "";
  const contentHash = typeof record.contentHash === "string" ? record.contentHash.trim() : "";
  const sourceUrl = typeof record.sourceUrl === "string"
    ? normalizeSourceUrl(record.sourceUrl, canonicalUrl)
    : null;
  if (!summary || summary.length > 300 || /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(summary)) return null;
  if (!contentHash || contentHash.length > 128 || !sourceUrl) return null;
  if (record.externalId !== null && (typeof record.externalId !== "string" || !record.externalId.trim() || record.externalId.length > 200)) return null;
  if (record.locality !== null && (typeof record.locality !== "string" || record.locality.trim().length > 100)) return null;
  if (!isValidDate(record.observedAt) || !isValidDate(record.publishedAt)) return null;
  if (record.location !== null) {
    if (typeof record.location !== "object") return null;
    const { latitude, longitude, precision } = record.location;
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
      !Number.isFinite(longitude) || longitude < -180 || longitude > 180 ||
      !["exact", "block", "area"].includes(precision)) return null;
  }
  return {
    ...record,
    externalId: record.externalId?.trim() ?? null,
    summary,
    locality: record.locality?.trim() || null,
    sourceUrl,
    contentHash,
  };
}

/** Validate and normalize untrusted adapter output; invalid records never enter persistence. */
export function normalizeAdapterResult(sourceId: string, result: AdapterResult): NormalizedAdapterResult {
  const source = SOURCE_REGISTRY.find((item) => item.id === sourceId);
  if (!source) throw new Error(`Unknown data source: ${sourceId}`);
  if (!result || typeof result !== "object" || !Number.isFinite(Date.parse(result.fetchedAt))) {
    throw new Error("Adapter returned an invalid fetchedAt timestamp.");
  }
  if (!Array.isArray(result.records) || !Array.isArray(result.warnings) ||
    !["complete", "partial"].includes(result.completeness)) {
    throw new Error("Adapter returned an invalid result shape.");
  }

  const warnings = result.warnings.filter((item) => typeof item === "string").slice(0, 50).map((item) => item.slice(0, 500));
  const records: AdapterRecord[] = [];
  const seenExternalIds = new Set<string>();
  const seenContentHashes = new Set<string>();
  let rejectedCount = 0;

  for (const input of result.records as unknown[]) {
    const record = normalizeRecord(input, source.canonicalUrl);
    if (!record) {
      rejectedCount += 1;
      continue;
    }
    if ((record.externalId && seenExternalIds.has(record.externalId)) || seenContentHashes.has(record.contentHash)) {
      rejectedCount += 1;
      continue;
    }
    if (record.externalId) seenExternalIds.add(record.externalId);
    seenContentHashes.add(record.contentHash);
    records.push(record);
  }

  if (rejectedCount > 0) warnings.push(`${rejectedCount}件の不正または重複レコードを除外しました。`);
  return {
    fetchedAt: new Date(result.fetchedAt).toISOString(),
    completeness: rejectedCount > 0 ? "partial" : result.completeness,
    records,
    warnings,
    rejectedCount,
  };
}

/** Stable source-scoped key used by persistence upserts and duplicate checks. */
export function getAdapterRecordIdentity(sourceId: string, record: AdapterRecord): string {
  const identity = record.externalId ? `external:${record.externalId}` : `hash:${record.contentHash}`;
  return `${sourceId}:${identity}`;
}
