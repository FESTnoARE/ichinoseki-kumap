import { REGION_OPTIONS, normalizeLocality, resolveRegionFromLocality, type RegionId } from "../regions.ts";
import { SIGHTING_CATEGORIES, type SightingCategory } from "./types.ts";

export const VALID_PERIODS = ["24h", "7", "30", "90", "all"] as const;
export type SightingPeriod = (typeof VALID_PERIODS)[number];

export type SightingFilters = {
  region: "all" | RegionId;
  effectiveRegion: "all" | RegionId;
  locality: string;
  period: SightingPeriod;
  category: "all" | SightingCategory;
};

const VALID_CATEGORIES = new Set(["all", ...SIGHTING_CATEGORIES]);
const FILTER_KEYS = ["region", "locality", "period", "category"] as const;
const CONTROL_CHARACTERS = /[\\u0000-\\u001F\\u007F-\\u009F]/;

/** Parse and validate public feed filters without depending on a Next.js request. */
export function parseSightingFilters(params: URLSearchParams): SightingFilters | null {
  // Reject duplicate filter keys instead of silently accepting ambiguous first/last values.
  if (FILTER_KEYS.some((key) => params.getAll(key).length > 1)) return null;

  const region = params.get("region") ?? "all";
  const localityInput = (params.get("locality") ?? "").trim();
  const locality = normalizeLocality(localityInput);
  const period = params.get("period") ?? "7";
  const category = params.get("category") ?? "all";

  const validRegion = REGION_OPTIONS.some((item) => item.id === region);
  if (!validRegion || !VALID_PERIODS.includes(period as SightingPeriod) ||
    !VALID_CATEGORIES.has(category) || localityInput.length > 100 ||
    CONTROL_CHARACTERS.test(localityInput)) {
    return null;
  }

  const inferredRegion = resolveRegionFromLocality(localityInput);
  return {
    region: region as SightingFilters["region"],
    effectiveRegion: region === "all" ? inferredRegion ?? "all" : region as SightingFilters["effectiveRegion"],
    locality,
    period: period as SightingPeriod,
    category: category as "all" | SightingCategory,
  };
}
