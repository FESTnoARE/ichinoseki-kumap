import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    sightings: [],
    sources: [
      {
        id: "ichinoseki-city-mail",
        name: "一関市 いちのせきメール",
        status: "not_connected",
        lastFetchedAt: null,
      },
      {
        id: "ichinoseki-e-map",
        name: "一関市 いちのせきeマップ",
        status: "not_connected",
        lastFetchedAt: null,
      },
      {
        id: "iwate-bears",
        name: "岩手県 Bears",
        status: "not_connected",
        lastFetchedAt: null,
      },
    ],
    message: "情報源との連携準備中です。データ未取得は出没情報がないことを意味しません。",
  });
}
