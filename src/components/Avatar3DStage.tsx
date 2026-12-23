"use client";

import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { AvatarConfig } from "@/lib/avatar";
import {
  animateVoxelRig,
  buildVoxelCharacter3D,
  BuiltVoxelRig,
} from "@/lib/avatar3dBuilder";

interface Avatar3DStageProps {
  config: AvatarConfig;
  animation?: "idle" | "celebrate" | "battle" | 0 | 1 | 2;
  interactive?: boolean;
  showPedestal?: boolean;
  autoSpin?: boolean;
  className?: string;
}

export default function Avatar3DStage({
  config,
  animation,
  interactive = true,
  showPedestal = true,
  autoSpin = false,
  className = "",
}: Avatar3DStageProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const rigRef = useRef<BuiltVoxelRig | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const effectiveAnim = animation !== undefined ? animation : config.pose ?? 0;
  const animationRef = useRef(effectiveAnim);
  const autoSpinRef = useRef(autoSpin);
  const spinVelRef = useRef(0);
  const userRotYRef = useRef(-0.26);

  useEffect(() => {
    animationRef.current = effectiveAnim;
  }, [effectiveAnim]);

  useEffect(() => {
    autoSpinRef.current = autoSpin;
  }, [autoSpin]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(
      36,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      40
    );
    camera.position.set(0, 1.72, 4.65);
    camera.lookAt(0, 1.24, 0);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);

    // Clean sunlit studio lighting (crisp, natural, zero neon glow)
    scene.add(new THREE.AmbientLight(0xffffff, 0.72));
    scene.add(new THREE.HemisphereLight(0xfffbeb, 0xdbeafe, 0.78));

    const key = new THREE.DirectionalLight(0xfffaf0, 1.25);
    key.position.set(5, 10, 6);
    scene.add(key);

    const fill = new THREE.DirectionalLight(0xe0f2fe, 0.52);
    fill.position.set(-6, 4, 4);
    scene.add(fill);

    const rim = new THREE.DirectionalLight(0xfde68a, 0.45);
    rim.position.set(0, 5, -7);
    scene.add(rim);

    // Simple, clean sunlit pedestal disc
    const pedestalGroup = new THREE.Group();
    const pedGeos: THREE.BufferGeometry[] = [];
    const pedMats: THREE.Material[] = [];

    if (showPedestal) {
      const baseGeo = new THREE.CylinderGeometry(1.02, 1.12, 0.14, 48);
      const baseMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.72,
        metalness: 0.05,
      });
      const baseMesh = new THREE.Mesh(baseGeo, baseMat);
      baseMesh.position.y = -0.07;
      pedestalGroup.add(baseMesh);

      const ringGeo = new THREE.TorusGeometry(1.02, 0.022, 12, 64);
      const ringMat = new THREE.MeshStandardMaterial({
        color: 0xff5a36,
        roughness: 0.45,
        metalness: 0.1,
      });
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.rotation.x = Math.PI / 2;
      ringMesh.position.y = 0.004;
      pedestalGroup.add(ringMesh);

      pedGeos.push(baseGeo, ringGeo);
      pedMats.push(baseMat, ringMat);
      scene.add(pedestalGroup);
    }

    const ro = new ResizeObserver(() => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    const dom = renderer.domElement;
    let dragging = false;
    let lastX = 0;

    const onDown = (e: PointerEvent) => {
      if (!interactive) return;
      dragging = true;
      lastX = e.clientX;
      spinVelRef.current = 0;
      try {
        dom.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      lastX = e.clientX;
      userRotYRef.current += dx * 0.014;
      spinVelRef.current = dx * 0.008;
    };
    const onUp = () => {
      dragging = false;
    };

    dom.style.touchAction = interactive ? "pan-y" : "auto";
    if (interactive) {
      dom.addEventListener("pointerdown", onDown);
      dom.addEventListener("pointermove", onMove);
      dom.addEventListener("pointerup", onUp);
      dom.addEventListener("pointercancel", onUp);
    }

    let rafId = 0;
    let lastMs = performance.now();
    const startMs = lastMs;

    const loop = (now: number) => {
      rafId = requestAnimationFrame(loop);
      const dt = Math.min(0.05, Math.max(0.001, (now - lastMs) / 1000));
      lastMs = now;
      const t = (now - startMs) * 0.001;

      if (!dragging) {
        if (Math.abs(spinVelRef.current) > 0.0005) {
          userRotYRef.current += spinVelRef.current;
          spinVelRef.current *= 0.92;
        } else if (autoSpinRef.current) {
          userRotYRef.current += dt * 0.42;
        } else {
          userRotYRef.current += Math.sin(t * 0.55) * 0.0012;
        }
      }

      const rig = rigRef.current;
      if (rig) {
        rig.root.rotation.y = userRotYRef.current;
        animateVoxelRig(rig, t, dt, animationRef.current);
      }

      if (showPedestal) {
        pedestalGroup.rotation.y = t * 0.28;
      }

      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      if (interactive) {
        dom.removeEventListener("pointerdown", onDown);
        dom.removeEventListener("pointermove", onMove);
        dom.removeEventListener("pointerup", onUp);
        dom.removeEventListener("pointercancel", onUp);
      }
      if (rigRef.current) {
        scene.remove(rigRef.current.root);
        rigRef.current.dispose();
        rigRef.current = null;
      }
      pedGeos.forEach((g) => g.dispose());
      pedMats.forEach((m) => m.dispose());
      renderer.dispose();
      if (dom.parentNode === container) container.removeChild(dom);
      sceneRef.current = null;
    };
  }, [interactive, showPedestal]);

  // Swap voxel rig cleanly whenever character or customization changes
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (rigRef.current) {
      scene.remove(rigRef.current.root);
      rigRef.current.dispose();
    }
    const nextRig = buildVoxelCharacter3D(config);
    scene.add(nextRig.root);
    rigRef.current = nextRig;
  }, [config]);

  return (
    <div
      ref={mountRef}
      className={`relative select-none ${
        interactive ? "cursor-grab active:cursor-grabbing" : ""
      } ${className}`}
      title={interactive ? "Geser untuk memutar karakter 3D 360°" : undefined}
    />
  );
}
