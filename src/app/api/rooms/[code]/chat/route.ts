import { NextRequest, NextResponse } from "next/server";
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
      return NextResponse.json({ error: "Masuk akun dulu untuk mengirim chat." }, { status: 401 });
    }
    const { code } = await context.params;
    const body = await req.json();
    const message = typeof body?.message === "string" ? body.message.trim() : "";
    if (!message) {
      return NextResponse.json({ error: "Pesan tidak boleh kosong." }, { status: 400 });
    }

    const res = await callSupabaseRpc<{ ok: boolean; id: string }>(
      "kg_send_room_message",
      {
        p_token: token,
        p_code: code,
        p_message: message.slice(0, 200),
      }
    );
    return NextResponse.json(res);
  } catch (err) {
    const mapped = mapAuthErrorToIndonesian(err);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }
}
