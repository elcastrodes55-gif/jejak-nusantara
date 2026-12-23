export type AvatarHat =
  | "explorer"
  | "bucket"
  | "cap"
  | "kopiah"
  | "udeng"
  | "headphones"
  | "none";

export type AvatarEyewear = "none" | "shades" | "round" | "visor";

export type AvatarExpression = "happy" | "wink" | "cool" | "excited";

export interface AvatarConfig {
  skin: string;
  hat: AvatarHat;
  eyewear: AvatarEyewear;
  outfit: string;
  accent: string;
  backpack: string;
  expression: AvatarExpression;
}

export const DEFAULT_AVATAR: AvatarConfig = {
  skin: "#F3C49B",
  hat: "explorer",
  eyewear: "none",
  outfit: "#FF5A36",
  accent: "#FFB800",
  backpack: "#13425B",
  expression: "happy",
};

export const AVATAR_SKIN_TONES = [
  { id: "porcelain", label: "Cerah", hex: "#FBE0C8" },
  { id: "warm", label: "Kuning Langsat", hex: "#F3C49B" },
  { id: "tan", label: "Sawo Matang", hex: "#D69C6F" },
  { id: "golden", label: "Keemasan", hex: "#B87A4B" },
  { id: "deep", label: "Eksotis", hex: "#855233" },
];

export const AVATAR_OUTFIT_COLORS = [
  { id: "coral", label: "Koral", hex: "#FF5A36" },
  { id: "ocean", label: "Samudra", hex: "#0EA5A4" },
  { id: "mango", label: "Mangga", hex: "#F59E0B" },
  { id: "navy", label: "Bahari", hex: "#1E40AF" },
  { id: "emerald", label: "Tropis", hex: "#10B981" },
  { id: "berry", label: "Beri", hex: "#E11D48" },
  { id: "indigo", label: "Senja", hex: "#6366F1" },
  { id: "slate", label: "Batu", hex: "#334155" },
];

export const AVATAR_ACCENT_COLORS = [
  { id: "gold", label: "Emas", hex: "#FFB800" },
  { id: "cream", label: "Krem", hex: "#FFF3D6" },
  { id: "mint", label: "Mint", hex: "#34D399" },
  { id: "coral", label: "Koral", hex: "#FF6B4A" },
  { id: "sky", label: "Langit", hex: "#38BDF8" },
  { id: "navy", label: "Navy", hex: "#13425B" },
];

export const AVATAR_HATS: { id: AvatarHat; label: string }[] = [
  { id: "explorer", label: "Topi Petualang" },
  { id: "bucket", label: "Bucket Hat" },
  { id: "cap", label: "Topi Santai" },
  { id: "kopiah", label: "Peci Nusantara" },
  { id: "udeng", label: "Ikat Kepala" },
  { id: "headphones", label: "Headphone" },
  { id: "none", label: "Tanpa Topi" },
];

export const AVATAR_EYEWEAR: { id: AvatarEyewear; label: string }[] = [
  { id: "none", label: "Polos" },
  { id: "shades", label: "Kacamata Hitam" },
  { id: "round", label: "Kacamata Bulat" },
  { id: "visor", label: "Visor Sport" },
];

export const AVATAR_EXPRESSIONS: { id: AvatarExpression; label: string }[] = [
  { id: "happy", label: "Ceria" },
  { id: "excited", label: "Antusias" },
  { id: "wink", label: "Kedip" },
  { id: "cool", label: "Santai" },
];

export const AVATAR_PRESETS: { name: string; config: AvatarConfig }[] = [
  {
    name: "Petualang Koral",
    config: {
      skin: "#F3C49B",
      hat: "explorer",
      eyewear: "none",
      outfit: "#FF5A36",
      accent: "#FFB800",
      backpack: "#13425B",
      expression: "happy",
    },
  },
  {
    name: "Anak Pantai Manado",
    config: {
      skin: "#D69C6F",
      hat: "bucket",
      eyewear: "shades",
      outfit: "#0EA5A4",
      accent: "#FFB800",
      backpack: "#FF5A36",
      expression: "cool",
    },
  },
  {
    name: "Penjelajah Nusantara",
    config: {
      skin: "#D69C6F",
      hat: "kopiah",
      eyewear: "round",
      outfit: "#1E40AF",
      accent: "#FFF3D6",
      backpack: "#F59E0B",
      expression: "happy",
    },
  },
  {
    name: "Pendaki Minahasa",
    config: {
      skin: "#B87A4B",
      hat: "udeng",
      eyewear: "none",
      outfit: "#10B981",
      accent: "#FFB800",
      backpack: "#13425B",
      expression: "excited",
    },
  },
  {
    name: "Streamer Keliling",
    config: {
      skin: "#FBE0C8",
      hat: "headphones",
      eyewear: "visor",
      outfit: "#E11D48",
      accent: "#38BDF8",
      backpack: "#334155",
      expression: "wink",
    },
  },
];

export function sanitizeAvatar(raw: unknown): AvatarConfig {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_AVATAR };
  const obj = raw as Record<string, unknown>;
  const validHat = AVATAR_HATS.some((h) => h.id === obj.hat)
    ? (obj.hat as AvatarHat)
    : DEFAULT_AVATAR.hat;
  const validEye = AVATAR_EYEWEAR.some((e) => e.id === obj.eyewear)
    ? (obj.eyewear as AvatarEyewear)
    : DEFAULT_AVATAR.eyewear;
  const validExp = AVATAR_EXPRESSIONS.some((e) => e.id === obj.expression)
    ? (obj.expression as AvatarExpression)
    : DEFAULT_AVATAR.expression;

  const hex = (v: unknown, fallback: string) =>
    typeof v === "string" && /^#[0-9A-Fa-f]{6}$/.test(v) ? v : fallback;

  return {
    skin: hex(obj.skin, DEFAULT_AVATAR.skin),
    hat: validHat,
    eyewear: validEye,
    outfit: hex(obj.outfit, DEFAULT_AVATAR.outfit),
    accent: hex(obj.accent, DEFAULT_AVATAR.accent),
    backpack: hex(obj.backpack, DEFAULT_AVATAR.backpack),
    expression: validExp,
  };
}

export function randomAvatar(): AvatarConfig {
  const pick = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];
  return {
    skin: pick(AVATAR_SKIN_TONES).hex,
    hat: pick(AVATAR_HATS).id,
    eyewear: pick(AVATAR_EYEWEAR).id,
    outfit: pick(AVATAR_OUTFIT_COLORS).hex,
    accent: pick(AVATAR_ACCENT_COLORS).hex,
    backpack: pick(AVATAR_OUTFIT_COLORS).hex,
    expression: pick(AVATAR_EXPRESSIONS).id,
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
