import test from "node:test";
import assert from "node:assert/strict";
import { SOURCE_REGISTRY } from "../src/lib/sources/registry.ts";
import { getSourceReadinessReport } from "../src/lib/sources/readiness.ts";

test("readiness report explains why every current source is blocked", () => {
  const report = getSourceReadinessReport();
  assert.equal(report.length, SOURCE_REGISTRY.length);
  assert.ok(report.every((item) => !item.ready));
  assert.ok(report.every((item) => item.reason === "permission_pending"));
  assert.ok(report.every((item) => !("reuseApproval" in item)));
  assert.ok(report.every((item) => !("evidenceRef" in item)));
});

test("readiness report identifies missing evidence before enablement", () => {
  const source = SOURCE_REGISTRY.find((item) => item.id === "ichinoseki-city");
  assert.ok(source);
  const previousPermission = source.reusePermission;
  const previousApproval = source.reuseApproval;
  const previousEnabled = source.ingestionEnabled;
  try {
    source.reusePermission = "approved";
    source.reuseApproval = null;
    source.ingestionEnabled = true;
    const item = getSourceReadinessReport().find((entry) => entry.sourceId === source.id);
    assert.equal(item?.reason, "approval_evidence_incomplete");
    assert.equal(item?.ready, false);
  } finally {
    source.reusePermission = previousPermission;
    source.reuseApproval = previousApproval;
    source.ingestionEnabled = previousEnabled;
  }
});

test("readiness report distinguishes approved but intentionally disabled sources", () => {
  const source = SOURCE_REGISTRY.find((item) => item.id === "ichinoseki-city");
  assert.ok(source);
  const previousPermission = source.reusePermission;
  const previousApproval = source.reuseApproval;
  const previousEnabled = source.ingestionEnabled;
  try {
    source.reusePermission = "approved";
    source.reuseApproval = {
      approvedAt: "2026-12-12T00:00:00.000Z",
      reviewer: "test reviewer",
      evidenceRef: "internal://permission-record",
      scope: ["collection", "storage", "processing", "publication", "redistribution"],
    };
    source.ingestionEnabled = false;
    const item = getSourceReadinessReport().find((entry) => entry.sourceId === source.id);
    assert.equal(item?.reason, "ingestion_disabled");
    assert.equal(item?.ready, false);
  } finally {
    source.reusePermission = previousPermission;
    source.reuseApproval = previousApproval;
    source.ingestionEnabled = previousEnabled;
  }
});

test("readiness report distinguishes an approved but unregistered adapter", () => {
  const source = SOURCE_REGISTRY.find((item) => item.id === "ichinoseki-city");
  assert.ok(source);
  const previousPermission = source.reusePermission;
  const previousApproval = source.reuseApproval;
  const previousEnabled = source.ingestionEnabled;
  try {
    source.reusePermission = "approved";
    source.reuseApproval = {
      approvedAt: "2026-12-12T00:00:00.000Z",
      reviewer: "test reviewer",
      evidenceRef: "internal://permission-record",
      scope: ["collection", "storage", "processing", "publication", "redistribution"],
    };
    source.ingestionEnabled = true;
    const item = getSourceReadinessReport([]).find((entry) => entry.sourceId === source.id);
    assert.equal(item?.reason, "adapter_not_registered");
    assert.equal(item?.ready, false);
  } finally {
    source.reusePermission = previousPermission;
    source.reuseApproval = previousApproval;
    source.ingestionEnabled = previousEnabled;
  }
});

test("readiness report marks a fully approved, enabled, registered adapter ready", () => {
  const source = SOURCE_REGISTRY.find((item) => item.id === "ichinoseki-city");
  assert.ok(source);
  const previousPermission = source.reusePermission;
  const previousApproval = source.reuseApproval;
  const previousEnabled = source.ingestionEnabled;
  const previousGlobal = process.env.SOURCE_INGESTION_ENABLED;
  try {
    source.reusePermission = "approved";
    source.reuseApproval = {
      approvedAt: "2026-12-12T00:00:00.000Z",
      reviewer: "test reviewer",
      evidenceRef: "internal://permission-record",
      scope: ["collection", "storage", "processing", "publication", "redistribution"],
    };
    source.ingestionEnabled = true;
    process.env.SOURCE_INGESTION_ENABLED = "true";
    const item = getSourceReadinessReport([{ sourceId: source.id }]).find((entry) => entry.sourceId === source.id);
    assert.equal(item?.reason, "ready");
    assert.equal(item?.ready, true);
  } finally {
    source.reusePermission = previousPermission;
    source.reuseApproval = previousApproval;
    source.ingestionEnabled = previousEnabled;
    if (previousGlobal === undefined) delete process.env.SOURCE_INGESTION_ENABLED;
    else process.env.SOURCE_INGESTION_ENABLED = previousGlobal;
  }
});

test("readiness report surfaces the global kill switch even for a ready source", () => {
  const source = SOURCE_REGISTRY.find((item) => item.id === "ichinoseki-city");
  assert.ok(source);
  const previousPermission = source.reusePermission;
  const previousApproval = source.reuseApproval;
  const previousEnabled = source.ingestionEnabled;
  const previousGlobal = process.env.SOURCE_INGESTION_ENABLED;
  source.reusePermission = "approved";
  source.reuseApproval = {
    approvedAt: "2026-12-12T00:00:00.000Z",
    reviewer: "test reviewer",
    evidenceRef: "internal://permission-record",
    scope: ["collection", "storage", "processing", "publication", "redistribution"],
  };
  source.ingestionEnabled = true;
  delete process.env.SOURCE_INGESTION_ENABLED;
  try {
    const item = getSourceReadinessReport([{ sourceId: source.id }]).find((entry) => entry.sourceId === source.id);
    assert.equal(item?.reason, "global_ingestion_disabled");
    assert.equal(item?.ready, false);
  } finally {
    source.reusePermission = previousPermission;
    source.reuseApproval = previousApproval;
    source.ingestionEnabled = previousEnabled;
    if (previousGlobal === undefined) delete process.env.SOURCE_INGESTION_ENABLED;
    else process.env.SOURCE_INGESTION_ENABLED = previousGlobal;
  }
});
