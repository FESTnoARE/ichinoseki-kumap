import test from "node:test";
import assert from "node:assert/strict";
import { buildPeriodFilter } from "../src/lib/sightings/repository.ts";

const cutoff = "2026-12-05T00:00:00.000Z";

test("period filters include sightings by observed date", () => {
  assert.equal(
    buildPeriodFilter(cutoff),
    "(observed_at.gte.2026-12-05T00:00:00.000Z,and(observed_at.is.null,or(published_at.gte.2026-12-05T00:00:00.000Z,and(published_at.is.null,fetched_at.gte.2026-12-05T00:00:00.000Z))))",
  );
});

test("period filters fall back to publication date when observation date is unknown", () => {
  assert.match(buildPeriodFilter(cutoff), /observed_at\.is\.null,or\(published_at\.gte\./);
});

test("period filters fall back to retrieval date when both event and publication dates are unknown", () => {
  assert.match(buildPeriodFilter(cutoff), /published_at\.is\.null,fetched_at\.gte\./);
});
