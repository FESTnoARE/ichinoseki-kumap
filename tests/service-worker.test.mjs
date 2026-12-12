import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const worker = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");

test("does not intercept API requests so live sighting data is never served from cache", () => {
  assert.match(worker, /url\.pathname\.startsWith\(new URL\("api\/", APP_ROOT\)\.pathname\)/);
  assert.match(worker, /Live sighting and locality data must never be replaced by stale cached API responses/);
});

test("uses the active app scope as the offline navigation fallback", () => {
  assert.match(worker, /if \(request\.mode === "navigate"\)/);
  assert.match(worker, /caches\.match\(APP_ROOT_URL\)/);
  assert.match(worker, /const APP_SHELL = \[/);
  assert.match(worker, /new URL\("manifest\.webmanifest", APP_ROOT\)/);
});

test("limits runtime asset caching to same-origin app assets", () => {
  assert.match(worker, /url\.origin !== self\.location\.origin/);
  assert.match(worker, /const isAppAsset = \["style", "script", "image", "font"\]/);
  assert.match(worker, /if \(response\.ok\)/);
});
