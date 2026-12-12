import test from "node:test";
import assert from "node:assert/strict";
import { validateOfficialLocalitySnapshot } from "../src/lib/locality-import/snapshot.ts";

const metadata = {
  authority: "official_abr",
  formatVersion: "normalized-contract-v1",
  retrievedAt: "2027-01-22T09:30:00+09:00",
  sourceUpdatedAt: "2027-01-20",
  sha256: "a".repeat(64),
  license: "PDL1.0",
};
const official = (name, townCode, municipalityCode = "032093") => ({
  municipalityCode, townCode, name, kana: null,
  authority: "official_abr", sourceUpdatedAt: "2027-01-20",
});

test("accepts a valid normalized snapshot and reports review-only crosswalk deltas", () => {
  const report = validateOfficialLocalitySnapshot(metadata, [
    official("花泉町涌津", "0000123"),
    official("山目", "0000456"),
  ]);
  assert.equal(report.accepted, true);
  assert.equal(report.recordCount, 2);
  assert.equal(report.crosswalk.length, 148);
  assert.equal(report.nameReviewCount, 1);
  assert.equal(report.provisionalMissingCount, 147);
  assert.equal(report.officialUnmatchedCount, 1);
});

test("rejects malformed metadata and invalid records without applying anything", () => {
  const report = validateOfficialLocalitySnapshot(
    { ...metadata, retrievedAt: "yesterday", sha256: "bad", license: "unknown" },
    [official(" 山目", "0000456", "999999")],
  );
  assert.equal(report.accepted, false);
  assert.ok(report.issues.includes("retrieved_at_invalid"));
  assert.ok(report.issues.includes("sha256_invalid"));
  assert.ok(report.issues.includes("license_invalid"));
  assert.ok(report.issues.includes("record_0_municipality_code_mismatch"));
  assert.ok(report.issues.includes("record_0_name_missing_or_untrimmed"));
});

test("rejects duplicate official codes but reports duplicate names separately", () => {
  const report = validateOfficialLocalitySnapshot(metadata, [
    official("山目", "0000456"),
    official("山目", "0000456"),
    official("山目", "0000789"),
  ]);
  assert.equal(report.accepted, false);
  assert.ok(report.issues.includes("duplicate_official_code"));
  assert.deepEqual(report.duplicateCodeKeys, ["032093:0000456"]);
  assert.deepEqual(report.duplicateNormalizedNames, ["山目"]);
  assert.equal(report.ambiguousCount, 1);
});

test("rejects empty snapshots and invalid calendar dates", () => {
  const report = validateOfficialLocalitySnapshot(
    { ...metadata, sourceUpdatedAt: "2027-02-30" },
    [],
  );
  assert.equal(report.accepted, false);
  assert.ok(report.issues.includes("snapshot_records_empty"));
  assert.ok(report.issues.includes("snapshot_source_updated_at_invalid"));
});
