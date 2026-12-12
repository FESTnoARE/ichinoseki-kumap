import test from "node:test";
import assert from "node:assert/strict";
import {
  getOfficialLocalityKey,
  validateOfficialLocalityRecord,
} from "../src/lib/locality-import/contract.ts";

const officialRecord = {
  municipalityCode: "032093",
  townCode: "0000123",
  name: "花泉町涌津",
  kana: "ハナイズミチョウワクツ",
  authority: "official_abr",
  sourceUpdatedAt: "2027-01-20",
};

test("validates the application-side official locality contract", () => {
  assert.deepEqual(validateOfficialLocalityRecord(officialRecord), []);
});

test("preserves opaque official codes including leading zeroes", () => {
  assert.equal(getOfficialLocalityKey(officialRecord), "032093:0000123");
});

test("does not invent official identifiers for provisional mirror records", () => {
  assert.equal(
    getOfficialLocalityKey({ ...officialRecord, authority: "provisional_mirror", townCode: null }),
    null,
  );
});

test("rejects missing codes and malformed normalized fields", () => {
  assert.deepEqual(
    validateOfficialLocalityRecord({
      ...officialRecord,
      townCode: null,
      name: " 花泉町涌津 ",
      sourceUpdatedAt: "20 Jan 2027",
    }),
    ["town_code_missing_or_untrimmed", "name_missing_or_untrimmed", "source_updated_at_invalid"],
  );
});
