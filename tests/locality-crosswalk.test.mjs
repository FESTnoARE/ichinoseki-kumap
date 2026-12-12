import test from "node:test";
import assert from "node:assert/strict";
import { buildLocalityCrosswalk } from "../src/lib/locality-import/crosswalk.ts";

const provisional = (name, townCode = null) => ({
  municipalityCode: "032093",
  townCode,
  name,
  authority: "provisional_mirror",
});

const official = (name, townCode) => ({
  municipalityCode: "032093",
  townCode,
  name,
  kana: null,
  authority: "official_abr",
  sourceUpdatedAt: null,
});

test("matches identical official codes and preserves leading zeroes", () => {
  const [entry] = buildLocalityCrosswalk(
    [provisional("花泉町涌津", "0000123")],
    [official("涌津", "0000123")],
  );
  assert.equal(entry.status, "exact_code_match");
  assert.equal(entry.officialTownCode, "0000123");
});

test("name-only match remains a review candidate and never assigns an ID", () => {
  const [entry] = buildLocalityCrosswalk(
    [provisional(" 花泉町涌津 ")],
    [official("花泉町涌津", "0000123")],
  );
  assert.equal(entry.status, "name_match_requires_review");
  assert.equal(entry.officialTownCode, null);
  assert.equal(entry.reviewedAt, null);
  assert.equal(entry.reviewer, null);
});

test("normalizes Unicode and whitespace for candidate discovery", () => {
  const [entry] = buildLocalityCrosswalk(
    [provisional("花泉町　涌津")],
    [official("花泉町涌津", "0000123")],
  );
  assert.equal(entry.status, "name_match_requires_review");
});

test("marks duplicate names as ambiguous", () => {
  const entries = buildLocalityCrosswalk(
    [provisional("山目")],
    [official("山目", "0000123"), official("山目", "0000456")],
  );
  assert.equal(entries[0].status, "ambiguous_name_match");
  assert.equal(entries[0].officialTownCode, null);
});

test("does not match invalid official records", () => {
  const [entry] = buildLocalityCrosswalk(
    [provisional("山目")],
    [{ ...official("山目", "0000123"), municipalityCode: "bad" }],
  );
  assert.equal(entry.status, "missing_official_record");
});

test("does not assign official identifiers to non-provisional input", () => {
  const [entry] = buildLocalityCrosswalk(
    [{ ...provisional("山目"), authority: "official_abr" }],
    [official("山目", "0000123")],
  );
  assert.equal(entry.status, "missing_official_record");
  assert.equal(entry.officialTownCode, null);
});
