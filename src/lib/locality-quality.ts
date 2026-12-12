import { ADDRESS_LOCALITIES, ADDRESS_LOCALITY_SOURCE } from "./address-localities.ts";
import { REGIONS } from "./regions.ts";

export type LocalityQualityIssue = {
  code: string;
  count: number;
};

export type LocalityQualityReport = {
  structuralStatus: "valid" | "invalid";
  recordCount: number;
  expectedRecordCount: number;
  unresolvedRegionCount: number;
  resolvedRegionCounts: Record<string, number>;
  issues: LocalityQualityIssue[];
  authoritative: false;
};

/**
 * Checks structural integrity only. A valid report does not establish that
 * provisional mirror data is complete, current, or authoritative.
 */
export function getAddressLocalityQualityReport(): LocalityQualityReport {
  const issues: LocalityQualityIssue[] = [];
  const addIssue = (code: string, count: number) => {
    if (count > 0) issues.push({ code, count });
  };

  const names = ADDRESS_LOCALITIES.map(({ name }) => name);
  const readings = ADDRESS_LOCALITIES.map(({ reading }) => reading);
  const validRegionIds = new Set<string>(REGIONS.map(({ id }) => id));
  const resolvedRegionCounts: Record<string, number> = Object.fromEntries(
    REGIONS.map(({ id }) => [id, 0]),
  );

  addIssue("empty_name", names.filter((name) => !name.trim()).length);
  addIssue("empty_reading", readings.filter((reading) => !reading.trim()).length);
  addIssue(
    "duplicate_name",
    names.filter((name, index) => names.indexOf(name) !== index).length,
  );
  addIssue(
    "invalid_kana_reading",
    readings.filter((reading) => !/^[ァ-ヿー０-９]+$/.test(reading)).length,
  );
  addIssue(
    "invalid_region_id",
    ADDRESS_LOCALITIES.filter(
      ({ regionId }) => regionId !== null && !validRegionIds.has(regionId),
    ).length,
  );
  addIssue(
    "invalid_metadata",
    [
      !/^\\d{6}$/.test(ADDRESS_LOCALITY_SOURCE.municipalityCode),
      !/^\\d{4}-\\d{2}-\\d{2}$/.test(ADDRESS_LOCALITY_SOURCE.checkedAt),
      !/^\\d{4}-\\d{2}-\\d{2}$/.test(ADDRESS_LOCALITY_SOURCE.sourceDataUpdatedAt),
      ADDRESS_LOCALITY_SOURCE.recordCount !== ADDRESS_LOCALITIES.length,
    ].filter(Boolean).length,
  );

  for (const { regionId } of ADDRESS_LOCALITIES) {
    if (regionId && validRegionIds.has(regionId)) {
      resolvedRegionCounts[regionId] += 1;
    }
  }

  return {
    structuralStatus: issues.length === 0 ? "valid" : "invalid",
    recordCount: ADDRESS_LOCALITIES.length,
    expectedRecordCount: ADDRESS_LOCALITY_SOURCE.recordCount,
    unresolvedRegionCount: ADDRESS_LOCALITIES.filter(({ regionId }) => regionId === null).length,
    resolvedRegionCounts,
    issues,
    authoritative: false,
  };
}
