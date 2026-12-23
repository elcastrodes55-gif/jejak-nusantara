import { NextRequest, NextResponse } from "next/server";
import { MAP_DEFINITIONS, MapRegionId } from "@/lib/regions";
import { getSessionToken } from "@/lib/session";
import { callSupabaseRpc, mapAuthErrorToIndonesian } from "@/lib/supabaseRpc";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const rooms = await callSupabaseRpc<unknown[]>("kg_list_open_rooms", {
      p_limit: 12,
    });
    return NextResponse.json({ rooms: Array.isArray(rooms) ? rooms : [] });
  } catch {
    return NextResponse.json({ rooms: [] });
  }
}

export async function POST(req: NextRequest) {
  try {
    const token = await getSessionToken();
    if (!token) {
      return NextResponse.json(
        { error: "Silakan masuk atau daftar akun dulu untuk main Mabar / Duel!" },
        { status: 401 }
      );
    }

    const body = await req.json();
    const action = body?.action === "quick_duel" ? "quick_duel" : "create";
    const rawMap = typeof body?.mapId === "string" ? body.mapId : "indonesia";
    const mapId: MapRegionId =
      rawMap in MAP_DEFINITIONS ? (rawMap as MapRegionId) : "indonesia";

    if (action === "quick_duel") {
      const result = await callSupabaseRpc<{
        code: string;
        roomId: string;
        matched: boolean;
      }>("kg_find_or_create_duel", {
        p_token: token,
        p_map_id: mapId,
      });
      return NextResponse.json(result);
    }

    const roomType = body?.roomType === "duel" ? "duel" : "party";
    const totalRounds = Number(body?.totalRounds) || (roomType === "duel" ? 8 : 5);
    const roundDurationSec = Number(body?.roundDurationSec) || (roomType === "duel" ? 60 : 75);
    const isPublic = Boolean(body?.isPublic);

    const result = await callSupabaseRpc<{ code: string; roomId: string }>(
      "kg_create_room",
      {
        p_token: token,
        p_room_type: roomType,
        p_map_id: mapId,
        p_total_rounds: totalRounds,
        p_round_duration_sec: roundDurationSec,
        p_is_public: isPublic,
      }
    );

    return NextResponse.json(result);
  } catch (err) {
    const mapped = mapAuthErrorToIndonesian(err);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }
}
