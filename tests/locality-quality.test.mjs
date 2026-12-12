import test from "node:test";
import assert from "node:assert/strict";
import { getAddressLocalityQualityReport } from "../src/lib/locality-quality.ts";

test("provisional locality master passes structural quality checks", () => {
  const report = getAddressLocalityQualityReport();

  assert.equal(report.structuralStatus, "valid");
  assert.equal(report.recordCount, 148);
  assert.equal(report.expectedRecordCount, 148);
  assert.equal(report.issues.length, 0);
  assert.equal(report.authoritative, false);
});

test("quality report exposes unresolved locality mapping without guessing", () => {
  const report = getAddressLocalityQualityReport();

  assert.ok(report.unresolvedRegionCount > 0);
  assert.equal(
    Object.values(report.resolvedRegionCounts).reduce((sum, count) => sum + count, 0)
      + report.unresolvedRegionCount,
    report.recordCount,
  );
  assert.ok(Object.values(report.resolvedRegionCounts).every((count) => count >= 0));
});
