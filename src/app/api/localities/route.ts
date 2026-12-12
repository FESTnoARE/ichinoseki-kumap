import { NextRequest, NextResponse } from "next/server";
import { parseLocalityFilters } from "@/lib/localities/filters";
import { searchAddressLocalities, ADDRESS_LOCALITY_SOURCE } from "@/lib/address-localities";

export const dynamic = "force-dynamic";

export function GET(request: NextRequest) {
  const filters = parseLocalityFilters(new URL(request.url).searchParams);
  if (!filters) {
    return NextResponse.json({ error: "Invalid locality query." }, { status: 400 });
  }

  const items = searchAddressLocalities(
    filters.query,
    filters.region === "all" ? undefined : filters.region,
  );
  return NextResponse.json({
    items,
    count: items.length,
    source: ADDRESS_LOCALITY_SOURCE,
    message: "町字名の検索補助データです。地域未確定の町字は地域別検索に含めていません。",
  });
}
