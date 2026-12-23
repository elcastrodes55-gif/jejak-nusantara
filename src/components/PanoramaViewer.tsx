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
import { Lock } from "lucide-react";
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

/** Creates a crisp Google Street View translucent white ground-disc ("pancake") texture */
function createGroundCursorTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  ctx.clearRect(0, 0, 256, 256);

  // Outer soft drop shadow
  ctx.save();
  ctx.beginPath();
  ctx.arc(128, 128, 108, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(0, 0, 0, 0.22)";
  ctx.filter = "blur(6px)";
  ctx.fill();
  ctx.restore();

  // Translucent frosted white center fill
  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 102);
  grad.addColorStop(0, "rgba(255, 255, 255, 0.50)");
  grad.addColorStop(0.72, "rgba(255, 255, 255, 0.28)");
  grad.addColorStop(1, "rgba(255, 255, 255, 0.14)");
  ctx.beginPath();
  ctx.arc(128, 128, 100, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  // Crisp bright white Google-style rim ring
  ctx.beginPath();
  ctx.arc(128, 128, 96, 0, Math.PI * 2);
  ctx.lineWidth = 10;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.92)";
  ctx.stroke();

  // Subtle forward directional chevron inside cursor
  ctx.beginPath();
  ctx.moveTo(96, 138);
  ctx.lineTo(128, 102);
  ctx.lineTo(160, 138);
  ctx.lineWidth = 12;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "rgba(255, 255, 255, 0.92)";
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Creates an authentic Google Street View road-surface white chevron texture */
function createRoadChevronTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  ctx.clearRect(0, 0, 256, 256);

  // Subtle dark road-contact shadow so chevron is readable on sunlit concrete
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(52, 168);
  ctx.lineTo(128, 86);
  ctx.lineTo(204, 168);
  ctx.lineWidth = 36;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "rgba(0, 0, 0, 0.34)";
  ctx.filter = "blur(7px)";
  ctx.stroke();
  ctx.restore();

  // Crisp luminous white Street View chevron
  ctx.beginPath();
  ctx.moveTo(52, 164);
  ctx.lineTo(128, 82);
  ctx.lineTo(204, 164);
  ctx.lineWidth = 26;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "rgba(255, 255, 255, 0.95)";
  ctx.stroke();

  // Subtle inner trail chevron
  ctx.beginPath();
  ctx.moveTo(86, 198);
  ctx.lineTo(128, 152);
  ctx.lineTo(170, 198);
  ctx.lineWidth = 14;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

const CAMERA_HEIGHT_M = 2.45;
const CHEVRON_DIST_M = 8.2;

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
    const [hoverRoadLink, setHoverRoadLink] = useState(false);
    const [isSharpening, setIsSharpening] = useState(false);
    const [contextLost, setContextLost] = useState(false);

    // Camera state refs for zero-GC 60fps loop
    const yawRef = useRef(0);
    const pitchRef = useRef(-1.5);
    const targetYawRef = useRef(0);
    const targetPitchRef = useRef(-1.5);
    const velYawRef = useRef(0);
    const velPitchRef = useRef(0);
    const fovRef = useRef(75);
    const targetFovRef = useRef(75);
    const baseFovBeforeStepRef = useRef(75);
    const dollyOffsetRef = useRef(new THREE.Vector3());
    const targetDollyRef = useRef(new THREE.Vector3());

    const panoHeadingRef = useRef(panoHeading);
    const allowPanZoomRef = useRef(allowPanZoom);
    const allowMoveRef = useRef(allowMove);
    const isSteppingRef = useRef(isStepping);
    const linksRef = useRef<RoadLink[]>(links);
    const onHeadingChangeRef = useRef(onHeadingChange);
    const onStepRef = useRef(onStep);
    const onReadyRef = useRef(onReady);

    const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
    const materialRef = useRef<THREE.MeshBasicMaterial | null>(null);
    const currentTexRef = useRef<THREE.Texture | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const chevronGroupRef = useRef<THREE.Group | null>(null);
    const chevronTexRef = useRef<THREE.CanvasTexture | null>(null);
    const chevronMeshesRef = useRef<
      Array<{ mesh: THREE.Mesh; link: RoadLink; baseScale: number }>
    >([]);
    const hoveredChevronIdxRef = useRef<number>(-1);
    const loadGenRef = useRef(0);
    const lastReportedRef = useRef<{ heading: number; fov: number }>({ heading: -1, fov: -1 });
    const prevPanoIdRef = useRef("");

    useEffect(() => {
      allowPanZoomRef.current = allowPanZoom;
    }, [allowPanZoom]);

    useEffect(() => {
      allowMoveRef.current = allowMove;
    }, [allowMove]);

    useEffect(() => {
      isSteppingRef.current = isStepping;
    }, [isStepping]);

    useEffect(() => {
      linksRef.current = links;
    }, [links]);

    useEffect(() => {
      onHeadingChangeRef.current = onHeadingChange;
    }, [onHeadingChange]);

    useEffect(() => {
      onStepRef.current = onStep;
    }, [onStep]);

    useEffect(() => {
      onReadyRef.current = onReady;
    }, [onReady]);

    // Convert world compass bearing to Three.js XZ unit direction vector matching our sphere orientation
    const bearingToWorldDir = useCallback((worldBearingDeg: number) => {
      const localYawDeg = shortestAngleDiff(worldBearingDeg, panoHeadingRef.current);
      const rad = THREE.MathUtils.degToRad(localYawDeg);
      // Matches lookTarget: (-cos(yaw), 0, -sin(yaw))
      return { x: -Math.cos(rad), z: -Math.sin(rad), localYawRad: rad };
    }, []);

    // Trigger authentic Google Street View forward dolly-zoom glide into the next panorama
    const performStepToLink = useCallback(
      (link: RoadLink) => {
        if (!allowMoveRef.current || isSteppingRef.current) return;
        const dir = bearingToWorldDir(link.bearing);
        baseFovBeforeStepRef.current = targetFovRef.current;
        // Gentle forward dolly & FOV glide just like Google Street View
        targetFovRef.current = Math.max(36, targetFovRef.current - 16);
        targetDollyRef.current.set(dir.x * 16, 0, dir.z * 16);
        onStepRef.current(link.stepToken);
      },
      [bearingToWorldDir]
    );

    // Rebuild 3D ground-projected white road chevrons whenever links or panoHeading changes
    const rebuildRoadChevrons = useCallback(() => {
      const group = chevronGroupRef.current;
      const tex = chevronTexRef.current;
      if (!group || !tex) return;

      for (const item of chevronMeshesRef.current) {
        group.remove(item.mesh);
        (item.mesh.material as THREE.Material).dispose();
        item.mesh.geometry.dispose();
      }
      chevronMeshesRef.current = [];
      hoveredChevronIdxRef.current = -1;

      if (!allowMoveRef.current || linksRef.current.length === 0) return;

      for (const lk of linksRef.current) {
        const dir = bearingToWorldDir(lk.bearing);
        const geo = new THREE.PlaneGeometry(2.5, 2.5);
        const mat = new THREE.MeshBasicMaterial({
          map: tex,
          transparent: true,
          opacity: 0.72,
          depthTest: false,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(dir.x * CHEVRON_DIST_M, -CAMERA_HEIGHT_M + 0.04, dir.z * CHEVRON_DIST_M);
        // Lie flat on the road plane, pointing forward along (dir.x, dir.z)
        mesh.rotation.order = "YXZ";
        mesh.rotation.x = -Math.PI / 2;
        // Plane +Y maps to (0, 0, -1) after rotation.x = -PI/2; rotate around Y so +Y points to (dir.x, dir.z)
        const angleY = Math.atan2(-dir.x, -dir.z);
        mesh.rotation.y = angleY;
        mesh.renderOrder = 20;
        group.add(mesh);
        chevronMeshesRef.current.push({ mesh, link: lk, baseScale: 1 });
      }
    }, [bearingToWorldDir]);

    // When stepping between panos, preserve world compass heading seamlessly and gently reset dolly
    useEffect(() => {
      if (prevPanoIdRef.current && prevPanoIdRef.current !== panoId && preserveCompass) {
        const currentWorldCompass = normalizeDeg(panoHeadingRef.current + yawRef.current);
        const newLocalYaw = shortestAngleDiff(currentWorldCompass, panoHeading);
        yawRef.current = newLocalYaw;
        targetYawRef.current = newLocalYaw;
        velYawRef.current = 0;
        velPitchRef.current = 0;
        // Snap dolly back gently as new street pano replaces old
        dollyOffsetRef.current.set(0, 0, 0);
        targetDollyRef.current.set(0, 0, 0);
        targetFovRef.current = baseFovBeforeStepRef.current || 75;
      } else if (!preserveCompass) {
        yawRef.current = 0;
        targetYawRef.current = 0;
        pitchRef.current = -1.5;
        targetPitchRef.current = -1.5;
        fovRef.current = 75;
        targetFovRef.current = 75;
        baseFovBeforeStepRef.current = 75;
        velYawRef.current = 0;
        velPitchRef.current = 0;
        dollyOffsetRef.current.set(0, 0, 0);
        targetDollyRef.current.set(0, 0, 0);
      }
      panoHeadingRef.current = panoHeading;
      prevPanoIdRef.current = panoId;
      rebuildRoadChevrons();
    }, [panoId, panoHeading, preserveCompass, rebuildRoadChevrons]);

    useEffect(() => {
      rebuildRoadChevrons();
    }, [links, allowMove, rebuildRoadChevrons]);

    const triggerDirectionalStep = useCallback(
      (desiredOffsetDeg: number) => {
        if (!allowMoveRef.current || isSteppingRef.current || linksRef.current.length === 0) return;
        const desiredBearing = normalizeDeg(
          panoHeadingRef.current + yawRef.current + desiredOffsetDeg
        );
        let best: RoadLink | null = null;
        let bestAbs = 999;
        for (const lk of linksRef.current) {
          const diff = Math.abs(shortestAngleDiff(lk.bearing, desiredBearing));
          if (diff < bestAbs && diff <= 85) {
            bestAbs = diff;
            best = lk;
          }
        }
        if (best) {
          performStepToLink(best);
        }
      },
      [performStepToLink]
    );

    useImperativeHandle(
      ref,
      () => ({
        zoomIn: () => {
          if (!allowPanZoomRef.current) return;
          targetFovRef.current = Math.max(22, targetFovRef.current - 13);
          baseFovBeforeStepRef.current = targetFovRef.current;
        },
        zoomOut: () => {
          if (!allowPanZoomRef.current) return;
          targetFovRef.current = Math.min(96, targetFovRef.current + 13);
          baseFovBeforeStepRef.current = targetFovRef.current;
        },
        resetView: () => {
          targetYawRef.current = 0;
          targetPitchRef.current = -1.5;
          targetFovRef.current = 75;
          baseFovBeforeStepRef.current = 75;
          velYawRef.current = 0;
          velPitchRef.current = 0;
        },
        stepForward: () => triggerDirectionalStep(0),
        stepBackward: () => triggerDirectionalStep(180),
      }),
      [triggerDirectionalStep]
    );

    // Initialize crash-proof Three.js WebGL scene with Google Maps-style 3D Ground Cursor & Chevrons
    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x0e2a3b);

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

      // Inside-out equirectangular sphere
      const geometry = new THREE.SphereGeometry(500, 64, 48);
      geometry.scale(-1, 1, 1);

      const material = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        depthWrite: false,
      });
      materialRef.current = material;

      const sphereMesh = new THREE.Mesh(geometry, material);
      sphereMesh.renderOrder = 0;
      scene.add(sphereMesh);

      // 3D Road-Projected Chevrons Group
      const chevronGroup = new THREE.Group();
      scene.add(chevronGroup);
      chevronGroupRef.current = chevronGroup;
      const chevronTex = createRoadChevronTexture();
      chevronTexRef.current = chevronTex;

      // 3D Google Street View Floating Ground Cursor ("Pancake" Oval)
      const cursorTex = createGroundCursorTexture();
      const cursorGeo = new THREE.PlaneGeometry(2.6, 2.6);
      const cursorMat = new THREE.MeshBasicMaterial({
        map: cursorTex,
        transparent: true,
        opacity: 0,
        depthTest: false,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const cursorMesh = new THREE.Mesh(cursorGeo, cursorMat);
      cursorMesh.rotation.order = "YXZ";
      cursorMesh.rotation.x = -Math.PI / 2;
      cursorMesh.visible = false;
      cursorMesh.renderOrder = 30;
      scene.add(cursorMesh);

      // Build initial chevrons if links already exist
      rebuildRoadChevrons();

      const dom = renderer.domElement;
      const raycaster = new THREE.Raycaster();
      const ndc = new THREE.Vector2();
      const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), CAMERA_HEIGHT_M);
      const hitPoint = new THREE.Vector3();

      let currentMatchedLink: RoadLink | null = null;
      let cursorTargetOpacity = 0;
      let cursorVisibleOnRoad = false;

      const findBestLinkForGroundPoint = (
        pt: THREE.Vector3
      ): { link: RoadLink; chevronIdx: number; bearingDeg: number } | null => {
        if (!allowMoveRef.current || linksRef.current.length === 0) return null;
        // Convert world XZ hit back to local yaw deg: dir = (-cos(rad), -sin(rad))
        const localYawRad = Math.atan2(-pt.z, -pt.x);
        const clickedWorldBearing = normalizeDeg(
          panoHeadingRef.current + THREE.MathUtils.radToDeg(localYawRad)
        );

        let bestIdx = -1;
        let bestDiff = 999;
        for (let i = 0; i < linksRef.current.length; i++) {
          const diff = Math.abs(shortestAngleDiff(linksRef.current[i].bearing, clickedWorldBearing));
          if (diff < bestDiff && diff <= 72) {
            bestDiff = diff;
            bestIdx = i;
          }
        }

        if (bestIdx === -1) return null;
        return {
          link: linksRef.current[bestIdx],
          chevronIdx: bestIdx,
          bearingDeg: linksRef.current[bestIdx].bearing,
        };
      };

      const updateGroundCursorAtClientPos = (clientX: number, clientY: number) => {
        if (!allowMoveRef.current || isSteppingRef.current || linksRef.current.length === 0) {
          cursorTargetOpacity = 0;
          cursorVisibleOnRoad = false;
          currentMatchedLink = null;
          hoveredChevronIdxRef.current = -1;
          setHoverRoadLink(false);
          return null;
        }

        const rect = dom.getBoundingClientRect();
        ndc.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
        ndc.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
        raycaster.setFromCamera(ndc, camera);

        // First check direct hit on any 3D road chevron
        if (chevronMeshesRef.current.length > 0) {
          const hitChevrons = raycaster.intersectObjects(
            chevronMeshesRef.current.map((c) => c.mesh),
            false
          );
          if (hitChevrons.length > 0) {
            const hitMesh = hitChevrons[0].object;
            const idx = chevronMeshesRef.current.findIndex((c) => c.mesh === hitMesh);
            if (idx >= 0) {
              const item = chevronMeshesRef.current[idx];
              cursorMesh.position.set(
                item.mesh.position.x,
                -CAMERA_HEIGHT_M + 0.02,
                item.mesh.position.z
              );
              cursorMesh.rotation.y = item.mesh.rotation.y;
              cursorMesh.scale.setScalar(1.15);
              cursorMesh.visible = true;
              cursorTargetOpacity = 0.92;
              cursorVisibleOnRoad = true;
              currentMatchedLink = item.link;
              hoveredChevronIdxRef.current = idx;
              setHoverRoadLink(true);
              return item.link;
            }
          }
        }

        // Next raycast against the horizontal asphalt plane below horizon
        if (raycaster.ray.direction.y < -0.045) {
          const hit = raycaster.ray.intersectPlane(groundPlane, hitPoint);
          if (hit) {
            const dist = Math.hypot(hitPoint.x, hitPoint.z);
            if (dist >= 2.6 && dist <= 46) {
              const match = findBestLinkForGroundPoint(hitPoint);
              if (match) {
                const clampedDist = Math.min(34, Math.max(3.2, dist));
                const scaleFactor = clampedDist / dist;
                cursorMesh.position.set(
                  hitPoint.x * scaleFactor,
                  -CAMERA_HEIGHT_M + 0.02,
                  hitPoint.z * scaleFactor
                );
                // Orient cursor's inner arrow toward the matched road direction
                const dir = bearingToWorldDir(match.bearingDeg);
                cursorMesh.rotation.y = Math.atan2(-dir.x, -dir.z);
                // Scale gently with distance so it remains cleanly legible far down the road (like Google Maps!)
                const visualScale = 0.85 + Math.min(2.6, clampedDist * 0.075);
                cursorMesh.scale.setScalar(visualScale);
                cursorMesh.visible = true;
                cursorTargetOpacity = 0.86;
                cursorVisibleOnRoad = true;
                currentMatchedLink = match.link;
                hoveredChevronIdxRef.current = match.chevronIdx;
                setHoverRoadLink(true);
                return match.link;
              }
            }
          }
        }

        cursorTargetOpacity = 0;
        cursorVisibleOnRoad = false;
        currentMatchedLink = null;
        hoveredChevronIdxRef.current = -1;
        setHoverRoadLink(false);
        return null;
      };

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

      // Multi-touch + mouse inertial drag, pinch-zoom & Google Maps click-on-road walking
      const activePointers = new Map<number, { x: number; y: number }>();
      let dragging = false;
      let downX = 0;
      let downY = 0;
      let downTime = 0;
      let movedPixels = 0;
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
          downX = e.clientX;
          downY = e.clientY;
          downTime = performance.now();
          movedPixels = 0;
          lastX = e.clientX;
          lastY = e.clientY;
          velYawRef.current = 0;
          velPitchRef.current = 0;
        } else if (activePointers.size === 2) {
          dragging = false;
          setIsDragging(false);
          lastPinchDist = getPinchDistance();
        }
      };

      const onPointerMove = (e: PointerEvent) => {
        if (!activePointers.has(e.pointerId)) {
          // Pure mouse hover -> glide Google Street View ground pancake cursor across road!
          if (e.pointerType === "mouse") {
            updateGroundCursorAtClientPos(e.clientX, e.clientY);
          }
          return;
        }

        if (!allowPanZoomRef.current) return;
        activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

        if (activePointers.size === 2) {
          const dist = getPinchDistance();
          if (lastPinchDist > 0 && dist > 0) {
            const delta = lastPinchDist - dist;
            targetFovRef.current = Math.max(22, Math.min(96, targetFovRef.current + delta * 0.16));
            baseFovBeforeStepRef.current = targetFovRef.current;
          }
          lastPinchDist = dist;
          return;
        }

        if (!dragging) return;
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        movedPixels += Math.hypot(dx, dy);
        if (movedPixels > 6) {
          setIsDragging(true);
          cursorTargetOpacity = 0;
        }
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
        const wasSingleClick =
          activePointers.size === 1 &&
          movedPixels < 8 &&
          performance.now() - downTime < 340 &&
          e.type === "pointerup";

        activePointers.delete(e.pointerId);
        if (activePointers.size < 2) lastPinchDist = 0;
        if (activePointers.size === 0) {
          dragging = false;
          setIsDragging(false);

          // Click or tap on road / chevron -> walk forward smoothly like Google Maps!
          if (wasSingleClick && allowMoveRef.current && !isSteppingRef.current) {
            const clickedLink = updateGroundCursorAtClientPos(e.clientX, e.clientY);
            if (clickedLink) {
              performStepToLink(clickedLink);
            }
          }
        } else if (activePointers.size === 1) {
          const remaining = Array.from(activePointers.values())[0];
          lastX = remaining.x;
          lastY = remaining.y;
          dragging = true;
        }
      };

      const onPointerLeave = () => {
        cursorTargetOpacity = 0;
        cursorVisibleOnRoad = false;
        currentMatchedLink = null;
        hoveredChevronIdxRef.current = -1;
        setHoverRoadLink(false);
      };

      const onWheel = (e: WheelEvent) => {
        if (!allowPanZoomRef.current) return;
        e.preventDefault();
        targetFovRef.current = Math.max(
          22,
          Math.min(96, targetFovRef.current + e.deltaY * 0.042)
        );
        baseFovBeforeStepRef.current = targetFovRef.current;
      };

      dom.style.touchAction = "none";
      dom.addEventListener("pointerdown", onPointerDown);
      dom.addEventListener("pointermove", onPointerMove);
      dom.addEventListener("pointerup", onPointerUpOrCancel);
      dom.addEventListener("pointercancel", onPointerUpOrCancel);
      dom.addEventListener("pointerleave", onPointerLeave);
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
        fovRef.current += (targetFovRef.current - fovRef.current) * 0.20;
        dollyOffsetRef.current.lerp(targetDollyRef.current, 0.16);

        if (Math.abs(camera.fov - fovRef.current) > 0.02) {
          camera.fov = fovRef.current;
          camera.updateProjectionMatrix();
        }

        const yawRad = THREE.MathUtils.degToRad(yawRef.current);
        const pitchRad = THREE.MathUtils.degToRad(pitchRef.current);

        camera.position.copy(dollyOffsetRef.current);
        lookTarget.set(
          camera.position.x - Math.cos(pitchRad) * Math.cos(yawRad),
          camera.position.y + Math.sin(pitchRad),
          camera.position.z - Math.cos(pitchRad) * Math.sin(yawRad)
        );
        camera.lookAt(lookTarget);

        // Animate smooth ground cursor opacity
        const nextOpacity =
          cursorMat.opacity + (cursorTargetOpacity - cursorMat.opacity) * 0.24;
        cursorMat.opacity = nextOpacity;
        cursorMesh.visible = nextOpacity > 0.02 || cursorVisibleOnRoad;

        // Animate road chevrons (subtle glow + scale pop when hovered or road direction aligned)
        const now = performance.now() * 0.004;
        for (let i = 0; i < chevronMeshesRef.current.length; i++) {
          const item = chevronMeshesRef.current[i];
          const isHov = hoveredChevronIdxRef.current === i && !dragging;
          const targetOp = isSteppingRef.current
            ? 0.2
            : isHov
            ? 0.98
            : 0.58 + Math.sin(now + i) * 0.08;
          const mat = item.mesh.material as THREE.MeshBasicMaterial;
          mat.opacity += (targetOp - mat.opacity) * 0.22;
          const targetS = isHov ? 1.24 : 1.0;
          const curS = item.mesh.scale.x;
          item.mesh.scale.setScalar(curS + (targetS - curS) * 0.2);
        }

        renderer.render(scene, camera);

        const trueCompass = normalizeDeg(panoHeadingRef.current + yawRef.current);
        const roundedH = Math.round(trueCompass * 2) / 2;
        const roundedF = Math.round(fovRef.current);
        if (
          Math.abs(roundedH - lastReportedRef.current.heading) >= 0.5 ||
          roundedF !== lastReportedRef.current.fov
        ) {
          lastReportedRef.current = { heading: roundedH, fov: roundedF };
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
        dom.removeEventListener("pointerleave", onPointerLeave);
        dom.removeEventListener("wheel", onWheel);
        for (const item of chevronMeshesRef.current) {
          (item.mesh.material as THREE.Material).dispose();
          item.mesh.geometry.dispose();
        }
        chevronMeshesRef.current = [];
        chevronTex.dispose();
        cursorTex.dispose();
        cursorGeo.dispose();
        cursorMat.dispose();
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
        chevronGroupRef.current = null;
        chevronTexRef.current = null;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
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

        const canvas = canvasRef.current || document.createElement("canvas");
        canvasRef.current = canvas;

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
        await stitchZoomLevel(1);
        if (myGen !== loadGenRef.current) return;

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
      <div className="relative h-full w-full overflow-hidden bg-[#0E2A3B] select-none">
        {/* Full-bleed Google Street View 3D Sphere + Road-Plane Cursor & Chevrons */}
        <div
          ref={mountRef}
          className={`h-full w-full ${
            !allowPanZoom
              ? "cursor-default"
              : isDragging
              ? "cursor-grabbing"
              : hoverRoadLink
              ? "cursor-pointer"
              : "cursor-grab"
          }`}
        />

        {/* Subtle top gradient scrim so compass & top HUD remain legible against bright Indonesian skies */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-24"
          style={{
            background:
              "linear-gradient(180deg, rgba(14,42,59,0.58) 0%, rgba(14,42,59,0.16) 55%, rgba(14,42,59,0) 100%)",
          }}
        />

        {/* NMPZ subtle indicator */}
        {!allowPanZoom && (
          <div className="pointer-events-none absolute bottom-6 left-1/2 -translate-x-1/2 flex items-center gap-2 rounded-xl bg-[#0E2A3B]/90 border-2 border-[#FFB800]/60 px-3.5 py-1.5 text-xs font-bold tracking-wide text-[#FAF6EE] shadow-lg">
            <Lock className="h-3.5 w-3.5 text-[#FFB800]" />
            <span>NMPZ — Kamera Terkunci</span>
          </div>
        )}

        {/* Quiet top progress shimmer bar while sharpening 4K tiles or gliding along road */}
        {(isSharpening || isStepping) && (
          <div className="pointer-events-none absolute inset-x-0 top-0 z-40 h-[3px] overflow-hidden bg-white/15">
            <div className="jn-indeterminate-bar h-full w-1/3 bg-[#FFB800]" />
          </div>
        )}

        {/* WebGL recovery notice */}
        {contextLost && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#0E2A3B]/94 px-6 text-center">
            <div className="max-w-sm space-y-2 rounded-2xl bg-[#FAF6EE] p-5 text-[#0E2A3B] shadow-2xl">
              <p className="text-sm font-bold">Memulihkan tampilan 360°...</p>
              <p className="text-xs text-[#4A6475]">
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
