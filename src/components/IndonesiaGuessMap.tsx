"use client";

import React, { useEffect, useRef, useState } from "react";
import type LType from "leaflet";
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
} from "lucide-react";
import { MAP_DEFINITIONS, MapRegionId } from "@/lib/regions";

export interface GuessCoord {
  lat: number;
  lng: number;
}

interface IndonesiaGuessMapProps {
  mapId: MapRegionId;
  guess: GuessCoord | null;
  onSelectGuess: (coord: GuessCoord) => void;
  onConfirmGuess: () => void;
  disabled?: boolean;
  submitting?: boolean;
  mobileOpen: boolean;
  onMobileOpenChange: (open: boolean) => void;
}

const GUESS_PIN_HTML = `
  <div class="jn-pin-inner">
    <div class="jn-pin-pulse"></div>
    <svg width="30" height="40" viewBox="0 0 34 44" fill="none" xmlns="http://www.w3.org/2000/svg">
      <ellipse cx="17" cy="40.5" rx="5.5" ry="2.3" fill="rgba(0,0,0,0.36)"/>
      <path d="M17 2C9.268 2 3 8.268 3 16C3 25.8 17 40 17 40C17 40 31 25.8 31 16C31 8.268 24.732 2 17 2Z" fill="#E5483B" stroke="#FFFFFF" stroke-width="2.6"/>
      <circle cx="17" cy="15.5" r="5" fill="#FFFFFF"/>
      <circle cx="17" cy="15.5" r="2.1" fill="#0F1115"/>
    </svg>
  </div>
`;

export default function IndonesiaGuessMap({
  mapId,
  guess,
  onSelectGuess,
  onConfirmGuess,
  disabled = false,
  submitting = false,
  mobileOpen,
  onMobileOpenChange,
}: IndonesiaGuessMapProps) {
  const mapDef = MAP_DEFINITIONS[mapId] || MAP_DEFINITIONS.indonesia;
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const leafletRef = useRef<typeof LType | null>(null);
  const mapRef = useRef<LType.Map | null>(null);
  const markerRef = useRef<LType.Marker | null>(null);
  const layersRef = useRef<{
    googleRoad: LType.TileLayer;
    googleHybrid: LType.TileLayer;
  } | null>(null);

  const collapseTimerRef = useRef<number | null>(null);
  const onSelectGuessRef = useRef(onSelectGuess);
  const disabledRef = useRef(disabled);

  const [hovered, setHovered] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [largeSize, setLargeSize] = useState(false);
  const [mapMode, setMapMode] = useState<"road" | "satellite">("road");
  const [isDesktop, setIsDesktop] = useState(true);
  const [mapReady, setMapReady] = useState(false);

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

  // Initialize Leaflet with real Google Maps Road (Indonesian) & Satellite Hybrid tiles
  useEffect(() => {
    const el = mapContainerRef.current;
    if (!el) return;
    let disposed = false;
    let ro: ResizeObserver | null = null;

    (async () => {
      const L = (await import("leaflet")).default;
      if (disposed || !mapContainerRef.current) return;
      leafletRef.current = L;

      const baseZoom = Math.round(mapDef.mapZoom);
      const initZoom =
        window.innerWidth < 768 ? Math.max(4, baseZoom - 1) : baseZoom;

      const map = L.map(mapContainerRef.current, {
        center: mapDef.mapCenter,
        zoom: initZoom,
        zoomSnap: 1,
        zoomDelta: 1,
        minZoom: 4,
        maxZoom: 19,
        maxBounds: [
          [-16.0, 88.0],
          [12.0, 148.0],
        ],
        maxBoundsViscosity: 0.85,
        zoomControl: false,
        attributionControl: true,
      });

      map.attributionControl.setPrefix(false);

      // Authentic Google Maps tiles in Bahasa Indonesia (crisp @2x retina scale=2)
      const googleRoad = L.tileLayer(
        "https://mt{s}.google.com/vt/lyrs=m&hl=id&x={x}&y={y}&z={z}&scale=2",
        {
          subdomains: ["0", "1", "2", "3"],
          maxZoom: 20,
          attribution: "Google Maps",
        }
      );

      const googleHybrid = L.tileLayer(
        "https://mt{s}.google.com/vt/lyrs=y&hl=id&x={x}&y={y}&z={z}&scale=2",
        {
          subdomains: ["0", "1", "2", "3"],
          maxZoom: 20,
          attribution: "Google Maps Satellite",
        }
      );

      googleRoad.addTo(map);
      layersRef.current = { googleRoad, googleHybrid };

      map.on("click", (e: LType.LeafletMouseEvent) => {
        if (disabledRef.current) return;
        onSelectGuessRef.current({ lat: e.latlng.lat, lng: e.latlng.lng });
      });

      mapRef.current = map;
      setMapReady(true);

      ro = new ResizeObserver(() => {
        map.invalidateSize({ animate: false });
      });
      ro.observe(mapContainerRef.current);
    })();

    return () => {
      disposed = true;
      ro?.disconnect();
      markerRef.current?.remove();
      markerRef.current = null;
      mapRef.current?.remove();
      mapRef.current = null;
      layersRef.current = null;
      setMapReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Recenter smoothly whenever active map region changes (e.g., Indonesia <-> Khusus Manado)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const baseZoom = Math.round(mapDef.mapZoom);
    const z = isDesktop ? baseZoom : Math.max(4, baseZoom - 1);
    map.setView(mapDef.mapCenter, z, { animate: false });
  }, [mapId, mapReady, isDesktop, mapDef.mapCenter, mapDef.mapZoom]);

  // Switch between Google Maps Road and Google Satellite Hybrid
  useEffect(() => {
    const map = mapRef.current;
    const layers = layersRef.current;
    if (!map || !layers) return;

    if (mapMode === "road") {
      if (map.hasLayer(layers.googleHybrid)) map.removeLayer(layers.googleHybrid);
      if (!map.hasLayer(layers.googleRoad)) layers.googleRoad.addTo(map);
    } else {
      if (map.hasLayer(layers.googleRoad)) map.removeLayer(layers.googleRoad);
      if (!map.hasLayer(layers.googleHybrid)) layers.googleHybrid.addTo(map);
    }
  }, [mapMode, mapReady]);

  // Sync pixel-accurate vermilion guess pin
  useEffect(() => {
    const map = mapRef.current;
    const L = leafletRef.current;
    if (!map || !L) return;

    if (!guess) {
      markerRef.current?.remove();
      markerRef.current = null;
      return;
    }

    const icon = L.divIcon({
      className: "jn-leaflet-pin-icon",
      html: GUESS_PIN_HTML,
      iconSize: [30, 40],
      iconAnchor: [15, 37],
    });

    if (markerRef.current) {
      markerRef.current.setLatLng([guess.lat, guess.lng]);
      markerRef.current.setIcon(icon);
    } else {
      markerRef.current = L.marker([guess.lat, guess.lng], {
        icon,
        interactive: false,
      }).addTo(map);
    }
  }, [guess, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const t1 = window.setTimeout(() => map.invalidateSize({ animate: false, pan: false }), 60);
    const t2 = window.setTimeout(() => map.invalidateSize({ animate: false, pan: false }), 320);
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
    }, 340);
  };

  const resetRegionView = () => {
    const baseZoom = Math.round(mapDef.mapZoom);
    const z = isDesktop ? baseZoom : Math.max(4, baseZoom - 1);
    mapRef.current?.flyTo(mapDef.mapCenter, z, { duration: 0.45 });
  };

  const expandedDesktop = isDesktop && (hovered || pinned || largeSize);

  // Compact, unobtrusive GeoGuessr-pro proportions (small at rest, comfortable on hover)
  const desktopWidthClass = largeSize
    ? "md:w-[520px]"
    : expandedDesktop
    ? "md:w-[392px]"
    : "md:w-[244px]";

  const desktopHeightClass = largeSize
    ? "md:h-[360px]"
    : expandedDesktop
    ? "md:h-[268px]"
    : "md:h-[164px]";

  return (
    <>
      {/* Mobile floating map trigger */}
      {!isDesktop && !mobileOpen && (
        <div className="fixed bottom-4 right-4 left-4 z-30 flex items-center justify-end gap-2 md:hidden pointer-events-none">
          {guess && (
            <button
              type="button"
              disabled={disabled || submitting}
              onClick={onConfirmGuess}
              className="pointer-events-auto flex-1 flex items-center justify-center gap-2 rounded-2xl border-2 border-[#0E2A3B] bg-[#10B981] px-4 py-3 font-display text-sm font-black text-white shadow-[0_4px_0_#0E2A3B] active:translate-y-[1px]"
            >
              <Check className="h-4 w-4" strokeWidth={2.8} />
              <span>{submitting ? "Memeriksa..." : "Tebak Lokasi"}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onMobileOpenChange(true)}
            className="pointer-events-auto flex items-center gap-2 rounded-2xl border-2 border-[#0E2A3B] bg-[#FAF6EE] px-4 py-3 font-display text-sm font-black text-[#0E2A3B] shadow-[0_4px_0_#0E2A3B] active:translate-y-[1px]"
          >
            <MapIcon className="h-4 w-4 text-[#FF5A36]" strokeWidth={2.5} />
            <span>{guess ? "Ubah Pin" : `Peta ${mapDef.shortName}`}</span>
          </button>
        </div>
      )}

      {/* Persistent Google Maps Minimap (Desktop) / Bottom Sheet (Mobile) */}
      <div
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        className={`fixed z-40 flex flex-col transition-all duration-250 ease-out ${
          isDesktop
            ? `bottom-4 right-4 ${desktopWidthClass} ${
                expandedDesktop || guess ? "opacity-100" : "opacity-88 hover:opacity-100"
              }`
            : `inset-x-0 bottom-0 px-3 pb-3 pt-2.5 bg-[#FAF6EE] border-t-[3px] border-[#0E2A3B] rounded-t-3xl shadow-[0_-12px_40px_rgba(14,42,59,0.45)] ${
                mobileOpen
                  ? "translate-y-0 opacity-100 pointer-events-auto"
                  : "translate-y-[110%] opacity-0 pointer-events-none"
              }`
        }`}
      >
        {/* Mobile sheet top bar */}
        {!isDesktop && (
          <div className="mb-2 flex items-center justify-between px-1">
            <span className="font-display text-xs font-black uppercase tracking-wider text-[#0E2A3B]">
              Peta {mapDef.name}
            </span>
            <button
              type="button"
              onClick={() => onMobileOpenChange(false)}
              className="flex h-7 w-7 items-center justify-center rounded-xl border-2 border-[#0E2A3B] bg-white text-[#0E2A3B] active:scale-95"
              aria-label="Tutup peta"
            >
              <X className="h-4 w-4" strokeWidth={2.5} />
            </button>
          </div>
        )}

        {/* Map Canvas Frame */}
        <div
          className={`relative w-full overflow-hidden rounded-2xl border-2 border-[#0E2A3B] bg-[#AADAFF] shadow-[0_6px_0_rgba(14,42,59,0.55)] transition-all duration-250 ${
            isDesktop ? desktopHeightClass : "h-[52dvh] min-h-[280px]"
          }`}
        >
          <div
            ref={mapContainerRef}
            className="jn-guess-map-canvas h-full w-full z-0"
          />

          {/* Compact Map Toolbar */}
          <div className="absolute left-2 top-2 z-[500] flex items-center gap-1">
            <button
              type="button"
              onClick={resetRegionView}
              title={`Reset tampilan peta ${mapDef.shortName}`}
              className="flex h-7 w-7 items-center justify-center rounded-lg border-2 border-[#0E2A3B] bg-[#FAF6EE]/95 text-[#0E2A3B] shadow-[0_2px_0_#0E2A3B] hover:bg-[#FFB800] active:translate-y-[1px] cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setMapMode((m) => (m === "road" ? "satellite" : "road"))}
              title="Ganti Peta Google / Satelit"
              className="flex h-7 items-center gap-1 rounded-lg border-2 border-[#0E2A3B] bg-[#FAF6EE]/95 px-2 text-[11px] font-extrabold text-[#0E2A3B] shadow-[0_2px_0_#0E2A3B] hover:bg-[#FFB800] active:translate-y-[1px] cursor-pointer"
            >
              <Layers className="h-3 w-3 text-[#FF5A36]" />
              <span>{mapMode === "road" ? "Satelit" : "Peta"}</span>
            </button>
          </div>

          {isDesktop && (
            <div className="absolute right-2 top-2 z-[500] flex items-center gap-1">
              <button
                type="button"
                onClick={() => setPinned((p) => !p)}
                title={pinned ? "Lepas kunci ukuran" : "Kunci ukuran peta"}
                className={`flex h-7 w-7 items-center justify-center rounded-lg border-2 border-[#0E2A3B] shadow-[0_2px_0_#0E2A3B] transition-colors cursor-pointer ${
                  pinned
                    ? "bg-[#FF5A36] text-white"
                    : "bg-[#FAF6EE]/95 text-[#0E2A3B] hover:bg-[#FFB800]"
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
                className="flex h-7 w-7 items-center justify-center rounded-lg border-2 border-[#0E2A3B] bg-[#FAF6EE]/95 text-[#0E2A3B] shadow-[0_2px_0_#0E2A3B] hover:bg-[#FFB800] cursor-pointer"
              >
                {largeSize ? (
                  <Minimize2 className="h-3.5 w-3.5" />
                ) : (
                  <Maximize2 className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          )}
        </div>

        {/* Tactile Confirm Guess Button */}
        <button
          type="button"
          disabled={!guess || disabled || submitting}
          onClick={onConfirmGuess}
          className={`mt-2 flex h-10 w-full items-center justify-center gap-2 rounded-xl border-2 border-[#0E2A3B] font-display text-xs font-black uppercase tracking-[0.12em] transition-all duration-150 ${
            guess && !disabled && !submitting
              ? "bg-[#10B981] text-white shadow-[0_4px_0_#0E2A3B] hover:bg-[#059669] active:translate-y-[2px] cursor-pointer"
              : "bg-[#FAF6EE]/90 text-[#64748B] shadow-[0_2px_0_#0E2A3B] cursor-not-allowed"
          }`}
        >
          {submitting ? (
            <span>Memeriksa...</span>
          ) : guess ? (
            <>
              <span>Tebak Lokasi</span>
              {isDesktop && (
                <kbd className="rounded bg-[#0E2A3B]/25 px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-normal text-white">
                  Space
                </kbd>
              )}
            </>
          ) : (
            <span>Taruh Pin di Peta</span>
          )}
        </button>
      </div>
    </>
  );
}
