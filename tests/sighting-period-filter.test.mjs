import test from "node:test";
import assert from "node:assert/strict";
import { buildPeriodFilter } from "../src/lib/sightings/repository.ts";

test("period filters include sightings by observed date", () => {
  assert.equal(
    buildPeriodFilter("2026-12-05T00:00:00.000Z"),
    "(observed_at.gte.2026-12-05T00:00:00.000Z,and(observed_at.is.null,published_at.gte.2026-12-05T00:00:00.000Z))",
  );
});

test("period filters also retain records with unknown observation date but recent publication date", () => {
  const filter = buildPeriodFilter("2026-12-05T00:00:00.000Z");
  assert.match(filter, /observed_at\.is\.null,published_at\.gte\./);
});
