"use client";

import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Trophy, Swords, Crown, RefreshCw } from "lucide-react";
import AvatarPortrait from "./AvatarPortrait";
import { AvatarConfig, getPlayerRankFromXp } from "@/lib/avatar";
import { formatDistanceId, MAP_DEFINITIONS, MAP_ORDER } from "@/lib/regions";
import { audioEngine } from "@/lib/audio";

interface ScoreRow {
  userId: string;
  username: string;
  avatar: AvatarConfig;
  totalScore?: number;
  mapId?: string;
  mode?: string;
  avgDistanceKm?: number;
  duelRating?: number;
  duelWins?: number;
  duelLosses?: number;
  xp?: number;
}

interface LeaderboardModalProps {
  open: boolean;
  currentUserId?: string;
  onClose: () => void;
}

export default function LeaderboardModal({
  open,
  currentUserId,
  onClose,
}: LeaderboardModalProps) {
  const [tab, setTab] = useState<"scores" | "duel">("scores");
  const [mapFilter, setMapFilter] = useState<string>("all");
  const [rows, setRows] = useState<ScoreRow[]>([]);
  const [loading, setLoading] = useState(false);

  const loadData = async (t: "scores" | "duel", m: string) => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/leaderboard?tab=${t}&map=${encodeURIComponent(m)}&limit=30`,
        { cache: "no-store" }
      );
      const data = await res.json();
      setRows(Array.isArray(data?.entries) ? data.entries : []);
    } catch {
      setRows([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) loadData(tab, mapFilter);
  }, [open, tab, mapFilter]);

  const top3 = rows.slice(0, 3);
  const rest = rows.slice(3);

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
            className="flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-sky-400/25 bg-[#071124]/95 text-slate-100 shadow-[0_24px_80px_rgba(0,0,0,0.8)]"
          >
            <div className="flex items-center justify-between border-b border-white/10 bg-[#050C1B] px-5 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-400/35 bg-amber-400/15 text-amber-300">
                  <Trophy className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-display text-xl font-bold text-white">
                    Papan Peringkat KakiGatal
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    Penjelajah terbaik Nusantara secara live
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playClick();
                    loadData(tab, mapFilter);
                  }}
                  aria-label="Segarkan"
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/12 bg-white/5 text-slate-300 hover:bg-white/15 hover:text-white cursor-pointer"
                >
                  <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                </button>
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

            <div className="space-y-3 border-b border-white/10 bg-[#050C1B]/60 px-5 py-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playClick();
                    setTab("scores");
                  }}
                  className={`flex items-center justify-center gap-2 rounded-xl border py-2 text-xs font-bold cursor-pointer ${
                    tab === "scores"
                      ? "border-sky-400/60 bg-sky-500/20 text-white"
                      : "border-white/10 bg-white/[0.03] text-slate-400 hover:text-white"
                  }`}
                >
                  <Trophy className="h-3.5 w-3.5 text-amber-300" />
                  <span>Top Skor Klasik</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playClick();
                    setTab("duel");
                  }}
                  className={`flex items-center justify-center gap-2 rounded-xl border py-2 text-xs font-bold cursor-pointer ${
                    tab === "duel"
                      ? "border-amber-400/60 bg-amber-400/20 text-white"
                      : "border-white/10 bg-white/[0.03] text-slate-400 hover:text-white"
                  }`}
                >
                  <Swords className="h-3.5 w-3.5 text-rose-400" />
                  <span>Peringkat Duel 1v1</span>
                </button>
              </div>

              {tab === "scores" && (
                <div className="flex gap-1.5 overflow-x-auto pb-1">
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playHover();
                      setMapFilter("all");
                    }}
                    className={`shrink-0 rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                      mapFilter === "all"
                        ? "border-sky-400 bg-sky-500/25 text-sky-200"
                        : "border-white/10 bg-white/[0.03] text-slate-400 hover:text-white"
                    }`}
                  >
                    Semua Peta
                  </button>
                  {MAP_ORDER.map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        audioEngine.playHover();
                        setMapFilter(id);
                      }}
                      className={`shrink-0 rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                        mapFilter === id
                          ? "border-sky-400 bg-sky-500/25 text-sky-200"
                          : "border-white/10 bg-white/[0.03] text-slate-400 hover:text-white"
                      }`}
                    >
                      {MAP_DEFINITIONS[id].shortName}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {loading && rows.length === 0 ? (
                <div className="py-16 text-center text-sm text-slate-400">
                  Memuat papan peringkat...
                </div>
              ) : rows.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02] py-14 px-6 text-center space-y-2">
                  <Crown className="mx-auto h-10 w-10 text-amber-400" />
                  <p className="font-display text-base font-bold text-white">
                    Belum ada skor tercatat di kategori ini!
                  </p>
                  <p className="text-xs text-slate-400">
                    Daftar akun & selesaikan 5 ronde untuk jadi juara #1 pertama di sini.
                  </p>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {top3.map((r, i) => {
                      const rankMeta = getPlayerRankFromXp(r.xp || 0);
                      const isMe = r.userId === currentUserId;
                      const podiumStyle =
                        i === 0
                          ? "border-amber-400/50 bg-gradient-to-b from-amber-500/18 to-amber-500/5"
                          : i === 1
                          ? "border-slate-300/35 bg-gradient-to-b from-slate-400/15 to-slate-400/5"
                          : "border-orange-400/35 bg-gradient-to-b from-orange-500/15 to-orange-500/5";

                      return (
                        <div
                          key={`${r.userId}-${i}`}
                          className={`relative flex flex-col items-center rounded-2xl border p-4 text-center ${podiumStyle} ${
                            isMe ? "ring-2 ring-sky-400" : ""
                          }`}
                        >
                          <div className="absolute left-3 top-3 rounded-md bg-white/10 px-2 py-0.5 font-mono text-[11px] font-black text-amber-300">
                            #{i + 1}
                          </div>
                          <AvatarPortrait config={r.avatar} size={62} alt={r.username} />
                          <div className="mt-2 font-display text-sm font-bold text-white truncate max-w-full">
                            {r.username}
                          </div>
                          <div className="text-[10px] text-sky-300">
                            Lv.{rankMeta.level} {rankMeta.title}
                          </div>
                          {tab === "scores" ? (
                            <>
                              <div className="mt-2 font-mono text-xl font-black text-white">
                                {(r.totalScore || 0).toLocaleString("id-ID")}
                              </div>
                              <div className="text-[10px] text-slate-400">
                                {MAP_DEFINITIONS[(r.mapId as keyof typeof MAP_DEFINITIONS) || "indonesia"]?.shortName || r.mapId} · ø{" "}
                                {formatDistanceId(r.avgDistanceKm || 0)}
                              </div>
                            </>
                          ) : (
                            <>
                              <div className="mt-2 font-mono text-xl font-black text-amber-300">
                                {r.duelRating || 1000}
                              </div>
                              <div className="text-[10px] text-slate-300">
                                {r.duelWins || 0}M / {r.duelLosses || 0}K
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {rest.length > 0 && (
                    <div className="space-y-1.5">
                      {rest.map((r, idx) => {
                        const rankNum = idx + 4;
                        const isMe = r.userId === currentUserId;
                        return (
                          <div
                            key={`${r.userId}-${rankNum}`}
                            className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 ${
                              isMe
                                ? "border-sky-400/60 bg-sky-500/15"
                                : "border-white/8 bg-white/[0.03]"
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span className="w-7 text-center font-mono text-xs font-bold text-slate-400">
                                #{rankNum}
                              </span>
                              <AvatarPortrait config={r.avatar} size={36} alt={r.username} />
                              <div className="min-w-0">
                                <div className="truncate font-display text-sm font-bold text-white">
                                  {r.username} {isMe ? "(Kamu)" : ""}
                                </div>
                                <div className="text-[10px] text-slate-400">
                                  {tab === "scores"
                                    ? `${MAP_DEFINITIONS[(r.mapId as keyof typeof MAP_DEFINITIONS) || "indonesia"]?.shortName || r.mapId} · rata-rata ${formatDistanceId(r.avgDistanceKm || 0)}`
                                    : `${r.duelWins || 0} Menang · ${r.duelLosses || 0} Kalah`}
                                </div>
                              </div>
                            </div>
                            <div className="font-mono text-sm font-black text-sky-300">
                              {tab === "scores"
                                ? (r.totalScore || 0).toLocaleString("id-ID")
                                : `${r.duelRating || 1000} ELO`}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
