const FALLBACK_SUPABASE_URL = "https://kbwqnlpigrwkysstmqyk.supabase.co";
const FALLBACK_PUBLISHABLE_KEY =
  "sb_publishable_uoQbsPKn8d7EcBPK3XG0yg_TKgmOmm3";

function getSupabaseConfig() {
  const url = (
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    FALLBACK_SUPABASE_URL
  ).replace(/\/+$/, "");

  const apiKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    FALLBACK_PUBLISHABLE_KEY;

  return { url, apiKey };
}

export class SupabaseRpcError extends Error {
  code: string;
  status: number;
  constructor(message: string, code = "RPC_ERROR", status = 400) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export async function callSupabaseRpc<T>(
  fnName: string,
  params: Record<string, unknown> = {}
): Promise<T> {
  const { url, apiKey } = getSupabaseConfig();
  const endpoint = `${url}/rest/v1/rpc/${fnName}`;

  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: apiKey,
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(params),
    cache: "no-store",
  });

  const text = await res.text();
  let parsed: unknown = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = text;
  }

  if (!res.ok) {
    const errObj =
      parsed && typeof parsed === "object"
        ? (parsed as Record<string, unknown>)
        : {};
    const msg =
      typeof errObj.message === "string"
        ? errObj.message
        : typeof parsed === "string" && parsed
        ? parsed
        : `RPC ${fnName} failed (${res.status})`;
    const code =
      typeof errObj.code === "string" ? errObj.code : `HTTP_${res.status}`;
    throw new SupabaseRpcError(msg, code, res.status);
  }

  return parsed as T;
}

export function mapAuthErrorToIndonesian(err: unknown): {
  message: string;
  status: number;
} {
  const msg = err instanceof Error ? err.message : String(err || "");
  if (msg.includes("USERNAME_LENGTH")) {
    return { message: "Username harus 3–18 karakter.", status: 400 };
  }
  if (msg.includes("USERNAME_INVALID")) {
    return {
      message: "Username hanya boleh huruf, angka, garis bawah (_), atau strip (-).",
      status: 400,
    };
  }
  if (msg.includes("PASSWORD_SHORT")) {
    return { message: "Password minimal 4 karakter.", status: 400 };
  }
  if (msg.includes("USERNAME_TAKEN")) {
    return { message: "Username sudah dipakai pemain lain. Coba nama lain!", status: 409 };
  }
  if (msg.includes("INVALID_CREDENTIALS")) {
    return { message: "Username atau password tidak cocok.", status: 401 };
  }
  if (msg.includes("UNAUTHORIZED")) {
    return { message: "Silakan masuk atau daftar akun dulu untuk melanjutkan.", status: 401 };
  }
  if (msg.includes("ROOM_NOT_FOUND")) {
    return { message: "Kode room tidak ditemukan. Periksa lagi kodenya.", status: 404 };
  }
  if (msg.includes("ROOM_ALREADY_STARTED")) {
    return { message: "Permainan di room ini sudah dimulai.", status: 409 };
  }
  if (msg.includes("ROOM_FULL")) {
    return { message: "Room sudah penuh.", status: 409 };
  }
  return { message: "Terjadi gangguan koneksi server. Coba lagi sebentar.", status: 500 };
}
