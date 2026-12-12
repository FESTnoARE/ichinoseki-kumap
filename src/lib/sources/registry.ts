import type { SightingSource } from "@/lib/sightings/types";

export type SourceReuseApproval = {
  approvedAt: string;
  reviewer: string;
  evidenceRef: string;
  scope: readonly ("collection" | "storage" | "processing" | "publication" | "redistribution")[];
};

export type SourceDefinition = SightingSource & {
  canonicalUrl: string | null;
  reusePermission: "pending" | "restricted_personal_use_only" | "not_assessed" | "not_implemented" | "approved";
  reuseApproval: SourceReuseApproval | null;
  ingestionEnabled: boolean;
};

export const SOURCE_REGISTRY: readonly SourceDefinition[] = [
  {
    id: "ichinoseki-city",
    name: "一関市 公式情報",
    canonicalUrl: "https://www.city.ichinoseki.iwate.jp/archive/contents-119728",
    status: "not_integrated",
    lastFetchedAt: null,
    note: "自動取得の方法と二次利用条件を確認中です。公式ページへのリンクから確認できます。",
    reusePermission: "pending",
    reuseApproval: null,
    ingestionEnabled: false,
  },
  {
    id: "ichinoseki-e-map",
    name: "一関市 eマップ",
    canonicalUrl: "https://ichinoseki.geogeo.jp/",
    status: "permission_pending",
    lastFetchedAt: null,
    note: "転載・自動取得の許諾を確認するまで、データの複製は行いません。",
    reusePermission: "restricted_personal_use_only",
    reuseApproval: null,
    ingestionEnabled: false,
  },
  {
    id: "iwate-bears",
    name: "岩手県 Bears",
    canonicalUrl: "https://www.pref.iwate.jp/kurashikankyou/shizen/yasei/1049881/1096154.html",
    status: "not_integrated",
    lastFetchedAt: null,
    note: "県公式LINE内で閲覧する仕組みです。公開API・正式なデータ提供または許諾を確認してから連携します。",
    reusePermission: "pending",
    reuseApproval: null,
    ingestionEnabled: false,
  },
  {
    id: "public-news",
    name: "報道・その他の公開情報",
    canonicalUrl: null,
    status: "not_integrated",
    lastFetchedAt: null,
    note: "各発行元の利用条件を確認し、リンク・要約を中心に取り扱います。",
    reusePermission: "not_assessed",
    reuseApproval: null,
    ingestionEnabled: false,
  },
  {
    id: "citizen-reports",
    name: "市民からの投稿",
    canonicalUrl: null,
    status: "not_integrated",
    lastFetchedAt: null,
    note: "投稿受付・確認体制を整備後に提供予定です。",
    reusePermission: "not_implemented",
    reuseApproval: null,
    ingestionEnabled: false,
  },
] as const;

export function getPublicSourceStatuses(): SightingSource[] {
  return SOURCE_REGISTRY.map(({ id, name, status, lastFetchedAt, note }) => ({
    id,
    name,
    status,
    lastFetchedAt,
    note,
  }));
}

/** Read operational source health without exposing credentials or internal errors. */
export async function getLivePublicSourceStatuses(): Promise<SightingSource[]> {
  const fallback = getPublicSourceStatuses();
  const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.SUPABASE_ANON_KEY;
  if (!url || !key) return fallback;

  try {
    const response = await fetch(
      `${url}/rest/v1/public_source_status?select=id,status,last_success_at&limit=100`,
      {
        headers: { apikey: key, Authorization: `Bearer ${key}` },
        cache: "no-store",
        signal: AbortSignal.timeout(5_000),
      },
    );
    if (!response.ok) return fallback;
    const payload: unknown = await response.json();
    if (!Array.isArray(payload)) return fallback;

    const rows = payload.filter((row): row is {
      id: string;
      status: "healthy" | "stale" | "unavailable" | "not_connected" | "freshness_unconfigured";
      last_success_at: string | null;
    } => {
      if (!row || typeof row !== "object") return false;
      const candidate = row as Record<string, unknown>;
      return typeof candidate.id === "string"
        && ["healthy", "stale", "unavailable", "not_connected", "freshness_unconfigured"].includes(String(candidate.status))
        && (candidate.last_success_at === null
          || (typeof candidate.last_success_at === "string" && !Number.isNaN(Date.parse(candidate.last_success_at))));
    });
    const knownIds = new Set(fallback.map((source) => source.id));
    const liveById = new Map(rows.filter((row) => knownIds.has(row.id)).map((row) => [row.id, row]));

    return fallback.map((source) => {
      const live = liveById.get(source.id);
      if (!live) return source;
      const status: SightingSource["status"] = live.status === "healthy"
        ? "current"
        : live.status === "freshness_unconfigured"
          ? "freshness_unconfigured"
          : live.status === "stale"
          ? "stale"
          : live.status === "unavailable"
            ? "unavailable"
            : source.status;
      return {
        ...source,
        status,
        lastFetchedAt: live.last_success_at ?? source.lastFetchedAt,
      };
    });
  } catch {
    return fallback;
  }
}
