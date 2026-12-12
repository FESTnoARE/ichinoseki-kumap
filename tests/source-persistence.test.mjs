import test from "node:test";
import assert from "node:assert/strict";
import { assertSourceAdapterMayRun } from "../src/lib/sources/adapter.ts";

test("blocks persistence before any database client can be used for an unapproved source", () => {
  assert.throws(
    () => assertSourceAdapterMayRun("ichinoseki-city"),
    /Ingestion is disabled until reuse permission is confirmed/,
  );
});
