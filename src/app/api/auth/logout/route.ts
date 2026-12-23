import { NextResponse } from "next/server";
import { clearSessionCookie, getSessionToken } from "@/lib/session";
import { callSupabaseRpc } from "@/lib/supabaseRpc";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const token = await getSessionToken();
    if (token) {
      await callSupabaseRpc("kg_logout_user", { p_token: token }).catch(() => null);
    }
  } finally {
    // always clear cookie
  }
  const res = NextResponse.json({ ok: true });
  return clearSessionCookie(res);
}
