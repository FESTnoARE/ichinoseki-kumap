import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const sightingsRoute = readFileSync(new URL("../src/app/api/sightings/route.ts", import.meta.url), "utf8");
const localitiesRoute = readFileSync(new URL("../src/app/api/localities/route.ts", import.meta.url), "utf8");

test("sightings API applies no-store headers to success and error responses", () => {
  assert.match(sightingsRoute, /const NO_STORE_HEADERS = \{ "Cache-Control": "no-store, max-age=0" \}/);
  assert.match(sightingsRoute, /status: 400, headers: NO_STORE_HEADERS/);
  assert.match(sightingsRoute, /\{ headers: NO_STORE_HEADERS \}/);
  assert.match(sightingsRoute, /status: 503, headers: NO_STORE_HEADERS/);
});

test("locality API applies no-store headers to success and validation errors", () => {
  assert.match(localitiesRoute, /const NO_STORE_HEADERS = \{ "Cache-Control": "no-store, max-age=0" \}/);
  assert.match(localitiesRoute, /status: 400, headers: NO_STORE_HEADERS/);
  assert.match(localitiesRoute, /\{ headers: NO_STORE_HEADERS \}/);
});
