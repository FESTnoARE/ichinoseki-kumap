import test from "node:test";
import assert from "node:assert/strict";
import { parseLocalityFilters } from "../src/lib/localities/filters.ts";

test("uses defaults for an empty locality query", () => {
  assert.deepEqual(parseLocalityFilters(new URLSearchParams()), {
    region: "all",
    query: "",
  });
});

test("trims harmless whitespace and preserves a valid region", () => {
  assert.deepEqual(parseLocalityFilters(new URLSearchParams({
    region: "hanaizumi",
    q: "  花泉町涌津  ",
  })), {
    region: "hanaizumi",
    query: "花泉町涌津",
  });
});

test("rejects unknown regions and oversized queries", () => {
  assert.equal(parseLocalityFilters(new URLSearchParams({ region: "unknown" })), null);
  assert.equal(parseLocalityFilters(new URLSearchParams({ q: "あ".repeat(101) })), null);
});

test("rejects duplicate query parameters", () => {
  const params = new URLSearchParams();
  params.append("q", "山目");
  params.append("q", "大東");
  assert.equal(parseLocalityFilters(params), null);
});

test("rejects control characters in locality queries", () => {
  assert.equal(parseLocalityFilters(new URLSearchParams({ q: "山目\\u0000地区" })), null);
  assert.equal(parseLocalityFilters(new URLSearchParams({ q: "山目\\u0085地区" })), null);
});
