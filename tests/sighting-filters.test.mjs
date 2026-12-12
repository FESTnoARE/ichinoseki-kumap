import test from "node:test";
import assert from "node:assert/strict";
import { parseSightingFilters } from "../src/lib/sightings/filters.ts";

test("uses safe defaults for an empty feed query", () => {
  assert.deepEqual(parseSightingFilters(new URLSearchParams()), {
    region: "all",
    effectiveRegion: "all",
    locality: "",
    period: "7",
    category: "all",
  });
});

test("infers a region from an explicit former-town address", () => {
  const filters = parseSightingFilters(new URLSearchParams({
    locality: "岩手県 一関市 花泉町　涌津",
  }));
  assert.equal(filters?.locality, "花泉町涌津");
  assert.equal(filters?.effectiveRegion, "hanaizumi");
});

test("does not infer a region from an ambiguous bare locality", () => {
  const filters = parseSightingFilters(new URLSearchParams({ locality: "油島" }));
  assert.equal(filters?.effectiveRegion, "all");
  assert.equal(filters?.locality, "油島");
});

test("uses an explicitly selected region even when locality is ambiguous", () => {
  const filters = parseSightingFilters(new URLSearchParams({
    region: "daito",
    locality: "山目",
    period: "30",
    category: "trace",
  }));
  assert.equal(filters?.region, "daito");
  assert.equal(filters?.effectiveRegion, "daito");
  assert.equal(filters?.period, "30");
  assert.equal(filters?.category, "trace");
});

test("infers a region from an explicitly suffixed community district", () => {
  const filters = parseSightingFilters(new URLSearchParams({ locality: "狐禅寺地区" }));
  assert.equal(filters?.locality, "狐禅寺");
  assert.equal(filters?.effectiveRegion, "ichinoseki");
});

test("rejects invalid regions, periods, categories, and oversized locality queries", () => {
  assert.equal(parseSightingFilters(new URLSearchParams({ region: "unknown" })), null);
  assert.equal(parseSightingFilters(new URLSearchParams({ period: "365" })), null);
  assert.equal(parseSightingFilters(new URLSearchParams({ category: "unknown" })), null);
  assert.equal(parseSightingFilters(new URLSearchParams({ locality: "あ".repeat(101) })), null);
});

test("rejects duplicate filter keys instead of accepting ambiguous values", () => {
  const params = new URLSearchParams();
  params.append("region", "all");
  params.append("region", "daito");
  assert.equal(parseSightingFilters(params), null);
});

test("rejects control characters in locality input", () => {
  assert.equal(parseSightingFilters(new URLSearchParams({ locality: "山目\\u0000地区" })), null);
});

test("trims harmless surrounding whitespace before locality inference", () => {
  const filters = parseSightingFilters(new URLSearchParams({ locality: "  花泉町涌津  " }));
  assert.equal(filters?.locality, "花泉町涌津");
  assert.equal(filters?.effectiveRegion, "hanaizumi");
});
