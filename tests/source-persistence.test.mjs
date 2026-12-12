import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assertSourceAdapterMayRun } from "../src/lib/sources/adapter.ts";

test("blocks persistence before any database client can be used for an unapproved source", () => {
  assert.throws(
    () => assertSourceAdapterMayRun("ichinoseki-city"),
    /Ingestion is disabled until reuse permission is confirmed/,
  );
});

test("bounds every ingestion database request and preserves an upstream abort signal", () => {
  const source = readFileSync(new URL("../src/lib/sources/persist.ts", import.meta.url), "utf8");
  assert.match(source, /signal:\s*init\.signal\s*\?\?\s*AbortSignal\.timeout\(10_000\)/);
  assert.match(source, /cache:\s*"no-store"/);
});

test("partial ingestion does not advance the last complete success timestamp", () => {
  const source = readFileSync(new URL("../src/lib/sources/persist.ts", import.meta.url), "utf8");
  assert.match(source, /\.\.\.\(completeness === "complete" \? \{ last_success_at: now \} : \{\}\)/);
  assert.match(source, /status: completeness === "complete" \? "healthy" : "stale"/);
});
