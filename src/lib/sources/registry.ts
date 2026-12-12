import type { SightingSource } from "@/lib/sightings/types";

export type SourceDefinition = SightingSource & {
  canonicalUrl: string | null;
  reusePermission: "pending" | "restricted_personal_use_only" | "not_assessed" | "not_implemented";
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
