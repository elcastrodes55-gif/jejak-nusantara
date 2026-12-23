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
      {/* Sleek frameless AAA/Steam compass strip with gradient mask */}
      <div
        className="relative h-8 w-[210px] sm:w-[270px] overflow-hidden"
        style={{
          maskImage:
            "linear-gradient(90deg, transparent 0%, black 18%, black 82%, transparent 100%)",
          WebkitMaskImage:
            "linear-gradient(90deg, transparent 0%, black 18%, black 82%, transparent 100%)",
        }}
      >
        {/* Center pointer chevron */}
        <div className="absolute left-1/2 top-0 z-20 h-1.5 w-[2px] -translate-x-1/2 bg-[#E5483B]" />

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
                    className={`font-mono font-bold tracking-wider drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)] ${
                      cardinal.isNorth
                        ? "text-[13px] text-[#E5483B]"
                        : cardinal.major
                        ? "text-[12px] text-white"
                        : "text-[10px] text-white/70"
                    }`}
                  >
                    {cardinal.label}
                  </span>
                ) : (
                  <span className="h-2 w-[1.5px] rounded-full bg-white/45 shadow-sm" />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Subtle numeric degree */}
      <span className="mt-[-2px] font-mono text-[10px] font-semibold tracking-widest text-white/80 drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]">
        {String(Math.round(norm)).padStart(3, "0")}°
      </span>
    </div>
  );
}
