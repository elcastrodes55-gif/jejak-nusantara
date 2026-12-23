"use client";

import React, { useEffect, useRef } from "react";

/**
 * Distinct 2D HTML5 Canvas Backdrop for Multiplayer Lobby (Mabar & Duel).
 * Tactical Archipelago Control Room aesthetic: deep ocean-teal gradients,
 * slowly rotating compass radar arcs, pulsing Indonesian beacon coordinates,
 * and parallax floating telemetry motes — visually distinct from the Space+Earth Main Menu.
 */
export default function LobbyAtmosphereBackdrop() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let w = window.innerWidth;
    let h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const motes = Array.from({ length: 48 }, () => ({
      x: Math.random(),
      y: Math.random(),
      vx: (Math.random() - 0.5) * 0.00018,
      vy: (Math.random() - 0.5) * 0.00018,
      r: 1 + Math.random() * 2.2,
      color: Math.random() > 0.35 ? "rgba(45, 212, 191, 0.25)" : "rgba(251, 191, 36, 0.26)",
    }));

    const beacons = [
      { x: 0.16, y: 0.36, label: "MEDAN" },
      { x: 0.31, y: 0.68, label: "JAKARTA" },
      { x: 0.52, y: 0.45, label: "BALIKPAPAN" },
      { x: 0.72, y: 0.32, label: "MANADO" },
      { x: 0.64, y: 0.66, label: "MAKASSAR" },
      { x: 0.86, y: 0.58, label: "TERNATE" },
    ];

    let targetPx = 0;
    let targetPy = 0;
    let px = 0;
    let py = 0;
    const onMove = (e: MouseEvent) => {
      targetPx = (e.clientX / Math.max(1, w) - 0.5) * 2;
      targetPy = (e.clientY / Math.max(1, h) - 0.5) * 2;
    };

    window.addEventListener("resize", resize);
    window.addEventListener("mousemove", onMove, { passive: true });

    let rafId = 0;
    const t0 = performance.now();

    const render = (now: number) => {
      rafId = requestAnimationFrame(render);
      const t = (now - t0) * 0.001;
      px += (targetPx - px) * 0.05;
      py += (targetPy - py) * 0.05;

      // Rich deep teal-emerald tactical deck gradient
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, "#051923");
      bg.addColorStop(0.5, "#08293A");
      bg.addColorStop(1, "#0B3B49");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Subtle warm amber & teal ambient glow pools
      const g1 = ctx.createRadialGradient(
        w * 0.82 - px * 25,
        h * 0.2 - py * 15,
        10,
        w * 0.82 - px * 25,
        h * 0.2 - py * 15,
        w * 0.55
      );
      g1.addColorStop(0, "rgba(245, 158, 11, 0.14)");
      g1.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = g1;
      ctx.fillRect(0, 0, w, h);

      const g2 = ctx.createRadialGradient(
        w * 0.18 - px * 20,
        h * 0.82 - py * 15,
        10,
        w * 0.18 - px * 20,
        h * 0.82 - py * 15,
        w * 0.5
      );
      g2.addColorStop(0, "rgba(20, 184, 166, 0.16)");
      g2.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = g2;
      ctx.fillRect(0, 0, w, h);

      // Cartographic coordinate grid with gentle parallax
      const step = 64;
      const offX = ((-px * 16) % step + step) % step;
      const offY = ((-py * 16) % step + step) % step;
      ctx.strokeStyle = "rgba(148, 226, 213, 0.055)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = offX; x < w; x += step) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
      }
      for (let y = offY; y < h; y += step) {
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
      }
      ctx.stroke();

      // Slowly rotating compass radar rings centered softly
      const cx = w * 0.5 - px * 14;
      const cy = h * 0.52 - py * 10;
      const maxR = Math.min(w, h) * 0.44;
      ctx.save();
      ctx.translate(cx, cy);
      for (let i = 1; i <= 3; i++) {
        ctx.strokeStyle = `rgba(45, 212, 191, ${0.09 - i * 0.02})`;
        ctx.setLineDash(i === 2 ? [6, 10] : []);
        ctx.beginPath();
        ctx.arc(0, 0, (maxR / 3) * i, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // Soft radar sweep wedge
      const sweep = t * 0.35;
      ctx.rotate(sweep);
      const wedge = ctx.createLinearGradient(0, 0, maxR, 0);
      wedge.addColorStop(0, "rgba(45, 212, 191, 0.14)");
      wedge.addColorStop(1, "rgba(45, 212, 191, 0)");
      ctx.fillStyle = wedge;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, maxR, -0.22, 0.04);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Geodesic links + pulsing Nusantara beacons
      ctx.strokeStyle = "rgba(56, 189, 248, 0.12)";
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      beacons.forEach((b, i) => {
        const bx = b.x * w - px * 22;
        const by = b.y * h - py * 16;
        if (i === 0) ctx.moveTo(bx, by);
        else ctx.lineTo(bx, by);
      });
      ctx.stroke();
      ctx.setLineDash([]);

      beacons.forEach((b, i) => {
        const bx = b.x * w - px * 22;
        const by = b.y * h - py * 16;
        const pulse = (t * 0.7 + i * 0.4) % 1;
        ctx.strokeStyle = `rgba(251, 191, 36, ${(1 - pulse) * 0.35})`;
        ctx.beginPath();
        ctx.arc(bx, by, 4 + pulse * 18, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = "rgba(251, 191, 36, 0.7)";
        ctx.beginPath();
        ctx.arc(bx, by, 2.5, 0, Math.PI * 2);
        ctx.fill();
      });

      // Floating telemetry particles
      for (const m of motes) {
        m.x = (m.x + m.vx + 1) % 1;
        m.y = (m.y + m.vy + 1) % 1;
        ctx.fillStyle = m.color;
        ctx.beginPath();
        ctx.arc(m.x * w - px * 30, m.y * h - py * 20, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    rafId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("mousemove", onMove);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 h-full w-full"
    />
  );
}
