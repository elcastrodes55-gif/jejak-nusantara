"use client";

import React from "react";

interface CompassBarProps {
  headingDeg: number; // 0..360 clockwise from True North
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

const PX_PER_DEG = 2.6;

function getDirectionLabel(deg: number): string {
  const dirs = ["U", "TL", "T", "TG", "S", "BD", "B", "BL"];
  return dirs[Math.round(deg / 45) % 8];
}

export default function CompassBar({ headingDeg }: CompassBarProps) {
  const norm = ((headingDeg % 360) + 360) % 360;
  // Render ticks across [-180..+540] so wrapping around 0°/360° is 100% seamless
  const ticks: number[] = [];
  for (let d = -180; d <= 540; d += 15) {
    ticks.push(d);
  }

  return (
    <div className="pointer-events-none flex flex-col items-center select-none">
      <div className="relative h-10 w-[230px] sm:w-[300px] overflow-hidden rounded-xl bg-[#0E1512]/90 shadow-[0_6px_22px_rgba(0,0,0,0.45)] border-b-2 border-[#E5A93B]/35">
        {/* Soft horizontal edge masks */}
        <div
          className="pointer-events-none absolute inset-y-0 left-0 z-10 w-10"
          style={{
            background: "linear-gradient(90deg, rgba(14,21,18,0.98) 0%, rgba(14,21,18,0) 100%)",
          }}
        />
        <div
          className="pointer-events-none absolute inset-y-0 right-0 z-10 w-10"
          style={{
            background: "linear-gradient(270deg, rgba(14,21,18,0.98) 0%, rgba(14,21,18,0) 100%)",
          }}
        />

        {/* Center indicator notch */}
        <div className="absolute left-1/2 top-0 z-20 h-2 w-0.5 -translate-x-1/2 bg-[#E5A93B]" />
        <div className="absolute left-1/2 bottom-0 z-20 h-1.5 w-1.5 -translate-x-1/2 rotate-45 bg-[#E5A93B]" />

        {/* Sliding degree strip */}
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
                    className={`font-mono text-xs font-bold tracking-wider ${
                      cardinal.isNorth
                        ? "text-[#D94B38] text-[13px]"
                        : cardinal.major
                        ? "text-[#F5F2EB]"
                        : "text-[#8EA196] text-[10px]"
                    }`}
                  >
                    {cardinal.label}
                  </span>
                ) : (
                  <span className="h-2 w-[1.5px] rounded-full bg-[#4A5E53]" />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Crisp tabular degree pill */}
      <div className="mt-1 rounded-md bg-[#0E1512]/88 px-2 py-0.5 font-mono text-[10px] font-medium tracking-wider text-[#C7D3CC] shadow">
        {String(Math.round(norm)).padStart(3, "0")}° {getDirectionLabel(norm)}
      </div>
    </div>
  );
}
