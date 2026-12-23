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
    if (open) {
      loadData(tab, mapFilter);
    }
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
          className="fixed inset-0 z-[80] flex items-center justify-center bg-[#0E2A3B]/72 p-3 sm:p-5 backdrop-blur-[2px]"
        >
          <motion.div
            initial={{ scale: 0.92, y: 18, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.94, y: 12, opacity: 0 }}
            transition={{ type: "spring", stiffness: 320, damping: 26 }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border-[3px] border-[#0E2A3B] bg-[#FAF6EE] text-[#0E2A3B] shadow-[0_12px_0_#0E2A3B]"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b-2 border-[#0E2A3B]/12 bg-[#FFFDF9] px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl border-2 border-[#0E2A3B] bg-[#FFB800] shadow-[0_2px_0_#0E2A3B]">
                  <Trophy className="h-5 w-5 text-[#0E2A3B]" strokeWidth={2.5} />
                </div>
                <div>
                  <h2 className="font-display text-xl font-black text-[#0E2A3B]">
                    Papan Peringkat KakiGatal
                  </h2>
                  <p className="text-[11px] font-semibold text-[#4A6475]">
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
                  className="flex h-9 w-9 items-center justify-center rounded-xl border-2 border-[#0E2A3B] bg-white hover:bg-[#DDF4F5] cursor-pointer"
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
                  className="flex h-9 w-9 items-center justify-center rounded-xl border-2 border-[#0E2A3B] bg-white shadow-[0_2px_0_#0E2A3B] hover:bg-[#FFE8E0] cursor-pointer"
                >
                  <X className="h-4 w-4" strokeWidth={2.6} />
                </button>
              </div>
            </div>

            {/* Tabs & Map Filter */}
            <div className="space-y-3 border-b-2 border-[#0E2A3B]/10 bg-[#F3EDE0] px-5 py-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playClick();
                    setTab("scores");
                  }}
                  className={`flex items-center justify-center gap-2 rounded-xl border-2 py-2 text-xs font-extrabold transition-all cursor-pointer ${
                    tab === "scores"
                      ? "border-[#0E2A3B] bg-[#FF5A36] text-white shadow-[0_3px_0_#0E2A3B]"
                      : "border-[#0E2A3B]/15 bg-white text-[#4A6475]"
                  }`}
                >
                  <Trophy className="h-3.5 w-3.5" />
                  <span>Top Skor Klasik</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playClick();
                    setTab("duel");
                  }}
                  className={`flex items-center justify-center gap-2 rounded-xl border-2 py-2 text-xs font-extrabold transition-all cursor-pointer ${
                    tab === "duel"
                      ? "border-[#0E2A3B] bg-[#0EA5A4] text-white shadow-[0_3px_0_#0E2A3B]"
                      : "border-[#0E2A3B]/15 bg-white text-[#4A6475]"
                  }`}
                >
                  <Swords className="h-3.5 w-3.5" />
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
                    className={`shrink-0 rounded-lg border-2 px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                      mapFilter === "all"
                        ? "border-[#0E2A3B] bg-[#0E2A3B] text-[#FFB800]"
                        : "border-[#0E2A3B]/15 bg-white text-[#4A6475]"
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
                      className={`shrink-0 rounded-lg border-2 px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                        mapFilter === id
                          ? "border-[#0E2A3B] bg-[#0E2A3B] text-[#FFB800]"
                          : "border-[#0E2A3B]/15 bg-white text-[#4A6475]"
                      }`}
                    >
                      {MAP_DEFINITIONS[id].shortName}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {loading && rows.length === 0 ? (
                <div className="py-16 text-center text-sm font-bold text-[#4A6475]">
                  Memuat papan peringkat...
                </div>
              ) : rows.length === 0 ? (
                <div className="rounded-2xl border-2 border-dashed border-[#0E2A3B]/25 bg-white/70 py-14 px-6 text-center space-y-2">
                  <Crown className="mx-auto h-10 w-10 text-[#FFB800]" />
                  <p className="font-display text-base font-black text-[#0E2A3B]">
                    Belum ada skor tercatat di kategori ini!
                  </p>
                  <p className="text-xs font-medium text-[#4A6475]">
                    Daftar akun & selesaikan 5 ronde untuk jadi juara #1 pertama di sini.
                  </p>
                </div>
              ) : (
                <>
                  {/* Top 3 Podium Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {top3.map((r, i) => {
                      const rankMeta = getPlayerRankFromXp(r.xp || 0);
                      const isMe = r.userId === currentUserId;
                      const podiumBg =
                        i === 0
                          ? "bg-gradient-to-b from-[#FFF3C4] to-[#FFE082] border-[#0E2A3B]"
                          : i === 1
                          ? "bg-gradient-to-b from-[#F1F5F9] to-[#E2E8F0] border-[#0E2A3B]"
                          : "bg-gradient-to-b from-[#FFEDD5] to-[#FED7AA] border-[#0E2A3B]";

                      return (
                        <div
                          key={`${r.userId}-${i}`}
                          className={`relative flex flex-col items-center rounded-2xl border-2 p-4 text-center shadow-[0_4px_0_#0E2A3B] ${podiumBg} ${
                            isMe ? "ring-2 ring-[#FF5A36]" : ""
                          }`}
                        >
                          <div className="absolute -top-3 left-3 rounded-lg border-2 border-[#0E2A3B] bg-[#0E2A3B] px-2 py-0.5 font-mono text-[11px] font-black text-[#FFB800]">
                            #{i + 1}
                          </div>
                          <AvatarPortrait config={r.avatar} size={62} alt={r.username} />
                          <div className="mt-2 font-display text-sm font-black text-[#0E2A3B] truncate max-w-full">
                            {r.username}
                          </div>
                          <div className="text-[10px] font-bold text-[#4A6475]">
                            Lv.{rankMeta.level} {rankMeta.title}
                          </div>
                          {tab === "scores" ? (
                            <>
                              <div className="mt-2 font-mono text-xl font-black text-[#0E2A3B]">
                                {(r.totalScore || 0).toLocaleString("id-ID")}
                              </div>
                              <div className="text-[10px] font-semibold text-[#4A6475]">
                                {MAP_DEFINITIONS[(r.mapId as keyof typeof MAP_DEFINITIONS) || "indonesia"]?.shortName || r.mapId} · ø{" "}
                                {formatDistanceId(r.avgDistanceKm || 0)}
                              </div>
                            </>
                          ) : (
                            <>
                              <div className="mt-2 font-mono text-xl font-black text-[#0EA5A4]">
                                {r.duelRating || 1000}
                              </div>
                              <div className="text-[10px] font-bold text-[#4A6475]">
                                {r.duelWins || 0}M / {r.duelLosses || 0}K
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Remaining Ranked Rows */}
                  {rest.length > 0 && (
                    <div className="space-y-1.5">
                      {rest.map((r, idx) => {
                        const rankNum = idx + 4;
                        const isMe = r.userId === currentUserId;
                        return (
                          <div
                            key={`${r.userId}-${rankNum}`}
                            className={`flex items-center justify-between rounded-xl border-2 px-3.5 py-2.5 ${
                              isMe
                                ? "border-[#FF5A36] bg-[#FFF1EC]"
                                : "border-[#0E2A3B]/12 bg-white"
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span className="w-7 text-center font-mono text-xs font-black text-[#4A6475]">
                                #{rankNum}
                              </span>
                              <AvatarPortrait config={r.avatar} size={36} alt={r.username} />
                              <div className="min-w-0">
                                <div className="truncate font-display text-sm font-extrabold text-[#0E2A3B]">
                                  {r.username} {isMe ? "(Kamu)" : ""}
                                </div>
                                <div className="text-[10px] font-semibold text-[#64748B]">
                                  {tab === "scores"
                                    ? `${MAP_DEFINITIONS[(r.mapId as keyof typeof MAP_DEFINITIONS) || "indonesia"]?.shortName || r.mapId} · rata-rata ${formatDistanceId(r.avgDistanceKm || 0)}`
                                    : `${r.duelWins || 0} Menang · ${r.duelLosses || 0} Kalah`}
                                </div>
                              </div>
                            </div>
                            <div className="font-mono text-sm font-black text-[#0E2A3B]">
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
