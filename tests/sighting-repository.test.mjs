import test from "node:test";
import assert from "node:assert/strict";

process.env.SUPABASE_URL = "https://example.supabase.co";
process.env.SUPABASE_ANON_KEY = "test-anon-key";

const { querySightings } = await import("../src/lib/sightings/repository.ts");

const filters = { region: "all", locality: "", period: "all", category: "all" };
const validRow = {
  id: "sighting-1",
  category: "sighting",
  summary: "クマの目撃情報",
  locality: "山目",
  observed_at: "2026-12-11T08:00:00Z",
  published_at: null,
  fetched_at: "2026-12-11T09:00:00Z",
  verification: "official",
  source_url: "https://example.com/report",
  location_precision: "area",
  location: { type: "Point", coordinates: [141.1, 38.9] },
  source_name: "一関市",
};

test("public sightings requests have a bounded timeout", async () => {
  const originalFetch = globalThis.fetch;
  let requestSignal;
  globalThis.fetch = async (_input, init) => {
    requestSignal = init?.signal;
    return Response.json([]);
  };

  try {
    const result = await querySightings(filters);
    assert.equal(result.databaseConfigured, true);
    assert.deepEqual(result.sightings, []);
    assert.ok(requestSignal instanceof AbortSignal);
    assert.equal(requestSignal?.aborted, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("public sightings request failures are surfaced to the API boundary", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error("database unavailable"); };

  try {
    await assert.rejects(querySightings(filters), /database unavailable/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("valid database rows are normalized and invalid rows are discarded", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => Response.json([
    validRow,
    { ...validRow, id: "bad-category", category: "unknown" },
    { ...validRow, id: "bad-coordinate", location: { type: "Point", coordinates: [500, 38] } },
    null,
  ]);

  try {
    const result = await querySightings(filters);
    assert.equal(result.sightings.length, 1);
    assert.deepEqual(result.sightings[0], {
      id: "sighting-1",
      category: "sighting",
      summary: "クマの目撃情報",
      locality: "山目",
      observedAt: "2026-12-11T08:00:00Z",
      publishedAt: null,
      fetchedAt: "2026-12-11T09:00:00Z",
      verification: "official",
      sourceName: "一関市",
      sourceUrl: "https://example.com/report",
      locationPrecision: "area",
      coordinates: [38.9, 141.1],
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("non-array database payloads fail safely", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => Response.json({ unexpected: true });

  try {
    await assert.rejects(querySightings(filters), /invalid response/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
