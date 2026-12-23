import { NextRequest, NextResponse } from "next/server";
import { getSessionToken } from "@/lib/session";
import { callSupabaseRpc, mapAuthErrorToIndonesian } from "@/lib/supabaseRpc";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const token = await getSessionToken();
    if (!token) {
      return NextResponse.json(
        { error: "Silakan masuk atau daftar akun dulu untuk gabung room!" },
        { status: 401 }
      );
    }
    const { code } = await context.params;
    const result = await callSupabaseRpc<{ code: string; roomId: string }>(
      "kg_join_room",
      {
        p_token: token,
        p_code: code,
      }
    );
    return NextResponse.json(result);
  } catch (err) {
    const mapped = mapAuthErrorToIndonesian(err);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }
}
