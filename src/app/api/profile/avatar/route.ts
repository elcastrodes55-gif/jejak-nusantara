import { NextRequest, NextResponse } from "next/server";
import { PlayerProfile, sanitizeAvatar } from "@/lib/avatar";
import { getSessionToken } from "@/lib/session";
import { callSupabaseRpc, mapAuthErrorToIndonesian } from "@/lib/supabaseRpc";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const token = await getSessionToken();
    if (!token) {
      return NextResponse.json(
        { error: "Silakan masuk untuk menyimpan avatar 3D-mu." },
        { status: 401 }
      );
    }
    const body = await req.json();
    const avatar = sanitizeAvatar(body?.avatar);

    const user = await callSupabaseRpc<PlayerProfile>("kg_update_avatar", {
      p_token: token,
      p_avatar: avatar,
    });
    return NextResponse.json({ user });
  } catch (err) {
    const mapped = mapAuthErrorToIndonesian(err);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }
}
