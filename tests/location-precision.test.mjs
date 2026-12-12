import test from "node:test";
import assert from "node:assert/strict";
import {
  getLocationMarkerRadius,
  getLocationPrecisionLabel,
  isMappablePrecision,
} from "../src/lib/sightings/location-precision.ts";

test("unknown precision is excluded from the map", () => {
  assert.equal(isMappablePrecision("unknown"), false);
});

test("known precision levels are mappable", () => {
  for (const precision of ["exact", "block", "area", "region"]) {
    assert.equal(isMappablePrecision(precision), true);
  }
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
