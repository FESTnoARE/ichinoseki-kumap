import { NextRequest, NextResponse } from "next/server";
import { parseLocalityFilters } from "@/lib/localities/filters";
import { searchAddressLocalities, ADDRESS_LOCALITY_SOURCE } from "@/lib/address-localities";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "Cache-Control": "no-store, max-age=0" };

export function GET(request: NextRequest) {
  const filters = parseLocalityFilters(new URL(request.url).searchParams);
  if (!filters) {
    return NextResponse.json({ error: "Invalid locality query." }, { status: 400, headers: NO_STORE_HEADERS });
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
  }, { headers: NO_STORE_HEADERS });
}
