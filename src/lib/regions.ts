export const REGIONS = [
  { id: "ichinoseki", name: "一関", center: [38.934, 141.126] as [number, number], zoom: 12 },
  { id: "hanaizumi", name: "花泉", center: [38.832, 141.176] as [number, number], zoom: 12 },
  { id: "daito", name: "大東", center: [39.027, 141.327] as [number, number], zoom: 12 },
  { id: "senmaya", name: "千厩", center: [38.927, 141.338] as [number, number], zoom: 12 },
  { id: "higashiyama", name: "東山", center: [38.993, 141.249] as [number, number], zoom: 12 },
  { id: "murone", name: "室根", center: [38.923, 141.454] as [number, number], zoom: 12 },
  { id: "kawasaki", name: "川崎", center: [38.899, 141.281] as [number, number], zoom: 12 },
  { id: "fujisawa", name: "藤沢", center: [38.858, 141.352] as [number, number], zoom: 12 },
] as const;

export type RegionId = (typeof REGIONS)[number]["id"];

export const REGION_OPTIONS = [
  { id: "all", name: "一関市全域", center: [38.934, 141.126] as [number, number], zoom: 10 },
  ...REGIONS,
] as const;

export const LOCALITY_PREFIX_OPTIONS = [
  "一関地域",
  "花泉町",
  "大東町",
  "千厩町",
  "東山町",
  "室根町",
  "川崎町",
  "藤沢町",
] as const;

const REGION_PREFIXES: ReadonlyArray<{ regionId: RegionId; prefixes: readonly string[] }> = [
  { regionId: "ichinoseki", prefixes: ["一関地域", "一関"] },
  { regionId: "hanaizumi", prefixes: ["花泉町", "花泉"] },
  { regionId: "daito", prefixes: ["大東町", "大東"] },
  { regionId: "senmaya", prefixes: ["千厩町", "千厩"] },
  { regionId: "higashiyama", prefixes: ["東山町", "東山"] },
  { regionId: "murone", prefixes: ["室根町", "室根"] },
  { regionId: "kawasaki", prefixes: ["川崎町", "川崎"] },
  { regionId: "fujisawa", prefixes: ["藤沢町", "藤沢"] },
];

export function normalizeLocality(value: string): string {
  return value
    .normalize("NFKC")
    .replace(/[\\s　]+/g, "")
    .replace(/^岩手県/, "")
    .replace(/^一関市/, "")
    .trim();
}

/**
 * Resolves only explicit old-region / former-town prefixes.
 * Unprefixed town names are intentionally left unresolved until the
 * municipality's detailed locality-to-region crosswalk is verified.
 */
export function resolveRegionFromLocality(value: string): RegionId | null {
  const normalized = normalizeLocality(value);
  if (!normalized) return null;

  const candidates = REGION_PREFIXES
    .flatMap(({ regionId, prefixes }) => prefixes.map((prefix) => ({ regionId, prefix })))
    .sort((a, b) => b.prefix.length - a.prefix.length);

  return candidates.find(({ prefix }) => normalized.startsWith(prefix))?.regionId ?? null;
}
