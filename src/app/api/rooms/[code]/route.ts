import { NextRequest, NextResponse } from "next/server";
import { getSessionToken } from "@/lib/session";
import { callSupabaseRpc, mapAuthErrorToIndonesian } from "@/lib/supabaseRpc";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const token = await getSessionToken();
    if (!token) {
      return NextResponse.json({ error: "Belum masuk akun." }, { status: 401 });
    }
    const { code } = await context.params;
    const state = await callSupabaseRpc<Record<string, unknown>>("kg_get_room_state", {
      p_token: token,
      p_code: code,
    });
    return NextResponse.json({ room: state });
  } catch (err) {
    const mapped = mapAuthErrorToIndonesian(err);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const token = await getSessionToken();
    if (!token) {
      return NextResponse.json({ ok: true });
    }
    const { code } = await context.params;
    await callSupabaseRpc("kg_leave_room", {
      p_token: token,
      p_code: code,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    const mapped = mapAuthErrorToIndonesian(err);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }
}
