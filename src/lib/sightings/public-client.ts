import type { FeedResponse, Sighting, SightingCategory, SightingSource } from "@/lib/sightings/types";
import { resolveRegionFromLocality } from "@/lib/regions";

export type PublicFilters = {
  region: string;
  locality: string;
  period: "24h" | "7" | "30" | "90" | "all";
  category: "all" | SightingCategory;
};

const CATEGORIES = new Set<SightingCategory>(["sighting", "trace", "damage", "advisory"]);
const VERIFICATIONS = new Set<Sighting["verification"]>([
  "official", "media", "unverified", "corroborated", "corrected", "withdrawn",
]);
const PRECISIONS = new Set<Sighting["locationPrecision"]>(["exact", "block", "area", "region", "unknown"]);

const STATIC_SOURCES: SightingSource[] = [
  {
    id: "ichinoseki-city",
    name: "一関市 公式情報",
    status: "not_integrated",
    lastFetchedAt: null,
    note: "自動取得の方法と二次利用条件を確認中です。公式ページへのリンクから確認できます。",
  },
  {
    id: "ichinoseki-e-map",
    name: "一関市 eマップ",
    status: "permission_pending",
    lastFetchedAt: null,
    note: "転載・自動取得の許諾を確認するまで、データの複製は行いません。",
  },
  {
    id: "iwate-bears",
    name: "岩手県 Bears",
    status: "not_integrated",
    lastFetchedAt: null,
    note: "県公式LINE内で閲覧する仕組みです。公開API・正式なデータ提供または許諾を確認してから連携します。",
  },
  {
    id: "public-news",
    name: "報道・その他の公開情報",
    status: "not_integrated",
    lastFetchedAt: null,
    note: "各発行元の利用条件を確認し、リンク・要約を中心に取り扱います。",
  },
  {
    id: "citizen-reports",
    name: "市民からの投稿",
    status: "not_integrated",
    lastFetchedAt: null,
    note: "投稿受付・確認体制を整備後に提供予定です。",
  },
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNullableDate(value: unknown): value is string | null {
  return value === null || (typeof value === "string" && !Number.isNaN(Date.parse(value)));
}

function parsePublicSighting(value: unknown): Sighting | null {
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
    if (!isRecord(row.location) || row.location.type !== "Point" ||
      !Array.isArray(row.location.coordinates) || row.location.coordinates.length !== 2) return null;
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

function periodStart(period: PublicFilters["period"], now: number): string | null {
  const days: Record<"7" | "30" | "90", number> = { "7": 7, "30": 30, "90": 90 };
  const duration = period === "24h" ? 24 * 60 * 60 * 1000
    : period === "all" ? null
      : days[period] * 24 * 60 * 60 * 1000;
  return duration === null ? null : new Date(now - duration).toISOString();
}

function periodFilter(start: string): string {
  return `(observed_at.gte.${start},and(observed_at.is.null,or(published_at.gte.${start},and(published_at.is.null,fetched_at.gte.${start}))))`;
}

function mapSourceStatus(status: unknown, fallback: SightingSource["status"]): SightingSource["status"] {
  if (status === "healthy") return "current";
  if (status === "stale" || status === "unavailable" || status === "freshness_unconfigured") return status;
  return fallback;
}

async function fetchPublicSources(url: string, key: string, signal: AbortSignal): Promise<SightingSource[]> {
  try {
    const response = await fetch(
      `${url}/rest/v1/public_source_status?select=id,status,last_success_at&limit=100`,
      { headers: { apikey: key, Authorization: `Bearer ${key}` }, cache: "no-store", signal },
    );
    if (!response.ok) return STATIC_SOURCES;
    const payload: unknown = await response.json();
    if (!Array.isArray(payload)) return STATIC_SOURCES;
    const byId = new Map<string, Record<string, unknown>>();
    for (const row of payload) {
      if (isRecord(row) && typeof row.id === "string") byId.set(row.id, row);
    }
    return STATIC_SOURCES.map((source) => {
      const row = byId.get(source.id);
      if (!row) return source;
      const lastFetchedAt = isNullableDate(row.last_success_at) ? row.last_success_at : source.lastFetchedAt;
      return { ...source, status: mapSourceStatus(row.status, source.status), lastFetchedAt };
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw error;
    return STATIC_SOURCES;
  }
}

/** Fetches only the permission-filtered public views; no privileged key is accepted here. */
export async function loadPublicFeed(
  filters: PublicFilters,
  signal: AbortSignal,
  now = Date.now(),
): Promise<FeedResponse> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    return {
      sightings: [],
      sources: STATIC_SOURCES,
      coverage: {
        complete: false,
        message: "データベース未接続です。情報源との自動連携も完了していません。掲載情報がないことは安全を意味しません。",
      },
      message: "データベースの接続準備中です。",
    };
  }

  const params = new URLSearchParams({
    select: "id,category,summary,locality,observed_at,published_at,fetched_at,verification,source_url,location_precision,location,source_name",
    order: "observed_at.desc.nullslast,published_at.desc.nullslast,fetched_at.desc",
    limit: "100",
  });
  const inferredRegion = filters.region === "all" ? resolveRegionFromLocality(filters.locality) : null;
  const effectiveRegion = filters.region === "all" ? inferredRegion ?? "all" : filters.region;
  if (effectiveRegion !== "all") params.set("region", `eq.${effectiveRegion}`);
  if (filters.category !== "all") params.set("category", `eq.${filters.category}`);
  const locality = filters.locality.replace(/[%,_*()\\\\]/g, "").slice(0, 80);
  if (locality) params.set("locality", `ilike.*${locality}*`);
  const start = periodStart(filters.period, now);
  if (start) params.set("or", periodFilter(start));

  const [response, sources] = await Promise.all([
    fetch(`${url}/rest/v1/public_sightings?${params.toString()}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      cache: "no-store",
      signal,
    }),
    fetchPublicSources(url, key, signal),
  ]);
  if (!response.ok) throw new Error(`Public sighting query failed: ${response.status}`);
  const payload: unknown = await response.json();
  if (!Array.isArray(payload)) throw new Error("Public sighting response is invalid.");

  return {
    sightings: payload.flatMap((row) => {
      const sighting = parsePublicSighting(row);
      return sighting ? [sighting] : [];
    }),
    sources,
    coverage: {
      complete: false,
      message: "データベース内の登録情報を表示しています。未連携の情報源もあるため、掲載情報がないことは安全を意味しません。",
    },
    message: "登録済みの出没情報です。",
  };
}
