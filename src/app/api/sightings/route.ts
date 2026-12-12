import { NextRequest, NextResponse } from "next/server";
import { normalizeLocality, REGION_OPTIONS, resolveRegionFromLocality } from "@/lib/regions";
import { SIGHTING_CATEGORIES } from "@/lib/sightings/types";
import { getPublicSourceStatuses } from "@/lib/sources/registry";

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
    sources: getPublicSourceStatuses(),
    coverage: {
      complete: false,
      message: "現在は情報源との自動連携が完了していません。掲載情報がないことは、クマが出没していない・安全であることを意味しません。公式情報源もあわせてご確認ください。",
    },
    message: "情報源の連携準備中です。",
  });
}
