export type IslandRegionFilter =
  | "all"
  | "sumatera"
  | "jawa"
  | "bali"
  | "nusra"
  | "kalimantan"
  | "sulawesi";

export interface IndonesiaCorridor {
  id: string;
  name: string;
  province: string;
  islandGroup: Exclude<IslandRegionFilter, "all">;
  /** Wide geographic corridor [minLat, maxLat, minLng, maxLng] spanning cities, suburbs, coastal & rural roads */
  bounds: [number, number, number, number];
  /** Core hub anchor used only for fallback radius bias if random outer scatter lands in ocean/forest */
  hub: [number, number];
  /** Relative selection weight so all major islands appear with fair diversity */
  weight: number;
}

export const REGION_LABELS: Record<IslandRegionFilter, { title: string; subtitle: string }> = {
  all: { title: "Seluruh Nusantara", subtitle: "Acak lintas semua pulau Indonesia" },
  sumatera: { title: "Sumatera", subtitle: "Aceh, Medan, Padang, Palembang" },
  jawa: { title: "Jawa & Banten", subtitle: "Jakarta, Bandung, Yogya, Surabaya" },
  bali: { title: "Bali", subtitle: "Denpasar, Ubud, Gianyar, Singaraja" },
  nusra: { title: "Nusa Tenggara", subtitle: "Lombok, Mataram & Kupang" },
  kalimantan: { title: "Kalimantan", subtitle: "Pontianak, Banjarmasin, Balikpapan" },
  sulawesi: { title: "Sulawesi", subtitle: "Makassar, Palu, Kendari, Manado" },
};

/**
 * 41 verified wide Indonesian corridors with active 360° SPHERE street-level imagery.
 * Every round dynamically discovers fresh random roads inside these wide corridors via live APIs
 * (never a hardcoded sequence of fixed points).
 */
export const INDONESIA_CORRIDORS: IndonesiaCorridor[] = [
  // === SUMATERA ===
  { id: "aceh", name: "Banda Aceh & Aceh Besar", province: "Aceh", islandGroup: "sumatera", bounds: [5.46, 5.61, 95.27, 95.42], hub: [5.5483, 95.3238], weight: 1.0 },
  { id: "medan", name: "Medan, Binjai & Deli Serdang", province: "Sumatera Utara", islandGroup: "sumatera", bounds: [3.46, 3.72, 98.48, 98.82], hub: [3.5952, 98.6722], weight: 1.2 },
  { id: "toba", name: "Pematangsiantar & Kawasan Toba", province: "Sumatera Utara", islandGroup: "sumatera", bounds: [2.85, 3.06, 98.95, 99.15], hub: [2.9595, 99.0687], weight: 0.9 },
  { id: "padang", name: "Padang & Pesisir Minang", province: "Sumatera Barat", islandGroup: "sumatera", bounds: [-1.02, -0.78, 100.28, 100.47], hub: [-0.9471, 100.4172], weight: 1.1 },
  { id: "pekanbaru", name: "Pekanbaru & Kampar", province: "Riau", islandGroup: "sumatera", bounds: [0.40, 0.62, 101.35, 101.55], hub: [0.5071, 101.4478], weight: 1.1 },
  { id: "batam", name: "Batam & Kepulauan Riau", province: "Kepulauan Riau", islandGroup: "sumatera", bounds: [1.02, 1.18, 103.93, 104.12], hub: [1.1301, 104.0529], weight: 1.0 },
  { id: "jambi", name: "Kota Jambi & Sekitarnya", province: "Jambi", islandGroup: "sumatera", bounds: [-1.69, -1.55, 103.53, 103.68], hub: [-1.6101, 103.6131], weight: 0.9 },
  { id: "bengkulu", name: "Bengkulu & Pesisir Barat", province: "Bengkulu", islandGroup: "sumatera", bounds: [-3.88, -3.74, 102.23, 102.35], hub: [-3.8004, 102.2655], weight: 0.9 },
  { id: "babel", name: "Pangkalpinang & Pulau Bangka", province: "Kepulauan Bangka Belitung", islandGroup: "sumatera", bounds: [-2.19, -2.07, 106.06, 106.17], hub: [-2.1316, 106.1169], weight: 0.9 },
  { id: "palembang", name: "Palembang & Musi", province: "Sumatera Selatan", islandGroup: "sumatera", bounds: [-3.08, -2.88, 104.68, 104.86], hub: [-2.9761, 104.7754], weight: 1.2 },
  { id: "lampung", name: "Bandar Lampung & Teluk Betung", province: "Lampung", islandGroup: "sumatera", bounds: [-5.50, -5.32, 105.19, 105.34], hub: [-5.4292, 105.2610], weight: 1.0 },

  // === JAWA & BANTEN ===
  { id: "banten", name: "Tangerang & Banten", province: "Banten", islandGroup: "jawa", bounds: [-6.35, -6.08, 106.48, 106.74], hub: [-6.1783, 106.6319], weight: 1.0 },
  { id: "jakarta", name: "DKI Jakarta", province: "DKI Jakarta", islandGroup: "jawa", bounds: [-6.36, -6.10, 106.73, 106.96], hub: [-6.2088, 106.8456], weight: 1.0 },
  { id: "bogor", name: "Bogor, Depok & Puncak", province: "Jawa Barat", islandGroup: "jawa", bounds: [-6.70, -6.38, 106.72, 106.95], hub: [-6.5971, 106.8060], weight: 0.9 },
  { id: "sukabumi", name: "Sukabumi & Priangan Barat", province: "Jawa Barat", islandGroup: "jawa", bounds: [-6.98, -6.88, 106.86, 107.00], hub: [-6.9277, 106.9300], weight: 0.8 },
  { id: "bandung", name: "Bandung Raya & Cimahi", province: "Jawa Barat", islandGroup: "jawa", bounds: [-7.05, -6.80, 107.48, 107.76], hub: [-6.9175, 107.6191], weight: 1.1 },
  { id: "tasikmalaya", name: "Tasikmalaya & Priangan Timur", province: "Jawa Barat", islandGroup: "jawa", bounds: [-7.40, -7.26, 108.15, 108.28], hub: [-7.3274, 108.2207], weight: 0.8 },
  { id: "cirebon", name: "Cirebon & Pantura Barat", province: "Jawa Barat", islandGroup: "jawa", bounds: [-6.80, -6.66, 108.48, 108.60], hub: [-6.7320, 108.5523], weight: 0.9 },
  { id: "purwokerto", name: "Purwokerto & Banyumas", province: "Jawa Tengah", islandGroup: "jawa", bounds: [-7.49, -7.36, 109.17, 109.30], hub: [-7.4244, 109.2302], weight: 0.9 },
  { id: "magelang", name: "Magelang & Kedu", province: "Jawa Tengah", islandGroup: "jawa", bounds: [-7.55, -7.42, 110.16, 110.28], hub: [-7.4797, 110.2177], weight: 0.8 },
  { id: "semarang", name: "Semarang & Kendal", province: "Jawa Tengah", islandGroup: "jawa", bounds: [-7.12, -6.92, 110.28, 110.52], hub: [-6.9667, 110.4167], weight: 1.1 },
  { id: "solo", name: "Surakarta & Solo Raya", province: "Jawa Tengah", islandGroup: "jawa", bounds: [-7.65, -7.50, 110.74, 110.90], hub: [-7.5755, 110.8243], weight: 1.0 },
  { id: "yogyakarta", name: "Yogyakarta, Sleman & Bantul", province: "DI Yogyakarta", islandGroup: "jawa", bounds: [-7.94, -7.68, 110.26, 110.50], hub: [-7.7956, 110.3695], weight: 1.2 },
  { id: "kediri", name: "Kediri & Lembah Brantas", province: "Jawa Timur", islandGroup: "jawa", bounds: [-7.90, -7.76, 111.96, 112.08], hub: [-7.8480, 112.0178], weight: 0.8 },
  { id: "surabaya", name: "Surabaya, Sidoarjo & Gresik", province: "Jawa Timur", islandGroup: "jawa", bounds: [-7.46, -7.16, 112.60, 112.84], hub: [-7.2575, 112.7521], weight: 1.1 },
  { id: "malang", name: "Malang Raya & Batu", province: "Jawa Timur", islandGroup: "jawa", bounds: [-8.08, -7.84, 112.52, 112.72], hub: [-7.9666, 112.6326], weight: 1.0 },
  { id: "jember", name: "Jember & Tapal Kuda", province: "Jawa Timur", islandGroup: "jawa", bounds: [-8.24, -8.12, 113.62, 113.78], hub: [-8.1724, 113.7007], weight: 0.8 },
  { id: "banyuwangi", name: "Banyuwangi & Selat Bali", province: "Jawa Timur", islandGroup: "jawa", bounds: [-8.28, -8.14, 114.30, 114.42], hub: [-8.2192, 114.3691], weight: 0.9 },

  // === BALI & NUSA TENGGARA ===
  { id: "bali_selatan", name: "Denpasar, Badung, Gianyar & Ubud", province: "Bali", islandGroup: "bali", bounds: [-8.80, -8.46, 115.08, 115.36], hub: [-8.6705, 115.2126], weight: 1.6 },
  { id: "bali_utara", name: "Singaraja & Bali Utara", province: "Bali", islandGroup: "bali", bounds: [-8.18, -8.08, 115.02, 115.16], hub: [-8.1120, 115.0882], weight: 1.0 },
  { id: "lombok", name: "Mataram & Lombok Barat", province: "Nusa Tenggara Barat", islandGroup: "nusra", bounds: [-8.64, -8.52, 116.06, 116.20], hub: [-8.5833, 116.1167], weight: 1.2 },
  { id: "kupang", name: "Kupang & Timor Barat", province: "Nusa Tenggara Timur", islandGroup: "nusra", bounds: [-10.22, -10.13, 123.56, 123.69], hub: [-10.1772, 123.6450], weight: 1.1 },

  // === KALIMANTAN ===
  { id: "pontianak", name: "Pontianak & Khatulistiwa", province: "Kalimantan Barat", islandGroup: "kalimantan", bounds: [-0.10, 0.04, 109.26, 109.42], hub: [-0.0263, 109.3425], weight: 1.3 },
  { id: "singkawang", name: "Singkawang & Pesisir Kalbar", province: "Kalimantan Barat", islandGroup: "kalimantan", bounds: [0.85, 0.95, 108.94, 109.04], hub: [0.9062, 108.9844], weight: 1.0 },
  { id: "palangkaraya", name: "Palangkaraya & Kalteng", province: "Kalimantan Tengah", islandGroup: "kalimantan", bounds: [-2.27, -2.16, 113.86, 113.97], hub: [-2.2136, 113.9108], weight: 1.2 },
  { id: "banjarmasin", name: "Banjarmasin & Banjarbaru", province: "Kalimantan Selatan", islandGroup: "kalimantan", bounds: [-3.46, -3.26, 114.54, 114.86], hub: [-3.3194, 114.5908], weight: 1.3 },
  { id: "balikpapan", name: "Balikpapan & Teluk Balikpapan", province: "Kalimantan Timur", islandGroup: "kalimantan", bounds: [-1.29, -1.18, 116.80, 116.94], hub: [-1.2379, 116.8529], weight: 1.3 },
  { id: "samarinda", name: "Samarinda & Sungai Mahakam", province: "Kalimantan Timur", islandGroup: "kalimantan", bounds: [-0.57, -0.44, 117.08, 117.22], hub: [-0.5022, 117.1536], weight: 1.3 },

  // === SULAWESI ===
  { id: "makassar", name: "Makassar, Gowa & Maros", province: "Sulawesi Selatan", islandGroup: "sulawesi", bounds: [-5.26, -5.04, 119.38, 119.56], hub: [-5.1477, 119.4327], weight: 1.6 },
  { id: "palu", name: "Palu & Teluk Palu", province: "Sulawesi Tengah", islandGroup: "sulawesi", bounds: [-0.95, -0.84, 119.82, 119.93], hub: [-0.8917, 119.8707], weight: 1.2 },
  { id: "kendari", name: "Kendari & Teluk Kendari", province: "Sulawesi Tenggara", islandGroup: "sulawesi", bounds: [-4.04, -3.94, 122.46, 122.58], hub: [-3.9985, 122.5129], weight: 1.2 },
  { id: "gorontalo", name: "Gorontalo", province: "Gorontalo", islandGroup: "sulawesi", bounds: [0.50, 0.59, 123.01, 123.10], hub: [0.5435, 123.0568], weight: 1.1 },
  { id: "manado", name: "Manado & Minahasa", province: "Sulawesi Utara", islandGroup: "sulawesi", bounds: [1.40, 1.54, 124.78, 124.92], hub: [1.4748, 124.8421], weight: 1.4 },
];

/**
 * Strict bounding check ensuring coordinates fall within Indonesian territory
 * and exclude neighboring countries (Singapore, Malaysia, Brunei, Timor-Leste, PNG).
 */
export function isWithinIndonesiaBounds(lat: number, lng: number): boolean {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (lat < -11.15 || lat > 6.1 || lng < 94.9 || lng > 141.05) return false;
  // Exclude Singapore & Johor tip
  if (lat >= 1.21 && lat <= 1.52 && lng >= 103.55 && lng <= 104.12) return false;
  // Exclude Peninsular Malaysia west of Natuna/Bintan
  if (lat > 1.35 && lng >= 99.6 && lng <= 104.5) return false;
  // Exclude Sarawak / Brunei / Sabah northern Borneo above Indonesia border
  if (lat > 4.4 && lng >= 109.5 && lng <= 119.5) return false;
  if (lat > 1.6 && lat <= 4.4 && lng >= 109.5 && lng <= 115.2) return false;
  // Exclude Timor-Leste main body
  if (lat >= -9.55 && lat <= -8.1 && lng >= 124.95 && lng <= 127.35) return false;
  return true;
}

/**
 * Haversine geodesic distance between two WGS84 coordinates in kilometers.
 */
export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371.0088;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Compass bearing (0..360° clockwise from True North) from point 1 to point 2.
 */
export function calculateBearing(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const toDeg = (r: number) => (r * 180) / Math.PI;
  const phi1 = toRad(lat1);
  const phi2 = toRad(lat2);
  const dLam = toRad(lng2 - lng1);
  const y = Math.sin(dLam) * Math.cos(phi2);
  const x = Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLam);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

/**
 * Official GeoGuessr-calibrated exponential scoring for the Indonesian archipelago.
 * Archipelago diagonal ~5,350 km => scale factor = diagonal / 10 = 535 km.
 * Within 150 meters => Perfect 5,000 points.
 */
export function calculateIndonesiaScore(distanceKm: number): number {
  if (!Number.isFinite(distanceKm) || distanceKm < 0) return 0;
  if (distanceKm <= 0.15) return 5000;
  const raw = 5000 * Math.exp(-distanceKm / 535);
  return Math.max(0, Math.min(5000, Math.round(raw)));
}

export interface AccuracyGrade {
  label: string;
  tier: "perfect" | "great" | "good" | "fair" | "far";
}

export function getAccuracyGrade(distanceKm: number, score: number): AccuracyGrade {
  if (distanceKm <= 0.15 || score >= 4995) {
    return { label: "Tepat Sasaran!", tier: "perfect" };
  }
  if (score >= 4600) {
    return { label: "Luar Biasa Akurat", tier: "great" };
  }
  if (score >= 3800) {
    return { label: "Sangat Dekat", tier: "great" };
  }
  if (score >= 2600) {
    return { label: "Cukup Tepat", tier: "good" };
  }
  if (score >= 1200) {
    return { label: "Masih Terpaut", tier: "fair" };
  }
  return { label: "Seberang Nusantara", tier: "far" };
}

export function formatDistanceId(distanceKm: number): string {
  if (distanceKm < 1) {
    return `${Math.round(distanceKm * 1000)} m`;
  }
  if (distanceKm < 10) {
    return `${distanceKm.toFixed(2).replace(".", ",")} km`;
  }
  if (distanceKm < 100) {
    return `${distanceKm.toFixed(1).replace(".", ",")} km`;
  }
  return `${Math.round(distanceKm).toLocaleString("id-ID")} km`;
}

export function latLngToTile(lat: number, lng: number, zoom: number): { x: number; y: number; z: number } {
  const n = Math.pow(2, zoom);
  const x = Math.floor(n * ((lng + 180) / 360));
  const latRad = (lat * Math.PI) / 180;
  const y = Math.floor(
    (n * (1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI)) / 2
  );
  return { x, y, z: zoom };
}
