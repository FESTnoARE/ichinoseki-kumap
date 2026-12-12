export const SIGHTING_CATEGORIES = [
  "sighting",
  "trace",
  "damage",
  "advisory",
] as const;

export type SightingCategory = (typeof SIGHTING_CATEGORIES)[number];
export type SightingVerification =
  | "official"
  | "media"
  | "unverified"
  | "corroborated"
  | "corrected"
  | "withdrawn";

export type SourceStatus =
  | "not_integrated"
  | "permission_pending"
  | "unavailable"
  | "stale"
  | "current"
  | "freshness_unconfigured";

export type Sighting = {
  id: string;
  category: SightingCategory;
  summary: string;
  locality: string | null;
  observedAt: string | null;
  publishedAt: string | null;
  fetchedAt: string;
  verification: SightingVerification;
  sourceName: string;
  sourceUrl: string | null;
  locationPrecision: "exact" | "block" | "area" | "region" | "unknown";
  coordinates: [number, number] | null;
};

export type SightingSource = {
  id: string;
  name: string;
  status: SourceStatus;
  lastFetchedAt: string | null;
  note: string;
};

export type FeedResponse = {
  sightings: Sighting[];
  sources: SightingSource[];
  coverage: {
    complete: boolean;
    message: string;
  };
  message: string;
};
