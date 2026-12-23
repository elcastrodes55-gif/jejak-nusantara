export type VoxelCharacterId = "peks" | "kabasaran" | "pala";

export type AvatarEyewear = "none" | "shades" | "round" | "visor";

export interface AvatarConfig {
  character: VoxelCharacterId;
  skin: string;
  outfit: string;
  accent: string;
  eyewear: AvatarEyewear;
  pose: 0 | 1 | 2;
}

export interface CharacterMeta {
  id: VoxelCharacterId;
  name: string;
  badge: string;
  tagline: string;
  defaultSkin: string;
  defaultOutfit: string;
  defaultAccent: string;
  anims: [string, string, string];
}

export const CHARACTER_CATALOG: Record<VoxelCharacterId, CharacterMeta> = {
  peks: {
    id: "peks",
    name: "Peks",
    badge: "Tongkrongan Sulut",
    tagline: "Rambut jabrik, kaus gelap sobek, skinny jeans belel, sneakers & katana voxel.",
    defaultSkin: "#E0AA7B",
    defaultOutfit: "#1F2229",
    defaultAccent: "#DC2626",
    anims: ["Santai Tongkrongan", "Pamer Katana", "Gaya Tantang"],
  },
  kabasaran: {
    id: "kabasaran",
    name: "Kabasaran",
    badge: "Prajurit Adat Minahasa",
    tagline: "Tenun merah-emas, 9 bulu ayam fisika dinamis, kalung taring, santi & kelung.",
    defaultSkin: "#C98A5B",
    defaultOutfit: "#B91C1C",
    defaultAccent: "#F59E0B",
    anims: ["Siaga Perang", "Tari Cakalele", "Pekik Adat"],
  },
  pala: {
    id: "pala",
    name: "Pala",
    badge: "Kepala Lingkungan",
    tagline: "Kumis tebal, polo navy + pulpen di saku, sandal bapak & clipboard data warga.",
    defaultSkin: "#D99E70",
    defaultOutfit: "#1B2E4B",
    defaultAccent: "#2563EB",
    anims: ["Cek Data Warga", "Catat & Tunjuk", "Sapa Ramah"],
  },
};

export const CHARACTER_LIST: VoxelCharacterId[] = ["peks", "kabasaran", "pala"];

export const DEFAULT_AVATAR: AvatarConfig = {
  character: "peks",
  skin: "#E0AA7B",
  outfit: "#1F2229",
  accent: "#DC2626",
  eyewear: "none",
  pose: 0,
};

export const AVATAR_SKIN_TONES = [
  { id: "porcelain", label: "Cerah", hex: "#F5D0B5" },
  { id: "warm", label: "Kuning Langsat", hex: "#E0AA7B" },
  { id: "tan", label: "Sawo Matang", hex: "#D99E70" },
  { id: "golden", label: "Eksotis", hex: "#C98A5B" },
  { id: "deep", label: "Gelap", hex: "#9E633C" },
];

export const AVATAR_OUTFIT_COLORS = [
  { id: "charcoal", label: "Arang", hex: "#1F2229" },
  { id: "crimson", label: "Merah Adat", hex: "#B91C1C" },
  { id: "navy", label: "Polo Navy", hex: "#1B2E4B" },
  { id: "emerald", label: "Zamrud", hex: "#0F766E" },
  { id: "cobalt", label: "Biru Ozon", hex: "#1D4ED8" },
  { id: "amber", label: "Kuning Emas", hex: "#B45309" },
  { id: "purple", label: "Ungu Malam", hex: "#5B21B6" },
  { id: "olive", label: "Rimbo", hex: "#3F6212" },
];

export const AVATAR_ACCENT_COLORS = [
  { id: "red", label: "Merah", hex: "#DC2626" },
  { id: "gold", label: "Emas", hex: "#F59E0B" },
  { id: "cyan", label: "Ozon", hex: "#38BDF8" },
  { id: "emerald", label: "Hijau", hex: "#10B981" },
  { id: "royal", label: "Biru", hex: "#2563EB" },
  { id: "white", label: "Putih", hex: "#F8FAFC" },
];

export const AVATAR_EYEWEAR: { id: AvatarEyewear; label: string }[] = [
  { id: "none", label: "Polos" },
  { id: "shades", label: "Kacamata Hitam" },
  { id: "round", label: "Kacamata Bulat" },
  { id: "visor", label: "Visor Cyber" },
];

export function sanitizeAvatar(raw: unknown): AvatarConfig {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_AVATAR };
  const obj = raw as Record<string, unknown>;
  const charId: VoxelCharacterId =
    obj.character === "peks" || obj.character === "kabasaran" || obj.character === "pala"
      ? obj.character
      : "peks";
  const meta = CHARACTER_CATALOG[charId];
  const validEye: AvatarEyewear = AVATAR_EYEWEAR.some((e) => e.id === obj.eyewear)
    ? (obj.eyewear as AvatarEyewear)
    : "none";
  const poseNum = Number(obj.pose);
  const validPose: 0 | 1 | 2 = poseNum === 1 ? 1 : poseNum === 2 ? 2 : 0;
  const hex = (v: unknown, fallback: string) =>
    typeof v === "string" && /^#[0-9A-Fa-f]{6}$/.test(v) ? v : fallback;

  return {
    character: charId,
    skin: hex(obj.skin, meta.defaultSkin),
    outfit: hex(obj.outfit, meta.defaultOutfit),
    accent: hex(obj.accent, meta.defaultAccent),
    eyewear: validEye,
    pose: validPose,
  };
}

export function randomAvatar(): AvatarConfig {
  const pick = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];
  const character = pick(CHARACTER_LIST);
  const meta = CHARACTER_CATALOG[character];
  return {
    character,
    skin: pick(AVATAR_SKIN_TONES).hex,
    outfit: Math.random() > 0.4 ? meta.defaultOutfit : pick(AVATAR_OUTFIT_COLORS).hex,
    accent: Math.random() > 0.4 ? meta.defaultAccent : pick(AVATAR_ACCENT_COLORS).hex,
    eyewear: pick(AVATAR_EYEWEAR).id,
    pose: pick([0, 1, 2] as const),
  };
}

export function getPlayerRankFromXp(xp: number): {
  level: number;
  title: string;
  progress: number;
  nextXp: number;
} {
  const safeXp = Math.max(0, Math.floor(xp || 0));
  const level = Math.floor(Math.sqrt(safeXp / 90)) + 1;
  const currThreshold = (level - 1) * (level - 1) * 90;
  const nextThreshold = level * level * 90;
  const progress = Math.min(
    1,
    Math.max(0, (safeXp - currThreshold) / Math.max(1, nextThreshold - currThreshold))
  );

  let title = "Turis Baru";
  if (level >= 15) title = "Legenda Nusantara";
  else if (level >= 11) title = "Master Kompas";
  else if (level >= 8) title = "Navigator Handal";
  else if (level >= 5) title = "Penjelajah Kota";
  else if (level >= 3) title = "Backpacker";

  return { level, title, progress, nextXp: nextThreshold };
}

export interface PlayerProfile {
  id: string;
  username: string;
  avatar: AvatarConfig;
  bestScore: number;
  totalGames: number;
  totalPoints: number;
  duelWins: number;
  duelLosses: number;
  duelRating: number;
  xp: number;
  createdAt?: string;
}
