import { NextRequest, NextResponse } from "next/server";
import { SealedStepPayload, unsealPayload } from "@/lib/cryptoToken";
import { resolveGsvStep } from "@/lib/streetview";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const stepToken = typeof body?.stepToken === "string" ? body.stepToken : "";
    if (!stepToken) {
      return NextResponse.json({ error: "Token langkah tidak valid." }, { status: 400 });
    }

    const payload = unsealPayload<SealedStepPayload>(stepToken);
    if (!payload?.panoId) {
      return NextResponse.json({ error: "Langkah tidak dapat dibuka." }, { status: 400 });
    }

    const stepView = await resolveGsvStep(payload.panoId);
    if (!stepView) {
      return NextResponse.json({ error: "Panorama berikutnya tidak tersedia." }, { status: 404 });
    }

    return NextResponse.json(stepView, {
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  } catch {
    return NextResponse.json({ error: "Gagal berpindah lokasi." }, { status: 500 });
  }
}
