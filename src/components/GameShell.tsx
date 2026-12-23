"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Play,
  Plus,
  Minus,
  Flag,
  RotateCcw,
  ArrowRight,
  Share2,
  Check,
  MapPin,
  X,
  ExternalLink,
  RefreshCw,
  Pause,
  ChevronRight,
  Flame,
  Volume2,
  Music2,
  Map as MapIcon,
  Sliders,
  Compass,
} from "lucide-react";
import PanoramaViewer, { PanoramaViewerHandle } from "./PanoramaViewer";
import IndonesiaGuessMap, { GuessCoord } from "./IndonesiaGuessMap";
import ResultRevealMap from "./ResultRevealMap";
import CompassBar from "./CompassBar";
import MenuScenicBackdrop from "./MenuScenicBackdrop";
import AudioControls from "./AudioControls";
import AnimatedNumber from "./AnimatedNumber";
import { audioEngine, AudioSettings } from "@/lib/audio";
import { MAP_DEFINITIONS, MAP_ORDER, MapRegionId } from "@/lib/regions";
import type { DiscoveredRound, GsvPanoramaView, PanoZoomSize, RoadLink } from "@/lib/streetview";

type GamePhase = "lobby" | "loading" | "playing" | "reveal" | "summary";
type GameMode = "classic" | "blitz" | "nmpz";
type LobbyDrawer = "none" | "maps" | "mode" | "settings";

interface RoundGuessResponse {
  actual: {
    lat: number;
    lng: number;
    street: string;
    city: string;
    province: string;
    addressLabel: string;
    shotYear: string;
  };
  guess: { lat: number; lng: number } | null;
  distanceKm: number | null;
  distanceLabel: string;
  score: number;
  grade: {
    label: string;
    tier: "perfect" | "great" | "good" | "fair" | "far";
  };
}

interface CompletedRound extends RoundGuessResponse {
  roundNumber: number;
}

interface PlayerStats {
  bestScore: number;
  gamesPlayed: number;
  closestKm: number | null;
}

const TOTAL_ROUNDS = 5;
const BLITZ_SECONDS = 90;
const STATS_STORAGE_KEY = "jejak_nusantara_stats_v2";
const SEEN_PANOS_KEY = "jejak_nusantara_seen_panos_v2";

const MODE_LIST: Array<{
  id: GameMode;
  name: string;
  short: string;
  summary: string;
}> = [
  {
    id: "classic",
    name: "Klasik",
    short: "5 Ronde · Bebas Waktu",
    summary: "Mode standar GeoGuessr — jelajahi jalan 360°, geser, zoom, dan tebak kapan saja.",
  },
  {
    id: "blitz",
    name: "Cepat",
    short: "5 Ronde · 90 Detik",
    summary: "Pacu instingmu menebak lokasi sebelum hitungan mundur 90 detik berakhir.",
  },
  {
    id: "nmpz",
    name: "NMPZ",
    short: "5 Ronde · Kamera Terkunci",
    summary: "No Move, Pan, or Zoom — satu sudut kamera diam, tantangan murni untuk veteran.",
  },
];

function getRankTitle(totalScore: number): string {
  if (totalScore >= 23000) return "Mahaguru Nusantara";
  if (totalScore >= 19000) return "Navigator Andal";
  if (totalScore >= 14000) return "Penjelajah Pulau";
  if (totalScore >= 8500) return "Perantau Tangguh";
  return "Pengembara Baru";
}

function formatTimer(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

export default function GameShell() {
  const [phase, setPhase] = useState<GamePhase>("lobby");
  const [mode, setMode] = useState<GameMode>("classic");
  const [mapId, setMapId] = useState<MapRegionId>("indonesia");
  const [drawer, setDrawer] = useState<LobbyDrawer>("none");

  // Active expedition state
  const [roundNumber, setRoundNumber] = useState(1);
  const [totalScore, setTotalScore] = useState(0);
  const [hotStreak, setHotStreak] = useState(0);
  const [completedRounds, setCompletedRounds] = useState<CompletedRound[]>([]);
  const [currentRound, setCurrentRound] = useState<DiscoveredRound | null>(null);

  // Active Street View panorama state
  const [activePanoId, setActivePanoId] = useState("");
  const [activeHeading, setActiveHeading] = useState(0);
  const [activeTileSize, setActiveTileSize] = useState(512);
  const [activeZoomSizes, setActiveZoomSizes] = useState<PanoZoomSize[]>([]);
  const [activeLinks, setActiveLinks] = useState<RoadLink[]>([]);
  const [preserveCompass, setPreserveCompass] = useState(false);
  const [stepCount, setStepCount] = useState(0);
  const [isStepping, setIsStepping] = useState(false);

  // Live HUD state
  const [compassDeg, setCompassDeg] = useState(0);
  const [guess, setGuess] = useState<GuessCoord | null>(null);
  const [submittingGuess, setSubmittingGuess] = useState(false);
  const [latestReveal, setLatestReveal] = useState<CompletedRound | null>(null);
  const [mobileMapOpen, setMobileMapOpen] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(BLITZ_SECONDS);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [isNewBest, setIsNewBest] = useState(false);

  // Audio settings synced cleanly for settings & pause panels
  const [audioSettings, setAudioSettings] = useState<AudioSettings>({
    bgmEnabled: true,
    sfxEnabled: true,
    bgmVolume: 0.45,
    sfxVolume: 0.65,
  });

  const [stats, setStats] = useState<PlayerStats>({
    bestScore: 0,
    gamesPlayed: 0,
    closestKm: null,
  });

  const viewerRef = useRef<PanoramaViewerHandle | null>(null);
  const seenPanosRef = useRef<string[]>([]);
  const sessionZonesRef = useRef<string[]>([]);
  const requestIdRef = useRef(0);
  const submittingRef = useRef(false);

  const activeMapDef = MAP_DEFINITIONS[mapId];
  const activeModeDef = MODE_LIST.find((m) => m.id === mode) || MODE_LIST[0];

  useEffect(() => {
    setAudioSettings(audioEngine.getSettings());
    try {
      const rawStats = localStorage.getItem(STATS_STORAGE_KEY);
      if (rawStats) {
        const parsed = JSON.parse(rawStats) as Partial<PlayerStats>;
        setStats({
          bestScore: Number(parsed.bestScore || 0),
          gamesPlayed: Number(parsed.gamesPlayed || 0),
          closestKm: typeof parsed.closestKm === "number" ? parsed.closestKm : null,
        });
      }
      const rawSeen = sessionStorage.getItem(SEEN_PANOS_KEY);
      if (rawSeen) {
        const parsed = JSON.parse(rawSeen) as string[];
        if (Array.isArray(parsed)) seenPanosRef.current = parsed.slice(-80);
      }
    } catch {
      // ignore
    }
  }, []);

  const updateAudio = (partial: Partial<AudioSettings>) => {
    audioEngine.unlock();
    const next = audioEngine.updateSettings(partial);
    setAudioSettings(next);
  };

  const parseJsonSafe = async <T,>(res: Response): Promise<T | null> => {
    const ct = res.headers.get("content-type") || "";
    if (!ct.includes("application/json")) return null;
    try {
      return (await res.json()) as T;
    } catch {
      return null;
    }
  };

  const fetchFreshRound = useCallback(
    async (targetRoundNum: number, selectedMap: MapRegionId) => {
      const reqId = ++requestIdRef.current;
      setPhase("loading");
      setLoadError(null);
      setGuess(null);
      setMobileMapOpen(false);
      setStepCount(0);
      setIsStepping(false);
      setSubmittingGuess(false);
      setPreserveCompass(false);
      submittingRef.current = false;
      setSecondsLeft(BLITZ_SECONDS);
      setPaused(false);

      try {
        const res = await fetch("/api/round", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mapId: selectedMap,
            excludePanoIds: seenPanosRef.current.slice(-70),
            excludeZoneHashes: sessionZonesRef.current,
          }),
        });

        const data = await parseJsonSafe<DiscoveredRound & { error?: string }>(res);
        if (reqId !== requestIdRef.current) return;

        if (!res.ok || !data?.roundToken) {
          throw new Error(
            data?.error || `Gagal memuat lokasi (HTTP ${res.status}). Silakan coba lagi.`
          );
        }

        const roundData = data as DiscoveredRound;
        seenPanosRef.current = [...seenPanosRef.current.slice(-79), roundData.panoId];
        if (roundData.zoneHash) {
          sessionZonesRef.current = [...sessionZonesRef.current, roundData.zoneHash];
        }
        try {
          sessionStorage.setItem(SEEN_PANOS_KEY, JSON.stringify(seenPanosRef.current));
        } catch {
          // ignore
        }

        setRoundNumber(targetRoundNum);
        setCurrentRound(roundData);
        setActivePanoId(roundData.panoId);
        setActiveHeading(roundData.heading);
        setActiveTileSize(roundData.tileSize);
        setActiveZoomSizes(roundData.zoomSizes);
        setActiveLinks(roundData.links);
        setCompassDeg(roundData.heading);
        setPhase("playing");
      } catch (err) {
        if (reqId !== requestIdRef.current) return;
        setLoadError(
          err instanceof Error
            ? err.message
            : "Koneksi terputus saat menyiapkan lokasi jalanan."
        );
      }
    },
    []
  );

  const startExpedition = useCallback(
    (overrideMap?: MapRegionId) => {
      const targetMap = overrideMap || mapId;
      audioEngine.unlock();
      audioEngine.playClick();
      setDrawer("none");
      setTotalScore(0);
      setHotStreak(0);
      setCompletedRounds([]);
      setLatestReveal(null);
      setIsNewBest(false);
      setCopiedShare(false);
      sessionZonesRef.current = [];
      fetchFreshRound(1, targetMap);
    },
    [fetchFreshRound, mapId]
  );

  const handleStep = useCallback(
    async (stepToken: string, resetToStart = false) => {
      if (isStepping || mode === "nmpz") return;
      audioEngine.playStep();
      setIsStepping(true);

      try {
        const res = await fetch("/api/step", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ stepToken }),
        });
        const stepData = await parseJsonSafe<GsvPanoramaView>(res);
        if (!res.ok || !stepData?.panoId) throw new Error("step_failed");

        setPreserveCompass(!resetToStart);
        setActivePanoId(stepData.panoId);
        setActiveHeading(stepData.heading);
        setActiveTileSize(stepData.tileSize);
        setActiveZoomSizes(stepData.zoomSizes);
        setActiveLinks(stepData.links);
        setStepCount((c) => (resetToStart ? 0 : c + 1));
      } catch {
        // stay cleanly on current panorama
      } finally {
        setIsStepping(false);
      }
    },
    [isStepping, mode]
  );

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
      setMobileMapOpen(false);
      setPaused(false);
      audioEngine.playGuessLock();

      try {
        const res = await fetch("/api/guess", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            roundToken: currentRound.roundToken,
            guessLat: guess?.lat ?? null,
            guessLng: guess?.lng ?? null,
            timedOut,
          }),
        });
        const result = await parseJsonSafe<RoundGuessResponse>(res);
        if (!res.ok || !result?.actual) throw new Error("guess_failed");

        const completed: CompletedRound = {
          ...result,
          roundNumber,
        };

        setLatestReveal(completed);
        setCompletedRounds((prev) => [...prev, completed]);
        setTotalScore((prev) => prev + result.score);
        setHotStreak((prev) => (result.score >= 4000 ? prev + 1 : 0));
        setPhase("reveal");
        audioEngine.playReveal(result.grade.tier);
      } catch {
        submittingRef.current = false;
        setSubmittingGuess(false);
      }
    },
    [currentRound, guess, roundNumber]
  );

  // Blitz timer (pauses cleanly when Pause overlay is open)
  useEffect(() => {
    if (phase !== "playing" || mode !== "blitz" || paused) return;
    if (secondsLeft <= 0) {
      submitGuess(true);
      return;
    }
    const id = window.setTimeout(() => {
      const next = secondsLeft - 1;
      setSecondsLeft(next);
      if (next > 0 && next <= 10) {
        audioEngine.playCountdownTick(next <= 3);
      }
    }, 1000);
    return () => window.clearTimeout(id);
  }, [phase, mode, secondsLeft, paused, submitGuess]);

  const handleContinueAfterReveal = useCallback(() => {
    audioEngine.playClick();
    if (roundNumber >= TOTAL_ROUNDS) {
      const finalScore = completedRounds.reduce((acc, r) => acc + r.score, 0);
      const validDists = completedRounds
        .map((r) => r.distanceKm)
        .filter((d): d is number => typeof d === "number");
      const minDist = validDists.length > 0 ? Math.min(...validDists) : null;

      setStats((prev) => {
        setIsNewBest(finalScore > prev.bestScore);
        const updated: PlayerStats = {
          bestScore: Math.max(prev.bestScore, finalScore),
          gamesPlayed: prev.gamesPlayed + 1,
          closestKm:
            minDist !== null
              ? prev.closestKm !== null
                ? Math.min(prev.closestKm, minDist)
                : minDist
              : prev.closestKm,
        };
        try {
          localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(updated));
        } catch {
          // ignore
        }
        return updated;
      });

      setPhase("summary");
      audioEngine.playSummaryFanfare(finalScore);
    } else {
      fetchFreshRound(roundNumber + 1, mapId);
    }
  }, [roundNumber, completedRounds, fetchFreshRound, mapId]);

  const goToLobby = useCallback(() => {
    requestIdRef.current += 1;
    audioEngine.playClick();
    setPaused(false);
    setDrawer("none");
    setPhase("lobby");
  }, []);

  const handleShareScore = useCallback(async () => {
    audioEngine.playClick();
    const lines = [
      `Jejak Nusantara — ${activeMapDef.name} (${activeModeDef.name})`,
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

  // Steam-desktop keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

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
  }, [phase, drawer, paused, guess, mode, submitGuess, handleReturnToStart, handleContinueAfterReveal]);

  return (
    <main className="relative min-h-[100dvh] w-full overflow-hidden bg-[#0D1015] text-[#F4F5F7]">
      <AnimatePresence mode="wait">
        {/* ==================== 1. STEAM-STYLE MAIN MENU ==================== */}
        {phase === "lobby" && (
          <motion.section
            key="lobby"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.28 }}
            className="relative flex min-h-[100dvh] w-full flex-col justify-between"
          >
            {/* Full-bleed living Indonesian 360° street vista */}
            <MenuScenicBackdrop />

            {/* Top-right quiet quick audio icon */}
            <div className="relative z-20 flex items-center justify-end p-5 sm:p-8">
              <AudioControls />
            </div>

            {/* Left-aligned clean Steam Game Main Menu */}
            <div className="relative z-20 my-auto w-full max-w-6xl px-6 sm:px-14 lg:px-20 py-6">
              <motion.div
                initial={{ opacity: 0, x: -18 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
                className="max-w-md space-y-8"
              >
                {/* Clean Title Wordmark */}
                <div className="space-y-2.5">
                  <div className="h-[3px] w-10 bg-[#E5483B]" />
                  <h1 className="font-display text-4xl font-bold tracking-tight text-white sm:text-5xl lg:text-[56px] leading-[1.02] drop-shadow-[0_4px_24px_rgba(0,0,0,0.65)]">
                    JEJAK
                    <br />
                    NUSANTARA
                  </h1>
                  <p className="font-mono text-[11px] font-medium uppercase tracking-[0.24em] text-white/60">
                    Indonesia Street View Explorer
                  </p>
                </div>

                {/* Vertical Steam Menu Stack */}
                <nav className="flex flex-col items-start space-y-2" aria-label="Menu Utama">
                  {/* Primary Play Trigger */}
                  <button
                    type="button"
                    onMouseEnter={() => audioEngine.playHover()}
                    onClick={() => startExpedition()}
                    className="group mb-2 flex w-full max-w-[310px] items-center justify-between rounded-xl bg-[#E5483B] px-5 py-3.5 text-left text-white shadow-[0_12px_32px_rgba(229,72,59,0.34)] transition-all duration-150 hover:bg-[#EE574A] hover:translate-x-1 active:translate-x-0 cursor-pointer"
                  >
                    <div>
                      <div className="font-display text-base font-bold tracking-wide">
                        MULAI MAIN
                      </div>
                      <div className="mt-0.5 text-[11px] font-medium text-white/85">
                        {activeMapDef.name} · {activeModeDef.name}
                      </div>
                    </div>
                    <Play className="h-5 w-5 fill-current transition-transform group-hover:translate-x-0.5" />
                  </button>

                  {/* Menu Row: Pilih Peta */}
                  <button
                    type="button"
                    onMouseEnter={() => audioEngine.playHover()}
                    onClick={() => {
                      audioEngine.unlock();
                      audioEngine.playClick();
                      setDrawer("maps");
                    }}
                    className="group flex w-full max-w-[310px] items-center justify-between py-2.5 text-left transition-all duration-150 hover:translate-x-1.5 cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <MapIcon className="h-4 w-4 text-white/55 group-hover:text-[#E5483B] transition-colors" />
                      <span className="font-display text-lg font-semibold text-white/90 group-hover:text-white">
                        Pilih Peta
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-xs font-medium text-white/60 group-hover:text-white">
                      <span>{activeMapDef.shortName}</span>
                      <ChevronRight className="h-4 w-4" />
                    </div>
                  </button>

                  {/* Menu Row: Mode Permainan */}
                  <button
                    type="button"
                    onMouseEnter={() => audioEngine.playHover()}
                    onClick={() => {
                      audioEngine.unlock();
                      audioEngine.playClick();
                      setDrawer("mode");
                    }}
                    className="group flex w-full max-w-[310px] items-center justify-between py-2.5 text-left transition-all duration-150 hover:translate-x-1.5 cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <Compass className="h-4 w-4 text-white/55 group-hover:text-[#E5483B] transition-colors" />
                      <span className="font-display text-lg font-semibold text-white/90 group-hover:text-white">
                        Mode Main
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-xs font-medium text-white/60 group-hover:text-white">
                      <span>{activeModeDef.name}</span>
                      <ChevronRight className="h-4 w-4" />
                    </div>
                  </button>

                  {/* Menu Row: Pengaturan Audio & Kontrol */}
                  <button
                    type="button"
                    onMouseEnter={() => audioEngine.playHover()}
                    onClick={() => {
                      audioEngine.unlock();
                      audioEngine.playClick();
                      setDrawer("settings");
                    }}
                    className="group flex w-full max-w-[310px] items-center justify-between py-2.5 text-left transition-all duration-150 hover:translate-x-1.5 cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <Sliders className="h-4 w-4 text-white/55 group-hover:text-[#E5483B] transition-colors" />
                      <span className="font-display text-lg font-semibold text-white/90 group-hover:text-white">
                        Pengaturan
                      </span>
                    </div>
                    <ChevronRight className="h-4 w-4 text-white/45 group-hover:text-white" />
                  </button>
                </nav>
              </motion.div>
            </div>

            {/* Quiet Bottom Bar (Record & Minimal Attribution) */}
            <footer className="relative z-20 flex flex-wrap items-center justify-between gap-4 px-6 pb-6 sm:px-14 lg:px-20 text-[11px] text-white/50">
              <div className="flex items-center gap-5 font-mono">
                {stats.bestScore > 0 ? (
                  <>
                    <span>
                      REKOR <strong className="text-white/90">{stats.bestScore.toLocaleString("id-ID")}</strong>
                    </span>
                    <span>·</span>
                    <span>{stats.gamesPlayed} EKSPEDISI</span>
                  </>
                ) : (
                  <span>5 RONDE · GOOGLE STREET VIEW &amp; GOOGLE MAPS</span>
                )}
              </div>
              <span className="font-mono text-[10px] text-white/40">v2.0 · Nusantara</span>
            </footer>

            {/* ==================== SLIDE-OVER DRAWERS (PETA / MODE / PENGATURAN) ==================== */}
            <AnimatePresence>
              {drawer !== "none" && (
                <>
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={() => {
                      audioEngine.playClick();
                      setDrawer("none");
                    }}
                    className="fixed inset-0 z-30 bg-black/55"
                  />
                  <motion.aside
                    initial={{ x: "100%" }}
                    animate={{ x: 0 }}
                    exit={{ x: "100%" }}
                    transition={{ type: "spring", stiffness: 360, damping: 34 }}
                    className="fixed inset-y-0 right-0 z-40 flex w-full max-w-md flex-col bg-[#11141B] shadow-[-16px_0_48px_rgba(0,0,0,0.65)]"
                  >
                    {/* Drawer Header */}
                    <div className="flex items-center justify-between border-b border-white/8 px-6 py-5">
                      <div>
                        <h2 className="font-display text-lg font-bold text-white">
                          {drawer === "maps"
                            ? "Pilih Peta"
                            : drawer === "mode"
                            ? "Mode Permainan"
                            : "Pengaturan"}
                        </h2>
                        <p className="mt-0.5 text-xs text-[#8B93A1]">
                          {drawer === "maps"
                            ? "Setiap peta punya kalibrasi poin sesuai luas wilayahnya."
                            : drawer === "mode"
                            ? "Klasik adalah mode default selayaknya GeoGuessr."
                            : "Atur musik latar, efek suara, dan pintasan keyboard."}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          audioEngine.playClick();
                          setDrawer("none");
                        }}
                        aria-label="Tutup panel"
                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/6 text-white/70 hover:bg-white/12 hover:text-white cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    {/* Drawer Body */}
                    <div className="flex-1 overflow-y-auto px-6 py-5">
                      {/* MAPS LIST */}
                      {drawer === "maps" && (
                        <div className="space-y-2">
                          {MAP_ORDER.map((id) => {
                            const item = MAP_DEFINITIONS[id];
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
                                className={`flex w-full items-center justify-between gap-3 rounded-xl px-4 py-3.5 text-left transition-all cursor-pointer ${
                                  selected
                                    ? "bg-[#E5483B]/16 ring-1 ring-[#E5483B]"
                                    : "bg-white/[0.03] hover:bg-white/[0.07]"
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className="font-display text-sm font-bold text-white">
                                      {item.name}
                                    </span>
                                    {item.badge && (
                                      <span className="rounded bg-[#E5483B] px-1.5 py-0.5 font-mono text-[9px] font-bold tracking-wider text-white">
                                        {item.badge}
                                      </span>
                                    )}
                                  </div>
                                  <p className="mt-0.5 text-xs text-[#8B93A1] leading-snug">
                                    {item.tagline}
                                  </p>
                                </div>
                                {selected && (
                                  <Check className="h-4 w-4 shrink-0 text-[#E5483B]" strokeWidth={2.8} />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {/* MODE LIST */}
                      {drawer === "mode" && (
                        <div className="space-y-2.5">
                          {MODE_LIST.map((item) => {
                            const selected = mode === item.id;
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onMouseEnter={() => audioEngine.playHover()}
                                onClick={() => {
                                  audioEngine.playClick();
                                  setMode(item.id);
                                  setDrawer("none");
                                }}
                                className={`flex w-full flex-col rounded-xl px-4 py-4 text-left transition-all cursor-pointer ${
                                  selected
                                    ? "bg-[#E5483B]/16 ring-1 ring-[#E5483B]"
                                    : "bg-white/[0.03] hover:bg-white/[0.07]"
                                }`}
                              >
                                <div className="flex w-full items-center justify-between">
                                  <span className="font-display text-base font-bold text-white">
                                    {item.name}
                                  </span>
                                  <span className="font-mono text-[11px] text-[#E5483B]">
                                    {item.short}
                                  </span>
                                </div>
                                <p className="mt-1.5 text-xs leading-relaxed text-[#9AA2B1]">
                                  {item.summary}
                                </p>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {/* SETTINGS PANEL */}
                      {drawer === "settings" && (
                        <div className="space-y-6">
                          {/* BGM */}
                          <div className="space-y-3">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                                <Music2 className="h-4 w-4 text-[#E5483B]" />
                                <span>Musik Latar (BGM)</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  updateAudio({ bgmEnabled: !audioSettings.bgmEnabled });
                                  audioEngine.playClick();
                                }}
                                className={`rounded-md px-2.5 py-1 font-mono text-[11px] font-bold cursor-pointer ${
                                  audioSettings.bgmEnabled
                                    ? "bg-[#2EA067] text-white"
                                    : "bg-white/10 text-white/50"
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

                          {/* SFX */}
                          <div className="space-y-3">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                                <Volume2 className="h-4 w-4 text-[#E5483B]" />
                                <span>Efek Suara (SFX)</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  updateAudio({ sfxEnabled: !audioSettings.sfxEnabled });
                                }}
                                className={`rounded-md px-2.5 py-1 font-mono text-[11px] font-bold cursor-pointer ${
                                  audioSettings.sfxEnabled
                                    ? "bg-[#2EA067] text-white"
                                    : "bg-white/10 text-white/50"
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

                          {/* Keyboard Shortcuts */}
                          <div className="border-t border-white/8 pt-5 space-y-2.5">
                            <div className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#8B93A1]">
                              Kontrol Keyboard
                            </div>
                            {[
                              ["Space", "Kunci tebakan / Lanjut ronde"],
                              ["W / ↑", "Maju menyusuri jalan"],
                              ["S / ↓", "Mundur di jalan"],
                              ["+ / −", "Zoom kamera Street View"],
                              ["R", "Kembali ke titik awal ronde"],
                              ["Esc", "Menu jeda / tutup panel"],
                            ].map(([k, desc]) => (
                              <div
                                key={k}
                                className="flex items-center justify-between text-xs text-[#A3ABB9]"
                              >
                                <span>{desc}</span>
                                <kbd className="rounded bg-white/8 px-2 py-0.5 font-mono text-[11px] text-white">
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

        {/* ==================== 2. CLEAN MINIMAL LOADING SCREEN ==================== */}
        {phase === "loading" && (
          <motion.section
            key="loading"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="flex min-h-[100dvh] w-full flex-col items-center justify-center bg-[#0D1015] px-6 text-center"
          >
            {loadError ? (
              <div className="max-w-sm space-y-4">
                <p className="text-sm font-medium text-[#F5B5AE]">{loadError}</p>
                <div className="flex items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => fetchFreshRound(roundNumber, mapId)}
                    className="flex items-center gap-2 rounded-lg bg-[#E5483B] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#EE574A] cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Coba Lagi</span>
                  </button>
                  <button
                    type="button"
                    onClick={goToLobby}
                    className="rounded-lg bg-white/8 px-4 py-2.5 text-xs font-semibold text-white/80 hover:bg-white/14 cursor-pointer"
                  >
                    Menu Utama
                  </button>
                </div>
              </div>
            ) : (
              <div className="w-64 space-y-4">
                <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-white/50">
                  Ronde {roundNumber} / {TOTAL_ROUNDS} · {activeMapDef.name}
                </div>
                <div className="h-[2px] w-full overflow-hidden rounded-full bg-white/10">
                  <div className="jn-indeterminate-bar h-full w-1/3 bg-[#E5483B]" />
                </div>
                <p className="text-xs text-[#8B93A1]">Menyiapkan jalanan Google Street View...</p>
              </div>
            )}
          </motion.section>
        )}

        {/* ==================== 3. ACTIVE GAMEPLAY (RAZOR-CLEAN HUD) ==================== */}
        {phase === "playing" && currentRound && (
          <motion.section
            key={`play-${roundNumber}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="relative h-[100dvh] w-full overflow-hidden"
          >
            {/* Full-bleed Google Street View 360° Canvas */}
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

            {/* TOP-CENTER: Frameless Sliding Compass (sits below top bar on mobile to prevent overlap) */}
            <div className="pointer-events-none fixed left-1/2 top-[58px] md:top-2.5 z-30 -translate-x-1/2">
              <CompassBar headingDeg={compassDeg} />
            </div>

            {/* TOP-RIGHT (Desktop) / TOP-ROW (Mobile): Unified Compact Status Bar + Audio + Pause */}
            <div className="fixed inset-x-3 top-3 md:inset-x-auto md:right-4 md:top-4 z-30 flex items-center justify-between md:justify-end gap-2 md:gap-1.5">
              <div className="flex items-center gap-2.5 sm:gap-3 rounded-lg bg-[#0F1115]/84 px-3 py-1.5 shadow-[0_4px_16px_rgba(0,0,0,0.42)]">
                <div className="hidden sm:block text-[11px] font-semibold text-white/60">
                  {activeMapDef.shortName}
                </div>
                <div className="hidden sm:block h-3.5 w-[1px] bg-white/15" />
                <div className="flex items-baseline gap-1.5">
                  <span className="text-[10px] font-medium uppercase tracking-wider text-white/50">
                    Ronde
                  </span>
                  <span className="font-mono text-xs font-bold text-white">
                    {roundNumber}/{TOTAL_ROUNDS}
                  </span>
                </div>
                <div className="h-3.5 w-[1px] bg-white/15" />
                <div className="flex items-baseline gap-1">
                  <span className="font-mono text-xs font-bold text-white">
                    {totalScore.toLocaleString("id-ID")}
                  </span>
                  <span className="text-[10px] text-white/50">pts</span>
                </div>

                {mode === "blitz" && (
                  <>
                    <div className="h-3.5 w-[1px] bg-white/15" />
                    <span
                      className={`font-mono text-xs font-bold ${
                        secondsLeft <= 10
                          ? "text-[#E5483B] animate-pulse"
                          : secondsLeft <= 25
                          ? "text-[#F0B429]"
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
                  className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0F1115]/84 text-white/90 shadow-[0_4px_14px_rgba(0,0,0,0.4)] hover:bg-[#1B1F29] hover:text-white active:scale-95 transition-colors cursor-pointer"
                >
                  <Pause className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* BOTTOM-LEFT: Minimal Circular Camera Controls */}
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
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0F1115]/82 text-white/90 shadow-md hover:bg-[#1C2029] hover:text-white active:scale-95 cursor-pointer"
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
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0F1115]/82 text-white/90 shadow-md hover:bg-[#1C2029] hover:text-white active:scale-95 cursor-pointer"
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
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0F1115]/82 text-white/80 shadow-md hover:bg-[#1C2029] hover:text-white active:scale-95 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
                {stepCount > 0 && (
                  <button
                    type="button"
                    onClick={handleReturnToStart}
                    title="Kembali ke titik awal ronde (R)"
                    aria-label="Kembali ke titik awal ronde"
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E5483B] text-white shadow-md hover:bg-[#EE574A] active:scale-95 cursor-pointer"
                  >
                    <Flag className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}

            {/* BOTTOM-RIGHT: Compact Authentic Google Maps Guess Minimap */}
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

            {/* STEAM-STYLE PAUSE OVERLAY */}
            <AnimatePresence>
              {paused && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="fixed inset-0 z-50 flex items-center justify-center bg-black/72 p-4"
                >
                  <motion.div
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    className="w-full max-w-sm rounded-2xl bg-[#141820] p-6 shadow-2xl space-y-5"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="font-display text-lg font-bold text-white">Jeda</h3>
                        <p className="font-mono text-[11px] text-[#8B93A1]">
                          {activeMapDef.name} · Ronde {roundNumber}/{TOTAL_ROUNDS}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPaused(false)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/8 text-white/75 hover:text-white cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    {/* Quick Audio Sliders inside Pause */}
                    <div className="space-y-3 rounded-xl bg-white/[0.03] p-4">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-white/80">Musik Latar (BGM)</span>
                          <button
                            type="button"
                            onClick={() => updateAudio({ bgmEnabled: !audioSettings.bgmEnabled })}
                            className="font-mono text-[10px] font-bold text-[#E5483B] cursor-pointer"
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

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-white/80">Efek Suara (SFX)</span>
                          <button
                            type="button"
                            onClick={() => updateAudio({ sfxEnabled: !audioSettings.sfxEnabled })}
                            className="font-mono text-[10px] font-bold text-[#E5483B] cursor-pointer"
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
                          className="jn-slider w-full"
                        />
                      </div>
                    </div>

                    <div className="flex flex-col gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          audioEngine.playClick();
                          setPaused(false);
                        }}
                        className="w-full rounded-xl bg-white py-3 text-xs font-bold uppercase tracking-wider text-[#0D1015] hover:bg-white/90 cursor-pointer"
                      >
                        Lanjutkan Main
                      </button>
                      <button
                        type="button"
                        onClick={goToLobby}
                        className="w-full rounded-xl bg-white/8 py-3 text-xs font-semibold text-white/80 hover:bg-[#E5483B] hover:text-white transition-colors cursor-pointer"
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

        {/* ==================== 4. ROUND RESULT REVEAL ==================== */}
        {phase === "reveal" && latestReveal && (
          <motion.section
            key={`reveal-${latestReveal.roundNumber}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.24 }}
            className="flex h-[100dvh] w-full flex-col bg-[#0D1015]"
          >
            {/* Full-bleed Google Maps Reveal */}
            <div className="relative h-[58dvh] sm:h-[62dvh] w-full shrink-0">
              <ResultRevealMap
                entries={[
                  {
                    roundNumber: latestReveal.roundNumber,
                    actual: {
                      lat: latestReveal.actual.lat,
                      lng: latestReveal.actual.lng,
                      addressLabel: latestReveal.actual.addressLabel,
                    },
                    guess: latestReveal.guess,
                    distanceLabel: latestReveal.distanceLabel,
                    score: latestReveal.score,
                  },
                ]}
              />

              <div className="pointer-events-none absolute left-4 top-4 z-[500] rounded-lg bg-[#0F1115]/88 px-3 py-1.5 shadow-lg">
                <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-white/90">
                  Ronde {latestReveal.roundNumber} / {TOTAL_ROUNDS} · {activeMapDef.shortName}
                </span>
              </div>

              <div className="absolute right-4 top-4 z-[500]">
                <AudioControls />
              </div>
            </div>

            {/* Clean Editorial Result Strip */}
            <div className="flex flex-1 flex-col justify-between overflow-y-auto border-t border-white/8 px-5 py-5 sm:px-10 sm:py-6">
              <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`font-mono text-xs font-bold uppercase tracking-wider ${
                          latestReveal.grade.tier === "perfect"
                            ? "text-[#F0B429]"
                            : latestReveal.grade.tier === "great"
                            ? "text-[#2EA067]"
                            : latestReveal.grade.tier === "good"
                            ? "text-white"
                            : "text-[#E5483B]"
                        }`}
                      >
                        {latestReveal.grade.label}
                      </span>

                      {hotStreak >= 2 && (
                        <span className="inline-flex items-center gap-1 rounded bg-[#F0B429]/15 px-2 py-0.5 font-mono text-[10px] font-bold text-[#F0B429]">
                          <Flame className="h-3 w-3" />
                          STREAK {hotStreak}×
                        </span>
                      )}

                      {latestReveal.actual.shotYear && (
                        <span className="font-mono text-[11px] text-[#7D8596]">
                          · Google {latestReveal.actual.shotYear}
                        </span>
                      )}
                    </div>

                    <h2 className="font-display text-xl font-bold text-white sm:text-2xl">
                      {latestReveal.actual.addressLabel || latestReveal.actual.province}
                    </h2>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#8B93A1]">
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-[#E5483B]" />
                        Jarak:{" "}
                        <strong className="font-mono text-white">
                          {latestReveal.distanceLabel}
                        </strong>
                      </span>
                      <a
                        href={`https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${latestReveal.actual.lat},${latestReveal.actual.lng}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-white/70 hover:text-white hover:underline"
                      >
                        <span>Buka di Google Maps</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </div>

                  {/* Animated Score */}
                  <div className="flex items-baseline gap-1.5 sm:flex-col sm:items-end sm:gap-0">
                    <div className="flex items-baseline gap-1.5">
                      <AnimatedNumber
                        value={latestReveal.score}
                        playTicks={true}
                        prefix="+"
                        className={`font-mono text-3xl font-extrabold sm:text-4xl ${
                          latestReveal.score >= 4995
                            ? "text-[#F0B429]"
                            : latestReveal.score >= 3500
                            ? "text-[#2EA067]"
                            : "text-white"
                        }`}
                      />
                      <span className="font-mono text-xs text-[#7D8596]">/ 5.000</span>
                    </div>
                    <span className="font-mono text-[11px] text-[#8B93A1]">
                      Total {totalScore.toLocaleString("id-ID")}
                    </span>
                  </div>
                </div>

                {/* Crisp Score Progress Bar */}
                <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.min(100, (latestReveal.score / 5000) * 100)}%` }}
                    transition={{ duration: 0.78, ease: [0.22, 1, 0.36, 1] }}
                    className={`h-full rounded-full ${
                      latestReveal.score >= 4995
                        ? "bg-[#F0B429]"
                        : latestReveal.score >= 3200
                        ? "bg-[#2EA067]"
                        : "bg-[#E5483B]"
                    }`}
                  />
                </div>

                {/* Action Bar */}
                <div className="flex items-center justify-between gap-3 pt-1">
                  <button
                    type="button"
                    onClick={goToLobby}
                    className="rounded-lg bg-white/6 px-4 py-2.5 text-xs font-semibold text-white/75 hover:bg-white/12 hover:text-white cursor-pointer"
                  >
                    Menu Utama
                  </button>

                  <button
                    type="button"
                    onClick={handleContinueAfterReveal}
                    className="flex flex-1 sm:flex-initial sm:min-w-[230px] items-center justify-center gap-2 rounded-xl bg-white px-6 py-3 font-display text-sm font-bold text-[#0D1015] hover:bg-white/90 active:scale-[0.99] transition-all cursor-pointer"
                  >
                    <span>
                      {roundNumber >= TOTAL_ROUNDS
                        ? "Ringkasan Ekspedisi"
                        : `Ronde ${roundNumber + 1} / ${TOTAL_ROUNDS}`}
                    </span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          </motion.section>
        )}

        {/* ==================== 5. FINAL 5-ROUND SUMMARY ==================== */}
        {phase === "summary" && (
          <motion.section
            key="summary"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.28 }}
            className="flex min-h-[100dvh] w-full flex-col bg-[#0D1015]"
          >
            {/* Multi-round Google Maps Summary */}
            <div className="relative h-[42dvh] sm:h-[46dvh] w-full shrink-0">
              <ResultRevealMap
                entries={completedRounds.map((r) => ({
                  roundNumber: r.roundNumber,
                  actual: {
                    lat: r.actual.lat,
                    lng: r.actual.lng,
                    addressLabel: r.actual.addressLabel,
                  },
                  guess: r.guess,
                  distanceLabel: r.distanceLabel,
                  score: r.score,
                }))}
              />

              <div className="pointer-events-none absolute left-4 top-4 z-[500] rounded-lg bg-[#0F1115]/88 px-3 py-1.5 shadow-lg">
                <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-white/90">
                  Selesai · {activeMapDef.name}
                </span>
              </div>

              <div className="absolute right-4 top-4 z-[500]">
                <AudioControls />
              </div>
            </div>

            {/* Clean Editorial Summary Deck */}
            <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-between gap-6 border-t border-white/8 px-5 py-6 sm:px-10">
              <div className="space-y-5">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold uppercase tracking-wider text-[#E5483B]">
                        {activeMapDef.name} · {activeModeDef.name}
                      </span>
                      {isNewBest && (
                        <span className="rounded bg-[#F0B429] px-2 py-0.5 font-mono text-[10px] font-extrabold text-[#0D1015]">
                          REKOR BARU
                        </span>
                      )}
                    </div>
                    <h2 className="mt-1 font-display text-2xl font-bold text-white sm:text-3xl">
                      {getRankTitle(totalScore)}
                    </h2>
                  </div>

                  <div className="flex items-baseline gap-1.5">
                    <AnimatedNumber
                      value={totalScore}
                      durationMs={1050}
                      playTicks={true}
                      className="font-mono text-4xl font-extrabold text-white sm:text-5xl"
                    />
                    <span className="font-mono text-sm text-[#7D8596]">/ 25.000</span>
                  </div>
                </div>

                {/* Clean Minimal Breakdown List */}
                <div className="divide-y divide-white/8 rounded-xl bg-white/[0.03]">
                  {completedRounds.map((r) => (
                    <div
                      key={r.roundNumber}
                      className="flex items-center justify-between gap-3 px-4 py-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="font-mono text-xs font-bold text-white/45">
                          0{r.roundNumber}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium text-white">
                            {r.actual.addressLabel || r.actual.province}
                          </div>
                          <div className="font-mono text-[11px] text-[#8B93A1]">
                            {r.distanceLabel}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 font-mono text-sm font-bold ${
                          r.score >= 4500
                            ? "text-[#2EA067]"
                            : r.score >= 2500
                            ? "text-white"
                            : "text-[#8B93A1]"
                        }`}
                      >
                        {r.score.toLocaleString("id-ID")}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pb-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={goToLobby}
                    className="rounded-lg bg-white/8 px-4 py-2.5 text-xs font-semibold text-white/80 hover:bg-white/14 hover:text-white cursor-pointer"
                  >
                    Menu Utama
                  </button>
                  <button
                    type="button"
                    onClick={handleShareScore}
                    className="flex items-center gap-1.5 rounded-lg bg-white/8 px-4 py-2.5 text-xs font-semibold text-white/80 hover:bg-white/14 hover:text-white cursor-pointer"
                  >
                    {copiedShare ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#2EA067]" />
                        <span className="text-[#2EA067]">Tersalin</span>
                      </>
                    ) : (
                      <>
                        <Share2 className="h-3.5 w-3.5" />
                        <span>Salin Hasil</span>
                      </>
                    )}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => startExpedition()}
                  className="flex flex-1 sm:flex-initial sm:min-w-[210px] items-center justify-center gap-2 rounded-xl bg-[#E5483B] px-6 py-3 font-display text-sm font-bold text-white shadow-[0_8px_24px_rgba(229,72,59,0.34)] hover:bg-[#EE574A] transition-all cursor-pointer"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>Main Lagi</span>
                </button>
              </div>
            </div>
          </motion.section>
        )}
      </AnimatePresence>
    </main>
  );
}
