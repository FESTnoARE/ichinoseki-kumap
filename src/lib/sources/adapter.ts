import type { SightingCategory, SightingVerification } from "../sightings/types.ts";
import type { RegionId } from "../regions.ts";
import { SOURCE_REGISTRY } from "./registry.ts";

export type AdapterLocation = {
  latitude: number;
  longitude: number;
  precision: "exact" | "block" | "area";
};

export type AdapterRecord = {
  externalId: string | null;
  category: SightingCategory;
  region: RegionId;
  summary: string;
  locality: string | null;
  observedAt: string | null;
  publishedAt: string | null;
  sourceUrl: string;
  contentHash: string;
  verification: Extract<SightingVerification, "official" | "media" | "unverified" | "corroborated">;
  location: AdapterLocation | null;
};

export type AdapterResult = {
  fetchedAt: string;
  completeness: "complete" | "partial";
  records: AdapterRecord[];
  warnings: string[];
};

export type AdapterContext = {
  requestedAt: string;
  signal: AbortSignal;
};

export interface SourceAdapter {
  sourceId: string;
  fetch(context: AdapterContext): Promise<AdapterResult>;
}

/**
 * No adapter is registered until its source has a documented reuse basis.
 * This keeps the ingestion pipeline fail-closed by default.
 */
export const SOURCE_ADAPTERS: readonly SourceAdapter[] = [];

export function isGlobalIngestionEnabled(): boolean {
  return process.env.SOURCE_INGESTION_ENABLED === "true";
}

export function getRunnableSourceAdapters(): SourceAdapter[] {
  if (!isGlobalIngestionEnabled()) return [];
  return SOURCE_ADAPTERS.filter((adapter) =>
    SOURCE_REGISTRY.some(
      (source) => source.id === adapter.sourceId && hasDocumentedReuseApproval(source.id) && source.ingestionEnabled,
    ),
  );
}

export function hasDocumentedReuseApproval(sourceId: string): boolean {
  const source = SOURCE_REGISTRY.find((item) => item.id === sourceId);
  if (!source || source.reusePermission !== "approved" || !source.reuseApproval) return false;
  const approval: unknown = source.reuseApproval;
  if (typeof approval !== "object") return false;
  const candidate = approval as Record<string, unknown>;
  const requiredScopes = ["collection", "storage", "processing", "publication", "redistribution"] as const;
  const scopes = candidate.scope;
  if (!Array.isArray(scopes)) return false;
  return typeof candidate.approvedAt === "string"
    && !Number.isNaN(Date.parse(candidate.approvedAt))
    && typeof candidate.reviewer === "string"
    && candidate.reviewer.trim().length > 0
    && typeof candidate.evidenceRef === "string"
    && candidate.evidenceRef.trim().length > 0
    && requiredScopes.every((scope) => scopes.includes(scope));
}

export function assertSourceAdapterMayRun(sourceId: string): void {
  const source = SOURCE_REGISTRY.find((item) => item.id === sourceId);
  if (!source) throw new Error(`Unknown data source: ${sourceId}`);
  if (!hasDocumentedReuseApproval(sourceId)) {
    throw new Error(`Ingestion is blocked until documented reuse approval is complete: ${sourceId}`);
  }
  if (!source.ingestionEnabled) {
    throw new Error(`Ingestion is disabled for this source: ${sourceId}`);
  }
  if (!isGlobalIngestionEnabled()) {
    throw new Error("Global source ingestion is disabled; set SOURCE_INGESTION_ENABLED=true only after operational approval.");
  }
}
