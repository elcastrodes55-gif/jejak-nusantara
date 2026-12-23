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
  Eye,
  EyeOff,
} from "lucide-react";
import PanoramaViewer, { PanoramaViewerHandle } from "./PanoramaViewer";
import IndonesiaGuessMap, { GuessCoord } from "./IndonesiaGuessMap";
import ResultRevealMap, { RevealEntry } from "./ResultRevealMap";
import CompassBar from "./CompassBar";
import AudioControls from "./AudioControls";
import SpaceEarthBackdrop from "./SpaceEarthBackdrop";
import Avatar3DStage from "./Avatar3DStage";
import AvatarPortrait from "./AvatarPortrait";
import AuthAvatarModal from "./AuthAvatarModal";
import LeaderboardModal from "./LeaderboardModal";
import MultiplayerHubModal from "./MultiplayerHubModal";
import MultiplayerRoomView from "./MultiplayerRoomView";
import InteractiveMapPickerModal from "./InteractiveMapPickerModal";
import {
  ConfettiBurst,
  RoundStingerOverlay,
  ScoreStampBadge,
} from "./MotionEffects";
import {
  AvatarConfig,
  CHARACTER_CATALOG,
  DEFAULT_AVATAR,
  getPlayerRankFromXp,
  PlayerProfile,
  sanitizeAvatar,
} from "@/lib/avatar";
import {
  AccuracyGrade,
  MAP_DEFINITIONS,
  MapRegionId,
} from "@/lib/regions";
import { PanoZoomSize, RoadLink } from "@/lib/streetview";
import { audioEngine, AudioSettings } from "@/lib/audio";

type GamePhase = "lobby" | "loading" | "playing" | "reveal" | "summary" | "multiplayer";
type GameMode = "classic" | "blitz" | "nmpz";
type SideDrawer = "none" | "mode" | "settings";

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
const AVATAR_LOCAL_KEY = "kakigatal_voxel_avatar_v4";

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
  const [drawer, setDrawer] = useState<SideDrawer>("none");
  const [mapPickerOpen, setMapPickerOpen] = useState(false);
  const [mapId, setMapId] = useState<MapRegionId>("indonesia");
  const [mode, setMode] = useState<GameMode>("classic");

  // User account & Sulut Voxel 3D Avatar state
  const [user, setUser] = useState<PlayerProfile | null>(null);
  const [draftAvatar, setDraftAvatar] = useState<AvatarConfig>(DEFAULT_AVATAR);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<"auth" | "avatar">("auth");
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [multiplayerHubOpen, setMultiplayerHubOpen] = useState(false);
  const [multiplayerTab, setMultiplayerTab] = useState<"duel" | "party">("duel");
  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(null);
  const [pendingInviteRoom, setPendingInviteRoom] = useState<string | null>(null);

  const [audioSettings, setAudioSettings] = useState<AudioSettings>(() =>
    audioEngine.getSettings()
  );

  // Solo match state
  const [roundNumber, setRoundNumber] = useState(1);
  const [currentRound, setCurrentRound] = useState<RoundData | null>(null);
  const [completedRounds, setCompletedRounds] = useState<CompletedRound[]>([]);
  const [lastReveal, setLastReveal] = useState<CompletedRound | null>(null);
  const [revealCardCollapsed, setRevealCardCollapsed] = useState(false);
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
  const charMeta = CHARACTER_CATALOG[draftAvatar.character] || CHARACTER_CATALOG.peks;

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
      setRevealCardCollapsed(false);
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
      setMapPickerOpen(false);
      setCompletedRounds([]);
      setLastReveal(null);
      setXpEarnedSummary(null);
      setScoreSavedOnline(false);
      playedZoneHashesRef.current = [];
      fetchFreshRound(1, target);
    },
    [mapId, fetchFreshRound]
  );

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
        setRevealCardCollapsed(false);
        setPhase("reveal");

        audioEngine.playReveal(result.score);
        setAnimatedScore(0);
        const startTime = performance.now();
        const dur = 860;
        let lastTick = 0;
        const animateScore = (now: number) => {
          const p = Math.min(1, (now - startTime) / dur);
          const eased = 1 - Math.pow(1 - p, 3);
          const val = Math.round(result.score * eased);
          setAnimatedScore(val);
          if (now - lastTick > 62 && p < 0.94 && result.score > 0) {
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
          // ignore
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

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (authModalOpen || leaderboardOpen || multiplayerHubOpen || mapPickerOpen) return;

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
    mapPickerOpen,
    submitGuess,
    handleReturnToStart,
    handleContinueAfterReveal,
  ]);

  const rankInfo = user ? getPlayerRankFromXp(user.xp) : null;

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
    <main className="relative min-h-[100dvh] w-full overflow-x-hidden bg-[#040814] text-slate-100">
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

      <InteractiveMapPickerModal
        open={mapPickerOpen}
        selectedMapId={mapId}
        onSelectMap={(id) => setMapId(id)}
        onPlayNow={(id) => startSoloGame(id)}
        onClose={() => setMapPickerOpen(false)}
      />

      <AnimatePresence mode="wait">
        {/* ==================== 1. SPACE & EARTH OZONE MAIN MENU ==================== */}
        {phase === "lobby" && (
          <motion.section
            key="lobby"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, scale: 1.03 }}
            transition={{ duration: 0.3 }}
            className="relative flex min-h-[100dvh] w-full flex-col justify-between"
          >
            {/* 2D HTML5 Canvas Space + Curved Earth Horizon with Blue Ozone Halo & Parallax */}
            <SpaceEarthBackdrop />

            {/* Top Navigation Bar */}
            <header className="relative z-20 flex items-center justify-between gap-3 px-4 sm:px-10 lg:px-14 pt-4 sm:pt-6">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-sky-400/40 bg-sky-500/15 text-sky-300 shadow-[0_0_18px_rgba(56,189,248,0.28)]">
                  <MapPin className="h-5 w-5" strokeWidth={2.4} />
                </div>
                <div className="hidden sm:block leading-tight">
                  <div className="font-display text-lg font-bold tracking-tight text-white">
                    Kaki<span className="text-sky-400">Gatal</span>
                  </div>
                  <div className="font-mono text-[9px] font-semibold uppercase tracking-[0.22em] text-sky-300/70">
                    Nusantara 360°
                  </div>
                </div>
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
                  className="flex items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-400/12 px-3 py-1.5 font-display text-xs font-bold text-amber-200 backdrop-blur-md hover:bg-amber-400/22 cursor-pointer"
                >
                  <Trophy className="h-3.5 w-3.5 text-amber-300" />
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
                  className="flex items-center gap-2 rounded-xl border border-sky-400/30 bg-[#071124]/82 pl-1.5 pr-3 py-1 backdrop-blur-md hover:border-sky-400/70 cursor-pointer"
                >
                  {user ? (
                    <>
                      <AvatarPortrait config={draftAvatar} size={28} alt={user.username} />
                      <div className="text-left leading-tight">
                        <div className="font-display text-xs font-bold text-white max-w-[100px] truncate">
                          {user.username}
                        </div>
                        <div className="font-mono text-[9px] text-sky-300">
                          Lv.{rankInfo?.level || 1} · {user.duelRating} ELO
                        </div>
                      </div>
                    </>
                  ) : (
                    <>
                      <UserCircle2 className="h-6 w-6 text-sky-400" />
                      <span className="font-display text-xs font-bold text-white">
                        Masuk / Daftar
                      </span>
                    </>
                  )}
                </button>

                <AudioControls />
              </div>
            </header>

            {/* Center Split Stage: Left Clean Space-Game Menu | Right Hero 3D Voxel Character */}
            <div className="relative z-20 mx-auto my-auto grid w-full max-w-6xl grid-cols-1 lg:grid-cols-[1.06fr_0.94fr] items-center gap-6 px-5 sm:px-10 lg:px-14 py-4">
              {/* LEFT COLUMN */}
              <motion.div
                initial={{ opacity: 0, x: -22 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
                className="max-w-lg space-y-5"
              >
                <div className="space-y-2.5">
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/35 bg-sky-500/12 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-sky-200 backdrop-blur-sm">
                    <Sparkles className="h-3 w-3 text-sky-400 shrink-0" />
                    <span>STREET VIEW 360° · SOLO · MABAR · DUEL</span>
                  </div>
                  <h1 className="font-display text-5xl sm:text-6xl font-bold tracking-tight text-white leading-[0.98] drop-shadow-[0_4px_28px_rgba(56,189,248,0.28)]">
                    Kaki<span className="text-sky-400">Gatal</span>
                  </h1>
                  <p className="text-sm text-slate-300 max-w-md leading-relaxed">
                    Turun dari orbit ke jalanan asli Nusantara. Susuri Google Street View, tebak titiknya di peta, dan adu tajam bersama teman!
                  </p>
                </div>

                {/* Primary Hero Play CTA */}
                <div className="space-y-3">
                  <button
                    type="button"
                    onMouseEnter={() => audioEngine.playHover()}
                    onClick={() => startSoloGame()}
                    className="group flex w-full items-center justify-between rounded-2xl border border-sky-300/45 bg-gradient-to-r from-sky-500 via-blue-600 to-indigo-600 px-6 py-4 text-left text-white shadow-[0_12px_36px_rgba(14,165,233,0.38)] transition-all duration-150 hover:brightness-110 hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
                  >
                    <div>
                      <div className="font-display text-xl font-bold tracking-wide">
                        MULAI MAIN SOLO
                      </div>
                      <div className="mt-0.5 text-xs font-medium text-sky-100/90">
                        {activeMapDef.name} · Mode {activeModeDef.name}
                      </div>
                    </div>
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15 border border-white/25 transition-transform group-hover:scale-105">
                      <Play className="h-5 w-5 fill-current ml-0.5" />
                    </div>
                  </button>

                  {/* Online Row: Duel 1v1 + Mabar */}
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
                      className="group flex items-center gap-3 rounded-2xl border border-amber-400/35 bg-[#081529]/82 px-3.5 py-3 text-left backdrop-blur-md hover:border-amber-400/80 hover:bg-amber-400/12 transition-all cursor-pointer"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-400/30 bg-amber-400/15 text-amber-300">
                        <Swords className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-display text-sm font-bold text-white">Duel 1v1</div>
                        <div className="text-[11px] text-amber-200/80 truncate">6.000 HP</div>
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
                      className="group flex items-center gap-3 rounded-2xl border border-teal-400/35 bg-[#081529]/82 px-3.5 py-3 text-left backdrop-blur-md hover:border-teal-400/80 hover:bg-teal-400/12 transition-all cursor-pointer"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-teal-400/30 bg-teal-400/15 text-teal-300">
                        <Users className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-display text-sm font-bold text-white">Mabar</div>
                        <div className="text-[11px] text-teal-200/80 truncate">2–8 + Chat</div>
                      </div>
                    </button>
                  </div>
                </div>

                {/* Compact Interactive Bar: Pilih Peta (Real Map!) / Mode / Pengaturan */}
                <div className="grid grid-cols-3 gap-2 pt-1">
                  <button
                    type="button"
                    onMouseEnter={() => audioEngine.playHover()}
                    onClick={() => {
                      audioEngine.unlock();
                      audioEngine.playClick();
                      setMapPickerOpen(true);
                    }}
                    className="flex flex-col items-start justify-between rounded-xl border border-sky-400/25 bg-[#071124]/78 p-3 text-left backdrop-blur-md hover:border-sky-400/75 hover:bg-sky-500/12 transition-all cursor-pointer"
                  >
                    <div className="flex w-full items-center justify-between">
                      <MapIcon className="h-4 w-4 text-sky-400" />
                      <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                    </div>
                    <div className="mt-2">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Peta
                      </div>
                      <div className="font-display text-xs font-bold text-white truncate">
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
                    className="flex flex-col items-start justify-between rounded-xl border border-white/12 bg-[#071124]/78 p-3 text-left backdrop-blur-md hover:border-sky-400/55 hover:bg-white/[0.08] transition-all cursor-pointer"
                  >
                    <div className="flex w-full items-center justify-between">
                      <Compass className="h-4 w-4 text-amber-300" />
                      <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                    </div>
                    <div className="mt-2">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Mode
                      </div>
                      <div className="font-display text-xs font-bold text-white truncate">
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
                    className="flex flex-col items-start justify-between rounded-xl border border-white/12 bg-[#071124]/78 p-3 text-left backdrop-blur-md hover:border-sky-400/55 hover:bg-white/[0.08] transition-all cursor-pointer"
                  >
                    <div className="flex w-full items-center justify-between">
                      <Sliders className="h-4 w-4 text-teal-300" />
                      <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                    </div>
                    <div className="mt-2">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Audio
                      </div>
                      <div className="font-display text-xs font-bold text-white">
                        Pengaturan
                      </div>
                    </div>
                  </button>
                </div>
              </motion.div>

              {/* RIGHT COLUMN: Hero Live 3D Sulut Voxel Character above glowing Earth horizon */}
              <motion.div
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.1, duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                className="flex flex-col items-center justify-center pb-4"
              >
                <div className="relative flex flex-col items-center">
                  {/* Floating Name & Character Tag */}
                  <div className="mb-1 flex items-center gap-2 rounded-full border border-sky-400/35 bg-[#071124]/82 px-4 py-1 backdrop-blur-md shadow-[0_0_20px_rgba(56,189,248,0.18)]">
                    <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34D399]" />
                    <span className="font-display text-xs font-bold text-white">
                      {user ? user.username : "Petualang Tamu"}
                    </span>
                    <span className="text-[10px] font-mono text-sky-300">
                      · {charMeta.name}
                    </span>
                  </div>

                  {/* Interactive 3D Sulut Voxel Character Stage */}
                  <Avatar3DStage
                    config={draftAvatar}
                    interactive
                    className="h-72 w-72 sm:h-80 sm:w-80 lg:h-[385px] lg:w-[385px]"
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
                    className="-mt-2 flex items-center gap-2 rounded-xl border border-sky-400/40 bg-[#071124]/88 px-4 py-2 font-display text-xs font-bold text-sky-200 backdrop-blur-md shadow-[0_0_20px_rgba(56,189,248,0.2)] hover:bg-sky-500/20 hover:text-white transition-all cursor-pointer"
                  >
                    <Palette className="h-4 w-4 text-sky-400" />
                    <span>Edit Karakter 3D</span>
                  </button>
                </div>
              </motion.div>
            </div>

            {/* Quiet Bottom Telemetry Bar */}
            <footer className="relative z-20 flex flex-wrap items-center justify-between gap-3 px-5 sm:px-10 lg:px-14 pb-4 text-[11px] text-slate-300/85">
              <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#050C1B]/72 px-3 py-1 font-mono backdrop-blur-sm">
                {user ? (
                  <>
                    <span>
                      REKOR <strong className="text-amber-300">{user.bestScore.toLocaleString("id-ID")}</strong>
                    </span>
                    <span>·</span>
                    <span>{user.duelWins} MENANG DUEL</span>
                  </>
                ) : stats.bestScore > 0 ? (
                  <>
                    <span>
                      REKOR LOKAL <strong className="text-amber-300">{stats.bestScore.toLocaleString("id-ID")}</strong>
                    </span>
                    <span>·</span>
                    <span>{stats.gamesPlayed} SESI</span>
                  </>
                ) : (
                  <span>PEKS · KABASARAN · PALA — SULUT VOXEL 3D</span>
                )}
              </div>
              <span className="rounded-xl border border-white/10 bg-[#050C1B]/72 px-3 py-1 font-mono text-[10px] backdrop-blur-sm">
                KakiGatal · 9 Peta Indonesia termasuk Sulut & Manado
              </span>
            </footer>

            {/* SLIDE-OVER DRAWER (Mode / Settings) */}
            <AnimatePresence>
              {drawer !== "none" && (
                <>
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={() => setDrawer("none")}
                    className="fixed inset-0 z-40 bg-[#030714]/65 backdrop-blur-sm"
                  />
                  <motion.aside
                    initial={{ x: "100%" }}
                    animate={{ x: 0 }}
                    exit={{ x: "100%" }}
                    transition={{ type: "spring", stiffness: 340, damping: 32 }}
                    className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-sky-400/25 bg-[#071124]/98 text-slate-100 shadow-2xl"
                  >
                    <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
                      <div>
                        <h2 className="font-display text-xl font-bold text-white">
                          {drawer === "mode" ? "Mode Permainan" : "Pengaturan & Kontrol"}
                        </h2>
                        <p className="text-xs text-slate-400">
                          {drawer === "mode"
                            ? "Default Klasik seperti GeoGuessr asli"
                            : "Atur musik latar Nusantara & efek suara"}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          audioEngine.playClick();
                          setDrawer("none");
                        }}
                        aria-label="Tutup panel"
                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/12 bg-white/5 text-slate-300 hover:bg-white/15 cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="flex-1 overflow-y-auto p-5 space-y-3">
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
                              className={`flex w-full flex-col gap-1 rounded-2xl border p-4 text-left transition-all cursor-pointer ${
                                selected
                                  ? "border-sky-400 bg-sky-500/20 text-white shadow-[0_0_18px_rgba(56,189,248,0.2)]"
                                  : "border-white/10 bg-white/[0.03] text-slate-200 hover:border-white/25"
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-display text-base font-bold">
                                  {def.name}
                                </span>
                                <span
                                  className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-bold ${
                                    selected
                                      ? "bg-sky-400 text-[#041022]"
                                      : "bg-white/10 text-slate-300"
                                  }`}
                                >
                                  {def.tag}
                                </span>
                              </div>
                              <p className="text-xs text-slate-300">{def.desc}</p>
                            </button>
                          );
                        })}

                      {drawer === "settings" && (
                        <div className="space-y-4">
                          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-4">
                            <div className="space-y-2">
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2 text-xs font-bold">
                                  <Music className="h-4 w-4 text-sky-400" />
                                  <span>Musik Latar (BGM)</span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateAudio({ bgmEnabled: !audioSettings.bgmEnabled })
                                  }
                                  className={`rounded-lg px-2.5 py-0.5 font-mono text-[10px] font-bold cursor-pointer ${
                                    audioSettings.bgmEnabled
                                      ? "bg-emerald-500 text-[#041022]"
                                      : "bg-white/10 text-slate-400"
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

                            <div className="space-y-2 border-t border-white/10 pt-4">
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2 text-xs font-bold">
                                  <Volume2 className="h-4 w-4 text-amber-300" />
                                  <span>Efek Suara (SFX)</span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateAudio({ sfxEnabled: !audioSettings.sfxEnabled })
                                  }
                                  className={`rounded-lg px-2.5 py-0.5 font-mono text-[10px] font-bold cursor-pointer ${
                                    audioSettings.sfxEnabled
                                      ? "bg-emerald-500 text-[#041022]"
                                      : "bg-white/10 text-slate-400"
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

                          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-2">
                            <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-slate-400">
                              Kontrol Bermain
                            </div>
                            {[
                              ["Klik Jalan", "Melangkah maju di Google Street View"],
                              ["Klik Peta Pojok", "Buka peta lebar di tengah layar"],
                              ["W / S / ↑ / ↓", "Maju & mundur cepat"],
                              ["Space", "Kunci tebakan / lanjut ronde"],
                              ["R", "Kembali ke titik awal ronde"],
                              ["Esc", "Tutup peta / jeda"],
                            ].map(([k, d]) => (
                              <div
                                key={k}
                                className="flex items-center justify-between text-xs text-slate-300"
                              >
                                <span>{d}</span>
                                <kbd className="rounded-md border border-white/15 bg-white/8 px-2 py-0.5 font-mono text-[10px] font-bold text-sky-300">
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

        {/* ==================== 2. SMOOTH ORBITAL DROP LOADING SCREEN ==================== */}
        {phase === "loading" && (
          <motion.section
            key="loading"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="relative flex min-h-[100dvh] w-full flex-col items-center justify-center px-6 text-center"
          >
            <SpaceEarthBackdrop />
            <div className="relative z-10">
              {loadError ? (
                <div className="max-w-sm space-y-4 rounded-3xl border border-rose-400/35 bg-[#071124]/92 p-6 backdrop-blur-md">
                  <p className="text-sm font-semibold text-rose-200">{loadError}</p>
                  <div className="flex items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => fetchFreshRound(roundNumber, mapId)}
                      className="flex items-center gap-2 rounded-xl bg-sky-500 px-4 py-2.5 text-xs font-bold text-[#041022] cursor-pointer"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>Coba Lagi</span>
                    </button>
                    <button
                      type="button"
                      onClick={goToLobby}
                      className="rounded-xl border border-white/15 bg-white/8 px-4 py-2.5 text-xs font-bold text-white cursor-pointer"
                    >
                      Menu Utama
                    </button>
                  </div>
                </div>
              ) : (
                <div className="w-72 space-y-4 rounded-3xl border border-sky-400/30 bg-[#071124]/88 p-6 backdrop-blur-md shadow-[0_0_40px_rgba(56,189,248,0.2)]">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-sky-400/40 bg-sky-500/20 text-sky-300 animate-pulse">
                    <Compass className="h-6 w-6 animate-spin" style={{ animationDuration: "3s" }} />
                  </div>
                  <div className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-sky-300">
                    Ronde {roundNumber} / {TOTAL_ROUNDS} · {activeMapDef.shortName}
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                    <div className="jn-indeterminate-bar h-full w-1/3 bg-sky-400" />
                  </div>
                  <p className="text-xs text-slate-300">
                    Mendarat di jalanan Google Street View...
                  </p>
                </div>
              )}
            </div>
          </motion.section>
        )}

        {/* ==================== 3. ACTIVE GAMEPLAY ==================== */}
        {phase === "playing" && currentRound && (
          <motion.section
            key={`play-${roundNumber}`}
            initial={{ opacity: 0, scale: 1.03 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            className="relative h-[100dvh] w-full overflow-hidden bg-[#050B18]"
          >
            <RoundStingerOverlay
              visible={showRoundStinger}
              roundNumber={roundNumber}
              totalRounds={TOTAL_ROUNDS}
              mapName={activeMapDef.name}
              subtitle={`Mode ${activeModeDef.name}`}
            />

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

            {/* TOP-CENTER: Compass (cleanly below top row on mobile) */}
            <div className="pointer-events-none fixed left-1/2 top-[60px] md:top-3 z-30 -translate-x-1/2">
              <CompassBar headingDeg={compassDeg} />
            </div>

            {/* TOP BAR: Sleek Space-Ozone Status HUD */}
            <div className="fixed inset-x-3 top-3 md:inset-x-auto md:right-4 md:top-3.5 z-30 flex items-center justify-between md:justify-end gap-2 md:gap-1.5">
              <div className="flex items-center gap-2.5 rounded-2xl border border-sky-400/30 bg-[#071124]/88 px-3 py-1.5 backdrop-blur-md shadow-xl">
                <AvatarPortrait config={draftAvatar} size={24} className="hidden sm:flex" />
                <div className="hidden sm:block font-display text-xs font-bold text-sky-300">
                  {activeMapDef.shortName}
                </div>
                <div className="hidden sm:block h-3.5 w-[1px] bg-white/15" />
                <div className="flex items-baseline gap-1">
                  <span className="text-[10px] font-bold uppercase text-slate-400">R</span>
                  <span className="font-mono text-xs font-bold text-white">
                    {roundNumber}/{TOTAL_ROUNDS}
                  </span>
                </div>
                <div className="h-3.5 w-[1px] bg-white/15" />
                <div className="flex items-baseline gap-1">
                  <span className="font-mono text-xs font-bold text-amber-300">
                    {totalScore.toLocaleString("id-ID")}
                  </span>
                  <span className="text-[10px] text-slate-400">pts</span>
                </div>

                {hotStreak >= 2 && (
                  <div className="hidden sm:flex items-center gap-0.5 rounded-md bg-amber-400/20 border border-amber-400/40 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                    <Flame className="h-3 w-3" />
                    <span>{hotStreak}x</span>
                  </div>
                )}

                {mode === "blitz" && (
                  <>
                    <div className="h-3.5 w-[1px] bg-white/15" />
                    <span
                      className={`font-mono text-xs font-bold ${
                        secondsLeft <= 10
                          ? "text-rose-400 animate-pulse"
                          : secondsLeft <= 25
                          ? "text-amber-300"
                          : "text-white"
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
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-sky-400/25 bg-[#071124]/85 text-slate-100 backdrop-blur-md hover:border-sky-400/70 hover:bg-sky-500/20 cursor-pointer"
                >
                  <Pause className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* BOTTOM-LEFT: Minimal Camera Controls */}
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
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-[#071124]/85 text-white backdrop-blur-md hover:bg-sky-500 hover:text-[#041022] cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playClick();
                    viewerRef.current?.zoomOut();
                  }}
                  title="Perkecil (-)"
                  aria-label="Perkecil kamera"
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-[#071124]/85 text-white backdrop-blur-md hover:bg-sky-500 hover:text-[#041022] cursor-pointer"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playClick();
                    viewerRef.current?.resetView();
                  }}
                  title="Reset arah kamera"
                  aria-label="Reset arah kamera"
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-[#071124]/85 text-white backdrop-blur-md hover:bg-sky-500 hover:text-[#041022] cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
                {stepCount > 0 && (
                  <button
                    type="button"
                    onClick={handleReturnToStart}
                    title="Kembali ke titik awal ronde (R)"
                    aria-label="Kembali ke titik awal ronde"
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-400/50 bg-amber-400 text-[#041022] shadow-lg hover:bg-amber-300 cursor-pointer"
                  >
                    <Flag className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}

            {/* BOTTOM-RIGHT -> WIDE CENTERED POPUP ON CLICK */}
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
                  className="fixed inset-0 z-50 flex items-center justify-center bg-[#030714]/75 p-4 backdrop-blur-md"
                >
                  <motion.div
                    initial={{ scale: 0.94, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.95, opacity: 0 }}
                    className="w-full max-w-sm rounded-3xl border border-sky-400/30 bg-[#071124]/96 p-6 text-white shadow-2xl space-y-4"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="font-display text-2xl font-bold">Jeda</h3>
                        <p className="font-mono text-[11px] text-sky-300">
                          {activeMapDef.name} · Ronde {roundNumber}/{TOTAL_ROUNDS}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPaused(false)}
                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/8 cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span>Musik Latar (BGM)</span>
                          <button
                            type="button"
                            onClick={() => updateAudio({ bgmEnabled: !audioSettings.bgmEnabled })}
                            className="font-mono text-[11px] text-sky-300 cursor-pointer"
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
                          onChange={(e) => updateAudio({ bgmVolume: Number(e.target.value) / 100 })}
                          className="jn-slider w-full"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span>Efek Suara (SFX)</span>
                          <button
                            type="button"
                            onClick={() => updateAudio({ sfxEnabled: !audioSettings.sfxEnabled })}
                            className="font-mono text-[11px] text-amber-300 cursor-pointer"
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
                          onChange={(e) => updateAudio({ sfxVolume: Number(e.target.value) / 100 })}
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
                        className="w-full rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 py-3 font-display text-sm font-bold text-[#041022] cursor-pointer"
                      >
                        Lanjutkan Permainan
                      </button>
                      <button
                        type="button"
                        onClick={goToLobby}
                        className="w-full rounded-xl border border-white/15 bg-white/6 py-2.5 font-display text-sm font-bold text-slate-200 hover:bg-white/12 cursor-pointer"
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

        {/* ==================== 4. FULL-BLEED OPEN MAP REVEAL (ZERO SPLIT CUTOFF!) ==================== */}
        {phase === "reveal" && lastReveal && (
          <motion.section
            key={`reveal-${lastReveal.roundNumber}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="relative h-[100dvh] w-full overflow-hidden bg-[#050B18] text-white"
          >
            <ConfettiBurst active={lastReveal.score >= 4200} />

            {/* 100% Full-Viewport Open Google Maps Reveal! */}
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
              className="h-full w-full"
            />

            {/* Top Floating Location Badge + Map Peek Toggle */}
            <div className="fixed inset-x-3 sm:inset-x-5 top-3 sm:top-4 z-[500] flex items-start justify-between gap-2 pointer-events-none">
              <motion.div
                initial={{ y: -18, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ duration: 0.3 }}
                className="pointer-events-auto max-w-xl rounded-2xl border border-sky-400/35 bg-[#071124]/92 px-4 py-2.5 backdrop-blur-md shadow-[0_12px_36px_rgba(0,0,0,0.6)]"
              >
                <div className="flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-wider text-sky-300">
                  <span>
                    Ronde {lastReveal.roundNumber} / {TOTAL_ROUNDS} · {activeMapDef.shortName}
                  </span>
                  {lastReveal.actual.shotYear && (
                    <span className="text-slate-400">({lastReveal.actual.shotYear})</span>
                  )}
                </div>
                <div className="mt-0.5 font-display text-base sm:text-lg font-bold text-white">
                  {lastReveal.actual.addressLabel}
                </div>
              </motion.div>

              <button
                type="button"
                onClick={() => {
                  audioEngine.playClick();
                  setRevealCardCollapsed((c) => !c);
                }}
                className="pointer-events-auto flex items-center gap-1.5 rounded-xl border border-sky-400/35 bg-[#071124]/90 px-3 py-2 text-xs font-bold text-sky-200 backdrop-blur-md shadow-xl hover:bg-sky-500/20 cursor-pointer"
              >
                {revealCardCollapsed ? (
                  <>
                    <Eye className="h-4 w-4" />
                    <span className="hidden sm:inline">Tampilkan Skor</span>
                  </>
                ) : (
                  <>
                    <EyeOff className="h-4 w-4" />
                    <span className="hidden sm:inline">Lihat Peta Penuh</span>
                  </>
                )}
              </button>
            </div>

            {/* Bottom Floating Animated Score Card (Legible, Spacious, Never Cuts the Map!) */}
            <AnimatePresence>
              {!revealCardCollapsed && (
                <motion.div
                  initial={{ y: 48, opacity: 0, scale: 0.96 }}
                  animate={{ y: 0, opacity: 1, scale: 1 }}
                  exit={{ y: 40, opacity: 0 }}
                  transition={{ type: "spring", stiffness: 280, damping: 24 }}
                  className="fixed bottom-4 sm:bottom-6 left-1/2 z-[500] w-[94vw] max-w-2xl -translate-x-1/2 rounded-3xl border border-sky-400/35 bg-[#071124]/92 p-4 sm:p-5 backdrop-blur-md shadow-[0_24px_70px_rgba(0,0,0,0.75)] space-y-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3.5">
                      <AvatarPortrait config={draftAvatar} size={48} />
                      <div>
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="font-mono text-3xl sm:text-4xl font-black text-white">
                            +{animatedScore.toLocaleString("id-ID")}
                          </span>
                          <ScoreStampBadge
                            label={lastReveal.grade.label}
                            tier={lastReveal.grade.tier}
                          />
                        </div>
                        <p className="mt-0.5 text-sm font-medium text-slate-300">
                          {lastReveal.timedOut
                            ? "Waktu habis sebelum tebakan terkunci."
                            : `Jarak tebakanmu ${lastReveal.distanceLabel} dari lokasi asli.`}
                        </p>
                      </div>
                    </div>

                    <div className="rounded-2xl border border-white/12 bg-white/[0.05] px-4 py-2 text-right">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Total Skor
                      </div>
                      <div className="font-mono text-xl font-black text-amber-300">
                        {totalScore.toLocaleString("id-ID")}
                      </div>
                    </div>
                  </div>

                  {/* Animated Odometer Progress Bar */}
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                    <motion.div
                      initial={{ width: "0%" }}
                      animate={{ width: `${Math.min(100, (lastReveal.score / 5000) * 100)}%` }}
                      transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
                      className={`h-full rounded-full ${
                        lastReveal.score >= 4400
                          ? "bg-gradient-to-r from-emerald-400 to-teal-300"
                          : lastReveal.score >= 2500
                          ? "bg-gradient-to-r from-amber-400 to-yellow-300"
                          : "bg-gradient-to-r from-rose-500 to-orange-400"
                      }`}
                    />
                  </div>

                  <div className="flex items-center justify-end">
                    <button
                      type="button"
                      onClick={handleContinueAfterReveal}
                      className="flex w-full sm:w-auto items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-sky-500 to-blue-600 px-7 py-3 font-display text-sm sm:text-base font-bold text-white shadow-[0_0_24px_rgba(56,189,248,0.35)] hover:brightness-110 active:scale-[0.99] cursor-pointer"
                    >
                      <span>
                        {roundNumber >= TOTAL_ROUNDS
                          ? "Lihat Ringkasan Akhir"
                          : `Lanjut Ronde ${roundNumber + 1}`}
                      </span>
                      <ArrowRight className="h-4 w-4" strokeWidth={2.6} />
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.section>
        )}

        {/* ==================== 5. SUMMARY SCREEN ==================== */}
        {phase === "summary" && (
          <motion.section
            key="summary"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="relative flex min-h-[100dvh] w-full flex-col bg-[#040814] text-white"
          >
            <ConfettiBurst active={totalScore >= 12000} />

            <div className="relative h-[42dvh] min-h-[260px] w-full border-b border-sky-400/25">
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
              <div className="pointer-events-none absolute left-4 top-4 z-[500] rounded-xl border border-sky-400/35 bg-[#071124]/90 px-3.5 py-1.5 font-display text-xs font-bold backdrop-blur-md">
                Ringkasan 5 Ronde · {activeMapDef.name}
              </div>
            </div>

            <div className="mx-auto grid w-full max-w-5xl flex-1 grid-cols-1 md:grid-cols-[260px_1fr] items-center gap-6 px-5 py-6">
              <div className="flex flex-col items-center text-center">
                <Avatar3DStage
                  config={draftAvatar}
                  animation={totalScore >= 10000 ? "celebrate" : draftAvatar.pose}
                  interactive
                  className="h-52 w-52"
                />
                {scoreSavedOnline ? (
                  <div className="mt-1 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-3 py-1 font-mono text-[10px] font-bold text-emerald-300">
                    Tersimpan ke Leaderboard {xpEarnedSummary ? `(+${xpEarnedSummary} XP)` : ""}
                  </div>
                ) : !user ? (
                  <button
                    type="button"
                    onClick={() => {
                      setAuthModalTab("auth");
                      setAuthModalOpen(true);
                    }}
                    className="mt-1 rounded-full border border-amber-400/40 bg-amber-400/15 px-3.5 py-1 font-display text-[11px] font-bold text-amber-200 cursor-pointer"
                  >
                    Daftar agar skor masuk Leaderboard!
                  </button>
                ) : null}
              </div>

              <div className="space-y-4">
                <div>
                  <div className="font-mono text-[11px] font-bold uppercase tracking-widest text-sky-400">
                    Skor Akhir · Mode {activeModeDef.name}
                  </div>
                  <div className="font-mono text-4xl sm:text-5xl font-black text-white">
                    {totalScore.toLocaleString("id-ID")}
                    <span className="text-xl text-slate-500"> / 25.000</span>
                  </div>
                </div>

                <div className="space-y-2.5 rounded-2xl border border-white/10 bg-[#071124]/90 p-4">
                  {completedRounds.map((r, i) => (
                    <div key={r.roundNumber} className="space-y-1">
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span className="truncate pr-2 text-slate-200">
                          <strong className="font-mono text-sky-400">R{r.roundNumber}</strong>{" "}
                          {r.actual.city || r.actual.province}
                        </span>
                        <span className="shrink-0 font-mono text-slate-300">
                          {r.distanceLabel} ·{" "}
                          <strong className="text-amber-300">
                            {r.score.toLocaleString("id-ID")}
                          </strong>
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-white/8">
                        <motion.div
                          initial={{ width: "0%" }}
                          animate={{ width: `${Math.min(100, (r.score / 5000) * 100)}%` }}
                          transition={{ delay: i * 0.08, duration: 0.55 }}
                          className={`h-full rounded-full ${
                            r.score >= 4200
                              ? "bg-emerald-400"
                              : r.score >= 2200
                              ? "bg-amber-400"
                              : "bg-rose-500"
                          }`}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => startSoloGame()}
                    className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-5 py-3 font-display text-sm font-bold text-white shadow-[0_0_24px_rgba(56,189,248,0.3)] hover:brightness-110 cursor-pointer"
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
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-400/15 px-4 py-3 font-display text-sm font-bold text-amber-200 cursor-pointer"
                  >
                    <Trophy className="h-4 w-4" />
                    <span>Leaderboard</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleShareScore}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/8 px-4 py-3 font-display text-sm font-bold text-white cursor-pointer"
                  >
                    {copiedShare ? <Check className="h-4 w-4 text-emerald-400" /> : <Share2 className="h-4 w-4" />}
                    <span>{copiedShare ? "Disalin!" : "Bagikan"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={goToLobby}
                    className="rounded-xl border border-white/15 bg-white/5 px-4 py-3 font-display text-sm font-bold text-slate-300 hover:text-white cursor-pointer"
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
