import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Strictly whitelisted same-origin image proxy fallback for KartaView CDN panoramas.
 */
export async function GET(req: NextRequest) {
  const src = req.nextUrl.searchParams.get("url") || "";
  if (!src.startsWith("https://cdn.kartaview.org/")) {
    return NextResponse.json({ error: "URL tidak diizinkan." }, { status: 400 });
  }

  try {
    const upstream = await fetch(src, {
      signal: AbortSignal.timeout(10000),
      headers: { Accept: "image/jpeg,image/webp,image/*;q=0.8" },
    });
    if (!upstream.ok) {
      return NextResponse.json({ error: "Gambar tidak tersedia." }, { status: 502 });
    }
    const contentType = upstream.headers.get("content-type") || "image/jpeg";
    const buffer = await upstream.arrayBuffer();
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=86400, s-maxage=86400",
        "Access-Control-Allow-Origin": "*",
      },
    });
  } catch {
    return NextResponse.json({ error: "Gagal memuat gambar panorama." }, { status: 504 });
  }
}
