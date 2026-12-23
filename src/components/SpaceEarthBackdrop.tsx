"use client";

import React, { useEffect, useRef } from "react";

interface Star {
  x: number;
  y: number;
  r: number;
  depth: number; // 0.2..1.0 parallax layer
  baseAlpha: number;
  phase: number;
  speed: number;
  tint: string;
}

interface DustParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  alpha: number;
  depth: number;
}

interface ShootingStar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  len: number;
  life: number;
}

/**
 * 2D HTML5 Canvas Space & Curved Earth Horizon Backdrop (NOT 3D).
 * Features deep layered cosmic gradients (never flat black), 3-layer mouse parallax starfield,
 * floating cosmic dust particles, shooting stars, and a glowing Earth curvature below with
 * electric-blue ozone atmosphere halo & subtle golden Indonesian archipelago city lights.
 */
export default function SpaceEarthBackdrop() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let w = (canvas.width = window.innerWidth);
    let h = (canvas.height = window.innerHeight);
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

    const starTints = ["#FFFFFF", "#E0F2FE", "#BAE6FD", "#FEF3C7", "#C7D2FE"];
    const stars: Star[] = Array.from({ length: 185 }, () => {
      const depth = 0.2 + Math.random() * 0.85;
      return {
        x: Math.random(),
        y: Math.random() * 0.86,
        r: (0.45 + Math.random() * 1.45) * (0.6 + depth * 0.6),
        depth,
        baseAlpha: 0.28 + Math.random() * 0.65,
        phase: Math.random() * Math.PI * 2,
        speed: 0.8 + Math.random() * 2.2,
        tint: starTints[Math.floor(Math.random() * starTints.length)],
      };
    });

    const dust: DustParticle[] = Array.from({ length: 42 }, () => ({
      x: Math.random(),
      y: Math.random(),
      vx: (Math.random() - 0.5) * 0.00012,
      vy: -0.00008 - Math.random() * 0.00016,
      r: 1.2 + Math.random() * 2.4,
      alpha: 0.08 + Math.random() * 0.22,
      depth: 0.4 + Math.random() * 0.9,
    }));

    // Subtle city-light spark points arranged along stylized Nusantara islands on Earth's upper arc
    const cityClusters: Array<{ angle: number; distRatio: number; size: number; phase: number }> = [
      // Sumatera
      { angle: -0.34, distRatio: 0.945, size: 2.2, phase: 0.2 },
      { angle: -0.29, distRatio: 0.935, size: 1.8, phase: 1.1 },
      { angle: -0.24, distRatio: 0.922, size: 2.4, phase: 2.3 },
      // Jawa & Bali
      { angle: -0.17, distRatio: 0.915, size: 3.1, phase: 0.7 },
      { angle: -0.12, distRatio: 0.912, size: 2.8, phase: 1.8 },
      { angle: -0.06, distRatio: 0.915, size: 2.6, phase: 2.9 },
      { angle: 0.0, distRatio: 0.922, size: 2.1, phase: 0.5 },
      // Kalimantan
      { angle: -0.08, distRatio: 0.955, size: 1.9, phase: 1.5 },
      { angle: -0.01, distRatio: 0.952, size: 2.2, phase: 2.4 },
      // Sulawesi & Manado (bright beacon!)
      { angle: 0.07, distRatio: 0.94, size: 2.4, phase: 0.9 },
      { angle: 0.12, distRatio: 0.962, size: 3.0, phase: 0.1 },
      { angle: 0.16, distRatio: 0.954, size: 2.0, phase: 1.7 },
      // Maluku & Papua
      { angle: 0.23, distRatio: 0.942, size: 1.9, phase: 2.1 },
      { angle: 0.31, distRatio: 0.93, size: 2.1, phase: 0.4 },
    ];

    let shootingStar: ShootingStar | null = null;
    let nextMeteorAt = performance.now() + 2600;

    // Smooth mouse parallax target
    let targetPx = 0;
    let targetPy = 0;
    let px = 0;
    let py = 0;

    const onMouseMove = (e: MouseEvent) => {
      targetPx = (e.clientX / Math.max(1, w) - 0.5) * 2;
      targetPy = (e.clientY / Math.max(1, h) - 0.5) * 2;
    };

    window.addEventListener("resize", resize);
    window.addEventListener("mousemove", onMouseMove, { passive: true });

    let rafId = 0;
    const startMs = performance.now();

    const draw = (now: number) => {
      rafId = requestAnimationFrame(draw);
      const t = (now - startMs) * 0.001;

      px += (targetPx - px) * 0.045;
      py += (targetPy - py) * 0.045;

      // 1. Rich Multi-Layered Deep Space Sky (NOT flat black!)
      const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
      skyGrad.addColorStop(0, "#030714");
      skyGrad.addColorStop(0.42, "#071126");
      skyGrad.addColorStop(0.76, "#0B1E3D");
      skyGrad.addColorStop(1, "#0D2B52");
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, h);

      // 2. Soft Cosmic Nebula Depth Clouds (subtle indigo & cyan depth, shifts with parallax)
      const neb1 = ctx.createRadialGradient(
        w * 0.22 - px * 22,
        h * 0.24 - py * 14,
        10,
        w * 0.22 - px * 22,
        h * 0.24 - py * 14,
        Math.max(w, h) * 0.46
      );
      neb1.addColorStop(0, "rgba(37, 99, 235, 0.16)");
      neb1.addColorStop(0.5, "rgba(14, 165, 233, 0.06)");
      neb1.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = neb1;
      ctx.fillRect(0, 0, w, h);

      const neb2 = ctx.createRadialGradient(
        w * 0.78 - px * 30,
        h * 0.32 - py * 18,
        10,
        w * 0.78 - px * 30,
        h * 0.32 - py * 18,
        Math.max(w, h) * 0.42
      );
      neb2.addColorStop(0, "rgba(56, 189, 248, 0.14)");
      neb2.addColorStop(0.55, "rgba(99, 102, 241, 0.06)");
      neb2.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = neb2;
      ctx.fillRect(0, 0, w, h);

      // 3. Three-Layer Parallax Twinkling Starfield
      for (const s of stars) {
        const sx = ((s.x * w - px * 26 * s.depth) % w + w) % w;
        const sy = s.y * h - py * 16 * s.depth;
        const twinkle = 0.65 + 0.35 * Math.sin(t * s.speed + s.phase);
        ctx.globalAlpha = s.baseAlpha * twinkle;
        ctx.fillStyle = s.tint;
        ctx.beginPath();
        ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // 4. Occasional Subtle Shooting Star
      if (!shootingStar && now > nextMeteorAt) {
        shootingStar = {
          x: w * (0.15 + Math.random() * 0.7),
          y: h * (0.06 + Math.random() * 0.25),
          vx: 11 + Math.random() * 6,
          vy: 4 + Math.random() * 3.5,
          len: 85 + Math.random() * 55,
          life: 1,
        };
        nextMeteorAt = now + 4800 + Math.random() * 5500;
      }
      if (shootingStar) {
        const ms = shootingStar;
        ms.x += ms.vx;
        ms.y += ms.vy;
        ms.life -= 0.024;
        if (ms.life > 0) {
          const tailX = ms.x - (ms.vx / 14) * ms.len;
          const tailY = ms.y - (ms.vy / 14) * ms.len;
          const mg = ctx.createLinearGradient(ms.x, ms.y, tailX, tailY);
          mg.addColorStop(0, `rgba(224, 242, 254, ${ms.life * 0.9})`);
          mg.addColorStop(1, "rgba(56, 189, 248, 0)");
          ctx.strokeStyle = mg;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(ms.x, ms.y);
          ctx.lineTo(tailX, tailY);
          ctx.stroke();
        } else {
          shootingStar = null;
        }
      }

      // 5. Floating Orbital Dust Motes
      for (const p of dust) {
        p.x = (p.x + p.vx + 1) % 1;
        p.y = (p.y + p.vy + 1) % 1;
        const dx = p.x * w - px * 40 * p.depth;
        const dy = p.y * h - py * 24 * p.depth;
        ctx.fillStyle = `rgba(125, 211, 252, ${p.alpha})`;
        ctx.beginPath();
        ctx.arc(dx, dy, p.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // 6. CURVED EARTH BELOW WITH RADIANT BLUE OZONE ATMOSPHERE
      const earthRadius = Math.max(w * 1.18, h * 1.45);
      const earthCx = w * 0.52 - px * 18;
      const earthCy = h + earthRadius - Math.min(h * 0.25, 225) - py * 10;

      // Outer Electric-Blue Ozone Atmospheric Bloom Halo
      const outerHalo = ctx.createRadialGradient(
        earthCx,
        earthCy,
        earthRadius * 0.96,
        earthCx,
        earthCy,
        earthRadius + 150
      );
      outerHalo.addColorStop(0, "rgba(56, 189, 248, 0.72)");
      outerHalo.addColorStop(0.24, "rgba(14, 165, 233, 0.36)");
      outerHalo.addColorStop(0.58, "rgba(29, 78, 216, 0.14)");
      outerHalo.addColorStop(1, "rgba(3, 7, 20, 0)");
      ctx.fillStyle = outerHalo;
      ctx.beginPath();
      ctx.arc(earthCx, earthCy, earthRadius + 150, Math.PI * 1.05, Math.PI * 1.95);
      ctx.fill();

      // Earth Sphere Body (clipped for continents, ocean depth & clouds)
      ctx.save();
      ctx.beginPath();
      ctx.arc(earthCx, earthCy, earthRadius, 0, Math.PI * 2);
      ctx.clip();

      const oceanGrad = ctx.createRadialGradient(
        earthCx,
        earthCy - earthRadius * 0.92,
        earthRadius * 0.05,
        earthCx,
        earthCy,
        earthRadius * 1.05
      );
      oceanGrad.addColorStop(0, "#124E89");
      oceanGrad.addColorStop(0.28, "#0A2A54");
      oceanGrad.addColorStop(0.65, "#061733");
      oceanGrad.addColorStop(1, "#030B1A");
      ctx.fillStyle = oceanGrad;
      ctx.fillRect(0, h * 0.55, w, h * 0.5);

      // Subtle Stylized Archipelago Landmass Silhouettes drifting gently
      const drift = Math.sin(t * 0.08) * 0.015;
      ctx.fillStyle = "rgba(16, 185, 129, 0.14)";
      const landBlobs = [
        { a: -0.3 + drift, r: 0.94, rx: 78, ry: 22, rot: 0.25 },
        { a: -0.11 + drift, r: 0.916, rx: 95, ry: 17, rot: 0.04 },
        { a: -0.02 + drift, r: 0.955, rx: 64, ry: 34, rot: -0.1 },
        { a: 0.11 + drift, r: 0.95, rx: 48, ry: 28, rot: 0.3 },
        { a: 0.27 + drift, r: 0.935, rx: 86, ry: 26, rot: -0.15 },
      ];
      for (const b of landBlobs) {
        const lx = earthCx + Math.sin(b.a) * (earthRadius * b.r);
        const ly = earthCy - Math.cos(b.a) * (earthRadius * b.r);
        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(b.a + b.rot);
        ctx.beginPath();
        ctx.ellipse(0, 0, b.rx, b.ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Drifting Wispy Atmospheric Cloud Bands
      ctx.strokeStyle = "rgba(224, 242, 254, 0.11)";
      ctx.lineWidth = 14;
      ctx.lineCap = "round";
      for (let i = 0; i < 4; i++) {
        const ca = -0.32 + i * 0.22 + Math.sin(t * 0.12 + i) * 0.03;
        ctx.beginPath();
        ctx.arc(
          earthCx,
          earthCy,
          earthRadius * (0.968 - i * 0.014),
          -Math.PI / 2 + ca - 0.12,
          -Math.PI / 2 + ca + 0.12
        );
        ctx.stroke();
      }

      // Warm Golden Archipelago City Lights Sparkle
      for (const c of cityClusters) {
        const a = c.angle + drift;
        const cx = earthCx + Math.sin(a) * (earthRadius * c.distRatio);
        const cy = earthCy - Math.cos(a) * (earthRadius * c.distRatio);
        const pulse = 0.65 + 0.35 * Math.sin(t * 2.1 + c.phase);

        const cg = ctx.createRadialGradient(cx, cy, 0, cx, cy, c.size * 7);
        cg.addColorStop(0, `rgba(253, 224, 71, ${0.8 * pulse})`);
        cg.addColorStop(0.4, `rgba(251, 146, 60, ${0.28 * pulse})`);
        cg.addColorStop(1, "rgba(251, 146, 60, 0)");
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(cx, cy, c.size * 7, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = `rgba(255, 251, 235, ${0.95 * pulse})`;
        ctx.beginPath();
        ctx.arc(cx, cy, c.size * 0.75, 0, Math.PI * 2);
        ctx.fill();
      }

      // Inner bright blue ozone Fresnel limb shadow
      const innerLimb = ctx.createRadialGradient(
        earthCx,
        earthCy,
        earthRadius - 56,
        earthCx,
        earthCy,
        earthRadius
      );
      innerLimb.addColorStop(0, "rgba(56, 189, 248, 0)");
      innerLimb.addColorStop(0.65, "rgba(56, 189, 248, 0.26)");
      innerLimb.addColorStop(1, "rgba(186, 230, 253, 0.92)");
      ctx.fillStyle = innerLimb;
      ctx.beginPath();
      ctx.arc(earthCx, earthCy, earthRadius, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      // Razor-crisp bright ozone atmosphere rim stroke
      ctx.save();
      ctx.shadowColor = "#38BDF8";
      ctx.shadowBlur = 22;
      ctx.strokeStyle = "rgba(186, 230, 253, 0.9)";
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(earthCx, earthCy, earthRadius, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
      ctx.restore();
    };

    rafId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("mousemove", onMouseMove);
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
