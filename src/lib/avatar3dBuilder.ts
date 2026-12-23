import * as THREE from "three";
import { AvatarConfig, sanitizeAvatar } from "./avatar";

const V = 0.085;

export interface FeatherJoint {
  basePivot: THREE.Group;
  tipPivot: THREE.Group;
  restX: number;
  restZ: number;
  velX: number;
  velZ: number;
  curX: number;
  curZ: number;
  phase: number;
}

export interface BuiltVoxelRig {
  character: AvatarConfig["character"];
  root: THREE.Group;
  baseHipY: number;
  hip: THREE.Group;
  torso: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  lShoulder: THREE.Group;
  lElbow: THREE.Group;
  lHand: THREE.Group;
  rShoulder: THREE.Group;
  rElbow: THREE.Group;
  rHand: THREE.Group;
  lHip: THREE.Group;
  lKnee: THREE.Group;
  lFoot: THREE.Group;
  rHip: THREE.Group;
  rKnee: THREE.Group;
  rFoot: THREE.Group;
  eyelids: THREE.Mesh[];
  feathers: FeatherJoint[];
  dispose: () => void;
}

function seededRand(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function darkenHex(hex: string, amount = 0.1): number {
  return new THREE.Color(hex).offsetHSL(0, 0.02, -amount).getHex();
}

export function buildVoxelCharacter3D(rawConfig: AvatarConfig): BuiltVoxelRig {
  const cfg = sanitizeAvatar(rawConfig);
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };

  const makePixelTexture = (
    w: number,
    h: number,
    drawFn: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
  ) => {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d")!;
    ctx.imageSmoothingEnabled = false;
    drawFn(ctx, w, h);
    const tex = trackTex(new THREE.CanvasTexture(canvas));
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  const makeNoiseMat = (baseHex: number | string, variance: number, seed: number, roughness = 0.78) => {
    const base = new THREE.Color(baseHex);
    const rng = seededRand(seed);
    const tex = makePixelTexture(16, 16, (ctx, w, h) => {
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const d = (rng() - 0.5) * variance;
          const c = base.clone().offsetHSL(0, 0, d);
          ctx.fillStyle = "#" + c.getHexString();
          ctx.fillRect(x, y, 1, 1);
        }
      }
    });
    return trackMat(new THREE.MeshStandardMaterial({ map: tex, roughness, metalness: 0.05 }));
  };

  const addBox = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    x = 0,
    y = 0,
    z = 0
  ) => {
    const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * V, h * V, d * V)), mat);
    mesh.position.set(x * V, y * V, z * V);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  const makeDistressedJeansMat = () => {
    const rng = seededRand(404);
    const tex = makePixelTexture(16, 24, (ctx, w, h) => {
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const fade = y > 6 && y < 17 && x > 3 && x < 12 ? 0.1 : 0;
          const seam = x === 0 || x === w - 1 ? -0.06 : 0;
          const grain = (rng() - 0.5) * 0.09;
          const c = new THREE.Color(0x3a5878).offsetHSL(0, -fade * 0.4, fade + seam + grain);
          ctx.fillStyle = "#" + c.getHexString();
          ctx.fillRect(x, y, 1, 1);
        }
      }
      ctx.fillStyle = cfg.skin;
      ctx.fillRect(4, 11, 8, 3);
      ctx.fillStyle = "#cbd5e1";
      ctx.fillRect(3, 11, 10, 1);
      ctx.fillRect(5, 13, 6, 1);
      ctx.fillStyle = "#94a3b8";
      ctx.fillRect(4, 10, 8, 1);
      ctx.fillStyle = "#cbd5e1";
      ctx.fillRect(5, 6, 5, 1);
    });
    return trackMat(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, metalness: 0.02 }));
  };

  const makeRippedTeeMat = () => {
    const rng = seededRand(505);
    const baseColor = new THREE.Color(cfg.outfit);
    const tex = makePixelTexture(16, 16, (ctx, w, h) => {
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const d = (rng() - 0.5) * 0.05;
          const c = baseColor.clone().offsetHSL(0, 0, d);
          ctx.fillStyle = "#" + c.getHexString();
          ctx.fillRect(x, y, 1, 1);
        }
      }
      ctx.fillStyle = cfg.skin;
      ctx.fillRect(3, 11, 3, 2);
      ctx.fillRect(10, 5, 3, 1);
      ctx.fillStyle = "#475569";
      ctx.fillRect(2, 10, 4, 1);
      ctx.fillRect(10, 4, 3, 1);
      ctx.fillRect(11, 13, 3, 2);
      ctx.fillStyle = cfg.accent;
      ctx.fillRect(5, 4, 6, 1);
      ctx.fillRect(6, 6, 4, 1);
    });
    return trackMat(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.86, metalness: 0.03 }));
  };

  const makeKabasaranTenunMat = () => {
    const rng = seededRand(707);
    const baseColor = new THREE.Color(cfg.outfit);
    const tex = makePixelTexture(16, 16, (ctx, w, h) => {
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const d = (rng() - 0.5) * 0.05;
          const c = baseColor.clone().offsetHSL(0, 0, d);
          ctx.fillStyle = "#" + c.getHexString();
          ctx.fillRect(x, y, 1, 1);
        }
      }
      ctx.fillStyle = "#18181b";
      ctx.fillRect(0, 2, 16, 2);
      ctx.fillRect(0, 12, 16, 2);
      ctx.fillStyle = cfg.accent;
      for (let x = 0; x < 16; x += 2) {
        ctx.fillRect(x, 2, 1, 1);
        ctx.fillRect(x + 1, 3, 1, 1);
        ctx.fillRect(x, 12, 1, 1);
        ctx.fillRect(x + 1, 13, 1, 1);
      }
      const drawDiamond = (cx: number, cy: number) => {
        ctx.fillStyle = cfg.accent;
        ctx.fillRect(cx, cy - 2, 1, 1);
        ctx.fillRect(cx - 1, cy - 1, 3, 1);
        ctx.fillRect(cx - 2, cy, 5, 1);
        ctx.fillRect(cx - 1, cy + 1, 3, 1);
        ctx.fillRect(cx, cy + 2, 1, 1);
        ctx.fillStyle = "#18181b";
        ctx.fillRect(cx, cy, 1, 1);
      };
      drawDiamond(4, 7);
      drawDiamond(12, 7);
    });
    return trackMat(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.72, metalness: 0.14 }));
  };

  const makeKelungMat = () => {
    const tex = makePixelTexture(16, 24, (ctx, w, h) => {
      ctx.fillStyle = "#3b2416";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#18181b";
      ctx.fillRect(1, 1, 14, 22);
      ctx.fillStyle = cfg.outfit;
      ctx.fillRect(2, 2, 12, 20);
      ctx.fillStyle = "#f8fafc";
      ctx.fillRect(7, 3, 2, 18);
      ctx.fillStyle = cfg.accent;
      for (let y = 4; y < 20; y += 4) {
        ctx.fillRect(4, y, 8, 1);
        ctx.fillRect(5, y + 1, 6, 1);
      }
      ctx.fillStyle = "#18181b";
      ctx.fillRect(5, 9, 6, 6);
      ctx.fillStyle = cfg.accent;
      ctx.fillRect(6, 10, 4, 4);
      ctx.fillStyle = cfg.outfit;
      ctx.fillRect(7, 11, 2, 2);
    });
    return trackMat(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.65, metalness: 0.15 }));
  };

  const makeNavyPoloMat = () => {
    const rng = seededRand(909);
    const baseColor = new THREE.Color(cfg.outfit);
    const darkTone = baseColor.clone().offsetHSL(0, 0, -0.07);
    const tex = makePixelTexture(16, 16, (ctx, w, h) => {
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const pique = (x + y) % 2 === 0 ? 0.025 : -0.015;
          const d = (rng() - 0.5) * 0.03 + pique;
          const c = baseColor.clone().offsetHSL(0, 0, d);
          ctx.fillStyle = "#" + c.getHexString();
          ctx.fillRect(x, y, 1, 1);
        }
      }
      ctx.fillStyle = "#" + darkTone.getHexString();
      ctx.fillRect(7, 0, 2, 6);
      ctx.fillStyle = "#e2e8f0";
      ctx.fillRect(7, 2, 1, 1);
      ctx.fillRect(7, 4, 1, 1);
      ctx.fillStyle = "#" + darkTone.getHexString();
      ctx.fillRect(10, 5, 4, 4);
      ctx.fillStyle = cfg.accent;
      ctx.fillRect(11, 6, 2, 2);
    });
    return trackMat(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.82, metalness: 0.03 }));
  };

  const makeNeatJeansMat = () => {
    const rng = seededRand(808);
    const tex = makePixelTexture(16, 24, (ctx, w, h) => {
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const twill = (x + y) % 3 === 0 ? 0.025 : -0.01;
          const seam = x === 0 || x === w - 1 ? -0.04 : 0;
          const d = (rng() - 0.5) * 0.04 + twill + seam;
          const c = new THREE.Color(0x284770).offsetHSL(0, 0, d);
          ctx.fillStyle = "#" + c.getHexString();
          ctx.fillRect(x, y, 1, 1);
        }
      }
      ctx.fillStyle = "#ca8a04";
      ctx.fillRect(0, 22, 16, 1);
    });
    return trackMat(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.84, metalness: 0.03 }));
  };

  const makeClipboardPaperMat = () => {
    const tex = makePixelTexture(16, 20, (ctx, w, h) => {
      ctx.fillStyle = "#f8fafc";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#1e3a8a";
      ctx.fillRect(2, 2, 12, 2);
      ctx.fillStyle = "#64748b";
      for (let y = 6; y <= 16; y += 3) ctx.fillRect(5, y, 9, 1);
      ctx.fillStyle = "#16a34a";
      ctx.fillRect(2, 6, 2, 1);
      ctx.fillRect(2, 9, 2, 1);
      ctx.fillRect(2, 12, 2, 1);
      ctx.fillStyle = "#dc2626";
      ctx.fillRect(2, 15, 2, 1);
    });
    return trackMat(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, metalness: 0.0 }));
  };

  // ==================== 11-JOINT ARTICULATED SKELETON ====================
  const shoulderX = cfg.character === "kabasaran" ? 4.3 : cfg.character === "pala" ? 4.25 : 4.0;
  const legX = cfg.character === "kabasaran" ? 1.85 : cfg.character === "pala" ? 1.75 : 1.65;

  const root = new THREE.Group();
  const hipHeight = 11.2;
  const hip = new THREE.Group();
  hip.position.set(0, hipHeight * V, 0);
  root.add(hip);

  const torso = new THREE.Group();
  torso.position.set(0, 1.0 * V, 0);
  hip.add(torso);

  const neck = new THREE.Group();
  neck.position.set(0, 7.2 * V, 0);
  torso.add(neck);

  const head = new THREE.Group();
  head.position.set(0, 1.0 * V, 0);
  neck.add(head);

  const lShoulder = new THREE.Group();
  lShoulder.position.set(shoulderX * V, 6.2 * V, 0);
  torso.add(lShoulder);
  const lElbow = new THREE.Group();
  lElbow.position.set(0, -4.0 * V, 0);
  lShoulder.add(lElbow);
  const lHand = new THREE.Group();
  lHand.position.set(0, -3.6 * V, 0);
  lElbow.add(lHand);

  const rShoulder = new THREE.Group();
  rShoulder.position.set(-shoulderX * V, 6.2 * V, 0);
  torso.add(rShoulder);
  const rElbow = new THREE.Group();
  rElbow.position.set(0, -4.0 * V, 0);
  rShoulder.add(rElbow);
  const rHand = new THREE.Group();
  rHand.position.set(0, -3.6 * V, 0);
  rElbow.add(rHand);

  const lHip = new THREE.Group();
  lHip.position.set(legX * V, -0.4 * V, 0);
  hip.add(lHip);
  const lKnee = new THREE.Group();
  lKnee.position.set(0, -5.0 * V, 0);
  lHip.add(lKnee);
  const lFoot = new THREE.Group();
  lFoot.position.set(0, -4.6 * V, 0);
  lKnee.add(lFoot);

  const rHip = new THREE.Group();
  rHip.position.set(-legX * V, -0.4 * V, 0);
  hip.add(rHip);
  const rKnee = new THREE.Group();
  rKnee.position.set(0, -5.0 * V, 0);
  rHip.add(rKnee);
  const rFoot = new THREE.Group();
  rFoot.position.set(0, -4.6 * V, 0);
  rKnee.add(rFoot);

  const eyelids: THREE.Mesh[] = [];
  const feathers: FeatherJoint[] = [];

  const skinMat = makeNoiseMat(cfg.skin, 0.05, 11, 0.75);
  const skinDarkMat = makeNoiseMat(darkenHex(cfg.skin, 0.09), 0.04, 12, 0.78);
  const whiteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 }));
  const pupilMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.18 }));

  const buildStyledHead = (
    browMat: THREE.Material,
    opts: { browTilt?: number; smirk?: boolean; fierceMouth?: boolean }
  ) => {
    addBox(neck, 2.8, 1.8, 2.6, skinDarkMat, 0, 0.4, 0);
    addBox(head, 7.6, 7.8, 7.2, skinMat, 0, 3.9, 0);
    addBox(head, 1.0, 2.2, 1.4, skinMat, 4.1, 3.7, -0.2);
    addBox(head, 1.0, 2.2, 1.4, skinMat, -4.1, 3.7, -0.2);
    addBox(head, 0.5, 1.2, 0.6, skinDarkMat, 4.15, 3.6, 0.25);
    addBox(head, 0.5, 1.2, 0.6, skinDarkMat, -4.15, 3.6, 0.25);
    addBox(head, 1.2, 1.5, 0.9, skinDarkMat, 0, 3.2, 3.85);

    // Expressive voxel eyes + blink eyelids
    [1.85, -1.85].forEach((ex, i) => {
      addBox(head, 1.9, 1.25, 0.35, whiteMat, ex, 4.1, 3.55);
      addBox(head, 1.05, 1.25, 0.42, pupilMat, i === 0 ? 1.65 : -1.65, 4.1, 3.58);
      addBox(head, 0.32, 0.32, 0.46, whiteMat, i === 0 ? 1.95 : -1.35, 4.42, 3.6);
      const lid = addBox(head, 2.0, 1.35, 0.5, skinMat, ex, 4.1, 3.59);
      lid.scale.y = 0.01;
      eyelids.push(lid);
    });

    const browTilt = opts.browTilt || 0;
    const lBrow = addBox(head, 2.1, 0.65, 0.5, browMat, 1.85, 5.15, 3.65);
    const rBrow = addBox(head, 2.1, 0.65, 0.5, browMat, -1.85, 5.15, 3.65);
    lBrow.rotation.z = browTilt;
    rBrow.rotation.z = -browTilt;

    const mouthMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xa16247, roughness: 0.8 }));
    if (opts.smirk) {
      addBox(head, 2.1, 0.42, 0.3, mouthMat, 0.25, 1.65, 3.55);
      addBox(head, 0.6, 0.42, 0.3, mouthMat, 1.35, 1.88, 3.55);
    } else if (opts.fierceMouth) {
      const darkMouth = trackMat(new THREE.MeshStandardMaterial({ color: 0x451a1a, roughness: 0.8 }));
      addBox(head, 2.6, 0.55, 0.32, darkMouth, 0, 1.55, 3.55);
      addBox(head, 2.0, 0.25, 0.34, whiteMat, 0, 1.7, 3.56);
    } else {
      addBox(head, 2.2, 0.42, 0.3, mouthMat, 0, 1.6, 3.55);
    }

    // Optional Voxel Eyewear
    if (cfg.eyewear === "shades") {
      const lensM = trackMat(new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.14, metalness: 0.45 }));
      const frameM = trackMat(new THREE.MeshStandardMaterial({ color: cfg.accent, roughness: 0.3, metalness: 0.5 }));
      addBox(head, 2.4, 1.55, 0.5, lensM, 1.85, 4.15, 3.85);
      addBox(head, 2.4, 1.55, 0.5, lensM, -1.85, 4.15, 3.85);
      addBox(head, 7.9, 0.38, 0.45, frameM, 0, 4.82, 3.85);
      addBox(head, 0.4, 0.35, 4.5, frameM, 3.85, 4.6, 1.6);
      addBox(head, 0.4, 0.35, 4.5, frameM, -3.85, 4.6, 1.6);
    } else if (cfg.eyewear === "round") {
      const frameM = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.3, metalness: 0.55 }));
      const glassM = trackMat(new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.36, roughness: 0.1 }));
      [1.85, -1.85].forEach((x) => {
        addBox(head, 2.35, 1.75, 0.3, frameM, x, 4.1, 3.8);
        addBox(head, 1.75, 1.15, 0.36, glassM, x, 4.1, 3.82);
      });
      addBox(head, 1.4, 0.3, 0.3, frameM, 0, 4.25, 3.82);
    } else if (cfg.eyewear === "visor") {
      const visorM = trackMat(
        new THREE.MeshStandardMaterial({
          color: cfg.accent,
          emissive: new THREE.Color(cfg.accent),
          emissiveIntensity: 0.35,
          roughness: 0.15,
          metalness: 0.65,
        })
      );
      addBox(head, 7.9, 1.6, 0.65, visorM, 0, 4.15, 3.88);
      addBox(head, 0.45, 0.9, 4.2, visorM, 3.88, 4.15, 1.9);
      addBox(head, 0.45, 0.9, 4.2, visorM, -3.88, 4.15, 1.9);
    }
  };

  const buildVoxelHand = (handPivot: THREE.Group, side: number) => {
    addBox(handPivot, 1.9, 1.7, 1.9, skinMat, 0, -0.4, 0);
    addBox(handPivot, 0.7, 0.9, 0.9, skinMat, -side * 0.95, -0.35, 0.75);
  };

  // ==================== 1. PEKS ====================
  if (cfg.character === "peks") {
    const hairMat = makeNoiseMat(0x18181b, 0.06, 13, 0.85);
    const hairTipMat = makeNoiseMat(0x3f2e22, 0.06, 14, 0.82);
    const teeMat = makeRippedTeeMat();
    const jeansMat = makeDistressedJeansMat();
    const beltMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.6 }));
    const silverMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.22, metalness: 0.85 }));
    const sneakerBlack = makeNoiseMat(0x18181b, 0.05, 15, 0.75);
    const sneakerWhite = trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65 }));
    const sneakerAccent = trackMat(new THREE.MeshStandardMaterial({ color: cfg.accent, roughness: 0.55 }));

    buildStyledHead(hairMat, { browTilt: 0.14, smirk: true });
    addBox(head, 0.45, 0.45, 0.45, silverMat, 4.4, 2.8, 0.2);

    addBox(head, 8.0, 1.8, 7.6, hairMat, 0, 7.5, -0.1);
    addBox(head, 8.0, 5.2, 1.4, hairMat, 0, 5.0, -3.4);
    addBox(head, 1.2, 3.6, 5.4, hairMat, 3.6, 5.8, -0.9);
    addBox(head, 1.2, 3.6, 5.4, hairMat, -3.6, 5.8, -0.9);

    const spikes: Array<[number, number, number, number, number, number, number, number, number, THREE.Material]> = [
      [0, 9.2, 2.2, 1.5, 2.4, 1.5, 0.25, 0, 0, hairTipMat],
      [-2.0, 9.0, 1.6, 1.4, 2.2, 1.4, 0.2, 0, 0.25, hairMat],
      [2.1, 9.0, 1.5, 1.4, 2.1, 1.4, 0.18, 0, -0.28, hairMat],
      [-0.8, 9.6, 0.2, 1.6, 2.8, 1.6, -0.1, 0, 0.12, hairTipMat],
      [1.2, 9.4, -0.3, 1.5, 2.5, 1.5, -0.12, 0, -0.18, hairMat],
      [-2.7, 8.7, -0.8, 1.4, 2.2, 1.5, -0.2, 0, 0.35, hairMat],
      [2.7, 8.6, -1.0, 1.4, 2.0, 1.5, -0.22, 0, -0.35, hairMat],
      [0, 9.1, -2.2, 1.8, 2.3, 1.6, -0.35, 0, 0, hairMat],
      [-1.7, 8.5, -2.6, 1.4, 1.9, 1.4, -0.38, 0, 0.2, hairMat],
      [1.7, 8.5, -2.6, 1.4, 1.9, 1.4, -0.38, 0, -0.2, hairMat],
      [-1.3, 6.6, 3.65, 1.4, 1.2, 0.7, 0.1, 0, 0.15, hairMat],
      [0.9, 6.4, 3.7, 1.2, 1.4, 0.7, 0.12, 0, -0.1, hairTipMat],
    ];
    spikes.forEach((s) => {
      const m = addBox(head, s[3], s[4], s[5], s[9], s[0], s[1], s[2]);
      m.rotation.set(s[6], s[7], s[8]);
    });

    addBox(hip, 6.4, 2.0, 3.6, jeansMat, 0, 0.2, 0);
    addBox(hip, 6.7, 0.7, 3.9, beltMat, 0, 1.0, 0);
    addBox(hip, 1.1, 0.8, 0.4, silverMat, 0, 1.0, 1.95);
    addBox(hip, 0.35, 0.35, 0.35, silverMat, -3.3, 0.2, 1.1);
    addBox(hip, 0.35, 0.35, 0.35, silverMat, -3.45, -0.4, 0.6);
    addBox(hip, 0.35, 0.35, 0.35, silverMat, -3.45, -0.6, 0.0);
    addBox(hip, 0.35, 0.35, 0.35, silverMat, -3.3, -0.2, -0.6);

    addBox(torso, 6.4, 6.9, 3.6, teeMat, 0, 3.7, 0);
    addBox(torso, 1.4, 0.7, 0.3, teeMat, -2.3, 0.0, 1.75);
    addBox(torso, 1.2, 0.9, 0.3, teeMat, 1.8, -0.1, 1.75);
    addBox(torso, 1.6, 0.6, 0.3, teeMat, 0.2, 0.1, -1.75);

    const buildArm = (sh: THREE.Group, el: THREE.Group, ha: THREE.Group, side: number) => {
      addBox(sh, 2.5, 2.7, 2.5, teeMat, 0, -1.0, 0);
      addBox(sh, 2.6, 0.45, 1.0, teeMat, side * 0.1, -2.4, 0.6);
      addBox(sh, 2.0, 2.2, 2.0, skinMat, 0, -3.1, 0);
      addBox(el, 1.9, 3.6, 1.9, skinMat, 0, -1.8, 0);
      if (side > 0) addBox(el, 2.1, 0.75, 2.1, beltMat, 0, -3.0, 0);
      buildVoxelHand(ha, side);
    };
    buildArm(lShoulder, lElbow, lHand, 1);
    buildArm(rShoulder, rElbow, rHand, -1);

    const buildLeg = (hipJ: THREE.Group, kneeJ: THREE.Group, footJ: THREE.Group) => {
      addBox(hipJ, 2.5, 5.2, 2.6, jeansMat, 0, -2.5, 0);
      addBox(kneeJ, 2.15, 4.7, 2.25, jeansMat, 0, -2.35, 0);
      addBox(footJ, 2.5, 1.5, 3.9, sneakerBlack, 0, -0.45, 0.65);
      addBox(footJ, 2.6, 0.55, 4.1, sneakerWhite, 0, -1.0, 0.65);
      addBox(footJ, 2.3, 0.6, 1.1, sneakerWhite, 0, -0.5, 2.25);
      addBox(footJ, 1.4, 0.25, 1.4, sneakerWhite, 0, 0.32, 1.2);
      addBox(footJ, 2.62, 0.45, 0.8, sneakerAccent, 0, -0.3, -0.4);
    };
    buildLeg(lHip, lKnee, lFoot);
    buildLeg(rHip, rKnee, rFoot);

    // Katana Voxel
    const katana = new THREE.Group();
    katana.position.set(0, -0.6 * V, 0.4 * V);
    katana.rotation.x = Math.PI * 0.46;
    rHand.add(katana);
    const tsukaMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.85 }));
    const wrapMat = trackMat(new THREE.MeshStandardMaterial({ color: cfg.accent, roughness: 0.7 }));
    const tsubaMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.35, metalness: 0.75 }));
    const bladeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.16, metalness: 0.92 }));
    const bladeBack = trackMat(new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.32, metalness: 0.78 }));
    addBox(katana, 0.75, 4.2, 0.85, tsukaMat, 0, -1.4, 0);
    for (let i = 0; i < 4; i++) addBox(katana, 0.82, 0.38, 0.92, wrapMat, 0, -2.7 + i * 0.9, 0);
    addBox(katana, 0.85, 0.4, 0.95, tsubaMat, 0, -3.6, 0);
    addBox(katana, 1.8, 0.38, 1.9, tsubaMat, 0, 0.85, 0);
    addBox(katana, 0.32, 4.5, 0.9, bladeMat, 0, 3.2, 0.05);
    addBox(katana, 0.3, 4.5, 0.85, bladeMat, 0, 7.6, 0.22);
    addBox(katana, 0.28, 3.8, 0.78, bladeMat, 0, 11.6, 0.48);
    addBox(katana, 0.26, 1.5, 0.52, bladeMat, 0, 14.1, 0.72);
    addBox(katana, 0.36, 12.2, 0.28, bladeBack, 0, 7.2, -0.2);
  }
  // ==================== 2. KABASARAN ====================
  else if (cfg.character === "kabasaran") {
    const hairMat = makeNoiseMat(0x111111, 0.05, 23, 0.88);
    const tenunMat = makeKabasaranTenunMat();
    const redSolid = makeNoiseMat(cfg.outfit, 0.05, 24, 0.76);
    const goldMat = trackMat(new THREE.MeshStandardMaterial({ color: cfg.accent, roughness: 0.32, metalness: 0.75 }));
    const blackMat = makeNoiseMat(0x18181b, 0.04, 25, 0.82);
    const boneMat = makeNoiseMat(0xf5f0e1, 0.05, 26, 0.72);
    const whiteFeather = trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.75 }));
    const redFeather = trackMat(new THREE.MeshStandardMaterial({ color: cfg.outfit, roughness: 0.72 }));
    const blackFeather = trackMat(new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.75 }));

    buildStyledHead(hairMat, { browTilt: 0.22, fierceMouth: true });
    addBox(head, 7.8, 3.8, 1.4, hairMat, 0, 4.4, -3.4);

    addBox(head, 8.2, 1.6, 7.8, redSolid, 0, 6.7, 0);
    addBox(head, 8.4, 0.45, 8.0, goldMat, 0, 6.1, 0);
    addBox(head, 8.4, 0.45, 8.0, goldMat, 0, 7.35, 0);
    addBox(head, 2.2, 2.0, 0.9, goldMat, 0, 7.9, 3.85);
    addBox(head, 1.1, 1.4, 1.1, redSolid, 0, 8.2, 4.05);
    addBox(head, 0.7, 1.8, 0.7, goldMat, -1.6, 8.3, 3.5);
    addBox(head, 0.7, 1.8, 0.7, goldMat, 1.6, 8.3, 3.5);

    const featherAnchor = new THREE.Group();
    featherAnchor.position.set(0, 7.6 * V, 0.2 * V);
    head.add(featherAnchor);

    const featherSpecs = [
      { x: 0, z: 0.4, angleZ: 0, angleX: -0.12, h: 6.4, mat: redFeather },
      { x: -1.1, z: 0.3, angleZ: 0.18, angleX: -0.1, h: 5.9, mat: whiteFeather },
      { x: 1.1, z: 0.3, angleZ: -0.18, angleX: -0.1, h: 5.9, mat: whiteFeather },
      { x: -2.1, z: 0.0, angleZ: 0.36, angleX: -0.06, h: 5.4, mat: blackFeather },
      { x: 2.1, z: 0.0, angleZ: -0.36, angleX: -0.06, h: 5.4, mat: blackFeather },
      { x: -2.9, z: -0.5, angleZ: 0.54, angleX: 0.04, h: 4.8, mat: redFeather },
      { x: 2.9, z: -0.5, angleZ: -0.54, angleX: 0.04, h: 4.8, mat: redFeather },
      { x: -0.8, z: -1.4, angleZ: 0.14, angleX: -0.32, h: 5.6, mat: blackFeather },
      { x: 0.8, z: -1.4, angleZ: -0.14, angleX: -0.32, h: 5.6, mat: whiteFeather },
    ];

    featherSpecs.forEach((f, idx) => {
      const basePivot = new THREE.Group();
      basePivot.position.set(f.x * V, 0, f.z * V);
      basePivot.rotation.set(f.angleX, 0, f.angleZ);
      featherAnchor.add(basePivot);

      const seg1H = f.h * 0.55;
      addBox(basePivot, 0.95, seg1H, 0.42, f.mat, 0, seg1H * 0.5, 0);

      const tipPivot = new THREE.Group();
      tipPivot.position.set(0, seg1H * V, 0);
      basePivot.add(tipPivot);

      const seg2H = f.h * 0.5;
      addBox(tipPivot, 0.72, seg2H, 0.34, f.mat, 0, seg2H * 0.48, -0.12);
      addBox(tipPivot, 0.45, 1.0, 0.28, idx % 2 === 0 ? goldMat : f.mat, 0, seg2H + 0.35, -0.25);

      feathers.push({
        basePivot,
        tipPivot,
        restX: f.angleX,
        restZ: f.angleZ,
        velX: 0,
        velZ: 0,
        curX: 0,
        curZ: 0,
        phase: idx * 0.65,
      });
    });

    addBox(torso, 6.8, 7.1, 3.8, tenunMat, 0, 3.7, 0);
    addBox(torso, 7.4, 0.8, 4.1, goldMat, 0, 6.85, 0);
    const sash = addBox(torso, 1.2, 7.6, 4.05, blackMat, 0, 3.8, 0);
    sash.rotation.z = 0.55;
    const sashGold = addBox(torso, 0.45, 7.6, 4.12, goldMat, 0, 3.8, 0);
    sashGold.rotation.z = 0.55;

    const necklace = new THREE.Group();
    necklace.position.set(0, 6.2 * V, 2.02 * V);
    torso.add(necklace);
    addBox(necklace, 4.8, 0.32, 0.25, blackMat, 0, 0.3, 0);
    addBox(necklace, 1.25, 1.25, 0.75, boneMat, 0, -0.55, 0.15);
    addBox(necklace, 0.85, 0.45, 0.65, boneMat, 0, -1.25, 0.12);
    addBox(necklace, 0.32, 0.32, 0.2, blackMat, -0.28, -0.45, 0.52);
    addBox(necklace, 0.32, 0.32, 0.2, blackMat, 0.28, -0.45, 0.52);
    [-1.4, -2.1, 1.4, 2.1].forEach((fx) => {
      const fang = addBox(necklace, 0.42, 1.15, 0.38, boneMat, fx, -0.35 + Math.abs(fx) * 0.12, 0.1);
      fang.rotation.z = fx < 0 ? 0.28 : -0.28;
    });

    addBox(hip, 6.9, 2.2, 4.0, tenunMat, 0, 0.2, 0);
    addBox(hip, 7.2, 0.85, 4.2, goldMat, 0, 1.1, 0);
    addBox(hip, 3.2, 3.6, 0.45, tenunMat, 0, -1.8, 2.05);
    addBox(hip, 3.4, 0.45, 0.5, goldMat, 0, -3.5, 2.05);
    addBox(hip, 3.4, 3.4, 0.45, tenunMat, 0, -1.7, -2.05);

    const buildArm = (sh: THREE.Group, el: THREE.Group, ha: THREE.Group, side: number) => {
      addBox(sh, 2.7, 2.6, 2.7, tenunMat, 0, -1.0, 0);
      addBox(sh, 2.8, 0.45, 2.8, goldMat, 0, -2.2, 0);
      addBox(sh, 2.15, 2.2, 2.15, skinMat, 0, -3.2, 0);
      addBox(el, 2.05, 3.6, 2.05, skinMat, 0, -1.8, 0);
      addBox(el, 2.25, 1.1, 2.25, redSolid, 0, -2.9, 0);
      addBox(el, 2.3, 0.3, 2.3, goldMat, 0, -2.45, 0);
      buildVoxelHand(ha, side);
    };
    buildArm(lShoulder, lElbow, lHand, 1);
    buildArm(rShoulder, rElbow, rHand, -1);

    const buildLeg = (hipJ: THREE.Group, kneeJ: THREE.Group, footJ: THREE.Group) => {
      addBox(hipJ, 2.75, 5.2, 2.85, redSolid, 0, -2.5, 0);
      addBox(kneeJ, 2.4, 2.5, 2.5, redSolid, 0, -1.2, 0);
      addBox(kneeJ, 2.35, 2.3, 2.4, blackMat, 0, -3.5, 0);
      addBox(kneeJ, 2.45, 0.35, 2.5, goldMat, 0, -2.4, 0);
      addBox(kneeJ, 2.45, 0.35, 2.5, goldMat, 0, -4.3, 0);
      addBox(footJ, 2.5, 0.7, 3.7, blackMat, 0, -0.95, 0.55);
      addBox(footJ, 2.2, 0.85, 3.2, skinMat, 0, -0.35, 0.55);
      addBox(footJ, 2.4, 0.35, 0.9, redSolid, 0, -0.1, 1.15);
    };
    buildLeg(lHip, lKnee, lFoot);
    buildLeg(rHip, rKnee, rFoot);

    // Santi sword & Kelung shield
    const santi = new THREE.Group();
    santi.position.set(0, -0.5 * V, 0.3 * V);
    santi.rotation.x = Math.PI * 0.45;
    rHand.add(santi);
    const woodMat = makeNoiseMat(0x5c341d, 0.05, 28, 0.78);
    const steelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.18, metalness: 0.9 }));
    addBox(santi, 0.8, 3.2, 0.9, woodMat, 0, -1.0, 0);
    addBox(santi, 1.0, 0.5, 1.3, goldMat, 0, -2.7, -0.2);
    addBox(santi, 1.9, 0.45, 1.4, goldMat, 0, 0.75, 0);
    addBox(santi, 0.32, 4.6, 1.05, steelMat, 0, 3.2, 0);
    addBox(santi, 0.3, 4.4, 1.25, steelMat, 0, 7.6, 0.08);
    addBox(santi, 0.28, 2.6, 1.0, steelMat, 0, 11.0, 0.15);
    addBox(santi, 0.26, 1.2, 0.55, steelMat, 0, 12.8, 0.2);

    const kelung = new THREE.Group();
    kelung.position.set(1.2 * V, -0.4 * V, 0.5 * V);
    kelung.rotation.y = Math.PI * 0.48;
    lHand.add(kelung);
    const kelungMat = makeKelungMat();
    addBox(kelung, 5.2, 9.6, 0.75, kelungMat, 0, 0.4, 0);
    addBox(kelung, 3.6, 1.5, 0.72, kelungMat, 0, 5.8, 0);
    addBox(kelung, 3.6, 1.5, 0.72, kelungMat, 0, -5.0, 0);
    addBox(kelung, 1.6, 1.6, 0.95, goldMat, 0, 0.4, 0.12);
    addBox(kelung, 0.6, 2.4, 0.8, woodMat, 0, 0.2, -0.65);
  }
  // ==================== 3. PALA ====================
  else {
    const hairMat = makeNoiseMat(0x1f242d, 0.06, 33, 0.86);
    const greyHairMat = makeNoiseMat(0x64748b, 0.05, 34, 0.85);
    const poloMat = makeNavyPoloMat();
    const poloCollarMat = makeNoiseMat(darkenHex(cfg.outfit, 0.07), 0.04, 35, 0.82);
    const jeansMat = makeNeatJeansMat();
    const beltMat = makeNoiseMat(0x3f2414, 0.05, 36, 0.65);
    const buckleMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.28, metalness: 0.82 }));
    const sandalLeather = makeNoiseMat(0x4a2c18, 0.05, 37, 0.72);
    const sandalSole = makeNoiseMat(0x1e1b18, 0.04, 38, 0.85);

    buildStyledHead(hairMat, { browTilt: -0.04 });

    // Iconic thick mustache
    addBox(head, 3.6, 1.05, 0.85, hairMat, 0, 2.25, 3.82);
    addBox(head, 0.85, 0.75, 0.75, hairMat, -1.95, 1.95, 3.72);
    addBox(head, 0.85, 0.75, 0.75, hairMat, 1.95, 1.95, 3.72);

    addBox(head, 8.0, 1.8, 7.6, hairMat, 0, 7.55, -0.05);
    addBox(head, 5.4, 0.9, 6.8, hairMat, 1.1, 8.5, 0.1);
    addBox(head, 7.9, 4.8, 1.3, hairMat, 0, 4.9, -3.45);
    addBox(head, 1.1, 2.8, 4.6, hairMat, 3.65, 5.8, -0.7);
    addBox(head, 1.1, 2.8, 4.6, hairMat, -3.65, 5.8, -0.7);
    addBox(head, 1.15, 0.9, 1.6, greyHairMat, 3.66, 4.8, 0.8);
    addBox(head, 1.15, 0.9, 1.6, greyHairMat, -3.66, 4.8, 0.8);

    addBox(hip, 6.9, 2.1, 4.1, jeansMat, 0, 0.2, 0);
    addBox(hip, 7.15, 0.8, 4.35, beltMat, 0, 1.05, 0);
    addBox(hip, 1.3, 0.95, 0.4, buckleMat, 0, 1.05, 2.15);

    addBox(torso, 6.9, 7.0, 4.1, poloMat, 0, 3.7, 0);
    addBox(torso, 4.4, 0.85, 3.6, poloCollarMat, 0, 7.25, -0.05);
    addBox(torso, 1.4, 0.9, 0.6, poloCollarMat, -1.25, 7.05, 1.9);
    addBox(torso, 1.4, 0.9, 0.6, poloCollarMat, 1.25, 7.05, 1.9);

    const penBodyMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.3, metalness: 0.6 }));
    const penCapMat = trackMat(new THREE.MeshStandardMaterial({ color: cfg.accent, roughness: 0.4 }));
    const penPocketGroup = new THREE.Group();
    penPocketGroup.position.set(1.75 * V, 5.05 * V, 2.15 * V);
    torso.add(penPocketGroup);
    addBox(penPocketGroup, 0.38, 1.35, 0.38, penBodyMat, 0, 0.35, 0);
    addBox(penPocketGroup, 0.42, 0.45, 0.42, penCapMat, 0, 0.95, 0);
    addBox(penPocketGroup, 0.16, 0.75, 0.18, buckleMat, 0, 0.45, 0.22);

    const watchFaceMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2 }));
    const buildArm = (sh: THREE.Group, el: THREE.Group, ha: THREE.Group, side: number) => {
      addBox(sh, 2.6, 2.9, 2.6, poloMat, 0, -1.1, 0);
      addBox(sh, 2.68, 0.35, 2.68, poloCollarMat, 0, -2.45, 0);
      addBox(sh, 2.05, 2.0, 2.05, skinMat, 0, -3.2, 0);
      addBox(el, 1.95, 3.6, 1.95, skinMat, 0, -1.8, 0);
      if (side > 0) {
        addBox(el, 2.12, 0.55, 2.12, penBodyMat, 0, -3.0, 0);
        addBox(el, 0.85, 0.7, 0.35, watchFaceMat, 0, -3.0, 1.05);
      }
      buildVoxelHand(ha, side);
    };
    buildArm(lShoulder, lElbow, lHand, 1);
    buildArm(rShoulder, rElbow, rHand, -1);

    const buildLeg = (hipJ: THREE.Group, kneeJ: THREE.Group, footJ: THREE.Group) => {
      addBox(hipJ, 2.8, 5.2, 2.9, jeansMat, 0, -2.5, 0);
      addBox(kneeJ, 2.6, 4.7, 2.7, jeansMat, 0, -2.35, 0);
      addBox(footJ, 2.6, 0.55, 4.0, sandalSole, 0, -1.02, 0.6);
      addBox(footJ, 2.25, 0.85, 3.4, skinMat, 0, -0.4, 0.6);
      addBox(footJ, 2.55, 0.42, 0.9, sandalLeather, 0, -0.05, 1.35);
      addBox(footJ, 2.55, 0.42, 0.85, sandalLeather, 0, 0.02, 0.05);
      addBox(footJ, 0.5, 0.45, 0.9, buckleMat, 1.2, 0.02, 0.05);
    };
    buildLeg(lHip, lKnee, lFoot);
    buildLeg(rHip, rKnee, rFoot);

    const clipboard = new THREE.Group();
    clipboard.position.set(-0.4 * V, -0.5 * V, 1.5 * V);
    clipboard.rotation.set(-0.55, -0.25, 0.15);
    lHand.add(clipboard);
    const boardMat = makeNoiseMat(0x854d27, 0.05, 39, 0.72);
    const paperMat = makeClipboardPaperMat();
    const clipMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.85 }));
    addBox(clipboard, 4.4, 5.8, 0.35, boardMat, 0, 0.5, 0);
    addBox(clipboard, 3.8, 4.9, 0.12, paperMat, 0, 0.35, 0.22);
    addBox(clipboard, 1.8, 0.65, 0.55, clipMat, 0, 3.15, 0.18);

    const handPen = new THREE.Group();
    handPen.position.set(0, -0.6 * V, 0.7 * V);
    handPen.rotation.x = Math.PI * 0.42;
    rHand.add(handPen);
    addBox(handPen, 0.32, 2.4, 0.32, penCapMat, 0, 0.2, 0);
    addBox(handPen, 0.22, 0.45, 0.22, penBodyMat, 0, 1.55, 0);
  }

  return {
    character: cfg.character,
    root,
    baseHipY: hipHeight * V,
    hip,
    torso,
    neck,
    head,
    lShoulder,
    lElbow,
    lHand,
    rShoulder,
    rElbow,
    rHand,
    lHip,
    lKnee,
    lFoot,
    rHip,
    rKnee,
    rFoot,
    eyelids,
    feathers,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}

// ==================== POLISHED SMOOTH ANIMATION ENGINE ====================
function lerpRot(g: THREE.Group, x: number, y: number, z: number, k: number) {
  g.rotation.x += (x - g.rotation.x) * k;
  g.rotation.y += (y - g.rotation.y) * k;
  g.rotation.z += (z - g.rotation.z) * k;
}

export function animateVoxelRig(
  rig: BuiltVoxelRig,
  t: number,
  dt: number,
  animMode: "idle" | "celebrate" | "battle" | 0 | 1 | 2
) {
  const prevHeadY = rig.head.rotation.y + rig.torso.rotation.y + rig.hip.rotation.y;
  const prevHipY = rig.hip.position.y;
  const k = Math.min(1, dt * 13);

  // Natural periodic eye blink
  const blinkCycle = t % 3.8;
  const blinkScale = blinkCycle > 3.64 ? Math.sin(((blinkCycle - 3.64) / 0.16) * Math.PI) : 0.01;
  for (const lid of rig.eyelids) {
    lid.scale.y = Math.max(0.01, blinkScale);
  }

  const applyLegs = (
    lHipX: number,
    lKneeX: number,
    rHipX: number,
    rKneeX: number,
    lHipZ = 0,
    rHipZ = 0,
    extraY = 0
  ) => {
    lerpRot(rig.lHip, lHipX, 0, lHipZ, k);
    lerpRot(rig.lKnee, lKneeX, 0, 0, k);
    lerpRot(rig.lFoot, -(lHipX + lKneeX) * 0.85, 0, 0, k);
    lerpRot(rig.rHip, rHipX, 0, rHipZ, k);
    lerpRot(rig.rKnee, rKneeX, 0, 0, k);
    lerpRot(rig.rFoot, -(rHipX + rKneeX) * 0.85, 0, 0, k);

    const thighLen = 5.0 * V;
    const shinLen = 4.6 * V;
    const lH = thighLen * Math.cos(lHipX) + shinLen * Math.cos(lHipX + lKneeX);
    const rH = thighLen * Math.cos(rHipX) + shinLen * Math.cos(rHipX + rKneeX);
    const targetY =
      rig.baseHipY - Math.max(0, thighLen + shinLen - Math.min(lH, rH)) + extraY;
    rig.hip.position.y += (targetY - rig.hip.position.y) * k;
  };

  // Victory celebrate mode works universally on all 3 Sulut Voxel rigs!
  if (animMode === "celebrate") {
    const hop = Math.abs(Math.sin(t * 5.2));
    const wave = Math.sin(t * 9.5);
    applyLegs(-0.24 - hop * 0.25, 0.45 + hop * 0.35, -0.24 - hop * 0.25, 0.45 + hop * 0.35, 0.12, -0.12, hop * 0.22);
    rig.hip.position.x += (0 - rig.hip.position.x) * k;
    lerpRot(rig.hip, 0, Math.sin(t * 2.6) * 0.2, 0, k);
    lerpRot(rig.torso, -0.06, Math.sin(t * 5.2) * 0.1, Math.sin(t * 2.6) * 0.08, k);
    lerpRot(rig.neck, -0.08, 0, 0, k);
    lerpRot(rig.head, 0, Math.sin(t * 2.6) * 0.15, Math.sin(t * 5.2) * 0.08, k);
    lerpRot(rig.rShoulder, -2.55, 0, -0.35 + wave * 0.18, k);
    lerpRot(rig.rElbow, -0.3, 0, wave * 0.25, k);
    lerpRot(rig.rHand, 0, 0, 0, k);
    lerpRot(rig.lShoulder, -2.45, 0, 0.35 - wave * 0.18, k);
    lerpRot(rig.lElbow, -0.35, 0, -wave * 0.22, k);
    lerpRot(rig.lHand, 0, 0, 0, k);
  } else {
    const modeIdx = animMode === "battle" ? 1 : animMode === "idle" ? 0 : animMode;

    if (rig.character === "peks") {
      if (modeIdx === 0) {
        const b = Math.sin(t * 2.6), sway = Math.sin(t * 1.3), knee = 0.22 + (b * 0.5 + 0.5) * 0.14;
        applyLegs(-knee * 0.6, knee, -knee * 0.5 + 0.08, knee * 0.85, 0.08, -0.1);
        rig.hip.position.x += (sway * 0.035 - rig.hip.position.x) * k;
        lerpRot(rig.hip, 0, sway * 0.14, sway * 0.06, k);
        lerpRot(rig.torso, 0.06 + b * 0.03, -sway * 0.12, -sway * 0.05, k);
        lerpRot(rig.neck, 0.06 + Math.sin(t * 2.6 - 0.5) * 0.07, 0, 0, k);
        lerpRot(rig.head, 0, Math.sin(t * 1.3 + 0.4) * 0.16, -0.06 + sway * 0.05, k);
        lerpRot(rig.rShoulder, -0.35 + b * 0.05, 0, -0.18, k);
        lerpRot(rig.rElbow, -0.85 + b * 0.06, 0, 0, k);
        lerpRot(rig.rHand, 0.25, 0, -0.1, k);
        lerpRot(rig.lShoulder, 0.15 - sway * 0.12, 0, 0.24, k);
        lerpRot(rig.lElbow, -0.55 - b * 0.08, 0, -0.15, k);
        lerpRot(rig.lHand, 0, 0, 0, k);
      } else if (modeIdx === 1) {
        const s = Math.sin(t * 2.2), pulse = Math.sin(t * 4.4);
        applyLegs(-0.42, 0.72, -0.18, 0.42, 0.16, -0.18);
        rig.hip.position.x += (0 - rig.hip.position.x) * k;
        lerpRot(rig.hip, 0, -0.35 + s * 0.15, 0, k);
        lerpRot(rig.torso, 0.14, 0.42 + s * 0.18, -0.08, k);
        lerpRot(rig.neck, 0, -0.25, 0, k);
        lerpRot(rig.head, 0, -0.18 - s * 0.12, 0.08, k);
        lerpRot(rig.rShoulder, -1.15 + s * 0.35, -0.35 + s * 0.25, -0.35, k);
        lerpRot(rig.rElbow, -0.45 + pulse * 0.12, 0, 0, k);
        lerpRot(rig.rHand, 0.35 + s * 0.2, 0, 0, k);
        lerpRot(rig.lShoulder, -0.75 - s * 0.12, 0, 0.65, k);
        lerpRot(rig.lElbow, -0.95, 0, 0.25, k);
        lerpRot(rig.lHand, 0, 0, 0, k);
      } else {
        const b = Math.sin(t * 3.6), beckon = Math.sin(t * 5.2);
        applyLegs(-0.32 - b * 0.06, 0.56 + b * 0.1, -0.26, 0.48, 0.12, -0.12);
        rig.hip.position.x += (0 - rig.hip.position.x) * k;
        lerpRot(rig.hip, 0, 0.22, 0, k);
        lerpRot(rig.torso, 0.22 + b * 0.05, -0.28, 0, k);
        lerpRot(rig.neck, -0.18, 0, 0, k);
        lerpRot(rig.head, 0, 0.12 + Math.sin(t * 1.8) * 0.12, Math.sin(t * 3.6) * 0.08, k);
        lerpRot(rig.lShoulder, -1.15, 0.2, 0.25, k);
        lerpRot(rig.lElbow, -0.65 + beckon * 0.35, 0, 0, k);
        lerpRot(rig.lHand, beckon * 0.3, 0, 0, k);
        lerpRot(rig.rShoulder, 0.35 + b * 0.08, -0.2, -0.38, k);
        lerpRot(rig.rElbow, -0.75, 0, 0, k);
        lerpRot(rig.rHand, 0, 0, 0, k);
      }
    } else if (rig.character === "kabasaran") {
      if (modeIdx === 0) {
        const breath = Math.sin(t * 2.4);
        applyLegs(-0.34, 0.64, -0.28, 0.56, 0.15, -0.15);
        rig.hip.position.x += (0 - rig.hip.position.x) * k;
        lerpRot(rig.hip, 0, 0.24, 0, k);
        lerpRot(rig.torso, 0.1 + breath * 0.035, -0.18, 0, k);
        lerpRot(rig.neck, -0.06, 0, 0, k);
        lerpRot(rig.head, 0, -0.06 + Math.sin(t * 1.1) * 0.16, 0, k);
        lerpRot(rig.lShoulder, -0.75 + breath * 0.04, 0.45, 0.25, k);
        lerpRot(rig.lElbow, -0.95, 0, 0, k);
        lerpRot(rig.lHand, 0, 0, 0, k);
        lerpRot(rig.rShoulder, -0.35 - breath * 0.05, -0.2, -0.32, k);
        lerpRot(rig.rElbow, -0.75, 0, 0, k);
        lerpRot(rig.rHand, 0, 0, 0, k);
      } else if (modeIdx === 1) {
        const beat = t * 5.4, stomp = Math.abs(Math.sin(beat)), side = Math.sin(beat * 0.5);
        const lLift = Math.max(0, Math.sin(beat)), rLift = Math.max(0, -Math.sin(beat));
        applyLegs(-0.38 - lLift * 0.45, 0.68 + lLift * 0.55, -0.38 - rLift * 0.45, 0.68 + rLift * 0.55, 0.18, -0.18, stomp * 0.045);
        rig.hip.position.x += (0 - rig.hip.position.x) * k;
        lerpRot(rig.hip, 0, side * 0.35, 0, k);
        lerpRot(rig.torso, 0.16 + stomp * 0.06, -side * 0.22, side * 0.1, k);
        lerpRot(rig.neck, 0, 0, 0, k);
        lerpRot(rig.head, 0, side * 0.38, -side * 0.08, k);
        lerpRot(rig.rShoulder, -1.1 + Math.sin(beat) * 0.55, -0.25, -0.45 - stomp * 0.2, k);
        lerpRot(rig.rElbow, -0.65 + Math.cos(beat) * 0.35, 0, 0, k);
        lerpRot(rig.rHand, 0, 0, 0, k);
        lerpRot(rig.lShoulder, -0.85 - Math.sin(beat) * 0.25, 0.35, 0.35 + stomp * 0.18, k);
        lerpRot(rig.lElbow, -0.95, 0, 0, k);
        lerpRot(rig.lHand, 0, 0, 0, k);
      } else {
        const vibrato = Math.sin(t * 7.0), swell = Math.sin(t * 2.2);
        applyLegs(-0.32, 0.58, -0.32, 0.58, 0.2, -0.2);
        rig.hip.position.x += (0 - rig.hip.position.x) * k;
        lerpRot(rig.hip, 0, 0, 0, k);
        lerpRot(rig.torso, -0.14 + swell * 0.05, -0.15, 0, k);
        lerpRot(rig.neck, -0.16, 0, 0, k);
        lerpRot(rig.head, -0.12 + vibrato * 0.03, 0, 0, k);
        lerpRot(rig.rShoulder, -2.55 + swell * 0.12, 0, -0.32, k);
        lerpRot(rig.rElbow, -0.22 + vibrato * 0.05, 0, 0, k);
        lerpRot(rig.rHand, 0, 0, 0, k);
        lerpRot(rig.lShoulder, -0.55, -0.25, 0.65 + swell * 0.08, k);
        lerpRot(rig.lElbow, -0.65, 0, 0, k);
        lerpRot(rig.lHand, 0, 0, 0, k);
      }
    } else {
      // Pala
      if (modeIdx === 0) {
        const s = Math.sin(t * 1.6), lookUp = Math.max(0, Math.sin(t * 0.85));
        applyLegs(-0.1, 0.2, -0.14, 0.26, 0.04, -0.05);
        rig.hip.position.x += (s * 0.025 - rig.hip.position.x) * k;
        lerpRot(rig.hip, 0, 0, s * 0.03, k);
        lerpRot(rig.torso, 0.07 - lookUp * 0.05, 0.08 + s * 0.05, 0, k);
        lerpRot(rig.neck, 0.22 - lookUp * 0.24, 0, 0, k);
        lerpRot(rig.head, Math.sin(t * 3.2) * 0.04, 0.12 * (1 - lookUp) + Math.sin(t * 1.2) * 0.12 * lookUp, 0, k);
        lerpRot(rig.lShoulder, -0.65, 0.22, 0.14, k);
        lerpRot(rig.lElbow, -1.05, 0.2, 0, k);
        lerpRot(rig.lHand, 0, 0, 0, k);
        lerpRot(rig.rShoulder, -0.55, -0.25, -0.12, k);
        lerpRot(rig.rElbow, -1.05 + Math.sin(t * 2.8) * 0.08, 0, 0, k);
        lerpRot(rig.rHand, 0, 0, 0, k);
      } else if (modeIdx === 1) {
        const cycle = (t * 0.55) % 2, writing = cycle < 1;
        const blend = writing ? Math.min(1, cycle * 4) : Math.max(0, 1 - (cycle - 1) * 4);
        const scribble = Math.sin(t * 14) * 0.09;
        applyLegs(-0.14, 0.28, -0.1, 0.2, 0.06, -0.06);
        rig.hip.position.x += (0 - rig.hip.position.x) * k;
        lerpRot(rig.hip, 0, 0, 0, k);
        lerpRot(rig.torso, 0.08 * blend + 0.05, 0.12 - (1 - blend) * 0.22, 0, k);
        lerpRot(rig.neck, 0.2 * blend, 0, 0, k);
        lerpRot(rig.head, Math.sin(t * 4.5) * 0.05 * (1 - blend), 0.15 * blend - 0.1 * (1 - blend), 0, k);
        lerpRot(rig.lShoulder, -0.72, 0.35, 0.12, k);
        lerpRot(rig.lElbow, -1.12, 0.32, 0, k);
        lerpRot(rig.lHand, 0, 0, 0, k);
        const pointShX = -1.25 + Math.sin(t * 5) * 0.08;
        lerpRot(rig.rShoulder, pointShX + (-0.82 - pointShX) * blend, 0.05 + (-0.55 - 0.05) * blend, -0.15, k);
        lerpRot(rig.rElbow, -0.25 + (-1.05 + scribble + 0.25) * blend, 0, 0, k);
        lerpRot(rig.rHand, 0, 0, 0, k);
      } else {
        const b = Math.sin(t * 3.0), wave = Math.sin(t * 7.2);
        applyLegs(-0.14 - b * 0.05, 0.28 + b * 0.08, -0.14 + b * 0.05, 0.28 - b * 0.08, 0.06, -0.06);
        rig.hip.position.x += (0 - rig.hip.position.x) * k;
        lerpRot(rig.hip, 0, 0, 0, k);
        lerpRot(rig.torso, 0, -0.08, -0.05 + Math.sin(t * 1.5) * 0.05, k);
        lerpRot(rig.neck, 0, 0, 0, k);
        lerpRot(rig.head, 0, Math.sin(t * 1.5) * 0.12, 0.07 + wave * 0.04, k);
        lerpRot(rig.lShoulder, -0.25, 0.15, 0.2, k);
        lerpRot(rig.lElbow, -0.75, 0, 0, k);
        lerpRot(rig.lHand, 0, 0, 0, k);
        lerpRot(rig.rShoulder, -2.35, 0, -0.45, k);
        lerpRot(rig.rElbow, -0.35, 0, -0.35 + wave * 0.38, k);
        lerpRot(rig.rHand, 0, 0, 0, k);
      }
    }
  }

  // Spring-damper secondary physics for Kabasaran's 9 feathers!
  if (rig.feathers.length > 0) {
    const curHeadY = rig.head.rotation.y + rig.torso.rotation.y + rig.hip.rotation.y;
    const headAngVel = (curHeadY - prevHeadY) / Math.max(dt, 0.008);
    const hipVertVel = (rig.hip.position.y - prevHipY) / Math.max(dt, 0.008);

    for (const f of rig.feathers) {
      const targetX =
        Math.sin(t * 3.1 + f.phase) * 0.06 - Math.max(-0.5, Math.min(0.5, hipVertVel * 0.25));
      const targetZ =
        Math.cos(t * 2.5 + f.phase) * 0.05 - Math.max(-0.6, Math.min(0.6, headAngVel * 0.14));
      f.velX += ((targetX - f.curX) * 68 - f.velX * 7.2) * dt;
      f.velZ += ((targetZ - f.curZ) * 68 - f.velZ * 7.2) * dt;
      f.curX += f.velX * dt;
      f.curZ += f.velZ * dt;
      f.basePivot.rotation.x = f.restX + f.curX;
      f.basePivot.rotation.z = f.restZ + f.curZ;
      f.tipPivot.rotation.x = f.curX * 1.35 - 0.1;
      f.tipPivot.rotation.z = f.curZ * 1.45;
    }
  }
}

// ==================== SHARED SINGLE-CONTEXT PORTRAIT SNAPSHOT CACHE ====================
const portraitCache = new Map<string, string>();
let sharedRenderer: THREE.WebGLRenderer | null = null;
let sharedScene: THREE.Scene | null = null;
let sharedCamera: THREE.PerspectiveCamera | null = null;

function ensurePortraitPipeline() {
  if (typeof window === "undefined") return null;
  if (sharedRenderer && sharedScene && sharedCamera) {
    return { renderer: sharedRenderer, scene: sharedScene, camera: sharedCamera };
  }
  try {
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
    });
    renderer.setSize(192, 192);
    renderer.setPixelRatio(1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();
    scene.add(new THREE.AmbientLight(0xffffff, 0.55));
    scene.add(new THREE.HemisphereLight(0xdbeafe, 0x0f172a, 0.85));
    const key = new THREE.DirectionalLight(0xfff8ee, 1.35);
    key.position.set(3.2, 5.5, 4.2);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x38bdf8, 0.95);
    rim.position.set(-3.5, 3.0, -3.5);
    scene.add(rim);

    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 20);
    camera.position.set(0.22, 2.08, 2.35);
    camera.lookAt(0, 1.98, 0);

    sharedRenderer = renderer;
    sharedScene = scene;
    sharedCamera = camera;
    return { renderer, scene, camera };
  } catch {
    return null;
  }
}

export function renderAvatarPortraitDataUrl(rawConfig: AvatarConfig): string | null {
  const cfg = sanitizeAvatar(rawConfig);
  const key = JSON.stringify(cfg);
  const cached = portraitCache.get(key);
  if (cached) return cached;

  const pipe = ensurePortraitPipeline();
  if (!pipe) return null;

  const rig = buildVoxelCharacter3D(cfg);
  rig.root.rotation.y = -0.25;
  // Slightly lower camera target for Kabasaran's tall feather crown
  pipe.camera.position.set(0.22, cfg.character === "kabasaran" ? 2.22 : 2.05, cfg.character === "kabasaran" ? 2.75 : 2.25);
  pipe.camera.lookAt(0, cfg.character === "kabasaran" ? 2.12 : 1.96, 0);

  pipe.scene.add(rig.root);
  pipe.renderer.render(pipe.scene, pipe.camera);
  const dataUrl = pipe.renderer.domElement.toDataURL("image/png");
  pipe.scene.remove(rig.root);
  rig.dispose();

  if (portraitCache.size > 120) {
    const firstKey = portraitCache.keys().next().value;
    if (firstKey) portraitCache.delete(firstKey);
  }
  portraitCache.set(key, dataUrl);
  return dataUrl;
}
