import type { Sighting } from "@/lib/sightings/types";

export type MappablePrecision = Exclude<Sighting["locationPrecision"], "unknown">;

const PRECISION_LABELS: Record<MappablePrecision, string> = {
  exact: "地点",
  block: "街区の概略位置",
  area: "地区の概略位置",
  region: "地域の概略位置",
};

const MARKER_RADII: Record<MappablePrecision, number> = {
  exact: 7,
  block: 10,
  area: 15,
  region: 21,
};

export function isMappablePrecision(value: Sighting["locationPrecision"]): value is MappablePrecision {
  return value === "exact" || value === "block" || value === "area" || value === "region";
}

export function getLocationPrecisionLabel(value: MappablePrecision): string {
  return PRECISION_LABELS[value];
}

export function getLocationMarkerRadius(value: MappablePrecision): number {
  return MARKER_RADII[value];
}

export function getSafeMapCoordinates(
  coordinates: [number, number] | null,
  precision: Sighting["locationPrecision"],
): [number, number] | null {
  if (!coordinates || !isMappablePrecision(precision)) return null;
  const [latitude, longitude] = coordinates;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return null;
  return [latitude, longitude];
}
