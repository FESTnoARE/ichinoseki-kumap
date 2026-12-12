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
  data_sources: { name: string } | null;
};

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
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    return { sightings: [], databaseConfigured: false };
  }

  const params = new URLSearchParams({
    select: "id,category,summary,locality,observed_at,published_at,fetched_at,verification,source_url,location_precision,location,data_sources(name)",
    withdrawn_at: "is.null",
    verification: "neq.withdrawn",
    order: "observed_at.desc.nullslast",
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
  if (periodStart) params.set("observed_at", `gte.${periodStart}`);

  const response = await fetch(`${supabaseUrl}/rest/v1/sightings?${params.toString()}`, {
    headers: {
      apikey: serviceRoleKey,
      Authorization: `Bearer ${serviceRoleKey}`,
    },
    cache: "no-store",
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
      sourceName: row.data_sources?.name ?? "出典不明",
      sourceUrl: row.source_url,
      locationPrecision: row.location_precision,
      coordinates: row.location?.type === "Point" && row.location.coordinates.length === 2
        ? [row.location.coordinates[1], row.location.coordinates[0]]
        : null,
    })),
  };
}
