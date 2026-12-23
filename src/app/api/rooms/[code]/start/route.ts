import { NextRequest, NextResponse } from "next/server";
import { MAP_DEFINITIONS, MapRegionId } from "@/lib/regions";
import { discoverMultiplayerRoundPayload } from "@/lib/streetview";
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
    const body = await req.json().catch(() => ({}));

    // Fetch current room state first to know mapId & next round number
    const state = await callSupabaseRpc<{
      mapId: string;
      status: string;
      currentRound: number;
      totalRounds: number;
    }>("kg_get_room_state", {
      p_token: token,
      p_code: code,
    });

    if (state.status === "finished") {
      return NextResponse.json({ ok: true, alreadyFinished: true });
    }

    const nextRound =
      typeof body?.roundNumber === "number" && body.roundNumber > 0
        ? body.roundNumber
        : state.currentRound + 1;

    if (state.status === "playing" && state.currentRound === nextRound) {
      return NextResponse.json({ ok: true, alreadyStarted: true });
    }

    const mapId: MapRegionId =
      state.mapId in MAP_DEFINITIONS
        ? (state.mapId as MapRegionId)
        : "indonesia";

    const roundPayload = await discoverMultiplayerRoundPayload(mapId);

    const started = await callSupabaseRpc<{ ok: boolean }>("kg_start_room_round", {
      p_token: token,
      p_code: code,
      p_round_number: nextRound,
      p_round_payload: roundPayload,
    });

    return NextResponse.json(started);
  } catch (err) {
    const mapped = mapAuthErrorToIndonesian(err);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }
}
