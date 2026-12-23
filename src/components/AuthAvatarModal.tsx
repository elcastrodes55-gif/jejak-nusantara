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
          className="fixed inset-0 z-[85] flex items-center justify-center bg-[#0E2A3B]/55 p-3 sm:p-5 backdrop-blur-xs"
        >
          <motion.div
            initial={{ scale: 0.96, y: 12, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.96, y: 8, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="relative flex max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-[#0E2A3B]/15 bg-[#FAF6EE] text-[#0E2A3B] shadow-2xl"
          >
            {/* Clean Modal Header */}
            <div className="flex items-center justify-between border-b border-[#0E2A3B]/10 bg-white px-5 py-3.5">
              <div className="flex items-center gap-1.5">
                {!user && (
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playClick();
                      setTab("auth");
                    }}
                    className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                      tab === "auth"
                        ? "bg-[#FF5A36] text-white"
                        : "text-[#4A6475] hover:bg-[#FAF6EE] hover:text-[#0E2A3B]"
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
                  className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                    tab === "avatar"
                      ? "bg-[#0E2A3B] text-white"
                      : "text-[#4A6475] hover:bg-[#FAF6EE] hover:text-[#0E2A3B]"
                  }`}
                >
                  Karakter 3D {user ? `· ${user.username}` : ""}
                </button>
              </div>

              <div className="flex items-center gap-2">
                {user && (
                  <button
                    type="button"
                    onClick={handleLogout}
                    disabled={busy}
                    className="flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-100 cursor-pointer"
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
                  className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#0E2A3B]/12 bg-[#FAF6EE] text-[#0E2A3B] hover:bg-[#EFE8DA] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="grid flex-1 grid-cols-1 md:grid-cols-[320px_1fr] overflow-y-auto">
              {/* Left 3D Voxel Turntable */}
              <div className="flex flex-col items-center justify-between border-b md:border-b-0 md:border-r border-[#0E2A3B]/10 bg-[#F4EFE4] p-5">
                <div className="flex w-full items-center justify-between">
                  <span className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-[#0E2A3B] shadow-2xs">
                    {charMeta.name}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playClick();
                        setAutoSpin((s) => !s);
                      }}
                      className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                        autoSpin
                          ? "border-[#0E2A3B] bg-[#0E2A3B] text-white"
                          : "border-[#0E2A3B]/15 bg-white text-[#4A6475]"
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
                      className="flex items-center gap-1 rounded-lg border border-[#0E2A3B]/15 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0E2A3B] hover:bg-[#FAF6EE] cursor-pointer"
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
                  className="h-60 w-60 sm:h-68 sm:w-68"
                />

                {/* Pose Switcher */}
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
                        className={`rounded-lg border px-2 py-1.5 text-[11px] font-semibold truncate transition-colors cursor-pointer ${
                          draftAvatar.pose === idx
                            ? "border-[#FF5A36] bg-[#FF5A36] text-white"
                            : "border-[#0E2A3B]/12 bg-white text-[#4A6475] hover:text-[#0E2A3B]"
                        }`}
                        title={animLabel}
                      >
                        {animLabel}
                      </button>
                    ))}
                  </div>

                  {user && rank && (
                    <div className="rounded-xl border border-[#0E2A3B]/10 bg-white px-3.5 py-2.5 flex items-center justify-between text-xs">
                      <div>
                        <div className="font-display font-bold text-[#0E2A3B]">{user.username}</div>
                        <div className="text-[11px] text-[#0EA5A4] font-semibold">
                          Lv.{rank.level} · {user.duelRating} ELO
                        </div>
                      </div>
                      <div className="text-right font-mono text-xs">
                        <div className="font-bold text-[#FF5A36]">
                          {user.bestScore.toLocaleString("id-ID")}
                        </div>
                        <div className="text-[10px] text-[#64748B]">Rekor</div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Right Controls Area */}
              <div className="p-5 sm:p-6 overflow-y-auto bg-white">
                {tab === "auth" && !user ? (
                  <div className="space-y-5">
                    <div>
                      <h2 className="font-display text-2xl font-bold text-[#0E2A3B]">
                        {authMode === "register" ? "Buat Akun" : "Masuk Akun"}
                      </h2>
                      <p className="mt-1 text-xs text-[#4A6475]">
                        Simpan karakter 3D, masuk Leaderboard, dan main Mabar atau Duel.
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#F4EFE4] p-1">
                      <button
                        type="button"
                        onClick={() => {
                          audioEngine.playClick();
                          setAuthMode("register");
                          setError(null);
                        }}
                        className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold cursor-pointer ${
                          authMode === "register"
                            ? "bg-white text-[#0E2A3B] shadow-xs"
                            : "text-[#4A6475] hover:text-[#0E2A3B]"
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
                            ? "bg-white text-[#0E2A3B] shadow-xs"
                            : "text-[#4A6475] hover:text-[#0E2A3B]"
                        }`}
                      >
                        <LogIn className="h-3.5 w-3.5" />
                        <span>Masuk</span>
                      </button>
                    </div>

                    <form onSubmit={handleAuthSubmit} className="space-y-4">
                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-[#314E60]">Username</label>
                        <input
                          type="text"
                          value={username}
                          onChange={(e) => setUsername(e.target.value)}
                          placeholder="contoh: peks_manado"
                          minLength={3}
                          maxLength={18}
                          required
                          className="w-full rounded-xl border border-[#0E2A3B]/18 bg-[#FAF6EE] px-4 py-2.5 text-sm font-medium text-[#0E2A3B] placeholder:text-[#8A9BA8] focus:border-[#FF5A36] focus:bg-white focus:outline-none"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-[#314E60]">Password / PIN</label>
                        <input
                          type="password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Minimal 4 karakter"
                          minLength={4}
                          required
                          className="w-full rounded-xl border border-[#0E2A3B]/18 bg-[#FAF6EE] px-4 py-2.5 text-sm font-medium text-[#0E2A3B] placeholder:text-[#8A9BA8] focus:border-[#FF5A36] focus:bg-white focus:outline-none"
                        />
                      </div>

                      {authMode === "register" && (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-[#314E60]">
                              Pilih Karakter Awal
                            </span>
                            <button
                              type="button"
                              onClick={() => setTab("avatar")}
                              className="text-xs font-semibold text-[#FF5A36] hover:underline cursor-pointer"
                            >
                              Kustom warna →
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
                                  className={`rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer ${
                                    active
                                      ? "border-[#FF5A36] bg-[#FFF4F1] text-[#0E2A3B]"
                                      : "border-[#0E2A3B]/12 bg-[#FAF6EE] text-[#4A6475] hover:border-[#0E2A3B]/30"
                                  }`}
                                >
                                  <div className="font-display text-xs font-bold text-[#0E2A3B]">
                                    {m.name}
                                  </div>
                                  <div className="text-[10px] text-[#64748B] truncate">
                                    {m.badge}
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {error && (
                        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-600">
                          {error}
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={busy}
                        className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#FF5A36] px-5 py-3 font-display text-sm font-bold text-white shadow-sm hover:bg-[#EE4D2B] disabled:opacity-60 cursor-pointer"
                      >
                        <Sparkles className="h-4 w-4" />
                        <span>
                          {busy
                            ? "Memproses..."
                            : authMode === "register"
                            ? "Daftar & Main"
                            : "Masuk"}
                        </span>
                      </button>
                    </form>
                  </div>
                ) : (
                  <div className="space-y-5">
                    <div>
                      <h2 className="font-display text-xl font-bold text-[#0E2A3B]">
                        Edit Karakter 3D
                      </h2>
                      <p className="mt-0.5 text-xs text-[#4A6475]">{charMeta.tagline}</p>
                    </div>

                    {/* Character Rig Picker */}
                    <div className="space-y-2">
                      <span className="text-xs font-semibold text-[#314E60]">Karakter</span>
                      <div className="grid grid-cols-3 gap-2">
                        {CHARACTER_LIST.map((cid) => {
                          const m = CHARACTER_CATALOG[cid];
                          const active = draftAvatar.character === cid;
                          return (
                            <button
                              key={cid}
                              type="button"
                              onClick={() => selectCharacter(cid)}
                              className={`rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                                active
                                  ? "border-[#FF5A36] bg-[#FFF4F1]"
                                  : "border-[#0E2A3B]/12 bg-[#FAF6EE] hover:border-[#0E2A3B]/30"
                              }`}
                            >
                              <div className="font-display text-sm font-bold text-[#0E2A3B]">
                                {m.name}
                              </div>
                              <div className="mt-0.5 text-[11px] text-[#4A6475] truncate">
                                {m.badge}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Skin Tone */}
                    <div className="space-y-2">
                      <span className="text-xs font-semibold text-[#314E60]">Warna Kulit</span>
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
                                ? "border-[#0E2A3B] scale-110 ring-2 ring-[#FF5A36]/40"
                                : "border-black/15 hover:scale-105"
                            }`}
                          />
                        ))}
                      </div>
                    </div>

                    {/* Outfit & Accent Colors */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <span className="text-xs font-semibold text-[#314E60]">Warna Kostum</span>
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
                                  ? "border-[#0E2A3B] scale-110"
                                  : "border-black/15"
                              }`}
                            />
                          ))}
                        </div>
                      </div>

                      <div className="space-y-2">
                        <span className="text-xs font-semibold text-[#314E60]">Warna Aksen</span>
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
                                  ? "border-[#0E2A3B] scale-110"
                                  : "border-black/15"
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Eyewear */}
                    <div className="space-y-2">
                      <span className="text-xs font-semibold text-[#314E60]">Kacamata</span>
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
                                ? "border-[#0E2A3B] bg-[#0E2A3B] text-white"
                                : "border-[#0E2A3B]/12 bg-[#FAF6EE] text-[#4A6475] hover:text-[#0E2A3B]"
                            }`}
                          >
                            {e.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {error && (
                      <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-600">
                        {error}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-2">
                      <button
                        type="button"
                        onClick={handleSaveAvatar}
                        disabled={busy}
                        className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#10B981] px-4 py-3 font-display text-sm font-bold text-white shadow-sm hover:bg-[#059669] cursor-pointer"
                      >
                        <Check className="h-4 w-4" strokeWidth={2.5} />
                        <span>
                          {savedNotice
                            ? "Tersimpan!"
                            : user
                            ? "Simpan Karakter"
                            : "Pakai Karakter"}
                        </span>
                      </button>

                      {!user && (
                        <button
                          type="button"
                          onClick={() => setTab("auth")}
                          className="rounded-xl border border-[#0E2A3B]/15 bg-[#FAF6EE] px-4 py-3 font-display text-sm font-bold text-[#0E2A3B] hover:bg-[#EFE8DA] cursor-pointer"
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
