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

const INDONESIA_CENTER: [number, number] = [-2.4, 117.5];
const INDONESIA_MAX_BOUNDS: [[number, number], [number, number]] = [
  [-16.5, 88.0],
  [12.0, 148.0],
];

const GUESS_PIN_HTML = `
  <div class="jn-pin-inner">
    <div class="jn-pin-pulse"></div>
    <svg width="34" height="44" viewBox="0 0 34 44" fill="none" xmlns="http://www.w3.org/2000/svg">
      <ellipse cx="17" cy="40.5" rx="6" ry="2.5" fill="rgba(0,0,0,0.38)"/>
      <path d="M17 2C9.268 2 3 8.268 3 16C3 25.8 17 40 17 40C17 40 31 25.8 31 16C31 8.268 24.732 2 17 2Z" fill="#D94B38" stroke="#F5F2EB" stroke-width="2.6"/>
      <circle cx="17" cy="15.5" r="5.2" fill="#F5F2EB"/>
      <circle cx="17" cy="15.5" r="2.2" fill="#111916"/>
    </svg>
  </div>
`;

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
  const leafletRef = useRef<typeof LType | null>(null);
  const mapRef = useRef<LType.Map | null>(null);
  const markerRef = useRef<LType.Marker | null>(null);
  const layersRef = useRef<{
    street: LType.TileLayer;
    satBase: LType.TileLayer;
    satLabels: LType.TileLayer;
  } | null>(null);

  const collapseTimerRef = useRef<number | null>(null);
  const onSelectGuessRef = useRef(onSelectGuess);
  const disabledRef = useRef(disabled);

  const [hovered, setHovered] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [largeSize, setLargeSize] = useState(false);
  const [mapMode, setMapMode] = useState<"street" | "satellite">("street");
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

  // Initialize Leaflet Indonesia Map (OSM standard Indonesia province/street map + Esri Satellite/Labels)
  useEffect(() => {
    const el = mapContainerRef.current;
    if (!el) return;
    let disposed = false;
    let ro: ResizeObserver | null = null;

    (async () => {
      const L = (await import("leaflet")).default;
      if (disposed || !mapContainerRef.current) return;
      leafletRef.current = L;

      const map = L.map(mapContainerRef.current, {
        center: INDONESIA_CENTER,
        zoom: window.innerWidth < 768 ? 4 : 4.5,
        zoomSnap: 0.25,
        zoomDelta: 0.75,
        minZoom: 3.5,
        maxZoom: 18,
        maxBounds: INDONESIA_MAX_BOUNDS,
        maxBoundsViscosity: 0.85,
        zoomControl: false,
        attributionControl: true,
      });

      map.attributionControl.setPrefix(false);

      const street = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: "© OpenStreetMap",
      });

      const satBase = L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
        {
          maxZoom: 18,
          attribution: "Esri World Imagery",
        }
      );

      const satLabels = L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
        {
          maxZoom: 18,
          attribution: "Esri Labels",
        }
      );

      street.addTo(map);
      layersRef.current = { street, satBase, satLabels };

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
  }, []);

  // Switch cleanly between OSM Street Map and Esri Satellite + Labels
  useEffect(() => {
    const map = mapRef.current;
    const layers = layersRef.current;
    if (!map || !layers) return;

    if (mapMode === "street") {
      if (map.hasLayer(layers.satBase)) map.removeLayer(layers.satBase);
      if (map.hasLayer(layers.satLabels)) map.removeLayer(layers.satLabels);
      if (!map.hasLayer(layers.street)) layers.street.addTo(map);
    } else {
      if (map.hasLayer(layers.street)) map.removeLayer(layers.street);
      if (!map.hasLayer(layers.satBase)) layers.satBase.addTo(map);
      if (!map.hasLayer(layers.satLabels)) layers.satLabels.addTo(map);
    }
  }, [mapMode, mapReady]);

  // Sync pixel-accurate terracotta guess marker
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
      iconSize: [34, 44],
      iconAnchor: [17, 40],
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

  // Recalculate tile viewport smoothly after transitions
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const t1 = window.setTimeout(() => map.invalidateSize({ animate: false }), 60);
    const t2 = window.setTimeout(() => map.invalidateSize({ animate: false }), 320);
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
    mapRef.current?.flyTo(INDONESIA_CENTER, isDesktop ? 4.5 : 4.0, { duration: 0.55 });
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

      {/* Persistent Map Container (Desktop expandable corner widget / Mobile bottom sheet) */}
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
        {/* Mobile drawer header */}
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
          className={`relative w-full overflow-hidden rounded-2xl bg-[#AADAFF] shadow-[0_12px_36px_rgba(0,0,0,0.55)] border-2 ${
            guess ? "border-[#E5A93B]/85" : "border-[#2A3D34]"
          } transition-all duration-300 ${
            isDesktop ? desktopHeightClass : "h-[54dvh] min-h-[290px]"
          }`}
        >
          <div
            ref={mapContainerRef}
            className="jn-guess-map-canvas h-full w-full z-0"
          />

          {/* Top-left Map Controls */}
          <div className="absolute left-2.5 top-2.5 z-[500] flex items-center gap-1.5">
            <button
              type="button"
              onClick={resetIndonesiaView}
              title="Reset tampilan seluruh Indonesia"
              className="flex h-8 items-center gap-1.5 rounded-lg bg-[#111916]/92 px-2.5 text-[11px] font-semibold text-[#F5F2EB] shadow-md hover:bg-[#1E2B24] active:scale-95 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5 text-[#E5A93B]" />
              <span className="hidden sm:inline">Nusantara</span>
            </button>

            <button
              type="button"
              onClick={() => setMapMode((m) => (m === "street" ? "satellite" : "street"))}
              title="Ganti gaya peta (Peta Jalan / Satelit)"
              className="flex h-8 items-center gap-1.5 rounded-lg bg-[#111916]/92 px-2.5 text-[11px] font-semibold text-[#F5F2EB] shadow-md hover:bg-[#1E2B24] active:scale-95 cursor-pointer"
            >
              <Layers className="h-3.5 w-3.5 text-[#E5A93B]" />
              <span>{mapMode === "street" ? "Satelit" : "Peta Jalan"}</span>
            </button>
          </div>

          {/* Top-right Desktop Size & Pin Controls */}
          {isDesktop && (
            <div className="absolute right-2.5 top-2.5 z-[500] flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPinned((p) => !p)}
                title={pinned ? "Lepas kunci ukuran peta" : "Kunci ukuran peta"}
                className={`flex h-8 w-8 items-center justify-center rounded-lg shadow-md transition-colors cursor-pointer ${
                  pinned
                    ? "bg-[#E5A93B] text-[#111916]"
                    : "bg-[#111916]/92 text-[#D9E2DC] hover:bg-[#1E2B24]"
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
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#111916]/92 text-[#D9E2DC] shadow-md hover:bg-[#1E2B24] cursor-pointer"
              >
                {largeSize ? (
                  <Minimize2 className="h-3.5 w-3.5" />
                ) : (
                  <Maximize2 className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          )}

          {/* Crisp coordinate readout when pin placed */}
          {guess && (
            <div className="pointer-events-none absolute bottom-6 left-2.5 z-[500] rounded-md bg-[#111916]/90 px-2 py-0.5 font-mono text-[10px] text-[#E5A93B] shadow">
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
