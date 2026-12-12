import test from "node:test";
import assert from "node:assert/strict";

process.env.SUPABASE_URL = "https://example.supabase.co";
process.env.SUPABASE_ANON_KEY = "test-anon-key";

const { getLivePublicSourceStatuses, getPublicSourceStatuses } = await import("../src/lib/sources/registry.ts");

test("live source health is bounded by a five-second timeout", async () => {
  const originalFetch = globalThis.fetch;
  let requestSignal;
  globalThis.fetch = async (_input, init) => {
    requestSignal = init?.signal;
    return Response.json([
      { id: "ichinoseki-city", status: "healthy", last_success_at: "2026-12-12T01:00:00.000Z" },
    ]);
  };

  try {
    const statuses = await getLivePublicSourceStatuses();
    assert.equal(statuses.find((source) => source.id === "ichinoseki-city")?.status, "current");
    assert.equal(statuses.find((source) => source.id === "ichinoseki-city")?.lastFetchedAt, "2026-12-12T01:00:00.000Z");
    assert.ok(requestSignal instanceof AbortSignal);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("malformed live source rows are ignored without changing fallback statuses", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => Response.json([
    { id: "ichinoseki-city", status: "unexpected", last_success_at: "not-a-date" },
    { id: "unknown-source", status: "healthy", last_success_at: null },
    null,
  ]);

  try {
    const statuses = await getLivePublicSourceStatuses();
    const fallback = getPublicSourceStatuses();
    assert.deepEqual(statuses, fallback);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("source health request failures safely fall back to registry statuses", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error("network unavailable"); };

  try {
    assert.deepEqual(await getLivePublicSourceStatuses(), getPublicSourceStatuses());
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("reports missing freshness configuration without claiming the source is current", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => Response.json([
    { id: "ichinoseki-city", status: "freshness_unconfigured", last_success_at: "2026-12-12T01:00:00.000Z" },
  ]);

  try {
    const statuses = await getLivePublicSourceStatuses();
    assert.equal(statuses.find((source) => source.id === "ichinoseki-city")?.status, "freshness_unconfigured");
    assert.equal(statuses.find((source) => source.id === "ichinoseki-city")?.lastFetchedAt, "2026-12-12T01:00:00.000Z");
  } finally {
    globalThis.fetch = originalFetch;
  }
});
