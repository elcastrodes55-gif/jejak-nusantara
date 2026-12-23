"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Play,
  Map as MapIcon,
  Compass,
  Sliders,
  ChevronRight,
  X,
  Plus,
  Minus,
  RotateCcw,
  Flag,
  Pause,
  RefreshCw,
  Share2,
  Check,
  Volume2,
  Music,
  Trophy,
  Swords,
  Users,
  Sparkles,
  Flame,
  UserCircle2,
  Palette,
  ArrowRight,
  MapPin,
} from "lucide-react";
import PanoramaViewer, { PanoramaViewerHandle } from "./PanoramaViewer";
import IndonesiaGuessMap, { GuessCoord } from "./IndonesiaGuessMap";
import ResultRevealMap, { RevealEntry } from "./ResultRevealMap";
import CompassBar from "./CompassBar";
import AudioControls from "./AudioControls";
import MenuScenicBackdrop from "./MenuScenicBackdrop";
import Avatar3DStage from "./Avatar3DStage";
import AvatarPortrait from "./AvatarPortrait";
import AuthAvatarModal from "./AuthAvatarModal";
import LeaderboardModal from "./LeaderboardModal";
import MultiplayerHubModal from "./MultiplayerHubModal";
import MultiplayerRoomView from "./MultiplayerRoomView";
import {
  ConfettiBurst,
  RoundStingerOverlay,
  ScoreStampBadge,
} from "./MotionEffects";
import {
  AvatarConfig,
  DEFAULT_AVATAR,
  getPlayerRankFromXp,
  PlayerProfile,
  sanitizeAvatar,
} from "@/lib/avatar";
import {
  AccuracyGrade,
  formatDistanceId,
  MAP_DEFINITIONS,
  MAP_ORDER,
  MapRegionId,
} from "@/lib/regions";
import { PanoZoomSize, RoadLink } from "@/lib/streetview";
import { audioEngine, AudioSettings } from "@/lib/audio";

type GamePhase = "lobby" | "loading" | "playing" | "reveal" | "summary" | "multiplayer";
type GameMode = "classic" | "blitz" | "nmpz";
type LobbyDrawer = "none" | "maps" | "mode" | "settings";

interface RoundData {
  roundToken: string;
  startStepToken: string;
  zoneHash: string;
  mapId: MapRegionId;
  panoId: string;
  heading: number;
  pitch: number;
  roll: number;
  tileSize: number;
  zoomSizes: PanoZoomSize[];
  links: RoadLink[];
}

interface CompletedRound {
  roundNumber: number;
  score: number;
  distanceKm: number;
  distanceLabel: string;
  timedOut: boolean;
  grade: AccuracyGrade;
  actual: {
    lat: number;
    lng: number;
    street: string;
    city: string;
    province: string;
    shotYear: string;
    addressLabel: string;
  };
  guess: { lat: number; lng: number } | null;
}

interface LocalStats {
  bestScore: number;
  gamesPlayed: number;
}

const TOTAL_ROUNDS = 5;
const BLITZ_SECONDS = 60;
const STATS_KEY = "kakigatal_stats_v3";
const AVATAR_LOCAL_KEY = "kakigatal_guest_avatar_v3";

const MODE_DEFINITIONS: Record<
  GameMode,
  { id: GameMode; name: string; tag: string; desc: string }
> = {
  classic: {
    id: "classic",
    name: "Klasik",
    tag: "DEFAULT",
    desc: "Jalan bebas ala Google Maps, putar 360°, zoom tanpa batas waktu.",
  },
  blitz: {
    id: "blitz",
    name: "Kilat 60 Detik",
    tag: "CEPAT",
    desc: "Pacu adrenalin — hanya 60 detik per ronde untuk menemukan lokasi.",
  },
  nmpz: {
    id: "nmpz",
    name: "NMPZ Pro",
    tag: "SULIT",
    desc: "Kamera terkunci total — tebak dari satu bingkai foto saja.",
  },
};

function formatTimer(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, "0")}`;
}

export default function GameShell() {
  const [phase, setPhase] = useState<GamePhase>("lobby");
  const [drawer, setDrawer] = useState<LobbyDrawer>("none");
  const [mapId, setMapId] = useState<MapRegionId>("indonesia");
  const [mode, setMode] = useState<GameMode>("classic");

  // User account & 3D Avatar state
  const [user, setUser] = useState<PlayerProfile | null>(null);
  const [draftAvatar, setDraftAvatar] = useState<AvatarConfig>(DEFAULT_AVATAR);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<"auth" | "avatar">("auth");
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [multiplayerHubOpen, setMultiplayerHubOpen] = useState(false);
  const [multiplayerTab, setMultiplayerTab] = useState<"duel" | "party">("duel");
  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(null);
  const [pendingInviteRoom, setPendingInviteRoom] = useState<string | null>(null);

  // Audio state synced with engine
  const [audioSettings, setAudioSettings] = useState<AudioSettings>(() =>
    audioEngine.getSettings()
  );

  // Solo match state
  const [roundNumber, setRoundNumber] = useState(1);
  const [currentRound, setCurrentRound] = useState<RoundData | null>(null);
  const [completedRounds, setCompletedRounds] = useState<CompletedRound[]>([]);
  const [lastReveal, setLastReveal] = useState<CompletedRound | null>(null);
  const [animatedScore, setAnimatedScore] = useState(0);
  const [xpEarnedSummary, setXpEarnedSummary] = useState<number | null>(null);
  const [scoreSavedOnline, setScoreSavedOnline] = useState(false);

  // Active panorama state
  const viewerRef = useRef<PanoramaViewerHandle | null>(null);
  const [activePanoId, setActivePanoId] = useState("");
  const [activeHeading, setActiveHeading] = useState(0);
  const [activeTileSize, setActiveTileSize] = useState(512);
  const [activeZoomSizes, setActiveZoomSizes] = useState<PanoZoomSize[]>([]);
  const [activeLinks, setActiveLinks] = useState<RoadLink[]>([]);
  const [preserveCompass, setPreserveCompass] = useState(false);
  const [stepCount, setStepCount] = useState(0);
  const [isStepping, setIsStepping] = useState(false);
  const [compassDeg, setCompassDeg] = useState(0);

  // Gameplay HUD & Overlays
  const [guess, setGuess] = useState<GuessCoord | null>(null);
  const [submittingGuess, setSubmittingGuess] = useState(false);
  const [mobileMapOpen, setMobileMapOpen] = useState(false);
  const [paused, setPaused] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(BLITZ_SECONDS);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [copiedShare, setCopiedShare] = useState(false);
  const [showRoundStinger, setShowRoundStinger] = useState(false);
  const [stats, setStats] = useState<LocalStats>({ bestScore: 0, gamesPlayed: 0 });

  const playedPanoIdsRef = useRef<string[]>([]);
  const playedZoneHashesRef = useRef<string[]>([]);
  const requestIdRef = useRef(0);
  const submittingRef = useRef(false);

  // Hydrate session, local stats, guest avatar, & URL ?room= invite code
  const refreshSession = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      const data = await res.json();
      if (data?.user) {
        setUser(data.user);
        setDraftAvatar(sanitizeAvatar(data.user.avatar));
      }
    } catch {
      // stay guest
    }
  }, []);

  useEffect(() => {
    const unsub = audioEngine.subscribe((s) => setAudioSettings(s));
    refreshSession();
    try {
      const rawStats = window.localStorage.getItem(STATS_KEY);
      if (rawStats) {
        const parsed = JSON.parse(rawStats);
        setStats({
          bestScore: Number(parsed?.bestScore) || 0,
          gamesPlayed: Number(parsed?.gamesPlayed) || 0,
        });
      }
      const rawAvatar = window.localStorage.getItem(AVATAR_LOCAL_KEY);
      if (rawAvatar) {
        setDraftAvatar(sanitizeAvatar(JSON.parse(rawAvatar)));
      }
      const params = new URLSearchParams(window.location.search);
      const roomParam = params.get("room")?.trim().toUpperCase();
      if (roomParam && roomParam.length >= 4) {
        setPendingInviteRoom(roomParam);
      }
    } catch {
      // ignore
    }
    return unsub;
  }, [refreshSession]);

  // Auto-join invited ?room= link once signed in
  useEffect(() => {
    if (!pendingInviteRoom) return;
    if (!user) {
      setAuthModalTab("auth");
      setAuthModalOpen(true);
      return;
    }
    const code = pendingInviteRoom;
    setPendingInviteRoom(null);
    (async () => {
      try {
        const res = await fetch(`/api/rooms/${encodeURIComponent(code)}/join`, {
          method: "POST",
        });
        if (res.ok) {
          setActiveRoomCode(code);
          setPhase("multiplayer");
          window.history.replaceState({}, "", "/");
        }
      } catch {
        // ignore
      }
    })();
  }, [pendingInviteRoom, user]);

  const handleAvatarDraftChange = useCallback((next: AvatarConfig) => {
    setDraftAvatar(next);
    try {
      window.localStorage.setItem(AVATAR_LOCAL_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }, []);

  const updateAudio = (patch: Partial<AudioSettings>) => {
    audioEngine.unlock();
    audioEngine.updateSettings(patch);
  };

  const activeMapDef = MAP_DEFINITIONS[mapId] || MAP_DEFINITIONS.indonesia;
  const activeModeDef = MODE_DEFINITIONS[mode];

  const totalScore = useMemo(
    () => completedRounds.reduce((acc, r) => acc + r.score, 0),
    [completedRounds]
  );

  const hotStreak = useMemo(() => {
    let s = 0;
    for (let i = completedRounds.length - 1; i >= 0; i--) {
      if (completedRounds[i].score >= 3500) s++;
      else break;
    }
    return s;
  }, [completedRounds]);

  // Fetch a fresh Google Street View round
  const fetchFreshRound = useCallback(
    async (nextRoundNum: number, targetMap: MapRegionId) => {
      const reqId = ++requestIdRef.current;
      setPhase("loading");
      setLoadError(null);
      setGuess(null);
      setMobileMapOpen(false);
      setPaused(false);
      setStepCount(0);
      setPreserveCompass(false);
      setSecondsLeft(BLITZ_SECONDS);

      try {
        const res = await fetch("/api/round", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mapId: targetMap,
            excludePanoIds: playedPanoIdsRef.current.slice(-60),
            excludeZoneHashes: playedZoneHashesRef.current.slice(-15),
          }),
          cache: "no-store",
        });

        const data = await res.json();
        if (reqId !== requestIdRef.current) return;

        if (!res.ok || !data?.panoId) {
          throw new Error(data?.error || "Gagal memuat lokasi jalanan baru.");
        }

        const round: RoundData = data;
        playedPanoIdsRef.current.push(round.panoId);
        if (round.zoneHash) playedZoneHashesRef.current.push(round.zoneHash);

        setRoundNumber(nextRoundNum);
        setCurrentRound(round);
        setActivePanoId(round.panoId);
        setActiveHeading(round.heading);
        setActiveTileSize(round.tileSize);
        setActiveZoomSizes(round.zoomSizes);
        setActiveLinks(round.links);
        setCompassDeg(round.heading);
        setPhase("playing");

        // Kinetic round intro motion-graphics stinger!
        setShowRoundStinger(true);
        audioEngine.playRoundIntro();
        window.setTimeout(() => setShowRoundStinger(false), 1100);
      } catch (err) {
        if (reqId !== requestIdRef.current) return;
        setLoadError(
          err instanceof Error ? err.message : "Gagal terhubung ke server Street View."
        );
      }
    },
    []
  );

  const startSoloGame = useCallback(
    (overrideMap?: MapRegionId) => {
      const target = overrideMap || mapId;
      audioEngine.unlock();
      audioEngine.playClick();
      setDrawer("none");
      setCompletedRounds([]);
      setLastReveal(null);
      setXpEarnedSummary(null);
      setScoreSavedOnline(false);
      playedZoneHashesRef.current = [];
      fetchFreshRound(1, target);
    },
    [mapId, fetchFreshRound]
  );

  // Walk along Google Street View road
  const handleStep = useCallback(async (stepToken: string, isResetToStart = false) => {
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
      setPreserveCompass(!isResetToStart);
      setActivePanoId(data.panoId);
      setActiveHeading(data.heading);
      setActiveTileSize(data.tileSize);
      setActiveZoomSizes(data.zoomSizes);
      setActiveLinks(data.links);
      setStepCount((c) => (isResetToStart ? 0 : c + 1));
    } finally {
      setIsStepping(false);
    }
  }, []);

  const handleReturnToStart = useCallback(() => {
    if (!currentRound || stepCount === 0 || isStepping) return;
    handleStep(currentRound.startStepToken, true);
  }, [currentRound, stepCount, isStepping, handleStep]);

  // Submit solo guess
  const submitGuess = useCallback(
    async (timedOut = false) => {
      if (!currentRound || submittingRef.current) return;
      if (!timedOut && !guess) return;

      submittingRef.current = true;
      setSubmittingGuess(true);
      audioEngine.playClick();

      try {
        const res = await fetch("/api/guess", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            roundToken: currentRound.roundToken,
            guessLat: timedOut ? null : guess?.lat ?? null,
            guessLng: timedOut ? null : guess?.lng ?? null,
            timedOut,
          }),
        });

        const data = await res.json();
        if (!res.ok || !data?.actual) {
          throw new Error(data?.error || "Gagal memeriksa tebakan.");
        }

        const result: CompletedRound = {
          roundNumber,
          score: Number(data.score) || 0,
          distanceKm: Number(data.distanceKm) || 0,
          distanceLabel: String(data.distanceLabel || "-"),
          timedOut: Boolean(data.timedOut),
          grade: data.grade,
          actual: data.actual,
          guess: data.guess,
        };

        setLastReveal(result);
        setCompletedRounds((prev) => [...prev, result]);
        setMobileMapOpen(false);
        setPhase("reveal");

        // Odometer rolling counter + tiered reveal SFX
        audioEngine.playReveal(result.score);
        setAnimatedScore(0);
        const startTime = performance.now();
        const dur = 820;
        let lastTick = 0;
        const animateScore = (now: number) => {
          const p = Math.min(1, (now - startTime) / dur);
          const eased = 1 - Math.pow(1 - p, 3);
          const val = Math.round(result.score * eased);
          setAnimatedScore(val);
          if (now - lastTick > 65 && p < 0.94 && result.score > 0) {
            lastTick = now;
            audioEngine.playScoreTick(eased);
          }
          if (p < 1) requestAnimationFrame(animateScore);
        };
        requestAnimationFrame(animateScore);
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : "Gagal memeriksa tebakan.");
      } finally {
        submittingRef.current = false;
        setSubmittingGuess(false);
      }
    },
    [currentRound, guess, roundNumber]
  );

  // Blitz 60s countdown
  useEffect(() => {
    if (phase !== "playing" || mode !== "blitz" || paused) return;
    if (secondsLeft <= 0) {
      submitGuess(true);
      return;
    }
    const id = window.setTimeout(() => {
      setSecondsLeft((s) => {
        const next = s - 1;
        if (next > 0 && next <= 10) audioEngine.playTimerTick(next <= 5);
        return next;
      });
    }, 1000);
    return () => window.clearTimeout(id);
  }, [phase, mode, paused, secondsLeft, submitGuess]);

  // Continue after reveal -> Next round OR Summary (auto-saves to Supabase Leaderboard!)
  const handleContinueAfterReveal = useCallback(async () => {
    audioEngine.playClick();
    if (roundNumber >= TOTAL_ROUNDS) {
      const finalScore = completedRounds.reduce((a, r) => a + r.score, 0);
      const validDists = completedRounds.filter((r) => !r.timedOut).map((r) => r.distanceKm);
      const avgDist =
        validDists.length > 0
          ? validDists.reduce((a, b) => a + b, 0) / validDists.length
          : 0;
      const bestRound = Math.max(0, ...completedRounds.map((r) => r.score));

      setStats((prev) => {
        const updated = {
          bestScore: Math.max(prev.bestScore, finalScore),
          gamesPlayed: prev.gamesPlayed + 1,
        };
        try {
          window.localStorage.setItem(STATS_KEY, JSON.stringify(updated));
        } catch {
          // ignore
        }
        return updated;
      });

      setPhase("summary");
      audioEngine.playSummaryFanfare(finalScore);

      // Submit to Supabase Leaderboard if signed in!
      if (user) {
        try {
          const res = await fetch("/api/leaderboard", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              mapId,
              mode,
              totalScore: finalScore,
              avgDistanceKm: avgDist,
              bestRoundScore: bestRound,
            }),
          });
          const data = await res.json();
          if (data?.saved) {
            setScoreSavedOnline(true);
            if (typeof data.xpGain === "number") setXpEarnedSummary(data.xpGain);
            if (data.user) setUser(data.user);
          }
        } catch {
          // ignore offline error
        }
      }
    } else {
      fetchFreshRound(roundNumber + 1, mapId);
    }
  }, [roundNumber, completedRounds, fetchFreshRound, mapId, mode, user]);

  const goToLobby = useCallback(() => {
    requestIdRef.current += 1;
    audioEngine.playClick();
    setPaused(false);
    setDrawer("none");
    setActiveRoomCode(null);
    setPhase("lobby");
  }, []);

  const handleShareScore = useCallback(async () => {
    audioEngine.playClick();
    const lines = [
      `KakiGatal 🇮🇩 — ${activeMapDef.name} (${activeModeDef.name})`,
      `Total Skor: ${totalScore.toLocaleString("id-ID")} / 25.000`,
      "",
      ...completedRounds.map(
        (r) =>
          `R${r.roundNumber}: ${r.actual.city || r.actual.province} (${r.distanceLabel}) — ${r.score.toLocaleString("id-ID")}`
      ),
      "",
      typeof window !== "undefined" ? window.location.origin : "",
    ];
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopiedShare(true);
      window.setTimeout(() => setCopiedShare(false), 2200);
    } catch {
      // ignore
    }
  }, [activeMapDef.name, activeModeDef.name, totalScore, completedRounds]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (authModalOpen || leaderboardOpen || multiplayerHubOpen) return;

      if (e.key === "Escape") {
        if (phase === "playing") {
          audioEngine.playClick();
          setPaused((p) => !p);
          return;
        }
        if (phase === "lobby" && drawer !== "none") {
          audioEngine.playClick();
          setDrawer("none");
          return;
        }
      }

      if (phase === "playing" && !paused) {
        if (e.code === "Space") {
          if (guess && !submittingRef.current) {
            e.preventDefault();
            submitGuess(false);
          }
        } else if (e.key === "w" || e.key === "W" || e.key === "ArrowUp") {
          if (mode !== "nmpz") viewerRef.current?.stepForward();
        } else if (e.key === "s" || e.key === "S" || e.key === "ArrowDown") {
          if (mode !== "nmpz") viewerRef.current?.stepBackward();
        } else if (e.key === "+" || e.key === "=") {
          viewerRef.current?.zoomIn();
        } else if (e.key === "-") {
          viewerRef.current?.zoomOut();
        } else if (e.key === "r" || e.key === "R") {
          handleReturnToStart();
        } else if (e.key === "m" || e.key === "M") {
          setMobileMapOpen((o) => !o);
        }
      } else if (phase === "reveal") {
        if (e.code === "Space" || e.key === "Enter") {
          e.preventDefault();
          handleContinueAfterReveal();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    phase,
    drawer,
    paused,
    guess,
    mode,
    authModalOpen,
    leaderboardOpen,
    multiplayerHubOpen,
    submitGuess,
    handleReturnToStart,
    handleContinueAfterReveal,
  ]);

  const rankInfo = user ? getPlayerRankFromXp(user.xp) : null;

  // ==================== MULTIPLAYER LIVE ROOM VIEW ====================
  if (phase === "multiplayer" && activeRoomCode && user) {
    return (
      <MultiplayerRoomView
        code={activeRoomCode}
        user={user}
        onExit={() => {
          setActiveRoomCode(null);
          setPhase("lobby");
        }}
        onRefreshUser={refreshSession}
      />
    );
  }

  return (
    <main className="relative min-h-[100dvh] w-full overflow-x-hidden bg-[#FAF6EE] text-[#0E2A3B]">
      {/* Global Modals */}
      <AuthAvatarModal
        open={authModalOpen}
        initialTab={authModalTab}
        user={user}
        draftAvatar={draftAvatar}
        onClose={() => setAuthModalOpen(false)}
        onUserChange={(u) => setUser(u)}
        onAvatarDraftChange={handleAvatarDraftChange}
      />

      <LeaderboardModal
        open={leaderboardOpen}
        currentUserId={user?.id}
        onClose={() => setLeaderboardOpen(false)}
      />

      <MultiplayerHubModal
        open={multiplayerHubOpen}
        initialTab={multiplayerTab}
        user={user}
        defaultMapId={mapId}
        onClose={() => setMultiplayerHubOpen(false)}
        onNeedAuth={() => {
          setMultiplayerHubOpen(false);
          setAuthModalTab("auth");
          setAuthModalOpen(true);
        }}
        onEnterRoom={(code) => {
          setActiveRoomCode(code);
          setPhase("multiplayer");
        }}
      />

      <AnimatePresence mode="wait">
        {/* ==================== 1. VIBRANT SUNLIT KAKIGATAL MAIN MENU ==================== */}
        {phase === "lobby" && (
          <motion.section
            key="lobby"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="relative flex min-h-[100dvh] w-full flex-col justify-between"
          >
            {/* Living sunlit 360° Indonesian Street View backdrop */}
            <MenuScenicBackdrop />

            {/* Top Navigation Bar */}
            <header className="relative z-20 flex items-center justify-between gap-3 px-4 sm:px-10 lg:px-14 pt-4 sm:pt-6">
              {/* Brand Badge */}
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl border-2 border-[#0E2A3B] bg-[#FF5A36] text-white shadow-[0_3px_0_#0E2A3B] -rotate-3">
                  <MapPin className="h-5 w-5 fill-[#FFB800] text-[#0E2A3B]" strokeWidth={2.4} />
                </div>
                <div className="hidden sm:block leading-tight">
                  <div className="font-display text-lg font-black tracking-tight text-[#0E2A3B]">
                    KakiGatal
                  </div>
                  <div className="font-mono text-[9px] font-bold uppercase tracking-[0.2em] text-[#4A6475]">
                    Nusantara 360°
                  </div>
                </div>
              </div>

              {/* Right Cluster: Leaderboard + Account/Avatar Pill + Audio */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onMouseEnter={() => audioEngine.playHover()}
                  onClick={() => {
                    audioEngine.unlock();
                    audioEngine.playClick();
                    setLeaderboardOpen(true);
                  }}
                  className="flex items-center gap-1.5 rounded-xl border-2 border-[#0E2A3B] bg-[#FFB800] px-3 py-1.5 font-display text-xs font-black text-[#0E2A3B] shadow-[0_3px_0_#0E2A3B] hover:bg-[#FFC933] active:translate-y-[1px] cursor-pointer"
                >
                  <Trophy className="h-3.5 w-3.5" strokeWidth={2.5} />
                  <span className="hidden sm:inline">Leaderboard</span>
                </button>

                <button
                  type="button"
                  onMouseEnter={() => audioEngine.playHover()}
                  onClick={() => {
                    audioEngine.unlock();
                    audioEngine.playClick();
                    setAuthModalTab(user ? "avatar" : "auth");
                    setAuthModalOpen(true);
                  }}
                  className="flex items-center gap-2 rounded-xl border-2 border-[#0E2A3B] bg-[#FFFDF9] pl-1.5 pr-3 py-1 shadow-[0_3px_0_#0E2A3B] hover:bg-[#FFF3C4] active:translate-y-[1px] cursor-pointer"
                >
                  {user ? (
                    <>
                      <AvatarPortrait config={draftAvatar} size={28} alt={user.username} />
                      <div className="text-left leading-tight">
                        <div className="font-display text-xs font-black text-[#0E2A3B] max-w-[100px] truncate">
                          {user.username}
                        </div>
                        <div className="font-mono text-[9px] font-bold text-[#0EA5A4]">
                          Lv.{rankInfo?.level || 1} · {user.duelRating} ELO
                        </div>
                      </div>
                    </>
                  ) : (
                    <>
                      <UserCircle2 className="h-6 w-6 text-[#FF5A36]" />
                      <span className="font-display text-xs font-black text-[#0E2A3B]">
                        Masuk / Daftar
                      </span>
                    </>
                  )}
                </button>

                <AudioControls />
              </div>
            </header>

            {/* Main Split Hub: Left Playful Tactile Menu | Right Interactive 3D Cartoon Explorer */}
            <div className="relative z-20 mx-auto my-auto grid w-full max-w-6xl grid-cols-1 lg:grid-cols-[1.08fr_0.92fr] items-center gap-6 px-5 sm:px-10 lg:px-14 py-4">
              {/* LEFT COLUMN: Game Title + Actions */}
              <motion.div
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                className="max-w-lg space-y-5"
              >
                <div className="space-y-2">
                  <div className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#0E2A3B] bg-[#FFB800] px-3 py-0.5 font-mono text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#0E2A3B] shadow-[0_2px_0_#0E2A3B]">
                    <Sparkles className="h-3 w-3 shrink-0" />
                    <span>STREET VIEW 360° · SOLO · MABAR · DUEL</span>
                  </div>
                  <h1 className="font-display text-5xl sm:text-6xl font-black tracking-tight text-[#0E2A3B] leading-[0.96]">
                    Kaki<span className="text-[#FF5A36]">Gatal</span>
                  </h1>
                  <p className="text-sm font-semibold text-[#314E60] max-w-md">
                    Jalan-jalan 360° menyusuri jalanan asli Nusantara, tebak lokasinya di Google Maps, dan adu tajam bareng teman!
                  </p>
                </div>

                {/* Primary Hero Play CTA */}
                <div className="space-y-3">
                  <button
                    type="button"
                    onMouseEnter={() => audioEngine.playHover()}
                    onClick={() => startSoloGame()}
                    className="group flex w-full items-center justify-between rounded-2xl border-[3px] border-[#0E2A3B] bg-[#FF5A36] px-6 py-4 text-left text-white shadow-[0_6px_0_#0E2A3B] transition-all duration-150 hover:bg-[#FF6B4A] hover:-translate-y-0.5 active:translate-y-[3px] active:shadow-[0_3px_0_#0E2A3B] cursor-pointer"
                  >
                    <div>
                      <div className="font-display text-xl font-black tracking-wide">
                        MULAI MAIN SOLO
                      </div>
                      <div className="mt-0.5 text-xs font-bold text-[#FFF3D6]">
                        {activeMapDef.name} · Mode {activeModeDef.name}
                      </div>
                    </div>
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl border-2 border-[#0E2A3B] bg-[#FFB800] text-[#0E2A3B] transition-transform group-hover:scale-105">
                      <Play className="h-5 w-5 fill-current ml-0.5" />
                    </div>
                  </button>

                  {/* Online Multiplayer Row: Duel 1v1 + Mabar Party */}
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onMouseEnter={() => audioEngine.playHover()}
                      onClick={() => {
                        audioEngine.unlock();
                        audioEngine.playClick();
                        setMultiplayerTab("duel");
                        setMultiplayerHubOpen(true);
                      }}
                      className="group flex items-center gap-3 rounded-2xl border-2 border-[#0E2A3B] bg-[#FFB800] px-3.5 py-3 text-left text-[#0E2A3B] shadow-[0_4px_0_#0E2A3B] hover:bg-[#FFC933] hover:-translate-y-0.5 active:translate-y-[2px] transition-all cursor-pointer"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-[#0E2A3B] bg-white">
                        <Swords className="h-5 w-5 text-[#FF5A36]" strokeWidth={2.5} />
                      </div>
                      <div className="min-w-0">
                        <div className="font-display text-sm font-black">Duel 1v1</div>
                        <div className="text-[11px] font-bold text-[#0E2A3B]/80 truncate">
                          6.000 HP
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onMouseEnter={() => audioEngine.playHover()}
                      onClick={() => {
                        audioEngine.unlock();
                        audioEngine.playClick();
                        setMultiplayerTab("party");
                        setMultiplayerHubOpen(true);
                      }}
                      className="group flex items-center gap-3 rounded-2xl border-2 border-[#0E2A3B] bg-[#0EA5A4] px-4 py-3 text-left text-white shadow-[0_4px_0_#0E2A3B] hover:bg-[#0D9488] hover:-translate-y-0.5 active:translate-y-[2px] transition-all cursor-pointer"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-[#0E2A3B] bg-white">
                        <Users className="h-5 w-5 text-[#0EA5A4]" strokeWidth={2.5} />
                      </div>
                      <div className="min-w-0">
                        <div className="font-display text-sm font-black">Mabar</div>
                        <div className="text-[11px] font-bold text-white/85 truncate">
                          2–8 Teman
                        </div>
                      </div>
                    </button>
                  </div>
                </div>

                {/* Compact Tactile Option Strip: Pilih Peta, Mode Main, Pengaturan */}
                <div className="grid grid-cols-3 gap-2 pt-1">
                  <button
                    type="button"
                    onMouseEnter={() => audioEngine.playHover()}
                    onClick={() => {
                      audioEngine.unlock();
                      audioEngine.playClick();
                      setDrawer("maps");
                    }}
                    className="flex flex-col items-start justify-between rounded-xl border-2 border-[#0E2A3B] bg-[#FFFDF9]/95 p-3 text-left shadow-[0_3px_0_#0E2A3B] hover:bg-[#FFF3C4] active:translate-y-[1px] cursor-pointer"
                  >
                    <div className="flex w-full items-center justify-between">
                      <MapIcon className="h-4 w-4 text-[#FF5A36]" />
                      <ChevronRight className="h-3.5 w-3.5 text-[#4A6475]" />
                    </div>
                    <div className="mt-2">
                      <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#4A6475]">
                        Peta
                      </div>
                      <div className="font-display text-xs font-black text-[#0E2A3B] truncate">
                        {activeMapDef.shortName}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onMouseEnter={() => audioEngine.playHover()}
                    onClick={() => {
                      audioEngine.unlock();
                      audioEngine.playClick();
                      setDrawer("mode");
                    }}
                    className="flex flex-col items-start justify-between rounded-xl border-2 border-[#0E2A3B] bg-[#FFFDF9]/95 p-3 text-left shadow-[0_3px_0_#0E2A3B] hover:bg-[#FFF3C4] active:translate-y-[1px] cursor-pointer"
                  >
                    <div className="flex w-full items-center justify-between">
                      <Compass className="h-4 w-4 text-[#0EA5A4]" />
                      <ChevronRight className="h-3.5 w-3.5 text-[#4A6475]" />
                    </div>
                    <div className="mt-2">
                      <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#4A6475]">
                        Mode
                      </div>
                      <div className="font-display text-xs font-black text-[#0E2A3B] truncate">
                        {activeModeDef.name}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onMouseEnter={() => audioEngine.playHover()}
                    onClick={() => {
                      audioEngine.unlock();
                      audioEngine.playClick();
                      setDrawer("settings");
                    }}
                    className="flex flex-col items-start justify-between rounded-xl border-2 border-[#0E2A3B] bg-[#FFFDF9]/95 p-3 text-left shadow-[0_3px_0_#0E2A3B] hover:bg-[#FFF3C4] active:translate-y-[1px] cursor-pointer"
                  >
                    <div className="flex w-full items-center justify-between">
                      <Sliders className="h-4 w-4 text-[#0E2A3B]" />
                      <ChevronRight className="h-3.5 w-3.5 text-[#4A6475]" />
                    </div>
                    <div className="mt-2">
                      <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#4A6475]">
                        Audio
                      </div>
                      <div className="font-display text-xs font-black text-[#0E2A3B]">
                        Pengaturan
                      </div>
                    </div>
                  </button>
                </div>
              </motion.div>

              {/* RIGHT COLUMN: Live Interactive 3D Cartoon Explorer Showcase */}
              <motion.div
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.1, duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                className="flex flex-col items-center justify-center"
              >
                <div className="relative flex flex-col items-center">
                  {/* Player floating name plaque */}
                  <div className="mb-1 flex items-center gap-2 rounded-full border-2 border-[#0E2A3B] bg-[#FFFDF9]/95 px-4 py-1 shadow-[0_3px_0_#0E2A3B]">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#10B981]" />
                    <span className="font-display text-xs font-black text-[#0E2A3B]">
                      {user ? user.username : "Petualang Tamu"}
                    </span>
                    {rankInfo && (
                      <span className="rounded-md bg-[#FFB800] px-1.5 py-0.2 font-mono text-[10px] font-black text-[#0E2A3B]">
                        Lv.{rankInfo.level}
                      </span>
                    )}
                  </div>

                  {/* Interactive 3D Cartoon Character Stage */}
                  <Avatar3DStage
                    config={draftAvatar}
                    animation="idle"
                    interactive
                    className="h-64 w-64 sm:h-80 sm:w-80 lg:h-[360px] lg:w-[360px]"
                  />

                  {/* Customize Avatar CTA */}
                  <button
                    type="button"
                    onMouseEnter={() => audioEngine.playHover()}
                    onClick={() => {
                      audioEngine.unlock();
                      audioEngine.playClick();
                      setAuthModalTab("avatar");
                      setAuthModalOpen(true);
                    }}
                    className="-mt-2 flex items-center gap-2 rounded-2xl border-2 border-[#0E2A3B] bg-[#FFFDF9] px-4 py-2 font-display text-xs font-black text-[#0E2A3B] shadow-[0_4px_0_#0E2A3B] hover:bg-[#FFB800] active:translate-y-[1px] transition-colors cursor-pointer"
                  >
                    <Palette className="h-4 w-4 text-[#FF5A36]" />
                    <span>Ubah Karakter 3D</span>
                  </button>
                </div>
              </motion.div>
            </div>

            {/* Quiet Crisp Footer Bar */}
            <footer className="relative z-20 flex flex-wrap items-center justify-between gap-3 px-5 sm:px-10 lg:px-14 pb-4 text-[11px] font-bold text-[#0E2A3B]/80">
              <div className="flex items-center gap-3 rounded-xl bg-[#FAF6EE]/85 border border-[#0E2A3B]/15 px-3 py-1 font-mono">
                {user ? (
                  <>
                    <span>
                      REKOR <strong className="text-[#FF5A36]">{user.bestScore.toLocaleString("id-ID")}</strong>
                    </span>
                    <span>·</span>
                    <span>{user.duelWins} MENANG DUEL</span>
                  </>
                ) : stats.bestScore > 0 ? (
                  <>
                    <span>
                      REKOR LOKAL <strong className="text-[#FF5A36]">{stats.bestScore.toLocaleString("id-ID")}</strong>
                    </span>
                    <span>·</span>
                    <span>{stats.gamesPlayed} SESI</span>
                  </>
                ) : (
                  <span>KLIK JALAN UNTUK MELANGKAH · GOOGLE STREET VIEW</span>
                )}
              </div>
              <span className="rounded-xl bg-[#FAF6EE]/85 border border-[#0E2A3B]/15 px-3 py-1 font-mono text-[10px]">
                KakiGatal · 9 Peta Indonesia termasuk Sulut & Manado
              </span>
            </footer>

            {/* SLIDE-OVER SUNLIT DRAWER (Pilih Peta / Mode / Pengaturan) */}
            <AnimatePresence>
              {drawer !== "none" && (
                <>
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={() => setDrawer("none")}
                    className="fixed inset-0 z-40 bg-[#0E2A3B]/55 backdrop-blur-[2px]"
                  />
                  <motion.aside
                    initial={{ x: "100%" }}
                    animate={{ x: 0 }}
                    exit={{ x: "100%" }}
                    transition={{ type: "spring", stiffness: 360, damping: 32 }}
                    className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l-[3px] border-[#0E2A3B] bg-[#FAF6EE] shadow-2xl"
                  >
                    <div className="flex items-center justify-between border-b-2 border-[#0E2A3B]/12 bg-[#FFFDF9] px-5 py-4">
                      <div>
                        <h2 className="font-display text-xl font-black text-[#0E2A3B]">
                          {drawer === "maps"
                            ? "Pilih Peta Petualangan"
                            : drawer === "mode"
                            ? "Mode Permainan"
                            : "Pengaturan & Kontrol"}
                        </h2>
                        <p className="text-xs font-semibold text-[#4A6475]">
                          {drawer === "maps"
                            ? "9 wilayah dari Khusus Manado & Sulut hingga seluruh Indonesia"
                            : drawer === "mode"
                            ? "Default Klasik seperti GeoGuessr biasa"
                            : "Atur musik Nusantara & efek suara"}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          audioEngine.playClick();
                          setDrawer("none");
                        }}
                        aria-label="Tutup panel"
                        className="flex h-9 w-9 items-center justify-center rounded-xl border-2 border-[#0E2A3B] bg-white shadow-[0_2px_0_#0E2A3B] hover:bg-[#FFE8E0] cursor-pointer"
                      >
                        <X className="h-4 w-4" strokeWidth={2.6} />
                      </button>
                    </div>

                    <div className="flex-1 overflow-y-auto p-5 space-y-2.5">
                      {drawer === "maps" &&
                        MAP_ORDER.map((id) => {
                          const def = MAP_DEFINITIONS[id];
                          const selected = mapId === id;
                          return (
                            <button
                              key={id}
                              type="button"
                              onMouseEnter={() => audioEngine.playHover()}
                              onClick={() => {
                                audioEngine.playClick();
                                setMapId(id);
                                setDrawer("none");
                              }}
                              className={`flex w-full items-center justify-between rounded-2xl border-2 px-4 py-3.5 text-left transition-all cursor-pointer ${
                                selected
                                  ? "border-[#0E2A3B] bg-[#FFB800] text-[#0E2A3B] shadow-[0_4px_0_#0E2A3B]"
                                  : "border-[#0E2A3B]/15 bg-white text-[#0E2A3B] hover:border-[#0E2A3B] hover:bg-[#FFF8E7]"
                              }`}
                            >
                              <div className="min-w-0 pr-3">
                                <div className="flex items-center gap-2">
                                  <span className="font-display text-sm font-black">
                                    {def.name}
                                  </span>
                                  {def.badge && (
                                    <span
                                      className={`rounded-md px-1.5 py-0.5 font-mono text-[9px] font-black ${
                                        def.badge === "BARU"
                                          ? "bg-[#FF5A36] text-white"
                                          : "bg-[#0E2A3B] text-[#FFB800]"
                                      }`}
                                    >
                                      {def.badge}
                                    </span>
                                  )}
                                </div>
                                <p className="mt-0.5 text-[11px] font-semibold text-[#4A6475] line-clamp-1">
                                  {def.tagline}
                                </p>
                              </div>
                              {selected && (
                                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0E2A3B] text-[#FFB800]">
                                  <Check className="h-3.5 w-3.5" strokeWidth={3} />
                                </span>
                              )}
                            </button>
                          );
                        })}

                      {drawer === "mode" &&
                        (["classic", "blitz", "nmpz"] as GameMode[]).map((mId) => {
                          const def = MODE_DEFINITIONS[mId];
                          const selected = mode === mId;
                          return (
                            <button
                              key={mId}
                              type="button"
                              onMouseEnter={() => audioEngine.playHover()}
                              onClick={() => {
                                audioEngine.playClick();
                                setMode(mId);
                                setDrawer("none");
                              }}
                              className={`flex w-full flex-col gap-1 rounded-2xl border-2 p-4 text-left transition-all cursor-pointer ${
                                selected
                                  ? "border-[#0E2A3B] bg-[#0EA5A4] text-white shadow-[0_4px_0_#0E2A3B]"
                                  : "border-[#0E2A3B]/15 bg-white text-[#0E2A3B] hover:border-[#0E2A3B]"
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-display text-base font-black">
                                  {def.name}
                                </span>
                                <span
                                  className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-black ${
                                    selected
                                      ? "bg-[#0E2A3B] text-[#FFB800]"
                                      : "bg-[#FAF6EE] text-[#4A6475]"
                                  }`}
                                >
                                  {def.tag}
                                </span>
                              </div>
                              <p
                                className={`text-xs font-medium ${
                                  selected ? "text-white/90" : "text-[#4A6475]"
                                }`}
                              >
                                {def.desc}
                              </p>
                            </button>
                          );
                        })}

                      {drawer === "settings" && (
                        <div className="space-y-5">
                          <div className="rounded-2xl border-2 border-[#0E2A3B] bg-white p-4 space-y-4 shadow-[0_4px_0_#0E2A3B]">
                            <div className="space-y-2">
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2 text-xs font-black">
                                  <Music className="h-4 w-4 text-[#0EA5A4]" />
                                  <span>Musik Latar Nusantara (BGM)</span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateAudio({ bgmEnabled: !audioSettings.bgmEnabled })
                                  }
                                  className={`rounded-lg border-2 border-[#0E2A3B] px-2.5 py-0.5 font-mono text-[10px] font-black cursor-pointer ${
                                    audioSettings.bgmEnabled
                                      ? "bg-[#10B981] text-white"
                                      : "bg-[#EFE9DD] text-[#64748B]"
                                  }`}
                                >
                                  {audioSettings.bgmEnabled ? "AKTIF" : "MATI"}
                                </button>
                              </div>
                              <input
                                type="range"
                                min={0}
                                max={100}
                                value={Math.round(audioSettings.bgmVolume * 100)}
                                disabled={!audioSettings.bgmEnabled}
                                onChange={(e) =>
                                  updateAudio({ bgmVolume: Number(e.target.value) / 100 })
                                }
                                className="jn-slider w-full"
                              />
                            </div>

                            <div className="space-y-2 border-t border-[#0E2A3B]/10 pt-4">
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2 text-xs font-black">
                                  <Volume2 className="h-4 w-4 text-[#FF5A36]" />
                                  <span>Efek Suara (SFX)</span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateAudio({ sfxEnabled: !audioSettings.sfxEnabled })
                                  }
                                  className={`rounded-lg border-2 border-[#0E2A3B] px-2.5 py-0.5 font-mono text-[10px] font-black cursor-pointer ${
                                    audioSettings.sfxEnabled
                                      ? "bg-[#10B981] text-white"
                                      : "bg-[#EFE9DD] text-[#64748B]"
                                  }`}
                                >
                                  {audioSettings.sfxEnabled ? "AKTIF" : "MATI"}
                                </button>
                              </div>
                              <input
                                type="range"
                                min={0}
                                max={100}
                                value={Math.round(audioSettings.sfxVolume * 100)}
                                disabled={!audioSettings.sfxEnabled}
                                onChange={(e) =>
                                  updateAudio({ sfxVolume: Number(e.target.value) / 100 })
                                }
                                onMouseUp={() => audioEngine.playPinDrop()}
                                onTouchEnd={() => audioEngine.playPinDrop()}
                                className="jn-slider w-full"
                              />
                            </div>
                          </div>

                          <div className="rounded-2xl border-2 border-[#0E2A3B]/15 bg-white p-4 space-y-2">
                            <div className="font-mono text-[11px] font-extrabold uppercase tracking-wider text-[#4A6475]">
                              Cara Gerak & Pintasan
                            </div>
                            {[
                              ["Klik Jalan", "Melangkah maju ala Google Maps"],
                              ["Geser Layar", "Putar kamera 360°"],
                              ["W / S / ↑ / ↓", "Maju & mundur cepat di jalan"],
                              ["Space", "Kunci tebakan / lanjut ronde"],
                              ["R", "Kembali ke titik awal ronde"],
                              ["Esc", "Menu jeda"],
                            ].map(([k, d]) => (
                              <div
                                key={k}
                                className="flex items-center justify-between text-xs font-semibold text-[#314E60]"
                              >
                                <span>{d}</span>
                                <kbd className="rounded-md border border-[#0E2A3B]/25 bg-[#FAF6EE] px-2 py-0.5 font-mono text-[10px] font-black text-[#0E2A3B]">
                                  {k}
                                </kbd>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </motion.aside>
                </>
              )}
            </AnimatePresence>
          </motion.section>
        )}

        {/* ==================== 2. VIBRANT LOADING SCREEN ==================== */}
        {phase === "loading" && (
          <motion.section
            key="loading"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="kg-topo-bg flex min-h-[100dvh] w-full flex-col items-center justify-center bg-[#FAF6EE] px-6 text-center text-[#0E2A3B]"
          >
            {loadError ? (
              <div className="max-w-sm space-y-4 rounded-3xl border-[3px] border-[#0E2A3B] bg-white p-6 shadow-[0_8px_0_#0E2A3B]">
                <p className="text-sm font-bold text-[#B91C1C]">{loadError}</p>
                <div className="flex items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => fetchFreshRound(roundNumber, mapId)}
                    className="flex items-center gap-2 rounded-xl border-2 border-[#0E2A3B] bg-[#FF5A36] px-4 py-2.5 text-xs font-black text-white shadow-[0_3px_0_#0E2A3B] cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Coba Lagi</span>
                  </button>
                  <button
                    type="button"
                    onClick={goToLobby}
                    className="rounded-xl border-2 border-[#0E2A3B] bg-[#FAF6EE] px-4 py-2.5 text-xs font-black text-[#0E2A3B] cursor-pointer"
                  >
                    Menu Utama
                  </button>
                </div>
              </div>
            ) : (
              <div className="w-72 space-y-4 rounded-3xl border-[3px] border-[#0E2A3B] bg-white p-6 shadow-[0_8px_0_#0E2A3B]">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border-2 border-[#0E2A3B] bg-[#FFB800] animate-bounce">
                  <Compass className="h-6 w-6 text-[#0E2A3B]" />
                </div>
                <div className="font-mono text-[11px] font-black uppercase tracking-[0.18em] text-[#0EA5A4]">
                  Ronde {roundNumber} / {TOTAL_ROUNDS} · {activeMapDef.shortName}
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full border-2 border-[#0E2A3B] bg-[#FAF6EE]">
                  <div className="jn-indeterminate-bar h-full w-1/3 bg-[#FF5A36]" />
                </div>
                <p className="text-xs font-bold text-[#4A6475]">
                  Menyiapkan jalanan Google Street View...
                </p>
              </div>
            )}
          </motion.section>
        )}

        {/* ==================== 3. ACTIVE GAMEPLAY ==================== */}
        {phase === "playing" && currentRound && (
          <motion.section
            key={`play-${roundNumber}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="relative h-[100dvh] w-full overflow-hidden bg-[#0E2A3B]"
          >
            {/* Kinetic Round Broadcast Stinger */}
            <RoundStingerOverlay
              visible={showRoundStinger}
              roundNumber={roundNumber}
              totalRounds={TOTAL_ROUNDS}
              mapName={activeMapDef.name}
              subtitle={`Mode ${activeModeDef.name}`}
            />

            {/* Full-bleed Google Street View with Google Maps-style Road Cursor & Chevrons */}
            <PanoramaViewer
              ref={viewerRef}
              panoId={activePanoId}
              panoHeading={activeHeading}
              tileSize={activeTileSize}
              zoomSizes={activeZoomSizes}
              links={activeLinks}
              allowMove={mode !== "nmpz"}
              allowPanZoom={mode !== "nmpz"}
              isStepping={isStepping}
              preserveCompass={preserveCompass}
              onHeadingChange={(deg) => setCompassDeg(deg)}
              onStep={(token) => handleStep(token, false)}
            />

            {/* TOP-CENTER: High-contrast Compass (separated cleanly below top row on mobile) */}
            <div className="pointer-events-none fixed left-1/2 top-[60px] md:top-3 z-30 -translate-x-1/2">
              <CompassBar headingDeg={compassDeg} />
            </div>

            {/* TOP BAR: Tactile Sunlit Status Pill + Audio + Pause */}
            <div className="fixed inset-x-3 top-3 md:inset-x-auto md:right-4 md:top-3.5 z-30 flex items-center justify-between md:justify-end gap-2 md:gap-1.5">
              <div className="flex items-center gap-2.5 rounded-2xl border-2 border-[#0E2A3B] bg-[#FAF6EE]/95 px-3 py-1.5 shadow-[0_4px_0_#0E2A3B]">
                <AvatarPortrait config={draftAvatar} size={24} className="hidden sm:flex" />
                <div className="hidden sm:block font-display text-xs font-black text-[#0EA5A4]">
                  {activeMapDef.shortName}
                </div>
                <div className="hidden sm:block h-3.5 w-[1.5px] bg-[#0E2A3B]/15" />
                <div className="flex items-baseline gap-1">
                  <span className="text-[10px] font-extrabold uppercase text-[#4A6475]">R</span>
                  <span className="font-mono text-xs font-black text-[#0E2A3B]">
                    {roundNumber}/{TOTAL_ROUNDS}
                  </span>
                </div>
                <div className="h-3.5 w-[1.5px] bg-[#0E2A3B]/15" />
                <div className="flex items-baseline gap-1">
                  <span className="font-mono text-xs font-black text-[#FF5A36]">
                    {totalScore.toLocaleString("id-ID")}
                  </span>
                  <span className="text-[10px] font-bold text-[#4A6475]">pts</span>
                </div>

                {hotStreak >= 2 && (
                  <div className="hidden sm:flex items-center gap-0.5 rounded-md bg-[#FFB800] px-1.5 py-0.5 font-mono text-[10px] font-black text-[#0E2A3B]">
                    <Flame className="h-3 w-3 text-[#FF5A36]" />
                    <span>{hotStreak}x</span>
                  </div>
                )}

                {mode === "blitz" && (
                  <>
                    <div className="h-3.5 w-[1.5px] bg-[#0E2A3B]/15" />
                    <span
                      className={`font-mono text-xs font-black ${
                        secondsLeft <= 10
                          ? "text-[#FF5A36] animate-pulse"
                          : secondsLeft <= 25
                          ? "text-[#D97706]"
                          : "text-[#0E2A3B]"
                      }`}
                    >
                      {formatTimer(secondsLeft)}
                    </span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <AudioControls />
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playClick();
                    setPaused(true);
                  }}
                  title="Jeda (Esc)"
                  aria-label="Jeda permainan"
                  className="flex h-9 w-9 items-center justify-center rounded-xl border-2 border-[#0E2A3B] bg-[#FAF6EE]/95 text-[#0E2A3B] shadow-[0_3px_0_#0E2A3B] hover:bg-[#FFB800] active:translate-y-[1px] cursor-pointer"
                >
                  <Pause className="h-4 w-4" strokeWidth={2.5} />
                </button>
              </div>
            </div>

            {/* BOTTOM-LEFT: Minimal Tactile Camera Controls */}
            {mode !== "nmpz" && (
              <div className="fixed left-3 sm:left-4 bottom-20 md:bottom-4 z-20 flex flex-col items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playClick();
                    viewerRef.current?.zoomIn();
                  }}
                  title="Perbesar (+)"
                  aria-label="Perbesar kamera"
                  className="flex h-9 w-9 items-center justify-center rounded-xl border-2 border-[#0E2A3B] bg-[#FAF6EE]/92 text-[#0E2A3B] shadow-[0_3px_0_#0E2A3B] hover:bg-[#FFB800] active:translate-y-[1px] cursor-pointer"
                >
                  <Plus className="h-4 w-4" strokeWidth={2.6} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playClick();
                    viewerRef.current?.zoomOut();
                  }}
                  title="Perkecil (-)"
                  aria-label="Perkecil kamera"
                  className="flex h-9 w-9 items-center justify-center rounded-xl border-2 border-[#0E2A3B] bg-[#FAF6EE]/92 text-[#0E2A3B] shadow-[0_3px_0_#0E2A3B] hover:bg-[#FFB800] active:translate-y-[1px] cursor-pointer"
                >
                  <Minus className="h-4 w-4" strokeWidth={2.6} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playClick();
                    viewerRef.current?.resetView();
                  }}
                  title="Reset arah kamera"
                  aria-label="Reset arah kamera"
                  className="flex h-9 w-9 items-center justify-center rounded-xl border-2 border-[#0E2A3B] bg-[#FAF6EE]/92 text-[#0E2A3B] shadow-[0_3px_0_#0E2A3B] hover:bg-[#FFB800] active:translate-y-[1px] cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" strokeWidth={2.5} />
                </button>
                {stepCount > 0 && (
                  <button
                    type="button"
                    onClick={handleReturnToStart}
                    title="Kembali ke titik awal ronde (R)"
                    aria-label="Kembali ke titik awal ronde"
                    className="flex h-9 w-9 items-center justify-center rounded-xl border-2 border-[#0E2A3B] bg-[#FF5A36] text-white shadow-[0_3px_0_#0E2A3B] hover:bg-[#FF6B4A] active:translate-y-[1px] cursor-pointer"
                  >
                    <Flag className="h-3.5 w-3.5" strokeWidth={2.5} />
                  </button>
                )}
              </div>
            )}

            {/* BOTTOM-RIGHT: Compact Google Maps Minimap */}
            <IndonesiaGuessMap
              mapId={mapId}
              guess={guess}
              onSelectGuess={(coord) => {
                audioEngine.unlock();
                audioEngine.playPinDrop();
                setGuess(coord);
              }}
              onConfirmGuess={() => submitGuess(false)}
              disabled={submittingGuess || paused}
              submitting={submittingGuess}
              mobileOpen={mobileMapOpen}
              onMobileOpenChange={(open) => {
                audioEngine.unlock();
                audioEngine.playClick();
                setMobileMapOpen(open);
              }}
            />

            {/* PAUSE OVERLAY */}
            <AnimatePresence>
              {paused && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="fixed inset-0 z-50 flex items-center justify-center bg-[#0E2A3B]/72 p-4 backdrop-blur-[2px]"
                >
                  <motion.div
                    initial={{ scale: 0.92, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.94, opacity: 0 }}
                    className="w-full max-w-sm rounded-3xl border-[3px] border-[#0E2A3B] bg-[#FAF6EE] p-6 text-[#0E2A3B] shadow-[0_10px_0_#0E2A3B] space-y-4"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="font-display text-2xl font-black">Jeda</h3>
                        <p className="font-mono text-[11px] font-bold text-[#4A6475]">
                          {activeMapDef.name} · Ronde {roundNumber}/{TOTAL_ROUNDS}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPaused(false)}
                        className="flex h-9 w-9 items-center justify-center rounded-xl border-2 border-[#0E2A3B] bg-white cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="space-y-3 rounded-2xl border-2 border-[#0E2A3B]/15 bg-white p-4">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span>Musik Latar (BGM)</span>
                          <button
                            type="button"
                            onClick={() =>
                              updateAudio({ bgmEnabled: !audioSettings.bgmEnabled })
                            }
                            className="font-mono text-[11px] font-black text-[#0EA5A4] cursor-pointer"
                          >
                            {audioSettings.bgmEnabled ? "ON" : "OFF"}
                          </button>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={Math.round(audioSettings.bgmVolume * 100)}
                          disabled={!audioSettings.bgmEnabled}
                          onChange={(e) =>
                            updateAudio({ bgmVolume: Number(e.target.value) / 100 })
                          }
                          className="jn-slider w-full"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span>Efek Suara (SFX)</span>
                          <button
                            type="button"
                            onClick={() =>
                              updateAudio({ sfxEnabled: !audioSettings.sfxEnabled })
                            }
                            className="font-mono text-[11px] font-black text-[#FF5A36] cursor-pointer"
                          >
                            {audioSettings.sfxEnabled ? "ON" : "OFF"}
                          </button>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={Math.round(audioSettings.sfxVolume * 100)}
                          disabled={!audioSettings.sfxEnabled}
                          onChange={(e) =>
                            updateAudio({ sfxVolume: Number(e.target.value) / 100 })
                          }
                          className="jn-slider w-full"
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={() => {
                          audioEngine.playClick();
                          setPaused(false);
                        }}
                        className="w-full rounded-2xl border-2 border-[#0E2A3B] bg-[#10B981] py-3 font-display text-sm font-black text-white shadow-[0_4px_0_#0E2A3B] hover:bg-[#059669] cursor-pointer"
                      >
                        Lanjutkan Permainan
                      </button>
                      <button
                        type="button"
                        onClick={goToLobby}
                        className="w-full rounded-2xl border-2 border-[#0E2A3B] bg-white py-2.5 font-display text-sm font-black text-[#0E2A3B] hover:bg-[#FFE8E0] cursor-pointer"
                      >
                        Keluar ke Menu Utama
                      </button>
                    </div>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.section>
        )}

        {/* ==================== 4. ANIMATED MOTION-GRAPHICS SCORE REVEAL ==================== */}
        {phase === "reveal" && lastReveal && (
          <motion.section
            key={`reveal-${lastReveal.roundNumber}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex h-[100dvh] w-full flex-col bg-[#FAF6EE] text-[#0E2A3B]"
          >
            <ConfettiBurst active={lastReveal.score >= 4200} />

            {/* Top 56%: Google Maps Reveal with Geodesic Arc */}
            <div className="relative h-[55dvh] w-full border-b-[3px] border-[#0E2A3B]">
              <ResultRevealMap
                entries={[
                  {
                    roundNumber: lastReveal.roundNumber,
                    actual: {
                      lat: lastReveal.actual.lat,
                      lng: lastReveal.actual.lng,
                      addressLabel: lastReveal.actual.addressLabel,
                    },
                    guess: lastReveal.guess,
                    distanceLabel: lastReveal.distanceLabel,
                    score: lastReveal.score,
                  },
                ]}
              />

              <div className="pointer-events-none absolute left-3 top-3 z-[500] flex items-center gap-2 rounded-xl border-2 border-[#0E2A3B] bg-[#FAF6EE]/95 px-3 py-1.5 text-xs font-black shadow-[0_3px_0_#0E2A3B]">
                <span>
                  Ronde {lastReveal.roundNumber} / {TOTAL_ROUNDS}
                </span>
                <span className="text-[#0EA5A4]">· {activeMapDef.shortName}</span>
              </div>
            </div>

            {/* Bottom 45%: Kinetic Score Odometer + Stamp + Location Info */}
            <div className="kg-topo-bg flex flex-1 flex-col justify-between overflow-y-auto px-5 py-5 sm:px-8">
              <div className="mx-auto w-full max-w-2xl space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-4xl sm:text-5xl font-black text-[#0E2A3B]">
                        +{animatedScore.toLocaleString("id-ID")}
                      </span>
                      <ScoreStampBadge
                        label={lastReveal.grade.label}
                        tier={lastReveal.grade.tier}
                      />
                    </div>
                    <p className="mt-1 text-sm font-bold text-[#314E60]">
                      {lastReveal.timedOut
                        ? "Waktu habis sebelum tebakan terkunci."
                        : `Tebakanmu berjarak ${lastReveal.distanceLabel} dari titik asli.`}
                    </p>
                  </div>

                  <div className="rounded-2xl border-2 border-[#0E2A3B] bg-white px-4 py-2 text-right shadow-[0_3px_0_#0E2A3B]">
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#4A6475]">
                      Total Skor
                    </div>
                    <div className="font-mono text-xl font-black text-[#FF5A36]">
                      {totalScore.toLocaleString("id-ID")}
                    </div>
                  </div>
                </div>

                {/* Animated Score Meter */}
                <div className="h-3.5 w-full overflow-hidden rounded-full border-2 border-[#0E2A3B] bg-white">
                  <motion.div
                    initial={{ width: "0%" }}
                    animate={{ width: `${Math.min(100, (lastReveal.score / 5000) * 100)}%` }}
                    transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
                    className={`h-full ${
                      lastReveal.score >= 4400
                        ? "bg-[#10B981]"
                        : lastReveal.score >= 2500
                        ? "bg-[#FFB800]"
                        : "bg-[#FF5A36]"
                    }`}
                  />
                </div>

                {/* Actual Indonesian Address Card */}
                <div className="flex items-center justify-between gap-3 rounded-2xl border-2 border-[#0E2A3B] bg-white px-4 py-3 shadow-[0_3px_0_#0E2A3B]">
                  <div className="min-w-0">
                    <div className="font-mono text-[10px] font-extrabold uppercase tracking-wider text-[#0EA5A4]">
                      Lokasi Sebenarnya {lastReveal.actual.shotYear ? `· ${lastReveal.actual.shotYear}` : ""}
                    </div>
                    <div className="font-display text-base font-black text-[#0E2A3B] truncate">
                      {lastReveal.actual.addressLabel}
                    </div>
                  </div>
                  <AvatarPortrait config={draftAvatar} size={40} />
                </div>
              </div>

              <div className="mx-auto mt-4 flex w-full max-w-2xl justify-center">
                <button
                  type="button"
                  onClick={handleContinueAfterReveal}
                  className="flex w-full sm:w-auto items-center justify-center gap-2 rounded-2xl border-2 border-[#0E2A3B] bg-[#FF5A36] px-8 py-3.5 font-display text-base font-black text-white shadow-[0_5px_0_#0E2A3B] hover:bg-[#FF6B4A] active:translate-y-[2px] cursor-pointer"
                >
                  <span>
                    {roundNumber >= TOTAL_ROUNDS
                      ? "Lihat Podium Akhir"
                      : `Lanjut Ronde ${roundNumber + 1}`}
                  </span>
                  <ArrowRight className="h-4 w-4" strokeWidth={2.8} />
                </button>
              </div>
            </div>
          </motion.section>
        )}

        {/* ==================== 5. CELEBRATORY VICTORY SUMMARY SCREEN ==================== */}
        {phase === "summary" && (
          <motion.section
            key="summary"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="kg-topo-bg flex min-h-[100dvh] w-full flex-col bg-[#FAF6EE] text-[#0E2A3B]"
          >
            <ConfettiBurst active={totalScore >= 12000} />

            {/* Top 42%: Full 5-Round Overview Map */}
            <div className="relative h-[40dvh] min-h-[240px] w-full border-b-[3px] border-[#0E2A3B]">
              <ResultRevealMap
                entries={completedRounds.map(
                  (r): RevealEntry => ({
                    roundNumber: r.roundNumber,
                    actual: {
                      lat: r.actual.lat,
                      lng: r.actual.lng,
                      addressLabel: r.actual.addressLabel,
                    },
                    guess: r.guess,
                    distanceLabel: r.distanceLabel,
                    score: r.score,
                  })
                )}
              />
              <div className="pointer-events-none absolute left-3 top-3 z-[500] rounded-xl border-2 border-[#0E2A3B] bg-[#FAF6EE]/95 px-3 py-1.5 font-display text-xs font-black shadow-[0_3px_0_#0E2A3B]">
                Ringkasan 5 Ronde · {activeMapDef.name}
              </div>
            </div>

            {/* Bottom: 3D Celebrating Avatar + Score Breakdown + Actions */}
            <div className="mx-auto grid w-full max-w-5xl flex-1 grid-cols-1 md:grid-cols-[240px_1fr] items-center gap-6 px-5 py-6">
              {/* Left: Celebrating 3D Character */}
              <div className="flex flex-col items-center text-center">
                <Avatar3DStage
                  config={draftAvatar}
                  animation={totalScore >= 10000 ? "celebrate" : "idle"}
                  interactive
                  className="h-48 w-48"
                />
                {scoreSavedOnline ? (
                  <div className="mt-1 rounded-full border-2 border-[#0E2A3B] bg-[#10B981] px-3 py-0.5 font-mono text-[10px] font-black text-white">
                    Tersimpan ke Leaderboard {xpEarnedSummary ? `(+${xpEarnedSummary} XP)` : ""}
                  </div>
                ) : !user ? (
                  <button
                    type="button"
                    onClick={() => {
                      setAuthModalTab("auth");
                      setAuthModalOpen(true);
                    }}
                    className="mt-1 rounded-full border-2 border-[#0E2A3B] bg-[#FFB800] px-3 py-1 font-display text-[11px] font-black text-[#0E2A3B] shadow-[0_2px_0_#0E2A3B] cursor-pointer"
                  >
                    Daftar agar skor masuk Leaderboard!
                  </button>
                ) : null}
              </div>

              {/* Right: Total Score + Animated Round Bars + Buttons */}
              <div className="space-y-4">
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <div>
                    <div className="font-mono text-[11px] font-extrabold uppercase tracking-widest text-[#0EA5A4]">
                      Skor Akhir · Mode {activeModeDef.name}
                    </div>
                    <div className="font-mono text-4xl sm:text-5xl font-black text-[#0E2A3B]">
                      {totalScore.toLocaleString("id-ID")}
                      <span className="text-xl text-[#64748B]"> / 25.000</span>
                    </div>
                  </div>
                </div>

                {/* Per-round animated bars */}
                <div className="space-y-2 rounded-2xl border-2 border-[#0E2A3B] bg-white p-4 shadow-[0_4px_0_#0E2A3B]">
                  {completedRounds.map((r, i) => (
                    <div key={r.roundNumber} className="space-y-1">
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span className="truncate pr-2">
                          <strong className="font-mono text-[#FF5A36]">R{r.roundNumber}</strong>{" "}
                          {r.actual.city || r.actual.province}
                        </span>
                        <span className="shrink-0 font-mono text-[#0E2A3B]">
                          {r.distanceLabel} ·{" "}
                          <strong className="text-[#0EA5A4]">
                            {r.score.toLocaleString("id-ID")}
                          </strong>
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[#FAF6EE]">
                        <motion.div
                          initial={{ width: "0%" }}
                          animate={{ width: `${Math.min(100, (r.score / 5000) * 100)}%` }}
                          transition={{ delay: i * 0.08, duration: 0.55 }}
                          className={`h-full rounded-full ${
                            r.score >= 4200
                              ? "bg-[#10B981]"
                              : r.score >= 2200
                              ? "bg-[#FFB800]"
                              : "bg-[#FF5A36]"
                          }`}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                {/* Action Row */}
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => startSoloGame()}
                    className="flex flex-1 items-center justify-center gap-2 rounded-2xl border-2 border-[#0E2A3B] bg-[#FF5A36] px-5 py-3 font-display text-sm font-black text-white shadow-[0_4px_0_#0E2A3B] hover:bg-[#FF6B4A] cursor-pointer"
                  >
                    <RefreshCw className="h-4 w-4" />
                    <span>Main Lagi</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playClick();
                      setLeaderboardOpen(true);
                    }}
                    className="flex items-center justify-center gap-1.5 rounded-2xl border-2 border-[#0E2A3B] bg-[#FFB800] px-4 py-3 font-display text-sm font-black text-[#0E2A3B] shadow-[0_4px_0_#0E2A3B] cursor-pointer"
                  >
                    <Trophy className="h-4 w-4" />
                    <span>Leaderboard</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleShareScore}
                    className="flex items-center justify-center gap-1.5 rounded-2xl border-2 border-[#0E2A3B] bg-white px-4 py-3 font-display text-sm font-black text-[#0E2A3B] shadow-[0_4px_0_#0E2A3B] cursor-pointer"
                  >
                    {copiedShare ? <Check className="h-4 w-4 text-[#10B981]" /> : <Share2 className="h-4 w-4" />}
                    <span>{copiedShare ? "Disalin!" : "Bagikan"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={goToLobby}
                    className="rounded-2xl border-2 border-[#0E2A3B] bg-[#FAF6EE] px-4 py-3 font-display text-sm font-black text-[#0E2A3B] cursor-pointer"
                  >
                    Menu
                  </button>
                </div>
              </div>
            </div>
          </motion.section>
        )}
      </AnimatePresence>
    </main>
  );
}
