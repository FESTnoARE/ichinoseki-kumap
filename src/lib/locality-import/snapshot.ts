import {
  getOfficialLocalityKey,
  validateOfficialLocalityRecord,
  type LocalityCrosswalkEntry,
  type LocalityImportSnapshot,
  type NormalizedLocalityRecord,
} from "./contract.ts";
import { buildCurrentLocalityCrosswalk } from "./provisional.ts";

export type OfficialSnapshotValidation = {
  accepted: boolean;
  issues: string[];
  recordCount: number;
  duplicateCodeKeys: string[];
  duplicateNormalizedNames: string[];
  crosswalkCounts: Record<LocalityCrosswalkEntry["status"], number>;
  provisionalMissingCount: number;
  nameReviewCount: number;
  ambiguousCount: number;
  officialUnmatchedCount: number;
  crosswalk: LocalityCrosswalkEntry[];
};

function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}

function isIsoDateTime(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/.test(value)) return false;
  return !Number.isNaN(Date.parse(value));
}

function normalizeName(value: string): string {
  return value.normalize("NFKC").replace(/[\s　]+/g, "").trim();
}

/**
 * Validates a normalized official snapshot and creates a non-mutating review
 * report. It deliberately does not parse CSV, fetch data, or write to storage.
 */
export function validateOfficialLocalitySnapshot(
  metadata: LocalityImportSnapshot,
  records: readonly NormalizedLocalityRecord[],
  expectedMunicipalityCode = "032093",
): OfficialSnapshotValidation {
  const issues: string[] = [];
  if (metadata.authority !== "official_abr") issues.push("snapshot_authority_invalid");
  if (!metadata.formatVersion.trim()) issues.push("format_version_missing");
  if (!isIsoDateTime(metadata.retrievedAt)) issues.push("retrieved_at_invalid");
  if (metadata.sourceUpdatedAt !== null && !isCalendarDate(metadata.sourceUpdatedAt)) {
    issues.push("snapshot_source_updated_at_invalid");
  }
  if (!/^[a-f\d]{64}$/i.test(metadata.sha256)) issues.push("sha256_invalid");
  if (metadata.license !== "PDL1.0") issues.push("license_invalid");
  if (records.length === 0) issues.push("snapshot_records_empty");

  const keyCounts = new Map<string, number>();
  const nameCounts = new Map<string, number>();
  records.forEach((record, index) => {
    const recordIssues = validateOfficialLocalityRecord(record);
    if (record.municipalityCode !== expectedMunicipalityCode) {
      recordIssues.push("municipality_code_mismatch");
    }
    for (const issue of recordIssues) issues.push(`record_${index}_${issue}`);

    const key = getOfficialLocalityKey(record);
    if (key) keyCounts.set(key, (keyCounts.get(key) ?? 0) + 1);
    const normalizedName = normalizeName(record.name);
    if (normalizedName) nameCounts.set(normalizedName, (nameCounts.get(normalizedName) ?? 0) + 1);
  });

  const duplicateCodeKeys = [...keyCounts].filter(([, count]) => count > 1).map(([key]) => key).sort();
  if (duplicateCodeKeys.length) issues.push("duplicate_official_code");
  const duplicateNormalizedNames = [...nameCounts]
    .filter(([, count]) => count > 1)
    .map(([name]) => name)
    .sort();

  const crosswalk = buildCurrentLocalityCrosswalk(records);
  const crosswalkCounts: OfficialSnapshotValidation["crosswalkCounts"] = {
    exact_code_match: 0,
    name_match_requires_review: 0,
    missing_official_record: 0,
    ambiguous_name_match: 0,
  };
  for (const entry of crosswalk) crosswalkCounts[entry.status] += 1;

  const matchedKeys = new Set(
    crosswalk
      .filter((entry) => entry.status === "exact_code_match" && entry.officialTownCode)
      .map((entry) => ` ${expectedMunicipalityCode}:${entry.officialTownCode}`.trim()),
  );

  return {
    accepted: issues.length === 0,
    issues,
    recordCount: records.length,
    duplicateCodeKeys,
    duplicateNormalizedNames,
    crosswalkCounts,
    provisionalMissingCount: crosswalkCounts.missing_official_record,
    nameReviewCount: crosswalkCounts.name_match_requires_review,
    ambiguousCount: crosswalkCounts.ambiguous_name_match,
    officialUnmatchedCount: [...keyCounts.keys()].filter((key) => !matchedKeys.has(key)).length,
    crosswalk,
  };
}
