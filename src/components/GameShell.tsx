"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Compass,
  Play,
  Timer,
  Lock,
  Globe2,
  Plus,
  Minus,
  Flag,
  RotateCcw,
  Home,
  ArrowRight,
  Trophy,
  Share2,
  Check,
  MapPin,
  Keyboard,
  X,
  ExternalLink,
  RefreshCw,
  Footprints,
  Sparkles,
} from "lucide-react";
import PanoramaViewer, { PanoramaViewerHandle } from "./PanoramaViewer";
import IndonesiaGuessMap, { GuessCoord } from "./IndonesiaGuessMap";
import ResultRevealMap, { RevealEntry } from "./ResultRevealMap";
import CompassBar from "./CompassBar";
import NusantaraBackdrop from "./NusantaraBackdrop";
import AudioControls from "./AudioControls";
import AnimatedNumber from "./AnimatedNumber";
import { audioEngine } from "@/lib/audio";
import { IslandRegionFilter, REGION_LABELS } from "@/lib/regions";
import type { DiscoveredRound, RoadNeighbor, StepResult } from "@/lib/kartaview";

type GamePhase = "lobby" | "loading" | "playing" | "reveal" | "summary";
type GameMode = "classic" | "blitz" | "nmpz";

interface RoundGuessResponse {
  actual: {
    lat: number;
    lng: number;
    province: string;
    city: string;
    district: string;
    addressLabel: string;
    islandGroup: string;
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
const STATS_STORAGE_KEY = "jejak_nusantara_stats_v1";
const SEEN_PHOTOS_KEY = "jejak_nusantara_seen_photos_v1";

const LOADING_MESSAGES = [
  "Menyusuri jalanan acak Nusantara...",
  "Memindai panorama 360° aktif di Indonesia...",
  "Menyiapkan sudut kamera jalanan...",
  "Menyelaraskan kompas & koordinat Nusantara...",
];

const MODE_OPTIONS: Array<{
  id: GameMode;
  title: string;
  meta: string;
  description: string;
  icon: typeof Compass;
}> = [
  {
    id: "classic",
    title: "Eksplorasi",
    meta: "5 Ronde · Bebas Waktu",
    description: "Jelajahi jalanan 360°, melangkah menyusuri gang & jalan raya tanpa terburu-buru.",
    icon: Compass,
  },
  {
    id: "blitz",
    title: "Tantangan Cepat",
    meta: "5 Ronde · 90 Detik",
    description: "Baca petunjuk rambu, warung, dan bentang alam secepat mungkin sebelum waktu habis.",
    icon: Timer,
  },
  {
    id: "nmpz",
    title: "Mode NMPZ",
    meta: "5 Ronde · Kamera Terkunci",
    description: "Tanpa bergerak, tanpa geser, tanpa zoom. Ujian murni bagi penjelajah veteran.",
    icon: Lock,
  },
];

function getExplorerRank(totalScore: number): { title: string; note: string } {
  if (totalScore >= 23000) {
    return {
      title: "Mahaguru Nusantara",
      note: "Insting geografismu nyaris setajam peta satelit!",
    };
  }
  if (totalScore >= 19000) {
    return {
      title: "Navigator Andal",
      note: "Menguasai karakter wilayah dari Sumatera sampai Sulawesi.",
    };
  }
  if (totalScore >= 14000) {
    return {
      title: "Penjelajah Pulau",
      note: "Peka terhadap lanskap, rambu, dan suasana khas tiap daerah.",
    };
  }
  if (totalScore >= 8500) {
    return {
      title: "Perantau Tangguh",
      note: "Langkah yang solid! Sedikit lagi hafal sudut-sudut Nusantara.",
    };
  }
  return {
    title: "Pengembara Pemula",
    note: "Indonesia sangat luas — terus jelajahi dan temukan petunjuk barunya!",
  };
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
  const [region, setRegion] = useState<IslandRegionFilter>("all");

  // Active expedition state
  const [roundNumber, setRoundNumber] = useState(1);
  const [totalScore, setTotalScore] = useState(0);
  const [completedRounds, setCompletedRounds] = useState<CompletedRound[]>([]);
  const [currentRound, setCurrentRound] = useState<DiscoveredRound | null>(null);
  const [activePanoUrl, setActivePanoUrl] = useState("");
  const [activePreviewUrl, setActivePreviewUrl] = useState("");
  const [activeHeading, setActiveHeading] = useState(0);
  const [activeNeighbors, setActiveNeighbors] = useState<RoadNeighbor[]>([]);
  const [stepCount, setStepCount] = useState(0);
  const [isStepping, setIsStepping] = useState(false);

  // Camera HUD state
  const [compassDeg, setCompassDeg] = useState(0);
  const [cameraFov, setCameraFov] = useState(76);

  // Guess & Reveal state
  const [guess, setGuess] = useState<GuessCoord | null>(null);
  const [submittingGuess, setSubmittingGuess] = useState(false);
  const [latestReveal, setLatestReveal] = useState<CompletedRound | null>(null);
  const [mobileMapOpen, setMobileMapOpen] = useState(false);

  // Timer & UI helper state
  const [secondsLeft, setSecondsLeft] = useState(BLITZ_SECONDS);
  const [loadingMsgIdx, setLoadingMsgIdx] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [isNewBest, setIsNewBest] = useState(false);

  // Persistent personal stats & no-repeat memory
  const [stats, setStats] = useState<PlayerStats>({
    bestScore: 0,
    gamesPlayed: 0,
    closestKm: null,
  });

  const viewerRef = useRef<PanoramaViewerHandle | null>(null);
  const seenPhotosRef = useRef<string[]>([]);
  const seenSequencesRef = useRef<string[]>([]);
  const sessionProvincesRef = useRef<string[]>([]);
  const requestIdRef = useRef(0);
  const submittingRef = useRef(false);

  // Load saved stats & session seen photos
  useEffect(() => {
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
      const rawSeen = sessionStorage.getItem(SEEN_PHOTOS_KEY);
      if (rawSeen) {
        const parsedSeen = JSON.parse(rawSeen) as { photos?: string[]; seqs?: string[] };
        if (Array.isArray(parsedSeen.photos)) seenPhotosRef.current = parsedSeen.photos.slice(-80);
        if (Array.isArray(parsedSeen.seqs)) seenSequencesRef.current = parsedSeen.seqs.slice(-40);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  // Rotate loading flavor message while discovering a fresh random spot
  useEffect(() => {
    if (phase !== "loading") return;
    const id = window.setInterval(() => {
      setLoadingMsgIdx((i) => (i + 1) % LOADING_MESSAGES.length);
    }, 1500);
    return () => window.clearInterval(id);
  }, [phase]);

  // Safe JSON response helper so proxy/network plain-text errors never surface raw parser traces
  const parseJsonSafe = async <T,>(res: Response): Promise<T | null> => {
    const ct = res.headers.get("content-type") || "";
    if (!ct.includes("application/json")) return null;
    try {
      return (await res.json()) as T;
    } catch {
      return null;
    }
  };

  // Fetch a brand-new dynamic Indonesia 360° round from server
  const fetchFreshRound = useCallback(
    async (targetRoundNum: number, selectedRegion: IslandRegionFilter) => {
      const reqId = ++requestIdRef.current;
      setPhase("loading");
      setLoadError(null);
      setGuess(null);
      setMobileMapOpen(false);
      setStepCount(0);
      setIsStepping(false);
      setSubmittingGuess(false);
      submittingRef.current = false;
      setSecondsLeft(BLITZ_SECONDS);
      setConfirmExit(false);

      try {
        const res = await fetch("/api/round", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            region: selectedRegion,
            excludePhotoIds: seenPhotosRef.current.slice(-60),
            excludeSequenceIds: seenSequencesRef.current.slice(-35),
            excludeProvinceHashes: sessionProvincesRef.current,
          }),
        });

        const data = await parseJsonSafe<DiscoveredRound & { error?: string }>(res);
        if (reqId !== requestIdRef.current) return;

        if (!res.ok || !data?.roundToken) {
          throw new Error(
            data?.error ||
              `Server tidak merespons dengan benar (HTTP ${res.status}). Silakan coba lagi.`
          );
        }

        const roundData = data as DiscoveredRound;

        // Persist seen IDs so future rounds & games stay completely fresh
        seenPhotosRef.current = [...seenPhotosRef.current.slice(-79), roundData.photoId];
        seenSequencesRef.current = [...seenSequencesRef.current.slice(-39), roundData.sequenceId];
        if (roundData.provinceHash) {
          sessionProvincesRef.current = [...sessionProvincesRef.current, roundData.provinceHash];
        }
        try {
          sessionStorage.setItem(
            SEEN_PHOTOS_KEY,
            JSON.stringify({
              photos: seenPhotosRef.current,
              seqs: seenSequencesRef.current,
            })
          );
        } catch {
          // ignore
        }

        setRoundNumber(targetRoundNum);
        setCurrentRound(roundData);
        setActivePanoUrl(roundData.panoUrl);
        setActivePreviewUrl(roundData.previewUrl);
        setActiveHeading(roundData.heading);
        setActiveNeighbors(roundData.neighbors);
        setCompassDeg(roundData.heading);
        setPhase("playing");
      } catch (err) {
        if (reqId !== requestIdRef.current) return;
        setLoadError(
          err instanceof Error
            ? err.message
            : "Koneksi terputus saat mencari lokasi baru Nusantara."
        );
      }
    },
    []
  );

  // Start a new 5-round expedition
  const startExpedition = useCallback(() => {
    audioEngine.unlock();
    audioEngine.playClick();
    setTotalScore(0);
    setCompletedRounds([]);
    setLatestReveal(null);
    setIsNewBest(false);
    setCopiedShare(false);
    sessionProvincesRef.current = [];
    fetchFreshRound(1, region);
  }, [fetchFreshRound, region]);

  // Step along road to adjacent 360° panorama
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
        if (!res.ok) throw new Error("step_failed");
        const stepData = await parseJsonSafe<StepResult>(res);
        if (!stepData?.panoUrl) throw new Error("step_invalid");
        setActivePanoUrl(stepData.panoUrl);
        setActivePreviewUrl(stepData.previewUrl);
        setActiveHeading(stepData.heading);
        setActiveNeighbors(stepData.neighbors);
        setStepCount((c) => (resetToStart ? 0 : c + 1));
      } catch {
        // Keep current panorama intact on transient error
      } finally {
        setIsStepping(false);
      }
    },
    [isStepping, mode]
  );

  const handleReturnToStart = useCallback(() => {
    if (!currentRound || stepCount === 0 || isStepping) return;
    handleStep(currentRound.startStepToken, true);
    viewerRef.current?.resetView();
  }, [currentRound, stepCount, isStepping, handleStep]);

  // Submit guess & reveal real Indonesian location
  const submitGuess = useCallback(
    async (timedOut = false) => {
      if (!currentRound || submittingRef.current) return;
      if (!timedOut && !guess) return;

      submittingRef.current = true;
      setSubmittingGuess(true);
      setMobileMapOpen(false);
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
        setPhase("reveal");
        audioEngine.playReveal(result.grade.tier);
      } catch {
        submittingRef.current = false;
        setSubmittingGuess(false);
      }
    },
    [currentRound, guess, roundNumber]
  );

  // Blitz countdown timer
  useEffect(() => {
    if (phase !== "playing" || mode !== "blitz") return;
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
  }, [phase, mode, secondsLeft, submitGuess]);

  // Proceed from Round Reveal -> Next Round or Expedition Summary
  const handleContinueAfterReveal = useCallback(() => {
    audioEngine.playClick();
    if (roundNumber >= TOTAL_ROUNDS) {
      // Save personal best & expedition stats
      const finalScore = completedRounds.reduce((acc, r) => acc + r.score, 0);
      const validDists = completedRounds
        .map((r) => r.distanceKm)
        .filter((d): d is number => typeof d === "number");
      const minRoundDist = validDists.length > 0 ? Math.min(...validDists) : null;

      setStats((prev) => {
        const beatBest = finalScore > prev.bestScore;
        setIsNewBest(beatBest);
        const updated: PlayerStats = {
          bestScore: Math.max(prev.bestScore, finalScore),
          gamesPlayed: prev.gamesPlayed + 1,
          closestKm:
            minRoundDist !== null
              ? prev.closestKm !== null
                ? Math.min(prev.closestKm, minRoundDist)
                : minRoundDist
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
      fetchFreshRound(roundNumber + 1, region);
    }
  }, [roundNumber, completedRounds, fetchFreshRound, region]);

  // Return safely to Lobby
  const goToLobby = useCallback(() => {
    requestIdRef.current += 1;
    audioEngine.playClick();
    setPhase("lobby");
    setConfirmExit(false);
    setShowShortcuts(false);
  }, []);

  // Copy crisp Indonesian scorecard
  const handleShareScore = useCallback(async () => {
    audioEngine.playClick();
    const modeLabel = MODE_OPTIONS.find((m) => m.id === mode)?.title || "Eksplorasi";
    const lines = [
      `Jejak Nusantara — ${modeLabel} (${REGION_LABELS[region].title})`,
      `Total Skor: ${totalScore.toLocaleString("id-ID")} / 25.000`,
      "",
      ...completedRounds.map(
        (r) =>
          `R${r.roundNumber}: ${r.actual.city || r.actual.province} (${r.distanceLabel}) — ${r.score.toLocaleString("id-ID")} poin`
      ),
      "",
      `Mainkan: ${typeof window !== "undefined" ? window.location.origin : ""}`,
    ];
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopiedShare(true);
      window.setTimeout(() => setCopiedShare(false), 2400);
    } catch {
      // fallback ignored
    }
  }, [mode, region, totalScore, completedRounds]);

  // Keyboard shortcuts for snappy GeoGuessr desktop feel
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      if (phase === "playing") {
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
  }, [phase, guess, mode, submitGuess, handleReturnToStart, handleContinueAfterReveal]);

  const zoomMultiplier = (76 / Math.max(24, cameraFov)).toFixed(1);

  return (
    <main className="relative min-h-[100dvh] w-full overflow-hidden bg-[#0B120F] text-[#F5F2EB]">
      <AnimatePresence mode="wait">
        {/* ==================== 1. LOBBY / TITLE SCREEN ==================== */}
        {phase === "lobby" && (
          <motion.section
            key="lobby"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="relative flex min-h-[100dvh] w-full flex-col justify-between"
          >
            <NusantaraBackdrop />

            {/* Top Header */}
            <header className="relative z-20 mx-auto flex w-full max-w-6xl items-center justify-between px-5 pt-5 sm:px-8 sm:pt-7">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#14211B] shadow-[0_6px_20px_rgba(0,0,0,0.45)] border-2 border-[#E5A93B]/45">
                  <Compass className="h-5 w-5 text-[#E5A93B]" />
                </div>
                <div>
                  <span className="font-display text-sm font-bold tracking-[0.16em] text-[#F5F2EB] uppercase">
                    Jejak Nusantara
                  </span>
                  <p className="font-mono text-[10px] tracking-wider text-[#8CA195]">
                    ATLAS JALANAN 360° INDONESIA
                  </p>
                </div>
              </div>

              <AudioControls />
            </header>

            {/* Main Editorial Hero + Controls */}
            <div className="relative z-10 mx-auto my-auto grid w-full max-w-6xl grid-cols-1 items-center gap-8 px-5 py-8 sm:px-8 lg:grid-cols-12 lg:gap-12">
              {/* Left Hero Copy & Mode Selection */}
              <div className="lg:col-span-7 space-y-6">
                <motion.div
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4 }}
                  className="space-y-3"
                >
                  <div className="inline-flex items-center gap-2 rounded-lg bg-[#16241D] px-3 py-1.5 text-xs font-semibold text-[#E5A93B] shadow-sm">
                    <Globe2 className="h-3.5 w-3.5" />
                    <span>Lokasi 360° Acak &amp; Selalu Baru di Seluruh Indonesia</span>
                  </div>

                  <h1 className="font-display text-4xl font-bold leading-[1.06] tracking-tight text-[#F5F2EB] sm:text-5xl lg:text-6xl">
                    Tebak di Sudut{" "}
                    <span className="text-[#E5A93B]">Indonesia</span> Mana Kamu Berada.
                  </h1>

                  <p className="max-w-xl text-sm leading-relaxed text-[#A9BAB0] sm:text-base">
                    Diterjunkan langsung ke jalanan asli 360° secara acak — dari lorong kampung di
                    Jawa, pesisir Bali, hingga jalan protokol Sumatera, Kalimantan, dan Sulawesi.
                    Amati rambu, warung, dan lanskap, lalu tancapkan pinmu di peta Indonesia.
                  </p>
                </motion.div>

                {/* Mode Cards */}
                <div className="space-y-2.5">
                  <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#7D9487]">
                    Pilih Mode Ekspedisi
                  </p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {MODE_OPTIONS.map((item) => {
                      const Icon = item.icon;
                      const active = mode === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            audioEngine.unlock();
                            audioEngine.playClick();
                            setMode(item.id);
                          }}
                          className={`group flex flex-col items-start rounded-2xl p-4 text-left transition-all duration-150 cursor-pointer ${
                            active
                              ? "bg-[#1A2B23] shadow-[0_10px_28px_rgba(0,0,0,0.45)] border-2 border-[#E5A93B]"
                              : "bg-[#111B16]/90 shadow-[0_4px_14px_rgba(0,0,0,0.3)] border-2 border-transparent hover:bg-[#16231C]"
                          }`}
                        >
                          <div className="mb-2.5 flex w-full items-center justify-between">
                            <div
                              className={`flex h-9 w-9 items-center justify-center rounded-xl transition-colors ${
                                active
                                  ? "bg-[#E5A93B] text-[#0E1512]"
                                  : "bg-[#1D2D25] text-[#C8D4CD] group-hover:text-[#F5F2EB]"
                              }`}
                            >
                              <Icon className="h-4 w-4" strokeWidth={2.2} />
                            </div>
                            {active && (
                              <span className="h-2.5 w-2.5 rounded-full bg-[#E5A93B]" />
                            )}
                          </div>
                          <span className="font-display text-base font-bold text-[#F5F2EB]">
                            {item.title}
                          </span>
                          <span className="mt-0.5 font-mono text-[11px] font-medium text-[#E5A93B]">
                            {item.meta}
                          </span>
                          <p className="mt-2 text-xs leading-relaxed text-[#9BB0A4]">
                            {item.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Right Control Deck: Region Focus + Launch CTA + Personal Record */}
              <motion.div
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.08 }}
                className="lg:col-span-5"
              >
                <div className="rounded-3xl bg-[#111B16]/95 p-5 sm:p-6 shadow-[0_20px_50px_rgba(0,0,0,0.55)] border-2 border-[#21332A] space-y-5">
                  {/* Region Filter */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-[0.14em] text-[#8CA195]">
                        Cakupan Wilayah
                      </span>
                      <span className="font-mono text-[11px] text-[#E5A93B]">
                        {REGION_LABELS[region].title}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      {(Object.keys(REGION_LABELS) as IslandRegionFilter[]).map((key) => {
                        const selected = region === key;
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => {
                              audioEngine.unlock();
                              audioEngine.playClick();
                              setRegion(key);
                            }}
                            className={`rounded-xl px-3 py-2.5 text-left transition-all cursor-pointer ${
                              selected
                                ? "bg-[#22362C] text-[#F5F2EB] border-2 border-[#E5A93B]"
                                : "bg-[#0D1511] text-[#9FB0A6] border-2 border-transparent hover:bg-[#16221C] hover:text-[#F5F2EB]"
                            } ${key === "all" ? "col-span-2" : ""}`}
                          >
                            <div className="text-xs font-bold">{REGION_LABELS[key].title}</div>
                            <div className="mt-0.5 text-[10px] text-[#7F9488] truncate">
                              {REGION_LABELS[key].subtitle}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Primary Launch Button */}
                  <button
                    type="button"
                    onClick={startExpedition}
                    className="group flex w-full items-center justify-center gap-3 rounded-2xl bg-[#D94B38] px-6 py-4 font-display text-base font-bold tracking-wide text-[#F5F2EB] shadow-[0_10px_28px_rgba(217,75,56,0.35)] transition-all duration-150 hover:bg-[#E55845] hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
                  >
                    <Play className="h-5 w-5 fill-current" />
                    <span>Mulai Ekspedisi Nusantara</span>
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </button>

                  {/* Personal Record Strip */}
                  <div className="grid grid-cols-3 gap-2 rounded-2xl bg-[#0C1310] p-3.5">
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7C9185]">
                        Rekor Terbaik
                      </div>
                      <div className="mt-0.5 font-mono text-base font-bold text-[#E5A93B]">
                        {stats.bestScore > 0 ? stats.bestScore.toLocaleString("id-ID") : "—"}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7C9185]">
                        Ekspedisi
                      </div>
                      <div className="mt-0.5 font-mono text-base font-bold text-[#F5F2EB]">
                        {stats.gamesPlayed}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7C9185]">
                        Terdekat
                      </div>
                      <div className="mt-0.5 font-mono text-base font-bold text-[#2F9E66]">
                        {stats.closestKm !== null
                          ? stats.closestKm < 1
                            ? `${Math.round(stats.closestKm * 1000)}m`
                            : `${stats.closestKm.toFixed(1)}km`
                          : "—"}
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>
            </div>

            {/* Clean Footer Attribution & Micro-Instructions */}
            <footer className="relative z-10 mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-5 pb-5 text-[11px] text-[#7A8F83] sm:px-8">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
                <span>Geser 360° untuk mengamati sekitar</span>
                <span>·</span>
                <span>Klik panah jalan untuk melangkah</span>
                <span>·</span>
                <span>Zoom peta Indonesia untuk menancapkan pin akurat</span>
              </div>
              <div className="font-mono text-[10px] text-[#667B6F]">
                Citra 360° KartaView (CC-BY-SA) · Peta OpenStreetMap &amp; Esri
              </div>
            </footer>
          </motion.section>
        )}

        {/* ==================== 2. LOADING / RADAR DISCOVERY SCREEN ==================== */}
        {phase === "loading" && (
          <motion.section
            key="loading"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="relative flex min-h-[100dvh] w-full flex-col items-center justify-center px-6 text-center"
          >
            <NusantaraBackdrop />

            <div className="relative z-10 flex max-w-md flex-col items-center">
              {/* Animated Brass Compass Radar */}
              <div className="relative mb-7 flex h-28 w-28 items-center justify-center">
                <span className="absolute inset-0 rounded-full border-2 border-[#E5A93B]/25 animate-ping" />
                <div className="absolute inset-2 rounded-full border-2 border-dashed border-[#E5A93B]/55 animate-[spin_9s_linear_infinite]" />
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#131F19] shadow-[0_10px_30px_rgba(0,0,0,0.5)] border-2 border-[#E5A93B]">
                  <Compass className="h-8 w-8 text-[#E5A93B] animate-[spin_4s_ease-in-out_infinite]" />
                </div>
              </div>

              <div className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-[#E5A93B]">
                Ronde {roundNumber} dari {TOTAL_ROUNDS} · {REGION_LABELS[region].title}
              </div>

              {loadError ? (
                <div className="mt-4 space-y-4 rounded-2xl bg-[#1A1312] p-5 border-2 border-[#D94B38]/60">
                  <p className="text-sm text-[#F5D3CE]">{loadError}</p>
                  <div className="flex items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => fetchFreshRound(roundNumber, region)}
                      className="flex items-center gap-2 rounded-xl bg-[#D94B38] px-4 py-2.5 text-xs font-bold text-[#F5F2EB] hover:bg-[#E55845] cursor-pointer"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>Coba Cari Lagi</span>
                    </button>
                    <button
                      type="button"
                      onClick={goToLobby}
                      className="rounded-xl bg-[#1E2B24] px-4 py-2.5 text-xs font-semibold text-[#C8D3CC] hover:text-[#F5F2EB] cursor-pointer"
                    >
                      Beranda
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <h2 className="mt-2 font-display text-2xl font-bold text-[#F5F2EB]">
                    {LOADING_MESSAGES[loadingMsgIdx]}
                  </h2>
                  <p className="mt-2 text-xs text-[#8FA498]">
                    Setiap lokasi dipilih secara acak langsung dari jaringan citra jalanan 360° Indonesia.
                  </p>
                </>
              )}
            </div>
          </motion.section>
        )}

        {/* ==================== 3. ACTIVE GAMEPLAY HUD ==================== */}
        {phase === "playing" && currentRound && (
          <motion.section
            key={`play-${roundNumber}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="relative h-[100dvh] w-full overflow-hidden"
          >
            {/* Full-bleed 360° WebGL Street View */}
            <PanoramaViewer
              ref={viewerRef}
              panoUrl={activePanoUrl}
              previewUrl={activePreviewUrl}
              panoHeading={activeHeading}
              neighbors={activeNeighbors}
              allowMove={mode !== "nmpz"}
              allowPanZoom={mode !== "nmpz"}
              isStepping={isStepping}
              onHeadingChange={(deg, fov) => {
                setCompassDeg(deg);
                setCameraFov(fov);
              }}
              onStep={(token) => handleStep(token, false)}
            />

            {/* TOP HUD BAR */}
            <div className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-start justify-between gap-2 p-3 sm:p-4">
              {/* Top-Left: Expedition Plate */}
              <div className="pointer-events-auto flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playClick();
                    setConfirmExit(true);
                  }}
                  title="Kembali ke Beranda"
                  aria-label="Kembali ke Beranda"
                  className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0E1512]/90 text-[#C8D3CC] shadow-[0_6px_20px_rgba(0,0,0,0.45)] hover:bg-[#1B2721] hover:text-[#F5F2EB] active:scale-95 transition-colors cursor-pointer"
                >
                  <Home className="h-4 w-4" />
                </button>

                <div className="flex items-center gap-3.5 rounded-xl bg-[#0E1512]/92 px-3.5 py-2 shadow-[0_8px_24px_rgba(0,0,0,0.48)] border-b-2 border-[#2A3D34]">
                  <div>
                    <div className="text-[9px] font-bold uppercase tracking-[0.14em] text-[#8DA296]">
                      Ronde
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-sm font-bold text-[#F5F2EB]">
                        {roundNumber}/{TOTAL_ROUNDS}
                      </span>
                      <div className="hidden sm:flex items-center gap-1">
                        {Array.from({ length: TOTAL_ROUNDS }).map((_, idx) => {
                          const rIdx = idx + 1;
                          return (
                            <span
                              key={idx}
                              className={`h-1.5 rounded-full transition-all ${
                                rIdx < roundNumber
                                  ? "w-2 bg-[#2F9E66]"
                                  : rIdx === roundNumber
                                  ? "w-4 bg-[#E5A93B]"
                                  : "w-1.5 bg-[#31443A]"
                              }`}
                            />
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <div className="h-6 w-[1.5px] bg-[#24342C]" />

                  <div>
                    <div className="text-[9px] font-bold uppercase tracking-[0.14em] text-[#8DA296]">
                      Skor
                    </div>
                    <div className="font-mono text-sm font-bold text-[#E5A93B]">
                      {totalScore.toLocaleString("id-ID")}
                    </div>
                  </div>

                  {mode === "blitz" && (
                    <>
                      <div className="h-6 w-[1.5px] bg-[#24342C]" />
                      <div>
                        <div className="text-[9px] font-bold uppercase tracking-[0.14em] text-[#8DA296]">
                          Waktu
                        </div>
                        <div
                          className={`font-mono text-sm font-bold ${
                            secondsLeft <= 10
                              ? "text-[#D94B38] animate-pulse"
                              : secondsLeft <= 25
                              ? "text-[#E5A93B]"
                              : "text-[#F5F2EB]"
                          }`}
                        >
                          {formatTimer(secondsLeft)}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Top-Center: Live 360° Nusantara Compass */}
              <div className="hidden md:block">
                <CompassBar headingDeg={compassDeg} />
              </div>

              {/* Top-Right: Audio + Shortcuts */}
              <div className="pointer-events-auto flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playClick();
                    setShowShortcuts((s) => !s);
                  }}
                  title="Pintasan Keyboard"
                  aria-label="Pintasan Keyboard"
                  className="hidden sm:flex h-10 w-10 items-center justify-center rounded-xl bg-[#0E1512]/90 text-[#C8D3CC] shadow-[0_6px_20px_rgba(0,0,0,0.42)] hover:bg-[#1B2721] hover:text-[#F5F2EB] cursor-pointer"
                >
                  <Keyboard className="h-4 w-4" />
                </button>
                <AudioControls />
              </div>
            </div>

            {/* Mobile Compact Compass below top bar */}
            <div className="pointer-events-none fixed left-1/2 top-[72px] z-20 -translate-x-1/2 md:hidden">
              <CompassBar headingDeg={compassDeg} />
            </div>

            {/* LEFT VERTICAL CAMERA CONTROL RAIL */}
            {mode !== "nmpz" && (
              <div className="fixed left-3 sm:left-4 bottom-24 md:bottom-6 z-20 flex flex-col items-center gap-1.5">
                <div className="flex flex-col overflow-hidden rounded-xl bg-[#0E1512]/90 shadow-[0_8px_22px_rgba(0,0,0,0.48)] border border-[#23342B]">
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playClick();
                      viewerRef.current?.zoomIn();
                    }}
                    title="Perbesar kamera (+)"
                    aria-label="Perbesar kamera"
                    className="flex h-10 w-10 items-center justify-center text-[#F5F2EB] hover:bg-[#1E2B24] active:scale-95 cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                  <div className="border-y border-[#23342B] py-1 text-center font-mono text-[10px] font-semibold text-[#E5A93B]">
                    {zoomMultiplier}×
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playClick();
                      viewerRef.current?.zoomOut();
                    }}
                    title="Perkecil kamera (-)"
                    aria-label="Perkecil kamera"
                    className="flex h-10 w-10 items-center justify-center text-[#F5F2EB] hover:bg-[#1E2B24] active:scale-95 cursor-pointer"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playClick();
                    viewerRef.current?.resetView();
                  }}
                  title="Luruskan arah kamera"
                  aria-label="Luruskan arah kamera"
                  className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0E1512]/90 text-[#D9E2DC] shadow-[0_6px_18px_rgba(0,0,0,0.45)] hover:bg-[#1E2B24] hover:text-[#F5F2EB] active:scale-95 cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>

                {stepCount > 0 && (
                  <button
                    type="button"
                    onClick={handleReturnToStart}
                    title="Kembali ke titik awal ronde (R)"
                    aria-label="Kembali ke titik awal ronde"
                    className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E5A93B] text-[#0E1512] shadow-[0_6px_20px_rgba(0,0,0,0.45)] hover:bg-[#F0BA54] active:scale-95 cursor-pointer"
                  >
                    <Flag className="h-4 w-4" strokeWidth={2.4} />
                  </button>
                )}

                {stepCount > 0 && (
                  <div className="flex items-center gap-1 rounded-md bg-[#0E1512]/88 px-1.5 py-0.5 font-mono text-[10px] text-[#A8BBB0]">
                    <Footprints className="h-3 w-3 text-[#E5A93B]" />
                    <span>{stepCount}</span>
                  </div>
                )}
              </div>
            )}

            {/* BOTTOM-RIGHT REAL DETAIL INDONESIA MAP */}
            <IndonesiaGuessMap
              guess={guess}
              onSelectGuess={(coord) => {
                audioEngine.unlock();
                audioEngine.playPinDrop();
                setGuess(coord);
              }}
              onConfirmGuess={() => submitGuess(false)}
              disabled={submittingGuess}
              submitting={submittingGuess}
              mobileOpen={mobileMapOpen}
              onMobileOpenChange={(open) => {
                audioEngine.unlock();
                audioEngine.playClick();
                setMobileMapOpen(open);
              }}
            />

            {/* Keyboard Shortcuts Modal */}
            {showShortcuts && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
                <div className="w-full max-w-sm rounded-2xl bg-[#111916] p-5 shadow-2xl border-2 border-[#25382E]">
                  <div className="mb-4 flex items-center justify-between">
                    <h3 className="font-display text-base font-bold text-[#F5F2EB]">
                      Pintasan Keyboard
                    </h3>
                    <button
                      type="button"
                      onClick={() => setShowShortcuts(false)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1C2A23] text-[#C8D3CC] hover:text-[#F5F2EB] cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="space-y-2.5 text-xs">
                    {[
                      ["Spasi", "Kunci tebakan setelah pin ditaruh"],
                      ["W / ↑", "Melangkah maju mengikuti arah jalan"],
                      ["S / ↓", "Melangkah mundur di jalan"],
                      ["+ / -", "Perbesar / perkecil kamera 360°"],
                      ["R", "Kembali ke titik awal ronde"],
                      ["M", "Buka / tutup peta (tampilan layar kecil)"],
                    ].map(([k, desc]) => (
                      <div key={k} className="flex items-center justify-between gap-3">
                        <span className="text-[#A8B9AF]">{desc}</span>
                        <kbd className="rounded-md bg-[#1D2C24] px-2 py-1 font-mono text-[11px] font-semibold text-[#E5A93B]">
                          {k}
                        </kbd>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Confirm Exit Modal */}
            {confirmExit && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
                <div className="w-full max-w-sm rounded-2xl bg-[#111916] p-5 shadow-2xl border-2 border-[#25382E] space-y-4">
                  <div>
                    <h3 className="font-display text-lg font-bold text-[#F5F2EB]">
                      Akhiri Ekspedisi Sekarang?
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-[#9BB0A4]">
                      Progres ronde {roundNumber} dari {TOTAL_ROUNDS} akan dihapus jika kamu kembali ke beranda.
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setConfirmExit(false)}
                      className="flex-1 rounded-xl bg-[#1C2A23] py-2.5 text-xs font-bold text-[#F5F2EB] hover:bg-[#25372E] cursor-pointer"
                    >
                      Lanjut Main
                    </button>
                    <button
                      type="button"
                      onClick={goToLobby}
                      className="flex-1 rounded-xl bg-[#D94B38] py-2.5 text-xs font-bold text-[#F5F2EB] hover:bg-[#E55845] cursor-pointer"
                    >
                      Ke Beranda
                    </button>
                  </div>
                </div>
              </div>
            )}
          </motion.section>
        )}

        {/* ==================== 4. ROUND RESULT REVEAL SCREEN ==================== */}
        {phase === "reveal" && latestReveal && (
          <motion.section
            key={`reveal-${latestReveal.roundNumber}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.28 }}
            className="flex h-[100dvh] w-full flex-col bg-[#0B120F]"
          >
            {/* Top Interactive Result Map with Geodesic Line */}
            <div className="relative h-[54dvh] sm:h-[58dvh] w-full shrink-0 border-b-2 border-[#22342B]">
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

              {/* Top Overlay Pill */}
              <div className="pointer-events-none absolute left-4 top-4 z-[500] flex items-center gap-2">
                <div className="rounded-xl bg-[#0E1512]/92 px-3.5 py-2 shadow-lg border border-[#24362D]">
                  <span className="font-mono text-xs font-bold text-[#E5A93B]">
                    HASIL RONDE {latestReveal.roundNumber} / {TOTAL_ROUNDS}
                  </span>
                </div>
              </div>

              <div className="absolute right-4 top-4 z-[500]">
                <AudioControls />
              </div>
            </div>

            {/* Bottom Cartographic Result Deck */}
            <div className="flex flex-1 flex-col justify-between overflow-y-auto px-4 py-5 sm:px-8 sm:py-6">
              <div className="mx-auto flex w-full max-w-4xl flex-col gap-5">
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                  {/* Revealed Real Indonesian Location */}
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold ${
                          latestReveal.grade.tier === "perfect"
                            ? "bg-[#E5A93B] text-[#0E1512]"
                            : latestReveal.grade.tier === "great"
                            ? "bg-[#2F9E66] text-[#F5F2EB]"
                            : latestReveal.grade.tier === "good"
                            ? "bg-[#244536] text-[#E5A93B]"
                            : "bg-[#2B201E] text-[#F0A49A]"
                        }`}
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>{latestReveal.grade.label}</span>
                      </span>

                      {latestReveal.actual.shotYear && (
                        <span className="rounded-lg bg-[#16221C] px-2 py-1 font-mono text-[11px] text-[#98ABA0]">
                          Citra {latestReveal.actual.shotYear}
                        </span>
                      )}
                    </div>

                    <h2 className="font-display text-2xl font-bold text-[#F5F2EB] sm:text-3xl">
                      {latestReveal.actual.addressLabel || latestReveal.actual.province}
                    </h2>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#9BB0A4]">
                      <span className="flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-[#D94B38]" />
                        Jarak tebakan:{" "}
                        <strong className="font-mono text-[#F5F2EB]">
                          {latestReveal.distanceLabel}
                        </strong>
                      </span>
                      <a
                        href={`https://www.openstreetmap.org/?mlat=${latestReveal.actual.lat}&mlon=${latestReveal.actual.lng}#map=16/${latestReveal.actual.lat}/${latestReveal.actual.lng}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[#E5A93B] hover:underline"
                      >
                        <span>Lihat di OpenStreetMap</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </div>

                  {/* Animated Score Counter */}
                  <div className="flex items-baseline gap-2 sm:flex-col sm:items-end sm:gap-0">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#889D91]">
                      Poin Ronde Ini
                    </span>
                    <div className="flex items-baseline gap-1.5">
                      <AnimatedNumber
                        value={latestReveal.score}
                        playTicks={true}
                        prefix="+"
                        className="font-mono text-3xl font-extrabold text-[#E5A93B] sm:text-4xl"
                      />
                      <span className="font-mono text-sm text-[#7E9286]">/ 5.000</span>
                    </div>
                  </div>
                </div>

                {/* Animated Progress Bar */}
                <div className="space-y-1.5">
                  <div className="h-3 w-full overflow-hidden rounded-full bg-[#17231D]">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.min(100, (latestReveal.score / 5000) * 100)}%` }}
                      transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
                      className={`h-full rounded-full ${
                        latestReveal.score >= 4500
                          ? "bg-[#E5A93B]"
                          : latestReveal.score >= 2800
                          ? "bg-[#2F9E66]"
                          : "bg-[#D94B38]"
                      }`}
                    />
                  </div>
                  <div className="flex items-center justify-between font-mono text-[11px] text-[#7D9185]">
                    <span>Total Ekspedisi: {totalScore.toLocaleString("id-ID")} poin</span>
                    <span>Maks. {(roundNumber * 5000).toLocaleString("id-ID")}</span>
                  </div>
                </div>

                {/* Next Round CTA */}
                <div className="flex items-center justify-between gap-3 pt-1">
                  <button
                    type="button"
                    onClick={goToLobby}
                    className="rounded-xl bg-[#16221C] px-4 py-3 text-xs font-bold text-[#B3C3B9] hover:bg-[#1E2E26] hover:text-[#F5F2EB] cursor-pointer"
                  >
                    Beranda
                  </button>

                  <button
                    type="button"
                    onClick={handleContinueAfterReveal}
                    className="flex flex-1 sm:flex-initial sm:min-w-[260px] items-center justify-center gap-2.5 rounded-xl bg-[#2F9E66] px-6 py-3.5 font-display text-sm font-bold tracking-wide text-[#F5F2EB] shadow-[0_8px_24px_rgba(47,158,102,0.32)] hover:bg-[#36B274] hover:-translate-y-0.5 active:translate-y-0 transition-all cursor-pointer"
                  >
                    <span>
                      {roundNumber >= TOTAL_ROUNDS
                        ? "Lihat Ringkasan Ekspedisi"
                        : `Lanjut ke Ronde ${roundNumber + 1} / ${TOTAL_ROUNDS}`}
                    </span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          </motion.section>
        )}

        {/* ==================== 5. FINAL EXPEDITION SUMMARY ==================== */}
        {phase === "summary" && (
          <motion.section
            key="summary"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="flex min-h-[100dvh] w-full flex-col bg-[#0B120F]"
          >
            {/* Full-Archipelago Multi-Round Reveal Map */}
            <div className="relative h-[40dvh] sm:h-[44dvh] w-full shrink-0 border-b-2 border-[#22342B]">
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

              <div className="pointer-events-none absolute left-4 top-4 z-[500] rounded-xl bg-[#0E1512]/92 px-3.5 py-2 shadow-lg border border-[#24362D]">
                <span className="font-mono text-xs font-bold text-[#E5A93B]">
                  JEJAK 5 RONDE · {REGION_LABELS[region].title.toUpperCase()}
                </span>
              </div>

              <div className="absolute right-4 top-4 z-[500]">
                <AudioControls />
              </div>
            </div>

            {/* Summary Scorecard Deck */}
            <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-between gap-6 px-4 py-6 sm:px-8">
              <div className="space-y-5">
                {/* Headline Score & Rank */}
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#1A2921] px-2.5 py-1 text-xs font-bold text-[#E5A93B]">
                        <Trophy className="h-3.5 w-3.5" />
                        <span>Ekspedisi Selesai</span>
                      </span>
                      {isNewBest && (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-[#E5A93B] px-2.5 py-1 text-xs font-extrabold text-[#0E1512]">
                          Rekor Baru!
                        </span>
                      )}
                    </div>
                    <h2 className="font-display text-2xl font-bold text-[#F5F2EB] sm:text-3xl">
                      {getExplorerRank(totalScore).title}
                    </h2>
                    <p className="text-xs text-[#9BB0A4] sm:text-sm">
                      {getExplorerRank(totalScore).note}
                    </p>
                  </div>

                  <div className="flex items-baseline gap-2 sm:flex-col sm:items-end sm:gap-0">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#889D91]">
                      Total Skor
                    </span>
                    <div className="flex items-baseline gap-1.5">
                      <AnimatedNumber
                        value={totalScore}
                        durationMs={1100}
                        playTicks={true}
                        className="font-mono text-4xl font-extrabold text-[#E5A93B] sm:text-5xl"
                      />
                      <span className="font-mono text-sm text-[#7E9286]">/ 25.000</span>
                    </div>
                  </div>
                </div>

                {/* 5-Round Breakdown Table */}
                <div className="overflow-hidden rounded-2xl bg-[#111B16] border border-[#213229]">
                  {completedRounds.map((r, idx) => (
                    <div
                      key={r.roundNumber}
                      className={`flex items-center justify-between gap-3 px-4 py-3 ${
                        idx > 0 ? "border-t border-[#1D2D25]" : ""
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#1B2B23] font-mono text-xs font-bold text-[#E5A93B]">
                          {r.roundNumber}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold text-[#F5F2EB]">
                            {r.actual.addressLabel || r.actual.province}
                          </div>
                          <div className="font-mono text-[11px] text-[#8DA296]">
                            Jarak: {r.distanceLabel}
                          </div>
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="font-mono text-sm font-bold text-[#E5A93B]">
                          {r.score.toLocaleString("id-ID")}
                        </div>
                        <div className="text-[10px] text-[#7D9185]">poin</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={goToLobby}
                    className="rounded-xl bg-[#16221C] px-4 py-3 text-xs font-bold text-[#C8D3CC] hover:bg-[#1E2E26] hover:text-[#F5F2EB] cursor-pointer"
                  >
                    Ubah Mode
                  </button>
                  <button
                    type="button"
                    onClick={handleShareScore}
                    className="flex items-center gap-2 rounded-xl bg-[#1A2921] px-4 py-3 text-xs font-bold text-[#E5A93B] hover:bg-[#23362C] cursor-pointer"
                  >
                    {copiedShare ? (
                      <>
                        <Check className="h-4 w-4 text-[#2F9E66]" />
                        <span className="text-[#2F9E66]">Tersalin!</span>
                      </>
                    ) : (
                      <>
                        <Share2 className="h-4 w-4" />
                        <span>Salin Hasil</span>
                      </>
                    )}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={startExpedition}
                  className="flex flex-1 sm:flex-initial sm:min-w-[240px] items-center justify-center gap-2.5 rounded-xl bg-[#D94B38] px-6 py-3.5 font-display text-sm font-bold tracking-wide text-[#F5F2EB] shadow-[0_10px_28px_rgba(217,75,56,0.34)] hover:bg-[#E55845] hover:-translate-y-0.5 active:translate-y-0 transition-all cursor-pointer"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>Main Lagi (Lokasi Baru)</span>
                </button>
              </div>
            </div>
          </motion.section>
        )}
      </AnimatePresence>
    </main>
  );
}
