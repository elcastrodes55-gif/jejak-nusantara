"use client";

import React, {
  useEffect,
  useRef,
  useState,
  useCallback,
  useImperativeHandle,
  forwardRef,
} from "react";
import * as THREE from "three";
import { ChevronUp, Lock } from "lucide-react";
import type { PanoZoomSize, RoadLink } from "@/lib/streetview";

export interface PanoramaViewerHandle {
  zoomIn: () => void;
  zoomOut: () => void;
  resetView: () => void;
  stepForward: () => void;
  stepBackward: () => void;
}

interface PanoramaViewerProps {
  panoId: string;
  panoHeading: number;
  tileSize: number;
  zoomSizes: PanoZoomSize[];
  links: RoadLink[];
  allowMove: boolean;
  allowPanZoom: boolean;
  isStepping: boolean;
  /** When true (moving along a road), preserve the player's current world compass bearing instead of snapping to panoHeading */
  preserveCompass?: boolean;
  onHeadingChange: (compassDeg: number, fov: number) => void;
  onStep: (stepToken: string) => void;
  onReady?: () => void;
}

function normalizeDeg(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

function shortestAngleDiff(a: number, b: number): number {
  return ((a - b + 540) % 360) - 180;
}

function buildDirectTileUrl(panoId: string, z: number, x: number, y: number): string {
  return `https://streetviewpixels-pa.googleapis.com/v1/tile?cb_client=apiv3&panoid=${encodeURIComponent(
    panoId
  )}&output=tile&x=${x}&y=${y}&zoom=${z}&nbt=1&fover=2`;
}

function buildFallbackTileUrl(panoId: string, z: number, x: number, y: number): string {
  return `/api/pano?p=${encodeURIComponent(panoId)}&z=${z}&x=${x}&y=${y}`;
}

function loadTileImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.decoding = "async";
    const timer = window.setTimeout(() => {
      img.onload = null;
      img.onerror = null;
      reject(new Error("tile_timeout"));
    }, 9000);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      reject(new Error("tile_error"));
    };
    img.src = url;
  });
}

async function fetchTileWithFallback(
  panoId: string,
  z: number,
  x: number,
  y: number
): Promise<HTMLImageElement | null> {
  try {
    return await loadTileImage(buildDirectTileUrl(panoId, z, x, y));
  } catch {
    try {
      return await loadTileImage(buildFallbackTileUrl(panoId, z, x, y));
    } catch {
      return null;
    }
  }
}

const PanoramaViewer = forwardRef<PanoramaViewerHandle, PanoramaViewerProps>(
  function PanoramaViewer(
    {
      panoId,
      panoHeading,
      tileSize,
      zoomSizes,
      links,
      allowMove,
      allowPanZoom,
      isStepping,
      preserveCompass = false,
      onHeadingChange,
      onStep,
      onReady,
    },
    ref
  ) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const [isDragging, setIsDragging] = useState(false);
    const [isSharpening, setIsSharpening] = useState(false);
    const [contextLost, setContextLost] = useState(false);
    const [compassHeading, setCompassHeading] = useState(() => normalizeDeg(panoHeading));
    const [stepPulse, setStepPulse] = useState(false);

    // Camera state refs for zero-GC 60fps loop
    const yawRef = useRef(0);
    const pitchRef = useRef(-1.5);
    const targetYawRef = useRef(0);
    const targetPitchRef = useRef(-1.5);
    const velYawRef = useRef(0);
    const velPitchRef = useRef(0);
    const fovRef = useRef(75);
    const targetFovRef = useRef(75);
    const panoHeadingRef = useRef(panoHeading);
    const allowPanZoomRef = useRef(allowPanZoom);
    const onHeadingChangeRef = useRef(onHeadingChange);
    const onReadyRef = useRef(onReady);

    const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
    const materialRef = useRef<THREE.MeshBasicMaterial | null>(null);
    const currentTexRef = useRef<THREE.Texture | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const loadGenRef = useRef(0);
    const lastReportedRef = useRef<{ heading: number; fov: number }>({ heading: -1, fov: -1 });
    const prevPanoIdRef = useRef("");

    useEffect(() => {
      allowPanZoomRef.current = allowPanZoom;
    }, [allowPanZoom]);

    useEffect(() => {
      onHeadingChangeRef.current = onHeadingChange;
    }, [onHeadingChange]);

    useEffect(() => {
      onReadyRef.current = onReady;
    }, [onReady]);

    // When stepping between panos, preserve world compass heading seamlessly (real GeoGuessr feel)
    useEffect(() => {
      if (prevPanoIdRef.current && prevPanoIdRef.current !== panoId && preserveCompass) {
        const currentWorldCompass = normalizeDeg(panoHeadingRef.current + yawRef.current);
        const newLocalYaw = shortestAngleDiff(currentWorldCompass, panoHeading);
        yawRef.current = newLocalYaw;
        targetYawRef.current = newLocalYaw;
        velYawRef.current = 0;
        velPitchRef.current = 0;
      } else if (!preserveCompass) {
        yawRef.current = 0;
        targetYawRef.current = 0;
        pitchRef.current = -1.5;
        targetPitchRef.current = -1.5;
        fovRef.current = 75;
        targetFovRef.current = 75;
        velYawRef.current = 0;
        velPitchRef.current = 0;
      }
      panoHeadingRef.current = panoHeading;
      prevPanoIdRef.current = panoId;
    }, [panoId, panoHeading, preserveCompass]);

    const triggerDirectionalStep = useCallback(
      (desiredOffsetDeg: number) => {
        if (!allowMove || isStepping || links.length === 0) return;
        const desiredBearing = normalizeDeg(
          panoHeadingRef.current + yawRef.current + desiredOffsetDeg
        );
        let best: RoadLink | null = null;
        let bestAbs = 999;
        for (const lk of links) {
          const diff = Math.abs(shortestAngleDiff(lk.bearing, desiredBearing));
          if (diff < bestAbs && diff <= 85) {
            bestAbs = diff;
            best = lk;
          }
        }
        if (best) {
          setStepPulse(true);
          window.setTimeout(() => setStepPulse(false), 240);
          onStep(best.stepToken);
        }
      },
      [allowMove, isStepping, links, onStep]
    );

    useImperativeHandle(
      ref,
      () => ({
        zoomIn: () => {
          if (!allowPanZoomRef.current) return;
          targetFovRef.current = Math.max(22, targetFovRef.current - 13);
        },
        zoomOut: () => {
          if (!allowPanZoomRef.current) return;
          targetFovRef.current = Math.min(96, targetFovRef.current + 13);
        },
        resetView: () => {
          targetYawRef.current = 0;
          targetPitchRef.current = -1.5;
          targetFovRef.current = 75;
          velYawRef.current = 0;
          velPitchRef.current = 0;
        },
        stepForward: () => triggerDirectionalStep(0),
        stepBackward: () => triggerDirectionalStep(180),
      }),
      [triggerDirectionalStep]
    );

    // Initialize crash-proof Three.js WebGL scene once
    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x0d0f13);

      const camera = new THREE.PerspectiveCamera(
        75,
        Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
        0.1,
        1100
      );

      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: true,
          powerPreference: "high-performance",
          alpha: false,
          failIfMajorPerformanceCaveat: false,
        });
      } catch {
        setContextLost(true);
        return;
      }

      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(container.clientWidth, container.clientHeight);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      container.appendChild(renderer.domElement);
      rendererRef.current = renderer;

      // Inside-out equirectangular sphere: u=0.5 faces (-1, 0, 0) with text reading left-to-right naturally
      const geometry = new THREE.SphereGeometry(500, 64, 48);
      geometry.scale(-1, 1, 1);

      const material = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        depthWrite: false,
      });
      materialRef.current = material;

      const sphereMesh = new THREE.Mesh(geometry, material);
      scene.add(sphereMesh);

      const dom = renderer.domElement;

      const onContextLost = (ev: Event) => {
        ev.preventDefault();
        setContextLost(true);
      };
      const onContextRestored = () => {
        setContextLost(false);
      };
      dom.addEventListener("webglcontextlost", onContextLost);
      dom.addEventListener("webglcontextrestored", onContextRestored);

      const ro = new ResizeObserver(() => {
        if (!container || !rendererRef.current) return;
        const w = Math.max(1, container.clientWidth);
        const h = Math.max(1, container.clientHeight);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      });
      ro.observe(container);

      // Multi-touch + mouse inertial drag & pinch-zoom
      const activePointers = new Map<number, { x: number; y: number }>();
      let dragging = false;
      let lastX = 0;
      let lastY = 0;
      let lastPinchDist = 0;

      const getPinchDistance = () => {
        const pts = Array.from(activePointers.values());
        if (pts.length < 2) return 0;
        return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      };

      const onPointerDown = (e: PointerEvent) => {
        if (!allowPanZoomRef.current) return;
        if (e.button !== 0 && e.pointerType === "mouse") return;
        try {
          dom.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

        if (activePointers.size === 1) {
          dragging = true;
          setIsDragging(true);
          lastX = e.clientX;
          lastY = e.clientY;
          velYawRef.current = 0;
          velPitchRef.current = 0;
        } else if (activePointers.size === 2) {
          dragging = false;
          lastPinchDist = getPinchDistance();
        }
      };

      const onPointerMove = (e: PointerEvent) => {
        if (!allowPanZoomRef.current || !activePointers.has(e.pointerId)) return;
        activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

        if (activePointers.size === 2) {
          const dist = getPinchDistance();
          if (lastPinchDist > 0 && dist > 0) {
            const delta = lastPinchDist - dist;
            targetFovRef.current = Math.max(22, Math.min(96, targetFovRef.current + delta * 0.16));
          }
          lastPinchDist = dist;
          return;
        }

        if (!dragging) return;
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;

        const sens = (fovRef.current / 75) * 0.17;
        const dYaw = -dx * sens;
        const dPitch = dy * sens;

        targetYawRef.current += dYaw;
        targetPitchRef.current = Math.max(-72, Math.min(76, targetPitchRef.current + dPitch));
        velYawRef.current = dYaw * 0.68;
        velPitchRef.current = dPitch * 0.68;
      };

      const onPointerUpOrCancel = (e: PointerEvent) => {
        activePointers.delete(e.pointerId);
        if (activePointers.size < 2) lastPinchDist = 0;
        if (activePointers.size === 0) {
          dragging = false;
          setIsDragging(false);
        } else if (activePointers.size === 1) {
          const remaining = Array.from(activePointers.values())[0];
          lastX = remaining.x;
          lastY = remaining.y;
          dragging = true;
        }
      };

      const onWheel = (e: WheelEvent) => {
        if (!allowPanZoomRef.current) return;
        e.preventDefault();
        targetFovRef.current = Math.max(
          22,
          Math.min(96, targetFovRef.current + e.deltaY * 0.042)
        );
      };

      dom.style.touchAction = "none";
      dom.addEventListener("pointerdown", onPointerDown);
      dom.addEventListener("pointermove", onPointerMove);
      dom.addEventListener("pointerup", onPointerUpOrCancel);
      dom.addEventListener("pointercancel", onPointerUpOrCancel);
      dom.addEventListener("wheel", onWheel, { passive: false });

      let rafId = 0;
      const lookTarget = new THREE.Vector3();

      const animate = () => {
        rafId = requestAnimationFrame(animate);

        if (!dragging && allowPanZoomRef.current) {
          if (Math.abs(velYawRef.current) > 0.002 || Math.abs(velPitchRef.current) > 0.002) {
            targetYawRef.current += velYawRef.current;
            targetPitchRef.current = Math.max(
              -72,
              Math.min(76, targetPitchRef.current + velPitchRef.current)
            );
            velYawRef.current *= 0.88;
            velPitchRef.current *= 0.88;
          }
        }

        yawRef.current += (targetYawRef.current - yawRef.current) * 0.25;
        pitchRef.current += (targetPitchRef.current - pitchRef.current) * 0.25;
        fovRef.current += (targetFovRef.current - fovRef.current) * 0.22;

        if (Math.abs(camera.fov - fovRef.current) > 0.02) {
          camera.fov = fovRef.current;
          camera.updateProjectionMatrix();
        }

        const yawRad = THREE.MathUtils.degToRad(yawRef.current);
        const pitchRad = THREE.MathUtils.degToRad(pitchRef.current);

        lookTarget.set(
          -Math.cos(pitchRad) * Math.cos(yawRad),
          Math.sin(pitchRad),
          -Math.cos(pitchRad) * Math.sin(yawRad)
        );
        camera.lookAt(lookTarget);
        renderer.render(scene, camera);

        const trueCompass = normalizeDeg(panoHeadingRef.current + yawRef.current);
        const roundedH = Math.round(trueCompass * 2) / 2;
        const roundedF = Math.round(fovRef.current);
        if (
          Math.abs(roundedH - lastReportedRef.current.heading) >= 0.5 ||
          roundedF !== lastReportedRef.current.fov
        ) {
          lastReportedRef.current = { heading: roundedH, fov: roundedF };
          setCompassHeading(roundedH);
          onHeadingChangeRef.current(roundedH, roundedF);
        }
      };
      animate();

      return () => {
        cancelAnimationFrame(rafId);
        ro.disconnect();
        dom.removeEventListener("webglcontextlost", onContextLost);
        dom.removeEventListener("webglcontextrestored", onContextRestored);
        dom.removeEventListener("pointerdown", onPointerDown);
        dom.removeEventListener("pointermove", onPointerMove);
        dom.removeEventListener("pointerup", onPointerUpOrCancel);
        dom.removeEventListener("pointercancel", onPointerUpOrCancel);
        dom.removeEventListener("wheel", onWheel);
        if (currentTexRef.current) {
          currentTexRef.current.dispose();
          currentTexRef.current = null;
        }
        geometry.dispose();
        material.dispose();
        renderer.dispose();
        if (dom.parentNode === container) {
          container.removeChild(dom);
        }
        rendererRef.current = null;
        materialRef.current = null;
      };
    }, []);

    // Progressive, leak-free Google Street View tile stitching (Zoom 1 instant preview -> Zoom 2/3 crisp 4K)
    useEffect(() => {
      if (!panoId) return;
      const myGen = ++loadGenRef.current;
      setIsSharpening(true);

      const uploadCanvasAsTexture = (sourceCanvas: HTMLCanvasElement) => {
        if (myGen !== loadGenRef.current || !materialRef.current || !rendererRef.current) return;
        const tex = new THREE.CanvasTexture(sourceCanvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.minFilter = THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.generateMipmaps = false;
        tex.anisotropy = Math.min(8, rendererRef.current.capabilities.getMaxAnisotropy());
        tex.needsUpdate = true;

        const prev = currentTexRef.current;
        materialRef.current.map = tex;
        materialRef.current.needsUpdate = true;
        currentTexRef.current = tex;
        if (prev) prev.dispose();
      };

      const stitchZoomLevel = async (zoom: number): Promise<boolean> => {
        const sizeInfo = zoomSizes[zoom] || zoomSizes[zoomSizes.length - 1];
        if (!sizeInfo) return false;
        const tSize = tileSize || 512;
        const targetW = sizeInfo.width;
        const targetH = sizeInfo.height;
        const cols = Math.ceil(targetW / tSize);
        const rows = Math.ceil(targetH / tSize);

        const coords: Array<{ x: number; y: number }> = [];
        for (let y = 0; y < rows; y++) {
          for (let x = 0; x < cols; x++) {
            coords.push({ x, y });
          }
        }

        // Load tiles in controlled parallel batches (max 8 concurrent) so browser never stalls
        const results: Array<{ x: number; y: number; img: HTMLImageElement | null }> = [];
        const concurrency = 8;
        for (let i = 0; i < coords.length; i += concurrency) {
          if (myGen !== loadGenRef.current) return false;
          const chunk = coords.slice(i, i + concurrency);
          const loaded = await Promise.all(
            chunk.map(async (c) => ({
              x: c.x,
              y: c.y,
              img: await fetchTileWithFallback(panoId, zoom, c.x, c.y),
            }))
          );
          results.push(...loaded);
        }

        if (myGen !== loadGenRef.current) return false;
        const validCount = results.filter((r) => r.img !== null).length;
        if (validCount === 0) return false;

        // Reuse or resize offscreen canvas to exact Google level width/height (ZERO black seam!)
        const canvas = canvasRef.current || document.createElement("canvas");
        canvasRef.current = canvas;

        // Respect device GPU maxTextureSize so mobile/integrated GPUs NEVER crash
        const maxTex = rendererRef.current?.capabilities.maxTextureSize || 4096;
        const scale = Math.min(1, maxTex / Math.max(targetW, targetH));
        canvas.width = Math.round(targetW * scale);
        canvas.height = Math.round(targetH * scale);

        const ctx = canvas.getContext("2d");
        if (!ctx) return false;
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";

        for (const tile of results) {
          if (!tile.img) continue;
          ctx.drawImage(
            tile.img,
            Math.round(tile.x * tSize * scale),
            Math.round(tile.y * tSize * scale),
            Math.ceil(tile.img.naturalWidth * scale),
            Math.ceil(tile.img.naturalHeight * scale)
          );
        }

        uploadCanvasAsTexture(canvas);
        return true;
      };

      (async () => {
        // Stage 1: Instant Zoom 1 preview (2 tiles, ~80–150ms)
        await stitchZoomLevel(1);
        if (myGen !== loadGenRef.current) return;

        // Stage 2: Full crisp resolution (Zoom 3 on desktop 4K, Zoom 2 on narrow mobile / low GPU)
        const maxTex = rendererRef.current?.capabilities.maxTextureSize || 4096;
        const isSmallMobile = window.innerWidth < 640 && (navigator.hardwareConcurrency || 4) <= 4;
        const targetZoom = maxTex >= 4096 && !isSmallMobile && zoomSizes[3] ? 3 : 2;
        await stitchZoomLevel(targetZoom);

        if (myGen !== loadGenRef.current) return;
        setIsSharpening(false);
        onReadyRef.current?.();
      })();
    }, [panoId, tileSize, zoomSizes]);

    return (
      <div className="relative h-full w-full overflow-hidden bg-[#0D0F13] select-none">
        {/* WebGL Google Street View Sphere Canvas */}
        <div
          ref={mountRef}
          className={`h-full w-full transition-transform duration-200 ease-out ${
            stepPulse ? "scale-[1.03]" : "scale-100"
          } ${
            !allowPanZoom
              ? "cursor-default"
              : isDragging
              ? "cursor-grabbing"
              : "cursor-grab"
          }`}
        />

        {/* Subtle top gradient scrim so compass & top HUD remain legible against bright Indonesian skies */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-24"
          style={{
            background:
              "linear-gradient(180deg, rgba(10,12,16,0.62) 0%, rgba(10,12,16,0.18) 55%, rgba(10,12,16,0) 100%)",
          }}
        />

        {/* NMPZ subtle indicator */}
        {!allowPanZoom && (
          <div className="pointer-events-none absolute bottom-6 left-1/2 -translate-x-1/2 flex items-center gap-2 rounded-lg bg-[#0F1115]/85 px-3 py-1.5 text-xs font-medium tracking-wide text-[#E5E7EB]">
            <Lock className="h-3.5 w-3.5 text-[#E5483B]" />
            <span>NMPZ — Kamera Terkunci</span>
          </div>
        )}

        {/* GeoGuessr-style Ground-Projected Road Navigation Arrows */}
        {allowMove && links.length > 0 && (
          <div className="pointer-events-none absolute inset-x-0 bottom-20 md:bottom-8 z-10 flex items-end justify-center">
            <div className="relative h-24 w-72">
              {links.map((lk, idx) => {
                const rel = shortestAngleDiff(lk.bearing, compassHeading);
                const rad = (rel * Math.PI) / 180;
                const offsetX = Math.sin(rad) * 92;
                const offsetY = -Math.cos(rad) * 34;
                const isForward = Math.abs(rel) < 75;

                return (
                  <button
                    key={`${lk.bearing}-${idx}`}
                    type="button"
                    disabled={isStepping}
                    onClick={() => {
                      setStepPulse(true);
                      window.setTimeout(() => setStepPulse(false), 240);
                      onStep(lk.stepToken);
                    }}
                    title={`Melangkah ke arah ${lk.bearing}°`}
                    aria-label={`Melangkah ke arah ${lk.bearing} derajat`}
                    style={{
                      transform: `translate(calc(-50% + ${offsetX.toFixed(1)}px), calc(-50% + ${offsetY.toFixed(1)}px))`,
                    }}
                    className={`pointer-events-auto absolute left-1/2 top-1/2 flex h-11 w-11 items-center justify-center rounded-full transition-all duration-150 cursor-pointer ${
                      isForward
                        ? "bg-[#0F1115]/78 text-white shadow-[0_6px_20px_rgba(0,0,0,0.45)] hover:scale-110 hover:bg-[#E5483B] active:scale-95"
                        : "bg-[#0F1115]/58 text-[#D1D5DB] shadow-[0_4px_12px_rgba(0,0,0,0.35)] hover:scale-110 hover:bg-[#0F1115]/90 hover:text-white active:scale-95"
                    }`}
                  >
                    <ChevronUp
                      className="h-5 w-5"
                      style={{ transform: `rotate(${rel.toFixed(1)}deg)` }}
                      strokeWidth={2.6}
                    />
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Quiet 2px top progress bar while sharpening 4K tiles — zero intrusive popup boxes */}
        {(isSharpening || isStepping) && (
          <div className="pointer-events-none absolute inset-x-0 top-0 z-40 h-[2px] overflow-hidden bg-white/10">
            <div className="jn-indeterminate-bar h-full w-1/3 bg-[#E5483B]" />
          </div>
        )}

        {/* WebGL recovery notice (if GPU context temporarily lost) */}
        {contextLost && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#0F1115]/92 px-6 text-center">
            <div className="max-w-sm space-y-2">
              <p className="text-sm font-semibold text-white">Memulihkan grafis 360°...</p>
              <p className="text-xs text-[#9CA3AF]">
                Jika layar belum kembali, muat ulang halaman untuk melanjutkan.
              </p>
            </div>
          </div>
        )}
      </div>
    );
  }
);

export default PanoramaViewer;
