import { NextRequest, NextResponse } from "next/server";
import { MAP_DEFINITIONS, MapRegionId } from "@/lib/regions";
import { getSessionToken } from "@/lib/session";
import { callSupabaseRpc, mapAuthErrorToIndonesian } from "@/lib/supabaseRpc";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const token = await getSessionToken();
    if (!token) {
      return NextResponse.json({ error: "Belum masuk akun." }, { status: 401 });
    }
    const { code } = await context.params;
    const body = await req.json();

    const roundNumber = Number(body?.roundNumber) || 1;
    const guessLat =
      typeof body?.guessLat === "number" && Number.isFinite(body.guessLat)
        ? body.guessLat
        : null;
    const guessLng =
      typeof body?.guessLng === "number" && Number.isFinite(body.guessLng)
        ? body.guessLng
        : null;

    const rawMap = typeof body?.mapId === "string" ? body.mapId : "indonesia";
    const mapDef =
      MAP_DEFINITIONS[
        rawMap in MAP_DEFINITIONS ? (rawMap as MapRegionId) : "indonesia"
      ];

    const res = await callSupabaseRpc<{ ok: boolean; locked?: boolean }>(
      "kg_submit_room_guess",
      {
        p_token: token,
        p_code: code,
        p_round_number: roundNumber,
        p_guess_lat: guessLat,
        p_guess_lng: guessLng,
        p_score_scale_km: mapDef.scoreScaleKm,
        p_perfect_radius_km: mapDef.perfectRadiusKm,
      }
    );

    return NextResponse.json(res);
  } catch (err) {
    const mapped = mapAuthErrorToIndonesian(err);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }
}
