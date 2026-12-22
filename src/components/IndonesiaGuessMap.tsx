"use client";

import React, { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import {
  Map as MapIcon,
  Maximize2,
  Minimize2,
  Pin,
  PinOff,
  Layers,
  RotateCcw,
  X,
  Check,
  Navigation,
} from "lucide-react";

export interface GuessCoord {
  lat: number;
  lng: number;
}

interface IndonesiaGuessMapProps {
  guess: GuessCoord | null;
  onSelectGuess: (coord: GuessCoord) => void;
  onConfirmGuess: () => void;
  disabled?: boolean;
  submitting?: boolean;
  mobileOpen: boolean;
  onMobileOpenChange: (open: boolean) => void;
}

const INDONESIA_CENTER: [number, number] = [117.5, -2.4];
const INDONESIA_BOUNDS: [[number, number], [number, number]] = [
  [88.0, -16.0],
  [148.0, 11.5],
];

const VECTOR_STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";

const SATELLITE_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  sources: {
    "esri-sat": {
      type: "raster",
      tiles: [
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      ],
      tileSize: 256,
      attribution: "Esri, Maxar, Earthstar Geographics",
    },
    "carto-labels": {
      type: "raster",
      tiles: [
        "https://a.basemaps.cartocdn.com/rastertiles/voyager_only_labels/{z}/{x}/{y}@2x.png",
        "https://b.basemaps.cartocdn.com/rastertiles/voyager_only_labels/{z}/{x}/{y}@2x.png",
      ],
      tileSize: 256,
      attribution: "© OpenStreetMap contributors © CARTO",
    },
  },
  layers: [
    { id: "sat-base", type: "raster", source: "esri-sat" },
    { id: "sat-labels", type: "raster", source: "carto-labels" },
  ],
};

function createGuessPinElement(): HTMLDivElement {
  const wrap = document.createElement("div");
  wrap.className = "jn-pin-wrap";
  wrap.innerHTML = `
    <div class="jn-pin-pulse"></div>
    <svg width="34" height="44" viewBox="0 0 34 44" fill="none" xmlns="http://www.w3.org/2000/svg" class="jn-pin-svg">
      <ellipse cx="17" cy="40.5" rx="6" ry="2.5" fill="rgba(0,0,0,0.38)"/>
      <path d="M17 2C9.268 2 3 8.268 3 16C3 25.8 17 40 17 40C17 40 31 25.8 31 16C31 8.268 24.732 2 17 2Z" fill="#D94B38" stroke="#F5F2EB" stroke-width="2.6"/>
      <circle cx="17" cy="15.5" r="5.2" fill="#F5F2EB"/>
      <circle cx="17" cy="15.5" r="2.2" fill="#111916"/>
    </svg>
  `;
  return wrap;
}

export default function IndonesiaGuessMap({
  guess,
  onSelectGuess,
  onConfirmGuess,
  disabled = false,
  submitting = false,
  mobileOpen,
  onMobileOpenChange,
}: IndonesiaGuessMapProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markerRef = useRef<maplibregl.Marker | null>(null);
  const collapseTimerRef = useRef<number | null>(null);
  const onSelectGuessRef = useRef(onSelectGuess);
  const disabledRef = useRef(disabled);

  const [hovered, setHovered] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [largeSize, setLargeSize] = useState(false);
  const [mapMode, setMapMode] = useState<"street" | "satellite">("street");
  const [isDesktop, setIsDesktop] = useState(true);

  useEffect(() => {
    onSelectGuessRef.current = onSelectGuess;
  }, [onSelectGuess]);

  useEffect(() => {
    disabledRef.current = disabled;
  }, [disabled]);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  // Initialize MapLibre GL JS Indonesia map once
  useEffect(() => {
    const el = mapContainerRef.current;
    if (!el) return;

    const map = new maplibregl.Map({
      container: el,
      style: VECTOR_STYLE_URL,
      center: INDONESIA_CENTER,
      zoom: window.innerWidth < 768 ? 3.5 : 3.9,
      minZoom: 3.1,
      maxZoom: 18,
      maxBounds: INDONESIA_BOUNDS,
      attributionControl: false,
      pitchWithRotate: false,
      dragRotate: false,
    });

    map.addControl(
      new maplibregl.AttributionControl({ compact: true }),
      "bottom-left"
    );

    map.on("click", (e) => {
      if (disabledRef.current) return;
      onSelectGuessRef.current({ lat: e.lngLat.lat, lng: e.lngLat.lng });
    });

    map.getCanvas().style.cursor = "crosshair";
    mapRef.current = map;

    const ro = new ResizeObserver(() => {
      map.resize();
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      markerRef.current?.remove();
      markerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Switch between OpenFreeMap Street Vector and Satellite Hybrid
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.setStyle(mapMode === "street" ? VECTOR_STYLE_URL : SATELLITE_STYLE);
  }, [mapMode]);

  // Sync guess pin marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!guess) {
      markerRef.current?.remove();
      markerRef.current = null;
      return;
    }

    if (!markerRef.current) {
      const el = createGuessPinElement();
      markerRef.current = new maplibregl.Marker({
        element: el,
        anchor: "bottom",
      })
        .setLngLat([guess.lng, guess.lat])
        .addTo(map);
    } else {
      markerRef.current.setLngLat([guess.lng, guess.lat]);
      // Retrigger subtle bounce animation
      const el = markerRef.current.getElement();
      el.classList.remove("jn-pin-bounce");
      void el.offsetWidth;
      el.classList.add("jn-pin-bounce");
    }
  }, [guess]);

  // Resize map smoothly whenever mobile drawer opens or desktop size changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const t1 = window.setTimeout(() => map.resize(), 60);
    const t2 = window.setTimeout(() => map.resize(), 280);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [hovered, pinned, largeSize, mobileOpen, isDesktop]);

  const handleMouseEnter = () => {
    if (!isDesktop) return;
    if (collapseTimerRef.current) {
      window.clearTimeout(collapseTimerRef.current);
      collapseTimerRef.current = null;
    }
    setHovered(true);
  };

  const handleMouseLeave = () => {
    if (!isDesktop || pinned) return;
    collapseTimerRef.current = window.setTimeout(() => {
      setHovered(false);
    }, 420);
  };

  const resetIndonesiaView = () => {
    mapRef.current?.flyTo({
      center: INDONESIA_CENTER,
      zoom: isDesktop ? 4.0 : 3.5,
      duration: 600,
    });
  };

  const expandedDesktop = isDesktop && (hovered || pinned || largeSize);

  const desktopWidthClass = largeSize
    ? "md:w-[680px]"
    : expandedDesktop
    ? "md:w-[500px]"
    : "md:w-[310px]";

  const desktopHeightClass = largeSize
    ? "md:h-[460px]"
    : expandedDesktop
    ? "md:h-[345px]"
    : "md:h-[205px]";

  return (
    <>
      {/* Mobile floating open-map button when drawer is closed */}
      {!isDesktop && !mobileOpen && (
        <div className="fixed bottom-5 right-4 left-4 z-30 flex items-center justify-end gap-2.5 md:hidden pointer-events-none">
          {guess && (
            <button
              type="button"
              disabled={disabled || submitting}
              onClick={onConfirmGuess}
              className="pointer-events-auto flex-1 flex items-center justify-center gap-2 rounded-2xl bg-[#2F9E66] px-4 py-3.5 text-sm font-bold tracking-wide text-[#F5F2EB] shadow-[0_8px_24px_rgba(0,0,0,0.45)] active:scale-[0.98]"
            >
              <Check className="h-4 w-4" strokeWidth={2.8} />
              <span>{submitting ? "Memeriksa..." : "Kunci Tebakan"}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onMobileOpenChange(true)}
            className="pointer-events-auto flex items-center gap-2.5 rounded-2xl bg-[#121C18]/95 px-4 py-3.5 text-sm font-semibold text-[#F5F2EB] shadow-[0_8px_28px_rgba(0,0,0,0.5)] border-2 border-[#E5A93B]/60 active:scale-95"
          >
            <MapIcon className="h-4 w-4 text-[#E5A93B]" />
            <span>{guess ? "Ubah Pin" : "Peta Indonesia"}</span>
          </button>
        </div>
      )}

      {/* Persistent Map Container (Desktop corner widget / Mobile bottom sheet) */}
      <div
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        className={`fixed z-40 flex flex-col transition-all duration-300 ease-out ${
          isDesktop
            ? `bottom-5 right-5 ${desktopWidthClass}`
            : `inset-x-0 bottom-0 px-3 pb-3 pt-2 bg-[#0E1512]/96 rounded-t-3xl shadow-[0_-12px_40px_rgba(0,0,0,0.65)] ${
                mobileOpen
                  ? "translate-y-0 opacity-100 pointer-events-auto"
                  : "translate-y-[110%] opacity-0 pointer-events-none"
              }`
        }`}
      >
        {/* Mobile drawer handle + header */}
        {!isDesktop && (
          <div className="mb-2 flex items-center justify-between px-1">
            <div className="flex items-center gap-2">
              <Navigation className="h-4 w-4 text-[#E5A93B]" />
              <span className="text-sm font-bold text-[#F5F2EB]">
                Peta Tebakan Indonesia
              </span>
            </div>
            <button
              type="button"
              onClick={() => onMobileOpenChange(false)}
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#1E2B24] text-[#D9E2DC] active:scale-95"
              aria-label="Tutup peta"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Map Frame */}
        <div
          className={`relative w-full overflow-hidden rounded-2xl bg-[#15211C] shadow-[0_12px_36px_rgba(0,0,0,0.55)] border-2 ${
            guess ? "border-[#E5A93B]/80" : "border-[#2A3D34]"
          } transition-all duration-300 ${
            isDesktop ? desktopHeightClass : "h-[54dvh] min-h-[290px]"
          }`}
        >
          <div ref={mapContainerRef} className="h-full w-full" />

          {/* Top-left Map Controls */}
          <div className="absolute left-2.5 top-2.5 z-10 flex items-center gap-1.5">
            <button
              type="button"
              onClick={resetIndonesiaView}
              title="Reset tampilan seluruh Indonesia"
              className="flex h-8 items-center gap-1.5 rounded-lg bg-[#111916]/90 px-2.5 text-[11px] font-semibold text-[#F5F2EB] shadow-md hover:bg-[#1E2B24] active:scale-95"
            >
              <RotateCcw className="h-3.5 w-3.5 text-[#E5A93B]" />
              <span className="hidden sm:inline">Nusantara</span>
            </button>

            <button
              type="button"
              onClick={() => setMapMode((m) => (m === "street" ? "satellite" : "street"))}
              title="Ganti gaya peta (Jalan / Satelit)"
              className="flex h-8 items-center gap-1.5 rounded-lg bg-[#111916]/90 px-2.5 text-[11px] font-semibold text-[#F5F2EB] shadow-md hover:bg-[#1E2B24] active:scale-95"
            >
              <Layers className="h-3.5 w-3.5 text-[#E5A93B]" />
              <span>{mapMode === "street" ? "Satelit" : "Peta Jalan"}</span>
            </button>
          </div>

          {/* Top-right Desktop Size & Pin Controls */}
          {isDesktop && (
            <div className="absolute right-2.5 top-2.5 z-10 flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPinned((p) => !p)}
                title={pinned ? "Lepas kunci ukuran peta" : "Kunci ukuran peta"}
                className={`flex h-8 w-8 items-center justify-center rounded-lg shadow-md transition-colors ${
                  pinned
                    ? "bg-[#E5A93B] text-[#111916]"
                    : "bg-[#111916]/90 text-[#D9E2DC] hover:bg-[#1E2B24]"
                }`}
              >
                {pinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setLargeSize((l) => !l);
                  setPinned(true);
                }}
                title={largeSize ? "Kecilkan peta" : "Perbesar peta"}
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#111916]/90 text-[#D9E2DC] shadow-md hover:bg-[#1E2B24]"
              >
                {largeSize ? (
                  <Minimize2 className="h-3.5 w-3.5" />
                ) : (
                  <Maximize2 className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          )}

          {/* Subtle coordinate hint when pin placed */}
          {guess && (
            <div className="pointer-events-none absolute bottom-2 right-2 z-10 rounded-md bg-[#111916]/88 px-2 py-0.5 font-mono text-[10px] text-[#E5A93B] shadow">
              {guess.lat.toFixed(4)}, {guess.lng.toFixed(4)}
            </div>
          )}
        </div>

        {/* Confirm Guess CTA Bar */}
        <button
          type="button"
          disabled={!guess || disabled || submitting}
          onClick={onConfirmGuess}
          className={`mt-2.5 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold tracking-wide transition-all duration-150 shadow-[0_6px_18px_rgba(0,0,0,0.4)] ${
            guess && !disabled && !submitting
              ? "bg-[#2F9E66] text-[#F5F2EB] hover:bg-[#35B273] hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
              : "bg-[#1A2520]/92 text-[#7F9187] cursor-not-allowed"
          }`}
        >
          {submitting ? (
            <span>Memeriksa Tebakan...</span>
          ) : guess ? (
            <>
              <Check className="h-4 w-4" strokeWidth={2.8} />
              <span>Kunci Tebakan</span>
              {isDesktop && (
                <kbd className="ml-1 rounded bg-black/25 px-1.5 py-0.5 font-mono text-[10px] font-normal text-[#D9F3E5]">
                  Spasi
                </kbd>
              )}
            </>
          ) : (
            <span>Klik Peta Indonesia untuk Menaruh Pin</span>
          )}
        </button>
      </div>
    </>
  );
}
