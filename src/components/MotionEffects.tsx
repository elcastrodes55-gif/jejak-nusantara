"use client";

import React, { useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Swords, Flame, Sparkles, Compass } from "lucide-react";
import Avatar3DStage from "./Avatar3DStage";
import { AvatarConfig } from "@/lib/avatar";

// ==================== 1. 60FPS CANVAS CONFETTI BURST ====================
export function ConfettiBurst({ active }: { active: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const palette = ["#FF5A36", "#FFB800", "#0EA5A4", "#10B981", "#FAF6EE", "#38BDF8"];
    const pieces = Array.from({ length: 84 }, () => {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.45;
      const speed = 7 + Math.random() * 11;
      return {
        x: canvas.width * (0.25 + Math.random() * 0.5),
        y: canvas.height * 0.52,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 3,
        w: 7 + Math.random() * 7,
        h: 4 + Math.random() * 5,
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.25,
        color: palette[Math.floor(Math.random() * palette.length)],
        life: 1,
      };
    });

    let raf = 0;
    const tick = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      let alive = 0;
      for (const p of pieces) {
        p.vy += 0.28;
        p.vx *= 0.99;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vr;
        p.life -= 0.0085;
        if (p.life <= 0 || p.y > canvas.height + 30) continue;
        alive++;
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      if (alive > 0) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active]);

  if (!active) return null;
  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none fixed inset-0 z-[70] h-full w-full"
    />
  );
}

// ==================== 2. KINETIC ROUND INTRO BROADCAST STINGER ====================
interface RoundStingerProps {
  visible: boolean;
  roundNumber: number;
  totalRounds: number;
  mapName: string;
  subtitle?: string;
  multiplier?: number;
}

export function RoundStingerOverlay({
  visible,
  roundNumber,
  totalRounds,
  mapName,
  subtitle,
  multiplier = 1,
}: RoundStingerProps) {
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key={`stinger-${roundNumber}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="pointer-events-none fixed inset-0 z-[65] flex items-center justify-center overflow-hidden"
        >
          {/* Diagonal sweeping tropical motion stripes */}
          <motion.div
            initial={{ x: "-115%", skewX: -14 }}
            animate={{ x: "0%", skewX: -14 }}
            exit={{ x: "115%", skewX: -14 }}
            transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-x-[-15%] h-40 bg-[#0E2A3B]/95 border-y-4 border-[#FFB800] shadow-[0_18px_50px_rgba(14,42,59,0.55)]"
          />
          <motion.div
            initial={{ x: "115%", skewX: -14 }}
            animate={{ x: "0%", skewX: -14 }}
            exit={{ x: "-115%", skewX: -14 }}
            transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-x-[-15%] h-2.5 -translate-y-[84px] bg-[#FF5A36]"
          />

          {/* Central kinetic typography */}
          <motion.div
            initial={{ scale: 0.72, opacity: 0, y: 12 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 1.12, opacity: 0, y: -12 }}
            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 flex flex-col items-center text-center px-6"
          >
            <div className="mb-1.5 flex items-center gap-2 rounded-full bg-[#FFB800] px-3.5 py-0.5 text-[11px] font-extrabold uppercase tracking-[0.2em] text-[#0E2A3B]">
              <Compass className="h-3.5 w-3.5" />
              <span>{mapName}</span>
              {multiplier > 1 && (
                <span className="ml-1 rounded bg-[#FF5A36] px-1.5 py-0.2 text-white">
                  {multiplier}x DMG
                </span>
              )}
            </div>
            <div className="font-display text-4xl sm:text-5xl font-black tracking-tight text-[#FAF6EE] drop-shadow-[0_4px_0_rgba(0,0,0,0.35)]">
              RONDE {roundNumber}
              <span className="text-[#FFB800]"> / {totalRounds}</span>
            </div>
            {subtitle && (
              <div className="mt-1 text-xs font-semibold uppercase tracking-[0.22em] text-[#7DD3FC]">
                {subtitle}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ==================== 3. DUEL 1v1 ANIMATED VS CONFRONTATION SCREEN ====================
export interface DuelFighterInfo {
  username: string;
  avatar: AvatarConfig;
  hp: number;
  duelRating?: number;
}

export function DuelVsIntroOverlay({
  visible,
  left,
  right,
  mapName,
}: {
  visible: boolean;
  left: DuelFighterInfo;
  right: DuelFighterInfo;
  mapName: string;
}) {
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[68] flex items-center justify-center overflow-hidden bg-[#0E2A3B]"
        >
          {/* Split vibrant diagonal halves */}
          <motion.div
            initial={{ x: "-100%" }}
            animate={{ x: "0%" }}
            transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-y-0 left-0 w-1/2 bg-gradient-to-br from-[#0EA5A4] to-[#0E2A3B]"
          />
          <motion.div
            initial={{ x: "100%" }}
            animate={{ x: "0%" }}
            transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-y-0 right-0 w-1/2 bg-gradient-to-bl from-[#FF5A36] to-[#7C2D12]"
          />

          <div className="relative z-10 grid w-full max-w-4xl grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-center gap-4 px-6">
            {/* Left Fighter */}
            <motion.div
              initial={{ x: -70, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              transition={{ delay: 0.12, type: "spring", stiffness: 200, damping: 18 }}
              className="flex flex-col items-center text-center"
            >
              <Avatar3DStage
                config={left.avatar}
                animation="battle"
                interactive={false}
                className="h-44 w-44 sm:h-60 sm:w-60"
              />
              <div className="mt-2 rounded-xl bg-[#FAF6EE] border-2 border-[#0E2A3B] px-4 py-1.5 shadow-[0_4px_0_#0E2A3B]">
                <div className="font-display text-lg font-black text-[#0E2A3B]">{left.username}</div>
                <div className="font-mono text-[11px] font-bold text-[#0EA5A4]">
                  {left.hp.toLocaleString("id-ID")} HP · Rating {left.duelRating || 1000}
                </div>
              </div>
            </motion.div>

            {/* Center VS Emblem */}
            <motion.div
              initial={{ scale: 2.2, rotate: -18, opacity: 0 }}
              animate={{ scale: 1, rotate: 0, opacity: 1 }}
              transition={{ delay: 0.25, type: "spring", stiffness: 260, damping: 16 }}
              className="flex flex-col items-center gap-2"
            >
              <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-[#FFB800] border-4 border-[#0E2A3B] shadow-[0_6px_0_#0E2A3B] rotate-3">
                <Swords className="h-10 w-10 text-[#0E2A3B]" strokeWidth={2.5} />
              </div>
              <div className="rounded-full bg-[#0E2A3B] px-3 py-1 font-mono text-[11px] font-bold uppercase tracking-widest text-[#FFB800]">
                DUEL · {mapName}
              </div>
            </motion.div>

            {/* Right Fighter */}
            <motion.div
              initial={{ x: 70, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              transition={{ delay: 0.12, type: "spring", stiffness: 200, damping: 18 }}
              className="flex flex-col items-center text-center"
            >
              <Avatar3DStage
                config={right.avatar}
                animation="battle"
                interactive={false}
                className="h-44 w-44 sm:h-60 sm:w-60"
              />
              <div className="mt-2 rounded-xl bg-[#FAF6EE] border-2 border-[#0E2A3B] px-4 py-1.5 shadow-[0_4px_0_#0E2A3B]">
                <div className="font-display text-lg font-black text-[#0E2A3B]">{right.username}</div>
                <div className="font-mono text-[11px] font-bold text-[#FF5A36]">
                  {right.hp.toLocaleString("id-ID")} HP · Rating {right.duelRating || 1000}
                </div>
              </div>
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ==================== 4. SPRING ACCURACY STAMP BADGE ====================
export function ScoreStampBadge({
  label,
  tier,
}: {
  label: string;
  tier: "perfect" | "great" | "good" | "fair" | "far";
}) {
  const styles: Record<string, string> = {
    perfect: "bg-[#FFB800] text-[#0E2A3B] border-[#0E2A3B]",
    great: "bg-[#10B981] text-white border-[#0E2A3B]",
    good: "bg-[#0EA5A4] text-white border-[#0E2A3B]",
    fair: "bg-[#F59E0B] text-[#0E2A3B] border-[#0E2A3B]",
    far: "bg-[#FF5A36] text-white border-[#0E2A3B]",
  };

  return (
    <motion.div
      initial={{ scale: 2.1, rotate: -14, opacity: 0 }}
      animate={{ scale: 1, rotate: -3, opacity: 1 }}
      transition={{ delay: 0.18, type: "spring", stiffness: 320, damping: 18 }}
      className={`inline-flex items-center gap-1.5 rounded-xl border-2 px-3 py-1 font-display text-xs font-black uppercase tracking-wider shadow-[0_3px_0_#0E2A3B] ${styles[tier]}`}
    >
      {tier === "perfect" ? (
        <Sparkles className="h-3.5 w-3.5" />
      ) : tier === "great" ? (
        <Flame className="h-3.5 w-3.5" />
      ) : null}
      <span>{label}</span>
    </motion.div>
  );
}
