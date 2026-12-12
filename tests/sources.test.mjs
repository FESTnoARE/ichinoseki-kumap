import test from "node:test";
import assert from "node:assert/strict";
import { SOURCE_REGISTRY, getPublicSourceStatuses } from "../src/lib/sources/registry.ts";
import { SOURCE_ADAPTERS, assertSourceAdapterMayRun, getRunnableSourceAdapters, isGlobalIngestionEnabled } from "../src/lib/sources/adapter.ts";

test("all external source ingestion remains disabled until permission is confirmed", () => {
  assert.ok(SOURCE_REGISTRY.length > 0);
  assert.ok(SOURCE_REGISTRY.every((source) => source.ingestionEnabled === false));
  assert.ok(SOURCE_REGISTRY.every((source) => source.reuseApproval === null));
});

test("Ichinoseki e-map remains permission-gated", () => {
  const source = SOURCE_REGISTRY.find((item) => item.id === "ichinoseki-e-map");
  assert.ok(source);
  assert.equal(source.reusePermission, "restricted_personal_use_only");
  assert.equal(source.status, "permission_pending");
  assert.equal(source.ingestionEnabled, false);
});

test("Iwate Bears is not treated as an undocumented public API", () => {
  const source = SOURCE_REGISTRY.find((item) => item.id === "iwate-bears");
  assert.ok(source);
  assert.equal(source.reusePermission, "pending");
  assert.equal(source.ingestionEnabled, false);
  assert.match(source.note, /公開API/);
});

test("the discontinued Ichinoseki email service is not registered", () => {
  assert.ok(SOURCE_REGISTRY.every((source) => !/一関メール|いちのせきメール/.test(source.name)));
});

test("no source adapter can run before a source is explicitly enabled", () => {
  assert.equal(SOURCE_ADAPTERS.length, 0);
  assert.deepEqual(getRunnableSourceAdapters(), []);
  assert.throws(() => assertSourceAdapterMayRun("ichinoseki-e-map"), /documented reuse approval is complete/);
  assert.throws(() => assertSourceAdapterMayRun("unknown-source"), /Unknown data source/);
});

test("public source status does not expose ingestion controls", () => {
  const statuses = getPublicSourceStatuses();
  assert.equal(statuses.length, SOURCE_REGISTRY.length);
  assert.ok(statuses.every((source) => !("ingestionEnabled" in source)));
  assert.ok(statuses.every((source) => !("reusePermission" in source)));
});

test("global ingestion switch is enabled only by the exact string true", () => {
  const previous = process.env.SOURCE_INGESTION_ENABLED;
  try {
    for (const value of [undefined, "", "false", "1", "TRUE", "yes"]) {
      if (value === undefined) delete process.env.SOURCE_INGESTION_ENABLED;
      else process.env.SOURCE_INGESTION_ENABLED = value;
      assert.equal(isGlobalIngestionEnabled(), false, String(value));
    }
    process.env.SOURCE_INGESTION_ENABLED = "true";
    assert.equal(isGlobalIngestionEnabled(), true);
  } finally {
    if (previous === undefined) delete process.env.SOURCE_INGESTION_ENABLED;
    else process.env.SOURCE_INGESTION_ENABLED = previous;
  }
});
