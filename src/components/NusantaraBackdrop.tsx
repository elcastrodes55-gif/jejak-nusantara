"use client";

import React from "react";

/**
 * Hand-crafted topographic Indonesian archipelago cartography backdrop for the title screen.
 * Engraved contour lines, subtle graticule grid, and authentic island silhouettes (Sumatera to Papua).
 */
export default function NusantaraBackdrop() {
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden bg-[#0B120F]">
      {/* Subtle warm radial vignette */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 85% 75% at 68% 42%, rgba(34, 62, 49, 0.42) 0%, rgba(14, 23, 19, 0.85) 62%, rgba(9, 14, 12, 1) 100%)",
        }}
      />

      {/* Cartographic archipelago SVG */}
      <svg
        viewBox="0 0 1440 820"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 h-full w-full opacity-55"
        aria-hidden="true"
      >
        {/* Latitude / Longitude Graticule */}
        <g stroke="#294035" strokeWidth="0.7" opacity="0.45">
          {[140, 280, 420, 560, 700].map((y) => (
            <line key={`h-${y}`} x1="0" y1={y} x2="1440" y2={y} strokeDasharray={y === 420 ? "6 4" : undefined} />
          ))}
          {[160, 320, 480, 640, 800, 960, 1120, 1280].map((x) => (
            <line key={`v-${x}`} x1={x} y1="0" x2={x} y2="820" />
          ))}
        </g>

        {/* Equator Label */}
        <text
          x="1408"
          y="412"
          textAnchor="end"
          fill="#4A6B5A"
          fontSize="10"
          fontFamily="monospace"
          letterSpacing="2"
          opacity="0.7"
        >
          0°00&apos; KHATULISTIWA
        </text>

        {/* Stylized Authentic Indonesian Archipelago Silhouettes + Topographic Halo */}
        <g transform="translate(80, 120) scale(0.92)">
          {/* Sumatra */}
          <path
            d="M78,125 L112,155 L155,212 L198,278 L254,344 L318,392 L352,438 L342,462 L302,442 L252,398 L192,334 L138,266 L94,200 L66,148 Z"
            fill="#172A21"
            stroke="#3D6551"
            strokeWidth="1.6"
          />
          <path
            d="M58,116 L118,148 L164,206 L210,272 L268,338 L330,388 L368,440 L344,476 L296,452 L240,404 L180,340 L124,272 L82,202 L52,146 Z"
            fill="none"
            stroke="#294738"
            strokeWidth="1"
            strokeDasharray="4 4"
          />

          {/* Bangka & Belitung */}
          <ellipse cx="364" cy="396" rx="16" ry="10" transform="rotate(28 364 396)" fill="#172A21" stroke="#3D6551" strokeWidth="1.3" />
          <circle cx="402" cy="412" r="8" fill="#172A21" stroke="#3D6551" strokeWidth="1.2" />

          {/* Java */}
          <path
            d="M366,482 L438,494 L526,512 L612,516 L686,528 L718,546 L682,558 L596,548 L506,536 L422,522 L358,504 Z"
            fill="#192F24"
            stroke="#46735D"
            strokeWidth="1.7"
          />

          {/* Bali, Lombok, Sumbawa, Flores, Timor */}
          <path d="M728,544 L754,548 L750,564 L724,558 Z" fill="#192F24" stroke="#E5A93B" strokeWidth="1.3" opacity="0.85" />
          <path d="M764,550 L786,554 L782,568 L762,564 Z" fill="#172A21" stroke="#3D6551" strokeWidth="1.3" />
          <path d="M796,554 L848,556 L844,572 L794,568 Z" fill="#172A21" stroke="#3D6551" strokeWidth="1.3" />
          <path d="M862,554 L938,552 L932,568 L858,568 Z" fill="#172A21" stroke="#3D6551" strokeWidth="1.3" />
          <path d="M902,592 L958,584 L962,598 L906,608 Z" fill="#172A21" stroke="#3D6551" strokeWidth="1.3" />
          <path d="M968,582 L1038,556 L1042,574 L972,598 Z" fill="#172A21" stroke="#3D6551" strokeWidth="1.3" />

          {/* Kalimantan (Indonesian Borneo portion) */}
          <path
            d="M472,334 L514,274 L584,242 L658,236 L712,262 L732,312 L696,356 L688,412 L642,438 L576,422 L512,418 L476,386 Z"
            fill="#172A21"
            stroke="#3D6551"
            strokeWidth="1.6"
          />
          <path
            d="M458,332 L506,262 L584,228 L666,222 L724,254 L746,314 L708,364 L698,424 L644,452 L572,436 L502,430 L462,390 Z"
            fill="none"
            stroke="#294738"
            strokeWidth="1"
            strokeDasharray="4 4"
          />

          {/* Sulawesi */}
          <path
            d="M784,316 L838,284 L896,274 L908,292 L846,308 L818,342 L878,348 L874,366 L816,368 L838,428 L820,444 L792,404 L778,452 L758,448 L768,386 L764,344 Z"
            fill="#192F24"
            stroke="#46735D"
            strokeWidth="1.6"
          />

          {/* Halmahera & Seram (Maluku) */}
          <path d="M974,264 L1002,248 L1008,298 L986,328 L972,302 Z" fill="#172A21" stroke="#3D6551" strokeWidth="1.3" />
          <path d="M976,406 L1042,404 L1046,420 L980,424 Z" fill="#172A21" stroke="#3D6551" strokeWidth="1.3" />

          {/* Papua (Western New Guinea) */}
          <path
            d="M1076,342 L1132,324 L1158,354 L1196,352 L1278,368 L1312,388 L1316,502 L1272,494 L1224,468 L1176,426 L1128,408 L1088,386 Z"
            fill="#172A21"
            stroke="#3D6551"
            strokeWidth="1.6"
          />

          {/* Subtle archipelago navigation pins / pulses */}
          {[
            [95, 165],
            [236, 355],
            [408, 492],
            [564, 524],
            [740, 554],
            [624, 342],
            [784, 412],
            [882, 286],
          ].map(([cx, cy], idx) => (
            <g key={idx}>
              <circle cx={cx} cy={cy} r="3.2" fill="#E5A93B" opacity="0.85" />
              <circle cx={cx} cy={cy} r="9" fill="none" stroke="#E5A93B" strokeWidth="1" opacity="0.3" />
            </g>
          ))}
        </g>

        {/* Bottom-right Engraved Compass Rose */}
        <g transform="translate(1285, 675)" opacity="0.28">
          <circle cx="0" cy="0" r="72" fill="none" stroke="#E5A93B" strokeWidth="1" />
          <circle cx="0" cy="0" r="56" fill="none" stroke="#4A6B5A" strokeWidth="0.8" strokeDasharray="3 3" />
          <polygon points="0,-64 9,-12 0,0 -9,-12" fill="#D94B38" />
          <polygon points="0,64 9,12 0,0 -9,12" fill="#4A6B5A" />
          <polygon points="64,0 12,9 0,0 12,-9" fill="#E5A93B" />
          <polygon points="-64,0 -12,9 0,0 -12,-9" fill="#4A6B5A" />
          <text x="0" y="-79" textAnchor="middle" fill="#D94B38" fontSize="11" fontFamily="monospace" fontWeight="700">
            U
          </text>
          <text x="0" y="90" textAnchor="middle" fill="#7D9B8A" fontSize="10" fontFamily="monospace">
            S
          </text>
          <text x="84" y="4" textAnchor="middle" fill="#7D9B8A" fontSize="10" fontFamily="monospace">
            T
          </text>
          <text x="-84" y="4" textAnchor="middle" fill="#7D9B8A" fontSize="10" fontFamily="monospace">
            B
          </text>
        </g>
      </svg>
    </div>
  );
}
