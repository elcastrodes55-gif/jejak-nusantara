"use client";

import React, { useEffect, useRef, useState } from "react";
import type LType from "leaflet";
import {
  Map as MapIcon,
  Maximize2,
  Minimize2,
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
    <svg width="32" height="42" viewBox="0 0 34 44" fill="none" xmlns="http://www.w3.org/2000/svg">
      <ellipse cx="17" cy="40.5" rx="5.5" ry="2.3" fill="rgba(0,0,0,0.38)"/>
      <path d="M17 2C9.268 2 3 8.268 3 16C3 25.8 17 40 17 40C17 40 31 25.8 31 16C31 8.268 24.732 2 17 2Z" fill="#EF4444" stroke="#FFFFFF" stroke-width="2.6"/>
      <circle cx="17" cy="15.5" r="5" fill="#FFFFFF"/>
      <circle cx="17" cy="15.5" r="2.2" fill="#071124"/>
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

  const onSelectGuessRef = useRef(onSelectGuess);
  const disabledRef = useRef(disabled);

  // Center wide popup modal state (desktop click expands wide in center, dismissible anytime!)
  const [wideModalOpen, setWideModalOpen] = useState(false);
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

  // Esc closes wide center map popup cleanly
  useEffect(() => {
    if (!wideModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setWideModalOpen(false);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [wideModalOpen]);

  // Initialize Leaflet with authentic Google Maps Indonesian tiles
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
      const initZoom = window.innerWidth < 768 ? Math.max(4, baseZoom - 1) : baseZoom;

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
        map.invalidateSize({ animate: false, pan: false });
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

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const baseZoom = Math.round(mapDef.mapZoom);
    const z = isDesktop ? baseZoom : Math.max(4, baseZoom - 1);
    map.setView(mapDef.mapCenter, z, { animate: false });
  }, [mapId, mapReady, isDesktop, mapDef.mapCenter, mapDef.mapZoom]);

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
      iconSize: [32, 42],
      iconAnchor: [16, 39],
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
  }, [wideModalOpen, mobileOpen, isDesktop]);

  const resetRegionView = () => {
    const baseZoom = Math.round(mapDef.mapZoom);
    const z = isDesktop ? baseZoom : Math.max(4, baseZoom - 1);
    mapRef.current?.flyTo(mapDef.mapCenter, z, { duration: 0.45 });
  };

  const isExpanded = isDesktop ? wideModalOpen : mobileOpen;

  return (
    <>
      {/* Subtle Backdrop Dim when Centered Wide Popup Map is Open (click outside to dismiss!) */}
      {isDesktop && wideModalOpen && (
        <div
          onClick={() => setWideModalOpen(false)}
          className="fixed inset-0 z-30 bg-[#030714]/55 backdrop-blur-[2px] transition-opacity"
        />
      )}

      {/* Mobile Floating Trigger Bar */}
      {!isDesktop && !mobileOpen && (
        <div className="fixed bottom-4 right-4 left-4 z-30 flex items-center justify-end gap-2 md:hidden pointer-events-none">
          {guess && (
            <button
              type="button"
              disabled={disabled || submitting}
              onClick={onConfirmGuess}
              className="pointer-events-auto flex-1 flex items-center justify-center gap-2 rounded-2xl border border-emerald-300/40 bg-emerald-500 px-4 py-3 font-display text-sm font-bold text-[#041022] shadow-[0_8px_28px_rgba(16,185,129,0.45)] active:scale-[0.98]"
            >
              <Check className="h-4 w-4" strokeWidth={2.8} />
              <span>{submitting ? "Memeriksa..." : "Tebak Lokasi"}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onMobileOpenChange(true)}
            className="pointer-events-auto flex items-center gap-2 rounded-2xl border border-sky-400/40 bg-[#071124]/92 px-4 py-3 font-display text-sm font-bold text-white shadow-[0_8px_28px_rgba(0,0,0,0.55)] active:scale-95"
          >
            <MapIcon className="h-4 w-4 text-sky-400" strokeWidth={2.4} />
            <span>{guess ? "Ubah Pin" : `Peta ${mapDef.shortName}`}</span>
          </button>
        </div>
      )}

      {/* Persistent Google Maps Widget: Compact Corner Minimap <-> Wide Centered Popup Modal! */}
      <div
        className={`fixed z-40 flex flex-col transition-all duration-250 ease-out ${
          isDesktop
            ? wideModalOpen
              ? "left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[88vw] max-w-[920px] rounded-3xl border border-sky-400/40 bg-[#071124]/96 p-3.5 shadow-[0_28px_90px_rgba(0,0,0,0.75)]"
              : "bottom-4 right-4 w-[256px] rounded-2xl border border-sky-400/30 bg-[#071124]/88 p-2 shadow-[0_14px_40px_rgba(0,0,0,0.55)] hover:border-sky-400/75"
            : `inset-x-2 bottom-2 p-3 bg-[#071124]/96 border border-sky-400/35 rounded-3xl shadow-[0_-12px_45px_rgba(0,0,0,0.7)] ${
                mobileOpen
                  ? "translate-y-0 opacity-100 pointer-events-auto"
                  : "translate-y-[115%] opacity-0 pointer-events-none"
              }`
        }`}
      >
        {/* Top Bar when Opened Wide (Desktop Center Popup OR Mobile Sheet) */}
        {isExpanded && (
          <div className="mb-2.5 flex items-center justify-between px-1">
            <div className="flex items-center gap-2">
              <MapIcon className="h-4 w-4 text-sky-400" />
              <span className="font-display text-sm font-bold text-white">
                Pilih Titik di Peta {mapDef.name}
              </span>
            </div>
            <button
              type="button"
              onClick={() => (isDesktop ? setWideModalOpen(false) : onMobileOpenChange(false))}
              className="flex h-8 items-center gap-1 rounded-xl border border-white/15 bg-white/8 px-2.5 text-xs font-semibold text-slate-200 hover:bg-white/15 hover:text-white cursor-pointer"
              aria-label="Kecilkan peta"
            >
              <X className="h-4 w-4" />
              <span className="hidden sm:inline">Tutup (Esc)</span>
            </button>
          </div>
        )}

        {/* Map Canvas Frame */}
        <div
          className={`relative w-full overflow-hidden rounded-xl border border-white/15 bg-[#AADAFF] transition-all duration-250 ${
            isDesktop
              ? wideModalOpen
                ? "h-[64dvh] max-h-[560px]"
                : "h-[164px]"
              : "h-[58dvh] min-h-[300px]"
          }`}
        >
          <div
            ref={mapContainerRef}
            className="jn-guess-map-canvas h-full w-full z-0"
          />

          {/* Click-to-open-wide overlay on idle desktop minimap so clicking the minimap opens the wide centered popup! */}
          {isDesktop && !wideModalOpen && (
            <button
              type="button"
              onClick={() => setWideModalOpen(true)}
              className="group absolute inset-0 z-[450] flex items-end justify-between bg-gradient-to-t from-[#040916]/75 via-transparent to-transparent p-2.5 text-left transition-colors hover:from-[#040916]/60 cursor-pointer"
              aria-label="Buka peta lebar di tengah"
            >
              <span className="rounded-lg bg-[#071124]/90 border border-sky-400/40 px-2.5 py-1 text-[11px] font-bold text-sky-200 shadow">
                Klik untuk Buka Peta Lebar
              </span>
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-500 text-[#041022] shadow transition-transform group-hover:scale-110">
                <Maximize2 className="h-3.5 w-3.5" strokeWidth={2.6} />
              </span>
            </button>
          )}

          {/* Map Controls (visible when expanded) */}
          {isExpanded && (
            <div className="absolute left-2.5 top-2.5 z-[500] flex items-center gap-1.5">
              <button
                type="button"
                onClick={resetRegionView}
                title={`Reset tampilan peta ${mapDef.shortName}`}
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/15 bg-[#071124]/90 text-white shadow hover:bg-sky-500 hover:text-[#041022] cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => setMapMode((m) => (m === "road" ? "satellite" : "road"))}
                title="Ganti Peta Google / Satelit"
                className="flex h-8 items-center gap-1.5 rounded-xl border border-white/15 bg-[#071124]/90 px-3 text-xs font-bold text-white shadow hover:bg-sky-500 hover:text-[#041022] cursor-pointer"
              >
                <Layers className="h-3.5 w-3.5 text-sky-400" />
                <span>{mapMode === "road" ? "Satelit" : "Peta Jalan"}</span>
              </button>

              {isDesktop && (
                <button
                  type="button"
                  onClick={() => setWideModalOpen(false)}
                  title="Kecilkan ke pojok"
                  className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/15 bg-[#071124]/90 text-slate-200 shadow hover:bg-white/20 cursor-pointer"
                >
                  <Minimize2 className="h-4 w-4" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Confirm Guess Button */}
        <button
          type="button"
          disabled={!guess || disabled || submitting}
          onClick={() => {
            setWideModalOpen(false);
            onConfirmGuess();
          }}
          className={`mt-2.5 flex h-11 w-full items-center justify-center gap-2 rounded-xl font-display text-xs sm:text-sm font-bold uppercase tracking-[0.1em] transition-all duration-150 ${
            guess && !disabled && !submitting
              ? "bg-gradient-to-r from-emerald-500 to-teal-400 text-[#041022] shadow-[0_0_24px_rgba(16,185,129,0.4)] hover:brightness-110 active:scale-[0.99] cursor-pointer"
              : "border border-white/10 bg-white/[0.04] text-slate-400 cursor-not-allowed"
          }`}
        >
          {submitting ? (
            <span>Memeriksa Tebakan...</span>
          ) : guess ? (
            <>
              <Check className="h-4 w-4" strokeWidth={2.8} />
              <span>Tebak Lokasi</span>
              {isDesktop && (
                <kbd className="rounded bg-[#041022]/25 px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-normal">
                  Space
                </kbd>
              )}
            </>
          ) : (
            <span>{isExpanded ? "Klik Peta untuk Taruh Pin" : "Klik Peta untuk Menebak"}</span>
          )}
        </button>
      </div>
    </>
  );
}
