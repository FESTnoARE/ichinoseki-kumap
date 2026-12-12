import type { NormalizedLocalityRecord } from "./contract.ts";

export type OfficialLocalityParserContext = {
  formatVersion: string;
  municipalityCode: string;
};

export type OfficialLocalityFormatParser = {
  /** Exact official format version this parser understands. */
  formatVersion: string;
  /** Converts source bytes into the stable application-side contract. */
  parse(
    source: Uint8Array,
    context: OfficialLocalityParserContext,
  ): Promise<NormalizedLocalityRecord[]> | NormalizedLocalityRecord[];
};

export type OfficialLocalityParserRegistry = ReadonlyMap<
  string,
  OfficialLocalityFormatParser
>;

export const DEFAULT_MAX_SOURCE_BYTES = 25 * 1024 * 1024;

/** Creates an immutable-by-convention registry and rejects ambiguous versions. */
export function createOfficialLocalityParserRegistry(
  parsers: readonly OfficialLocalityFormatParser[],
): OfficialLocalityParserRegistry {
  const registry = new Map<string, OfficialLocalityFormatParser>();
  for (const parser of parsers) {
    const version = parser.formatVersion.trim();
    if (!version) throw new Error("parser_format_version_missing");
    if (registry.has(version)) throw new Error("parser_format_version_duplicate");
    registry.set(version, parser);
  }
  return registry;
}

/**
 * Dispatches only to an explicitly registered parser. No default/legacy
 * fallback exists: an unknown official format must fail closed.
 */
export async function parseOfficialLocalityPayload(
  source: Uint8Array,
  formatVersion: string,
  municipalityCode: string,
  registry: OfficialLocalityParserRegistry,
  maxSourceBytes = DEFAULT_MAX_SOURCE_BYTES,
): Promise<NormalizedLocalityRecord[]> {
  if (!(source instanceof Uint8Array) || source.byteLength === 0) {
    throw new Error("source_payload_empty");
  }
  if (!Number.isSafeInteger(maxSourceBytes) || maxSourceBytes < 1) {
    throw new Error("max_source_bytes_invalid");
  }
  if (source.byteLength > maxSourceBytes) {
    throw new Error("source_payload_too_large");
  }
  if (!/^\d{6}$/.test(municipalityCode)) {
    throw new Error("municipality_code_invalid");
  }

  const parser = registry.get(formatVersion);
  if (!parser) throw new Error("official_format_unsupported");
  if (parser.formatVersion !== formatVersion) {
    throw new Error("parser_format_version_mismatch");
  }

  const records = await parser.parse(source, { formatVersion, municipalityCode });
  if (!Array.isArray(records)) throw new Error("parser_result_invalid");
  return records;
}
