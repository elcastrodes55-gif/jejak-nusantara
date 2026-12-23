import crypto from "crypto";
import {
  INDONESIA_URBAN_ZONES,
  MapRegionId,
  UrbanSamplingZone,
  isWithinIndonesiaBounds,
} from "./regions";
import { SealedRoundPayload, SealedStepPayload, sealPayload, unsealPayload } from "./cryptoToken";

const SINGLE_IMAGE_RPC =
  "https://maps.googleapis.com/$rpc/google.internal.maps.mapsjs.v1.MapsJsInternalService/SingleImageSearch";
const GET_METADATA_RPC =
  "https://maps.googleapis.com/$rpc/google.internal.maps.mapsjs.v1.MapsJsInternalService/GetMetadata";

export interface RoadLink {
  stepToken: string;
  bearing: number;
}

export interface PanoZoomSize {
  width: number;
  height: number;
}

export interface GsvPanoramaView {
  panoId: string;
  heading: number;
  pitch: number;
  roll: number;
  tileSize: number;
  /** Exact [width, height] per zoom level 0..5 from Google metadata so stitching has ZERO black border */
  zoomSizes: PanoZoomSize[];
  links: RoadLink[];
}

export interface DiscoveredRound extends GsvPanoramaView {
  roundToken: string;
  startStepToken: string;
  zoneHash: string;
  mapId: MapRegionId;
}

function cryptoRandomFloat(): number {
  return crypto.randomBytes(4).readUInt32BE(0) / 0x100000000;
}

function shuffleCrypto<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function hashZoneKey(key: string): string {
  return crypto.createHash("sha256").update(`kg-zone-v3:${key}`).digest("hex").slice(0, 10);
}

function pickWeightedZones(
  mapId: MapRegionId,
  excludeZoneHashes: Set<string>,
  count: number
): UrbanSamplingZone[] {
  let pool: UrbanSamplingZone[];

  if (mapId === "manado") {
    pool = INDONESIA_URBAN_ZONES.filter((z) => z.isManado);
  } else if (mapId === "sulut") {
    // Evenly balance all of Sulawesi Utara: Manado (2 rotating kecamatan slots) + Tomohon, Bitung, Minahasa, Minut, Minsel, Mitra, Kotamobagu, Bolmong!
    const manadoZones = shuffleCrypto(INDONESIA_URBAN_ZONES.filter((z) => z.isManado));
    const otherSulut = INDONESIA_URBAN_ZONES.filter((z) => z.isSulut && !z.isManado);
    pool = [
      { ...manadoZones[0], id: "sulut_mdo_a", weight: 1.5 },
      { ...manadoZones[1], id: "sulut_mdo_b", weight: 1.1 },
      ...otherSulut,
    ];
  } else if (mapId === "sulawesi") {
    // Keep Manado & Sulut balanced alongside Gorontalo, Palu, Mamuju, Makassar, Kendari, etc.
    const manadoZones = INDONESIA_URBAN_ZONES.filter((z) => z.isManado);
    const otherSulawesi = INDONESIA_URBAN_ZONES.filter(
      (z) =>
        z.regionGroup === "sulawesi" &&
        !z.isManado &&
        z.province !== "Maluku Utara" &&
        !z.id.startsWith("sulut_")
    );
    const randomManado = manadoZones[crypto.randomInt(0, manadoZones.length)];
    pool = [
      { ...randomManado, id: "sul_manado_hub", city: "Manado", weight: 2.0 },
      ...otherSulawesi,
    ];
  } else if (mapId === "indonesia") {
    // Balanced across all island groups; condense Manado & extra Sulut regencies cleanly
    const manadoZones = INDONESIA_URBAN_ZONES.filter((z) => z.isManado);
    const randomManado = manadoZones[crypto.randomInt(0, manadoZones.length)];
    const nonManado = INDONESIA_URBAN_ZONES.filter(
      (z) => !z.isManado && !z.id.startsWith("sulut_")
    );
    const fullPool = [
      { ...randomManado, id: "id_manado_hub", city: "Manado", weight: 1.5 },
      ...nonManado,
    ];

    // Pick balanced island groups first so Sumatera, Jawa, Sulawesi, Kalimantan, Bali, Nusra all shine equally
    const groupWeights: Array<{ group: UrbanSamplingZone["regionGroup"]; weight: number }> = [
      { group: "jawa", weight: 26 },
      { group: "sumatera", weight: 22 },
      { group: "sulawesi", weight: 19 },
      { group: "kalimantan", weight: 15 },
      { group: "bali", weight: 9 },
      { group: "nusra", weight: 9 },
    ];

    const chosen: UrbanSamplingZone[] = [];
    const usedIds = new Set<string>();

    for (let i = 0; i < count; i++) {
      const totalGW = groupWeights.reduce((a, g) => a + g.weight, 0);
      let gr = cryptoRandomFloat() * totalGW;
      let targetGroup = groupWeights[0].group;
      for (const g of groupWeights) {
        gr -= g.weight;
        if (gr <= 0) {
          targetGroup = g.group;
          break;
        }
      }

      const freshInGroup = fullPool.filter(
        (z) =>
          z.regionGroup === targetGroup &&
          !usedIds.has(z.id) &&
          !excludeZoneHashes.has(hashZoneKey(z.province))
      );
      const anyInGroup = fullPool.filter(
        (z) => z.regionGroup === targetGroup && !usedIds.has(z.id)
      );
      const candidates =
        freshInGroup.length > 0
          ? freshInGroup
          : anyInGroup.length > 0
          ? anyInGroup
          : fullPool.filter((z) => !usedIds.has(z.id));

      if (candidates.length === 0) break;
      const totalW = candidates.reduce((a, z) => a + z.weight, 0);
      let r = cryptoRandomFloat() * totalW;
      let pick = candidates[0];
      for (const c of candidates) {
        r -= c.weight;
        if (r <= 0) {
          pick = c;
          break;
        }
      }
      chosen.push(pick);
      usedIds.add(pick.id);
    }
    return chosen;
  } else {
    pool = INDONESIA_URBAN_ZONES.filter((z) => z.regionGroup === mapId && !z.isManado);
  }

  // Exclude recently played cities/kecamatan within the same map
  const nonExcluded = pool.filter((z) => !excludeZoneHashes.has(hashZoneKey(z.id)));
  const activePool = nonExcluded.length >= Math.min(count, 2) ? nonExcluded : pool;

  // Weighted sampling without replacement
  const remaining = shuffleCrypto(activePool);
  const picked: UrbanSamplingZone[] = [];
  for (let i = 0; i < count && remaining.length > 0; i++) {
    const totalW = remaining.reduce((a, z) => a + z.weight, 0);
    let r = cryptoRandomFloat() * totalW;
    let idx = 0;
    for (let k = 0; k < remaining.length; k++) {
      r -= remaining[k].weight;
      if (r <= 0) {
        idx = k;
        break;
      }
    }
    picked.push(remaining.splice(idx, 1)[0]);
  }
  return picked;
}

interface ParsedGsvMeta {
  panoId: string;
  lat: number;
  lng: number;
  country: string;
  heading: number;
  pitch: number;
  roll: number;
  tileSize: number;
  zoomSizes: PanoZoomSize[];
  street: string;
  cityProv: string;
  shotYear: string;
  links: Array<{ panoId: string; lat: number; lng: number; bearing: number }>;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function parseGsvRootNode(root: any): ParsedGsvMeta | null {
  if (!Array.isArray(root)) return null;
  const panoId = root[1]?.[1];
  if (typeof panoId !== "string" || panoId.length !== 22) return null; // Official Google Street View car only!

  const locBlock = root[5]?.[0]?.[1];
  const lat = Number(locBlock?.[0]?.[2]);
  const lng = Number(locBlock?.[0]?.[3]);
  const country = String(locBlock?.[4] || "");
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (country && country !== "ID") return null;
  if (!isWithinIndonesiaBounds(lat, lng)) return null;

  const heading = Number.isFinite(Number(locBlock?.[2]?.[0])) ? Number(locBlock[2][0]) : 0;
  const pitch = Number.isFinite(Number(locBlock?.[2]?.[1])) ? Number(locBlock[2][1]) : 90;
  const roll = Number.isFinite(Number(locBlock?.[2]?.[2])) ? Number(locBlock[2][2]) : 0;

  // Extract exact tile & zoom level dimensions (handles both Gen3 13312x6656 and Gen4 16384x8192 seamlessly)
  const rawLevels = root[2]?.[3]?.[0];
  const tileSize = Number(root[2]?.[3]?.[1]?.[0]) || 512;
  const zoomSizes: PanoZoomSize[] = [];
  if (Array.isArray(rawLevels) && rawLevels.length > 0) {
    for (const lvl of rawLevels) {
      const h = Number(lvl?.[0]?.[0]);
      const w = Number(lvl?.[0]?.[1]);
      if (h > 0 && w > 0) {
        zoomSizes.push({ width: w, height: h });
      }
    }
  }
  if (zoomSizes.length < 4) {
    // Standard fallback sizes
    zoomSizes.length = 0;
    zoomSizes.push(
      { width: 512, height: 256 },
      { width: 1024, height: 512 },
      { width: 2048, height: 1024 },
      { width: 4096, height: 2048 }
    );
  }

  const street = String(root[3]?.[0]?.[0]?.[0] || "").trim();
  const cityProv = String(root[3]?.[2]?.[0]?.[0] || "").trim();
  const dateArr = root[6]?.[7];
  const shotYear = Array.isArray(dateArr) && dateArr[0] ? String(dateArr[0]) : "";

  // Extract Google's official road navigation graph links
  const allNodes = Array.isArray(root[5]?.[0]?.[3]?.[0]) ? root[5][0][3][0] : [];
  const rawLinks = Array.isArray(root[5]?.[0]?.[6]) ? root[5][0][6] : [];
  const links: Array<{ panoId: string; lat: number; lng: number; bearing: number }> = [];
  const seenLinkPanos = new Set<string>([panoId]);

  for (const lk of rawLinks) {
    const idx = Number(lk?.[0]);
    const bearing = Number(lk?.[1]?.[3]);
    const node = allNodes[idx];
    const linkPanoId = node?.[0]?.[1];
    const linkLat = Number(node?.[2]?.[0]?.[2]);
    const linkLng = Number(node?.[2]?.[0]?.[3]);
    if (
      typeof linkPanoId === "string" &&
      linkPanoId.length === 22 &&
      !seenLinkPanos.has(linkPanoId) &&
      Number.isFinite(bearing) &&
      Number.isFinite(linkLat) &&
      Number.isFinite(linkLng)
    ) {
      seenLinkPanos.add(linkPanoId);
      links.push({
        panoId: linkPanoId,
        lat: linkLat,
        lng: linkLng,
        bearing: Math.round(((bearing % 360) + 360) % 360),
      });
    }
  }

  return {
    panoId,
    lat,
    lng,
    country: country || "ID",
    heading,
    pitch,
    roll,
    tileSize,
    zoomSizes,
    street,
    cityProv,
    shotYear,
    links,
  };
}

export async function fetchGsvMetadataByPanoId(panoId: string): Promise<ParsedGsvMeta | null> {
  try {
    const body = JSON.stringify([
      ["apiv3", null, null, null, "US", null, null, null, null, null, [[0]]],
      ["id", "ID"],
      [[[2, panoId]]],
      [[1, 2, 3, 4, 8, 6]],
    ]);
    const res = await fetch(GET_METADATA_RPC, {
      method: "POST",
      headers: { "Content-Type": "application/json+protobuf" },
      body,
      signal: AbortSignal.timeout(4500),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const json = await res.json();
    return parseGsvRootNode(json?.[1]?.[0]);
  } catch {
    return null;
  }
}

async function searchSingleGsvNear(
  lat: number,
  lng: number,
  radiusMeters: number
): Promise<string | null> {
  try {
    const body = JSON.stringify([
      ["apiv3"],
      [[null, null, lat, lng], radiusMeters],
      [null, ["id", "ID"], null, null, null, null, null, null, [2], null, [[[2, true, 2]]]],
      [[2, 6]],
    ]);
    const res = await fetch(SINGLE_IMAGE_RPC, {
      method: "POST",
      headers: { "Content-Type": "application/json+protobuf" },
      body,
      signal: AbortSignal.timeout(4000),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const json = await res.json();
    const panoId = json?.[1]?.[1]?.[1];
    if (typeof panoId !== "string" || panoId.length !== 22) return null;
    return panoId;
  } catch {
    return null;
  }
}

function toSealedLinks(
  links: Array<{ panoId: string; lat: number; lng: number; bearing: number }>
): RoadLink[] {
  return links.slice(0, 5).map((lk) => {
    const payload: SealedStepPayload = {
      panoId: lk.panoId,
      lat: lk.lat,
      lng: lk.lng,
    };
    return {
      stepToken: sealPayload(payload),
      bearing: lk.bearing,
    };
  });
}

async function probeUrbanZone(
  zone: UrbanSamplingZone,
  mapId: MapRegionId,
  excludePanoIds: Set<string>,
  requireMinLinks: number
): Promise<DiscoveredRound | null> {
  const [minLat, maxLat, minLng, maxLng] = zone.bounds;

  // Cryptographically random point inside the tight urban/town zone
  const probeLat = minLat + cryptoRandomFloat() * (maxLat - minLat);
  const probeLng = minLng + cryptoRandomFloat() * (maxLng - minLng);

  // Snap to nearest official Google Street View car road (within 650m for dense town roads, 400m for Manado)
  const snapRadius = mapId === "manado" ? 380 : 680;
  const panoId = await searchSingleGsvNear(probeLat, probeLng, snapRadius);
  if (!panoId || excludePanoIds.has(panoId)) return null;

  const meta = await fetchGsvMetadataByPanoId(panoId);
  if (!meta) return null;

  // Strictly enforce Manado bounds when playing Khusus Manado
  if (mapId === "manado") {
    if (meta.lat < 1.43 || meta.lat > 1.545 || meta.lng < 124.78 || meta.lng > 124.93) {
      return null;
    }
  }

  // Quality gate: require real connected road links so players never land in dead-end jungle/photosphere
  if (meta.links.length < requireMinLinks) return null;

  // Compose clean Indonesian location label for reveal screen
  let streetLabel = meta.street;
  let cityLabel = zone.city;
  let provinceLabel = zone.province;

  if (meta.cityProv) {
    // Google often puts street ("1 Jl. Piere Tendean") in cityProv slot when street slot is empty
    const looksLikeStreet = /^(?:\d+\s+)?(?:Jl\.|Jalan|Gg\.|Gang|Lorong|Lrg\.|Blk\.|Komplek)/i.test(
      meta.cityProv
    );
    if (looksLikeStreet && !streetLabel) {
      streetLabel = meta.cityProv.replace(/^\d+[A-Za-z]?\s+/, "");
    } else if (meta.cityProv.includes(",") && mapId !== "manado") {
      const parts = meta.cityProv.split(",").map((s) => s.trim());
      if (parts[0]) cityLabel = parts[0];
      if (parts[1]) provinceLabel = parts[1];
    }
  }

  const roundPayload: SealedRoundPayload = {
    panoId: meta.panoId,
    lat: meta.lat,
    lng: meta.lng,
    heading: meta.heading,
    pitch: meta.pitch,
    roll: meta.roll,
    mapId,
    street: streetLabel,
    city: cityLabel,
    province: provinceLabel,
    shotYear: meta.shotYear,
    createdAt: Date.now(),
  };

  const startStepPayload: SealedStepPayload = {
    panoId: meta.panoId,
    lat: meta.lat,
    lng: meta.lng,
  };

  const hashTarget = mapId === "indonesia" ? zone.province : zone.id;

  return {
    roundToken: sealPayload(roundPayload),
    startStepToken: sealPayload(startStepPayload),
    zoneHash: hashZoneKey(hashTarget),
    mapId,
    panoId: meta.panoId,
    heading: meta.heading,
    pitch: meta.pitch,
    roll: meta.roll,
    tileSize: meta.tileSize,
    zoomSizes: meta.zoomSizes,
    links: toSealedLinks(meta.links),
  };
}

async function raceZones(
  zones: UrbanSamplingZone[],
  mapId: MapRegionId,
  excludePanoIds: Set<string>,
  requireMinLinks: number
): Promise<DiscoveredRound | null> {
  if (zones.length === 0) return null;
  try {
    return await Promise.any(
      zones.map(async (zone) => {
        const found = await probeUrbanZone(zone, mapId, excludePanoIds, requireMinLinks);
        if (!found) throw new Error("no_pano");
        return found;
      })
    );
  } catch {
    return null;
  }
}

/**
 * Discovers a genuinely fresh, non-systematic, official Google Street View car panorama
 * on a real connected Indonesian road in ~0.4–1.0 seconds.
 */
export async function discoverRandomGsvRound(options: {
  mapId?: MapRegionId;
  excludePanoIds?: string[];
  excludeZoneHashes?: string[];
}): Promise<DiscoveredRound> {
  const mapId: MapRegionId = options.mapId || "indonesia";
  const excludePanoIds = new Set((options.excludePanoIds || []).map(String));
  const excludeZoneHashes = new Set((options.excludeZoneHashes || []).map(String));

  // Wave 1: Race 4 distinct fresh urban/town zones requiring >= 2 road links (guaranteed traversable main/town streets)
  const wave1Zones = pickWeightedZones(mapId, excludeZoneHashes, 4);
  const w1 = await raceZones(wave1Zones, mapId, excludePanoIds, 2);
  if (w1) return w1;

  // Wave 2: Race 4 fresh zones requiring >= 1 road link
  const wave2Zones = pickWeightedZones(mapId, excludeZoneHashes, 4);
  const w2 = await raceZones(wave2Zones, mapId, excludePanoIds, 1);
  if (w2) return w2;

  // Wave 3: Relaxed zone exclusion fallback across 5 zones
  const wave3Zones = pickWeightedZones(mapId, new Set(), 5);
  const w3 = await raceZones(wave3Zones, mapId, excludePanoIds, 0);
  if (w3) return w3;

  throw new Error("Tidak dapat memuat jalanan Google Street View saat ini. Coba lagi sebentar.");
}

export async function resolveGsvStep(panoId: string): Promise<GsvPanoramaView | null> {
  const meta = await fetchGsvMetadataByPanoId(panoId);
  if (!meta) return null;
  return {
    panoId: meta.panoId,
    heading: meta.heading,
    pitch: meta.pitch,
    roll: meta.roll,
    tileSize: meta.tileSize,
    zoomSizes: meta.zoomSizes,
    links: toSealedLinks(meta.links),
  };
}

export async function discoverMultiplayerRoundPayload(mapId: MapRegionId) {
  const round = await discoverRandomGsvRound({ mapId });
  const secret = unsealPayload<SealedRoundPayload>(round.roundToken);
  if (!secret) {
    throw new Error("Gagal menyiapkan koordinat ronde multiplayer.");
  }
  const addressParts = [secret.street, secret.city, secret.province].filter(Boolean);
  return {
    panoId: round.panoId,
    panoHeading: round.heading,
    tileSize: round.tileSize,
    zoomSizes: round.zoomSizes,
    links: round.links,
    actualLat: secret.lat,
    actualLng: secret.lng,
    city: secret.city,
    province: secret.province,
    addressLabel: addressParts.join(", ") || `${secret.city}, ${secret.province}`,
  };
}
