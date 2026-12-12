import { NextRequest, NextResponse } from "next/server";
import { normalizeLocality, REGION_OPTIONS, resolveRegionFromLocality } from "@/lib/regions";
import { SIGHTING_CATEGORIES } from "@/lib/sightings/types";

export const dynamic = "force-dynamic";

const sources = [
  {
    id: "ichinoseki-city",
    name: "一関市 公式情報",
    status: "not_integrated",
    lastFetchedAt: null,
    note: "自動取得の方法と二次利用条件を確認中です。公式ページへのリンクから確認できます。",
  },
  {
    id: "ichinoseki-e-map",
    name: "一関市 eマップ",
    status: "permission_pending",
    lastFetchedAt: null,
    note: "転載・自動取得の許諾を確認するまで、データの複製は行いません。",
  },
  {
    id: "iwate-bears",
    name: "岩手県 Bears",
    status: "not_integrated",
    lastFetchedAt: null,
    note: "公開API・正式なデータ提供または許諾を確認してから連携します。",
  },
  {
    id: "public-news",
    name: "報道・その他の公開情報",
    status: "not_integrated",
    lastFetchedAt: null,
    note: "各発行元の利用条件を確認し、リンク・要約を中心に取り扱います。",
  },
  {
    id: "citizen-reports",
    name: "市民からの投稿",
    status: "not_integrated",
    lastFetchedAt: null,
    note: "投稿受付・確認体制を整備後に提供予定です。",
  },
] as const;

const VALID_PERIODS = new Set(["24h", "7", "30", "90", "all"]);
const VALID_CATEGORIES = new Set(["all", ...SIGHTING_CATEGORIES]);

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const region = searchParams.get("region") ?? "all";
  const localityInput = searchParams.get("locality") ?? "";
  const locality = normalizeLocality(localityInput);
  const period = searchParams.get("period") ?? "7";
  const category = searchParams.get("category") ?? "all";

  const validRegion = REGION_OPTIONS.some((item) => item.id === region);
  if (!validRegion || !VALID_PERIODS.has(period) || !VALID_CATEGORIES.has(category)) {
    return NextResponse.json({ error: "Invalid filter parameter." }, { status: 400 });
  }

  // Only explicit regional prefixes are resolved. A bare locality such as
  // "山目" remains searchable text and is never assigned to a guessed region.
  const inferredRegion = resolveRegionFromLocality(locality);
  const effectiveRegion = region === "all" ? inferredRegion ?? "all" : region;

  // No live source adapters are enabled yet. Return an honest empty feed rather
  // than fabricating sightings or implying that all sources have been checked.
  return NextResponse.json({
    filters: {
      region,
      effectiveRegion,
      locality,
      period,
      category,
    },
    sightings: [],
    sources,
    coverage: {
      complete: false,
      message: "現在は情報源との自動連携が完了していません。掲載情報がないことは、クマが出没していない・安全であることを意味しません。公式情報源もあわせてご確認ください。",
    },
    message: "情報源の連携準備中です。",
  });
}
