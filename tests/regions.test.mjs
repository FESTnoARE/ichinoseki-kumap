import test from "node:test";
import assert from "node:assert/strict";
import {
  COMMUNITY_DISTRICTS,
  LOCALITY_PREFIX_OPTIONS,
  normalizeLocality,
  resolveRegionFromLocality,
} from "../src/lib/regions.ts";

test("normalizes prefecture and city prefixes", () => {
  assert.equal(normalizeLocality("岩手県一関市花泉町涌津"), "花泉町涌津");
});

test("normalizes full-width spaces and compatibility characters", () => {
  assert.equal(normalizeLocality(" 花泉町　涌津 "), "花泉町涌津");
});

test("normalizes community suffixes for autocomplete values", () => {
  assert.equal(normalizeLocality("山目地区"), "山目");
  assert.equal(normalizeLocality("一関地域"), "一関");
});

test("resolves explicit former-town prefixes and suffixed community district labels", () => {
  assert.equal(resolveRegionFromLocality("一関市大東町摺沢"), "daito");
  assert.equal(resolveRegionFromLocality("藤沢町黄海"), "fujisawa");
  assert.equal(resolveRegionFromLocality("東山町長坂"), "higashiyama");
  assert.equal(resolveRegionFromLocality("山目地区"), "ichinoseki");
  assert.equal(resolveRegionFromLocality("山目"), null);
  assert.equal(resolveRegionFromLocality("油島"), null);
  assert.equal(resolveRegionFromLocality("花泉町油島"), "hanaizumi");
  assert.equal(resolveRegionFromLocality(" 岩手県 一関市 花泉町　涌津 "), "hanaizumi");
  assert.equal(resolveRegionFromLocality("狐禅寺"), null);
  assert.equal(resolveRegionFromLocality("狐禅寺地区"), "ichinoseki");
});

test("does not guess the region for an unknown locality", () => {
  assert.equal(resolveRegionFromLocality("未登録の地名"), null);
});

test("contains 34 community district candidates grouped by official region", () => {
  assert.equal(COMMUNITY_DISTRICTS.length, 34);
  assert.ok(LOCALITY_PREFIX_OPTIONS.includes("山目"));
  assert.ok(LOCALITY_PREFIX_OPTIONS.includes("花泉町"));
});
