import { NextRequest, NextResponse } from "next/server";
import { SealedRoundPayload, unsealPayload } from "@/lib/cryptoToken";
import {
  calculateIndonesiaScore,
  formatDistanceId,
  getAccuracyGrade,
  haversineKm,
} from "@/lib/regions";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const roundToken = typeof body?.roundToken === "string" ? body.roundToken : "";
    const timedOut = Boolean(body?.timedOut);
    const guessLat = typeof body?.guessLat === "number" ? body.guessLat : null;
    const guessLng = typeof body?.guessLng === "number" ? body.guessLng : null;

    const actual = unsealPayload<SealedRoundPayload>(roundToken);
    if (!actual) {
      return NextResponse.json({ error: "Token ronde tidak valid." }, { status: 400 });
    }

    const hasGuess =
      guessLat !== null &&
      guessLng !== null &&
      Number.isFinite(guessLat) &&
      Number.isFinite(guessLng);

    const distanceKm = hasGuess
      ? haversineKm(actual.lat, actual.lng, guessLat!, guessLng!)
      : null;

    const score = distanceKm !== null ? calculateIndonesiaScore(distanceKm) : 0;
    const grade =
      distanceKm !== null
        ? getAccuracyGrade(distanceKm, score)
        : { label: timedOut ? "Waktu Habis" : "Tidak Menebak", tier: "far" as const };

    const addressParts = [actual.district, actual.city, actual.province].filter(
      (part, idx, arr) => Boolean(part) && arr.indexOf(part) === idx
    );

    return NextResponse.json({
      actual: {
        lat: actual.lat,
        lng: actual.lng,
        province: actual.province,
        city: actual.city,
        district: actual.district,
        addressLabel: addressParts.join(", "),
        islandGroup: actual.islandGroup,
        shotYear: actual.shotDate ? actual.shotDate.slice(0, 4) : "",
      },
      guess: hasGuess ? { lat: guessLat, lng: guessLng } : null,
      distanceKm,
      distanceLabel: distanceKm !== null ? formatDistanceId(distanceKm) : "—",
      score,
      grade,
    });
  } catch {
    return NextResponse.json({ error: "Gagal memverifikasi tebakan." }, { status: 500 });
  }
}
