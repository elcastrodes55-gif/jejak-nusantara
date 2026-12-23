"use client";

import React, { useEffect, useRef } from "react";
import type LType from "leaflet";

export interface RevealEntry {
  roundNumber: number;
  actual: { lat: number; lng: number; addressLabel: string };
  guess: { lat: number; lng: number } | null;
  distanceLabel: string;
  score: number;
  /** Optional custom player label & accent color for Mabar / Duel multiplayer reveals */
  playerLabel?: string;
  markerColor?: string;
}

interface ResultRevealMapProps {
  entries: RevealEntry[];
  className?: string;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildGeodesicArcLatLng(
  start: [number, number],
  end: [number, number],
  steps = 48
): [number, number][] {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const toDeg = (r: number) => (r * 180) / Math.PI;

  const lat1 = toRad(start[0]);
  const lon1 = toRad(start[1]);
  const lat2 = toRad(end[0]);
  const lon2 = toRad(end[1]);

  const d =
    2 *
    Math.asin(
      Math.sqrt(
        Math.sin((lat2 - lat1) / 2) ** 2 +
          Math.cos(lat1) * Math.cos(lat2) * Math.sin((lon2 - lon1) / 2) ** 2
      )
    );

  if (d < 1e-6) return [start, end];

  const coords: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    const A = Math.sin((1 - f) * d) / Math.sin(d);
    const B = Math.sin(f * d) / Math.sin(d);
    const x = A * Math.cos(lat1) * Math.cos(lon1) + B * Math.cos(lat2) * Math.cos(lon2);
    const y = A * Math.cos(lat1) * Math.sin(lon1) + B * Math.cos(lat2) * Math.sin(lon2);
    const z = A * Math.sin(lat1) + B * Math.sin(lat2);
    const lat = Math.atan2(z, Math.sqrt(x * x + y * y));
    const lon = Math.atan2(y, x);
    coords.push([toDeg(lat), toDeg(lon)]);
  }
  return coords;
}

function actualMarkerHtml(roundNumber: number, multiRounds: boolean): string {
  return `
    <div style="display:flex;flex-direction:column;align-items:center;width:116px;">
      <div style="background:#0E2A3B;color:#FAF6EE;font-size:10px;font-weight:800;padding:2px 8px;border-radius:7px;margin-bottom:3px;white-space:nowrap;box-shadow:0 3px 10px rgba(14,42,59,0.45);border:2px solid #10B981;">
        ${multiRounds ? `R${roundNumber} Asli` : "Lokasi Asli"}
      </div>
      <svg width="30" height="38" viewBox="0 0 34 44" fill="none" xmlns="http://www.w3.org/2000/svg">
        <ellipse cx="17" cy="40.5" rx="5.5" ry="2.3" fill="rgba(0,0,0,0.35)"/>
        <path d="M17 2C9.268 2 3 8.268 3 16C3 25.8 17 40 17 40C17 40 31 25.8 31 16C31 8.268 24.732 2 17 2Z" fill="#10B981" stroke="#FFFFFF" stroke-width="2.6"/>
        <path d="M14 10V22M14 11L23 13.8L14 16.8" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="#FFB800"/>
      </svg>
    </div>
  `;
}

function guessMarkerHtml(label: string, color: string): string {
  return `
    <div style="display:flex;flex-direction:column;align-items:center;width:120px;">
      <div style="background:#0E2A3B;color:#FAF6EE;font-size:10px;font-weight:800;padding:2px 8px;border-radius:7px;margin-bottom:3px;white-space:nowrap;max-width:116px;overflow:hidden;text-overflow:ellipsis;box-shadow:0 3px 10px rgba(14,42,59,0.45);border:2px solid ${color};">
        ${escapeHtml(label)}
      </div>
      <svg width="28" height="36" viewBox="0 0 34 44" fill="none" xmlns="http://www.w3.org/2000/svg">
        <ellipse cx="17" cy="40.5" rx="5.5" ry="2.3" fill="rgba(0,0,0,0.35)"/>
        <path d="M17 2C9.268 2 3 8.268 3 16C3 25.8 17 40 17 40C17 40 31 25.8 31 16C31 8.268 24.732 2 17 2Z" fill="${color}" stroke="#FFFFFF" stroke-width="2.6"/>
        <circle cx="17" cy="15.5" r="4.6" fill="#FFFFFF"/>
      </svg>
    </div>
  `;
}

export default function ResultRevealMap({ entries, className = "" }: ResultRevealMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || entries.length === 0) return;

    let disposed = false;
    let map: LType.Map | null = null;
    let ro: ResizeObserver | null = null;

    const distinctActuals = new Set(
      entries.map((e) => `${e.actual.lat.toFixed(5)},${e.actual.lng.toFixed(5)}`)
    );
    const multiRounds = distinctActuals.size > 1;

    (async () => {
      const L = (await import("leaflet")).default;
      if (disposed || !containerRef.current) return;

      map = L.map(containerRef.current, {
        center: [-2.2, 117.5],
        zoom: 5,
        zoomSnap: 1,
        minZoom: 4,
        maxZoom: 18,
        zoomControl: false,
        attributionControl: true,
      });

      map.attributionControl.setPrefix(false);
      L.control.zoom({ position: "bottomright" }).addTo(map);

      L.tileLayer("https://mt{s}.google.com/vt/lyrs=m&hl=id&x={x}&y={y}&z={z}&scale=2", {
        subdomains: ["0", "1", "2", "3"],
        maxZoom: 20,
        attribution: "Google Maps",
      }).addTo(map);

      const boundsPoints: [number, number][] = [];
      const placedActuals = new Set<string>();

      for (const entry of entries) {
        const actualPt: [number, number] = [entry.actual.lat, entry.actual.lng];
        const actualKey = `${entry.actual.lat.toFixed(5)},${entry.actual.lng.toFixed(5)}`;
        boundsPoints.push(actualPt);

        const pinColor = entry.markerColor || "#FF5A36";
        const pinLabel =
          entry.playerLabel || (multiRounds ? `R${entry.roundNumber}` : "Tebakanmu");

        if (entry.guess) {
          const guessPt: [number, number] = [entry.guess.lat, entry.guess.lng];
          boundsPoints.push(guessPt);

          const arc = buildGeodesicArcLatLng(guessPt, actualPt, 48);

          L.polyline(arc, {
            color: "#0E2A3B",
            weight: 5.5,
            opacity: 0.78,
            lineCap: "round",
          }).addTo(map);

          L.polyline(arc, {
            color: entry.markerColor ? pinColor : "#FFFFFF",
            weight: 2.6,
            dashArray: "6 7",
            opacity: 0.96,
            lineCap: "round",
          }).addTo(map);

          const guessIcon = L.divIcon({
            className: "jn-leaflet-pin-icon",
            html: guessMarkerHtml(pinLabel, pinColor),
            iconSize: [120, 60],
            iconAnchor: [60, 56],
          });
          L.marker(guessPt, { icon: guessIcon, zIndexOffset: 200 }).addTo(map);
        }

        if (!placedActuals.has(actualKey)) {
          placedActuals.add(actualKey);
          const actualIcon = L.divIcon({
            className: "jn-leaflet-pin-icon",
            html: actualMarkerHtml(entry.roundNumber, multiRounds),
            iconSize: [116, 62],
            iconAnchor: [58, 58],
          });
          L.marker(actualPt, { icon: actualIcon, zIndexOffset: 320 }).addTo(map);
        }
      }

      if (boundsPoints.length === 1) {
        map.setView(boundsPoints[0], 13, { animate: true });
      } else if (boundsPoints.length > 1) {
        const bounds = L.latLngBounds(boundsPoints);
        map.fitBounds(bounds, {
          paddingTopLeft: [64, 72],
          paddingBottomRight: [64, 56],
          maxZoom: multiRounds ? 13 : 15,
          animate: true,
          duration: 0.7,
        });
      }

      ro = new ResizeObserver(() => {
        map?.invalidateSize({ animate: false });
      });
      ro.observe(containerRef.current);
    })();

    return () => {
      disposed = true;
      ro?.disconnect();
      map?.remove();
    };
  }, [entries]);

  return (
    <div
      ref={containerRef}
      className={`relative z-0 h-full w-full overflow-hidden bg-[#AADAFF] ${className}`}
    />
  );
}
