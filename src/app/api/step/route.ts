import { NextRequest, NextResponse } from "next/server";
import { SealedStepPayload, unsealPayload } from "@/lib/cryptoToken";
import { fetchRoadNeighbors } from "@/lib/kartaview";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const stepToken = typeof body?.stepToken === "string" ? body.stepToken : "";
    if (!stepToken) {
      return NextResponse.json({ error: "Token langkah tidak valid." }, { status: 400 });
    }

    const payload = unsealPayload<SealedStepPayload>(stepToken);
    if (!payload || !payload.panoUrl) {
      return NextResponse.json({ error: "Langkah tidak dapat dibuka." }, { status: 400 });
    }

    const neighbors = await fetchRoadNeighbors(
      payload.lat,
      payload.lng,
      payload.photoId,
      payload.sequenceId
    );

    return NextResponse.json(
      {
        photoId: payload.photoId,
        panoUrl: payload.panoUrl,
        previewUrl: payload.previewUrl,
        heading: payload.heading,
        neighbors,
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch {
    return NextResponse.json({ error: "Gagal berpindah lokasi." }, { status: 500 });
  }
}
