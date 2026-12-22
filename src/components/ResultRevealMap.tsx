"use client";

import React, { useEffect, useRef } from "react";
import type LType from "leaflet";

export interface RevealEntry {
  roundNumber: number;
  actual: { lat: number; lng: number; addressLabel: string };
  guess: { lat: number; lng: number } | null;
  distanceLabel: string;
  score: number;
}

interface ResultRevealMapProps {
  entries: RevealEntry[];
  className?: string;
}

/**
 * Generates smooth spherical great-circle arc coordinates ([lat, lng]) between two WGS84 points.
 */
function buildGeodesicArcLatLng(
  start: [number, number],
  end: [number, number],
  steps = 44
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

function actualMarkerHtml(roundNumber: number, multi: boolean): string {
  return `
    <div style="display:flex;flex-direction:column;align-items:center;width:110px;">
      <div style="background:#111916;color:#E5A93B;font-size:10px;font-weight:700;padding:2px 7px;border-radius:6px;margin-bottom:3px;white-space:nowrap;box-shadow:0 3px 10px rgba(0,0,0,0.45);border:1.5px solid #E5A93B;">
        ${multi ? `R${roundNumber} Asli` : "Lokasi Asli"}
      </div>
      <svg width="32" height="40" viewBox="0 0 34 44" fill="none" xmlns="http://www.w3.org/2000/svg">
        <ellipse cx="17" cy="40.5" rx="6" ry="2.5" fill="rgba(0,0,0,0.35)"/>
        <path d="M17 2C9.268 2 3 8.268 3 16C3 25.8 17 40 17 40C17 40 31 25.8 31 16C31 8.268 24.732 2 17 2Z" fill="#2F9E66" stroke="#F5F2EB" stroke-width="2.6"/>
        <path d="M14 10V22M14 11L23 13.8L14 16.8" stroke="#F5F2EB" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="#E5A93B"/>
      </svg>
    </div>
  `;
}

function guessMarkerHtml(roundNumber: number, multi: boolean): string {
  return `
    <div style="display:flex;flex-direction:column;align-items:center;width:110px;">
      <div style="background:#111916;color:#F5F2EB;font-size:10px;font-weight:700;padding:2px 7px;border-radius:6px;margin-bottom:3px;white-space:nowrap;box-shadow:0 3px 10px rgba(0,0,0,0.45);border:1.5px solid #D94B38;">
        ${multi ? `R${roundNumber}` : "Tebakanmu"}
      </div>
      <svg width="30" height="38" viewBox="0 0 34 44" fill="none" xmlns="http://www.w3.org/2000/svg">
        <ellipse cx="17" cy="40.5" rx="6" ry="2.5" fill="rgba(0,0,0,0.35)"/>
        <path d="M17 2C9.268 2 3 8.268 3 16C3 25.8 17 40 17 40C17 40 31 25.8 31 16C31 8.268 24.732 2 17 2Z" fill="#D94B38" stroke="#F5F2EB" stroke-width="2.6"/>
        <circle cx="17" cy="15.5" r="4.8" fill="#F5F2EB"/>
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
    const multi = entries.length > 1;

    (async () => {
      const L = (await import("leaflet")).default;
      if (disposed || !containerRef.current) return;

      map = L.map(containerRef.current, {
        center: [-2.4, 117.5],
        zoom: 4.5,
        zoomSnap: 0.25,
        minZoom: 3.5,
        maxZoom: 17,
        zoomControl: false,
        attributionControl: true,
      });

      map.attributionControl.setPrefix(false);
      // Place zoom controls bottom-right so top-right AudioControls never overlap
      L.control.zoom({ position: "bottomright" }).addTo(map);

      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: "© OpenStreetMap",
      }).addTo(map);

      const boundsPoints: [number, number][] = [];

      for (const entry of entries) {
        const actualPt: [number, number] = [entry.actual.lat, entry.actual.lng];
        boundsPoints.push(actualPt);

        if (entry.guess) {
          const guessPt: [number, number] = [entry.guess.lat, entry.guess.lng];
          boundsPoints.push(guessPt);

          const arc = buildGeodesicArcLatLng(guessPt, actualPt, 48);

          // Dark outer casing for razor-sharp contrast over bright Indonesia land/sea
          L.polyline(arc, {
            color: "#111916",
            weight: 6,
            opacity: 0.78,
            lineCap: "round",
          }).addTo(map);

          // Golden dashed geodesic trail
          L.polyline(arc, {
            color: "#E5A93B",
            weight: 3,
            dashArray: "7 7",
            opacity: 1,
            lineCap: "round",
          }).addTo(map);

          const guessIcon = L.divIcon({
            className: "jn-leaflet-pin-icon",
            html: guessMarkerHtml(entry.roundNumber, multi),
            iconSize: [110, 62],
            iconAnchor: [55, 58],
          });
          L.marker(guessPt, { icon: guessIcon, zIndexOffset: 200 }).addTo(map);
        }

        const actualIcon = L.divIcon({
          className: "jn-leaflet-pin-icon",
          html: actualMarkerHtml(entry.roundNumber, multi),
          iconSize: [110, 64],
          iconAnchor: [55, 60],
        });
        L.marker(actualPt, { icon: actualIcon, zIndexOffset: 300 }).addTo(map);
      }

      if (boundsPoints.length === 1) {
        map.setView(boundsPoints[0], 11, { animate: true });
      } else if (boundsPoints.length > 1) {
        const bounds = L.latLngBounds(boundsPoints);
        map.fitBounds(bounds, {
          paddingTopLeft: [64, 72],
          paddingBottomRight: [64, 60],
          maxZoom: multi ? 9.5 : 13.5,
          animate: true,
          duration: 0.75,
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
