"use client";

import React, { useEffect, useState, useRef } from "react";
import { audioEngine } from "@/lib/audio";

interface AnimatedNumberProps {
  value: number;
  durationMs?: number;
  playTicks?: boolean;
  className?: string;
  prefix?: string;
}

export default function AnimatedNumber({
  value,
  durationMs = 850,
  playTicks = false,
  className = "",
  prefix = "",
}: AnimatedNumberProps) {
  const [display, setDisplay] = useState(0);
  const lastTickRef = useRef(0);

  useEffect(() => {
    let rafId = 0;
    const start = performance.now();
    lastTickRef.current = 0;

    const step = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      // Cubic ease-out for crisp tactile deceleration
      const eased = 1 - Math.pow(1 - t, 3);
      const current = Math.round(value * eased);
      setDisplay(current);

      if (playTicks && value > 0 && now - lastTickRef.current > 75 && t < 0.96) {
        lastTickRef.current = now;
        audioEngine.playScoreTick(eased);
      }

      if (t < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        setDisplay(value);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [value, durationMs, playTicks]);

  return (
    <span className={`tabular-nums ${className}`}>
      {prefix}
      {display.toLocaleString("id-ID")}
    </span>
  );
}
