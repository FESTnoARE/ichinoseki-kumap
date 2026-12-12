import test from "node:test";
import assert from "node:assert/strict";
import { persistAdapterResult } from "../src/lib/sources/persist.ts";

test("does not access the database while source reuse permission is disabled", async () => {
  let requests = 0;
  const fakeFetch = async () => {
    requests += 1;
    throw new Error("Database must not be contacted.");
  };

  await assert.rejects(
    persistAdapterResult("ichinoseki-city", {
      fetchedAt: "2026-12-12T00:00:00Z",
      completeness: "complete",
      records: [],
      warnings: [],
    }, fakeFetch),
    /Ingestion is disabled until reuse permission is confirmed/,
  );
  assert.equal(requests, 0);
});
