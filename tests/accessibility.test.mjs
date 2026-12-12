import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const shell = await readFile(new URL("../src/components/map-shell.tsx", import.meta.url), "utf8");
const styles = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");

test("provides a keyboard skip link to the main feed", () => {
  assert.match(shell, /className="skip-link" href="#main-content"/);
  assert.match(shell, /className="feed-heading" id="main-content"/);
  assert.match(styles, /\.skip-link:focus\s*\{/);
});

test("announces changing result counts and exposes the active view state", () => {
  assert.match(shell, /className="feed-count" aria-live="polite" aria-atomic="true"/);
  assert.match(shell, /aria-pressed=\{view === "map"\}/);
});

test("labels the map and source-status regions for assistive technology", () => {
  assert.match(shell, /role="region" aria-label=\{\`\$\{selected\.name\}の出没情報マップ\`\}/);
  assert.match(shell, /aria-labelledby="sources-title"/);
  assert.match(shell, /id="sources-title"/);
});
