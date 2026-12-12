/**
 * Stable application-side contract for future official ABR locality imports.
 *
 * This deliberately does not describe the ABR CSV columns. The official
 * January 2027 format must be inspected before a format-specific parser is
 * added. Codes are opaque strings so leading zeroes are never lost.
 */
export type LocalityAuthority = "official_abr" | "provisional_mirror";

export type NormalizedLocalityRecord = {
  municipalityCode: string;
  townCode: string | null;
  name: string;
  kana: string | null;
  authority: LocalityAuthority;
  sourceUpdatedAt: string | null;
};

export type LocalityImportSnapshot = {
  authority: "official_abr";
  formatVersion: string;
  retrievedAt: string;
  sourceUpdatedAt: string | null;
  sha256: string;
  license: "PDL1.0";
};

export type LocalityMatchStatus =
  | "exact_code_match"
  | "name_match_requires_review"
  | "missing_official_record"
  | "ambiguous_name_match";

export type LocalityCrosswalkEntry = {
  provisionalName: string;
  officialTownCode: string | null;
  status: LocalityMatchStatus;
  reviewedAt: string | null;
  reviewer: string | null;
};

/** Validate normalized records without assuming undocumented ABR field rules. */
export function validateOfficialLocalityRecord(
  record: NormalizedLocalityRecord,
): string[] {
  const issues: string[] = [];

  if (!/^\d{6}$/.test(record.municipalityCode)) {
    issues.push("municipality_code_invalid");
  }
  if (record.authority !== "official_abr") {
    issues.push("authority_not_official");
  }
  if (!record.townCode || record.townCode.trim() !== record.townCode) {
    issues.push("town_code_missing_or_untrimmed");
  }
  if (!record.name || record.name.trim() !== record.name) {
    issues.push("name_missing_or_untrimmed");
  }
  if (record.kana !== null && record.kana.trim() !== record.kana) {
    issues.push("kana_untrimmed");
  }
  if (
    record.sourceUpdatedAt !== null &&
    !/^\d{4}-\d{2}-\d{2}$/.test(record.sourceUpdatedAt)
  ) {
    issues.push("source_updated_at_invalid");
  }

  return issues;
}

/** Stable key only when an official opaque town code is actually present. */
export function getOfficialLocalityKey(record: NormalizedLocalityRecord): string | null {
  if (record.authority !== "official_abr" || !record.townCode) return null;
  return `${record.municipalityCode}:${record.townCode}`;
}
