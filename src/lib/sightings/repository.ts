import type { Sighting, SightingCategory } from "@/lib/sightings/types";

export type SightingQuery = {
  region: string;
  locality: string;
  period: "24h" | "7" | "30" | "90" | "all";
  category: "all" | SightingCategory;
};


const CATEGORIES = new Set<SightingCategory>(["sighting", "trace", "damage", "advisory"]);
const VERIFICATIONS = new Set<Sighting["verification"]>(["official", "media", "unverified", "corroborated", "corrected", "withdrawn"]);
const PRECISIONS = new Set<Sighting["locationPrecision"]>(["exact", "block", "area", "region", "unknown"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNullableDate(value: unknown): value is string | null {
  return value === null || (typeof value === "string" && !Number.isNaN(Date.parse(value)));
}

function parseDatabaseRow(value: unknown): Sighting | null {
  if (!isRecord(value)) return null;
  const row = value;
  if (
    typeof row.id !== "string" || !row.id ||
    typeof row.category !== "string" || !CATEGORIES.has(row.category as SightingCategory) ||
    typeof row.summary !== "string" || !row.summary.trim() ||
    !(row.locality === null || typeof row.locality === "string") ||
    !isNullableDate(row.observed_at) || !isNullableDate(row.published_at) ||
    typeof row.fetched_at !== "string" || Number.isNaN(Date.parse(row.fetched_at)) ||
    typeof row.verification !== "string" || !VERIFICATIONS.has(row.verification as Sighting["verification"]) ||
    !(row.source_url === null || typeof row.source_url === "string") ||
    typeof row.location_precision !== "string" || !PRECISIONS.has(row.location_precision as Sighting["locationPrecision"]) ||
    !(row.source_name === null || typeof row.source_name === "string")
  ) return null;

  let coordinates: [number, number] | null = null;
  if (row.location !== null) {
    if (!isRecord(row.location) || row.location.type !== "Point" || !Array.isArray(row.location.coordinates) ||
      row.location.coordinates.length !== 2) return null;
    const [longitude, latitude] = row.location.coordinates;
    if (typeof longitude !== "number" || typeof latitude !== "number" ||
      !Number.isFinite(longitude) || !Number.isFinite(latitude) ||
      longitude < -180 || longitude > 180 || latitude < -90 || latitude > 90) return null;
    coordinates = [latitude, longitude];
  }

  return {
    id: row.id,
    category: row.category as SightingCategory,
    summary: row.summary,
    locality: row.locality,
    observedAt: row.observed_at,
    publishedAt: row.published_at,
    fetchedAt: row.fetched_at,
    verification: row.verification as Sighting["verification"],
    sourceName: row.source_name ?? "出典不明",
    sourceUrl: row.source_url,
    locationPrecision: row.location_precision as Sighting["locationPrecision"],
    coordinates,
  };
}

export function buildPeriodFilter(periodStart: string): string {
  return `(observed_at.gte.${periodStart},and(observed_at.is.null,or(published_at.gte.${periodStart},and(published_at.is.null,fetched_at.gte.${periodStart}))))`;
}

const PERIOD_DAYS: Record<Exclude<SightingQuery["period"], "all" | "24h">, number> = {
  "7": 7,
  "30": 30,
  "90": 90,
};

function getPeriodStart(period: SightingQuery["period"]): string | null {
  const durationMs = period === "24h"
    ? 24 * 60 * 60 * 1000
    : period === "all"
      ? null
      : PERIOD_DAYS[period] * 24 * 60 * 60 * 1000;

  return durationMs === null ? null : new Date(Date.now() - durationMs).toISOString();
}

export async function querySightings(filters: SightingQuery): Promise<{
  sightings: Sighting[];
  databaseConfigured: boolean;
}> {
  const supabaseUrl = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const publicReadKey = process.env.SUPABASE_ANON_KEY;

  if (!supabaseUrl || !publicReadKey) {
    return { sightings: [], databaseConfigured: false };
  }

  const params = new URLSearchParams({
    select: "id,category,summary,locality,observed_at,published_at,fetched_at,verification,source_url,location_precision,location,source_name",
    order: "observed_at.desc.nullslast,published_at.desc.nullslast,fetched_at.desc",
    limit: "100",
  });

  if (filters.region !== "all") params.set("region", `eq.${filters.region}`);
  if (filters.category !== "all") params.set("category", `eq.${filters.category}`);

  const locality = filters.locality.replace(/[%,_*()\\]/g, "").slice(0, 80);
  if (filters.locality && !locality) {
    return { sightings: [], databaseConfigured: true };
  }
  if (locality) params.set("locality", `ilike.*${locality}*`);

  const periodStart = getPeriodStart(filters.period);
  if (periodStart) params.set("or", buildPeriodFilter(periodStart));

  const response = await fetch(`${supabaseUrl}/rest/v1/public_sightings?${params.toString()}`, {
    headers: {
      apikey: publicReadKey,
      Authorization: `Bearer ${publicReadKey}`,
    },
    cache: "no-store",
    signal: AbortSignal.timeout(8_000),
  });

  if (!response.ok) {
    throw new Error(`Sighting database query failed with status ${response.status}`);
  }

  const payload: unknown = await response.json();
  if (!Array.isArray(payload)) {
    throw new Error("Sighting database returned an invalid response.");
  }
  return {
    databaseConfigured: true,
    sightings: payload.flatMap((row) => {
      const sighting = parseDatabaseRow(row);
      return sighting ? [sighting] : [];
    }),
  };
}
