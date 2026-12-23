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
  Play,
  Plus,
  Minus,
  RotateCcw,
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
  "#FF5A36",
  "#0EA5A4",
  "#FFB800",
  "#8B5CF6",
  "#EC4899",
  "#2563EB",
  "#F97316",
  "#14B8A6",
];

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

  // Guess & UI state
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

  // Poll room state smoothly every 1.4s
  useEffect(() => {
    fetchState();
    const id = window.setInterval(fetchState, 1400);
    return () => window.clearInterval(id);
  }, [fetchState]);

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

  // Auto-start public Duel 1v1 the moment 2 players are matched!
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

  // React to round transitions (stingers, Duel VS screen, Street View pano sync, reveal SFX)
  useEffect(() => {
    if (!room) return;

    // Show Duel VS animation once when round 1 starts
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

    // New round started -> sync Street View panorama & fire Round Stinger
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

    // Transition into reveal / finished -> play juicy reveal & Duel damage SFX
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
      if (room.status === "finished") {
        onRefreshUser();
      }
    }

    lastStatusRef.current = room.status;
  }, [room, user.id, onRefreshUser]);

  // Smooth local countdown synced to server deadline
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
      typeof window !== "undefined"
        ? `${window.location.origin}/?room=${code}`
        : code;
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
      <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#FAF6EE] p-6 text-center text-[#0E2A3B]">
        <div className="max-w-sm space-y-4 rounded-3xl border-[3px] border-[#0E2A3B] bg-white p-6 shadow-[0_8px_0_#0E2A3B]">
          <p className="font-display text-lg font-black">{error}</p>
          <button
            type="button"
            onClick={onExit}
            className="w-full rounded-xl border-2 border-[#0E2A3B] bg-[#FF5A36] py-3 font-display text-sm font-black text-white shadow-[0_3px_0_#0E2A3B] cursor-pointer"
          >
            Kembali ke Menu Utama
          </button>
        </div>
      </div>
    );
  }

  if (!room) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#FAF6EE] text-[#0E2A3B]">
        <div className="rounded-2xl border-2 border-[#0E2A3B] bg-white px-6 py-4 font-display text-sm font-black shadow-[0_4px_0_#0E2A3B]">
          Menghubungkan ke Room {code}...
        </div>
      </div>
    );
  }

  // ==================== 1. WAITING LOBBY ROOM ====================
  if (room.status === "waiting") {
    const canStart =
      room.roomType === "duel" ? room.players.length >= 2 : room.players.length >= 1;

    return (
      <section className="relative flex min-h-[100dvh] flex-col bg-gradient-to-br from-[#DDF4F5] via-[#FAF6EE] to-[#FFEBD6] text-[#0E2A3B]">
        <header className="flex items-center justify-between px-4 sm:px-8 py-4">
          <button
            type="button"
            onClick={handleLeave}
            className="flex items-center gap-2 rounded-xl border-2 border-[#0E2A3B] bg-white px-3.5 py-2 text-xs font-extrabold shadow-[0_3px_0_#0E2A3B] hover:bg-[#FFE8E0] cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Keluar Room</span>
          </button>
          <AudioControls />
        </header>

        <div className="mx-auto my-auto w-full max-w-4xl px-4 pb-10 space-y-6">
          {/* Room Banner Card */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-3xl border-[3px] border-[#0E2A3B] bg-white p-5 sm:p-6 shadow-[0_8px_0_#0E2A3B]">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E2A3B] px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#FFB800]">
                {room.roomType === "duel" ? (
                  <>
                    <Swords className="h-3.5 w-3.5" />
                    <span>DUEL 1V1 · 6.000 HP</span>
                  </>
                ) : (
                  <>
                    <Users className="h-3.5 w-3.5" />
                    <span>MABAR PARTY · {room.totalRounds} RONDE</span>
                  </>
                )}
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-black text-[#0E2A3B]">
                Arena {mapDef.name}
              </h1>
              <p className="text-xs font-semibold text-[#4A6475]">
                Waktu per ronde: {room.roundDurationSec} detik · Lokasi Google Street View 100% sama untuk semua pemain
              </p>
            </div>

            <div className="flex flex-col items-stretch sm:items-end gap-2">
              <div className="rounded-2xl border-2 border-[#0E2A3B] bg-[#FFF3C4] px-4 py-2 text-center">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#4A6475]">
                  Kode Room
                </div>
                <div className="font-mono text-2xl font-black tracking-[0.2em] text-[#0E2A3B]">
                  {room.code}
                </div>
              </div>
              <button
                type="button"
                onClick={handleCopyInvite}
                className="flex items-center justify-center gap-1.5 rounded-xl border-2 border-[#0E2A3B] bg-[#0EA5A4] px-4 py-2 text-xs font-extrabold text-white shadow-[0_3px_0_#0E2A3B] hover:bg-[#0D9488] cursor-pointer"
              >
                {copiedCode ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedCode ? "Link Undangan Disalin!" : "Salin Kode & Link"}</span>
              </button>
            </div>
          </div>

          {/* 3D Players Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {room.players.map((p, idx) => (
              <motion.div
                key={p.userId}
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="relative flex flex-col items-center rounded-2xl border-2 border-[#0E2A3B] bg-white p-3 text-center shadow-[0_5px_0_#0E2A3B]"
              >
                {p.isHost && (
                  <span className="absolute right-2 top-2 rounded-md bg-[#FFB800] border border-[#0E2A3B] px-1.5 py-0.5 text-[9px] font-black text-[#0E2A3B]">
                    HOST
                  </span>
                )}
                {idx < 2 ? (
                  <Avatar3DStage
                    config={p.avatar}
                    animation="idle"
                    interactive={false}
                    className="h-32 w-32"
                  />
                ) : (
                  <div className="my-4">
                    <AvatarPortrait config={p.avatar} size={82} alt={p.username} />
                  </div>
                )}
                <div className="font-display text-sm font-black text-[#0E2A3B] truncate max-w-full">
                  {p.username}
                </div>
                <div className="font-mono text-[10px] font-bold text-[#0EA5A4]">
                  Rating {p.duelRating}
                </div>
              </motion.div>
            ))}

            {/* Empty waiting slot indicator */}
            {room.players.length < room.maxPlayers && (
              <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#0E2A3B]/30 bg-white/55 p-6 text-center min-h-[180px]">
                <div className="h-10 w-10 rounded-full border-2 border-[#0E2A3B]/25 bg-[#FAF6EE] flex items-center justify-center animate-pulse">
                  <Users className="h-5 w-5 text-[#4A6475]" />
                </div>
                <p className="mt-2 text-xs font-bold text-[#4A6475]">
                  {room.roomType === "duel"
                    ? "Menunggu lawan bergabung..."
                    : `Menunggu teman (${room.players.length}/${room.maxPlayers})`}
                </p>
              </div>
            )}
          </div>

          {/* Start Trigger */}
          <div className="flex justify-center">
            {isHost ? (
              <button
                type="button"
                disabled={!canStart || startingRound}
                onClick={() => startNextRound(1)}
                className="flex items-center gap-2.5 rounded-2xl border-[3px] border-[#0E2A3B] bg-[#FF5A36] px-8 py-4 font-display text-lg font-black text-white shadow-[0_6px_0_#0E2A3B] hover:bg-[#FF6B4A] active:translate-y-[2px] disabled:opacity-50 cursor-pointer"
              >
                <Play className="h-5 w-5 fill-current" />
                <span>
                  {startingRound
                    ? "Menyiapkan Street View..."
                    : room.roomType === "duel" && room.players.length < 2
                    ? "Menunggu Lawan (1/2)..."
                    : "MULAI PERTANDINGAN!"}
                </span>
              </button>
            ) : (
              <div className="rounded-2xl border-2 border-[#0E2A3B] bg-[#FFF3C4] px-6 py-3 font-display text-sm font-black text-[#0E2A3B]">
                Menunggu Host memulai pertandingan...
              </div>
            )}
          </div>
        </div>
      </section>
    );
  }

  // ==================== 2. ACTIVE MULTIPLAYER GAMEPLAY ====================
  if (room.status === "playing" && room.round) {
    return (
      <section className="relative h-[100dvh] w-full overflow-hidden bg-[#0E2A3B]">
        {/* Motion Graphics Intros */}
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

        {/* Full-bleed Google Street View with Google Maps-style Road Navigation */}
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

        {/* TOP HUD: Duel HP Bars OR Party Status + Timer */}
        {room.roomType === "duel" && room.players.length >= 2 ? (
          <div className="fixed inset-x-3 top-3 z-30 mx-auto flex max-w-4xl items-center justify-between gap-2">
            {/* Player 1 HP */}
            <div className="flex flex-1 items-center gap-2 rounded-2xl border-2 border-[#0E2A3B] bg-[#FAF6EE]/95 px-2.5 py-1.5 shadow-[0_4px_0_#0E2A3B]">
              <AvatarPortrait config={room.players[0].avatar} size={34} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1 text-[11px] font-black text-[#0E2A3B]">
                  <span className="truncate">{room.players[0].username}</span>
                  <span className="font-mono text-[#0EA5A4]">
                    {room.players[0].hp.toLocaleString("id-ID")}
                  </span>
                </div>
                <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-[#0E2A3B]/15">
                  <div
                    className="h-full bg-[#10B981] transition-all duration-500"
                    style={{ width: `${Math.min(100, (room.players[0].hp / 6000) * 100)}%` }}
                  />
                </div>
              </div>
              {room.players[0].hasGuessed && (
                <span className="rounded-md bg-[#10B981] px-1.5 py-0.5 text-[9px] font-black text-white">
                  SIAP
                </span>
              )}
            </div>

            {/* Center Timer + Multiplier */}
            <div className="flex shrink-0 flex-col items-center rounded-2xl border-2 border-[#0E2A3B] bg-[#0E2A3B] px-3 py-1 text-center shadow-[0_4px_0_rgba(0,0,0,0.35)]">
              <div className="flex items-center gap-1 font-mono text-sm font-black text-[#FFB800]">
                <Timer className="h-3.5 w-3.5" />
                <span className={secondsLeft <= 10 ? "text-[#FF5A36] animate-pulse" : ""}>
                  {secondsLeft}d
                </span>
              </div>
              <div className="font-mono text-[9px] font-bold text-[#FAF6EE]/80">
                R{room.currentRound} · {room.round.multiplier}x
              </div>
            </div>

            {/* Player 2 HP */}
            <div className="flex flex-1 items-center gap-2 rounded-2xl border-2 border-[#0E2A3B] bg-[#FAF6EE]/95 px-2.5 py-1.5 shadow-[0_4px_0_#0E2A3B]">
              {room.players[1].hasGuessed && (
                <span className="rounded-md bg-[#10B981] px-1.5 py-0.5 text-[9px] font-black text-white">
                  SIAP
                </span>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1 text-[11px] font-black text-[#0E2A3B]">
                  <span className="font-mono text-[#FF5A36]">
                    {room.players[1].hp.toLocaleString("id-ID")}
                  </span>
                  <span className="truncate">{room.players[1].username}</span>
                </div>
                <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-[#0E2A3B]/15">
                  <div
                    className="ml-auto h-full bg-[#FF5A36] transition-all duration-500"
                    style={{ width: `${Math.min(100, (room.players[1].hp / 6000) * 100)}%` }}
                  />
                </div>
              </div>
              <AvatarPortrait config={room.players[1].avatar} size={34} />
            </div>
          </div>
        ) : (
          <div className="fixed inset-x-3 top-3 z-30 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 rounded-2xl border-2 border-[#0E2A3B] bg-[#FAF6EE]/95 px-3.5 py-1.5 text-xs font-black text-[#0E2A3B] shadow-[0_4px_0_#0E2A3B]">
              <span>MABAR {room.code}</span>
              <span>·</span>
              <span>
                R{room.currentRound}/{room.totalRounds}
              </span>
              <span>·</span>
              <span className={`font-mono ${secondsLeft <= 10 ? "text-[#FF5A36] animate-pulse" : "text-[#0EA5A4]"}`}>
                {secondsLeft}d
              </span>
            </div>

            {/* Who guessed chips */}
            <div className="hidden md:flex items-center gap-1.5">
              {room.players.map((p) => (
                <div
                  key={p.userId}
                  className={`flex items-center gap-1 rounded-full border-2 px-2 py-0.5 text-[10px] font-extrabold ${
                    p.hasGuessed
                      ? "border-[#0E2A3B] bg-[#10B981] text-white"
                      : "border-[#0E2A3B] bg-[#FAF6EE]/90 text-[#0E2A3B]"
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

        {/* Compass centered cleanly below top HUD */}
        <div className="pointer-events-none fixed left-1/2 top-[68px] z-20 -translate-x-1/2">
          <CompassBar headingDeg={compassDeg} />
        </div>

        {/* Locked-in waiting notice */}
        {myLocked && (
          <div className="fixed bottom-24 left-1/2 z-30 -translate-x-1/2 rounded-2xl border-2 border-[#0E2A3B] bg-[#FFB800] px-5 py-2.5 font-display text-xs font-black text-[#0E2A3B] shadow-[0_4px_0_#0E2A3B]">
            Tebakan terkunci! Menunggu pemain lain ({room.players.filter((p) => p.hasGuessed).length}/{room.players.length})...
          </div>
        )}

        {/* Minimal Camera Controls */}
        <div className="fixed left-3 sm:left-4 bottom-20 md:bottom-4 z-20 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => viewerRef.current?.zoomIn()}
            className="flex h-9 w-9 items-center justify-center rounded-xl border-2 border-[#0E2A3B] bg-[#FAF6EE]/95 text-[#0E2A3B] shadow-[0_3px_0_#0E2A3B] cursor-pointer"
            aria-label="Perbesar"
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => viewerRef.current?.zoomOut()}
            className="flex h-9 w-9 items-center justify-center rounded-xl border-2 border-[#0E2A3B] bg-[#FAF6EE]/95 text-[#0E2A3B] shadow-[0_3px_0_#0E2A3B] cursor-pointer"
            aria-label="Perkecil"
          >
            <Minus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => viewerRef.current?.resetView()}
            className="flex h-9 w-9 items-center justify-center rounded-xl border-2 border-[#0E2A3B] bg-[#FAF6EE]/95 text-[#0E2A3B] shadow-[0_3px_0_#0E2A3B] cursor-pointer"
            aria-label="Reset arah"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Google Maps Guess Minimap */}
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
      <section className="relative flex min-h-[100dvh] flex-col items-center justify-center bg-gradient-to-b from-[#DDF4F5] via-[#FAF6EE] to-[#FFE8CC] p-4 sm:p-6 text-[#0E2A3B]">
        <ConfettiBurst active={iWon || sorted.length > 0} />

        <motion.div
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="relative z-10 w-full max-w-2xl rounded-3xl border-[3px] border-[#0E2A3B] bg-white p-6 text-center shadow-[0_12px_0_#0E2A3B] space-y-5"
        >
          <div className="inline-flex items-center gap-2 rounded-full border-2 border-[#0E2A3B] bg-[#FFB800] px-4 py-1 font-display text-xs font-black uppercase tracking-wider text-[#0E2A3B]">
            <Crown className="h-4 w-4" />
            <span>{room.roomType === "duel" ? "Hasil Duel 1v1" : "Podium Mabar"}</span>
          </div>

          <h1 className="font-display text-3xl sm:text-4xl font-black text-[#0E2A3B]">
            {iWon ? "KAMU JUARA! 🎉" : `${champ?.username} MENANG!`}
          </h1>

          {champ && (
            <div className="mx-auto flex flex-col items-center">
              <Avatar3DStage
                config={champ.avatar}
                animation="celebrate"
                interactive
                className="h-52 w-52"
              />
            </div>
          )}

          {/* Standings */}
          <div className="space-y-2 text-left">
            {sorted.map((p, idx) => (
              <div
                key={p.userId}
                className={`flex items-center justify-between rounded-2xl border-2 px-4 py-2.5 ${
                  idx === 0
                    ? "border-[#0E2A3B] bg-[#FFF3C4]"
                    : "border-[#0E2A3B]/15 bg-[#FAF6EE]"
                }`}
              >
                <div className="flex items-center gap-3">
                  <span className="font-mono text-sm font-black text-[#0E2A3B]">#{idx + 1}</span>
                  <AvatarPortrait config={p.avatar} size={36} />
                  <div>
                    <div className="font-display text-sm font-black text-[#0E2A3B]">
                      {p.username} {p.userId === user.id ? "(Kamu)" : ""}
                    </div>
                    <div className="text-[11px] font-bold text-[#4A6475]">
                      Total Skor: {p.totalScore.toLocaleString("id-ID")}
                    </div>
                  </div>
                </div>
                {room.roomType === "duel" ? (
                  <div className="flex items-center gap-1 font-mono text-sm font-black text-[#FF5A36]">
                    <Heart className="h-4 w-4 fill-current" />
                    <span>{p.hp.toLocaleString("id-ID")}</span>
                  </div>
                ) : (
                  <div className="font-mono text-base font-black text-[#0EA5A4]">
                    {p.totalScore.toLocaleString("id-ID")} pts
                  </div>
                )}
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={onExit}
            className="w-full rounded-2xl border-2 border-[#0E2A3B] bg-[#FF5A36] py-3.5 font-display text-base font-black text-white shadow-[0_5px_0_#0E2A3B] hover:bg-[#FF6B4A] cursor-pointer"
          >
            Kembali ke Menu Utama
          </button>
        </motion.div>
      </section>
    );
  }

  // ==================== 4. SHARED ROUND REVEAL SCREEN ====================
  return (
    <section className="flex h-[100dvh] w-full flex-col bg-[#FAF6EE] text-[#0E2A3B]">
      {/* Top 56%: Shared Google Maps Reveal showing ALL players' guesses */}
      <div className="relative h-[54dvh] w-full border-b-[3px] border-[#0E2A3B]">
        <ResultRevealMap entries={revealEntries} />
        <div className="pointer-events-none absolute left-3 top-3 z-[500] rounded-xl border-2 border-[#0E2A3B] bg-[#FAF6EE]/95 px-3 py-1.5 text-xs font-black shadow-[0_3px_0_#0E2A3B]">
          Ronde {room.currentRound} · {room.round?.actual?.addressLabel || mapDef.name}
        </div>
      </div>

      {/* Bottom 46%: Animated Scores + Duel Damage + Next Round CTA */}
      <div className="flex flex-1 flex-col justify-between overflow-y-auto p-4 sm:p-5">
        <div className="mx-auto w-full max-w-3xl space-y-2.5">
          {room.guesses.map((g, i) => {
            const pObj = room.players.find((p) => p.userId === g.userId);
            const tookDmg = pObj?.lastDamage || 0;
            return (
              <motion.div
                key={g.userId}
                initial={{ x: -20, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                transition={{ delay: i * 0.08 }}
                className="flex items-center justify-between rounded-2xl border-2 border-[#0E2A3B] bg-white px-3.5 py-2.5 shadow-[0_3px_0_#0E2A3B]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="h-3.5 w-3.5 shrink-0 rounded-full border-2 border-[#0E2A3B]"
                    style={{ backgroundColor: PLAYER_COLORS[i % PLAYER_COLORS.length] }}
                  />
                  <AvatarPortrait config={g.avatar} size={36} />
                  <div className="min-w-0">
                    <div className="truncate font-display text-sm font-black text-[#0E2A3B]">
                      {g.username}
                    </div>
                    <div className="text-[11px] font-bold text-[#4A6475]">
                      Jarak: {g.guessLat !== null ? formatDistanceId(g.distanceKm) : "Waktu habis"}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  {room.roomType === "duel" && tookDmg > 0 && (
                    <motion.span
                      initial={{ scale: 1.8, rotate: -10 }}
                      animate={{ scale: 1, rotate: 0 }}
                      className="flex items-center gap-1 rounded-lg border-2 border-[#0E2A3B] bg-[#FF5A36] px-2 py-0.5 font-mono text-xs font-black text-white"
                    >
                      <Flame className="h-3 w-3" />-{tookDmg.toLocaleString("id-ID")} HP
                    </motion.span>
                  )}
                  <div className="text-right">
                    <div className="font-mono text-base font-black text-[#0EA5A4]">
                      +{g.score.toLocaleString("id-ID")}
                    </div>
                    {room.roomType === "duel" && pObj && (
                      <div className="font-mono text-[10px] font-bold text-[#4A6475]">
                        Sisa {pObj.hp.toLocaleString("id-ID")} HP
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>

        <div className="mx-auto mt-4 flex w-full max-w-3xl justify-center">
          {room.status === "finished" ? (
            <button
              type="button"
              onClick={() => {
                audioEngine.playSummaryFanfare(20000);
                setShowPodium(true);
              }}
              className="flex items-center gap-2 rounded-2xl border-2 border-[#0E2A3B] bg-[#FFB800] px-8 py-3.5 font-display text-base font-black text-[#0E2A3B] shadow-[0_5px_0_#0E2A3B] hover:bg-[#FFC933] cursor-pointer"
            >
              <Crown className="h-5 w-5" />
              <span>Lihat Podium Kemenangan!</span>
            </button>
          ) : isHost ? (
            <button
              type="button"
              disabled={startingRound}
              onClick={() => startNextRound(room.currentRound + 1)}
              className="flex items-center gap-2 rounded-2xl border-2 border-[#0E2A3B] bg-[#FF5A36] px-8 py-3.5 font-display text-base font-black text-white shadow-[0_5px_0_#0E2A3B] hover:bg-[#FF6B4A] disabled:opacity-60 cursor-pointer"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>
                {startingRound
                  ? "Menyiapkan Ronde Berikutnya..."
                  : `Lanjut Ronde ${room.currentRound + 1}`}
              </span>
            </button>
          ) : (
            <div className="rounded-2xl border-2 border-[#0E2A3B] bg-[#FFF3C4] px-5 py-2.5 text-xs font-extrabold text-[#0E2A3B]">
              Menunggu Host lanjut ke Ronde {room.currentRound + 1}...
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
