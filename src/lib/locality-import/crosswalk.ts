import {
  getOfficialLocalityKey,
  validateOfficialLocalityRecord,
  type LocalityCrosswalkEntry,
  type NormalizedLocalityRecord,
} from "./contract.ts";

type ProvisionalLocality = Pick<
  NormalizedLocalityRecord,
  "municipalityCode" | "townCode" | "name" | "authority"
>;

function normalizeLocalityName(name: string): string {
  return name.normalize("NFKC").replace(/[\\s　]+/g, "").trim();
}

/**
 * Builds review candidates without promoting name-only matches to official IDs.
 * Invalid official records are excluded so malformed snapshots fail closed.
 */
export function buildLocalityCrosswalk(
  provisionalRecords: readonly ProvisionalLocality[],
  officialRecords: readonly NormalizedLocalityRecord[],
): LocalityCrosswalkEntry[] {
  const validOfficial = officialRecords.filter(
    (record) => validateOfficialLocalityRecord(record).length === 0,
  );

  const officialByKey = new Map<string, NormalizedLocalityRecord[]>();
  const officialByName = new Map<string, NormalizedLocalityRecord[]>();

  for (const record of validOfficial) {
    const key = getOfficialLocalityKey(record);
    if (key) {
      const records = officialByKey.get(key) ?? [];
      records.push(record);
      officialByKey.set(key, records);
    }

    const name = normalizeLocalityName(record.name);
    const records = officialByName.get(name) ?? [];
    records.push(record);
    officialByName.set(name, records);
  }

  return provisionalRecords.map((record) => {
    if (record.authority !== "provisional_mirror") {
      return {
        provisionalName: record.name,
        officialTownCode: null,
        status: "missing_official_record",
        reviewedAt: null,
        reviewer: null,
      };
    }

    const provisionalKey =
      record.townCode === null
        ? null
        : `${record.municipalityCode}:${record.townCode}`;
    const codeMatches = provisionalKey
      ? officialByKey.get(provisionalKey) ?? []
      : [];

    if (codeMatches.length === 1) {
      return {
        provisionalName: record.name,
        officialTownCode: codeMatches[0].townCode,
        status: "exact_code_match",
        reviewedAt: null,
        reviewer: null,
      };
    }
    if (codeMatches.length > 1) {
      return {
        provisionalName: record.name,
        officialTownCode: null,
        status: "ambiguous_name_match",
        reviewedAt: null,
        reviewer: null,
      };
    }

    const nameMatches =
      officialByName.get(normalizeLocalityName(record.name)) ?? [];
    return {
      provisionalName: record.name,
      officialTownCode: null,
      status:
        nameMatches.length === 0
          ? "missing_official_record"
          : nameMatches.length === 1
            ? "name_match_requires_review"
            : "ambiguous_name_match",
      reviewedAt: null,
      reviewer: null,
    };
  });
}
