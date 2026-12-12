import {
  assertSourceAdapterMayRun,
  hasDocumentedReuseApproval,
  getRunnableSourceAdapters,
  isGlobalIngestionEnabled,
  type AdapterResult,
  type SourceAdapter,
} from "./adapter.ts";
import { SOURCE_REGISTRY } from "./registry.ts";

export type PersistAdapterResult = (
  sourceId: string,
  result: AdapterResult,
) => Promise<unknown>;

export type AdapterRunOutcome =
  | { sourceId: string; status: "succeeded" }
  | { sourceId: string; status: "failed"; error: string };

export type AdapterRunnerOptions = {
  signal?: AbortSignal;
  requestedAt?: string;
  timeoutMs?: number;
};

/**
 * Execute one explicitly enabled adapter and persist its result.
 * Permission is checked before the adapter is invoked; the adapter never
 * receives database credentials or a persistence client.
 */
export async function runSourceAdapter(
  adapter: SourceAdapter,
  persist: PersistAdapterResult,
  options: AdapterRunnerOptions = {},
): Promise<AdapterRunOutcome> {
  assertSourceAdapterMayRun(adapter.sourceId);

  const timeoutMs = options.timeoutMs ?? 60_000;
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 300_000) {
    throw new Error("Adapter timeout must be between 1 and 300000 milliseconds.");
  }

  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  const signal = options.signal
    ? AbortSignal.any([options.signal, timeoutSignal])
    : timeoutSignal;

  try {
    const result = await adapter.fetch({
      requestedAt: options.requestedAt ?? new Date().toISOString(),
      signal,
    });
    if (signal.aborted) {
      throw signal.reason instanceof Error ? signal.reason : new Error("Adapter request aborted.");
    }
    await persist(adapter.sourceId, result);
    return { sourceId: adapter.sourceId, status: "succeeded" };
  } catch (error) {
    return {
      sourceId: adapter.sourceId,
      status: "failed",
      error: (error instanceof Error ? error.message : "Unknown adapter failure.").slice(0, 500),
    };
  }
}

/** Run registered, enabled adapters sequentially to bound concurrent load. */
export async function runEnabledSourceAdapters(
  persist: PersistAdapterResult,
  options: AdapterRunnerOptions = {},
  adapters: readonly SourceAdapter[] = getRunnableSourceAdapters(),
): Promise<AdapterRunOutcome[]> {
  if (!isGlobalIngestionEnabled()) return [];
  const enabledIds = new Set(SOURCE_REGISTRY.filter((source) => hasDocumentedReuseApproval(source.id) && source.ingestionEnabled).map((source) => source.id));
  const outcomes: AdapterRunOutcome[] = [];
  for (const adapter of adapters.filter((candidate) => enabledIds.has(candidate.sourceId))) {
    outcomes.push(await runSourceAdapter(adapter, persist, options));
  }
  return outcomes;
}
