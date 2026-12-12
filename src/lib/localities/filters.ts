import { REGIONS, type RegionId } from "../regions.ts";

export type LocalityFilters = {
  region: RegionId | "all";
  query: string;
};

export function parseLocalityFilters(params: URLSearchParams): LocalityFilters | null {
  const allowedKeys = ["region", "q"];
  if (allowedKeys.some((key) => params.getAll(key).length > 1)) return null;

  const region = params.get("region") ?? "all";
  const query = (params.get("q") ?? "").trim();
  const validRegion = region === "all" || REGIONS.some((item) => item.id === region);
  if (!validRegion || query.length > 100 || /[\\u0000-\\u001F\\u007F-\\u009F]/.test(query)) {
    return null;
  }

  return { region: region as RegionId | "all", query };
}
