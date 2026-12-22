"use client";

import React, { useEffect, useRef } from "react";
import * as maplibregl from "maplibre-gl";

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

const VECTOR_STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";

/**
 * Generates smooth spherical great-circle arc coordinates between two WGS84 points.
 */
function buildGeodesicArc(
  start: [number, number],
  end: [number, number],
  steps = 40
): [number, number][] {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const toDeg = (r: number) => (r * 180) / Math.PI;

  const lon1 = toRad(start[0]);
  const lat1 = toRad(start[1]);
  const lon2 = toRad(end[0]);
  const lat2 = toRad(end[1]);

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
    coords.push([toDeg(lon), toDeg(lat)]);
  }
  return coords;
}

function makeActualMarker(roundNumber: number, multi: boolean): HTMLDivElement {
  const el = document.createElement("div");
  el.className = "jn-reveal-pin";
  el.innerHTML = `
    <div style="position:relative;display:flex;flex-direction:column;align-items:center;">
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
  return el;
}

function makeGuessMarker(roundNumber: number, multi: boolean): HTMLDivElement {
  const el = document.createElement("div");
  el.className = "jn-reveal-pin";
  el.innerHTML = `
    <div style="position:relative;display:flex;flex-direction:column;align-items:center;">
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
  return el;
}

export default function ResultRevealMap({ entries, className = "" }: ResultRevealMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || entries.length === 0) return;

    const multi = entries.length > 1;
    const map = new maplibregl.Map({
      container: el,
      style: VECTOR_STYLE_URL,
      center: [117.5, -2.4],
      zoom: 4.1,
      minZoom: 3.0,
      maxZoom: 17,
      attributionControl: false,
      pitchWithRotate: false,
      dragRotate: false,
    });

    map.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-left");
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");

    const markers: maplibregl.Marker[] = [];

    map.on("load", () => {
      const features: Array<{
        type: "Feature";
        properties: { round: number };
        geometry: { type: "LineString"; coordinates: [number, number][] };
      }> = [];
      const bounds = new maplibregl.LngLatBounds();

      for (const entry of entries) {
        const aLngLat: [number, number] = [entry.actual.lng, entry.actual.lat];
        bounds.extend(aLngLat);

        const actualM = new maplibregl.Marker({
          element: makeActualMarker(entry.roundNumber, multi),
          anchor: "bottom",
        })
          .setLngLat(aLngLat)
          .addTo(map);
        markers.push(actualM);

        if (entry.guess) {
          const gLngLat: [number, number] = [entry.guess.lng, entry.guess.lat];
          bounds.extend(gLngLat);

          const guessM = new maplibregl.Marker({
            element: makeGuessMarker(entry.roundNumber, multi),
            anchor: "bottom",
          })
            .setLngLat(gLngLat)
            .addTo(map);
          markers.push(guessM);

          features.push({
            type: "Feature",
            properties: { round: entry.roundNumber },
            geometry: {
              type: "LineString",
              coordinates: buildGeodesicArc(gLngLat, aLngLat, 48),
            },
          });
        }
      }

      if (features.length > 0) {
        map.addSource("guess-arcs", {
          type: "geojson",
          data: {
            type: "FeatureCollection",
            features,
          },
        });

        map.addLayer({
          id: "guess-arcs-casing",
          type: "line",
          source: "guess-arcs",
          layout: { "line-cap": "round", "line-join": "round" },
          paint: {
            "line-color": "#111916",
            "line-width": 5.5,
            "line-opacity": 0.72,
          },
        });

        map.addLayer({
          id: "guess-arcs-dash",
          type: "line",
          source: "guess-arcs",
          layout: { "line-cap": "round", "line-join": "round" },
          paint: {
            "line-color": "#E5A93B",
            "line-width": 2.8,
            "line-dasharray": [2.2, 2.2],
          },
        });
      }

      if (!bounds.isEmpty()) {
        map.fitBounds(bounds, {
          padding: { top: 64, bottom: 56, left: 56, right: 56 },
          maxZoom: multi ? 9.5 : 13.5,
          duration: 950,
        });
      }
    });

    const ro = new ResizeObserver(() => map.resize());
    ro.observe(el);

    return () => {
      ro.disconnect();
      markers.forEach((m) => m.remove());
      map.remove();
    };
  }, [entries]);

  return (
    <div
      ref={containerRef}
      className={`h-full w-full overflow-hidden bg-[#121D18] ${className}`}
    />
  );
}
