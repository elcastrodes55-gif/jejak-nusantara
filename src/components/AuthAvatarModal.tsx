"use client";

import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  Shuffle,
  Check,
  LogOut,
  Sparkles,
  UserPlus,
  LogIn,
  RotateCw,
} from "lucide-react";
import Avatar3DStage from "./Avatar3DStage";
import {
  AvatarConfig,
  AVATAR_ACCENT_COLORS,
  AVATAR_EYEWEAR,
  AVATAR_OUTFIT_COLORS,
  AVATAR_SKIN_TONES,
  CHARACTER_CATALOG,
  CHARACTER_LIST,
  getPlayerRankFromXp,
  PlayerProfile,
  randomAvatar,
  VoxelCharacterId,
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
  const [autoSpin, setAutoSpin] = useState(true);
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

  const charMeta = CHARACTER_CATALOG[draftAvatar.character] || CHARACTER_CATALOG.peks;

  const selectCharacter = (charId: VoxelCharacterId) => {
    audioEngine.playPinDrop();
    const meta = CHARACTER_CATALOG[charId];
    onAvatarDraftChange({
      ...draftAvatar,
      character: charId,
      skin: meta.defaultSkin,
      outfit: meta.defaultOutfit,
      accent: meta.defaultAccent,
      pose: 0,
    });
  };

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
        setError(data?.error || "Gagal menyimpan karakter.");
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
          className="fixed inset-0 z-[85] flex items-center justify-center bg-[#030714]/80 p-3 sm:p-5 backdrop-blur-md"
        >
          <motion.div
            initial={{ scale: 0.94, y: 16, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.95, y: 10, opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="relative flex max-h-[92dvh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-sky-400/25 bg-[#071124]/95 text-slate-100 shadow-[0_24px_80px_rgba(0,0,0,0.8)]"
          >
            {/* Studio Header */}
            <div className="flex items-center justify-between border-b border-white/10 bg-[#050C1B] px-5 py-3.5">
              <div className="flex items-center gap-2">
                {!user && (
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playClick();
                      setTab("auth");
                    }}
                    className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                      tab === "auth"
                        ? "bg-sky-500 text-[#041022] shadow-[0_0_16px_rgba(56,189,248,0.4)]"
                        : "text-slate-400 hover:bg-white/5 hover:text-white"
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
                  className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                    tab === "avatar"
                      ? "bg-amber-400 text-[#041022] shadow-[0_0_16px_rgba(251,191,36,0.35)]"
                      : "text-slate-400 hover:bg-white/5 hover:text-white"
                  }`}
                >
                  Edit Karakter 3D {user ? `· ${user.username}` : ""}
                </button>
              </div>

              <div className="flex items-center gap-2">
                {user && (
                  <button
                    type="button"
                    onClick={handleLogout}
                    disabled={busy}
                    className="flex items-center gap-1.5 rounded-xl border border-red-400/30 bg-red-500/10 px-3 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-500/20 cursor-pointer"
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
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/12 bg-white/5 text-slate-300 hover:bg-white/15 hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Studio Body */}
            <div className="grid flex-1 grid-cols-1 md:grid-cols-[360px_1fr] overflow-y-auto">
              {/* Left 3D Voxel Turntable Showcase */}
              <div
                className="relative flex flex-col items-center justify-between border-b md:border-b-0 md:border-r border-white/10 p-5"
                style={{
                  background:
                    "radial-gradient(circle at 50% 35%, rgba(56,189,248,0.16) 0%, rgba(14,32,64,0.75) 55%, rgba(5,11,24,0.98) 100%)",
                }}
              >
                <div className="flex w-full items-center justify-between">
                  <span className="rounded-lg border border-sky-400/30 bg-sky-500/15 px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-sky-300">
                    {charMeta.badge}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playClick();
                        setAutoSpin((s) => !s);
                      }}
                      className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-bold cursor-pointer ${
                        autoSpin
                          ? "border-sky-400/50 bg-sky-500/20 text-sky-200"
                          : "border-white/12 bg-white/5 text-slate-400"
                      }`}
                    >
                      <RotateCw className="h-3 w-3" />
                      <span>360°</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playPinDrop();
                        onAvatarDraftChange(randomAvatar());
                      }}
                      className="flex items-center gap-1 rounded-lg border border-white/15 bg-white/8 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-white/15 cursor-pointer"
                    >
                      <Shuffle className="h-3 w-3" />
                      <span>Acak</span>
                    </button>
                  </div>
                </div>

                <Avatar3DStage
                  config={draftAvatar}
                  animation={savedNotice ? "celebrate" : draftAvatar.pose}
                  autoSpin={autoSpin}
                  interactive
                  className="h-64 w-64 sm:h-72 sm:w-72"
                />

                {/* Pose Animation Preview Switcher */}
                <div className="w-full space-y-2.5">
                  <div className="grid grid-cols-3 gap-1.5">
                    {charMeta.anims.map((animLabel, idx) => (
                      <button
                        key={animLabel}
                        type="button"
                        onClick={() => {
                          audioEngine.playHover();
                          onAvatarDraftChange({
                            ...draftAvatar,
                            pose: idx as 0 | 1 | 2,
                          });
                        }}
                        className={`rounded-lg border px-2 py-1.5 text-[10px] font-bold truncate transition-all cursor-pointer ${
                          draftAvatar.pose === idx
                            ? "border-sky-400 bg-sky-500/25 text-white"
                            : "border-white/10 bg-white/[0.03] text-slate-400 hover:text-white"
                        }`}
                        title={animLabel}
                      >
                        {animLabel}
                      </button>
                    ))}
                  </div>

                  {user && rank && (
                    <div className="rounded-xl border border-white/10 bg-[#050B18]/80 p-3 flex items-center justify-between text-xs">
                      <div>
                        <div className="font-display font-bold text-white">{user.username}</div>
                        <div className="text-[10px] text-sky-300">
                          Lv.{rank.level} {rank.title} · {user.duelRating} ELO
                        </div>
                      </div>
                      <div className="text-right font-mono text-[11px]">
                        <div className="font-bold text-amber-300">
                          {user.bestScore.toLocaleString("id-ID")}
                        </div>
                        <div className="text-[9px] text-slate-400">REKOR</div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Right Controls Area */}
              <div className="p-5 sm:p-6 overflow-y-auto bg-[#071124]">
                {tab === "auth" && !user ? (
                  <div className="space-y-5">
                    <div>
                      <h2 className="font-display text-2xl font-bold text-white">
                        {authMode === "register"
                          ? "Buat Akun KakiGatal"
                          : "Masuk ke Akunmu"}
                      </h2>
                      <p className="mt-1 text-xs text-slate-400">
                        {authMode === "register"
                          ? "Daftar instan pakai username & password — simpan karakter 3D, masuk Leaderboard, Mabar & Duel!"
                          : "Lanjutkan petualangan dan pertahankan peringkatmu di Leaderboard."}
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-white/10 bg-[#040916] p-1">
                      <button
                        type="button"
                        onClick={() => {
                          audioEngine.playClick();
                          setAuthMode("register");
                          setError(null);
                        }}
                        className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold cursor-pointer ${
                          authMode === "register"
                            ? "bg-sky-500 text-[#041022]"
                            : "text-slate-400 hover:text-white"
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
                        className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold cursor-pointer ${
                          authMode === "login"
                            ? "bg-sky-500 text-[#041022]"
                            : "text-slate-400 hover:text-white"
                        }`}
                      >
                        <LogIn className="h-3.5 w-3.5" />
                        <span>Masuk</span>
                      </button>
                    </div>

                    <form onSubmit={handleAuthSubmit} className="space-y-4">
                      <div className="space-y-1.5">
                        <label className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                          Username
                        </label>
                        <input
                          type="text"
                          value={username}
                          onChange={(e) => setUsername(e.target.value)}
                          placeholder="contoh: peks_manado"
                          minLength={3}
                          maxLength={18}
                          required
                          className="w-full rounded-xl border border-white/15 bg-[#040916] px-4 py-3 text-sm font-semibold text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                          Password / PIN
                        </label>
                        <input
                          type="password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Minimal 4 karakter"
                          minLength={4}
                          required
                          className="w-full rounded-xl border border-white/15 bg-[#040916] px-4 py-3 text-sm font-semibold text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                        />
                      </div>

                      {authMode === "register" && (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                              Pilih Karakter 3D Awal
                            </span>
                            <button
                              type="button"
                              onClick={() => setTab("avatar")}
                              className="text-xs font-semibold text-sky-400 hover:underline cursor-pointer"
                            >
                              Kustom detail →
                            </button>
                          </div>
                          <div className="grid grid-cols-3 gap-2">
                            {CHARACTER_LIST.map((cid) => {
                              const m = CHARACTER_CATALOG[cid];
                              const active = draftAvatar.character === cid;
                              return (
                                <button
                                  key={cid}
                                  type="button"
                                  onClick={() => selectCharacter(cid)}
                                  className={`rounded-xl border p-2.5 text-left transition-all cursor-pointer ${
                                    active
                                      ? "border-sky-400 bg-sky-500/20 text-white"
                                      : "border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25"
                                  }`}
                                >
                                  <div className="font-display text-xs font-bold">{m.name}</div>
                                  <div className="text-[10px] text-slate-400 truncate">
                                    {m.badge}
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {error && (
                        <div className="rounded-xl border border-red-500/40 bg-red-500/15 px-3.5 py-2.5 text-xs font-semibold text-red-200">
                          {error}
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={busy}
                        className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-5 py-3.5 font-display text-sm font-bold text-white shadow-[0_0_24px_rgba(56,189,248,0.35)] hover:brightness-110 disabled:opacity-60 cursor-pointer"
                      >
                        <Sparkles className="h-4 w-4" />
                        <span>
                          {busy
                            ? "Memproses..."
                            : authMode === "register"
                            ? "Daftar & Mulai Bermain"
                            : "Masuk Sekarang"}
                        </span>
                      </button>
                    </form>
                  </div>
                ) : (
                  <div className="space-y-5">
                    <div>
                      <h2 className="font-display text-xl font-bold text-white">
                        Edit Karakter Sulut Voxel 3D
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-400">{charMeta.tagline}</p>
                    </div>

                    {/* Base Character Rig Picker: Peks / Kabasaran / Pala */}
                    <div className="space-y-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Pilih Rig Karakter (11 Sendi Aktif)
                      </span>
                      <div className="grid grid-cols-3 gap-2">
                        {CHARACTER_LIST.map((cid) => {
                          const m = CHARACTER_CATALOG[cid];
                          const active = draftAvatar.character === cid;
                          return (
                            <button
                              key={cid}
                              type="button"
                              onClick={() => selectCharacter(cid)}
                              className={`rounded-xl border p-3 text-left transition-all cursor-pointer ${
                                active
                                  ? "border-sky-400 bg-sky-500/20 shadow-[0_0_16px_rgba(56,189,248,0.22)]"
                                  : "border-white/10 bg-white/[0.03] hover:border-white/25"
                              }`}
                            >
                              <div className="font-display text-sm font-bold text-white">
                                {m.name}
                              </div>
                              <div className="mt-0.5 text-[10px] text-sky-300/80 truncate">
                                {m.badge}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Skin Tone */}
                    <div className="space-y-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Warna Kulit
                      </span>
                      <div className="flex flex-wrap gap-2.5">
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
                                ? "border-sky-300 scale-110 ring-2 ring-sky-400/50"
                                : "border-white/20 hover:scale-105"
                            }`}
                          />
                        ))}
                      </div>
                    </div>

                    {/* Outfit & Accent Colors */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                          Warna Kostum Utama
                        </span>
                        <div className="flex flex-wrap gap-2">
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
                                  ? "border-white scale-110 ring-2 ring-sky-400"
                                  : "border-white/15"
                              }`}
                            />
                          ))}
                        </div>
                      </div>

                      <div className="space-y-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                          Warna Aksen & Motif
                        </span>
                        <div className="flex flex-wrap gap-2">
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
                                  ? "border-white scale-110 ring-2 ring-amber-400"
                                  : "border-white/15"
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Eyewear */}
                    <div className="space-y-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Aksesoris Mata
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {AVATAR_EYEWEAR.map((e) => (
                          <button
                            key={e.id}
                            type="button"
                            onClick={() => {
                              audioEngine.playHover();
                              onAvatarDraftChange({ ...draftAvatar, eyewear: e.id });
                            }}
                            className={`rounded-xl border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                              draftAvatar.eyewear === e.id
                                ? "border-sky-400 bg-sky-500/20 text-white"
                                : "border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25"
                            }`}
                          >
                            {e.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {error && (
                      <div className="rounded-xl border border-red-500/40 bg-red-500/15 px-3 py-2 text-xs font-semibold text-red-200">
                        {error}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-2">
                      <button
                        type="button"
                        onClick={handleSaveAvatar}
                        disabled={busy}
                        className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 px-4 py-3 font-display text-sm font-bold text-[#041022] shadow-[0_0_20px_rgba(16,185,129,0.3)] hover:brightness-110 cursor-pointer"
                      >
                        <Check className="h-4 w-4" strokeWidth={2.8} />
                        <span>
                          {savedNotice
                            ? "Karakter Tersimpan!"
                            : user
                            ? "Simpan Karakter 3D"
                            : "Pakai Karakter Ini"}
                        </span>
                      </button>

                      {!user && (
                        <button
                          type="button"
                          onClick={() => setTab("auth")}
                          className="rounded-xl border border-sky-400/40 bg-sky-500/15 px-4 py-3 font-display text-sm font-bold text-sky-200 hover:bg-sky-500/25 cursor-pointer"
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
