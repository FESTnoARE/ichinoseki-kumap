import test from "node:test";
import assert from "node:assert/strict";
import { inspectSourceHealth, runSourceHealthCheck } from "../scripts/source-health-check.mjs";

test("classifies source health and treats unconfigured thresholds as notices", () => {
  const report = inspectSourceHealth([
    { id: "enabled", status: "healthy", last_success_at: "2026-12-12T01:00:00.000Z" },
    { id: "pending", status: "freshness_unconfigured", last_success_at: null },
    { id: "disabled", status: "not_connected", last_success_at: null },
  ]);
  assert.equal(report.healthy.length, 1);
  assert.equal(report.unconfigured.length, 1);
  assert.equal(report.disconnected.length, 1);
  assert.equal(report.critical.length, 0);
});

test("marks stale and unavailable sources as critical", () => {
  const report = inspectSourceHealth([
    { id: "stale-feed", status: "stale", last_success_at: "2026-12-11T01:00:00.000Z" },
    { id: "failed-feed", status: "unavailable", last_success_at: null },
  ]);
  assert.deepEqual(report.critical.map((source) => source.id), ["stale-feed", "failed-feed"]);
});

test("rejects empty or malformed health responses", () => {
  assert.throws(() => inspectSourceHealth([]), /non-empty array/);
  assert.throws(() => inspectSourceHealth([{ id: "x", status: "unknown", last_success_at: null }]), /invalid row/);
  assert.throws(() => inspectSourceHealth([{ id: "x", status: "healthy", last_success_at: "invalid" }]), /invalid row/);
});

test("queries only the public status projection with a bounded request", async () => {
  let requestUrl;
  let requestInit;
  const summary = await runSourceHealthCheck({
    url: "https://example.supabase.co/",
    anonKey: "anon-test",
    now: new Date("2026-12-12T00:00:00.000Z"),
    fetcher: async (url, init) => {
      requestUrl = url;
      requestInit = init;
      return Response.json([{ id: "pending", status: "freshness_unconfigured", last_success_at: null }]);
    },
  });
  assert.equal(requestUrl, "https://example.supabase.co/rest/v1/public_source_status?select=id,status,last_success_at&limit=100");
  assert.equal(requestInit.headers.apikey, "anon-test");
  assert.equal(requestInit.cache, "no-store");
  assert.ok(requestInit.signal instanceof AbortSignal);
  assert.match(summary, /Freshness not configured: 1/);
});

test("fails the monitor when a source is stale or unavailable", async () => {
  await assert.rejects(
    runSourceHealthCheck({
      url: "https://example.supabase.co",
      anonKey: "anon-test",
      fetcher: async () => Response.json([
        { id: "broken", status: "unavailable", last_success_at: null },
      ]),
    }),
    /require operator attention/,
  );
});

test("fails closed for missing credentials and HTTP errors", async () => {
  await assert.rejects(runSourceHealthCheck({ url: "", anonKey: "" }), /required/);
  await assert.rejects(
    runSourceHealthCheck({
      url: "https://example.supabase.co",
      anonKey: "anon-test",
      fetcher: async () => new Response(null, { status: 503 }),
    }),
    /HTTP 503/,
  );
});
