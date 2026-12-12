import test from "node:test";
import assert from "node:assert/strict";
import { SOURCE_REGISTRY } from "../src/lib/sources/registry.ts";
import { runEnabledSourceAdapters, runSourceAdapter } from "../src/lib/sources/runner.ts";

process.env.SOURCE_INGESTION_ENABLED = "true";

const source = SOURCE_REGISTRY.find((item) => item.id === "ichinoseki-city");
const adapterResult = {
  fetchedAt: "2026-12-12T00:00:00.000Z",
  completeness: "complete",
  records: [],
  warnings: [],
};


test("registered adapter selection excludes unapproved or disabled sources", async () => {
  assert.ok(source);
  const { getRunnableSourceAdapters } = await import("../src/lib/sources/adapter.ts");
  const previousEnabled = source.ingestionEnabled;
  const previousPermission = source.reusePermission;
  const previousApproval = source.reuseApproval;
  try {
    source.ingestionEnabled = true;
    source.reusePermission = "pending";
    source.reuseApproval = null;
    assert.deepEqual(getRunnableSourceAdapters(), []);
    source.reusePermission = "approved";
  source.reuseApproval = {
    approvedAt: "2026-12-12T00:00:00.000Z",
    reviewer: "test reviewer",
    evidenceRef: "internal://permission-record",
    scope: ["collection", "storage", "processing", "publication", "redistribution"],
  };
    source.ingestionEnabled = false;
    assert.deepEqual(getRunnableSourceAdapters(), []);
  } finally {
    source.ingestionEnabled = previousEnabled;
    source.reusePermission = previousPermission;
    source.reuseApproval = previousApproval;
  }
});

test("permission gate prevents an unapproved adapter from being invoked", async () => {
  assert.ok(source);
  source.ingestionEnabled = false;
  let fetched = false;
  await assert.rejects(
    runSourceAdapter({
      sourceId: source.id,
      async fetch() {
        fetched = true;
        return adapterResult;
      },
    }, async () => undefined),
    /documented reuse approval is complete/,
  );
  assert.equal(fetched, false);
});

test("enabled adapter receives bounded context and persists only its result", async () => {
  assert.ok(source);
  const previous = source.ingestionEnabled;
  const previousPermission = source.reusePermission;
  const previousApproval = source.reuseApproval;
  source.reusePermission = "approved";
  source.reuseApproval = {
    approvedAt: "2026-12-12T00:00:00.000Z",
    reviewer: "test reviewer",
    evidenceRef: "internal://permission-record",
    scope: ["collection", "storage", "processing", "publication", "redistribution"],
  };
  source.ingestionEnabled = true;
  try {
    let context;
    let persisted;
    const outcome = await runSourceAdapter({
      sourceId: source.id,
      async fetch(value) {
        context = value;
        return adapterResult;
      },
    }, async (sourceId, result) => {
      persisted = { sourceId, result };
    }, { requestedAt: "2026-12-12T01:00:00.000Z", timeoutMs: 1000 });

    assert.deepEqual(outcome, { sourceId: source.id, status: "succeeded" });
    assert.equal(context.requestedAt, "2026-12-12T01:00:00.000Z");
    assert.ok(context.signal instanceof AbortSignal);
    assert.deepEqual(persisted, { sourceId: source.id, result: adapterResult });
  } finally {
    source.ingestionEnabled = previous;
    source.reusePermission = previousPermission;
    source.reuseApproval = previousApproval;
  }
});

test("adapter failure is isolated and returned as a bounded outcome", async () => {
  assert.ok(source);
  const previous = source.ingestionEnabled;
  const previousPermission = source.reusePermission;
  const previousApproval = source.reuseApproval;
  source.reusePermission = "approved";
  source.reuseApproval = {
    approvedAt: "2026-12-12T00:00:00.000Z",
    reviewer: "test reviewer",
    evidenceRef: "internal://permission-record",
    scope: ["collection", "storage", "processing", "publication", "redistribution"],
  };
  source.ingestionEnabled = true;
  try {
    const outcome = await runSourceAdapter({
      sourceId: source.id,
      async fetch() {
        throw new Error("upstream unavailable");
      },
    }, async () => {
      assert.fail("persistence must not run after fetch failure");
    });
    assert.deepEqual(outcome, {
      sourceId: source.id,
      status: "failed",
      error: "upstream unavailable",
    });
  } finally {
    source.ingestionEnabled = previous;
    source.reusePermission = previousPermission;
    source.reuseApproval = previousApproval;
  }
});

test("enabled adapters run sequentially and isolate individual failures", async () => {
  assert.ok(source);
  const previous = source.ingestionEnabled;
  const previousPermission = source.reusePermission;
  const previousApproval = source.reuseApproval;
  source.reusePermission = "approved";
  source.reuseApproval = {
    approvedAt: "2026-12-12T00:00:00.000Z",
    reviewer: "test reviewer",
    evidenceRef: "internal://permission-record",
    scope: ["collection", "storage", "processing", "publication", "redistribution"],
  };
  source.ingestionEnabled = true;
  try {
    const calls = [];
    const adapters = [
      {
        sourceId: source.id,
        async fetch() {
          calls.push("first");
          throw new Error("first adapter failed");
        },
      },
      {
        sourceId: source.id,
        async fetch() {
          calls.push("second");
          return adapterResult;
        },
      },
    ];
    const outcomes = await runEnabledSourceAdapters(async () => {
      calls.push("persist");
    }, {}, adapters);
    assert.deepEqual(calls, ["first", "second", "persist"]);
    assert.deepEqual(outcomes.map((outcome) => outcome.status), ["failed", "succeeded"]);
  } finally {
    source.ingestionEnabled = previous;
    source.reusePermission = previousPermission;
    source.reuseApproval = previousApproval;
  }
});


test("enabled flag cannot bypass pending reuse permission", async () => {
  assert.ok(source);
  const previousEnabled = source.ingestionEnabled;
  const previousPermission = source.reusePermission;
  const previousApproval = source.reuseApproval;
  source.ingestionEnabled = true;
  source.reusePermission = "pending";
  source.reuseApproval = null;
  let fetched = false;
  try {
    await assert.rejects(
      runSourceAdapter({
        sourceId: source.id,
        async fetch() {
          fetched = true;
          return adapterResult;
        },
      }, async () => undefined),
      /documented reuse approval is complete/,
    );
    assert.equal(fetched, false);
  } finally {
    source.ingestionEnabled = previousEnabled;
    source.reusePermission = previousPermission;
    source.reuseApproval = previousApproval;
  }
});

test("approved permission alone cannot bypass the explicit disabled flag", async () => {
  assert.ok(source);
  const previousEnabled = source.ingestionEnabled;
  const previousPermission = source.reusePermission;
  const previousApproval = source.reuseApproval;
  source.ingestionEnabled = false;
  source.reusePermission = "approved";
  source.reuseApproval = {
    approvedAt: "2026-12-12T00:00:00.000Z",
    reviewer: "test reviewer",
    evidenceRef: "internal://permission-record",
    scope: ["collection", "storage", "processing", "publication", "redistribution"],
  };
  try {
    await assert.rejects(
      runSourceAdapter({
        sourceId: source.id,
        async fetch() { return adapterResult; },
      }, async () => undefined),
      /Ingestion is disabled/,
    );
  } finally {
    source.ingestionEnabled = previousEnabled;
    source.reusePermission = previousPermission;
    source.reuseApproval = previousApproval;
  }
});


test("approved flag without complete evidence cannot run an adapter", async () => {
  assert.ok(source);
  const previousEnabled = source.ingestionEnabled;
  const previousPermission = source.reusePermission;
  const previousApproval = source.reuseApproval;
  source.ingestionEnabled = true;
  source.reusePermission = "approved";
  source.reuseApproval = {
    approvedAt: "2026-12-12T00:00:00.000Z",
    reviewer: "reviewer",
    evidenceRef: "internal://record",
    scope: ["collection", "storage"],
  };
  try {
    await assert.rejects(
      runSourceAdapter({
        sourceId: source.id,
        async fetch() { return adapterResult; },
      }, async () => undefined),
      /documented reuse approval is complete/,
    );
  } finally {
    source.ingestionEnabled = previousEnabled;
    source.reusePermission = previousPermission;
    source.reuseApproval = previousApproval;
  }
});


test("malformed approval metadata fails closed", async () => {
  assert.ok(source);
  const previousEnabled = source.ingestionEnabled;
  const previousPermission = source.reusePermission;
  const previousApproval = source.reuseApproval;
  source.ingestionEnabled = true;
  source.reusePermission = "approved";
  source.reuseApproval = {
    approvedAt: "2026-12-12T00:00:00.000Z",
    reviewer: "reviewer",
    evidenceRef: "internal://record",
    scope: null,
  };
  try {
    await assert.rejects(
      runSourceAdapter({
        sourceId: source.id,
        async fetch() { return adapterResult; },
      }, async () => undefined),
      /documented reuse approval is complete/,
    );
  } finally {
    source.ingestionEnabled = previousEnabled;
    source.reusePermission = previousPermission;
    source.reuseApproval = previousApproval;
  }
});

test("rejects unsafe adapter timeout configuration", async () => {
  assert.ok(source);
  const previous = source.ingestionEnabled;
  const previousPermission = source.reusePermission;
  const previousApproval = source.reuseApproval;
  source.reusePermission = "approved";
  source.reuseApproval = {
    approvedAt: "2026-12-12T00:00:00.000Z",
    reviewer: "test reviewer",
    evidenceRef: "internal://permission-record",
    scope: ["collection", "storage", "processing", "publication", "redistribution"],
  };
  source.ingestionEnabled = true;
  try {
    await assert.rejects(
      runSourceAdapter({
        sourceId: source.id,
        async fetch() { return adapterResult; },
      }, async () => undefined, { timeoutMs: 0 }),
      /between 1 and 300000/,
    );
  } finally {
    source.ingestionEnabled = previous;
    source.reusePermission = previousPermission;
    source.reuseApproval = previousApproval;
  }
});

test("global kill switch blocks a fully approved and enabled adapter", async () => {
  assert.ok(source);
  const previousEnabled = source.ingestionEnabled;
  const previousPermission = source.reusePermission;
  const previousApproval = source.reuseApproval;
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
  let fetched = false;
  try {
    await assert.rejects(
      runSourceAdapter({
        sourceId: source.id,
        async fetch() { fetched = true; return adapterResult; },
      }, async () => undefined),
      /Global source ingestion is disabled/,
    );
    assert.equal(fetched, false);
  } finally {
    source.ingestionEnabled = previousEnabled;
    source.reusePermission = previousPermission;
    source.reuseApproval = previousApproval;
    if (previousGlobal === undefined) delete process.env.SOURCE_INGESTION_ENABLED;
    else process.env.SOURCE_INGESTION_ENABLED = previousGlobal;
  }
});

test("global kill switch blocks injected adapter batches without invoking fetch", async () => {
  assert.ok(source);
  const previousEnabled = source.ingestionEnabled;
  const previousPermission = source.reusePermission;
  const previousApproval = source.reuseApproval;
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
  let fetched = false;
  try {
    const outcomes = await runEnabledSourceAdapters(async () => undefined, {}, [{
      sourceId: source.id,
      async fetch() { fetched = true; return adapterResult; },
    }]);
    assert.deepEqual(outcomes, []);
    assert.equal(fetched, false);
  } finally {
    source.ingestionEnabled = previousEnabled;
    source.reusePermission = previousPermission;
    source.reuseApproval = previousApproval;
    if (previousGlobal === undefined) delete process.env.SOURCE_INGESTION_ENABLED;
    else process.env.SOURCE_INGESTION_ENABLED = previousGlobal;
  }
});
