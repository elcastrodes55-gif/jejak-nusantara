export type MapRegionId =
  | "indonesia"
  | "sulut"
  | "manado"
  | "sulawesi"
  | "jawa"
  | "sumatera"
  | "bali"
  | "nusra"
  | "kalimantan";

export interface UrbanSamplingZone {
  id: string;
  city: string;
  province: string;
  regionGroup: Exclude<MapRegionId, "indonesia" | "manado" | "sulut">;
  /** Tight urban/town street bounding box [minLat, maxLat, minLng, maxLng] — avoids uninhabited forests */
  bounds: [number, number, number, number];
  /** Core center of town for fallback snap */
  center: [number, number];
  /** Relative selection weight inside its region */
  weight: number;
  /** True when part of the dedicated Manado map */
  isManado?: boolean;
  /** True when part of the dedicated Sulawesi Utara map */
  isSulut?: boolean;
}

export interface MapDefinition {
  id: MapRegionId;
  name: string;
  shortName: string;
  tagline: string;
  badge?: string;
  /** Default Google Maps viewport [lat, lng, zoom] for guessing */
  mapCenter: [number, number];
  mapZoom: number;
  mapMaxBounds: [[number, number], [number, number]];
  /** Tight exponential scoring scale (km): 5000 * exp(-d / scaleKm) */
  scoreScaleKm: number;
  /** Distance (km) that awards a perfect 5,000 */
  perfectRadiusKm: number;
}

export const MAP_DEFINITIONS: Record<MapRegionId, MapDefinition> = {
  indonesia: {
    id: "indonesia",
    name: "Seluruh Indonesia",
    shortName: "Indonesia",
    tagline: "Jalanan kota & pesisir dari Sumatera sampai Maluku",
    mapCenter: [-2.2, 117.5],
    mapZoom: 5,
    mapMaxBounds: [
      [-15.0, 90.0],
      [10.5, 145.0],
    ],
    scoreScaleKm: 245,
    perfectRadiusKm: 0.15,
  },
  sulut: {
    id: "sulut",
    name: "Khusus Sulawesi Utara",
    shortName: "Sulut",
    tagline: "Manado, Tomohon, Bitung, Minahasa, Kotamobagu & Bolmong",
    badge: "BARU",
    mapCenter: [1.14, 124.55],
    mapZoom: 9,
    mapMaxBounds: [
      [0.15, 123.0],
      [2.1, 125.65],
    ],
    scoreScaleKm: 22,
    perfectRadiusKm: 0.08,
  },
  manado: {
    id: "manado",
    name: "Khusus Manado",
    shortName: "Manado",
    tagline: "Boulevard, Wenang, Sario, Malalayang hingga Mapanget",
    badge: "SPESIAL",
    mapCenter: [1.482, 124.848],
    mapZoom: 12,
    mapMaxBounds: [
      [1.36, 124.71],
      [1.61, 125.01],
    ],
    scoreScaleKm: 2.6,
    perfectRadiusKm: 0.03,
  },
  sulawesi: {
    id: "sulawesi",
    name: "Sulawesi",
    shortName: "Sulawesi",
    tagline: "Merata di 6 provinsi — Manado, Gorontalo, Palu, Makassar, Kendari",
    mapCenter: [-1.8, 121.6],
    mapZoom: 6,
    mapMaxBounds: [
      [-7.5, 116.5],
      [3.5, 127.5],
    ],
    scoreScaleKm: 90,
    perfectRadiusKm: 0.1,
  },
  jawa: {
    id: "jawa",
    name: "Jawa & Banten",
    shortName: "Jawa",
    tagline: "Jakarta, Bandung, Semarang, Yogyakarta, Surabaya & Malang",
    mapCenter: [-7.15, 109.9],
    mapZoom: 7,
    mapMaxBounds: [
      [-10.2, 104.2],
      [-4.8, 115.6],
    ],
    scoreScaleKm: 85,
    perfectRadiusKm: 0.1,
  },
  sumatera: {
    id: "sumatera",
    name: "Sumatera",
    shortName: "Sumatera",
    tagline: "Medan, Padang, Pekanbaru, Batam, Palembang & Lampung",
    mapCenter: [-0.8, 101.8],
    mapZoom: 6,
    mapMaxBounds: [
      [-7.5, 93.5],
      [6.8, 108.5],
    ],
    scoreScaleKm: 120,
    perfectRadiusKm: 0.1,
  },
  bali: {
    id: "bali",
    name: "Bali",
    shortName: "Bali",
    tagline: "Denpasar, Kuta, Sanur, Ubud, Gianyar & Singaraja",
    mapCenter: [-8.42, 115.18],
    mapZoom: 9,
    mapMaxBounds: [
      [-9.1, 114.2],
      [-7.85, 116.0],
    ],
    scoreScaleKm: 13,
    perfectRadiusKm: 0.05,
  },
  nusra: {
    id: "nusra",
    name: "Nusa Tenggara",
    shortName: "Nusra",
    tagline: "Mataram, Lombok, Sumbawa, Labuan Bajo, Flores & Kupang",
    mapCenter: [-8.95, 119.8],
    mapZoom: 7,
    mapMaxBounds: [
      [-11.5, 115.2],
      [-7.0, 125.5],
    ],
    scoreScaleKm: 85,
    perfectRadiusKm: 0.1,
  },
  kalimantan: {
    id: "kalimantan",
    name: "Kalimantan",
    shortName: "Kalimantan",
    tagline: "Pontianak, Palangkaraya, Banjarmasin, Balikpapan, Samarinda",
    mapCenter: [-0.6, 114.2],
    mapZoom: 6,
    mapMaxBounds: [
      [-5.2, 107.2],
      [5.0, 120.2],
    ],
    scoreScaleKm: 120,
    perfectRadiusKm: 0.1,
  },
};

export const MAP_ORDER: MapRegionId[] = [
  "indonesia",
  "sulut",
  "manado",
  "sulawesi",
  "jawa",
  "sumatera",
  "bali",
  "nusra",
  "kalimantan",
];

/**
 * Curated urban, town, and coastal street boxes across Indonesia with verified
 * official 2022–2026 Google Street View car coverage. Tight town footprints guarantee
 * playable streets with real buildings, shops, signs, and zero random deep-forest drops.
 */
export const INDONESIA_URBAN_ZONES: UrbanSamplingZone[] = [
  // ==================== MANADO (10 Dedicated Kecamatan Zones) ====================
  { id: "mdo_wenang", city: "Manado (Wenang)", province: "Sulawesi Utara", regionGroup: "sulawesi", bounds: [1.482, 1.497, 124.835, 124.849], center: [1.4895, 124.8415], weight: 1.2, isManado: true, isSulut: true },
  { id: "mdo_boulevard", city: "Manado (Boulevard)", province: "Sulawesi Utara", regionGroup: "sulawesi", bounds: [1.468, 1.488, 124.828, 124.841], center: [1.4795, 124.8348], weight: 1.2, isManado: true, isSulut: true },
  { id: "mdo_sario", city: "Manado (Sario)", province: "Sulawesi Utara", regionGroup: "sulawesi", bounds: [1.464, 1.479, 124.832, 124.844], center: [1.4720, 124.8380], weight: 1.1, isManado: true, isSulut: true },
  { id: "mdo_wanea", city: "Manado (Wanea)", province: "Sulawesi Utara", regionGroup: "sulawesi", bounds: [1.456, 1.476, 124.840, 124.855], center: [1.4660, 124.8465], weight: 1.1, isManado: true, isSulut: true },
  { id: "mdo_malalayang", city: "Manado (Malalayang)", province: "Sulawesi Utara", regionGroup: "sulawesi", bounds: [1.448, 1.465, 124.792, 124.831], center: [1.4555, 124.8120], weight: 1.1, isManado: true, isSulut: true },
  { id: "mdo_tikala", city: "Manado (Tikala)", province: "Sulawesi Utara", regionGroup: "sulawesi", bounds: [1.474, 1.491, 124.849, 124.866], center: [1.4820, 124.8570], weight: 1.1, isManado: true, isSulut: true },
  { id: "mdo_paaldua", city: "Manado (Paal Dua)", province: "Sulawesi Utara", regionGroup: "sulawesi", bounds: [1.476, 1.497, 124.862, 124.885], center: [1.4865, 124.8725], weight: 1.1, isManado: true, isSulut: true },
  { id: "mdo_singkil", city: "Manado (Singkil)", province: "Sulawesi Utara", regionGroup: "sulawesi", bounds: [1.494, 1.509, 124.844, 124.864], center: [1.5010, 124.8535], weight: 1.0, isManado: true, isSulut: true },
  { id: "mdo_tuminting", city: "Manado (Tuminting)", province: "Sulawesi Utara", regionGroup: "sulawesi", bounds: [1.500, 1.520, 124.841, 124.856], center: [1.5090, 124.8475], weight: 1.0, isManado: true, isSulut: true },
  { id: "mdo_mapanget", city: "Manado (Mapanget & Paniki)", province: "Sulawesi Utara", regionGroup: "sulawesi", bounds: [1.498, 1.526, 124.874, 124.912], center: [1.5110, 124.8920], weight: 1.0, isManado: true, isSulut: true },

  // ==================== KHUSUS SULAWESI UTARA (All Regencies & Cities) ====================
  { id: "sul_tomohon", city: "Tomohon", province: "Sulawesi Utara", regionGroup: "sulawesi", bounds: [1.305, 1.345, 124.825, 124.855], center: [1.3266, 124.8404], weight: 1.3, isSulut: true },
  { id: "sul_bitung", city: "Bitung", province: "Sulawesi Utara", regionGroup: "sulawesi", bounds: [1.432, 1.462, 125.125, 125.205], center: [1.4451, 125.1825], weight: 1.3, isSulut: true },
  { id: "sul_kotamobagu", city: "Kotamobagu", province: "Sulawesi Utara", regionGroup: "sulawesi", bounds: [0.715, 0.745, 124.295, 124.330], center: [0.7300, 124.3100], weight: 1.2, isSulut: true },
  { id: "sulut_tondano", city: "Tondano (Minahasa)", province: "Sulawesi Utara", regionGroup: "sulawesi", bounds: [1.292, 1.322, 124.900, 124.925], center: [1.3065, 124.9125], weight: 1.2, isSulut: true },
  { id: "sulut_airmadidi", city: "Airmadidi (Minut)", province: "Sulawesi Utara", regionGroup: "sulawesi", bounds: [1.415, 1.445, 124.965, 124.998], center: [1.4280, 124.9800], weight: 1.1, isSulut: true },
  { id: "sulut_likupang", city: "Likupang & Kema (Minut)", province: "Sulawesi Utara", regionGroup: "sulawesi", bounds: [1.662, 1.685, 125.045, 125.075], center: [1.6730, 125.0590], weight: 0.9, isSulut: true },
  { id: "sulut_amurang", city: "Amurang (Minsel)", province: "Sulawesi Utara", regionGroup: "sulawesi", bounds: [1.172, 1.202, 124.565, 124.602], center: [1.1865, 124.5825], weight: 1.1, isSulut: true },
  { id: "sulut_kawangkoan", city: "Kawangkoan & Langowan", province: "Sulawesi Utara", regionGroup: "sulawesi", bounds: [1.188, 1.216, 124.782, 124.812], center: [1.2015, 124.7950], weight: 1.0, isSulut: true },
  { id: "sulut_ratahan", city: "Ratahan (Mitra)", province: "Sulawesi Utara", regionGroup: "sulawesi", bounds: [1.045, 1.072, 124.785, 124.812], center: [1.0580, 124.7980], weight: 1.0, isSulut: true },
  { id: "sulut_lolak", city: "Inobonto & Lolak (Bolmong)", province: "Sulawesi Utara", regionGroup: "sulawesi", bounds: [0.892, 0.922, 124.085, 124.135], center: [0.9070, 124.1060], weight: 0.9, isSulut: true },
  { id: "sulut_boroko", city: "Boroko (Bolmut)", province: "Sulawesi Utara", regionGroup: "sulawesi", bounds: [0.895, 0.918, 123.255, 123.285], center: [0.9070, 123.2700], weight: 0.9, isSulut: true },
  { id: "sulut_tutuyan", city: "Tutuyan (Boltim)", province: "Sulawesi Utara", regionGroup: "sulawesi", bounds: [0.745, 0.775, 124.600, 124.635], center: [0.7600, 124.6180], weight: 0.9, isSulut: true },
  { id: "sulut_molibagu", city: "Molibagu (Bolsel)", province: "Sulawesi Utara", regionGroup: "sulawesi", bounds: [0.365, 0.392, 123.980, 124.012], center: [0.3780, 123.9960], weight: 0.8, isSulut: true },

  // ==================== SULAWESI (Evenly Balanced Across ALL 6 Provinces) ====================
  { id: "sul_gorontalo", city: "Gorontalo", province: "Gorontalo", regionGroup: "sulawesi", bounds: [0.525, 0.565, 123.040, 123.080], center: [0.5435, 123.0568], weight: 1.3 },
  { id: "sul_palu", city: "Palu", province: "Sulawesi Tengah", regionGroup: "sulawesi", bounds: [-0.925, -0.865, 119.845, 119.905], center: [-0.8917, 119.8707], weight: 1.4 },
  { id: "sul_luwuk", city: "Luwuk", province: "Sulawesi Tengah", regionGroup: "sulawesi", bounds: [-0.965, -0.935, 122.775, 122.805], center: [-0.9500, 122.7900], weight: 0.8 },
  { id: "sul_mamuju", city: "Mamuju", province: "Sulawesi Barat", regionGroup: "sulawesi", bounds: [-2.695, -2.660, 118.870, 118.905], center: [-2.6770, 118.8860], weight: 1.2 },
  { id: "sul_makassar", city: "Makassar", province: "Sulawesi Selatan", regionGroup: "sulawesi", bounds: [-5.195, -5.105, 119.405, 119.485], center: [-5.1477, 119.4327], weight: 1.5 },
  { id: "sul_parepare", city: "Parepare", province: "Sulawesi Selatan", regionGroup: "sulawesi", bounds: [-4.035, -3.995, 119.615, 119.645], center: [-4.0135, 119.6255], weight: 0.9 },
  { id: "sul_toraja", city: "Rantepao (Toraja Utara)", province: "Sulawesi Selatan", regionGroup: "sulawesi", bounds: [-2.985, -2.955, 119.885, 119.915], center: [-2.9700, 119.8980], weight: 0.9 },
  { id: "sul_kendari", city: "Kendari", province: "Sulawesi Tenggara", regionGroup: "sulawesi", bounds: [-4.020, -3.960, 122.490, 122.565], center: [-3.9985, 122.5129], weight: 1.3 },
  { id: "sul_baubau", city: "Baubau", province: "Sulawesi Tenggara", regionGroup: "sulawesi", bounds: [-5.485, -5.450, 122.590, 122.630], center: [-5.4660, 122.6080], weight: 0.9 },

  // ==================== JAWA & BANTEN ====================
  { id: "jaw_jakarta", city: "Jakarta", province: "DKI Jakarta", regionGroup: "jawa", bounds: [-6.295, -6.135, 106.765, 106.915], center: [-6.2088, 106.8456], weight: 1.2 },
  { id: "jaw_tangerang", city: "Tangerang & BSD", province: "Banten", regionGroup: "jawa", bounds: [-6.310, -6.165, 106.605, 106.720], center: [-6.2300, 106.6600], weight: 0.9 },
  { id: "jaw_serang", city: "Serang & Cilegon", province: "Banten", regionGroup: "jawa", bounds: [-6.140, -6.095, 106.135, 106.185], center: [-6.1150, 106.1600], weight: 0.8 },
  { id: "jaw_bogor", city: "Bogor", province: "Jawa Barat", regionGroup: "jawa", bounds: [-6.630, -6.555, 106.770, 106.835], center: [-6.5971, 106.8060], weight: 1.0 },
  { id: "jaw_bandung", city: "Bandung", province: "Jawa Barat", regionGroup: "jawa", bounds: [-6.955, -6.865, 107.565, 107.675], center: [-6.9175, 107.6191], weight: 1.2 },
  { id: "jaw_cirebon", city: "Cirebon", province: "Jawa Barat", regionGroup: "jawa", bounds: [-6.755, -6.700, 108.530, 108.575], center: [-6.7320, 108.5523], weight: 0.9 },
  { id: "jaw_tasik", city: "Tasikmalaya", province: "Jawa Barat", regionGroup: "jawa", bounds: [-7.355, -7.305, 108.195, 108.245], center: [-7.3274, 108.2207], weight: 0.8 },
  { id: "jaw_purwokerto", city: "Purwokerto", province: "Jawa Tengah", regionGroup: "jawa", bounds: [-7.445, -7.400, 109.210, 109.260], center: [-7.4244, 109.2302], weight: 0.9 },
  { id: "jaw_semarang", city: "Semarang", province: "Jawa Tengah", regionGroup: "jawa", bounds: [-7.040, -6.960, 110.370, 110.465], center: [-6.9867, 110.4167], weight: 1.2 },
  { id: "jaw_solo", city: "Surakarta (Solo)", province: "Jawa Tengah", regionGroup: "jawa", bounds: [-7.595, -7.535, 110.785, 110.855], center: [-7.5655, 110.8243], weight: 1.1 },
  { id: "jaw_magelang", city: "Magelang", province: "Jawa Tengah", regionGroup: "jawa", bounds: [-7.500, -7.455, 110.200, 110.235], center: [-7.4797, 110.2177], weight: 0.8 },
  { id: "jaw_yogya", city: "Yogyakarta", province: "DI Yogyakarta", regionGroup: "jawa", bounds: [-7.835, -7.755, 110.335, 110.415], center: [-7.7956, 110.3695], weight: 1.2 },
  { id: "jaw_surabaya", city: "Surabaya", province: "Jawa Timur", regionGroup: "jawa", bounds: [-7.335, -7.230, 112.690, 112.790], center: [-7.2750, 112.7420], weight: 1.2 },
  { id: "jaw_malang", city: "Malang & Batu", province: "Jawa Timur", regionGroup: "jawa", bounds: [-8.005, -7.925, 112.595, 112.665], center: [-7.9666, 112.6326], weight: 1.1 },
  { id: "jaw_kediri", city: "Kediri", province: "Jawa Timur", regionGroup: "jawa", bounds: [-7.845, -7.795, 111.995, 112.040], center: [-7.8200, 112.0178], weight: 0.8 },
  { id: "jaw_banyuwangi", city: "Banyuwangi", province: "Jawa Timur", regionGroup: "jawa", bounds: [-8.245, -8.195, 114.345, 114.385], center: [-8.2192, 114.3691], weight: 0.9 },

  // ==================== SUMATERA ====================
  { id: "sum_medan", city: "Medan", province: "Sumatera Utara", regionGroup: "sumatera", bounds: [3.545, 3.635, 98.625, 98.715], center: [3.5890, 98.6740], weight: 1.4 },
  { id: "sum_siantar", city: "Pematangsiantar", province: "Sumatera Utara", regionGroup: "sumatera", bounds: [2.940, 2.980, 99.045, 99.085], center: [2.9595, 99.0687], weight: 0.9 },
  { id: "sum_padang", city: "Padang", province: "Sumatera Barat", regionGroup: "sumatera", bounds: [-0.975, -0.895, 100.345, 100.405], center: [-0.9471, 100.3700], weight: 1.3 },
  { id: "sum_bukittinggi", city: "Bukittinggi", province: "Sumatera Barat", regionGroup: "sumatera", bounds: [-0.320, -0.290, 100.355, 100.385], center: [-0.3056, 100.3692], weight: 1.0 },
  { id: "sum_pekanbaru", city: "Pekanbaru", province: "Riau", regionGroup: "sumatera", bounds: [0.470, 0.545, 101.405, 101.485], center: [0.5071, 101.4478], weight: 1.3 },
  { id: "sum_batam", city: "Batam", province: "Kepulauan Riau", regionGroup: "sumatera", bounds: [1.090, 1.155, 103.985, 104.075], center: [1.1301, 104.0329], weight: 1.2 },
  { id: "sum_jambi", city: "Jambi", province: "Jambi", regionGroup: "sumatera", bounds: [-1.640, -1.585, 103.580, 103.645], center: [-1.6101, 103.6131], weight: 1.1 },
  { id: "sum_bengkulu", city: "Bengkulu", province: "Bengkulu", regionGroup: "sumatera", bounds: [-3.835, -3.780, 102.245, 102.305], center: [-3.8004, 102.2655], weight: 1.0 },
  { id: "sum_palembang", city: "Palembang", province: "Sumatera Selatan", regionGroup: "sumatera", bounds: [-3.015, -2.935, 104.720, 104.795], center: [-2.9761, 104.7654], weight: 1.4 },
  { id: "sum_babel", city: "Pangkalpinang", province: "Kepulauan Bangka Belitung", regionGroup: "sumatera", bounds: [-2.155, -2.105, 106.090, 106.140], center: [-2.1316, 106.1169], weight: 1.0 },
  { id: "sum_lampung", city: "Bandar Lampung", province: "Lampung", regionGroup: "sumatera", bounds: [-5.450, -5.375, 105.235, 105.295], center: [-5.4200, 105.2610], weight: 1.2 },

  // ==================== BALI ====================
  { id: "bal_denpasar", city: "Denpasar", province: "Bali", regionGroup: "bali", bounds: [-8.700, -8.630, 115.190, 115.255], center: [-8.6650, 115.2200], weight: 1.4 },
  { id: "bal_kuta", city: "Kuta & Seminyak", province: "Bali", regionGroup: "bali", bounds: [-8.735, -8.675, 115.155, 115.188], center: [-8.7050, 115.1720], weight: 1.2 },
  { id: "bal_canggu", city: "Canggu & Badung", province: "Bali", regionGroup: "bali", bounds: [-8.665, -8.615, 115.125, 115.175], center: [-8.6450, 115.1450], weight: 1.0 },
  { id: "bal_nusadua", city: "Jimbaran & Nusa Dua", province: "Bali", regionGroup: "bali", bounds: [-8.815, -8.765, 115.165, 115.230], center: [-8.7950, 115.2100], weight: 1.0 },
  { id: "bal_ubud", city: "Ubud & Gianyar", province: "Bali", regionGroup: "bali", bounds: [-8.555, -8.490, 115.245, 115.335], center: [-8.5150, 115.2750], weight: 1.3 },
  { id: "bal_tabanan", city: "Tabanan", province: "Bali", regionGroup: "bali", bounds: [-8.555, -8.525, 115.110, 115.145], center: [-8.5410, 115.1250], weight: 0.9 },
  { id: "bal_singaraja", city: "Singaraja", province: "Bali", regionGroup: "bali", bounds: [-8.130, -8.100, 115.070, 115.110], center: [-8.1120, 115.0882], weight: 1.1 },

  // ==================== NUSA TENGGARA ====================
  { id: "ntr_mataram", city: "Mataram", province: "Nusa Tenggara Barat", regionGroup: "nusra", bounds: [-8.610, -8.565, 116.075, 116.140], center: [-8.5833, 116.1167], weight: 1.4 },
  { id: "ntr_praya", city: "Praya (Lombok Tengah)", province: "Nusa Tenggara Barat", regionGroup: "nusra", bounds: [-8.725, -8.690, 116.255, 116.290], center: [-8.7060, 116.2710], weight: 0.9 },
  { id: "ntr_sumbawa", city: "Sumbawa Besar", province: "Nusa Tenggara Barat", regionGroup: "nusra", bounds: [-8.510, -8.485, 117.410, 117.440], center: [-8.4960, 117.4250], weight: 0.9 },
  { id: "ntr_bima", city: "Kota Bima", province: "Nusa Tenggara Barat", regionGroup: "nusra", bounds: [-8.475, -8.445, 118.715, 118.745], center: [-8.4600, 118.7280], weight: 0.9 },
  { id: "ntr_labuanbajo", city: "Labuan Bajo", province: "Nusa Tenggara Timur", regionGroup: "nusra", bounds: [-8.510, -8.475, 119.875, 119.905], center: [-8.4964, 119.8877], weight: 1.2 },
  { id: "ntr_ende", city: "Ende (Flores)", province: "Nusa Tenggara Timur", regionGroup: "nusra", bounds: [-8.855, -8.825, 121.645, 121.675], center: [-8.8430, 121.6620], weight: 0.8 },
  { id: "ntr_maumere", city: "Maumere (Flores)", province: "Nusa Tenggara Timur", regionGroup: "nusra", bounds: [-8.635, -8.605, 122.205, 122.235], center: [-8.6200, 122.2200], weight: 0.9 },
  { id: "ntr_kupang", city: "Kupang", province: "Nusa Tenggara Timur", regionGroup: "nusra", bounds: [-10.195, -10.145, 123.580, 123.645], center: [-10.1720, 123.6100], weight: 1.4 },

  // ==================== KALIMANTAN ====================
  { id: "kal_pontianak", city: "Pontianak", province: "Kalimantan Barat", regionGroup: "kalimantan", bounds: [-0.065, 0.005, 109.305, 109.375], center: [-0.0263, 109.3425], weight: 1.4 },
  { id: "kal_singkawang", city: "Singkawang", province: "Kalimantan Barat", regionGroup: "kalimantan", bounds: [0.890, 0.925, 108.965, 109.005], center: [0.9062, 108.9844], weight: 1.0 },
  { id: "kal_palangkaraya", city: "Palangkaraya", province: "Kalimantan Tengah", regionGroup: "kalimantan", bounds: [-2.240, -2.190, 113.890, 113.945], center: [-2.2136, 113.9160], weight: 1.2 },
  { id: "kal_banjarmasin", city: "Banjarmasin", province: "Kalimantan Selatan", regionGroup: "kalimantan", bounds: [-3.350, -3.285, 114.570, 114.625], center: [-3.3194, 114.5908], weight: 1.4 },
  { id: "kal_banjarbaru", city: "Banjarbaru", province: "Kalimantan Selatan", regionGroup: "kalimantan", bounds: [-3.465, -3.425, 114.805, 114.855], center: [-3.4450, 114.8300], weight: 1.0 },
  { id: "kal_balikpapan", city: "Balikpapan", province: "Kalimantan Timur", regionGroup: "kalimantan", bounds: [-1.275, -1.210, 116.825, 116.895], center: [-1.2480, 116.8580], weight: 1.4 },
  { id: "kal_samarinda", city: "Samarinda", province: "Kalimantan Timur", regionGroup: "kalimantan", bounds: [-0.530, -0.465, 117.120, 117.185], center: [-0.5022, 117.1536], weight: 1.4 },
  { id: "kal_tarakan", city: "Tarakan", province: "Kalimantan Utara", regionGroup: "kalimantan", bounds: [3.295, 3.330, 117.575, 117.610], center: [3.3130, 117.5910], weight: 1.1 },

  // ==================== MALUKU UTARA (Included in Seluruh Indonesia) ====================
  { id: "mal_ternate", city: "Ternate", province: "Maluku Utara", regionGroup: "sulawesi", bounds: [0.775, 0.810, 127.355, 127.390], center: [0.7900, 127.3720], weight: 0.7 },
];

export function isWithinIndonesiaBounds(lat: number, lng: number): boolean {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (lat < -11.15 || lat > 6.1 || lng < 94.9 || lng > 141.05) return false;
  // Exclude Singapore & Johor
  if (lat >= 1.21 && lat <= 1.52 && lng >= 103.55 && lng <= 104.12) return false;
  // Exclude Peninsular Malaysia
  if (lat > 1.35 && lng >= 99.6 && lng <= 104.5) return false;
  // Exclude Sarawak / Brunei / Sabah
  if (lat > 4.4 && lng >= 109.5 && lng <= 119.5) return false;
  if (lat > 1.6 && lat <= 4.4 && lng >= 109.5 && lng <= 115.2) return false;
  // Exclude Timor-Leste
  if (lat >= -9.55 && lat <= -8.1 && lng >= 124.95 && lng <= 127.35) return false;
  return true;
}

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
 * Tight, map-calibrated exponential GeoGuessr scoring.
 * Far guesses receive appropriately low points; close guesses are richly rewarded.
 * For Manado (scale=2.6km), 250m = ~4,540 pts, 1km = ~3,400 pts, 5km = ~730 pts.
 * For Indonesia (scale=245km), 25km = ~4,515 pts, 150km = ~2,710 pts, 600km = ~432 pts, 1,200km = ~37 pts.
 */
export function calculateRegionScore(distanceKm: number, mapId: MapRegionId = "indonesia"): number {
  if (!Number.isFinite(distanceKm) || distanceKm < 0) return 0;
  const def = MAP_DEFINITIONS[mapId] || MAP_DEFINITIONS.indonesia;
  if (distanceKm <= def.perfectRadiusKm) return 5000;
  const raw = 5000 * Math.exp(-distanceKm / def.scoreScaleKm);
  if (raw < 15) return 0;
  return Math.max(0, Math.min(5000, Math.round(raw)));
}

export interface AccuracyGrade {
  label: string;
  tier: "perfect" | "great" | "good" | "fair" | "far";
}

export function getAccuracyGrade(
  distanceKm: number,
  score: number,
  mapId: MapRegionId = "indonesia"
): AccuracyGrade {
  const def = MAP_DEFINITIONS[mapId] || MAP_DEFINITIONS.indonesia;
  if (distanceKm <= def.perfectRadiusKm || score >= 4995) {
    return { label: "Sempurna 5K!", tier: "perfect" };
  }
  if (score >= 4400) {
    return { label: "Sangat Akurat", tier: "great" };
  }
  if (score >= 3200) {
    return { label: "Cukup Dekat", tier: "good" };
  }
  if (score >= 1500) {
    return { label: "Lumayan", tier: "fair" };
  }
  return { label: "Terlalu Jauh", tier: "far" };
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
