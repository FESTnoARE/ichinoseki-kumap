import { NextRequest, NextResponse } from "next/server";
import { parseSightingFilters } from "@/lib/sightings/filters";
import { getLivePublicSourceStatuses } from "@/lib/sources/registry";
import { querySightings } from "@/lib/sightings/repository";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "Cache-Control": "no-store, max-age=0" };

export async function GET(request: NextRequest) {
  const filters = parseSightingFilters(new URL(request.url).searchParams);
  if (!filters) {
    return NextResponse.json({ error: "Invalid filter parameter." }, { status: 400, headers: NO_STORE_HEADERS });
  }

  try {
    const [result, sources] = await Promise.all([
      querySightings({ ...filters, region: filters.effectiveRegion }),
      getLivePublicSourceStatuses(),
    ]);

    return NextResponse.json({
      filters,
      sightings: result.sightings,
      sources,
      coverage: {
        complete: false,
        message: result.databaseConfigured
          ? "データベース内の登録情報を表示しています。未連携の情報源もあるため、掲載情報がないことは安全を意味しません。"
          : "データベース未接続です。情報源との自動連携も完了していません。掲載情報がないことは安全を意味しません。",
      },
      message: result.databaseConfigured ? "登録済みの出没情報です。" : "データベースの接続準備中です。",
    }, { headers: NO_STORE_HEADERS });
  } catch {
    return NextResponse.json(
      {
        error: "Sighting data is temporarily unavailable.",
        message: "情報を読み込めませんでした。時間をおいて再度お試しください。",
      },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }
}
