import test from "node:test";
import assert from "node:assert/strict";
import { normalizeLocality, resolveRegionFromLocality } from "../src/lib/regions.ts";

test("normalizes prefecture and city prefixes", () => {
  assert.equal(normalizeLocality("岩手県一関市花泉町涌津"), "花泉町涌津");
});

test("normalizes full-width spaces and compatibility characters", () => {
  assert.equal(normalizeLocality(" 花泉町　涌津 "), "花泉町涌津");
});

test("resolves only explicit regional prefixes", () => {
  assert.equal(resolveRegionFromLocality("一関市大東町摺沢"), "daito");
  assert.equal(resolveRegionFromLocality("藤沢町黄海"), "fujisawa");
  assert.equal(resolveRegionFromLocality("東山町長坂"), "higashiyama");
});

test("does not guess the region for an unprefixed locality", () => {
  assert.equal(resolveRegionFromLocality("山目"), null);
});
