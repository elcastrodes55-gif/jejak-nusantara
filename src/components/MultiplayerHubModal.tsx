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
          className="fixed inset-0 z-[85] flex items-center justify-center bg-[#030714]/80 p-3 sm:p-5 backdrop-blur-md"
        >
          <motion.div
            initial={{ scale: 0.94, y: 16, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.95, y: 10, opacity: 0 }}
            transition={{ duration: 0.22 }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-sky-400/25 bg-[#071124]/95 text-slate-100 shadow-[0_24px_80px_rgba(0,0,0,0.8)]"
          >
            <div className="flex items-center justify-between border-b border-white/10 bg-[#050C1B] px-5 py-4">
              <div>
                <h2 className="font-display text-xl font-bold text-white">
                  Arena Online KakiGatal
                </h2>
                <p className="text-[11px] text-slate-400">
                  Duel 1v1 (6.000 HP) atau Mabar 2–8 teman + Live Lobby Chat!
                </p>
              </div>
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

            <div className="grid grid-cols-2 gap-2 border-b border-white/10 bg-[#050C1B]/60 px-5 py-3">
              <button
                type="button"
                onClick={() => {
                  audioEngine.playClick();
                  setTab("duel");
                  setError(null);
                }}
                className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-bold cursor-pointer ${
                  tab === "duel"
                    ? "border-amber-400/60 bg-amber-400/20 text-white"
                    : "border-white/10 bg-white/[0.03] text-slate-400 hover:text-white"
                }`}
              >
                <Swords className="h-4 w-4 text-amber-300" />
                <span>Duel 1v1 (6.000 HP)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  audioEngine.playClick();
                  setTab("party");
                  setError(null);
                }}
                className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-bold cursor-pointer ${
                  tab === "party"
                    ? "border-teal-400/60 bg-teal-500/20 text-white"
                    : "border-white/10 bg-white/[0.03] text-slate-400 hover:text-white"
                }`}
              >
                <Users className="h-4 w-4 text-teal-300" />
                <span>Mabar Party (2–8 Pemain)</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {!user && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/35 bg-amber-400/10 p-4">
                  <div>
                    <div className="font-display text-sm font-bold text-amber-200">
                      Perlu akun singkat untuk main Online!
                    </div>
                    <div className="text-xs text-slate-300">
                      Daftar 5 detik pakai username & pilih karakter 3D-mu.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onNeedAuth}
                    className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-extrabold text-[#041022] cursor-pointer"
                  >
                    Masuk / Daftar
                  </button>
                </div>
              )}

              <div className="space-y-2">
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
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
                        className={`flex items-center justify-between rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-all cursor-pointer ${
                          active
                            ? "border-sky-400 bg-sky-500/20 text-white shadow-[0_0_14px_rgba(56,189,248,0.2)]"
                            : "border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25"
                        }`}
                      >
                        <span className="truncate">{m.name}</span>
                        {m.badge && (
                          <span className="ml-1 shrink-0 rounded bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-bold text-amber-300">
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
                    className="flex flex-col items-start gap-2 rounded-2xl border border-amber-400/50 bg-gradient-to-br from-amber-500/25 to-orange-600/20 p-4 text-left text-white hover:brightness-110 cursor-pointer"
                  >
                    <div className="flex items-center gap-2">
                      <Zap className="h-5 w-5 fill-amber-300 text-amber-300" />
                      <span className="font-display text-base font-bold">Cari Lawan Cepat</span>
                    </div>
                    <p className="text-xs text-slate-300">
                      Cocokkan lawan otomatis di {MAP_DEFINITIONS[mapId].shortName}. Mulai 6.000 HP, multiplier naik tiap ronde!
                    </p>
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleCreateRoom("duel", false)}
                    className="flex flex-col items-start gap-2 rounded-2xl border border-white/15 bg-white/[0.04] p-4 text-left text-white hover:border-sky-400/45 cursor-pointer"
                  >
                    <div className="flex items-center gap-2">
                      <Swords className="h-5 w-5 text-sky-400" />
                      <span className="font-display text-base font-bold">Buat Duel Privat</span>
                    </div>
                    <p className="text-xs text-slate-400">
                      Dapatkan kode 6 huruf & link undangan untuk tantang temanmu 1v1!
                    </p>
                  </button>
                </div>
              ) : (
                <div className="rounded-2xl border border-white/12 bg-white/[0.03] p-4 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <div className="text-[11px] font-bold uppercase text-slate-400 mb-1.5">
                        Jumlah Ronde
                      </div>
                      <div className="flex gap-1.5">
                        {[3, 5, 7].map((r) => (
                          <button
                            key={r}
                            type="button"
                            onClick={() => setTotalRounds(r)}
                            className={`flex-1 rounded-lg border py-1.5 font-mono text-xs font-bold cursor-pointer ${
                              totalRounds === r
                                ? "border-teal-400 bg-teal-500/25 text-white"
                                : "border-white/10 bg-[#050C1B] text-slate-400"
                            }`}
                          >
                            {r}R
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="text-[11px] font-bold uppercase text-slate-400 mb-1.5">
                        Waktu / Ronde
                      </div>
                      <div className="flex gap-1.5">
                        {[45, 75, 120].map((s) => (
                          <button
                            key={s}
                            type="button"
                            onClick={() => setDurationSec(s)}
                            className={`flex-1 rounded-lg border py-1.5 font-mono text-xs font-bold cursor-pointer ${
                              durationSec === s
                                ? "border-teal-400 bg-teal-500/25 text-white"
                                : "border-white/10 bg-[#050C1B] text-slate-400"
                            }`}
                          >
                            {s}d
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="text-[11px] font-bold uppercase text-slate-400 mb-1.5">
                        Visibilitas
                      </div>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => setIsPublic(true)}
                          className={`flex-1 flex items-center justify-center gap-1 rounded-lg border py-1.5 text-[11px] font-bold cursor-pointer ${
                            isPublic
                              ? "border-emerald-400 bg-emerald-500/20 text-emerald-200"
                              : "border-white/10 bg-[#050C1B] text-slate-400"
                          }`}
                        >
                          <Globe className="h-3 w-3" />
                          <span>Publik</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsPublic(false)}
                          className={`flex-1 flex items-center justify-center gap-1 rounded-lg border py-1.5 text-[11px] font-bold cursor-pointer ${
                            !isPublic
                              ? "border-sky-400 bg-sky-500/20 text-sky-200"
                              : "border-white/10 bg-[#050C1B] text-slate-400"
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
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-teal-500 to-sky-500 py-3 font-display text-sm font-bold text-[#041022] shadow-lg hover:brightness-110 cursor-pointer"
                  >
                    <Plus className="h-4 w-4" strokeWidth={2.8} />
                    <span>Buat Room Mabar ({MAP_DEFINITIONS[mapId].shortName})</span>
                  </button>
                </div>
              )}

              <div className="rounded-2xl border border-white/12 bg-white/[0.03] p-4 space-y-2.5">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Gabung Room dengan Kode
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="KODE 6 HURUF (MISAL: KG7X4P)"
                    maxLength={8}
                    className="flex-1 rounded-xl border border-white/15 bg-[#040916] px-4 py-2.5 font-mono text-sm font-bold uppercase tracking-widest text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleJoinByCode()}
                    className="flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2.5 font-display text-xs font-bold text-[#041022] hover:bg-sky-400 cursor-pointer"
                  >
                    <LogIn className="h-4 w-4" />
                    <span>Gabung</span>
                  </button>
                </div>
              </div>

              {error && (
                <div className="rounded-xl border border-red-500/40 bg-red-500/15 px-3.5 py-2.5 text-xs font-semibold text-red-200">
                  {error}
                </div>
              )}

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Room Publik Terbuka ({openRooms.length})
                  </span>
                  <button
                    type="button"
                    onClick={loadOpenRooms}
                    className="flex items-center gap-1 text-[11px] font-semibold text-sky-400 hover:underline cursor-pointer"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>Refresh</span>
                  </button>
                </div>

                {openRooms.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-white/15 bg-white/[0.02] px-4 py-5 text-center text-xs text-slate-400">
                    Belum ada room publik yang menunggu — buat room baru dan bagikan kodenya!
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {openRooms.map((r) => (
                      <button
                        key={r.code}
                        type="button"
                        onClick={() => handleJoinByCode(r.code)}
                        className="flex items-center justify-between rounded-xl border border-white/12 bg-white/[0.04] p-3 text-left hover:border-sky-400/50 cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <AvatarPortrait config={r.hostAvatar} size={36} alt={r.hostUsername} />
                          <div className="min-w-0">
                            <div className="truncate font-display text-xs font-bold text-white">
                              {r.hostUsername}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {r.roomType === "duel" ? "Duel 1v1" : "Mabar"} ·{" "}
                              {MAP_DEFINITIONS[r.mapId]?.shortName || r.mapId}
                            </div>
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-mono text-xs font-bold text-amber-300">
                            {r.code}
                          </div>
                          <div className="font-mono text-[10px] text-teal-300">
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
