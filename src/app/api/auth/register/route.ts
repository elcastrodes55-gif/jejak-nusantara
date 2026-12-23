import { NextRequest, NextResponse } from "next/server";
import { sanitizeAvatar, PlayerProfile } from "@/lib/avatar";
import { attachSessionCookie } from "@/lib/session";
import { callSupabaseRpc, mapAuthErrorToIndonesian } from "@/lib/supabaseRpc";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const username = typeof body?.username === "string" ? body.username.trim() : "";
    const password = typeof body?.password === "string" ? body.password : "";
    const avatar = sanitizeAvatar(body?.avatar);

    const data = await callSupabaseRpc<{ token: string; user: PlayerProfile }>(
      "kg_register_user",
      {
        p_username: username,
        p_password: password,
        p_avatar: avatar,
      }
    );

    const res = NextResponse.json({ user: data.user });
    return attachSessionCookie(res, data.token);
  } catch (err) {
    const mapped = mapAuthErrorToIndonesian(err);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }
}
