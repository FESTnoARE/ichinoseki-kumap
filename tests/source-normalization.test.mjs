import test from "node:test";
import assert from "node:assert/strict";
import { getAdapterRecordIdentity, normalizeAdapterResult } from "../src/lib/sources/normalize.ts";

const validRecord = (overrides = {}) => ({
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
  location: { latitude: 38.8, longitude: 141.1, precision: "area" },
  ...overrides,
});

test("normalizes valid records and preserves source timestamps and provenance", () => {
  const result = normalizeAdapterResult("ichinoseki-city", {
    fetchedAt: "2026-12-12T00:00:00Z",
    completeness: "complete",
    records: [validRecord()],
    warnings: [],
  });
  assert.equal(result.records.length, 1);
  assert.equal(result.records[0].summary, "クマの目撃情報");
  assert.equal(result.records[0].sourceUrl, "https://www.city.ichinoseki.iwate.jp/archive/contents-119728");
  assert.equal(result.completeness, "complete");
  assert.equal(result.rejectedCount, 0);
});

test("rejects insecure or off-origin URLs and invalid coordinates", () => {
  const result = normalizeAdapterResult("ichinoseki-city", {
    fetchedAt: "2026-12-12T00:00:00Z",
    completeness: "complete",
    records: [
      validRecord({ sourceUrl: "http://www.city.ichinoseki.iwate.jp/example" }),
      validRecord({ sourceUrl: "https://example.com/report" }),
      validRecord({ location: { latitude: 100, longitude: 141, precision: "exact" } }),
      validRecord({ summary: "不正\u0000テキスト" }),
    ],
    warnings: [],
  });
  assert.equal(result.records.length, 0);
  assert.equal(result.rejectedCount, 4);
  assert.equal(result.completeness, "partial");
});

test("drops duplicate external IDs and duplicate fallback content hashes", () => {
  const result = normalizeAdapterResult("ichinoseki-city", {
    fetchedAt: "2026-12-12T00:00:00Z",
    completeness: "complete",
    records: [
      validRecord(),
      validRecord({ summary: "重複した同一ID" }),
      validRecord({ externalId: null, contentHash: "same-hash" }),
      validRecord({ externalId: null, contentHash: "same-hash", summary: "重複した同一ハッシュ" }),
      validRecord({ externalId: "city-002", contentHash: "same-hash", summary: "異なるIDでも同じ内容ハッシュ" }),
    ],
    warnings: [],
  });
  assert.equal(result.records.length, 2);
  assert.equal(result.rejectedCount, 3);
  assert.equal(result.completeness, "partial");
});

test("creates source-scoped stable identities", () => {
  assert.equal(getAdapterRecordIdentity("ichinoseki-city", validRecord()), "ichinoseki-city:external:city-001");
  assert.equal(getAdapterRecordIdentity("iwate-bears", validRecord()), "iwate-bears:external:city-001");
});

test("rejects unknown sources and invalid fetch timestamps", () => {
  assert.throws(() => normalizeAdapterResult("unknown-source", { fetchedAt: "2026-12-12", completeness: "complete", records: [], warnings: [] }), /Unknown data source/);
  assert.throws(() => normalizeAdapterResult("ichinoseki-city", { fetchedAt: "not-a-date", completeness: "complete", records: [], warnings: [] }), /invalid fetchedAt/);
});

test("rejects missing or non-object location values from untrusted adapters", () => {
  const result = normalizeAdapterResult("ichinoseki-city", {
    fetchedAt: "2026-12-12T00:00:00Z",
    completeness: "complete",
    records: [
      validRecord({ location: undefined }),
      validRecord({ location: "花泉町" }),
      validRecord({ location: 123 }),
    ],
    warnings: [],
  });
  assert.equal(result.records.length, 0);
  assert.equal(result.rejectedCount, 3);
  assert.equal(result.completeness, "partial");
});
