"use client";

import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { AvatarConfig } from "@/lib/avatar";
import { buildCartoonAvatar3D, BuiltAvatarRig } from "@/lib/avatar3dBuilder";

interface Avatar3DStageProps {
  config: AvatarConfig;
  animation?: "idle" | "celebrate" | "battle";
  interactive?: boolean;
  showPedestal?: boolean;
  className?: string;
}

export default function Avatar3DStage({
  config,
  animation = "idle",
  interactive = true,
  showPedestal = true,
  className = "",
}: Avatar3DStageProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const rigRef = useRef<BuiltAvatarRig | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const animationRef = useRef(animation);
  const spinVelRef = useRef(0);
  const userRotYRef = useRef(-0.28);

  useEffect(() => {
    animationRef.current = animation;
  }, [animation]);

  // Mount Three.js stage once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(
      34,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      30
    );
    camera.position.set(0, 1.55, 4.35);
    camera.lookAt(0, 1.05, 0);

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
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);

    // Bright tropical studio lighting
    const hemi = new THREE.HemisphereLight(0xfff9ec, 0x164e63, 1.4);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xffffff, 1.45);
    key.position.set(3.2, 5.2, 4.2);
    scene.add(key);

    const rim = new THREE.DirectionalLight(0xffb800, 0.85);
    rim.position.set(-3.4, 2.8, -2.8);
    scene.add(rim);

    // Stylized Nusantara Compass Pedestal
    const pedestalGroup = new THREE.Group();
    const pedGeos: THREE.BufferGeometry[] = [];
    const pedMats: THREE.Material[] = [];

    if (showPedestal) {
      const baseGeo = new THREE.CylinderGeometry(0.95, 1.06, 0.16, 36);
      const baseMat = new THREE.MeshStandardMaterial({
        color: "#0E2A3B",
        roughness: 0.4,
        metalness: 0.12,
      });
      const baseMesh = new THREE.Mesh(baseGeo, baseMat);
      baseMesh.position.y = -0.06;
      pedestalGroup.add(baseMesh);

      const ringGeo = new THREE.TorusGeometry(0.92, 0.04, 12, 36);
      const ringMat = new THREE.MeshStandardMaterial({
        color: "#FFB800",
        roughness: 0.25,
        metalness: 0.4,
      });
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.rotation.x = Math.PI / 2;
      ringMesh.position.y = 0.025;
      pedestalGroup.add(ringMesh);

      const topGeo = new THREE.CylinderGeometry(0.86, 0.86, 0.04, 36);
      const topMat = new THREE.MeshStandardMaterial({
        color: "#1B5E7A",
        roughness: 0.45,
        metalness: 0.05,
      });
      const topMesh = new THREE.Mesh(topGeo, topMat);
      topMesh.position.y = 0.02;
      pedestalGroup.add(topMesh);

      pedGeos.push(baseGeo, ringGeo, topGeo);
      pedMats.push(baseMat, ringMat, topMat);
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

    // Interactive drag-to-spin turntable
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
    const startT = performance.now();

    const loop = () => {
      rafId = requestAnimationFrame(loop);
      const t = (performance.now() - startT) * 0.001;
      const rig = rigRef.current;

      if (!dragging) {
        if (Math.abs(spinVelRef.current) > 0.0005) {
          userRotYRef.current += spinVelRef.current;
          spinVelRef.current *= 0.92;
        } else if (animationRef.current === "idle") {
          userRotYRef.current += Math.sin(t * 0.65) * 0.0018;
        }
      }

      if (rig) {
        rig.root.rotation.y = userRotYRef.current;

        if (animationRef.current === "celebrate") {
          const hop = Math.abs(Math.sin(t * 5.2));
          rig.bodyGroup.position.y = hop * 0.28;
          rig.leftArm.rotation.z = -2.45 + Math.sin(t * 10) * 0.22;
          rig.rightArm.rotation.z = 2.45 - Math.sin(t * 10) * 0.22;
          rig.headGroup.rotation.z = Math.sin(t * 5.2) * 0.1;
          rig.leftLeg.rotation.x = hop * 0.25;
          rig.rightLeg.rotation.x = -hop * 0.25;
        } else if (animationRef.current === "battle") {
          rig.bodyGroup.position.y = Math.sin(t * 4.5) * 0.05;
          rig.leftArm.rotation.z = -0.35 + Math.sin(t * 4.5) * 0.1;
          rig.rightArm.rotation.z = 0.55 - Math.sin(t * 4.5) * 0.12;
          rig.headGroup.rotation.y = Math.sin(t * 2.2) * 0.12;
          rig.leftLeg.rotation.x = 0;
          rig.rightLeg.rotation.x = 0;
        } else {
          // Charming idle breathing & gentle wave sway
          rig.bodyGroup.position.y = Math.sin(t * 2.2) * 0.035;
          rig.headGroup.rotation.z = Math.sin(t * 1.4) * 0.045;
          rig.headGroup.rotation.x = Math.sin(t * 1.9) * 0.03;
          rig.leftArm.rotation.z = -0.06 + Math.sin(t * 2.2) * 0.06;
          rig.rightArm.rotation.z = 0.06 - Math.sin(t * 2.2) * 0.06;
          rig.leftLeg.rotation.x = 0;
          rig.rightLeg.rotation.x = 0;
        }
      }

      if (showPedestal) {
        pedestalGroup.rotation.y = t * 0.25;
      }

      renderer.render(scene, camera);
    };
    loop();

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

  // Swap avatar rig live whenever customization changes
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (rigRef.current) {
      scene.remove(rigRef.current.root);
      rigRef.current.dispose();
    }
    const nextRig = buildCartoonAvatar3D(config);
    scene.add(nextRig.root);
    rigRef.current = nextRig;
  }, [config]);

  return (
    <div
      ref={mountRef}
      className={`relative select-none ${interactive ? "cursor-grab active:cursor-grabbing" : ""} ${className}`}
      title={interactive ? "Geser untuk memutar karakter 3D" : undefined}
    />
  );
}
