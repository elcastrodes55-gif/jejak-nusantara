"use client";

import React from "react";

interface CompassBarProps {
  headingDeg: number;
}

const CARDINALS: Record<number, { label: string; isNorth?: boolean; major?: boolean }> = {
  0: { label: "U", isNorth: true, major: true },
  45: { label: "TL" },
  90: { label: "T", major: true },
  135: { label: "TG" },
  180: { label: "S", major: true },
  225: { label: "BD" },
  270: { label: "B", major: true },
  315: { label: "BL" },
};

const PX_PER_DEG = 2.4;

export default function CompassBar({ headingDeg }: CompassBarProps) {
  const norm = ((headingDeg % 360) + 360) % 360;
  const ticks: number[] = [];
  for (let d = -180; d <= 540; d += 15) {
    ticks.push(d);
  }

  return (
    <div className="pointer-events-none flex flex-col items-center select-none">
      <div className="rounded-full border-2 border-[#0E2A3B]/80 bg-[#0E2A3B]/78 px-2 py-0.5 shadow-[0_4px_14px_rgba(14,42,59,0.45)]">
        <div
          className="relative h-7 w-[196px] sm:w-[250px] overflow-hidden"
          style={{
            maskImage:
              "linear-gradient(90deg, transparent 0%, black 16%, black 84%, transparent 100%)",
            WebkitMaskImage:
              "linear-gradient(90deg, transparent 0%, black 16%, black 84%, transparent 100%)",
          }}
        >
          {/* Center coral-gold pointer */}
          <div className="absolute left-1/2 top-0 z-20 h-2 w-[3px] -translate-x-1/2 rounded-b bg-[#FFB800]" />

          {/* Sliding degree ticks */}
          <div
            className="absolute left-1/2 top-0 h-full will-change-transform"
            style={{
              transform: `translate3d(${-(norm * PX_PER_DEG).toFixed(1)}px, 0, 0)`,
            }}
          >
            {ticks.map((deg) => {
              const mod = ((deg % 360) + 360) % 360;
              const cardinal = CARDINALS[mod];
              return (
                <div
                  key={deg}
                  className="absolute top-0 flex h-full -translate-x-1/2 flex-col items-center justify-center"
                  style={{ left: `${deg * PX_PER_DEG}px` }}
                >
                  {cardinal ? (
                    <span
                      className={`font-mono font-extrabold tracking-wider ${
                        cardinal.isNorth
                          ? "text-[13px] text-[#FF5A36]"
                          : cardinal.major
                          ? "text-[12px] text-[#FAF6EE]"
                          : "text-[10px] text-[#7DD3FC]"
                      }`}
                    >
                      {cardinal.label}
                    </span>
                  ) : (
                    <span className="h-2 w-[1.5px] rounded-full bg-white/40" />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <span className="mt-0.5 rounded-md bg-[#0E2A3B]/75 px-1.5 font-mono text-[10px] font-bold tracking-widest text-[#FFB800]">
        {String(Math.round(norm)).padStart(3, "0")}°
      </span>
    </div>
  );
}
