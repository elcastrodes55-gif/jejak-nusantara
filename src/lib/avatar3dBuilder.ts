import * as THREE from "three";
import { AvatarConfig, sanitizeAvatar } from "./avatar";

export interface BuiltAvatarRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  dispose: () => void;
}

function mat(color: string | number, roughness = 0.45, metalness = 0.04) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
  });
}

function glossyMat(color: string | number) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.14,
    metalness: 0.25,
  });
}

/**
 * Builds an expressive, tactile stylized 3D cartoon Nusantara explorer character.
 */
export function buildCartoonAvatar3D(rawConfig: AvatarConfig): BuiltAvatarRig {
  const cfg = sanitizeAvatar(rawConfig);
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const skinM = trackMat(mat(cfg.skin, 0.52, 0.02));
  const outfitM = trackMat(mat(cfg.outfit, 0.46, 0.05));
  const accentM = trackMat(mat(cfg.accent, 0.38, 0.08));
  const backpackM = trackMat(mat(cfg.backpack, 0.5, 0.06));
  const darkM = trackMat(mat("#182530", 0.45, 0.1));
  const whiteM = trackMat(mat("#FFFFFF", 0.25, 0.02));
  const cheekM = trackMat(mat("#FF7E79", 0.65, 0.0));
  const eyeM = trackMat(glossyMat("#111827"));
  const bootM = trackMat(mat("#3B2820", 0.55, 0.05));

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // ==================== LEGS & BOOTS ====================
  const legGeo = trackGeo(new THREE.CapsuleGeometry(0.145, 0.22, 8, 14));
  const bootGeo = trackGeo(new THREE.BoxGeometry(0.28, 0.18, 0.38));

  const makeLeg = (xSign: number) => {
    const g = new THREE.Group();
    g.position.set(xSign * 0.2, 0.42, 0);
    const leg = new THREE.Mesh(legGeo, darkM);
    leg.position.y = -0.14;
    leg.castShadow = true;
    g.add(leg);

    const boot = new THREE.Mesh(bootGeo, bootM);
    boot.position.set(0, -0.32, 0.05);
    boot.castShadow = true;
    g.add(boot);

    // Boot sole accent
    const sole = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.3, 0.06, 0.4)), accentM);
    sole.position.set(0, -0.39, 0.05);
    g.add(sole);

    return g;
  };

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  bodyGroup.add(leftLeg, rightLeg);

  // ==================== TORSO (CHUNKY EXPLORER JACKET) ====================
  const torso = new THREE.Mesh(
    trackGeo(new THREE.CapsuleGeometry(0.36, 0.36, 12, 20)),
    outfitM
  );
  torso.position.y = 0.86;
  torso.scale.set(1.06, 1, 0.92);
  torso.castShadow = true;
  bodyGroup.add(torso);

  // Scarf / Collar ring
  const collar = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.27, 0.085, 12, 24)),
    accentM
  );
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 1.18, 0.02);
  bodyGroup.add(collar);

  // Explorer chest compass badge
  const badge = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 0.04, 16)), accentM);
  badge.rotation.x = Math.PI / 2;
  badge.position.set(0.14, 0.95, 0.32);
  bodyGroup.add(badge);

  // Backpack straps
  const strapGeo = trackGeo(new THREE.BoxGeometry(0.08, 0.44, 0.06));
  [-0.2, 0.2].forEach((x) => {
    const strap = new THREE.Mesh(strapGeo, backpackM);
    strap.position.set(x, 0.92, 0.27);
    strap.rotation.z = x > 0 ? -0.06 : 0.06;
    bodyGroup.add(strap);
  });

  // Chunky Traveler's Backpack
  const pack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.56, 0.56, 0.3)), backpackM);
  pack.position.set(0, 0.9, -0.36);
  pack.castShadow = true;
  bodyGroup.add(pack);

  const packPocket = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 0.22, 0.1)), accentM);
  packPocket.position.set(0, 0.78, -0.52);
  bodyGroup.add(packPocket);

  // Rolled sleeping mat on top of backpack
  const roll = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.09, 0.09, 0.54, 14)),
    accentM
  );
  roll.rotation.z = Math.PI / 2;
  roll.position.set(0, 1.22, -0.36);
  bodyGroup.add(roll);

  // ==================== ARMS ====================
  const armGeo = trackGeo(new THREE.CapsuleGeometry(0.115, 0.28, 8, 14));
  const handGeo = trackGeo(new THREE.SphereGeometry(0.125, 14, 14));

  const makeArm = (xSign: number) => {
    const g = new THREE.Group();
    g.position.set(xSign * 0.45, 1.08, 0);
    const arm = new THREE.Mesh(armGeo, outfitM);
    arm.position.set(xSign * 0.05, -0.18, 0);
    arm.rotation.z = xSign * -0.18;
    arm.castShadow = true;
    g.add(arm);

    const hand = new THREE.Mesh(handGeo, skinM);
    hand.position.set(xSign * 0.1, -0.37, 0.03);
    g.add(hand);
    return g;
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  bodyGroup.add(leftArm, rightArm);

  // ==================== HEAD & EXPRESSIVE FACE ====================
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.56, 0);
  bodyGroup.add(headGroup);

  const head = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.47, 28, 24)), skinM);
  head.scale.set(1.04, 0.98, 0.98);
  head.castShadow = true;
  headGroup.add(head);

  // Cute ears
  const earGeo = trackGeo(new THREE.SphereGeometry(0.11, 14, 14));
  [-0.46, 0.46].forEach((x) => {
    const ear = new THREE.Mesh(earGeo, skinM);
    ear.position.set(x, -0.02, -0.02);
    headGroup.add(ear);
  });

  // Rosy cartoon cheeks
  const cheekGeo = trackGeo(new THREE.SphereGeometry(0.085, 12, 12));
  [-0.25, 0.25].forEach((x) => {
    const cheek = new THREE.Mesh(cheekGeo, cheekM);
    cheek.scale.set(1.2, 0.65, 0.5);
    cheek.position.set(x, -0.08, 0.39);
    headGroup.add(cheek);
  });

  // Cute button nose
  const nose = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.055, 12, 12)), skinM);
  nose.position.set(0, -0.04, 0.46);
  headGroup.add(nose);

  // Eyes based on expression
  const eyeGeo = trackGeo(new THREE.SphereGeometry(0.068, 14, 14));
  const shineGeo = trackGeo(new THREE.SphereGeometry(0.024, 10, 10));

  const addOpenEye = (x: number, scaleY = 1.1) => {
    const eye = new THREE.Mesh(eyeGeo, eyeM);
    eye.scale.set(1, scaleY, 0.7);
    eye.position.set(x, 0.04, 0.415);
    headGroup.add(eye);

    const shine = new THREE.Mesh(shineGeo, whiteM);
    shine.position.set(x + 0.022, 0.068, 0.462);
    headGroup.add(shine);
  };

  if (cfg.expression === "wink") {
    addOpenEye(-0.17, 1.15);
    const winkArc = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.065, 0.018, 8, 16, Math.PI)),
      eyeM
    );
    winkArc.position.set(0.17, 0.03, 0.44);
    headGroup.add(winkArc);
  } else if (cfg.expression === "cool") {
    addOpenEye(-0.17, 0.85);
    addOpenEye(0.17, 0.85);
    // Expressive eyebrows
    [-0.17, 0.17].forEach((x) => {
      const brow = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.032, 0.03)), darkM);
      brow.position.set(x, 0.14, 0.43);
      brow.rotation.z = x > 0 ? 0.12 : -0.12;
      headGroup.add(brow);
    });
  } else {
    addOpenEye(-0.17, cfg.expression === "excited" ? 1.25 : 1.1);
    addOpenEye(0.17, cfg.expression === "excited" ? 1.25 : 1.1);
  }

  // Mouth
  if (cfg.expression === "excited") {
    const mouth = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.09, 0.07, 0.05, 16, 1, false, 0, Math.PI)),
      trackMat(mat("#B91C1C", 0.4))
    );
    mouth.rotation.x = Math.PI / 2;
    mouth.rotation.z = Math.PI;
    mouth.position.set(0, -0.14, 0.43);
    headGroup.add(mouth);
  } else {
    const smile = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.095, 0.019, 8, 18, Math.PI)),
      darkM
    );
    smile.rotation.z = Math.PI;
    smile.position.set(0, -0.12, 0.435);
    headGroup.add(smile);
  }

  // ==================== EYEWEAR ====================
  if (cfg.eyewear === "shades") {
    const lensM = trackMat(glossyMat("#0F172A"));
    const frameM = trackMat(mat(cfg.accent, 0.3, 0.25));
    const lensGeo = trackGeo(new THREE.BoxGeometry(0.19, 0.12, 0.04));
    [-0.17, 0.17].forEach((x) => {
      const lens = new THREE.Mesh(lensGeo, lensM);
      lens.position.set(x, 0.045, 0.475);
      headGroup.add(lens);
    });
    const bridge = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.48, 0.028, 0.04)), frameM);
    bridge.position.set(0, 0.085, 0.475);
    headGroup.add(bridge);
  } else if (cfg.eyewear === "round") {
    const frameM = trackMat(mat("#1E293B", 0.3, 0.3));
    const ringGeo = trackGeo(new THREE.TorusGeometry(0.1, 0.017, 10, 20));
    [-0.17, 0.17].forEach((x) => {
      const ring = new THREE.Mesh(ringGeo, frameM);
      ring.position.set(x, 0.045, 0.475);
      headGroup.add(ring);
    });
    const bridge = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.018, 0.02)), frameM);
    bridge.position.set(0, 0.05, 0.475);
    headGroup.add(bridge);
  } else if (cfg.eyewear === "visor") {
    const visorM = trackMat(
      new THREE.MeshStandardMaterial({
        color: cfg.accent,
        roughness: 0.12,
        metalness: 0.55,
      })
    );
    const visor = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.49, 0.49, 0.14, 24, 1, true, -0.78, 1.56)),
      visorM
    );
    visor.position.set(0, 0.05, 0.02);
    headGroup.add(visor);
  }

  // ==================== HEADWEAR (7 DISTINCT STYLES) ====================
  if (cfg.hat === "explorer") {
    const hatM = trackMat(mat("#C68B59", 0.62, 0.02));
    const brim = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.72, 0.76, 0.055, 28)), hatM);
    brim.position.set(0, 0.33, 0);
    brim.rotation.x = -0.06;
    headGroup.add(brim);

    const crown = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.36, 0.46, 0.3, 24)), hatM);
    crown.position.set(0, 0.49, 0);
    crown.rotation.x = -0.06;
    headGroup.add(crown);

    const band = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.455, 0.468, 0.075, 24)), accentM);
    band.position.set(0, 0.38, 0);
    band.rotation.x = -0.06;
    headGroup.add(band);
  } else if (cfg.hat === "bucket") {
    const brim = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.46, 0.64, 0.16, 26, 1, true)),
      outfitM
    );
    brim.position.set(0, 0.3, 0);
    headGroup.add(brim);
    const brimSolid = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.46, 0.62, 0.12, 26)),
      outfitM
    );
    brimSolid.position.set(0, 0.32, 0);
    headGroup.add(brimSolid);

    const top = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.4, 0.47, 0.28, 24)), outfitM);
    top.position.set(0, 0.46, 0);
    headGroup.add(top);

    const stripe = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.45, 0.46, 0.07, 24)), accentM);
    stripe.position.set(0, 0.38, 0);
    headGroup.add(stripe);
  } else if (cfg.hat === "cap") {
    const dome = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.485, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.55)),
      outfitM
    );
    dome.position.set(0, 0.1, 0);
    headGroup.add(dome);

    const bill = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.36, 0.36, 0.045, 20)), accentM);
    bill.scale.set(1.05, 1, 1.3);
    bill.position.set(0, 0.25, 0.34);
    bill.rotation.x = 0.14;
    headGroup.add(bill);
  } else if (cfg.hat === "kopiah") {
    const velvetM = trackMat(mat("#181C24", 0.78, 0.04));
    const peci = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.44, 0.46, 0.34, 24)), velvetM);
    peci.scale.set(0.95, 1, 1.08);
    peci.position.set(0, 0.43, -0.02);
    headGroup.add(peci);

    const trim = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.465, 0.47, 0.045, 24)), accentM);
    trim.scale.set(0.95, 1, 1.08);
    trim.position.set(0, 0.28, -0.02);
    headGroup.add(trim);
  } else if (cfg.hat === "udeng") {
    const wrap = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.45, 0.1, 12, 26)), accentM);
    wrap.rotation.x = Math.PI / 2;
    wrap.position.set(0, 0.28, 0);
    headGroup.add(wrap);

    const knot = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.16, 0.3, 12)), accentM);
    knot.position.set(0, 0.45, 0.32);
    knot.rotation.x = 0.22;
    headGroup.add(knot);
  } else if (cfg.hat === "headphones") {
    const band = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.51, 0.055, 12, 28, Math.PI)),
      darkM
    );
    band.position.set(0, 0.04, 0);
    headGroup.add(band);

    const cupGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.16, 0.14, 18));
    [-0.51, 0.51].forEach((x) => {
      const cup = new THREE.Mesh(cupGeo, accentM);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(x, 0.01, 0);
      headGroup.add(cup);
    });
  } else {
    // Stylized hair tuft
    const hairM = trackMat(mat("#231F20", 0.65, 0.04));
    const tuft1 = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.46, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.48)), hairM);
    tuft1.position.set(0, 0.08, -0.02);
    headGroup.add(tuft1);

    const swoop = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.16, 0.3, 12)), hairM);
    swoop.position.set(0.08, 0.52, 0.15);
    swoop.rotation.set(0.35, 0, -0.35);
    headGroup.add(swoop);
  }

  return {
    root,
    bodyGroup,
    headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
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
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();
    const hemi = new THREE.HemisphereLight(0xfff7e6, 0x1a4b63, 1.35);
    scene.add(hemi);
    const dir = new THREE.DirectionalLight(0xffffff, 1.45);
    dir.position.set(2.5, 4.2, 3.5);
    scene.add(dir);
    const rim = new THREE.DirectionalLight(0xffb800, 0.75);
    rim.position.set(-3, 2.2, -2.5);
    scene.add(rim);

    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 20);
    camera.position.set(0.18, 1.56, 2.85);
    camera.lookAt(0, 1.44, 0);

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

  const rig = buildCartoonAvatar3D(cfg);
  rig.root.rotation.y = -0.22;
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
