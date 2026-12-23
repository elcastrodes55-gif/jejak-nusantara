import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Cached same-origin fallback proxy for Google Street View tiles (used only if direct CDN fetch fails).
 */
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams.get("p") || "";
  const z = Number(req.nextUrl.searchParams.get("z"));
  const x = Number(req.nextUrl.searchParams.get("x"));
  const y = Number(req.nextUrl.searchParams.get("y"));

  if (
    !/^[A-Za-z0-9_-]{22}$/.test(p) ||
    !Number.isInteger(z) ||
    z < 0 ||
    z > 4 ||
    !Number.isInteger(x) ||
    x < 0 ||
    x > 16 ||
    !Number.isInteger(y) ||
    y < 0 ||
    y > 8
  ) {
    return NextResponse.json({ error: "Parameter tile tidak valid." }, { status: 400 });
  }

  const upstreamUrl = `https://streetviewpixels-pa.googleapis.com/v1/tile?cb_client=apiv3&panoid=${encodeURIComponent(
    p
  )}&output=tile&x=${x}&y=${y}&zoom=${z}&nbt=1&fover=2`;

  try {
    const res = await fetch(upstreamUrl, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) {
      return NextResponse.json({ error: "Tile tidak tersedia." }, { status: 502 });
    }
    const buf = await res.arrayBuffer();
    return new NextResponse(buf, {
      status: 200,
      headers: {
        "Content-Type": res.headers.get("content-type") || "image/jpeg",
        "Cache-Control": "public, max-age=604800, s-maxage=604800, immutable",
        "Access-Control-Allow-Origin": "*",
      },
    });
  } catch {
    return NextResponse.json({ error: "Gagal memuat tile." }, { status: 504 });
  }
}
