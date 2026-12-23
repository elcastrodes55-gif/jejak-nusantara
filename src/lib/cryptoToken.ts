import crypto from "crypto";
import type { MapRegionId } from "./regions";

// Stateless AES-256-GCM token sealing so coordinates & location labels never leak in Network DevTools.
const SECRET_SEED =
  process.env.JEJAK_NUSANTARA_SECRET ||
  "jejak-nusantara-archipelago-v2-google-sv-seal";

const KEY = crypto.createHash("sha256").update(SECRET_SEED).digest();

export interface SealedRoundPayload {
  panoId: string;
  lat: number;
  lng: number;
  heading: number;
  pitch: number;
  roll: number;
  mapId: MapRegionId;
  street: string;
  city: string;
  province: string;
  shotYear: string;
  createdAt: number;
}

export interface SealedStepPayload {
  panoId: string;
  lat: number;
  lng: number;
}

export function sealPayload<T extends object>(payload: T): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", KEY, iv);
  const json = Buffer.from(JSON.stringify(payload), "utf8");
  const encrypted = Buffer.concat([cipher.update(json), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString("base64url");
}

export function unsealPayload<T>(token: string): T | null {
  try {
    const raw = Buffer.from(token, "base64url");
    if (raw.length < 29) return null;
    const iv = raw.subarray(0, 12);
    const tag = raw.subarray(12, 28);
    const data = raw.subarray(28);
    const decipher = crypto.createDecipheriv("aes-256-gcm", KEY, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(data), decipher.final()]);
    return JSON.parse(decrypted.toString("utf8")) as T;
  } catch {
    return null;
  }
}
