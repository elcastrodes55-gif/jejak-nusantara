"use client";

import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Swords, Users, Plus, LogIn, Globe, Lock, Zap, RefreshCw } from "lucide-react";
import AvatarPortrait from "./AvatarPortrait";
import { AvatarConfig, PlayerProfile } from "@/lib/avatar";
import { MAP_DEFINITIONS, MAP_ORDER, MapRegionId } from "@/lib/regions";
import { audioEngine } from "@/lib/audio";

interface OpenRoomItem {
  code: string;
  roomType: "party" | "duel";
  mapId: MapRegionId;
  hostUsername: string;
  hostAvatar: AvatarConfig;
  playerCount: number;
  maxPlayers: number;
}

interface MultiplayerHubModalProps {
  open: boolean;
  initialTab?: "duel" | "party";
  user: PlayerProfile | null;
  defaultMapId: MapRegionId;
  onClose: () => void;
  onNeedAuth: () => void;
  onEnterRoom: (code: string) => void;
}

export default function MultiplayerHubModal({
  open,
  initialTab = "duel",
  user,
  defaultMapId,
  onClose,
  onNeedAuth,
  onEnterRoom,
}: MultiplayerHubModalProps) {
  const [tab, setTab] = useState<"duel" | "party">(initialTab);
  const [mapId, setMapId] = useState<MapRegionId>(defaultMapId);
  const [totalRounds, setTotalRounds] = useState(5);
  const [durationSec, setDurationSec] = useState(75);
  const [isPublic, setIsPublic] = useState(true);
  const [joinCode, setJoinCode] = useState("");
  const [openRooms, setOpenRooms] = useState<OpenRoomItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadOpenRooms = async () => {
    try {
      const res = await fetch("/api/rooms", { cache: "no-store" });
      const data = await res.json();
      setOpenRooms(Array.isArray(data?.rooms) ? data.rooms : []);
    } catch {
      setOpenRooms([]);
    }
  };

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setMapId(defaultMapId);
      setError(null);
      loadOpenRooms();
    }
  }, [open, initialTab, defaultMapId]);

  const ensureAuth = () => {
    if (!user) {
      audioEngine.playClick();
      onNeedAuth();
      return false;
    }
    return true;
  };

  const handleQuickDuel = async () => {
    if (!ensureAuth()) return;
    audioEngine.playClick();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "quick_duel", mapId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "Gagal mencari lawan duel.");
        return;
      }
      onEnterRoom(data.code);
      onClose();
    } catch {
      setError("Koneksi gagal. Coba lagi.");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateRoom = async (roomType: "duel" | "party", pub: boolean) => {
    if (!ensureAuth()) return;
    audioEngine.playClick();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          roomType,
          mapId,
          totalRounds: roomType === "duel" ? 8 : totalRounds,
          roundDurationSec: roomType === "duel" ? 60 : durationSec,
          isPublic: pub,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "Gagal membuat room.");
        return;
      }
      onEnterRoom(data.code);
      onClose();
    } catch {
      setError("Koneksi gagal. Coba lagi.");
    } finally {
      setBusy(false);
    }
  };

  const handleJoinByCode = async (targetCode?: string) => {
    if (!ensureAuth()) return;
    const clean = (targetCode || joinCode).trim().toUpperCase();
    if (clean.length < 4) {
      setError("Masukkan kode room 6 karakter.");
      return;
    }
    audioEngine.playClick();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(clean)}/join`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "Gagal masuk room.");
        return;
      }
      onEnterRoom(data.code);
      onClose();
    } catch {
      setError("Koneksi gagal. Coba lagi.");
    } finally {
      setBusy(false);
    }
  };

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
            className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border-[3px] border-[#0E2A3B] bg-[#FAF6EE] text-[#0E2A3B] shadow-[0_12px_0_#0E2A3B]"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b-2 border-[#0E2A3B]/12 bg-[#FFFDF9] px-5 py-4">
              <div>
                <h2 className="font-display text-xl font-black text-[#0E2A3B]">
                  Arena Online KakiGatal
                </h2>
                <p className="text-[11px] font-semibold text-[#4A6475]">
                  Adu tajam 1v1 (Duel HP) atau Mabar seru 2–8 teman di lokasi yang sama!
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  audioEngine.playClick();
                  onClose();
                }}
                aria-label="Tutup"
                className="flex h-9 w-9 items-center justify-center rounded-xl border-2 border-[#0E2A3B] bg-white shadow-[0_2px_0_#0E2A3B] hover:bg-[#FFE8E0] cursor-pointer"
              >
                <X className="h-4 w-4" strokeWidth={2.6} />
              </button>
            </div>

            {/* Tabs */}
            <div className="grid grid-cols-2 gap-2 border-b-2 border-[#0E2A3B]/10 bg-[#F3EDE0] px-5 py-3">
              <button
                type="button"
                onClick={() => {
                  audioEngine.playClick();
                  setTab("duel");
                  setError(null);
                }}
                className={`flex items-center justify-center gap-2 rounded-xl border-2 py-2.5 text-xs font-extrabold cursor-pointer ${
                  tab === "duel"
                    ? "border-[#0E2A3B] bg-[#FF5A36] text-white shadow-[0_3px_0_#0E2A3B]"
                    : "border-[#0E2A3B]/15 bg-white text-[#4A6475]"
                }`}
              >
                <Swords className="h-4 w-4" />
                <span>Duel 1v1 (6.000 HP)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  audioEngine.playClick();
                  setTab("party");
                  setError(null);
                }}
                className={`flex items-center justify-center gap-2 rounded-xl border-2 py-2.5 text-xs font-extrabold cursor-pointer ${
                  tab === "party"
                    ? "border-[#0E2A3B] bg-[#0EA5A4] text-white shadow-[0_3px_0_#0E2A3B]"
                    : "border-[#0E2A3B]/15 bg-white text-[#4A6475]"
                }`}
              >
                <Users className="h-4 w-4" />
                <span>Mabar Party (2–8 Pemain)</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {!user && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-[#0E2A3B] bg-[#FFF3C4] p-4 shadow-[0_3px_0_#0E2A3B]">
                  <div>
                    <div className="font-display text-sm font-black text-[#0E2A3B]">
                      Perlu akun singkat untuk main Online!
                    </div>
                    <div className="text-xs font-medium text-[#4A6475]">
                      Daftar 5 detik pakai username + avatar 3D-mu biar lawan bisa melihatmu.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onNeedAuth}
                    className="rounded-xl border-2 border-[#0E2A3B] bg-[#FF5A36] px-4 py-2 text-xs font-extrabold text-white shadow-[0_2px_0_#0E2A3B] cursor-pointer"
                  >
                    Masuk / Daftar
                  </button>
                </div>
              )}

              {/* Map Picker for Duel / Mabar */}
              <div className="space-y-2">
                <label className="text-[11px] font-extrabold uppercase tracking-wider text-[#4A6475]">
                  Pilih Peta Arena
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {MAP_ORDER.map((id) => {
                    const m = MAP_DEFINITIONS[id];
                    const active = mapId === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          audioEngine.playHover();
                          setMapId(id);
                        }}
                        className={`flex items-center justify-between rounded-xl border-2 px-3 py-2 text-left text-xs font-bold transition-all cursor-pointer ${
                          active
                            ? "border-[#0E2A3B] bg-[#FFB800] text-[#0E2A3B] shadow-[0_3px_0_#0E2A3B]"
                            : "border-[#0E2A3B]/15 bg-white text-[#4A6475] hover:border-[#0E2A3B]"
                        }`}
                      >
                        <span className="truncate">{m.name}</span>
                        {m.badge && (
                          <span className="ml-1 shrink-0 rounded bg-[#0E2A3B] px-1.5 py-0.5 text-[9px] font-black text-[#FFB800]">
                            {m.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {tab === "duel" ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleQuickDuel}
                    className="flex flex-col items-start gap-2 rounded-2xl border-2 border-[#0E2A3B] bg-[#FF5A36] p-4 text-left text-white shadow-[0_5px_0_#0E2A3B] hover:bg-[#FF6B4A] active:translate-y-[2px] cursor-pointer"
                  >
                    <div className="flex items-center gap-2">
                      <Zap className="h-5 w-5 fill-[#FFB800] text-[#FFB800]" />
                      <span className="font-display text-base font-black">
                        Cari Lawan Cepat
                      </span>
                    </div>
                    <p className="text-xs font-medium text-white/90">
                      Otomatis cocokkan lawan di peta {MAP_DEFINITIONS[mapId].shortName}. Mulai 6.000 HP, multiplier naik tiap ronde!
                    </p>
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleCreateRoom("duel", false)}
                    className="flex flex-col items-start gap-2 rounded-2xl border-2 border-[#0E2A3B] bg-white p-4 text-left text-[#0E2A3B] shadow-[0_5px_0_#0E2A3B] hover:bg-[#FFF8E7] active:translate-y-[2px] cursor-pointer"
                  >
                    <div className="flex items-center gap-2">
                      <Swords className="h-5 w-5 text-[#FF5A36]" />
                      <span className="font-display text-base font-black">
                        Buat Duel Privat (Kode)
                      </span>
                    </div>
                    <p className="text-xs font-medium text-[#4A6475]">
                      Dapatkan kode 6 huruf untuk tantang temanmu langsung 1 lawan 1!
                    </p>
                  </button>
                </div>
              ) : (
                <div className="rounded-2xl border-2 border-[#0E2A3B] bg-white p-4 space-y-4 shadow-[0_4px_0_#0E2A3B]">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <div className="text-[11px] font-extrabold uppercase text-[#4A6475] mb-1.5">
                        Jumlah Ronde
                      </div>
                      <div className="flex gap-1.5">
                        {[3, 5, 7].map((r) => (
                          <button
                            key={r}
                            type="button"
                            onClick={() => setTotalRounds(r)}
                            className={`flex-1 rounded-lg border-2 py-1.5 font-mono text-xs font-black cursor-pointer ${
                              totalRounds === r
                                ? "border-[#0E2A3B] bg-[#0E2A3B] text-[#FFB800]"
                                : "border-[#0E2A3B]/15 bg-[#FAF6EE]"
                            }`}
                          >
                            {r}R
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="text-[11px] font-extrabold uppercase text-[#4A6475] mb-1.5">
                        Waktu / Ronde
                      </div>
                      <div className="flex gap-1.5">
                        {[45, 75, 120].map((s) => (
                          <button
                            key={s}
                            type="button"
                            onClick={() => setDurationSec(s)}
                            className={`flex-1 rounded-lg border-2 py-1.5 font-mono text-xs font-black cursor-pointer ${
                              durationSec === s
                                ? "border-[#0E2A3B] bg-[#0E2A3B] text-[#FFB800]"
                                : "border-[#0E2A3B]/15 bg-[#FAF6EE]"
                            }`}
                          >
                            {s}d
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="text-[11px] font-extrabold uppercase text-[#4A6475] mb-1.5">
                        Visibilitas
                      </div>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => setIsPublic(true)}
                          className={`flex-1 flex items-center justify-center gap-1 rounded-lg border-2 py-1.5 text-[11px] font-bold cursor-pointer ${
                            isPublic
                              ? "border-[#0E2A3B] bg-[#10B981] text-white"
                              : "border-[#0E2A3B]/15 bg-[#FAF6EE]"
                          }`}
                        >
                          <Globe className="h-3 w-3" />
                          <span>Publik</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsPublic(false)}
                          className={`flex-1 flex items-center justify-center gap-1 rounded-lg border-2 py-1.5 text-[11px] font-bold cursor-pointer ${
                            !isPublic
                              ? "border-[#0E2A3B] bg-[#0E2A3B] text-white"
                              : "border-[#0E2A3B]/15 bg-[#FAF6EE]"
                          }`}
                        >
                          <Lock className="h-3 w-3" />
                          <span>Privat</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleCreateRoom("party", isPublic)}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-[#0E2A3B] bg-[#0EA5A4] py-3 font-display text-sm font-black text-white shadow-[0_4px_0_#0E2A3B] hover:bg-[#0D9488] active:translate-y-[2px] cursor-pointer"
                  >
                    <Plus className="h-4 w-4" strokeWidth={2.8} />
                    <span>Buat Room Mabar ({MAP_DEFINITIONS[mapId].shortName})</span>
                  </button>
                </div>
              )}

              {/* Join by Room Code */}
              <div className="rounded-2xl border-2 border-[#0E2A3B]/20 bg-white p-4 space-y-2.5">
                <div className="text-xs font-extrabold uppercase tracking-wider text-[#0E2A3B]">
                  Gabung Room dengan Kode
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="KODE 6 HURUF (MISAL: KG7X4P)"
                    maxLength={8}
                    className="flex-1 rounded-xl border-2 border-[#0E2A3B] bg-[#FAF6EE] px-4 py-2.5 font-mono text-sm font-black uppercase tracking-widest text-[#0E2A3B] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#0EA5A4]"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleJoinByCode()}
                    className="flex items-center gap-1.5 rounded-xl border-2 border-[#0E2A3B] bg-[#FFB800] px-4 py-2.5 font-display text-xs font-black text-[#0E2A3B] shadow-[0_3px_0_#0E2A3B] hover:bg-[#FFC933] active:translate-y-[1px] cursor-pointer"
                  >
                    <LogIn className="h-4 w-4" />
                    <span>Gabung</span>
                  </button>
                </div>
              </div>

              {error && (
                <div className="rounded-xl border-2 border-[#DC2626] bg-[#FEE2E2] px-3.5 py-2.5 text-xs font-bold text-[#991B1B]">
                  {error}
                </div>
              )}

              {/* Open Public Rooms */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#4A6475]">
                    Room Publik Terbuka ({openRooms.length})
                  </span>
                  <button
                    type="button"
                    onClick={loadOpenRooms}
                    className="flex items-center gap-1 text-[11px] font-bold text-[#0EA5A4] hover:underline cursor-pointer"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>Refresh</span>
                  </button>
                </div>

                {openRooms.length === 0 ? (
                  <div className="rounded-xl border-2 border-dashed border-[#0E2A3B]/20 bg-white/60 px-4 py-5 text-center text-xs font-semibold text-[#64748B]">
                    Belum ada room publik yang menunggu — buat room baru di atas dan bagikan kodenya!
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {openRooms.map((r) => (
                      <button
                        key={r.code}
                        type="button"
                        onClick={() => handleJoinByCode(r.code)}
                        className="flex items-center justify-between rounded-xl border-2 border-[#0E2A3B] bg-white p-3 text-left shadow-[0_3px_0_#0E2A3B] hover:bg-[#FFF8E7] cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <AvatarPortrait config={r.hostAvatar} size={36} alt={r.hostUsername} />
                          <div className="min-w-0">
                            <div className="truncate font-display text-xs font-black text-[#0E2A3B]">
                              {r.hostUsername}
                            </div>
                            <div className="text-[10px] font-bold text-[#4A6475]">
                              {r.roomType === "duel" ? "Duel 1v1" : "Mabar"} ·{" "}
                              {MAP_DEFINITIONS[r.mapId]?.shortName || r.mapId}
                            </div>
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-mono text-xs font-black text-[#FF5A36]">
                            {r.code}
                          </div>
                          <div className="font-mono text-[10px] font-bold text-[#0EA5A4]">
                            {r.playerCount}/{r.maxPlayers}
                          </div>
                        </div>
                      </button>
                    ))}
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
