import { NextRequest, NextResponse } from "next/server";
import { REGIONS, type RegionId } from "@/lib/regions";
import { ADDRESS_LOCALITY_SOURCE, searchAddressLocalities } from "@/lib/address-localities";

export const dynamic = "force-dynamic";

export function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const region = searchParams.get("region") ?? "all";
  const query = (searchParams.get("q") ?? "").trim();
  const validRegion = region === "all" || REGIONS.some((item) => item.id === region);
  if (!validRegion || query.length > 100) {
    return NextResponse.json({ error: "Invalid locality query." }, { status: 400 });
  }

  const items = searchAddressLocalities(query, region === "all" ? undefined : region as RegionId);
  return NextResponse.json({
    items,
    count: items.length,
    source: ADDRESS_LOCALITY_SOURCE,
    message: "町字名の検索補助データです。地域未確定の町字は地域別検索に含めていません。",
  });
}
