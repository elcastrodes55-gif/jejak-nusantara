import crypto from "crypto";
import {
  INDONESIA_CORRIDORS,
  IndonesiaCorridor,
  IslandRegionFilter,
  calculateBearing,
  haversineKm,
  isWithinIndonesiaBounds,
  latLngToTile,
} from "./regions";
import { SealedRoundPayload, SealedStepPayload, sealPayload } from "./cryptoToken";

interface KartaViewPhotoRaw {
  id: string;
  sequenceId: string;
  sequenceIndex: string;
  lat: string;
  lng: string;
  matchLat?: string;
  matchLng?: string;
  heading?: string;
  projection?: string;
  fieldOfView?: string;
  width?: string;
  height?: string;
  status?: string;
  shotDate?: string;
  imageProcUrl?: string;
  imageLthUrl?: string;
  imageThUrl?: string;
}

export interface RoadNeighbor {
  stepToken: string;
  bearing: number;
  distanceMeters: number;
  sameSequence: boolean;
}

export interface DiscoveredRound {
  roundToken: string;
  startStepToken: string;
  photoId: string;
  sequenceId: string;
  provinceHash: string;
  panoUrl: string;
  previewUrl: string;
  heading: number;
  neighbors: RoadNeighbor[];
}

export interface StepResult {
  photoId: string;
  panoUrl: string;
  previewUrl: string;
  heading: number;
  neighbors: RoadNeighbor[];
}

export function hashProvince(province: string): string {
  return crypto.createHash("sha256").update(`jn-prov:${province}`).digest("hex").slice(0, 10);
}

function cryptoRandomFloat(): number {
  return crypto.randomBytes(4).readUInt32BE(0) / 0x100000000;
}

function pickRandom<T>(arr: T[]): T {
  return arr[crypto.randomInt(0, arr.length)];
}

function shuffleCrypto<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function pickDiverseCorridors(
  regionFilter: IslandRegionFilter,
  excludeProvinceHashes: Set<string>,
  count: number
): IndonesiaCorridor[] {
  const filtered =
    regionFilter === "all"
      ? INDONESIA_CORRIDORS
      : INDONESIA_CORRIDORS.filter((c) => c.islandGroup === regionFilter);

  const nonExcluded = filtered.filter((c) => !excludeProvinceHashes.has(hashProvince(c.province)));
  const pool = nonExcluded.length >= count ? nonExcluded : filtered;

  if (regionFilter !== "all") {
    return shuffleCrypto(pool).slice(0, count);
  }

  // Balanced archipelago group weights so every island gets authentic representation
  const groupWeights: Array<{ group: Exclude<IslandRegionFilter, "all">; weight: number }> = [
    { group: "jawa", weight: 27 },
    { group: "sumatera", weight: 25 },
    { group: "bali", weight: 10 },
    { group: "nusra", weight: 7 },
    { group: "kalimantan", weight: 16 },
    { group: "sulawesi", weight: 15 },
  ];

  const chosen: IndonesiaCorridor[] = [];
  const usedIds = new Set<string>();

  for (let i = 0; i < count; i++) {
    const totalW = groupWeights.reduce((acc, g) => acc + g.weight, 0);
    let r = cryptoRandomFloat() * totalW;
    let selectedGroup = groupWeights[0].group;
    for (const g of groupWeights) {
      r -= g.weight;
      if (r <= 0) {
        selectedGroup = g.group;
        break;
      }
    }

    const groupCandidates = pool.filter(
      (c) => c.islandGroup === selectedGroup && !usedIds.has(c.id)
    );
    const fallbackCandidates = pool.filter((c) => !usedIds.has(c.id));
    const list = groupCandidates.length > 0 ? groupCandidates : fallbackCandidates;
    if (list.length === 0) break;

    const totalCW = list.reduce((acc, c) => acc + c.weight, 0);
    let cr = cryptoRandomFloat() * totalCW;
    let pick = list[0];
    for (const c of list) {
      cr -= c.weight;
      if (cr <= 0) {
        pick = c;
        break;
      }
    }
    chosen.push(pick);
    usedIds.add(pick.id);
  }

  return chosen;
}

function isValidSpherePhoto(
  p: KartaViewPhotoRaw,
  excludePhotoIds: Set<string>,
  excludeSequenceIds: Set<string>
): boolean {
  if (!p || !p.id || !p.imageProcUrl) return false;
  if (p.projection !== "SPHERE") return false;
  if (Number(p.fieldOfView || 0) < 300) return false;
  if (p.status && p.status !== "active") return false;
  if (!p.imageProcUrl.startsWith("https://cdn.kartaview.org/")) return false;
  if (p.width && Number(p.width) < 1600) return false;
  if (excludePhotoIds.has(String(p.id))) return false;
  if (excludeSequenceIds.has(String(p.sequenceId))) return false;
  const lat = Number(p.lat);
  const lng = Number(p.lng);
  if (!isWithinIndonesiaBounds(lat, lng)) return false;
  return true;
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs: number): Promise<T | null> {
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(timeoutMs),
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function verifyImageAvailable(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, {
      method: "HEAD",
      signal: AbortSignal.timeout(2500),
      cache: "no-store",
    });
    return res.ok;
  } catch {
    return false;
  }
}

interface ReverseGeocodeInfo {
  isIndonesia: boolean;
  province: string;
  city: string;
  district: string;
}

async function reverseGeocodeIndonesia(
  lat: number,
  lng: number,
  fallbackCorridor: IndonesiaCorridor
): Promise<ReverseGeocodeInfo> {
  const url = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat.toFixed(
    5
  )}&longitude=${lng.toFixed(5)}&localityLanguage=id`;

  const data = await fetchJsonWithTimeout<{
    countryCode?: string;
    principalSubdivision?: string;
    city?: string;
    locality?: string;
    localityInfo?: {
      administrative?: Array<{ name?: string; adminLevel?: number; description?: string }>;
    };
  }>(url, 2600);

  if (!data) {
    return {
      isIndonesia: isWithinIndonesiaBounds(lat, lng),
      province: fallbackCorridor.province,
      city: fallbackCorridor.name.split("&")[0].trim(),
      district: "",
    };
  }

  if (data.countryCode && data.countryCode !== "ID") {
    return { isIndonesia: false, province: "", city: "", district: "" };
  }

  const admins = data.localityInfo?.administrative || [];
  const lvl4 = admins.find((a) => a.adminLevel === 4)?.name;
  const lvl5 = admins.find((a) => a.adminLevel === 5)?.name;
  const lvl6 = admins.find((a) => a.adminLevel === 6)?.name;
  const lvl7 = admins.find((a) => a.adminLevel === 7)?.name;

  // BigDataCloud sometimes puts island name ("Jawa", "Sumatra") as principalSubdivision; prefer adminLevel 4 or corridor province.
  const islandNames = new Set(["Jawa", "Sumatra", "Sumatera", "Kalimantan", "Sulawesi", "Papua", "Java"]);
  const rawProv = lvl4 || data.principalSubdivision || fallbackCorridor.province;
  const province = islandNames.has(rawProv) ? fallbackCorridor.province : rawProv;

  const city = lvl5 || lvl6 || data.city || fallbackCorridor.name.split("&")[0].trim();
  const district =
    lvl7 || (data.locality && data.locality !== city ? data.locality : "");

  return {
    isIndonesia: true,
    province,
    city,
    district,
  };
}

export async function fetchRoadNeighbors(
  lat: number,
  lng: number,
  currentPhotoId: string,
  currentSequenceId: string
): Promise<RoadNeighbor[]> {
  const url = `https://api.kartaview.org/2.0/photo/?lat=${lat.toFixed(6)}&lng=${lng.toFixed(
    6
  )}&radius=180&projection=SPHERE&itemsPerPage=35`;

  const json = await fetchJsonWithTimeout<{ result?: { data?: KartaViewPhotoRaw[] } }>(url, 3200);
  let rawList = json?.result?.data || [];

  // Fallback to sequence photos when sparse radius returns < 3 items so almost every road is walkable
  if (rawList.length < 3 && currentSequenceId) {
    const seqJson = await fetchJsonWithTimeout<{ result?: { data?: KartaViewPhotoRaw[] } }>(
      `https://api.kartaview.org/2.0/sequence/${encodeURIComponent(currentSequenceId)}/photos`,
      2400
    );
    if (Array.isArray(seqJson?.result?.data)) {
      rawList = [...rawList, ...seqJson.result.data];
    }
  }

  // Bucket candidates into 8 directional sectors (45° each) so arrows never overlap awkwardly
  const sectors = new Map<
    number,
    {
      photo: KartaViewPhotoRaw;
      bearing: number;
      distanceMeters: number;
      sameSequence: boolean;
      score: number;
    }
  >();

  for (const item of rawList) {
    if (!item.id || String(item.id) === String(currentPhotoId)) continue;
    if (item.projection !== "SPHERE" || !item.imageProcUrl) continue;
    if (!item.imageProcUrl.startsWith("https://cdn.kartaview.org/")) continue;

    const nLat = Number(item.lat);
    const nLng = Number(item.lng);
    if (!isWithinIndonesiaBounds(nLat, nLng)) continue;

    const distM = Math.round(haversineKm(lat, lng, nLat, nLng) * 1000);
    if (distM < 8 || distM > 260) continue;

    const bearing = calculateBearing(lat, lng, nLat, nLng);
    const sector = Math.floor(((bearing + 22.5) % 360) / 45);
    const sameSequence = String(item.sequenceId) === String(currentSequenceId);

    // Prefer ideal 18m–55m road steps along the same sequence
    const idealDistPenalty = Math.abs(distM - 30);
    const candidateScore = (sameSequence ? 110 : 40) - idealDistPenalty;

    const existing = sectors.get(sector);
    if (!existing || candidateScore > existing.score) {
      sectors.set(sector, {
        photo: item,
        bearing: Math.round(bearing * 10) / 10,
        distanceMeters: distM,
        sameSequence,
        score: candidateScore,
      });
    }
  }

  return Array.from(sectors.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((entry) => {
      const stepPayload: SealedStepPayload = {
        photoId: String(entry.photo.id),
        sequenceId: String(entry.photo.sequenceId),
        sequenceIndex: Number(entry.photo.sequenceIndex || 0),
        lat: Number(entry.photo.lat),
        lng: Number(entry.photo.lng),
        heading: Number(entry.photo.heading || 0),
        panoUrl: entry.photo.imageProcUrl!,
        previewUrl: entry.photo.imageLthUrl || entry.photo.imageThUrl || entry.photo.imageProcUrl!,
        shotDate: entry.photo.shotDate || "",
      };
      return {
        stepToken: sealPayload(stepPayload),
        bearing: entry.bearing,
        distanceMeters: entry.distanceMeters,
        sameSequence: entry.sameSequence,
      };
    });
}

async function probeCorridorFor360(
  corridor: IndonesiaCorridor,
  excludePhotoIds: Set<string>,
  excludeSequenceIds: Set<string>,
  tightBias: boolean
): Promise<DiscoveredRound | null> {
  const [minLat, maxLat, minLng, maxLng] = corridor.bounds;

  let probeLat: number;
  let probeLng: number;

  if (tightBias) {
    // Tighter jitter around hub for fallback wave (1.2km - 4.5km radius)
    const spanLat = Math.min(0.04, (maxLat - minLat) * 0.45);
    const spanLng = Math.min(0.04, (maxLng - minLng) * 0.45);
    probeLat = corridor.hub[0] + (cryptoRandomFloat() - 0.5) * 2 * spanLat;
    probeLng = corridor.hub[1] + (cryptoRandomFloat() - 0.5) * 2 * spanLng;
  } else {
    // Wide true random scatter across the entire corridor!
    probeLat = minLat + cryptoRandomFloat() * (maxLat - minLat);
    probeLng = minLng + cryptoRandomFloat() * (maxLng - minLng);
  }

  // 55% of the time on Wave 1, use live Slippy Tile Road Track discovery for organic street selection!
  if (!tightBias && cryptoRandomFloat() < 0.55) {
    const tile = latLngToTile(probeLat, probeLng, 12);
    const tileUrl = `https://api.kartaview.org/2.0/sequence/tiles/${tile.x}/${tile.y}/12.geojson`;
    const gj = await fetchJsonWithTimeout<{ coordinates?: number[][][] }>(tileUrl, 2200);
    const lines = gj?.coordinates;
    if (Array.isArray(lines) && lines.length > 0) {
      const randomLine = pickRandom(lines);
      if (Array.isArray(randomLine) && randomLine.length > 0) {
        const pt = pickRandom(randomLine);
        if (Array.isArray(pt) && pt.length >= 2) {
          probeLng = pt[0];
          probeLat = pt[1];
        }
      }
    }
  }

  const photoUrl = `https://api.kartaview.org/2.0/photo/?lat=${probeLat.toFixed(
    6
  )}&lng=${probeLng.toFixed(6)}&radius=500&projection=SPHERE&itemsPerPage=25`;

  const photoJson = await fetchJsonWithTimeout<{ result?: { data?: KartaViewPhotoRaw[] } }>(
    photoUrl,
    3500
  );
  const candidates = (photoJson?.result?.data || []).filter((p) =>
    isValidSpherePhoto(p, excludePhotoIds, excludeSequenceIds)
  );

  if (candidates.length === 0) return null;

  // Pick a random valid photo (not always index 0!)
  const chosen = pickRandom(candidates);
  const lat = Number(chosen.lat);
  const lng = Number(chosen.lng);
  const panoUrl = chosen.imageProcUrl!;
  const previewUrl = chosen.imageLthUrl || chosen.imageThUrl || panoUrl;
  const heading = Number.isFinite(Number(chosen.heading)) ? Number(chosen.heading) : 0;

  // Run image availability, Indonesia reverse-geocode verification, and road neighbors in parallel
  const [imgOk, geo, neighbors] = await Promise.all([
    verifyImageAvailable(panoUrl),
    reverseGeocodeIndonesia(lat, lng, corridor),
    fetchRoadNeighbors(lat, lng, String(chosen.id), String(chosen.sequenceId)),
  ]);

  if (!imgOk || !geo.isIndonesia) return null;

  const roundPayload: SealedRoundPayload = {
    photoId: String(chosen.id),
    sequenceId: String(chosen.sequenceId),
    sequenceIndex: Number(chosen.sequenceIndex || 0),
    lat,
    lng,
    heading,
    panoUrl,
    previewUrl,
    shotDate: chosen.shotDate || "",
    province: geo.province,
    city: geo.city,
    district: geo.district,
    corridorName: corridor.name,
    islandGroup: corridor.islandGroup,
    createdAt: Date.now(),
  };

  const startStepPayload: SealedStepPayload = {
    photoId: roundPayload.photoId,
    sequenceId: roundPayload.sequenceId,
    sequenceIndex: roundPayload.sequenceIndex,
    lat,
    lng,
    heading,
    panoUrl,
    previewUrl,
    shotDate: roundPayload.shotDate,
  };

  return {
    roundToken: sealPayload(roundPayload),
    startStepToken: sealPayload(startStepPayload),
    photoId: roundPayload.photoId,
    sequenceId: roundPayload.sequenceId,
    provinceHash: hashProvince(roundPayload.province),
    panoUrl,
    previewUrl,
    heading,
    neighbors,
  };
}

async function raceCorridors(
  corridors: IndonesiaCorridor[],
  excludePhotoIds: Set<string>,
  excludeSequenceIds: Set<string>,
  tightBias: boolean
): Promise<DiscoveredRound | null> {
  if (corridors.length === 0) return null;
  try {
    return await Promise.any(
      corridors.map(async (corridor) => {
        const result = await probeCorridorFor360(
          corridor,
          excludePhotoIds,
          excludeSequenceIds,
          tightBias
        );
        if (!result) throw new Error("no_match");
        return result;
      })
    );
  } catch {
    return null;
  }
}

/**
 * Discovers a genuinely fresh, non-systematic, verified 360° street-level panorama
 * anywhere in Indonesia (or the selected island group) in real time.
 */
export async function discoverRandomIndonesiaRound(options: {
  region?: IslandRegionFilter;
  excludePhotoIds?: string[];
  excludeSequenceIds?: string[];
  excludeProvinceHashes?: string[];
}): Promise<DiscoveredRound> {
  const region: IslandRegionFilter = options.region || "all";
  const excludePhotoIds = new Set((options.excludePhotoIds || []).map(String));
  const excludeSequenceIds = new Set((options.excludeSequenceIds || []).map(String));
  const excludeProvinceHashes = new Set((options.excludeProvinceHashes || []).map(String));

  // Wave 1: Wide random scatter + live road track tile discovery across 4 diverse corridors
  const wave1Corridors = pickDiverseCorridors(region, excludeProvinceHashes, 4);
  const wave1 = await raceCorridors(wave1Corridors, excludePhotoIds, excludeSequenceIds, false);
  if (wave1) return wave1;

  // Wave 2: 4 fresh corridors with moderate hub radius bias (still random 1–4.5 km scatter)
  const wave2Corridors = pickDiverseCorridors(region, excludeProvinceHashes, 4);
  const wave2 = await raceCorridors(wave2Corridors, excludePhotoIds, excludeSequenceIds, true);
  if (wave2) return wave2;

  // Wave 3: Guaranteed resilience across all corridors in region (relaxed province exclusion)
  const wave3Corridors = pickDiverseCorridors(region, new Set(), 5);
  const wave3 = await raceCorridors(wave3Corridors, excludePhotoIds, new Set(), true);
  if (wave3) return wave3;

  throw new Error("Tidak dapat memuat panorama 360° Nusantara saat ini. Coba lagi sebentar.");
}
