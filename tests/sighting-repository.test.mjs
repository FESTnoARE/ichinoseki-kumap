import test from "node:test";
import assert from "node:assert/strict";

process.env.SUPABASE_URL = "https://example.supabase.co";
process.env.SUPABASE_ANON_KEY = "test-anon-key";

const { querySightings } = await import("../src/lib/sightings/repository.ts");

const filters = { region: "all", locality: "", period: "all", category: "all" };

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
