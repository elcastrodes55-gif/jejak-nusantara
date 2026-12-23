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
  ArrowLeft,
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

type GamePhase = "lobby" | "setup" | "loading" | "playing" | "reveal" | "summary" | "multiplayer";
type GameMode = "classic" | "blitz" | "nmpz";
type LobbyDrawer = "none" | "settings";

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
        if (phase === "setup") {
          audioEngine.playClick();
          setPhase("lobby");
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
        {/* ==================== 1. CLEAN SIMPLIFIED MAIN MENU ==================== */}
        {phase === "lobby" && (
          <motion.section
            key="lobby"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="relative flex min-h-[100dvh] w-full flex-col justify-between"
          >
            {/* Sunlit 360° Indonesian Street View backdrop */}
            <MenuScenicBackdrop />

            {/* Clean Top Bar */}
            <header className="relative z-20 flex items-center justify-between gap-3 px-5 sm:px-10 lg:px-14 pt-5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FF5A36] text-white shadow-sm">
                  <MapPin className="h-5 w-5" strokeWidth={2.3} />
                </div>
                <span className="font-display text-lg font-bold tracking-tight text-[#0E2A3B]">
                  KakiGatal
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onMouseEnter={() => audioEngine.playHover()}
                  onClick={() => {
                    audioEngine.unlock();
                    audioEngine.playClick();
                    setLeaderboardOpen(true);
                  }}
                  className="flex items-center gap-1.5 rounded-xl border border-[#0E2A3B]/12 bg-white/90 px-3 py-2 text-xs font-bold text-[#0E2A3B] shadow-xs hover:bg-white cursor-pointer backdrop-blur-xs"
                >
                  <Trophy className="h-3.5 w-3.5 text-[#D97706]" />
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
                  className="flex items-center gap-2 rounded-xl border border-[#0E2A3B]/12 bg-white/90 pl-1.5 pr-3 py-1.5 shadow-xs hover:bg-white cursor-pointer backdrop-blur-xs"
                >
                  {user ? (
                    <>
                      <AvatarPortrait config={draftAvatar} size={26} alt={user.username} />
                      <div className="text-left leading-tight">
                        <div className="font-display text-xs font-bold text-[#0E2A3B] max-w-[96px] truncate">
                          {user.username}
                        </div>
                        <div className="font-mono text-[10px] font-semibold text-[#0EA5A4]">
                          Lv.{rankInfo?.level || 1}
                        </div>
                      </div>
                    </>
                  ) : (
                    <>
                      <UserCircle2 className="h-5 w-5 text-[#FF5A36]" />
                      <span className="text-xs font-bold text-[#0E2A3B]">Masuk</span>
                    </>
                  )}
                </button>

                <AudioControls />
              </div>
            </header>

            {/* Centered Two-Column Hub: Clean Mode Picker | 3D Voxel Character */}
            <div className="relative z-20 mx-auto my-auto grid w-full max-w-5xl grid-cols-1 lg:grid-cols-[1.05fr_0.95fr] items-center gap-8 px-5 sm:px-10 lg:px-14 py-6">
              {/* LEFT: Title + Simple Game Mode Choices (Map comes AFTER picking mode!) */}
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                className="max-w-md space-y-6"
              >
                <div className="space-y-2">
                  <h1 className="font-display text-5xl sm:text-6xl font-black tracking-tight text-[#0E2A3B] leading-[0.98]">
                    Kaki<span className="text-[#FF5A36]">Gatal</span>
                  </h1>
                  <p className="text-sm font-medium text-[#314E60] leading-relaxed">
                    Tebak lokasi jalanan asli di seluruh Indonesia. Pilih mode permainanmu.
                  </p>
                </div>

                {/* Primary Mode Actions — Clean Hierarchy */}
                <div className="space-y-2.5">
                  <button
                    type="button"
                    onMouseEnter={() => audioEngine.playHover()}
                    onClick={() => {
                      audioEngine.unlock();
                      audioEngine.playClick();
                      setPhase("setup");
                    }}
                    className="group flex w-full items-center justify-between rounded-2xl bg-[#FF5A36] px-6 py-4 text-left text-white shadow-[0_8px_24px_rgba(255,90,54,0.28)] transition-all duration-200 hover:bg-[#F04E2B] hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
                  >
                    <div>
                      <div className="font-display text-lg font-bold tracking-tight">
                        Main Solo
                      </div>
                      <div className="text-xs font-medium text-white/85">
                        5 ronde · Pilih peta wilayah Indonesia
                      </div>
                    </div>
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/20 transition-transform group-hover:translate-x-0.5">
                      <Play className="h-5 w-5 fill-current ml-0.5" />
                    </div>
                  </button>

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onMouseEnter={() => audioEngine.playHover()}
                      onClick={() => {
                        audioEngine.unlock();
                        audioEngine.playClick();
                        setMultiplayerTab("duel");
                        setMultiplayerHubOpen(true);
                      }}
                      className="group flex items-center gap-3 rounded-2xl border border-[#0E2A3B]/12 bg-white/92 px-4 py-3.5 text-left text-[#0E2A3B] shadow-xs transition-all duration-200 hover:border-[#0EA5A4] hover:bg-white hover:-translate-y-0.5 cursor-pointer backdrop-blur-xs"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E6F7F7] text-[#0EA5A4]">
                        <Swords className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-display text-sm font-bold">Duel 1v1</div>
                        <div className="text-[11px] font-medium text-[#567082]">
                          Adu 6.000 HP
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
                      className="group flex items-center gap-3 rounded-2xl border border-[#0E2A3B]/12 bg-white/92 px-4 py-3.5 text-left text-[#0E2A3B] shadow-xs transition-all duration-200 hover:border-[#F59E0B] hover:bg-white hover:-translate-y-0.5 cursor-pointer backdrop-blur-xs"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#D97706]">
                        <Users className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-display text-sm font-bold">Mabar</div>
                        <div className="text-[11px] font-medium text-[#567082]">
                          2–8 teman
                        </div>
                      </div>
                    </button>
                  </div>
                </div>

                {/* Quiet Settings Link */}
                <div>
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.unlock();
                      audioEngine.playClick();
                      setDrawer("settings");
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#314E60] hover:text-[#0E2A3B] cursor-pointer"
                  >
                    <Sliders className="h-3.5 w-3.5" />
                    <span>Pengaturan Audio & Kontrol</span>
                  </button>
                </div>
              </motion.div>

              {/* RIGHT: Clean New 3D Voxel Character Showcase */}
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.06, duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
                className="flex flex-col items-center justify-center"
              >
                <Avatar3DStage
                  config={draftAvatar}
                  animation={draftAvatar.pose ?? 0}
                  interactive
                  className="h-64 w-64 sm:h-80 sm:w-80 lg:h-[360px] lg:w-[360px]"
                />

                <button
                  type="button"
                  onMouseEnter={() => audioEngine.playHover()}
                  onClick={() => {
                    audioEngine.unlock();
                    audioEngine.playClick();
                    setAuthModalTab("avatar");
                    setAuthModalOpen(true);
                  }}
                  className="-mt-2 flex items-center gap-2 rounded-full border border-[#0E2A3B]/15 bg-white/92 px-4 py-2 text-xs font-bold text-[#0E2A3B] shadow-xs hover:bg-white transition-colors cursor-pointer backdrop-blur-xs"
                >
                  <Palette className="h-3.5 w-3.5 text-[#FF5A36]" />
                  <span>Ganti Karakter</span>
                </button>
              </motion.div>
            </div>

            {/* Minimal Footer */}
            <footer className="relative z-20 flex items-center justify-between px-5 sm:px-10 lg:px-14 pb-4 text-[11px] font-medium text-[#314E60]">
              <span>
                {user
                  ? `Rekor terbaik: ${user.bestScore.toLocaleString("id-ID")} pts`
                  : stats.bestScore > 0
                  ? `Rekor lokal: ${stats.bestScore.toLocaleString("id-ID")} pts`
                  : "Google Street View Indonesia"}
              </span>
              <span className="hidden sm:inline">9 Peta Nusantara · Sulut & Manado</span>
            </footer>

            {/* Settings Slide-Over Drawer */}
            <AnimatePresence>
              {drawer === "settings" && (
                <>
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={() => setDrawer("none")}
                    className="fixed inset-0 z-40 bg-[#0E2A3B]/45 backdrop-blur-xs"
                  />
                  <motion.aside
                    initial={{ x: "100%" }}
                    animate={{ x: 0 }}
                    exit={{ x: "100%" }}
                    transition={{ type: "spring", stiffness: 360, damping: 34 }}
                    className="fixed inset-y-0 right-0 z-50 flex w-full max-w-sm flex-col border-l border-[#0E2A3B]/12 bg-[#FAF6EE] shadow-2xl"
                  >
                    <div className="flex items-center justify-between border-b border-[#0E2A3B]/10 bg-white px-5 py-4">
                      <h2 className="font-display text-lg font-bold text-[#0E2A3B]">
                        Pengaturan & Kontrol
                      </h2>
                      <button
                        type="button"
                        onClick={() => {
                          audioEngine.playClick();
                          setDrawer("none");
                        }}
                        aria-label="Tutup panel"
                        className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#0E2A3B]/12 bg-[#FAF6EE] hover:bg-[#EFE8DA] cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="flex-1 overflow-y-auto p-5 space-y-4">
                      <div className="rounded-2xl border border-[#0E2A3B]/10 bg-white p-4 space-y-4">
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2 text-xs font-bold">
                              <Music className="h-4 w-4 text-[#0EA5A4]" />
                              <span>Musik Latar (BGM)</span>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                updateAudio({ bgmEnabled: !audioSettings.bgmEnabled })
                              }
                              className={`rounded-lg px-2.5 py-0.5 font-mono text-[10px] font-bold cursor-pointer ${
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

                        <div className="space-y-2 border-t border-[#0E2A3B]/8 pt-4">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2 text-xs font-bold">
                              <Volume2 className="h-4 w-4 text-[#FF5A36]" />
                              <span>Efek Suara (SFX)</span>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                updateAudio({ sfxEnabled: !audioSettings.sfxEnabled })
                              }
                              className={`rounded-lg px-2.5 py-0.5 font-mono text-[10px] font-bold cursor-pointer ${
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

                      <div className="rounded-2xl border border-[#0E2A3B]/10 bg-white p-4 space-y-2">
                        <div className="text-xs font-bold text-[#0E2A3B] mb-2">
                          Pintasan Keyboard
                        </div>
                        {[
                          ["Klik Jalan", "Melangkah maju"],
                          ["Geser Layar", "Putar kamera 360°"],
                          ["W / S / ↑ / ↓", "Maju & mundur"],
                          ["Space", "Kunci tebakan / lanjut"],
                          ["R", "Kembali ke titik awal"],
                          ["Esc", "Menu jeda"],
                        ].map(([k, d]) => (
                          <div
                            key={k}
                            className="flex items-center justify-between text-xs text-[#4A6475]"
                          >
                            <span>{d}</span>
                            <kbd className="rounded-md border border-[#0E2A3B]/15 bg-[#FAF6EE] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#0E2A3B]">
                              {k}
                            </kbd>
                          </div>
                        ))}
                      </div>
                    </div>
                  </motion.aside>
                </>
              )}
            </AnimatePresence>
          </motion.section>
        )}

        {/* ==================== 1B. POST-MODE MAP & RULE SELECTION ==================== */}
        {phase === "setup" && (
          <motion.section
            key="setup"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
            className="kg-topo-bg flex min-h-[100dvh] w-full flex-col bg-[#FAF6EE] text-[#0E2A3B]"
          >
            {/* Clean Header */}
            <header className="flex items-center justify-between border-b border-[#0E2A3B]/10 bg-white/90 px-5 sm:px-10 py-4 backdrop-blur-xs">
              <button
                type="button"
                onClick={() => {
                  audioEngine.playClick();
                  setPhase("lobby");
                }}
                className="flex items-center gap-2 rounded-xl border border-[#0E2A3B]/12 bg-[#FAF6EE] px-3.5 py-2 text-xs font-bold text-[#0E2A3B] hover:bg-[#EFE8DA] cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Kembali</span>
              </button>

              <div className="font-display text-base font-bold text-[#0E2A3B]">
                Main Solo · Pilih Peta
              </div>

              <AudioControls />
            </header>

            <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-between gap-6 px-5 sm:px-8 py-6">
              <div className="space-y-6">
                {/* Rule Selector */}
                <div className="space-y-2">
                  <div className="text-xs font-bold text-[#4A6475]">Aturan Permainan</div>
                  <div className="grid grid-cols-3 gap-2">
                    {(["classic", "blitz", "nmpz"] as GameMode[]).map((mId) => {
                      const def = MODE_DEFINITIONS[mId];
                      const active = mode === mId;
                      return (
                        <button
                          key={mId}
                          type="button"
                          onClick={() => {
                            audioEngine.playClick();
                            setMode(mId);
                          }}
                          className={`rounded-xl border px-3.5 py-3 text-left transition-all cursor-pointer ${
                            active
                              ? "border-[#0EA5A4] bg-[#0EA5A4] text-white shadow-xs"
                              : "border-[#0E2A3B]/12 bg-white text-[#0E2A3B] hover:border-[#0E2A3B]/30"
                          }`}
                        >
                          <div className="font-display text-sm font-bold">{def.name}</div>
                          <div
                            className={`mt-0.5 text-[11px] line-clamp-1 ${
                              active ? "text-white/90" : "text-[#567082]"
                            }`}
                          >
                            {mId === "classic"
                              ? "Bebas jalan & zoom"
                              : mId === "blitz"
                              ? "60 detik per ronde"
                              : "Kamera terkunci"}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Map Region Grid */}
                <div className="space-y-2">
                  <div className="text-xs font-bold text-[#4A6475]">Pilih Peta Wilayah</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {MAP_ORDER.map((id) => {
                      const def = MAP_DEFINITIONS[id];
                      const active = mapId === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onMouseEnter={() => audioEngine.playHover()}
                          onClick={() => {
                            audioEngine.playClick();
                            setMapId(id);
                          }}
                          className={`flex items-start justify-between gap-2 rounded-2xl border p-4 text-left transition-all cursor-pointer ${
                            active
                              ? "border-[#FF5A36] bg-[#FFF4F1] shadow-xs ring-1 ring-[#FF5A36]"
                              : "border-[#0E2A3B]/12 bg-white hover:border-[#0E2A3B]/30"
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-display text-sm font-bold text-[#0E2A3B]">
                                {def.name}
                              </span>
                              {def.badge && (
                                <span className="rounded-md bg-[#FEF3C7] px-1.5 py-0.5 text-[10px] font-bold text-[#B45309]">
                                  {def.badge}
                                </span>
                              )}
                            </div>
                            <p className="mt-1 text-xs text-[#567082] line-clamp-1">
                              {def.tagline}
                            </p>
                          </div>
                          {active && (
                            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FF5A36] text-white mt-0.5">
                              <Check className="h-3 w-3" strokeWidth={3} />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Clean Bottom Start Bar */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 rounded-2xl border border-[#0E2A3B]/10 bg-white p-4 shadow-xs">
                <div>
                  <div className="font-display text-sm font-bold text-[#0E2A3B]">
                    {activeMapDef.name}
                  </div>
                  <div className="text-xs text-[#567082]">
                    5 Ronde · Mode {activeModeDef.name}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => startSoloGame(mapId)}
                  className="flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#FF5A36] px-7 py-3.5 font-display text-sm font-bold text-white shadow-sm hover:bg-[#F04E2B] cursor-pointer"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>Mulai Main</span>
                </button>
              </div>
            </div>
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

        {/* ==================== 4. WIDE GEOGUESSR-STYLE SCORE REVEAL ==================== */}
        {phase === "reveal" && lastReveal && (
          <motion.section
            key={`reveal-${lastReveal.roundNumber}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="flex h-[100dvh] w-full flex-col bg-[#FAF6EE] text-[#0E2A3B]"
          >
            <ConfettiBurst active={lastReveal.score >= 4200} />

            {/* Wide Open Google Maps Reveal (~78–80% of screen height) */}
            <div className="relative flex-1 min-h-0 w-full">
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

              {/* Clean Floating Round & Location Pill */}
              <motion.div
                initial={{ y: -10, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.08, duration: 0.25 }}
                className="pointer-events-none absolute left-4 top-4 z-[500] max-w-[calc(100vw-2rem)] rounded-xl border border-[#0E2A3B]/15 bg-white/95 px-3.5 py-2 shadow-md backdrop-blur-xs"
              >
                <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#0EA5A4]">
                  Ronde {lastReveal.roundNumber} / {TOTAL_ROUNDS} · {activeMapDef.shortName}
                  {lastReveal.actual.shotYear ? ` · ${lastReveal.actual.shotYear}` : ""}
                </div>
                <div className="font-display text-sm font-bold text-[#0E2A3B] truncate">
                  {lastReveal.actual.addressLabel}
                </div>
              </motion.div>
            </div>

            {/* Clean Compact GeoGuessr Bottom Result Bar */}
            <motion.div
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
              className="shrink-0 border-t border-[#0E2A3B]/12 bg-white"
            >
              {/* Crisp Animated Progress Bar Along Top Edge */}
              <div className="h-1.5 w-full bg-[#EFE9DD]">
                <motion.div
                  initial={{ width: "0%" }}
                  animate={{ width: `${Math.min(100, (lastReveal.score / 5000) * 100)}%` }}
                  transition={{ duration: 0.72, ease: [0.22, 1, 0.36, 1] }}
                  className={`h-full ${
                    lastReveal.score >= 4400
                      ? "bg-[#10B981]"
                      : lastReveal.score >= 2500
                      ? "bg-[#F59E0B]"
                      : "bg-[#FF5A36]"
                  }`}
                />
              </div>

              <div className="mx-auto flex w-full max-w-5xl flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-8">
                {/* Score & Distance */}
                <div className="flex items-center gap-3.5 min-w-0">
                  <AvatarPortrait config={draftAvatar} size={42} className="hidden sm:flex shrink-0" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="font-mono text-3xl sm:text-4xl font-black tracking-tight text-[#0E2A3B]">
                        +{animatedScore.toLocaleString("id-ID")}
                      </span>
                      <span className="text-xs font-semibold text-[#64748B]">poin</span>
                      <ScoreStampBadge
                        label={lastReveal.grade.label}
                        tier={lastReveal.grade.tier}
                      />
                    </div>
                    <p className="mt-0.5 text-xs sm:text-sm font-medium text-[#4A6475] truncate">
                      {lastReveal.timedOut
                        ? "Waktu habis sebelum tebakan terkunci."
                        : `Tebakanmu berjarak ${lastReveal.distanceLabel} dari lokasi asli.`}
                    </p>
                  </div>
                </div>

                {/* Total + Primary Next Action */}
                <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                  <div className="text-left sm:text-right">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                      Total Skor
                    </div>
                    <div className="font-mono text-lg font-bold text-[#0E2A3B]">
                      {totalScore.toLocaleString("id-ID")}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleContinueAfterReveal}
                    className="flex items-center justify-center gap-2 rounded-xl bg-[#FF5A36] px-6 py-3 font-display text-sm font-bold text-white shadow-sm hover:bg-[#F04E2B] active:scale-[0.98] transition-all cursor-pointer"
                  >
                    <span>
                      {roundNumber >= TOTAL_ROUNDS
                        ? "Lihat Ringkasan"
                        : `Lanjut Ronde ${roundNumber + 1}`}
                    </span>
                    <ArrowRight className="h-4 w-4" strokeWidth={2.5} />
                  </button>
                </div>
              </div>
            </motion.div>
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
