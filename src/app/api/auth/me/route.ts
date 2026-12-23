import { NextResponse } from "next/server";
import { PlayerProfile } from "@/lib/avatar";
import { getSessionToken } from "@/lib/session";
import { callSupabaseRpc } from "@/lib/supabaseRpc";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const token = await getSessionToken();
    if (!token) {
      return NextResponse.json({ user: null });
    }
    const user = await callSupabaseRpc<PlayerProfile | null>("kg_get_me", {
      p_token: token,
    });
    return NextResponse.json({ user: user || null });
  } catch {
    return NextResponse.json({ user: null });
  }
}
