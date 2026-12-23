"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  Check,
  Copy,
  Crown,
  Flame,
  Heart,
  MessageSquare,
  Play,
  Plus,
  Minus,
  RotateCcw,
  Send,
  Swords,
  Timer,
  Users,
} from "lucide-react";
import PanoramaViewer, { PanoramaViewerHandle } from "./PanoramaViewer";
import IndonesiaGuessMap, { GuessCoord } from "./IndonesiaGuessMap";
import ResultRevealMap, { RevealEntry } from "./ResultRevealMap";
import CompassBar from "./CompassBar";
import AudioControls from "./AudioControls";
import Avatar3DStage from "./Avatar3DStage";
import AvatarPortrait from "./AvatarPortrait";
import LobbyAtmosphereBackdrop from "./LobbyAtmosphereBackdrop";
import {
  ConfettiBurst,
  DuelVsIntroOverlay,
  RoundStingerOverlay,
} from "./MotionEffects";
import { AvatarConfig, PlayerProfile } from "@/lib/avatar";
import { formatDistanceId, MAP_DEFINITIONS, MapRegionId } from "@/lib/regions";
import { PanoZoomSize, RoadLink } from "@/lib/streetview";
import { audioEngine } from "@/lib/audio";

interface RoomPlayer {
  userId: string;
  username: string;
  avatar: AvatarConfig;
  isHost: boolean;
  hp: number;
  totalScore: number;
  lastDamage: number;
  duelRating: number;
  hasGuessed: boolean;
}

interface RoomMessage {
  id: string;
  userId: string;
  username: string;
  avatar: AvatarConfig;
  message: string;
  createdAt: string;
}

interface RoomGuess {
  userId: string;
  username: string;
  avatar: AvatarConfig;
  guessLat: number | null;
  guessLng: number | null;
  distanceKm: number;
  score: number;
}

interface RoomState {
  id: string;
  code: string;
  roomType: "party" | "duel";
  mapId: MapRegionId;
  hostUserId: string;
  maxPlayers: number;
  totalRounds: number;
  roundDurationSec: number;
  status: "waiting" | "playing" | "reveal" | "finished";
  currentRound: number;
  serverNow: string;
  roundDeadlineAt: string | null;
  winnerUserId: string | null;
  players: RoomPlayer[];
  messages?: RoomMessage[];
  round: {
    roundNumber: number;
    panoId: string;
    panoHeading: number;
    tileSize: number;
    zoomSizes: PanoZoomSize[];
    links: RoadLink[];
    multiplier: number;
    actual?: {
      lat: number;
      lng: number;
      city: string;
      province: string;
      addressLabel: string;
    };
  } | null;
  guesses: RoomGuess[];
}

const PLAYER_COLORS = [
  "#EF4444",
  "#38BDF8",
  "#F59E0B",
  "#A855F7",
  "#EC4899",
  "#22C55E",
  "#F97316",
  "#14B8A6",
];

const QUICK_CHATS = ["👋 Halo!", "🔥 Gas mulai!", "📍 Sulut yok!", "😂 GG!"];

interface MultiplayerRoomViewProps {
  code: string;
  user: PlayerProfile;
  onExit: () => void;
  onRefreshUser: () => void;
}

export default function MultiplayerRoomView({
  code,
  user,
  onExit,
  onRefreshUser,
}: MultiplayerRoomViewProps) {
  const [room, setRoom] = useState<RoomState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [startingRound, setStartingRound] = useState(false);

  // Lobby Chat State
  const [chatText, setChatText] = useState("");
  const [sendingChat, setSendingChat] = useState(false);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const lastMsgCountRef = useRef(0);

  // Street View state inside current multiplayer round
  const viewerRef = useRef<PanoramaViewerHandle | null>(null);
  const [activePanoId, setActivePanoId] = useState("");
  const [activeHeading, setActiveHeading] = useState(0);
  const [activeTileSize, setActiveTileSize] = useState(512);
  const [activeZoomSizes, setActiveZoomSizes] = useState<PanoZoomSize[]>([]);
  const [activeLinks, setActiveLinks] = useState<RoadLink[]>([]);
  const [preserveCompass, setPreserveCompass] = useState(false);
  const [isStepping, setIsStepping] = useState(false);
  const [compassDeg, setCompassDeg] = useState(0);

  const [guess, setGuess] = useState<GuessCoord | null>(null);
  const [submittingGuess, setSubmittingGuess] = useState(false);
  const [mobileMapOpen, setMobileMapOpen] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(60);
  const [showPodium, setShowPodium] = useState(false);
  const [showStinger, setShowStinger] = useState(false);
  const [showDuelVs, setShowDuelVs] = useState(false);

  const lastRoundSeenRef = useRef(0);
  const lastStatusRef = useRef<string>("waiting");
  const duelVsShownRef = useRef(false);
  const autoStartTriggeredRef = useRef(false);
  const clockSkewMsRef = useRef(0);

  const fetchState = useCallback(async () => {
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(code)}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "Room tidak tersedia.");
        return;
      }
      const next: RoomState = data.room;
      if (next.serverNow) {
        clockSkewMsRef.current = Date.now() - new Date(next.serverNow).getTime();
      }
      setRoom(next);
    } catch {
      // transient network blip
    }
  }, [code]);

  useEffect(() => {
    fetchState();
    const id = window.setInterval(fetchState, 1400);
    return () => window.clearInterval(id);
  }, [fetchState]);

  // Auto-scroll chat & play subtle hover pip when new chat message arrives
  useEffect(() => {
    const msgs = room?.messages || [];
    if (msgs.length > lastMsgCountRef.current) {
      if (lastMsgCountRef.current > 0) {
        audioEngine.playHover();
      }
      lastMsgCountRef.current = msgs.length;
      if (chatScrollRef.current) {
        chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
      }
    }
  }, [room?.messages]);

  const sendChatMessage = async (textOverride?: string) => {
    const content = (textOverride ?? chatText).trim();
    if (!content || sendingChat) return;
    setSendingChat(true);
    audioEngine.playClick();
    if (!textOverride) setChatText("");
    try {
      await fetch(`/api/rooms/${encodeURIComponent(code)}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: content }),
      });
      await fetchState();
    } finally {
      setSendingChat(false);
    }
  };

  const startNextRound = useCallback(
    async (roundNumber: number) => {
      if (startingRound) return;
      setStartingRound(true);
      try {
        await fetch(`/api/rooms/${encodeURIComponent(code)}/start`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ roundNumber }),
        });
        await fetchState();
      } finally {
        setStartingRound(false);
      }
    },
    [code, fetchState, startingRound]
  );

  useEffect(() => {
    if (!room) return;
    if (
      room.roomType === "duel" &&
      room.status === "waiting" &&
      room.players.length >= 2 &&
      room.hostUserId === user.id &&
      !autoStartTriggeredRef.current
    ) {
      autoStartTriggeredRef.current = true;
      startNextRound(1);
    }
  }, [room, user.id, startNextRound]);

  useEffect(() => {
    if (!room) return;
    if (
      room.roomType === "duel" &&
      room.status === "playing" &&
      room.currentRound === 1 &&
      room.players.length >= 2 &&
      !duelVsShownRef.current
    ) {
      duelVsShownRef.current = true;
      setShowDuelVs(true);
      audioEngine.playRoundIntro();
      window.setTimeout(() => setShowDuelVs(false), 2100);
    }

    if (room.status === "playing" && room.round && room.currentRound !== lastRoundSeenRef.current) {
      lastRoundSeenRef.current = room.currentRound;
      setActivePanoId(room.round.panoId);
      setActiveHeading(room.round.panoHeading);
      setActiveTileSize(room.round.tileSize);
      setActiveZoomSizes(room.round.zoomSizes);
      setActiveLinks(room.round.links);
      setPreserveCompass(false);
      setCompassDeg(room.round.panoHeading);
      setGuess(null);
      setMobileMapOpen(false);
      setShowPodium(false);

      if (!(room.roomType === "duel" && room.currentRound === 1)) {
        setShowStinger(true);
        audioEngine.playRoundIntro();
        window.setTimeout(() => setShowStinger(false), 1150);
      }
    }

    if (
      (room.status === "reveal" || room.status === "finished") &&
      lastStatusRef.current === "playing"
    ) {
      const myGuess = room.guesses.find((g) => g.userId === user.id);
      audioEngine.playReveal(myGuess?.score || 0);
      if (room.roomType === "duel") {
        const maxDmg = Math.max(0, ...room.players.map((p) => p.lastDamage));
        if (maxDmg > 0) {
          window.setTimeout(() => audioEngine.playDuelHit(maxDmg >= 1800), 320);
        }
      }
      if (room.status === "finished") onRefreshUser();
    }

    lastStatusRef.current = room.status;
  }, [room, user.id, onRefreshUser]);

  useEffect(() => {
    if (!room || room.status !== "playing" || !room.roundDeadlineAt) return;
    const tick = () => {
      const deadlineMs = new Date(room.roundDeadlineAt!).getTime() + clockSkewMsRef.current;
      const rem = Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000));
      setSecondsLeft((prev) => {
        if (rem !== prev && rem > 0 && rem <= 10) {
          audioEngine.playTimerTick(rem <= 5);
        }
        return rem;
      });
    };
    tick();
    const id = window.setInterval(tick, 350);
    return () => window.clearInterval(id);
  }, [room]);

  const handleStep = useCallback(async (stepToken: string) => {
    setIsStepping(true);
    audioEngine.playStep();
    try {
      const res = await fetch("/api/step", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stepToken }),
      });
      if (!res.ok) return;
      const data = await res.json();
      setPreserveCompass(true);
      setActivePanoId(data.panoId);
      setActiveHeading(data.heading);
      setActiveTileSize(data.tileSize);
      setActiveZoomSizes(data.zoomSizes);
      setActiveLinks(data.links);
    } finally {
      setIsStepping(false);
    }
  }, []);

  const handleSubmitGuess = useCallback(async () => {
    if (!room || !guess || submittingGuess) return;
    setSubmittingGuess(true);
    audioEngine.playClick();
    try {
      await fetch(`/api/rooms/${encodeURIComponent(code)}/guess`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roundNumber: room.currentRound,
          guessLat: guess.lat,
          guessLng: guess.lng,
          mapId: room.mapId,
        }),
      });
      setMobileMapOpen(false);
      await fetchState();
    } finally {
      setSubmittingGuess(false);
    }
  }, [room, guess, submittingGuess, code, fetchState]);

  const handleLeave = async () => {
    audioEngine.playClick();
    await fetch(`/api/rooms/${encodeURIComponent(code)}`, { method: "DELETE" }).catch(() => {});
    onExit();
  };

  const handleCopyInvite = async () => {
    audioEngine.playClick();
    const url =
      typeof window !== "undefined" ? `${window.location.origin}/?room=${code}` : code;
    try {
      await navigator.clipboard.writeText(
        `Ayo mabar KakiGatal bareng aku! Kode Room: ${code}\n${url}`
      );
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // ignore
    }
  };

  const mapDef = room
    ? MAP_DEFINITIONS[room.mapId] || MAP_DEFINITIONS.indonesia
    : MAP_DEFINITIONS.indonesia;
  const isHost = room?.hostUserId === user.id;
  const mePlayer = room?.players.find((p) => p.userId === user.id);
  const myLocked = Boolean(mePlayer?.hasGuessed);

  const revealEntries: RevealEntry[] = useMemo(() => {
    if (!room || !room.round?.actual) return [];
    const actual = room.round.actual;
    return room.guesses.map((g, i) => ({
      roundNumber: room.currentRound,
      actual: {
        lat: actual.lat,
        lng: actual.lng,
        addressLabel: actual.addressLabel,
      },
      guess:
        g.guessLat !== null && g.guessLng !== null
          ? { lat: g.guessLat, lng: g.guessLng }
          : null,
      distanceLabel: formatDistanceId(g.distanceKm),
      score: g.score,
      playerLabel: g.username,
      markerColor: PLAYER_COLORS[i % PLAYER_COLORS.length],
    }));
  }, [room]);

  if (error) {
    return (
      <div className="relative flex min-h-[100dvh] flex-col items-center justify-center bg-[#051923] p-6 text-center text-white">
        <LobbyAtmosphereBackdrop />
        <div className="relative z-10 max-w-sm space-y-4 rounded-3xl border border-teal-400/30 bg-[#071D2A]/95 p-6 backdrop-blur-md">
          <p className="font-display text-lg font-bold">{error}</p>
          <button
            type="button"
            onClick={onExit}
            className="w-full rounded-xl bg-sky-500 py-3 font-display text-sm font-bold text-[#041022] cursor-pointer"
          >
            Kembali ke Menu Utama
          </button>
        </div>
      </div>
    );
  }

  if (!room) {
    return (
      <div className="relative flex min-h-[100dvh] flex-col items-center justify-center bg-[#051923] text-white">
        <LobbyAtmosphereBackdrop />
        <div className="relative z-10 rounded-2xl border border-teal-400/30 bg-[#071D2A]/90 px-6 py-4 font-display text-sm font-bold">
          Menghubungkan ke Lobby {code}...
        </div>
      </div>
    );
  }

  // ==================== 1. DISTINCT LOBBY ROOM WITH LIVE CHAT ====================
  if (room.status === "waiting") {
    const canStart =
      room.roomType === "duel" ? room.players.length >= 2 : room.players.length >= 1;
    const messages = room.messages || [];

    return (
      <section className="relative flex min-h-[100dvh] flex-col text-slate-100">
        {/* Distinct Tactical Archipelago Radar Backdrop (Different from Space+Earth Main Menu!) */}
        <LobbyAtmosphereBackdrop />

        <header className="relative z-20 flex items-center justify-between px-4 sm:px-8 py-4">
          <button
            type="button"
            onClick={handleLeave}
            className="flex items-center gap-2 rounded-xl border border-teal-300/25 bg-[#071E2C]/85 px-3.5 py-2 text-xs font-bold text-slate-100 backdrop-blur-md hover:bg-teal-500/20 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Keluar Lobby</span>
          </button>

          <div className="flex items-center gap-2">
            <div className="hidden sm:flex items-center gap-2 rounded-xl border border-amber-400/30 bg-[#071E2C]/85 px-3 py-1.5 font-mono text-xs font-bold text-amber-300">
              <span>KODE:</span>
              <span className="tracking-[0.2em] text-white">{room.code}</span>
            </div>
            <AudioControls />
          </div>
        </header>

        <div className="relative z-20 mx-auto my-auto grid w-full max-w-6xl grid-cols-1 lg:grid-cols-[1.35fr_0.85fr] gap-5 px-4 sm:px-8 pb-8">
          {/* LEFT: Room Info + 3D Voxel Players + Start Trigger */}
          <div className="flex flex-col gap-5">
            {/* Room Header Banner */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-3xl border border-teal-400/25 bg-[#061B27]/88 p-5 backdrop-blur-md shadow-2xl">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 rounded-lg bg-teal-500/20 border border-teal-400/35 px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-teal-200">
                  {room.roomType === "duel" ? (
                    <>
                      <Swords className="h-3.5 w-3.5 text-amber-300" />
                      <span>DUEL 1V1 · 6.000 HP</span>
                    </>
                  ) : (
                    <>
                      <Users className="h-3.5 w-3.5 text-teal-300" />
                      <span>MABAR PARTY · {room.totalRounds} RONDE</span>
                    </>
                  )}
                </div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
                  Arena {mapDef.name}
                </h1>
                <p className="text-xs text-slate-300">
                  {room.roundDurationSec} detik / ronde · Lokasi Google Street View 100% sama
                </p>
              </div>

              <div className="flex flex-col items-stretch sm:items-end gap-2">
                <div className="rounded-2xl border border-amber-400/40 bg-amber-400/10 px-4 py-2 text-center">
                  <div className="text-[9px] font-bold uppercase tracking-widest text-amber-200/80">
                    Kode Undang
                  </div>
                  <div className="font-mono text-2xl font-black tracking-[0.22em] text-amber-300">
                    {room.code}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCopyInvite}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-teal-500 px-4 py-2 text-xs font-bold text-[#04141D] hover:bg-teal-400 cursor-pointer"
                >
                  {copiedCode ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedCode ? "Link Disalin!" : "Salin Kode & Link"}</span>
                </button>
              </div>
            </div>

            {/* 3D Voxel Players Showcase Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {room.players.map((p, idx) => (
                <motion.div
                  key={p.userId}
                  initial={{ scale: 0.92, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  className="relative flex flex-col items-center rounded-2xl border border-teal-400/20 bg-[#061B27]/82 p-3 text-center backdrop-blur-md"
                >
                  {p.isHost && (
                    <span className="absolute right-2 top-2 rounded-md bg-amber-400/20 border border-amber-400/40 px-1.5 py-0.5 font-mono text-[9px] font-bold text-amber-300">
                      HOST
                    </span>
                  )}
                  {idx < 3 ? (
                    <Avatar3DStage
                      config={p.avatar}
                      interactive={false}
                      className="h-36 w-36"
                    />
                  ) : (
                    <div className="my-5">
                      <AvatarPortrait config={p.avatar} size={82} alt={p.username} />
                    </div>
                  )}
                  <div className="font-display text-sm font-bold text-white truncate max-w-full">
                    {p.username}
                  </div>
                  <div className="font-mono text-[10px] text-teal-300">
                    Rating {p.duelRating}
                  </div>
                </motion.div>
              ))}

              {room.players.length < room.maxPlayers && (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-teal-400/25 bg-[#061B27]/45 p-5 text-center min-h-[190px]">
                  <Users className="h-7 w-7 text-teal-400/60 animate-pulse" />
                  <p className="mt-2 text-xs font-semibold text-slate-300">
                    {room.roomType === "duel"
                      ? "Menunggu lawan..."
                      : `Slot kosong (${room.players.length}/${room.maxPlayers})`}
                  </p>
                </div>
              )}
            </div>

            {/* Start Match CTA */}
            <div>
              {isHost ? (
                <button
                  type="button"
                  disabled={!canStart || startingRound}
                  onClick={() => startNextRound(1)}
                  className="flex w-full items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 px-8 py-4 font-display text-base font-black text-[#041022] shadow-[0_0_32px_rgba(245,158,11,0.35)] hover:brightness-110 disabled:opacity-45 cursor-pointer"
                >
                  <Play className="h-5 w-5 fill-current" />
                  <span>
                    {startingRound
                      ? "Menyiapkan Google Street View..."
                      : room.roomType === "duel" && room.players.length < 2
                      ? "Menunggu Lawan Bergabung (1/2)..."
                      : "MULAI PERTANDINGAN"}
                  </span>
                </button>
              ) : (
                <div className="rounded-2xl border border-amber-400/30 bg-amber-400/10 px-6 py-3.5 text-center font-display text-sm font-bold text-amber-200">
                  Menunggu Host memulai pertandingan...
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: LIVE LOBBY CHAT PANEL */}
          <aside className="flex h-[460px] lg:h-[580px] flex-col overflow-hidden rounded-3xl border border-teal-400/25 bg-[#051620]/90 backdrop-blur-md shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3.5">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-teal-300" />
                <span className="font-display text-sm font-bold text-white">
                  Obrolan Lobby ({room.players.length} Online)
                </span>
              </div>
              <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34D399]" />
            </div>

            {/* Messages Scroll Feed */}
            <div
              ref={chatScrollRef}
              className="flex-1 overflow-y-auto p-4 space-y-3"
            >
              {messages.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center text-xs text-slate-400 px-4">
                  <MessageSquare className="h-7 w-7 text-teal-400/40 mb-2" />
                  <p>Belum ada pesan. Sapa teman satu lobby sebelum ronde dimulai!</p>
                </div>
              ) : (
                messages.map((m) => {
                  const isMine = m.userId === user.id;
                  return (
                    <div
                      key={m.id}
                      className={`flex items-start gap-2.5 ${isMine ? "flex-row-reverse" : ""}`}
                    >
                      <AvatarPortrait config={m.avatar} size={30} alt={m.username} />
                      <div
                        className={`max-w-[78%] rounded-2xl px-3 py-2 text-xs ${
                          isMine
                            ? "bg-teal-500/25 border border-teal-400/40 text-white rounded-tr-sm"
                            : "bg-white/[0.06] border border-white/10 text-slate-100 rounded-tl-sm"
                        }`}
                      >
                        <div className="mb-0.5 text-[10px] font-bold text-teal-300">
                          {m.username}
                        </div>
                        <p className="break-words leading-relaxed">{m.message}</p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Quick Chat Chips */}
            <div className="flex gap-1.5 overflow-x-auto border-t border-white/8 px-3 py-2">
              {QUICK_CHATS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => sendChatMessage(q)}
                  className="shrink-0 rounded-full border border-teal-400/25 bg-teal-500/10 px-2.5 py-1 text-[10px] font-semibold text-teal-200 hover:bg-teal-500/25 cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>

            {/* Chat Input Form */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendChatMessage();
              }}
              className="flex items-center gap-2 border-t border-white/10 p-3 bg-[#04111A]"
            >
              <input
                type="text"
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder="Ketik pesan ke lobby..."
                maxLength={200}
                className="flex-1 rounded-xl border border-white/12 bg-white/[0.05] px-3.5 py-2 text-xs text-white placeholder:text-slate-400 focus:border-teal-400 focus:outline-none"
              />
              <button
                type="submit"
                disabled={sendingChat || !chatText.trim()}
                aria-label="Kirim pesan"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-500 text-[#04141D] hover:bg-teal-400 disabled:opacity-40 cursor-pointer"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </aside>
        </div>
      </section>
    );
  }

  // ==================== 2. ACTIVE MULTIPLAYER GAMEPLAY ====================
  if (room.status === "playing" && room.round) {
    return (
      <section className="relative h-[100dvh] w-full overflow-hidden bg-[#050B18]">
        {room.roomType === "duel" && room.players.length >= 2 && (
          <DuelVsIntroOverlay
            visible={showDuelVs}
            left={room.players[0]}
            right={room.players[1]}
            mapName={mapDef.shortName}
          />
        )}
        <RoundStingerOverlay
          visible={showStinger}
          roundNumber={room.currentRound}
          totalRounds={room.totalRounds}
          mapName={mapDef.name}
          subtitle={room.roomType === "duel" ? "Duel 1v1 Live" : "Mabar Party"}
          multiplier={room.round.multiplier}
        />

        <PanoramaViewer
          ref={viewerRef}
          panoId={activePanoId}
          panoHeading={activeHeading}
          tileSize={activeTileSize}
          zoomSizes={activeZoomSizes}
          links={activeLinks}
          allowMove
          allowPanZoom
          isStepping={isStepping}
          preserveCompass={preserveCompass}
          onHeadingChange={(deg) => setCompassDeg(deg)}
          onStep={handleStep}
        />

        {room.roomType === "duel" && room.players.length >= 2 ? (
          <div className="fixed inset-x-3 top-3 z-30 mx-auto flex max-w-4xl items-center justify-between gap-2">
            <div className="flex flex-1 items-center gap-2 rounded-2xl border border-sky-400/35 bg-[#071124]/90 px-3 py-1.5 backdrop-blur-md shadow-lg">
              <AvatarPortrait config={room.players[0].avatar} size={34} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1 text-xs font-bold text-white">
                  <span className="truncate">{room.players[0].username}</span>
                  <span className="font-mono text-sky-300">
                    {room.players[0].hp.toLocaleString("id-ID")}
                  </span>
                </div>
                <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full bg-emerald-400 transition-all duration-500"
                    style={{ width: `${Math.min(100, (room.players[0].hp / 6000) * 100)}%` }}
                  />
                </div>
              </div>
              {room.players[0].hasGuessed && (
                <span className="rounded-md bg-emerald-500 px-1.5 py-0.5 text-[9px] font-black text-[#041022]">
                  SIAP
                </span>
              )}
            </div>

            <div className="flex shrink-0 flex-col items-center rounded-2xl border border-amber-400/40 bg-[#071124]/95 px-3.5 py-1 text-center shadow-lg">
              <div className="flex items-center gap-1 font-mono text-sm font-black text-amber-300">
                <Timer className="h-3.5 w-3.5" />
                <span className={secondsLeft <= 10 ? "text-rose-400 animate-pulse" : ""}>
                  {secondsLeft}d
                </span>
              </div>
              <div className="font-mono text-[9px] font-bold text-slate-300">
                R{room.currentRound} · {room.round.multiplier}x
              </div>
            </div>

            <div className="flex flex-1 items-center gap-2 rounded-2xl border border-rose-400/35 bg-[#071124]/90 px-3 py-1.5 backdrop-blur-md shadow-lg">
              {room.players[1].hasGuessed && (
                <span className="rounded-md bg-emerald-500 px-1.5 py-0.5 text-[9px] font-black text-[#041022]">
                  SIAP
                </span>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1 text-xs font-bold text-white">
                  <span className="font-mono text-rose-300">
                    {room.players[1].hp.toLocaleString("id-ID")}
                  </span>
                  <span className="truncate">{room.players[1].username}</span>
                </div>
                <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="ml-auto h-full bg-rose-500 transition-all duration-500"
                    style={{ width: `${Math.min(100, (room.players[1].hp / 6000) * 100)}%` }}
                  />
                </div>
              </div>
              <AvatarPortrait config={room.players[1].avatar} size={34} />
            </div>
          </div>
        ) : (
          <div className="fixed inset-x-3 top-3 z-30 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 rounded-2xl border border-sky-400/30 bg-[#071124]/90 px-3.5 py-2 text-xs font-bold text-white backdrop-blur-md">
              <span className="text-sky-300">MABAR {room.code}</span>
              <span>·</span>
              <span>
                R{room.currentRound}/{room.totalRounds}
              </span>
              <span>·</span>
              <span className={`font-mono ${secondsLeft <= 10 ? "text-rose-400 animate-pulse" : "text-amber-300"}`}>
                {secondsLeft}d
              </span>
            </div>

            <div className="hidden md:flex items-center gap-1.5">
              {room.players.map((p) => (
                <div
                  key={p.userId}
                  className={`flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                    p.hasGuessed
                      ? "border-emerald-400/60 bg-emerald-500/20 text-emerald-200"
                      : "border-white/15 bg-[#071124]/85 text-slate-200"
                  }`}
                >
                  <AvatarPortrait config={p.avatar} size={20} />
                  <span>{p.username}</span>
                </div>
              ))}
            </div>

            <AudioControls />
          </div>
        )}

        <div className="pointer-events-none fixed left-1/2 top-[68px] z-20 -translate-x-1/2">
          <CompassBar headingDeg={compassDeg} />
        </div>

        {myLocked && (
          <div className="fixed bottom-24 left-1/2 z-30 -translate-x-1/2 rounded-2xl border border-amber-400/50 bg-[#071124]/92 px-5 py-2.5 font-display text-xs font-bold text-amber-200 shadow-2xl backdrop-blur-md">
            Tebakan terkunci! Menunggu pemain lain ({room.players.filter((p) => p.hasGuessed).length}/{room.players.length})...
          </div>
        )}

        <div className="fixed left-3 sm:left-4 bottom-20 md:bottom-4 z-20 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => viewerRef.current?.zoomIn()}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-[#071124]/85 text-white backdrop-blur-md hover:bg-sky-500 hover:text-[#041022] cursor-pointer"
            aria-label="Perbesar"
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => viewerRef.current?.zoomOut()}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-[#071124]/85 text-white backdrop-blur-md hover:bg-sky-500 hover:text-[#041022] cursor-pointer"
            aria-label="Perkecil"
          >
            <Minus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => viewerRef.current?.resetView()}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-[#071124]/85 text-white backdrop-blur-md hover:bg-sky-500 hover:text-[#041022] cursor-pointer"
            aria-label="Reset arah"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>

        <IndonesiaGuessMap
          mapId={room.mapId}
          guess={guess}
          onSelectGuess={(coord) => {
            if (myLocked) return;
            audioEngine.playPinDrop();
            setGuess(coord);
          }}
          onConfirmGuess={handleSubmitGuess}
          disabled={myLocked || submittingGuess}
          submitting={submittingGuess}
          mobileOpen={mobileMapOpen}
          onMobileOpenChange={(o) => {
            audioEngine.playClick();
            setMobileMapOpen(o);
          }}
        />
      </section>
    );
  }

  // ==================== 3. FINAL PODIUM SCREEN ====================
  if (room.status === "finished" && showPodium) {
    const sorted = [...room.players].sort((a, b) =>
      room.roomType === "duel"
        ? b.hp - a.hp || b.totalScore - a.totalScore
        : b.totalScore - a.totalScore
    );
    const champ = sorted[0];
    const iWon = champ?.userId === user.id;

    return (
      <section className="relative flex min-h-[100dvh] flex-col items-center justify-center p-4 sm:p-6 text-white">
        <LobbyAtmosphereBackdrop />
        <ConfettiBurst active={iWon || sorted.length > 0} />

        <motion.div
          initial={{ scale: 0.92, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="relative z-10 w-full max-w-2xl rounded-3xl border border-amber-400/35 bg-[#061B27]/92 p-6 text-center backdrop-blur-md shadow-2xl space-y-5"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/40 bg-amber-400/15 px-4 py-1 font-display text-xs font-bold uppercase tracking-wider text-amber-300">
            <Crown className="h-4 w-4" />
            <span>{room.roomType === "duel" ? "Hasil Duel 1v1" : "Podium Mabar"}</span>
          </div>

          <h1 className="font-display text-3xl sm:text-4xl font-black text-white">
            {iWon ? "KAMU JUARA! 🎉" : `${champ?.username} MENANG!`}
          </h1>

          {champ && (
            <div className="mx-auto flex flex-col items-center">
              <Avatar3DStage
                config={champ.avatar}
                animation="celebrate"
                interactive
                className="h-56 w-56"
              />
            </div>
          )}

          <div className="space-y-2 text-left">
            {sorted.map((p, idx) => (
              <div
                key={p.userId}
                className={`flex items-center justify-between rounded-2xl border px-4 py-2.5 ${
                  idx === 0
                    ? "border-amber-400/50 bg-amber-400/15"
                    : "border-white/10 bg-white/[0.04]"
                }`}
              >
                <div className="flex items-center gap-3">
                  <span className="font-mono text-sm font-black text-amber-300">#{idx + 1}</span>
                  <AvatarPortrait config={p.avatar} size={36} />
                  <div>
                    <div className="font-display text-sm font-bold text-white">
                      {p.username} {p.userId === user.id ? "(Kamu)" : ""}
                    </div>
                    <div className="text-[11px] text-slate-300">
                      Total Skor: {p.totalScore.toLocaleString("id-ID")}
                    </div>
                  </div>
                </div>
                {room.roomType === "duel" ? (
                  <div className="flex items-center gap-1 font-mono text-sm font-black text-rose-400">
                    <Heart className="h-4 w-4 fill-current" />
                    <span>{p.hp.toLocaleString("id-ID")}</span>
                  </div>
                ) : (
                  <div className="font-mono text-base font-black text-teal-300">
                    {p.totalScore.toLocaleString("id-ID")} pts
                  </div>
                )}
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={onExit}
            className="w-full rounded-2xl bg-gradient-to-r from-sky-500 to-blue-600 py-3.5 font-display text-base font-bold text-white shadow-[0_0_24px_rgba(56,189,248,0.35)] hover:brightness-110 cursor-pointer"
          >
            Kembali ke Menu Utama
          </button>
        </motion.div>
      </section>
    );
  }

  // ==================== 4. FULL-BLEED OPEN REVEAL MAP (ZERO SPLIT CUTOFF!) ====================
  return (
    <section className="relative h-[100dvh] w-full overflow-hidden bg-[#050B18] text-white">
      {/* 100% Full-Screen Open Google Maps Reveal! */}
      <ResultRevealMap entries={revealEntries} className="h-full w-full" />

      {/* Top Floating Location Pill */}
      <div className="pointer-events-none fixed left-4 top-4 right-4 z-[500] flex items-center justify-between gap-2">
        <div className="rounded-2xl border border-sky-400/35 bg-[#071124]/92 px-4 py-2 backdrop-blur-md shadow-2xl">
          <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-sky-300">
            Ronde {room.currentRound} / {room.totalRounds} · Lokasi Sebenarnya
          </div>
          <div className="font-display text-sm sm:text-base font-bold text-white">
            {room.round?.actual?.addressLabel || mapDef.name}
          </div>
        </div>
      </div>

      {/* Floating Bottom Overlay Card (Map remains completely open behind!) */}
      <motion.div
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: "spring", stiffness: 280, damping: 24 }}
        className="fixed bottom-4 left-1/2 z-[500] w-[94vw] max-w-3xl -translate-x-1/2 rounded-3xl border border-sky-400/35 bg-[#071124]/92 p-4 backdrop-blur-md shadow-[0_20px_60px_rgba(0,0,0,0.75)] space-y-3"
      >
        <div className="max-h-40 overflow-y-auto space-y-2 pr-1">
          {room.guesses.map((g, i) => {
            const pObj = room.players.find((p) => p.userId === g.userId);
            const tookDmg = pObj?.lastDamage || 0;
            return (
              <div
                key={g.userId}
                className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.04] px-3.5 py-2"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="h-3.5 w-3.5 shrink-0 rounded-full border border-white"
                    style={{ backgroundColor: PLAYER_COLORS[i % PLAYER_COLORS.length] }}
                  />
                  <AvatarPortrait config={g.avatar} size={32} />
                  <div className="min-w-0">
                    <div className="truncate font-display text-sm font-bold text-white">
                      {g.username}
                    </div>
                    <div className="text-xs text-slate-300">
                      Jarak: {g.guessLat !== null ? formatDistanceId(g.distanceKm) : "Waktu habis"}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  {room.roomType === "duel" && tookDmg > 0 && (
                    <motion.span
                      initial={{ scale: 1.8, rotate: -8 }}
                      animate={{ scale: 1, rotate: 0 }}
                      className="flex items-center gap-1 rounded-lg bg-rose-500 px-2.5 py-0.5 font-mono text-xs font-black text-white shadow"
                    >
                      <Flame className="h-3.5 w-3.5" />-{tookDmg.toLocaleString("id-ID")} HP
                    </motion.span>
                  )}
                  <div className="text-right">
                    <div className="font-mono text-base font-black text-emerald-400">
                      +{g.score.toLocaleString("id-ID")}
                    </div>
                    {room.roomType === "duel" && pObj && (
                      <div className="font-mono text-[10px] text-slate-300">
                        Sisa {pObj.hp.toLocaleString("id-ID")} HP
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex justify-center">
          {room.status === "finished" ? (
            <button
              type="button"
              onClick={() => {
                audioEngine.playSummaryFanfare(20000);
                setShowPodium(true);
              }}
              className="flex w-full sm:w-auto items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 px-8 py-3 font-display text-sm sm:text-base font-black text-[#041022] shadow-lg cursor-pointer"
            >
              <Crown className="h-5 w-5" />
              <span>Lihat Podium Kemenangan!</span>
            </button>
          ) : isHost ? (
            <button
              type="button"
              disabled={startingRound}
              onClick={() => startNextRound(room.currentRound + 1)}
              className="flex w-full sm:w-auto items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-sky-500 to-blue-600 px-8 py-3 font-display text-sm sm:text-base font-bold text-white shadow-[0_0_24px_rgba(56,189,248,0.35)] disabled:opacity-50 cursor-pointer"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>
                {startingRound
                  ? "Menyiapkan Ronde Berikutnya..."
                  : `Lanjut Ronde ${room.currentRound + 1}`}
              </span>
            </button>
          ) : (
            <div className="rounded-xl border border-amber-400/30 bg-amber-400/10 px-5 py-2 text-xs font-bold text-amber-200">
              Menunggu Host lanjut ke Ronde {room.currentRound + 1}...
            </div>
          )}
        </div>
      </motion.div>
    </section>
  );
}
