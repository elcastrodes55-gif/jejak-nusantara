import { NextRequest, NextResponse } from "next/server";
import { PlayerProfile } from "@/lib/avatar";
import { getSessionToken } from "@/lib/session";
import { callSupabaseRpc, mapAuthErrorToIndonesian } from "@/lib/supabaseRpc";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const mapId = req.nextUrl.searchParams.get("map") || "all";
    const tab = req.nextUrl.searchParams.get("tab") === "duel" ? "duel" : "scores";
    const limit = Math.min(50, Math.max(5, Number(req.nextUrl.searchParams.get("limit") || 30)));

    const entries = await callSupabaseRpc<unknown[]>("kg_get_leaderboard", {
      p_map_id: mapId,
      p_tab: tab,
      p_limit: limit,
    });

    return NextResponse.json({ entries: Array.isArray(entries) ? entries : [] });
  } catch (err) {
    const mapped = mapAuthErrorToIndonesian(err);
    return NextResponse.json({ error: mapped.message, entries: [] }, { status: mapped.status });
  }
}

export async function POST(req: NextRequest) {
  try {
    const token = await getSessionToken();
    if (!token) {
      return NextResponse.json({ saved: false, reason: "guest" });
    }
    const body = await req.json();
    const mapId = typeof body?.mapId === "string" ? body.mapId : "indonesia";
    const mode = typeof body?.mode === "string" ? body.mode : "classic";
    const totalScore = Math.max(0, Math.min(25000, Math.round(Number(body?.totalScore) || 0)));
    const avgDistanceKm = Math.max(0, Number(body?.avgDistanceKm) || 0);
    const bestRoundScore = Math.max(
      0,
      Math.min(5000, Math.round(Number(body?.bestRoundScore) || 0))
    );

    const data = await callSupabaseRpc<{
      scoreId: string;
      xpGain: number;
      user: PlayerProfile;
    }>("kg_submit_score", {
      p_token: token,
      p_map_id: mapId,
      p_mode: mode,
      p_total_score: totalScore,
      p_avg_distance_km: avgDistanceKm,
      p_best_round_score: bestRoundScore,
    });

    return NextResponse.json({ saved: true, ...data });
  } catch (err) {
    const mapped = mapAuthErrorToIndonesian(err);
    return NextResponse.json({ saved: false, error: mapped.message }, { status: mapped.status });
  }
}
