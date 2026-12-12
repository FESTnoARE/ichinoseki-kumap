import type { AdapterRecord } from "./adapter.ts";

export function toPersistencePayload(sourceId: string, fetchedAt: string, record: AdapterRecord) {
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
