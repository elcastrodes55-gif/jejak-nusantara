"use client";

import React, { useEffect, useRef, useState, useCallback, useImperativeHandle, forwardRef } from "react";
import * as THREE from "three";
import { Compass, ChevronUp, Loader2, Lock } from "lucide-react";
import type { RoadNeighbor } from "@/lib/kartaview";

export interface PanoramaViewerHandle {
  zoomIn: () => void;
  zoomOut: () => void;
  resetView: () => void;
  stepForward: () => void;
  stepBackward: () => void;
}

interface PanoramaViewerProps {
  panoUrl: string;
  previewUrl?: string;
  panoHeading: number;
  neighbors: RoadNeighbor[];
  allowMove: boolean;
  allowPanZoom: boolean;
  isStepping: boolean;
  onHeadingChange: (compassDeg: number, fov: number) => void;
  onStep: (stepToken: string) => void;
  onImageLoaded?: () => void;
}

function normalizeDeg(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

function shortestAngleDiff(a: number, b: number): number {
  return ((a - b + 540) % 360) - 180;
}

function createNadirTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;

    // Outer smooth radial vignette fade into ground
    const grad = ctx.createRadialGradient(cx, cy, size * 0.22, cx, cy, size * 0.5);
    grad.addColorStop(0, "rgba(14, 21, 18, 0.96)");
    grad.addColorStop(0.72, "rgba(14, 21, 18, 0.92)");
    grad.addColorStop(0.88, "rgba(14, 21, 18, 0.55)");
    grad.addColorStop(1, "rgba(14, 21, 18, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Subtle brass cartographic rings
    ctx.strokeStyle = "rgba(229, 169, 59, 0.45)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.31, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = "rgba(245, 242, 235, 0.18)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.25, 0, Math.PI * 2);
    ctx.stroke();

    // 8 compass star points
    ctx.fillStyle = "rgba(229, 169, 59, 0.6)";
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const r1 = i % 2 === 0 ? size * 0.16 : size * 0.1;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.lineTo(cx + Math.cos(a + 0.22) * (size * 0.045), cy + Math.sin(a + 0.22) * (size * 0.045));
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a - 0.22) * (size * 0.045), cy + Math.sin(a - 0.22) * (size * 0.045));
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = "rgba(245, 242, 235, 0.62)";
    ctx.font = "600 22px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("JEJAK NUSANTARA", cx, cy + size * 0.2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const PanoramaViewer = forwardRef<PanoramaViewerHandle, PanoramaViewerProps>(function PanoramaViewer(
  {
    panoUrl,
    previewUrl,
    panoHeading,
    neighbors,
    allowMove,
    allowPanZoom,
    isStepping,
    onHeadingChange,
    onStep,
    onImageLoaded,
  },
  ref
) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isHighResReady, setIsHighResReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [compassHeading, setCompassHeading] = useState(() => normalizeDeg(panoHeading));
  const [zoomFlash, setZoomFlash] = useState(false);

  // Camera state stored in refs for zero-GC 60fps animation loop
  const yawRef = useRef(0);
  const pitchRef = useRef(-2);
  const targetYawRef = useRef(0);
  const targetPitchRef = useRef(-2);
  const velYawRef = useRef(0);
  const velPitchRef = useRef(0);
  const fovRef = useRef(76);
  const targetFovRef = useRef(76);
  const panoHeadingRef = useRef(panoHeading);
  const allowPanZoomRef = useRef(allowPanZoom);
  const onHeadingChangeRef = useRef(onHeadingChange);
  const onImageLoadedRef = useRef(onImageLoaded);

  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const materialRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const currentTexRef = useRef<THREE.Texture | null>(null);
  const lastReportedRef = useRef<{ heading: number; fov: number }>({ heading: -1, fov: -1 });

  useEffect(() => {
    panoHeadingRef.current = panoHeading;
  }, [panoHeading]);

  useEffect(() => {
    allowPanZoomRef.current = allowPanZoom;
  }, [allowPanZoom]);

  useEffect(() => {
    onHeadingChangeRef.current = onHeadingChange;
  }, [onHeadingChange]);

  useEffect(() => {
    onImageLoadedRef.current = onImageLoaded;
  }, [onImageLoaded]);

  // Helper to pick best neighbor in a relative direction (0 = forward, 180 = backward)
  const triggerDirectionalStep = useCallback(
    (desiredOffsetDeg: number) => {
      if (!allowMove || isStepping || neighbors.length === 0) return;
      const desiredBearing = normalizeDeg(panoHeadingRef.current + yawRef.current + desiredOffsetDeg);
      let best: RoadNeighbor | null = null;
      let bestAbs = 999;
      for (const n of neighbors) {
        const diff = Math.abs(shortestAngleDiff(n.bearing, desiredBearing));
        if (diff < bestAbs && diff <= 80) {
          bestAbs = diff;
          best = n;
        }
      }
      if (best) {
        setZoomFlash(true);
        window.setTimeout(() => setZoomFlash(false), 260);
        onStep(best.stepToken);
      }
    },
    [allowMove, isStepping, neighbors, onStep]
  );

  useImperativeHandle(
    ref,
    () => ({
      zoomIn: () => {
        if (!allowPanZoomRef.current) return;
        targetFovRef.current = Math.max(24, targetFovRef.current - 14);
      },
      zoomOut: () => {
        if (!allowPanZoomRef.current) return;
        targetFovRef.current = Math.min(98, targetFovRef.current + 14);
      },
      resetView: () => {
        targetYawRef.current = 0;
        targetPitchRef.current = -2;
        targetFovRef.current = 76;
        velYawRef.current = 0;
        velPitchRef.current = 0;
      },
      stepForward: () => triggerDirectionalStep(0),
      stepBackward: () => triggerDirectionalStep(180),
    }),
    [triggerDirectionalStep]
  );

  // Initialize Three.js WebGL scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0c1310);

    const camera = new THREE.PerspectiveCamera(
      76,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      1100
    );

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
      alpha: false,
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // Inside-out equirectangular sphere: u=0.5 faces (-1, 0, 0) with left-to-right text preserved
    const geometry = new THREE.SphereGeometry(500, 64, 48);
    geometry.scale(-1, 1, 1);

    const material = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      depthWrite: false,
    });
    materialRef.current = material;

    const sphereMesh = new THREE.Mesh(geometry, material);
    scene.add(sphereMesh);

    // Subtle nadir compass cap masking the bottom camera mount cleanly
    const nadirTex = createNadirTexture();
    const nadirGeo = new THREE.CircleGeometry(148, 48);
    const nadirMat = new THREE.MeshBasicMaterial({
      map: nadirTex,
      transparent: true,
      depthTest: false,
    });
    const nadirMesh = new THREE.Mesh(nadirGeo, nadirMat);
    nadirMesh.position.set(0, -478, 0);
    nadirMesh.rotation.x = -Math.PI / 2;
    nadirMesh.renderOrder = 2;
    scene.add(nadirMesh);

    // ResizeObserver for crisp responsiveness on desktop resize & mobile orientation changes
    const ro = new ResizeObserver(() => {
      if (!container || !rendererRef.current) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    // Pointer & multi-touch interaction state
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
      renderer.domElement.setPointerCapture(e.pointerId);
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
          targetFovRef.current = Math.max(24, Math.min(98, targetFovRef.current + delta * 0.16));
        }
        lastPinchDist = dist;
        return;
      }

      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;

      // Scale pan sensitivity smoothly by current FOV so zoomed-in sign reading feels razor-precise
      const sens = (fovRef.current / 76) * 0.165;
      const dYaw = -dx * sens;
      const dPitch = dy * sens;

      targetYawRef.current += dYaw;
      targetPitchRef.current = Math.max(-46, Math.min(68, targetPitchRef.current + dPitch));
      velYawRef.current = dYaw * 0.72;
      velPitchRef.current = dPitch * 0.72;
    };

    const onPointerUpOrCancel = (e: PointerEvent) => {
      activePointers.delete(e.pointerId);
      if (activePointers.size < 2) {
        lastPinchDist = 0;
      }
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
      const delta = e.deltaY * 0.045;
      targetFovRef.current = Math.max(24, Math.min(98, targetFovRef.current + delta));
    };

    const dom = renderer.domElement;
    dom.style.touchAction = "none";
    dom.addEventListener("pointerdown", onPointerDown);
    dom.addEventListener("pointermove", onPointerMove);
    dom.addEventListener("pointerup", onPointerUpOrCancel);
    dom.addEventListener("pointercancel", onPointerUpOrCancel);
    dom.addEventListener("wheel", onWheel, { passive: false });

    // 60fps render loop with silky damping
    let rafId = 0;
    const lookTarget = new THREE.Vector3();

    const animate = () => {
      rafId = requestAnimationFrame(animate);

      if (!dragging && allowPanZoomRef.current) {
        if (Math.abs(velYawRef.current) > 0.002 || Math.abs(velPitchRef.current) > 0.002) {
          targetYawRef.current += velYawRef.current;
          targetPitchRef.current = Math.max(
            -46,
            Math.min(68, targetPitchRef.current + velPitchRef.current)
          );
          velYawRef.current *= 0.89;
          velPitchRef.current *= 0.89;
        }
      }

      yawRef.current += (targetYawRef.current - yawRef.current) * 0.24;
      pitchRef.current += (targetPitchRef.current - pitchRef.current) * 0.24;
      fovRef.current += (targetFovRef.current - fovRef.current) * 0.2;

      if (Math.abs(camera.fov - fovRef.current) > 0.02) {
        camera.fov = fovRef.current;
        camera.updateProjectionMatrix();
      }

      const yawRad = THREE.MathUtils.degToRad(yawRef.current);
      const pitchRad = THREE.MathUtils.degToRad(pitchRef.current);

      // u=0.5 faces (-1, 0, 0); positive yaw turns clockwise toward (0, 0, -1)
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
      dom.removeEventListener("pointerdown", onPointerDown);
      dom.removeEventListener("pointermove", onPointerMove);
      dom.removeEventListener("pointerup", onPointerUpOrCancel);
      dom.removeEventListener("pointercancel", onPointerUpOrCancel);
      dom.removeEventListener("wheel", onWheel);
      if (currentTexRef.current) {
        currentTexRef.current.dispose();
        currentTexRef.current = null;
      }
      nadirTex.dispose();
      nadirGeo.dispose();
      nadirMat.dispose();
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

  // Load new panorama texture progressively (preview -> razor-sharp 5.7K with mobile MAX_TEXTURE_SIZE guard)
  useEffect(() => {
    if (!panoUrl) return;
    let cancelled = false;
    setIsHighResReady(false);
    setLoadError(null);

    // Reset gentle pitch & FOV on new round (preserve relative facing direction when stepping)
    if (!isStepping) {
      targetPitchRef.current = -2;
      pitchRef.current = -2;
      targetFovRef.current = 76;
    }

    const applyImageToSphere = (img: HTMLImageElement) => {
      if (cancelled || !materialRef.current || !rendererRef.current) return;
      const maxTex = rendererRef.current.capabilities.maxTextureSize || 4096;
      let tex: THREE.Texture;

      if (img.naturalWidth > maxTex || img.naturalHeight > maxTex) {
        const scale = Math.min(maxTex / img.naturalWidth, maxTex / img.naturalHeight);
        const w = Math.floor(img.naturalWidth * scale);
        const h = Math.floor(img.naturalHeight * scale);
        const off = document.createElement("canvas");
        off.width = w;
        off.height = h;
        const ctx = off.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h);
        }
        tex = new THREE.CanvasTexture(off);
      } else {
        tex = new THREE.Texture(img);
        tex.needsUpdate = true;
      }

      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.anisotropy = Math.min(8, rendererRef.current.capabilities.getMaxAnisotropy());
      tex.generateMipmaps = false;

      const prev = currentTexRef.current;
      materialRef.current.map = tex;
      materialRef.current.needsUpdate = true;
      currentTexRef.current = tex;
      if (prev) prev.dispose();
    };

    const loadImage = (url: string): Promise<HTMLImageElement> =>
      new Promise((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.decoding = "async";
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error("img_load_failed"));
        img.src = url;
      });

    // Fast lightweight preview while 5.7K streams in
    if (previewUrl && previewUrl !== panoUrl) {
      loadImage(previewUrl)
        .then((img) => {
          if (!cancelled && !isHighResReady) {
            applyImageToSphere(img);
          }
        })
        .catch(() => {
          /* preview optional */
        });
    }

    // Load full-resolution 5.7K texture with automatic same-origin proxy fallback
    loadImage(panoUrl)
      .catch(() => loadImage(`/api/pano?url=${encodeURIComponent(panoUrl)}`))
      .then((img) => {
        if (cancelled) return;
        applyImageToSphere(img);
        setIsHighResReady(true);
        onImageLoadedRef.current?.();
      })
      .catch(() => {
        if (!cancelled) {
          setLoadError("Gagal memuat gambar panorama. Mencoba koneksi ulang...");
        }
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [panoUrl, previewUrl]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#0c1310] select-none">
      {/* WebGL 360° Canvas */}
      <div
        ref={mountRef}
        className={`h-full w-full transition-transform duration-300 ease-out ${
          zoomFlash ? "scale-[1.035]" : "scale-100"
        } ${
          !allowPanZoom
            ? "cursor-default"
            : isDragging
            ? "cursor-grabbing"
            : "cursor-grab"
        }`}
      />

      {/* Subtle top edge vignette so compass & HUD pop cleanly over bright Indonesian skies */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-28"
        style={{
          background:
            "linear-gradient(180deg, rgba(10,16,13,0.68) 0%, rgba(10,16,13,0.22) 55%, rgba(10,16,13,0) 100%)",
        }}
      />

      {/* NMPZ Lock Badge */}
      {!allowPanZoom && (
        <div className="pointer-events-none absolute bottom-6 left-1/2 -translate-x-1/2 rounded-xl bg-[#111916]/92 px-3.5 py-2 text-xs font-medium tracking-wide text-[#E5A93B] shadow-lg flex items-center gap-2">
          <Lock className="h-3.5 w-3.5" />
          <span>Mode NMPZ — Kamera &amp; Gerak Terkunci</span>
        </div>
      )}

      {/* Interactive 3D-Projected Road Navigation Chevrons */}
      {allowMove && neighbors.length > 0 && (
        <div className="pointer-events-none absolute inset-x-0 bottom-20 md:bottom-10 flex items-end justify-center z-10">
          <div className="relative h-28 w-72 sm:w-80">
            {neighbors.map((neighbor, idx) => {
              const rel = shortestAngleDiff(neighbor.bearing, compassHeading);
              // Map relative angle (-180..180) onto an intuitive perspective compass arc on the road
              const rad = (rel * Math.PI) / 180;
              const radiusX = 94;
              const radiusY = 38;
              const offsetX = Math.sin(rad) * radiusX;
              const offsetY = -Math.cos(rad) * radiusY;
              const isForwardish = Math.abs(rel) < 75;

              return (
                <button
                  key={`${neighbor.bearing}-${idx}`}
                  type="button"
                  disabled={isStepping}
                  onClick={() => {
                    setZoomFlash(true);
                    window.setTimeout(() => setZoomFlash(false), 260);
                    onStep(neighbor.stepToken);
                  }}
                  title={`Maju ${neighbor.distanceMeters}m (${Math.round(neighbor.bearing)}°)`}
                  aria-label={`Berpindah ${neighbor.distanceMeters} meter`}
                  style={{
                    transform: `translate(calc(-50% + ${offsetX.toFixed(1)}px), calc(-50% + ${offsetY.toFixed(1)}px))`,
                  }}
                  className={`pointer-events-auto group absolute left-1/2 top-1/2 flex h-12 w-12 items-center justify-center rounded-full transition-all duration-150 ${
                    isForwardish
                      ? "bg-[#111916]/88 text-[#F5F2EB] shadow-[0_6px_18px_rgba(0,0,0,0.5)] hover:scale-110 hover:bg-[#D94B38] active:scale-95"
                      : "bg-[#111916]/72 text-[#C8D3CC] shadow-[0_4px_12px_rgba(0,0,0,0.4)] hover:scale-110 hover:bg-[#1E2B24] hover:text-[#F5F2EB] active:scale-95"
                  }`}
                >
                  <ChevronUp
                    className="h-6 w-6 transition-transform"
                    style={{ transform: `rotate(${rel.toFixed(1)}deg)` }}
                    strokeWidth={2.6}
                  />
                  <span className="pointer-events-none absolute -bottom-5 whitespace-nowrap rounded bg-[#111916]/90 px-1.5 py-0.5 font-mono text-[10px] text-[#E5A93B] opacity-0 transition-opacity group-hover:opacity-100">
                    {neighbor.distanceMeters}m
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Subtle streaming indicator while full 5.7K loads or stepping */}
      {(!isHighResReady || isStepping) && !loadError && (
        <div className="pointer-events-none absolute left-1/2 top-[134px] md:top-[84px] -translate-x-1/2 z-20 flex items-center gap-2 rounded-xl bg-[#111916]/90 px-3.5 py-1.5 text-xs font-medium text-[#D9E2DC] shadow-lg">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#E5A93B]" />
          <span>{isStepping ? "Melangkah di jalan..." : "Mempertajam panorama 360°..."}</span>
        </div>
      )}

      {loadError && (
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-30 flex items-center gap-2.5 rounded-xl bg-[#1A1312]/95 px-4 py-3 text-sm text-[#F5D3CE] shadow-xl">
          <Compass className="h-4 w-4 text-[#D94B38]" />
          <span>{loadError}</span>
        </div>
      )}
    </div>
  );
});

export default PanoramaViewer;
