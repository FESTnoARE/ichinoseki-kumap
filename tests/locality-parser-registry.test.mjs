import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  createOfficialLocalityParserRegistry,
  parseOfficialLocalityPayload,
} from "../src/lib/locality-import/parser-registry.ts";

const fixturePath = new URL("./fixtures/locality-import/normalized-contract.fixture.json", import.meta.url);

function createFixtureParser() {
  return {
    formatVersion: "test-normalized-json-v1",
    parse(source, context) {
      const decoded = JSON.parse(new TextDecoder().decode(source));
      assert.equal(decoded.formatVersion, context.formatVersion);
      return decoded.records;
    },
  };
}

test("dispatches an explicitly registered parser and returns normalized fixture records", async () => {
  const fixture = JSON.parse(await readFile(fixturePath, "utf8"));
  const source = new TextEncoder().encode(JSON.stringify(fixture));
  const registry = createOfficialLocalityParserRegistry([createFixtureParser()]);
  const records = await parseOfficialLocalityPayload(
    source,
    "test-normalized-json-v1",
    "032093",
    registry,
  );
  assert.equal(records.length, 2);
  assert.equal(records[0].townCode, "SAMPLE-0001");
  assert.equal(records[0].municipalityCode, "032093");
  assert.equal(records[0].authority, "official_abr");
});

test("fails closed for unknown versions instead of falling back to another parser", async () => {
  const registry = createOfficialLocalityParserRegistry([createFixtureParser()]);
  await assert.rejects(
    parseOfficialLocalityPayload(new TextEncoder().encode("{}"), "abr-csv-unknown", "032093", registry),
    /official_format_unsupported/,
  );
});

test("rejects duplicate parser versions and malformed source bounds", async () => {
  const parser = createFixtureParser();
  assert.throws(() => createOfficialLocalityParserRegistry([parser, parser]), /parser_format_version_duplicate/);
  const registry = createOfficialLocalityParserRegistry([parser]);
  await assert.rejects(
    parseOfficialLocalityPayload(new Uint8Array(), parser.formatVersion, "032093", registry),
    /source_payload_empty/,
  );
  await assert.rejects(
    parseOfficialLocalityPayload(new Uint8Array(8), parser.formatVersion, "032093", registry, 4),
    /source_payload_too_large/,
  );
  await assert.rejects(
    parseOfficialLocalityPayload(new Uint8Array([1]), parser.formatVersion, "03293", registry),
    /municipality_code_invalid/,
  );
});

test("rejects invalid registry configuration", () => {
  assert.throws(
    () => createOfficialLocalityParserRegistry([{ formatVersion: "  ", parse: () => [] }]),
    /parser_format_version_missing/,
  );
});
