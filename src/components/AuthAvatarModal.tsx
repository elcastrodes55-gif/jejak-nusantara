"use client";

import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Shuffle, Check, LogOut, Sparkles, UserPlus, LogIn } from "lucide-react";
import Avatar3DStage from "./Avatar3DStage";
import {
  AvatarConfig,
  AVATAR_ACCENT_COLORS,
  AVATAR_EXPRESSIONS,
  AVATAR_EYEWEAR,
  AVATAR_HATS,
  AVATAR_OUTFIT_COLORS,
  AVATAR_PRESETS,
  AVATAR_SKIN_TONES,
  getPlayerRankFromXp,
  PlayerProfile,
  randomAvatar,
} from "@/lib/avatar";
import { audioEngine } from "@/lib/audio";

interface AuthAvatarModalProps {
  open: boolean;
  initialTab?: "auth" | "avatar";
  user: PlayerProfile | null;
  draftAvatar: AvatarConfig;
  onClose: () => void;
  onUserChange: (user: PlayerProfile | null) => void;
  onAvatarDraftChange: (avatar: AvatarConfig) => void;
}

export default function AuthAvatarModal({
  open,
  initialTab = "auth",
  user,
  draftAvatar,
  onClose,
  onUserChange,
  onAvatarDraftChange,
}: AuthAvatarModalProps) {
  const [authMode, setAuthMode] = useState<"register" | "login">("register");
  const [tab, setTab] = useState<"auth" | "avatar">(user ? "avatar" : initialTab);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  React.useEffect(() => {
    if (open) {
      setError(null);
      setSavedNotice(false);
      setTab(user ? "avatar" : initialTab);
    }
  }, [open, user, initialTab]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    audioEngine.playClick();
    setError(null);
    setBusy(true);
    try {
      const endpoint =
        authMode === "register" ? "/api/auth/register" : "/api/auth/login";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: username.trim(),
          password,
          avatar: draftAvatar,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "Gagal memproses akun.");
        return;
      }
      if (data?.user) {
        onUserChange(data.user);
        onAvatarDraftChange(data.user.avatar);
        audioEngine.playReveal(4500);
        onClose();
      }
    } catch {
      setError("Koneksi gagal. Coba lagi sebentar.");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveAvatar = async () => {
    audioEngine.playClick();
    if (!user) {
      // Guest still keeps avatar locally; offer quick account tab
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 1800);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/profile/avatar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ avatar: draftAvatar }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "Gagal menyimpan avatar.");
        return;
      }
      if (data?.user) {
        onUserChange(data.user);
        setSavedNotice(true);
        audioEngine.playPinDrop();
        window.setTimeout(() => setSavedNotice(false), 1800);
      }
    } catch {
      setError("Gagal menghubungi server.");
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    audioEngine.playClick();
    setBusy(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      onUserChange(null);
      setTab("auth");
      setUsername("");
      setPassword("");
    } finally {
      setBusy(false);
    }
  };

  const rank = user ? getPlayerRankFromXp(user.xp) : null;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-[80] flex items-center justify-center bg-[#0E2A3B]/72 p-3 sm:p-5 backdrop-blur-[2px]"
        >
          <motion.div
            initial={{ scale: 0.92, y: 18, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.94, y: 12, opacity: 0 }}
            transition={{ type: "spring", stiffness: 320, damping: 26 }}
            onClick={(e) => e.stopPropagation()}
            className="relative flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border-[3px] border-[#0E2A3B] bg-[#FAF6EE] text-[#0E2A3B] shadow-[0_12px_0_#0E2A3B]"
          >
            {/* Header Bar */}
            <div className="flex items-center justify-between border-b-2 border-[#0E2A3B]/12 bg-[#FFFDF9] px-5 py-3.5">
              <div className="flex items-center gap-2">
                {!user && (
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playClick();
                      setTab("auth");
                    }}
                    className={`rounded-xl px-3.5 py-1.5 text-xs font-extrabold uppercase tracking-wider transition-all cursor-pointer ${
                      tab === "auth"
                        ? "bg-[#FF5A36] text-white border-2 border-[#0E2A3B] shadow-[0_2px_0_#0E2A3B]"
                        : "text-[#4A6475] hover:bg-[#0E2A3B]/5"
                    }`}
                  >
                    Masuk / Daftar
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playClick();
                    setTab("avatar");
                  }}
                  className={`rounded-xl px-3.5 py-1.5 text-xs font-extrabold uppercase tracking-wider transition-all cursor-pointer ${
                    tab === "avatar"
                      ? "bg-[#FFB800] text-[#0E2A3B] border-2 border-[#0E2A3B] shadow-[0_2px_0_#0E2A3B]"
                      : "text-[#4A6475] hover:bg-[#0E2A3B]/5"
                  }`}
                >
                  Avatar 3D {user ? `· ${user.username}` : ""}
                </button>
              </div>

              <div className="flex items-center gap-2">
                {user && (
                  <button
                    type="button"
                    onClick={handleLogout}
                    disabled={busy}
                    className="flex items-center gap-1.5 rounded-xl border-2 border-[#0E2A3B]/20 bg-white px-3 py-1.5 text-xs font-bold text-[#B91C1C] hover:bg-[#FEE2E2] cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Keluar</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playClick();
                    onClose();
                  }}
                  aria-label="Tutup"
                  className="flex h-9 w-9 items-center justify-center rounded-xl border-2 border-[#0E2A3B] bg-white text-[#0E2A3B] shadow-[0_2px_0_#0E2A3B] hover:bg-[#FFE8E0] active:translate-y-[1px] cursor-pointer"
                >
                  <X className="h-4 w-4" strokeWidth={2.6} />
                </button>
              </div>
            </div>

            {/* Body Grid: Left Live 3D Avatar Preview, Right Form or Customizer */}
            <div className="grid flex-1 grid-cols-1 md:grid-cols-[310px_1fr] overflow-y-auto">
              {/* Left 3D Character Stage */}
              <div className="relative flex flex-col items-center justify-between border-b-2 md:border-b-0 md:border-r-2 border-[#0E2A3B]/12 bg-gradient-to-b from-[#DDF4F5] via-[#EDF9F8] to-[#FAF6EE] p-4">
                <div className="flex w-full items-center justify-between">
                  <span className="rounded-lg bg-[#0E2A3B] px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#FFB800]">
                    Karakter 3D
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playPinDrop();
                      onAvatarDraftChange(randomAvatar());
                    }}
                    className="flex items-center gap-1 rounded-lg border-2 border-[#0E2A3B] bg-white px-2.5 py-1 text-[11px] font-bold text-[#0E2A3B] shadow-[0_2px_0_#0E2A3B] hover:bg-[#FFB800] active:translate-y-[1px] cursor-pointer"
                  >
                    <Shuffle className="h-3 w-3" />
                    <span>Acak</span>
                  </button>
                </div>

                <Avatar3DStage
                  config={draftAvatar}
                  animation={savedNotice ? "celebrate" : "idle"}
                  interactive
                  className="h-56 w-56 sm:h-64 sm:w-64"
                />

                <div className="w-full space-y-2 text-center">
                  <p className="text-[11px] font-medium text-[#4A6475]">
                    Geser karakter untuk memutar 360°
                  </p>
                  {user && rank && (
                    <div className="rounded-2xl border-2 border-[#0E2A3B] bg-white p-3 text-left shadow-[0_3px_0_#0E2A3B]">
                      <div className="flex items-center justify-between">
                        <span className="font-display text-sm font-black text-[#0E2A3B]">
                          {user.username}
                        </span>
                        <span className="rounded-md bg-[#FFB800] px-2 py-0.5 font-mono text-[10px] font-extrabold text-[#0E2A3B]">
                          Lv.{rank.level}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] font-semibold text-[#0EA5A4]">
                        {rank.title} · Rating Duel {user.duelRating}
                      </div>
                      <div className="mt-2 grid grid-cols-3 gap-1.5 text-center font-mono text-[10px]">
                        <div className="rounded-lg bg-[#FAF6EE] p-1.5">
                          <div className="font-black text-[#0E2A3B]">
                            {user.bestScore.toLocaleString("id-ID")}
                          </div>
                          <div className="text-[#64748B]">Rekor</div>
                        </div>
                        <div className="rounded-lg bg-[#FAF6EE] p-1.5">
                          <div className="font-black text-[#10B981]">{user.duelWins}</div>
                          <div className="text-[#64748B]">Menang</div>
                        </div>
                        <div className="rounded-lg bg-[#FAF6EE] p-1.5">
                          <div className="font-black text-[#FF5A36]">{user.totalGames}</div>
                          <div className="text-[#64748B]">Main</div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Right Content Area */}
              <div className="p-5 sm:p-6 overflow-y-auto">
                {tab === "auth" && !user ? (
                  <div className="space-y-5">
                    <div>
                      <h2 className="font-display text-2xl font-black text-[#0E2A3B]">
                        {authMode === "register"
                          ? "Buat Akun KakiGatal"
                          : "Masuk ke Akunmu"}
                      </h2>
                      <p className="mt-1 text-xs font-medium text-[#4A6475]">
                        {authMode === "register"
                          ? "Daftar 5 detik tanpa verifikasi email! Simpan rekor, avatar 3D, masuk Leaderboard, Mabar & Duel 1v1."
                          : "Lanjutkan petualangan, jaga posisi di Leaderboard, dan tantang temanmu."}
                      </p>
                    </div>

                    {/* Mode Switcher */}
                    <div className="grid grid-cols-2 gap-2 rounded-2xl border-2 border-[#0E2A3B]/15 bg-[#EFE9DD] p-1">
                      <button
                        type="button"
                        onClick={() => {
                          audioEngine.playClick();
                          setAuthMode("register");
                          setError(null);
                        }}
                        className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-extrabold transition-all cursor-pointer ${
                          authMode === "register"
                            ? "bg-white text-[#0E2A3B] border-2 border-[#0E2A3B] shadow-[0_2px_0_#0E2A3B]"
                            : "text-[#4A6475]"
                        }`}
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        <span>Daftar Baru</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          audioEngine.playClick();
                          setAuthMode("login");
                          setError(null);
                        }}
                        className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-extrabold transition-all cursor-pointer ${
                          authMode === "login"
                            ? "bg-white text-[#0E2A3B] border-2 border-[#0E2A3B] shadow-[0_2px_0_#0E2A3B]"
                            : "text-[#4A6475]"
                        }`}
                      >
                        <LogIn className="h-3.5 w-3.5" />
                        <span>Sudah Punya Akun</span>
                      </button>
                    </div>

                    <form onSubmit={handleAuthSubmit} className="space-y-4">
                      <div className="space-y-1.5">
                        <label className="text-xs font-extrabold uppercase tracking-wider text-[#0E2A3B]">
                          Username
                        </label>
                        <input
                          type="text"
                          value={username}
                          onChange={(e) => setUsername(e.target.value)}
                          placeholder="contoh: anak_manado99"
                          minLength={3}
                          maxLength={18}
                          required
                          className="w-full rounded-xl border-2 border-[#0E2A3B] bg-white px-4 py-3 text-sm font-bold text-[#0E2A3B] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#FF5A36]"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-extrabold uppercase tracking-wider text-[#0E2A3B]">
                          Password / PIN
                        </label>
                        <input
                          type="password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Minimal 4 karakter"
                          minLength={4}
                          required
                          className="w-full rounded-xl border-2 border-[#0E2A3B] bg-white px-4 py-3 text-sm font-bold text-[#0E2A3B] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#FF5A36]"
                        />
                      </div>

                      {authMode === "register" && (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-extrabold uppercase tracking-wider text-[#0E2A3B]">
                              Pilih Gaya Cepat Karakter 3D
                            </span>
                            <button
                              type="button"
                              onClick={() => setTab("avatar")}
                              className="text-xs font-bold text-[#0EA5A4] hover:underline cursor-pointer"
                            >
                              Kustom detail →
                            </button>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {AVATAR_PRESETS.map((p) => (
                              <button
                                key={p.name}
                                type="button"
                                onClick={() => {
                                  audioEngine.playHover();
                                  onAvatarDraftChange(p.config);
                                }}
                                className="rounded-lg border-2 border-[#0E2A3B]/25 bg-white px-2.5 py-1 text-[11px] font-bold text-[#0E2A3B] hover:border-[#0E2A3B] hover:bg-[#FFB800]/25 cursor-pointer"
                              >
                                {p.name}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {error && (
                        <div className="rounded-xl border-2 border-[#DC2626] bg-[#FEE2E2] px-3.5 py-2.5 text-xs font-bold text-[#991B1B]">
                          {error}
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={busy}
                        className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#0E2A3B] bg-[#FF5A36] px-5 py-3.5 font-display text-base font-black text-white shadow-[0_4px_0_#0E2A3B] transition-all hover:bg-[#FF6B4A] active:translate-y-[2px] active:shadow-[0_2px_0_#0E2A3B] disabled:opacity-60 cursor-pointer"
                      >
                        <Sparkles className="h-4 w-4" />
                        <span>
                          {busy
                            ? "Memproses..."
                            : authMode === "register"
                            ? "Daftar & Mulai Petualangan"
                            : "Masuk Sekarang"}
                        </span>
                      </button>
                    </form>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h2 className="font-display text-xl font-black text-[#0E2A3B]">
                          Studio Avatar 3D
                        </h2>
                        <p className="text-xs font-medium text-[#4A6475]">
                          Tampil unik di Podium, Duel 1v1, Mabar & Leaderboard!
                        </p>
                      </div>
                    </div>

                    {/* Quick Presets */}
                    <div className="flex flex-wrap gap-1.5">
                      {AVATAR_PRESETS.map((p) => (
                        <button
                          key={p.name}
                          type="button"
                          onClick={() => {
                            audioEngine.playHover();
                            onAvatarDraftChange(p.config);
                          }}
                          className="rounded-lg border-2 border-[#0E2A3B]/20 bg-white px-2.5 py-1 text-[11px] font-bold hover:border-[#0E2A3B] hover:bg-[#FFB800]/30 cursor-pointer"
                        >
                          {p.name}
                        </button>
                      ))}
                    </div>

                    {/* Skin Tone */}
                    <div className="space-y-1.5">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#4A6475]">
                        Warna Kulit
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {AVATAR_SKIN_TONES.map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => {
                              audioEngine.playHover();
                              onAvatarDraftChange({ ...draftAvatar, skin: s.hex });
                            }}
                            title={s.label}
                            style={{ backgroundColor: s.hex }}
                            className={`h-8 w-8 rounded-full border-2 transition-transform cursor-pointer ${
                              draftAvatar.skin === s.hex
                                ? "border-[#0E2A3B] scale-110 ring-2 ring-[#FF5A36]"
                                : "border-[#0E2A3B]/30 hover:scale-105"
                            }`}
                          />
                        ))}
                      </div>
                    </div>

                    {/* Headwear */}
                    <div className="space-y-1.5">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#4A6475]">
                        Topi / Gaya Kepala
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {AVATAR_HATS.map((h) => (
                          <button
                            key={h.id}
                            type="button"
                            onClick={() => {
                              audioEngine.playHover();
                              onAvatarDraftChange({ ...draftAvatar, hat: h.id });
                            }}
                            className={`rounded-xl border-2 px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                              draftAvatar.hat === h.id
                                ? "border-[#0E2A3B] bg-[#FFB800] text-[#0E2A3B] shadow-[0_2px_0_#0E2A3B]"
                                : "border-[#0E2A3B]/15 bg-white text-[#4A6475] hover:border-[#0E2A3B]"
                            }`}
                          >
                            {h.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Eyewear & Expression */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#4A6475]">
                          Kacamata
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {AVATAR_EYEWEAR.map((e) => (
                            <button
                              key={e.id}
                              type="button"
                              onClick={() => {
                                audioEngine.playHover();
                                onAvatarDraftChange({ ...draftAvatar, eyewear: e.id });
                              }}
                              className={`rounded-xl border-2 px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                                draftAvatar.eyewear === e.id
                                  ? "border-[#0E2A3B] bg-[#0EA5A4] text-white shadow-[0_2px_0_#0E2A3B]"
                                  : "border-[#0E2A3B]/15 bg-white text-[#4A6475]"
                              }`}
                            >
                              {e.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#4A6475]">
                          Ekspresi
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {AVATAR_EXPRESSIONS.map((e) => (
                            <button
                              key={e.id}
                              type="button"
                              onClick={() => {
                                audioEngine.playHover();
                                onAvatarDraftChange({ ...draftAvatar, expression: e.id });
                              }}
                              className={`rounded-xl border-2 px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                                draftAvatar.expression === e.id
                                  ? "border-[#0E2A3B] bg-[#FF5A36] text-white shadow-[0_2px_0_#0E2A3B]"
                                  : "border-[#0E2A3B]/15 bg-white text-[#4A6475]"
                              }`}
                            >
                              {e.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Outfit & Accent Colors */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#4A6475]">
                          Warna Jaket
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {AVATAR_OUTFIT_COLORS.map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              title={c.label}
                              onClick={() => {
                                audioEngine.playHover();
                                onAvatarDraftChange({ ...draftAvatar, outfit: c.hex });
                              }}
                              style={{ backgroundColor: c.hex }}
                              className={`h-7 w-7 rounded-lg border-2 cursor-pointer ${
                                draftAvatar.outfit === c.hex
                                  ? "border-[#0E2A3B] scale-110 ring-2 ring-[#FFB800]"
                                  : "border-[#0E2A3B]/25"
                              }`}
                            />
                          ))}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#4A6475]">
                          Warna Aksen & Syal
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {AVATAR_ACCENT_COLORS.map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              title={c.label}
                              onClick={() => {
                                audioEngine.playHover();
                                onAvatarDraftChange({ ...draftAvatar, accent: c.hex });
                              }}
                              style={{ backgroundColor: c.hex }}
                              className={`h-7 w-7 rounded-lg border-2 cursor-pointer ${
                                draftAvatar.accent === c.hex
                                  ? "border-[#0E2A3B] scale-110 ring-2 ring-[#FF5A36]"
                                  : "border-[#0E2A3B]/25"
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                    </div>

                    {error && (
                      <div className="rounded-xl border-2 border-[#DC2626] bg-[#FEE2E2] px-3 py-2 text-xs font-bold text-[#991B1B]">
                        {error}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-2">
                      <button
                        type="button"
                        onClick={handleSaveAvatar}
                        disabled={busy}
                        className="flex flex-1 items-center justify-center gap-2 rounded-2xl border-2 border-[#0E2A3B] bg-[#10B981] px-4 py-3 font-display text-sm font-black text-white shadow-[0_4px_0_#0E2A3B] hover:bg-[#059669] active:translate-y-[2px] cursor-pointer"
                      >
                        <Check className="h-4 w-4" strokeWidth={2.8} />
                        <span>
                          {savedNotice
                            ? "Avatar Tersimpan!"
                            : user
                            ? "Simpan Avatar 3D"
                            : "Pakai Avatar Ini"}
                        </span>
                      </button>

                      {!user && (
                        <button
                          type="button"
                          onClick={() => setTab("auth")}
                          className="rounded-2xl border-2 border-[#0E2A3B] bg-[#FF5A36] px-4 py-3 font-display text-sm font-black text-white shadow-[0_4px_0_#0E2A3B] hover:bg-[#FF6B4A] cursor-pointer"
                        >
                          Daftar Akun
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
