import type { Sighting, SightingCategory } from "@/lib/sightings/types";

export type SightingQuery = {
  region: string;
  locality: string;
  period: "24h" | "7" | "30" | "90" | "all";
  category: "all" | SightingCategory;
};

type DatabaseRow = {
  id: string;
  category: SightingCategory;
  summary: string;
  locality: string | null;
  observed_at: string | null;
  published_at: string | null;
  fetched_at: string;
  verification: Sighting["verification"];
  source_url: string;
  location_precision: Sighting["locationPrecision"];
  location: { type: string; coordinates: number[] } | null;
  source_name: string | null;
};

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

  const rows = (await response.json()) as DatabaseRow[];
  return {
    databaseConfigured: true,
    sightings: rows.map((row) => ({
      id: row.id,
      category: row.category,
      summary: row.summary,
      locality: row.locality,
      observedAt: row.observed_at,
      publishedAt: row.published_at,
      fetchedAt: row.fetched_at,
      verification: row.verification,
      sourceName: row.source_name ?? "出典不明",
      sourceUrl: row.source_url,
      locationPrecision: row.location_precision,
      coordinates: row.location?.type === "Point" && row.location.coordinates.length === 2
        ? [row.location.coordinates[1], row.location.coordinates[0]]
        : null,
    })),
  };
}
