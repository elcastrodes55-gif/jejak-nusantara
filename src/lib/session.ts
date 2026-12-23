import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export const KG_SESSION_COOKIE = "kg_session";

export async function getSessionToken(): Promise<string | null> {
  const store = await cookies();
  return store.get(KG_SESSION_COOKIE)?.value || null;
}

export function attachSessionCookie(res: NextResponse, token: string): NextResponse {
  res.cookies.set({
    name: KG_SESSION_COOKIE,
    value: token,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30, // 30 days
  });
  return res;
}

export function clearSessionCookie(res: NextResponse): NextResponse {
  res.cookies.set({
    name: KG_SESSION_COOKIE,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return res;
}
