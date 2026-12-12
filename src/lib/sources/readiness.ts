import { SOURCE_ADAPTERS, hasDocumentedReuseApproval, isGlobalIngestionEnabled } from "./adapter.ts";
import { SOURCE_REGISTRY } from "./registry.ts";

export type SourceReadinessReason =
  | "permission_pending"
  | "approval_evidence_incomplete"
  | "ingestion_disabled"
  | "adapter_not_registered"
  | "global_ingestion_disabled"
  | "ready";

export type SourceReadiness = {
  sourceId: string;
  sourceName: string;
  ready: boolean;
  reason: SourceReadinessReason;
};

/**
 * Internal operational report. It deliberately excludes approval evidence,
 * credentials, URLs, and adapter errors from the public source-status API.
 */
export function getSourceReadinessReport(adapters: readonly { sourceId: string }[] = SOURCE_ADAPTERS): SourceReadiness[] {
  return SOURCE_REGISTRY.map((source) => {
    let reason: SourceReadinessReason;
    if (source.reusePermission !== "approved") {
      reason = "permission_pending";
    } else if (!hasDocumentedReuseApproval(source.id)) {
      reason = "approval_evidence_incomplete";
    } else if (!source.ingestionEnabled) {
      reason = "ingestion_disabled";
    } else if (!adapters.some((adapter) => adapter.sourceId === source.id)) {
      reason = "adapter_not_registered";
    } else if (!isGlobalIngestionEnabled()) {
      reason = "global_ingestion_disabled";
    } else {
      reason = "ready";
    }
    return {
      sourceId: source.id,
      sourceName: source.name,
      ready: reason === "ready",
      reason,
    };
  });
}
