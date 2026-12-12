import test from "node:test";
import assert from "node:assert/strict";
import {
  buildCurrentLocalityCrosswalk,
  getProvisionalLocalityRecords,
} from "../src/lib/locality-import/provisional.ts";

test("adapts every current address locality to the provisional contract", () => {
  const records = getProvisionalLocalityRecords();
  assert.equal(records.length, 148);
  assert.ok(records.every((record) => record.authority === "provisional_mirror"));
  assert.ok(records.every((record) => record.municipalityCode === "032093"));
  assert.ok(records.every((record) => record.townCode === null));
  assert.ok(records.every((record) => record.sourceUpdatedAt === "2026-06-23"));
  assert.ok(records.every((record) => record.name.length > 0 && record.kana));
});

test("builds one review-only crosswalk entry per provisional locality", () => {
  const entries = buildCurrentLocalityCrosswalk([]);
  assert.equal(entries.length, 148);
  assert.ok(entries.every((entry) => entry.status === "missing_official_record"));
  assert.ok(entries.every((entry) => entry.officialTownCode === null));
  assert.ok(entries.every((entry) => entry.reviewedAt === null && entry.reviewer === null));
});

test("name-only official matches remain review candidates across the current master", () => {
  const entries = buildCurrentLocalityCrosswalk([{
    municipalityCode: "032093",
    townCode: "0000001",
    name: "山目",
    kana: null,
    authority: "official_abr",
    sourceUpdatedAt: null,
  }]);
  const yamame = entries.find((entry) => entry.provisionalName === "山目");
  assert.ok(yamame);
  assert.equal(yamame.status, "name_match_requires_review");
  assert.equal(yamame.officialTownCode, null);
});
