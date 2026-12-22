import { NextRequest, NextResponse } from "next/server";
import { discoverRandomIndonesiaRound } from "@/lib/kartaview";
import { IslandRegionFilter } from "@/lib/regions";

export const dynamic = "force-dynamic";
export const maxDuration = 20;

const VALID_REGIONS = new Set<IslandRegionFilter>([
  "all",
  "sumatera",
  "jawa",
  "bali",
  "nusra",
  "kalimantan",
  "sulawesi",
]);

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const rawRegion = String(body?.region || "all") as IslandRegionFilter;
    const region: IslandRegionFilter = VALID_REGIONS.has(rawRegion) ? rawRegion : "all";

    const excludePhotoIds = Array.isArray(body?.excludePhotoIds)
      ? body.excludePhotoIds.slice(-60).map(String)
      : [];
    const excludeSequenceIds = Array.isArray(body?.excludeSequenceIds)
      ? body.excludeSequenceIds.slice(-40).map(String)
      : [];
    const excludeProvinceHashes = Array.isArray(body?.excludeProvinceHashes)
      ? body.excludeProvinceHashes.slice(-15).map(String)
      : [];

    const round = await discoverRandomIndonesiaRound({
      region,
      excludePhotoIds,
      excludeSequenceIds,
      excludeProvinceHashes,
    });

    return NextResponse.json(round, {
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal menemukan lokasi baru di Nusantara.";
    return NextResponse.json({ error: message }, { status: 503 });
  }
}
