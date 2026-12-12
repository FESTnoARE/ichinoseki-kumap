import { ADDRESS_LOCALITIES, ADDRESS_LOCALITY_SOURCE } from "../address-localities.ts";
import type { NormalizedLocalityRecord, LocalityCrosswalkEntry } from "./contract.ts";
import { buildLocalityCrosswalk } from "./crosswalk.ts";

/**
 * Converts the current 148-entry Qchizu-derived search aid to the stable
 * internal record contract. No official identifier is inferred or assigned.
 */
export function getProvisionalLocalityRecords(): NormalizedLocalityRecord[] {
  return ADDRESS_LOCALITIES.map(({ name, reading }) => ({
    municipalityCode: ADDRESS_LOCALITY_SOURCE.municipalityCode,
    townCode: null,
    name,
    kana: reading,
    authority: "provisional_mirror",
    sourceUpdatedAt: ADDRESS_LOCALITY_SOURCE.sourceDataUpdatedAt,
  }));
}

/** Generate a review-only crosswalk for the complete current provisional master. */
export function buildCurrentLocalityCrosswalk(
  officialRecords: readonly NormalizedLocalityRecord[],
): LocalityCrosswalkEntry[] {
  return buildLocalityCrosswalk(getProvisionalLocalityRecords(), officialRecords);
}
