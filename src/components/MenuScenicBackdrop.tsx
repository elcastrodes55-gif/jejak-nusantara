"use client";

import React, { useEffect, useRef } from "react";
import * as THREE from "three";

// Iconic verified 2026 Google Street View Indonesian city vistas (Manado Boulevard, Yogyakarta Malioboro, Jakarta, Makassar)
const SCENIC_PANOS = [
  "sf-r8BUp0JkdxAC90omNfw", // Manado Boulevard Piere Tendean
  "7wNavPiZSsX9Mqwp42ZZ0g", // Yogyakarta Malioboro
  "URW4zVlcyPlA8UvGEJPiiA", // Jakarta Pusat
];

/**
 * Full-bleed living atmospheric 360° Indonesian backdrop for the Steam-style Main Menu.
 * Loads lightweight Zoom 2 Google Street View tiles and slowly orbits at 1.4°/sec behind a dark cinematic scrim.
 */
export default function MenuScenicBackdrop() {
  const mountRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let disposed = false;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: "low-power",
        alpha: false,
      });
    } catch {
      return;
    }

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0d1015);
    const camera = new THREE.PerspectiveCamera(
      68,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      1000
    );

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);

    const geometry = new THREE.SphereGeometry(400, 48, 32);
    geometry.scale(-1, 1, 1);
    const material = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
    });
    const mesh = new THREE.Mesh(geometry, material);
    scene.add(mesh);

    let texture: THREE.CanvasTexture | null = null;
    const chosenPano = SCENIC_PANOS[Math.floor(Math.random() * SCENIC_PANOS.length)];

    // Load 4x2 Zoom 2 tiles (2048x1024) smoothly in background
    (async () => {
      const canvas = document.createElement("canvas");
      canvas.width = 2048;
      canvas.height = 1024;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const jobs: Promise<void>[] = [];
      let loadedAny = false;

      for (let y = 0; y < 2; y++) {
        for (let x = 0; x < 4; x++) {
          jobs.push(
            new Promise<void>((resolve) => {
              const img = new Image();
              img.crossOrigin = "anonymous";
              img.onload = () => {
                if (!disposed) {
                  ctx.drawImage(img, x * 512, y * 512, 512, 512);
                  loadedAny = true;
                }
                resolve();
              };
              img.onerror = () => resolve();
              img.src = `https://streetviewpixels-pa.googleapis.com/v1/tile?cb_client=apiv3&panoid=${chosenPano}&output=tile&x=${x}&y=${y}&zoom=2&nbt=1&fover=2`;
            })
          );
        }
      }

      await Promise.all(jobs);
      if (disposed || !loadedAny) return;

      texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.minFilter = THREE.LinearFilter;
      texture.magFilter = THREE.LinearFilter;
      texture.generateMipmaps = false;
      material.map = texture;
      material.needsUpdate = true;
    })();

    const ro = new ResizeObserver(() => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    let rafId = 0;
    let yaw = -25;
    let lastTs = performance.now();
    const lookTarget = new THREE.Vector3();

    const loop = (now: number) => {
      rafId = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      if (material.map && material.opacity < 1) {
        material.opacity = Math.min(1, material.opacity + dt * 0.9);
      }

      yaw += dt * 1.6;
      const yawRad = THREE.MathUtils.degToRad(yaw);
      const pitchRad = THREE.MathUtils.degToRad(4);
      lookTarget.set(
        -Math.cos(pitchRad) * Math.cos(yawRad),
        Math.sin(pitchRad),
        -Math.cos(pitchRad) * Math.sin(yawRad)
      );
      camera.lookAt(lookTarget);
      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(loop);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      texture?.dispose();
      geometry.dispose();
      material.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden bg-[#DDF4F5]">
      <div ref={mountRef} className="h-full w-full scale-[1.03] brightness-[0.96] saturate-[1.08]" />
      {/* Sunlit Nusantara coastal scrim: bright warm cream left for crisp tactile menu, sunlit live 360° Indonesia vista on right */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(102deg, rgba(250,246,238,0.95) 0%, rgba(250,246,238,0.88) 42%, rgba(221,244,245,0.44) 72%, rgba(14,42,59,0.28) 100%)",
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(180deg, rgba(250,246,238,0.42) 0%, rgba(250,246,238,0) 26%, rgba(14,42,59,0.08) 78%, rgba(14,42,59,0.34) 100%)",
        }}
      />
    </div>
  );
}
