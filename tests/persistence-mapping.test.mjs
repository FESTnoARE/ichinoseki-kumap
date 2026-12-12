import test from "node:test";
import assert from "node:assert/strict";
import { toPersistencePayload } from "../src/lib/sources/persistence-mapping.ts";

const baseRecord = {
  externalId: "city-001",
  category: "sighting",
  region: "hanaizumi",
  summary: "クマの目撃情報",
  locality: "花泉町涌津",
  observedAt: "2026-12-11T10:00:00+09:00",
  publishedAt: "2026-12-11T11:00:00+09:00",
  sourceUrl: "https://www.city.ichinoseki.iwate.jp/archive/contents-119728",
  contentHash: "sha256-example-001",
  verification: "official",
};

test("maps coordinates to GeoJSON longitude-latitude order for the PostGIS RPC", () => {
  const payload = toPersistencePayload("ichinoseki-city", "2026-12-12T00:00:00Z", {
    ...baseRecord,
    location: { latitude: 38.8, longitude: 141.1, precision: "area" },
  });
  assert.deepEqual(payload.location, {
    type: "Point",
    coordinates: [141.1, 38.8],
  });
  assert.equal(payload.location_precision, "area");
  assert.equal(payload.region, "hanaizumi");
});

test("keeps location-free records at region precision and omits withdrawal mutations", () => {
  const payload = toPersistencePayload("ichinoseki-city", "2026-12-12T00:00:00Z", {
    ...baseRecord,
    location: null,
  });
  assert.equal(payload.location, null);
  assert.equal(payload.location_precision, "region");
  assert.equal("withdrawn_at" in payload, false);
  assert.equal(payload.verification, "official");
});
