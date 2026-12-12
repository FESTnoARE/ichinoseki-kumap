import { NextRequest, NextResponse } from "next/server";
import { normalizeLocality, REGION_OPTIONS, resolveRegionFromLocality } from "@/lib/regions";
import { SIGHTING_CATEGORIES } from "@/lib/sightings/types";
import { getPublicSourceStatuses } from "@/lib/sources/registry";
import { querySightings } from "@/lib/sightings/repository";

export const dynamic = "force-dynamic";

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

  try {
    const result = await querySightings({
      region: effectiveRegion,
      locality,
      period: period as "24h" | "7" | "30" | "90" | "all",
      category: category as "all" | (typeof SIGHTING_CATEGORIES)[number],
    });

    return NextResponse.json({
      filters: {
        region,
        effectiveRegion,
        locality,
        period,
        category,
      },
      sightings: result.sightings,
      sources: getPublicSourceStatuses(),
      coverage: {
        complete: false,
        message: result.databaseConfigured
          ? "データベース内の登録情報を表示しています。未連携の情報源もあるため、掲載情報がないことは安全を意味しません。"
          : "データベース未接続です。情報源との自動連携も完了していません。掲載情報がないことは安全を意味しません。",
      },
      message: result.databaseConfigured ? "登録済みの出没情報です。" : "データベースの接続準備中です。",
    });
  } catch {
    return NextResponse.json(
      {
        error: "Sighting data is temporarily unavailable.",
        message: "情報を読み込めませんでした。時間をおいて再度お試しください。",
      },
      { status: 503 },
    );
  }
}
