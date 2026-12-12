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

export const LOCALITY_MASTER_SOURCE = {
  checkedAt: "2026-12-12",
  communityDistricts: "https://www.city.ichinoseki.iwate.jp/archive/contents-87291",
  communityCenters: "https://www.city.ichinoseki.iwate.jp/archive/contents-25931",
  regionOverview: "https://www.city.ichinoseki.iwate.jp/genre/ichinoseki-gurashi/ig-about-ichinosekishi",
  addressRegistry: "https://www.digital.go.jp/policies/base_registry_address",
} as const;

export const REGION_OPTIONS = [
  { id: "all", name: "一関市全域", center: [38.934, 141.126] as [number, number], zoom: 10 },
  ...REGIONS,
] as const;

/**
 * Community district candidates are based on Ichinoseki City's published
 * regional community-building plans, with Kozunji added from the official
 * community-center list. They are not legal town/aza address names.
 */
export const COMMUNITY_DISTRICTS: ReadonlyArray<{
  regionId: RegionId;
  name: string;
}> = [
  { regionId: "ichinoseki", name: "一関" },
  { regionId: "ichinoseki", name: "関が丘" },
  { regionId: "ichinoseki", name: "山目" },
  { regionId: "ichinoseki", name: "中里" },
  { regionId: "ichinoseki", name: "狐禅寺" },
  { regionId: "ichinoseki", name: "滝沢" },
  { regionId: "ichinoseki", name: "真柴" },
  { regionId: "ichinoseki", name: "厳美" },
  { regionId: "ichinoseki", name: "萩荘" },
  { regionId: "ichinoseki", name: "舞川" },
  { regionId: "ichinoseki", name: "弥栄" },
  { regionId: "hanaizumi", name: "永井" },
  { regionId: "hanaizumi", name: "涌津" },
  { regionId: "hanaizumi", name: "油島" },
  { regionId: "hanaizumi", name: "花泉" },
  { regionId: "hanaizumi", name: "老松" },
  { regionId: "hanaizumi", name: "日形" },
  { regionId: "hanaizumi", name: "金沢" },
  { regionId: "daito", name: "大原" },
  { regionId: "daito", name: "摺沢" },
  { regionId: "daito", name: "興田" },
  { regionId: "daito", name: "猿沢" },
  { regionId: "daito", name: "渋民" },
  { regionId: "daito", name: "曽慶" },
  { regionId: "senmaya", name: "千厩" },
  { regionId: "senmaya", name: "小梨" },
  { regionId: "senmaya", name: "奥玉" },
  { regionId: "senmaya", name: "磐清水" },
  { regionId: "higashiyama", name: "長坂" },
  { regionId: "higashiyama", name: "田河津" },
  { regionId: "higashiyama", name: "松川" },
  { regionId: "murone", name: "室根" },
  { regionId: "kawasaki", name: "川崎" },
  { regionId: "fujisawa", name: "藤沢" },
] as const;

const FORMER_TOWN_PREFIXES: ReadonlyArray<{ regionId: RegionId; prefixes: readonly string[] }> = [
  { regionId: "hanaizumi", prefixes: ["花泉町"] },
  { regionId: "daito", prefixes: ["大東町"] },
  { regionId: "senmaya", prefixes: ["千厩町"] },
  { regionId: "higashiyama", prefixes: ["東山町"] },
  { regionId: "murone", prefixes: ["室根町"] },
  { regionId: "kawasaki", prefixes: ["川崎町"] },
  { regionId: "fujisawa", prefixes: ["藤沢町"] },
];

export const LOCALITY_PREFIX_OPTIONS = Array.from(new Set([
  ...FORMER_TOWN_PREFIXES.flatMap(({ prefixes }) => prefixes),
  ...COMMUNITY_DISTRICTS.map(({ name }) => name),
]));

export function normalizeLocality(value: string): string {
  return value
    .normalize("NFKC")
    .replace(/[\s　]+/g, "")
    .replace(/^岩手県/, "")
    .replace(/^一関市/, "")
    .replace(/(?:地区|地域)$/, "")
    .trim();
}

/**
 * Resolves a region only from an explicit former-town address prefix or an
 * explicitly suffixed community-district label. Bare district/locality names
 * are ambiguous and remain unresolved.
 */
export function resolveRegionFromLocality(value: string): RegionId | null {
  const explicit = value
    .normalize("NFKC")
    .replace(/[\\s　]+/g, "")
    .replace(/^岩手県/, "")
    .replace(/^一関市/, "");
  if (!explicit) return null;

  const district = COMMUNITY_DISTRICTS.find(({ name }) =>
    explicit === `${name}地区` || explicit === `${name}地域`
  );
  if (district) return district.regionId;

  const normalized = normalizeLocality(value);
  const candidates = FORMER_TOWN_PREFIXES
    .flatMap(({ regionId, prefixes }) => prefixes.map((prefix) => ({ regionId, prefix })))
    .sort((a, b) => b.prefix.length - a.prefix.length);

  return candidates.find(({ prefix }) => normalized.startsWith(prefix))?.regionId ?? null;
}
