import test from "node:test";
import assert from "node:assert/strict";
import {
  getLocationMarkerRadius,
  getLocationPrecisionLabel,
  getSafeMapCoordinates,
  isMappablePrecision,
} from "../src/lib/sightings/location-precision.ts";

test("unknown precision is excluded from the map", () => {
  assert.equal(isMappablePrecision("unknown"), false);
  assert.equal(getSafeMapCoordinates([38.9, 141.1], "unknown"), null);
});

test("known precision levels are mappable", () => {
  for (const precision of ["exact", "block", "area", "region"]) {
    assert.equal(isMappablePrecision(precision), true);
  }
});

test("unexpected runtime precision values are excluded from the map", () => {
  assert.equal(isMappablePrecision("unrecognized"), false);
  assert.equal(isMappablePrecision(undefined), false);
  assert.equal(getSafeMapCoordinates([38.9, 141.1], "unrecognized"), null);
});

test("broader location precision uses a larger, less specific marker", () => {
  assert.ok(getLocationMarkerRadius("exact") < getLocationMarkerRadius("block"));
  assert.ok(getLocationMarkerRadius("block") < getLocationMarkerRadius("area"));
  assert.ok(getLocationMarkerRadius("area") < getLocationMarkerRadius("region"));
});

test("each precision level has an explicit Japanese label", () => {
  assert.equal(getLocationPrecisionLabel("exact"), "地点");
  assert.equal(getLocationPrecisionLabel("region"), "地域の概略位置");
});

test("valid coordinates pass through unchanged", () => {
  assert.deepEqual(getSafeMapCoordinates([38.934, 141.126], "area"), [38.934, 141.126]);
});

test("invalid, non-finite, or out-of-range coordinates are rejected", () => {
  assert.equal(getSafeMapCoordinates([91, 141], "exact"), null);
  assert.equal(getSafeMapCoordinates([38, 181], "exact"), null);
  assert.equal(getSafeMapCoordinates([Number.NaN, 141], "exact"), null);
  assert.equal(getSafeMapCoordinates([38, Number.POSITIVE_INFINITY], "exact"), null);
  assert.equal(getSafeMapCoordinates(null, "exact"), null);
});
