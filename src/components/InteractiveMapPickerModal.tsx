"use client";

import React, { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import type LType from "leaflet";
import { X, Check, Compass, Play } from "lucide-react";
import { MAP_DEFINITIONS, MAP_ORDER, MapRegionId } from "@/lib/regions";
import { audioEngine } from "@/lib/audio";

interface InteractiveMapPickerModalProps {
  open: boolean;
  selectedMapId: MapRegionId;
  onSelectMap: (id: MapRegionId) => void;
  onPlayNow?: (id: MapRegionId) => void;
  onClose: () => void;
}

/**
 * Interactive Real Map Region Selector (NO fake illustrations).
 * Renders an authentic Google Maps Indonesia canvas with luminous clickable
 * region highlight zones that softly glow when hovered or selected.
 */
export default function InteractiveMapPickerModal({
  open,
  selectedMapId,
  onSelectMap,
  onPlayNow,
  onClose,
}: InteractiveMapPickerModalProps) {
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LType.Map | null>(null);
  const layersRef = useRef<Map<MapRegionId, LType.Rectangle>>(new Map());
  const [hoveredId, setHoveredId] = useState<MapRegionId | null>(null);
  const [localSelected, setLocalSelected] = useState<MapRegionId>(selectedMapId);

  useEffect(() => {
    if (open) setLocalSelected(selectedMapId);
  }, [open, selectedMapId]);

  const activePreviewId = hoveredId || localSelected;
  const activeDef = MAP_DEFINITIONS[activePreviewId] || MAP_DEFINITIONS.indonesia;

  // Mount real interactive Leaflet Google Maps inside the modal
  useEffect(() => {
    if (!open) return;
    let disposed = false;
    let map: LType.Map | null = null;
    const rectMap = new Map<MapRegionId, LType.Rectangle>();

    const initTimer = window.setTimeout(async () => {
      if (disposed || !mapElRef.current) return;
      const L = (await import("leaflet")).default;
      if (disposed || !mapElRef.current) return;

      map = L.map(mapElRef.current, {
        center: [-2.0, 118.0],
        zoom: 5,
        zoomSnap: 1,
        minZoom: 4,
        maxZoom: 13,
        zoomControl: false,
        attributionControl: false,
      });

      // Authentic Google Maps Hybrid Satellite (looks rich & crisp against dark space UI!)
      L.tileLayer("https://mt{s}.google.com/vt/lyrs=y&hl=id&x={x}&y={y}&z={z}&scale=2", {
        subdomains: ["0", "1", "2", "3"],
        maxZoom: 18,
      }).addTo(map);

      // Draw interactive glowing regional selection zones for all maps
      MAP_ORDER.forEach((id) => {
        const def = MAP_DEFINITIONS[id];
        const rect = L.rectangle(def.mapMaxBounds, {
          color: id === localSelected ? "#38BDF8" : "rgba(148, 163, 184, 0.35)",
          weight: id === localSelected ? 2.5 : 1,
          fillColor: id === localSelected ? "#38BDF8" : "#0EA5E9",
          fillOpacity: id === localSelected ? 0.18 : 0.03,
          className: `kg-region-rect ${id === localSelected ? "kg-region-glow" : ""}`,
        }).addTo(map!);

        // Skip click-capture on full Indonesia box so regional boxes inside remain clickable
        if (id !== "indonesia") {
          rect.on("mouseover", () => {
            audioEngine.playHover();
            setHoveredId(id);
          });
          rect.on("mouseout", () => {
            setHoveredId((prev) => (prev === id ? null : prev));
          });
          rect.on("click", () => {
            audioEngine.playPinDrop();
            setLocalSelected(id);
            onSelectMap(id);
          });
        } else {
          rect.setStyle({ interactive: false });
        }

        // City center glowing pulse marker
        if (id !== "indonesia") {
          L.circleMarker(def.mapCenter, {
            radius: id === "manado" || id === "sulut" ? 6 : 5,
            color: "#FFFFFF",
            weight: 1.5,
            fillColor: id === "sulut" || id === "manado" ? "#F59E0B" : "#38BDF8",
            fillOpacity: 0.92,
          })
            .on("click", () => {
              audioEngine.playPinDrop();
              setLocalSelected(id);
              onSelectMap(id);
            })
            .addTo(map!);
        }

        rectMap.set(id, rect);
      });

      mapRef.current = map;
      layersRef.current = rectMap;

      const cur = MAP_DEFINITIONS[localSelected];
      map.flyTo(cur.mapCenter, Math.min(11, cur.mapZoom), { duration: 0.55 });
    }, 80);

    return () => {
      disposed = true;
      window.clearTimeout(initTimer);
      rectMap.clear();
      layersRef.current.clear();
      map?.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Animate glowing border & smooth flyTo whenever hovered/selected region changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const target = MAP_DEFINITIONS[activePreviewId];
    if (target) {
      map.flyTo(target.mapCenter, Math.min(11, Math.max(4, target.mapZoom)), {
        duration: 0.5,
      });
    }

    layersRef.current.forEach((rect, id) => {
      const isFocused = id === activePreviewId;
      const isPicked = id === localSelected;
      rect.setStyle({
        color: isFocused
          ? "#38BDF8"
          : isPicked
          ? "#F59E0B"
          : "rgba(148, 163, 184, 0.28)",
        weight: isFocused ? 3 : isPicked ? 2 : 1,
        fillColor: isFocused ? "#38BDF8" : "#F59E0B",
        fillOpacity:
          id === "indonesia"
            ? isFocused
              ? 0.08
              : 0.0
            : isFocused
            ? 0.24
            : isPicked
            ? 0.12
            : 0.03,
      });
      const el = rect.getElement();
      if (el) {
        if (isFocused) el.classList.add("kg-region-glow");
        else el.classList.remove("kg-region-glow");
      }
    });
  }, [activePreviewId, localSelected]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-[85] flex items-center justify-center bg-[#030714]/80 p-3 sm:p-6 backdrop-blur-md"
        >
          <motion.div
            initial={{ scale: 0.94, y: 18, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.96, y: 10, opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="flex h-[88dvh] max-h-[720px] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-sky-400/25 bg-[#071124]/95 text-slate-100 shadow-[0_24px_80px_rgba(0,0,0,0.75)]"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/15 border border-sky-400/30 text-sky-300">
                  <Compass className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-display text-lg sm:text-xl font-bold text-white">
                    Pilih Peta Wilayah Indonesia
                  </h2>
                  <p className="text-xs text-slate-400">
                    Arahkan kursor atau klik langsung di peta untuk melihat area cakupan
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  audioEngine.playClick();
                  onClose();
                }}
                aria-label="Tutup pemilih peta"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/12 bg-white/5 text-slate-300 hover:bg-white/15 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body: Left Interactive Real Map | Right Region List */}
            <div className="grid flex-1 grid-cols-1 lg:grid-cols-[1.35fr_0.95fr] overflow-hidden">
              {/* Interactive Real Google Satellite Map with Glowing Region Bounds */}
              <div className="relative min-h-[250px] lg:min-h-0 border-b lg:border-b-0 lg:border-r border-white/10 bg-[#051020]">
                <div ref={mapElRef} className="h-full w-full z-0" />

                {/* Floating info HUD overlay on map */}
                <div className="pointer-events-none absolute left-3 bottom-3 right-3 z-[500] flex items-end justify-between gap-3">
                  <div className="rounded-2xl border border-sky-400/30 bg-[#061022]/88 px-4 py-2.5 backdrop-blur-md shadow-xl">
                    <div className="flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-sky-400 shadow-[0_0_8px_#38BDF8]" />
                      <span className="font-display text-sm font-bold text-white">
                        {activeDef.name}
                      </span>
                      {activeDef.badge && (
                        <span className="rounded-md bg-amber-400/20 border border-amber-400/40 px-1.5 py-0.5 font-mono text-[9px] font-bold text-amber-300">
                          {activeDef.badge}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-300">{activeDef.tagline}</p>
                  </div>
                </div>
              </div>

              {/* Clean Region Selector Column */}
              <div className="flex flex-col overflow-hidden bg-[#060E1E]">
                <div className="flex-1 overflow-y-auto p-4 space-y-1.5">
                  {MAP_ORDER.map((id) => {
                    const def = MAP_DEFINITIONS[id];
                    const selected = localSelected === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onMouseEnter={() => {
                          audioEngine.playHover();
                          setHoveredId(id);
                        }}
                        onMouseLeave={() => setHoveredId(null)}
                        onClick={() => {
                          audioEngine.playPinDrop();
                          setLocalSelected(id);
                          onSelectMap(id);
                        }}
                        className={`group flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition-all cursor-pointer ${
                          selected
                            ? "border-sky-400/80 bg-sky-500/15 shadow-[0_0_20px_rgba(56,189,248,0.2)]"
                            : "border-white/8 bg-white/[0.02] hover:border-sky-400/45 hover:bg-sky-500/[0.08]"
                        }`}
                      >
                        <div className="min-w-0 pr-2">
                          <div className="flex items-center gap-2">
                            <span
                              className={`font-display text-sm font-bold ${
                                selected ? "text-white" : "text-slate-200 group-hover:text-white"
                              }`}
                            >
                              {def.name}
                            </span>
                            {def.badge && (
                              <span
                                className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-bold ${
                                  def.badge === "BARU"
                                    ? "bg-sky-500/25 text-sky-300 border border-sky-400/30"
                                    : "bg-amber-500/20 text-amber-300 border border-amber-400/30"
                                }`}
                              >
                                {def.badge}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-[11px] text-slate-400 line-clamp-1">
                            {def.tagline}
                          </p>
                        </div>
                        {selected && (
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sky-400 text-[#041022]">
                            <Check className="h-3.5 w-3.5" strokeWidth={3} />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Bottom Action */}
                <div className="flex items-center gap-2 border-t border-white/10 p-4 bg-[#050B18]">
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playClick();
                      onSelectMap(localSelected);
                      onClose();
                    }}
                    className="flex-1 rounded-xl border border-white/15 bg-white/8 py-2.5 font-display text-xs font-bold text-white hover:bg-white/14 cursor-pointer"
                  >
                    Pilih Peta Ini
                  </button>
                  {onPlayNow && (
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playClick();
                        onSelectMap(localSelected);
                        onClose();
                        onPlayNow(localSelected);
                      }}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 py-2.5 font-display text-xs font-bold text-white shadow-[0_0_24px_rgba(56,189,248,0.35)] hover:brightness-110 cursor-pointer"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <span>Main {MAP_DEFINITIONS[localSelected].shortName}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
