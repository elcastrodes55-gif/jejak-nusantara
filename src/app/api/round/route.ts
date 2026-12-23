import { NextRequest, NextResponse } from "next/server";
import { discoverRandomGsvRound } from "@/lib/streetview";
import { MAP_DEFINITIONS, MapRegionId } from "@/lib/regions";

export const dynamic = "force-dynamic";
export const maxDuration = 15;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const rawMap = String(body?.mapId || "indonesia") as MapRegionId;
    const mapId: MapRegionId = rawMap in MAP_DEFINITIONS ? rawMap : "indonesia";

    const excludePanoIds = Array.isArray(body?.excludePanoIds)
      ? body.excludePanoIds.slice(-80).map(String)
      : [];
    const excludeZoneHashes = Array.isArray(body?.excludeZoneHashes)
      ? body.excludeZoneHashes.slice(-20).map(String)
      : [];

    const round = await discoverRandomGsvRound({
      mapId,
      excludePanoIds,
      excludeZoneHashes,
    });

    return NextResponse.json(round, {
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal menemukan lokasi jalanan baru.";
    return NextResponse.json({ error: message }, { status: 503 });
  }
}
