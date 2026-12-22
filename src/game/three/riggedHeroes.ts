import * as THREE from 'three';
import { getAmberCrystalTexture, getCrackedStoneTextures } from './textures';

export interface RiggedHero {
  cardId: string;
  team: 'ally' | 'enemy';
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  // Optional hero-specific articulated parts for rich 3D taunts & combat animations
  crystalMat?: THREE.MeshStandardMaterial;
  crystalGlow?: THREE.Mesh;
  fistSpark?: THREE.Mesh;
  leftWrist?: THREE.Group;
  rightWrist?: THREE.Group;
  neck?: THREE.Group;
  jaw?: THREE.Group;
  shellThumpRing?: THREE.Mesh;
  beard?: THREE.Group;
  fireball?: THREE.Group;
  staff?: THREE.Group;
  shieldBubble?: THREE.Mesh;
  selectionRing: THREE.Mesh;
  hitMaterials: THREE.MeshStandardMaterial[];
  /** Update articulated 3D pose: subtle idle breathing, full multi-phase taunt, or live battle kinematics */
  applyPose: (opts: {
    elapsed: number;
    slotIndex: number;
    tauntProgress: number | null; // 0..1 when actively taunting in lobby
    animState: 'idle' | 'lunge' | 'special' | 'burrow' | 'leap' | 'spin' | 'hit' | 'dead';
    animProgress: number;
    hitFlash: number;
    hasShield: boolean;
  }) => void;
  dispose: () => void;
}

// Reusable procedural soft micro-bump texture so surfaces feel sculpted & tactile, never flat plastic
let sharedGrainBump: THREE.CanvasTexture | null = null;
function getMicroGrainBump(): THREE.CanvasTexture {
  if (sharedGrainBump) return sharedGrainBump;
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  let seed = 9182;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 105 + Math.floor(rand() * 70);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  sharedGrainBump = tex;
  return tex;
}

function makeMat(
  color: string | number,
  roughness = 0.65,
  metalness = 0.08,
  hitList: THREE.MeshStandardMaterial[],
  opts?: { emissive?: string | number; emissiveIntensity?: number; bump?: boolean; bumpScale?: number },
) {
  const m = new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    emissive: opts?.emissive ? new THREE.Color(opts.emissive) : new THREE.Color(0x000000),
    emissiveIntensity: opts?.emissiveIntensity ?? 0,
    bumpMap: opts?.bump ? getMicroGrainBump() : null,
    bumpScale: opts?.bumpScale ?? 0.035,
  });
  hitList.push(m);
  return m;
}

function addShadowFlag(obj: THREE.Object3D) {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const m = child as THREE.Mesh;
      m.castShadow = true;
      m.receiveShadow = true;
    }
  });
}

function buildOrbelaRig(team: 'ally' | 'enemy'): RiggedHero {
  const hitMaterials: THREE.MeshStandardMaterial[] = [];
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const stoneTex = getCrackedStoneTextures();
  const amberTex = getAmberCrystalTexture();

  const stoneMat = new THREE.MeshStandardMaterial({
    map: stoneTex.map,
    bumpMap: stoneTex.bump,
    bumpScale: 0.075,
    roughness: 0.86,
    metalness: 0.04,
  });
  hitMaterials.push(stoneMat);

  const crystalMat = new THREE.MeshStandardMaterial({
    map: amberTex,
    emissive: new THREE.Color('#FF9200'),
    emissiveMap: amberTex,
    emissiveIntensity: 0.85,
    roughness: 0.16,
    metalness: 0.08,
  });
  hitMaterials.push(crystalMat);

  const bronzeMat = makeMat('#C58F46', 0.34, 0.72, hitMaterials);
  const goldBandMat = makeMat('#D9A243', 0.28, 0.78, hitMaterials);
  const redWrapMat = makeMat('#B91C1C', 0.78, 0.05, hitMaterials, { bump: true });
  const gemMat = makeMat('#38BDF8', 0.15, 0.2, hitMaterials, {
    emissive: '#0EA5E9',
    emissiveIntensity: 0.9,
  });

  // Heavy mossy cracked stone torso
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.62, 18, 16), stoneMat);
  torso.position.y = 0.84;
  torso.scale.set(1.06, 0.94, 0.96);
  body.add(torso);

  // Bronze carved shoulder collar
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.09, 10, 20), bronzeMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 1.24, 0);
  body.add(collar);

  const frontCrest = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), bronzeMat);
  frontCrest.scale.set(0.85, 1.45, 0.45);
  frontCrest.position.set(0, 1.18, 0.56);
  body.add(frontCrest);

  // Cyan diamond belt gem
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.05, 8, 18), bronzeMat);
  belt.rotation.x = Math.PI / 2;
  belt.position.set(0, 0.58, 0);
  body.add(belt);
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), gemMat);
  gem.position.set(0, 0.58, 0.58);
  body.add(gem);

  // Head group holding the glowing amber crystal dome
  const head = new THREE.Group();
  head.position.set(0, 1.26, 0);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 14), crystalMat);
  dome.scale.set(0.95, 1.25, 0.95);
  dome.position.y = 0.22;
  head.add(dome);
  const crystalGlow = new THREE.Mesh(
    new THREE.SphereGeometry(0.52, 14, 12),
    new THREE.MeshBasicMaterial({
      color: '#FFB020',
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  crystalGlow.position.y = 0.24;
  head.add(crystalGlow);
  body.add(head);

  // Left & Right articulated massive stone arms
  const makeStoneArm = (side: -1 | 1) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.66, 1.06, 0.02);
    const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), bronzeMat);
    pauldron.scale.set(1.05, 0.72, 1.0);
    pauldron.position.y = 0.08;
    arm.add(pauldron);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.42, 10), stoneMat);
    upper.position.set(side * 0.14, -0.18, 0.04);
    upper.rotation.z = side * -0.22;
    arm.add(upper);
    const forearm = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), stoneMat);
    forearm.scale.set(1.02, 1.18, 1.02);
    forearm.position.set(side * 0.22, -0.48, 0.12);
    arm.add(forearm);
    // Red wrist strap on right arm (Orbela signature detail!)
    if (side === -1) {
      const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.045, 8, 14), redWrapMat);
      wrap.rotation.x = Math.PI / 2;
      wrap.position.set(side * 0.22, -0.34, 0.12);
      arm.add(wrap);
    }
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.032, 6, 14), goldBandMat);
    band.rotation.x = Math.PI / 2;
    band.position.set(side * 0.22, -0.42, 0.12);
    arm.add(band);
    const fist = new THREE.Mesh(new THREE.DodecahedronGeometry(0.25, 1), stoneMat);
    fist.position.set(side * 0.24, -0.7, 0.18);
    arm.add(fist);
    return arm;
  };
  const leftArm = makeStoneArm(1);
  const rightArm = makeStoneArm(-1);
  body.add(leftArm, rightArm);

  // Impact spark burst when Orbela bangs fists together!
  const fistSpark = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.32, 0),
    new THREE.MeshBasicMaterial({
      color: '#FFE066',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  fistSpark.position.set(0, 0.85, 0.82);
  body.add(fistSpark);

  // Articulated short stout stone legs with gold shin bands
  const makeLeg = (side: -1 | 1) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.28, 0.42, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.19, 0.36, 10), stoneMat);
    thigh.position.y = -0.14;
    leg.add(thigh);
    const shinBand = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.032, 6, 12), goldBandMat);
    shinBand.rotation.x = Math.PI / 2;
    shinBand.position.y = -0.22;
    leg.add(shinBand);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.38), stoneMat);
    foot.position.set(0, -0.34, 0.05);
    leg.add(foot);
    return leg;
  };
  const leftLeg = makeLeg(1);
  const rightLeg = makeLeg(-1);
  body.add(leftLeg, rightLeg);

  return finalizeHero({
    cardId: 'orbela',
    team,
    root,
    body,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    crystalMat,
    crystalGlow,
    fistSpark,
    hitMaterials,
  });
}

function buildKrikRig(team: 'ally' | 'enemy'): RiggedHero {
  const hitMaterials: THREE.MeshStandardMaterial[] = [];
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const greenMat = makeMat('#5CB539', 0.42, 0.12, hitMaterials, { bump: true, bumpScale: 0.025 });
  const darkGreenMat = makeMat('#3C7D26', 0.48, 0.1, hitMaterials);
  const chitinMat = makeMat('#7E4D2A', 0.45, 0.22, hitMaterials, { bump: true });
  const eyeMat = makeMat('#1A0F08', 0.08, 0.35, hitMaterials, {
    emissive: '#3D1A06',
    emissiveIntensity: 0.28,
  });
  const wingMat = makeMat('#9B8F56', 0.35, 0.1, hitMaterials);

  // Sculpted armored grasshopper torso
  const abdomen = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), darkGreenMat);
  abdomen.scale.set(0.95, 1.35, 0.85);
  abdomen.position.set(0, 0.68, -0.14);
  abdomen.rotation.x = 0.26;
  body.add(abdomen);

  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.2, 0.48, 12), chitinMat);
  chest.position.set(0, 0.92, 0.04);
  body.add(chest);

  // Delicate folded back wings
  [-1, 1].forEach((side) => {
    const wing = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), wingMat);
    wing.scale.set(0.4, 1.45, 0.12);
    wing.position.set(side * 0.24, 0.88, -0.22);
    wing.rotation.z = side * -0.35;
    wing.rotation.x = 0.22;
    body.add(wing);
  });

  // Cute-fierce rounded grasshopper head + glossy eyes + compact curved antennae
  const head = new THREE.Group();
  head.position.set(0, 1.24, 0.08);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 12), greenMat);
  skull.scale.set(0.92, 1.06, 0.88);
  head.add(skull);

  [-1, 1].forEach((side) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), eyeMat);
    eye.scale.set(0.82, 1.12, 0.82);
    eye.position.set(side * 0.19, 0.04, 0.21);
    head.add(eye);

    // Compact curved antennae (balanced height!)
    const ant = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.024, 6, 12, Math.PI * 0.8), greenMat);
    ant.position.set(side * 0.16, 0.36, 0.06);
    ant.rotation.z = side * -0.65;
    ant.rotation.y = side * 0.35;
    head.add(ant);
  });
  body.add(head);

  // Articulated arms (rightForearm bends during "vem cá" beckoning taunt!)
  const makeArm = (side: -1 | 1) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.32, 1.06, 0.04);
    const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), chitinMat);
    pauldron.scale.set(1.2, 0.72, 1.0);
    arm.add(pauldron);
    const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.44, 8), greenMat);
    limb.position.set(side * 0.08, -0.22, 0.06);
    limb.rotation.z = side * -0.25;
    arm.add(limb);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), greenMat);
    hand.position.set(side * 0.14, -0.44, 0.14);
    arm.add(hand);
    return arm;
  };
  const leftArm = makeArm(1);
  const rightArm = makeArm(-1);
  body.add(leftArm, rightArm);

  // Powerful bent articulated grasshopper jumping legs
  const makeHopperLeg = (side: -1 | 1) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.2, 0.56, 0.0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.075, 0.42, 8), greenMat);
    thigh.position.set(side * 0.12, -0.14, 0.08);
    thigh.rotation.z = side * -0.55;
    thigh.rotation.x = -0.35;
    leg.add(thigh);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.045, 0.4, 8), darkGreenMat);
    shin.position.set(side * 0.2, -0.36, 0.04);
    shin.rotation.z = side * 0.2;
    leg.add(shin);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.26), greenMat);
    foot.position.set(side * 0.18, -0.52, 0.1);
    leg.add(foot);
    return leg;
  };
  const leftLeg = makeHopperLeg(1);
  const rightLeg = makeHopperLeg(-1);
  body.add(leftLeg, rightLeg);

  return finalizeHero({
    cardId: 'krik',
    team,
    root,
    body,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    hitMaterials,
  });
}

function buildVeloRig(team: 'ally' | 'enemy'): RiggedHero {
  const hitMaterials: THREE.MeshStandardMaterial[] = [];
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const hoodMat = makeMat('#3B6D38', 0.82, 0.04, hitMaterials, { bump: true });
  const leatherMat = makeMat('#6B4423', 0.62, 0.12, hitMaterials, { bump: true });
  const skinMat = makeMat('#F0BE98', 0.56, 0.02, hitMaterials);
  const bladeMat = makeMat('#E2E8F0', 0.14, 0.94, hitMaterials);
  const hiltMat = makeMat('#4A321F', 0.65, 0.35, hitMaterials);

  // Tunic torso with crossed leather straps & gold belt buckle
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.24, 0.58, 12), hoodMat);
  torso.position.y = 0.78;
  body.add(torso);

  const strap1 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.56, 0.44), leatherMat);
  strap1.position.set(0, 0.82, 0.02);
  strap1.rotation.z = 0.55;
  body.add(strap1);

  const strap2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.56, 0.44), leatherMat);
  strap2.position.set(0, 0.82, 0.02);
  strap2.rotation.z = -0.55;
  body.add(strap2);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.1, 12), leatherMat);
  belt.position.y = 0.54;
  body.add(belt);
  const buckle = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.1, 0.06),
    makeMat('#D4A045', 0.25, 0.82, hitMaterials),
  );
  buckle.position.set(0, 0.54, 0.25);
  body.add(buckle);

  // Head with pointed forest-green rogue hood
  const head = new THREE.Group();
  head.position.set(0, 1.24, 0);
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.27, 14, 12), skinMat);
  face.position.set(0, 0.0, 0.06);
  head.add(face);

  const eyeMat = makeMat('#2B1D12', 0.2, 0.1, hitMaterials);
  [-0.095, 0.095].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), eyeMat);
    eye.position.set(ex, 0.02, 0.29);
    head.add(eye);
  });

  const hoodBase = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 12), hoodMat);
  hoodBase.position.set(0, 0.04, -0.02);
  head.add(hoodBase);

  const hoodPeak = new THREE.Mesh(new THREE.ConeGeometry(0.29, 0.54, 12), hoodMat);
  hoodPeak.position.set(0, 0.34, -0.06);
  hoodPeak.rotation.x = -0.22;
  head.add(hoodPeak);
  body.add(head);

  // Articulated arms + spinning wrist sword pivots!
  const makeBladeArm = (side: -1 | 1) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.32, 1.0, 0);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.42, 8), leatherMat);
    sleeve.position.set(side * 0.08, -0.18, 0.04);
    sleeve.rotation.z = side * -0.24;
    arm.add(sleeve);

    const wrist = new THREE.Group();
    wrist.position.set(side * 0.16, -0.4, 0.1);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.04, 0.06), hiltMat);
    wrist.add(guard);
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.18, 6), hiltMat);
    grip.position.y = -0.08;
    wrist.add(grip);
    const blade = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.72, 4), bladeMat);
    blade.scale.set(0.42, 1, 1.15);
    blade.position.y = 0.38;
    wrist.add(blade);
    arm.add(wrist);
    return { arm, wrist };
  };

  const left = makeBladeArm(1);
  const right = makeBladeArm(-1);
  body.add(left.arm, right.arm);

  // Boots & legs
  const makeLeg = (side: -1 | 1) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.14, 0.5, 0);
    const pant = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.085, 0.32, 8), hoodMat);
    pant.position.y = -0.14;
    leg.add(pant);
    const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.085, 0.24, 8), leatherMat);
    boot.position.y = -0.36;
    leg.add(boot);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 0.26), leatherMat);
    foot.position.set(0, -0.46, 0.06);
    leg.add(foot);
    return leg;
  };
  const leftLeg = makeLeg(1);
  const rightLeg = makeLeg(-1);
  body.add(leftLeg, rightLeg);

  return finalizeHero({
    cardId: 'velo',
    team,
    root,
    body,
    head,
    leftArm: left.arm,
    rightArm: right.arm,
    leftWrist: left.wrist,
    rightWrist: right.wrist,
    leftLeg,
    rightLeg,
    hitMaterials,
  });
}

function buildTartanRig(team: 'ally' | 'enemy'): RiggedHero {
  const hitMaterials: THREE.MeshStandardMaterial[] = [];
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const skinMat = makeMat('#549A42', 0.62, 0.06, hitMaterials, { bump: true, bumpScale: 0.045 });
  const shellMat = makeMat('#2F6F36', 0.54, 0.16, hitMaterials, { bump: true, bumpScale: 0.06 });
  const goldTrimMat = makeMat('#D9A443', 0.32, 0.72, hitMaterials);
  const spikeMat = makeMat('#84CC56', 0.48, 0.1, hitMaterials);

  // Sturdy belly breastplate + shell carapace
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.46, 16, 14), skinMat);
  torso.scale.set(1.08, 0.88, 1.0);
  torso.position.y = 0.68;
  body.add(torso);

  const plastron = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.48, 0.14), shellMat);
  plastron.position.set(0, 0.68, 0.42);
  body.add(plastron);

  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.05, 8, 16), goldTrimMat);
  belt.rotation.x = Math.PI / 2;
  belt.position.y = 0.58;
  body.add(belt);

  // Heavy domed spiky turtle shell on back
  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.56, 16, 12), shellMat);
  shell.scale.set(1.08, 1.05, 0.92);
  shell.position.set(0, 0.88, -0.2);
  body.add(shell);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.065, 8, 18), goldTrimMat);
  rim.position.set(0, 0.86, -0.18);
  rim.rotation.x = 0.42;
  body.add(rim);

  // Sculpted carapace spikes
  [
    [0, 1.38, -0.24],
    [-0.3, 1.24, -0.28],
    [0.3, 1.24, -0.28],
    [-0.4, 0.98, -0.44],
    [0.4, 0.98, -0.44],
    [0, 1.04, -0.58],
  ].forEach(([sx, sy, sz]) => {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 6), spikeMat);
    spike.position.set(sx, sy, sz);
    spike.rotation.x = -0.35;
    body.add(spike);
  });

  // Extending articulated neck + head + snapping jaw!
  const neck = new THREE.Group();
  neck.position.set(0, 0.96, 0.3);
  const neckMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.34, 10), skinMat);
  neckMesh.rotation.x = 0.38;
  neckMesh.position.set(0, 0.08, 0.08);
  neck.add(neckMesh);

  const head = new THREE.Group();
  head.position.set(0, 0.24, 0.22);
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.27, 14, 12), skinMat);
  cranium.scale.set(0.95, 0.92, 1.15);
  head.add(cranium);

  const eyeMat = makeMat('#B45309', 0.14, 0.15, hitMaterials);
  const pupilMat = makeMat('#111827', 0.08, 0.2, hitMaterials);
  [-0.17, 0.17].forEach((ex) => {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 8), eyeMat);
    e.position.set(ex, 0.08, 0.18);
    head.add(e);
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.036, 6, 6), pupilMat);
    p.position.set(ex, 0.08, 0.23);
    head.add(p);
  });

  // Articulated snapping lower jaw!
  const jaw = new THREE.Group();
  jaw.position.set(0, -0.1, 0.08);
  const jawMesh = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.34), spikeMat);
  jawMesh.position.set(0, -0.02, 0.12);
  jaw.add(jawMesh);
  head.add(jaw);

  neck.add(head);
  body.add(neck);

  // Armored turtle arms & sturdy legs
  const makeArm = (side: -1 | 1) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.48, 0.78, 0.12);
    const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.13, 0.38, 10), skinMat);
    limb.position.set(side * 0.08, -0.14, 0.08);
    limb.rotation.z = side * -0.25;
    arm.add(limb);
    const bracer = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.15, 0.18, 10), goldTrimMat);
    bracer.position.set(side * 0.09, -0.18, 0.08);
    arm.add(bracer);
    const fist = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), skinMat);
    fist.position.set(side * 0.12, -0.32, 0.12);
    arm.add(fist);
    return arm;
  };
  const leftArm = makeArm(1);
  const rightArm = makeArm(-1);
  body.add(leftArm, rightArm);

  const makeLeg = (side: -1 | 1) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.28, 0.42, 0.06);
    const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.34, 10), skinMat);
    limb.position.y = -0.14;
    leg.add(limb);
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), shellMat);
    foot.scale.set(1, 0.55, 1.25);
    foot.position.set(0, -0.32, 0.08);
    leg.add(foot);
    return leg;
  };
  const leftLeg = makeLeg(1);
  const rightLeg = makeLeg(-1);
  body.add(leftLeg, rightLeg);

  // Shell thump shock ring
  const shellThumpRing = new THREE.Mesh(
    new THREE.RingGeometry(0.42, 0.65, 22),
    new THREE.MeshBasicMaterial({
      color: '#4ADE80',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  shellThumpRing.rotation.x = -Math.PI / 2;
  shellThumpRing.position.y = 0.08;
  root.add(shellThumpRing);

  return finalizeHero({
    cardId: 'tartan',
    team,
    root,
    body,
    head,
    neck,
    jaw,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    shellThumpRing,
    hitMaterials,
  });
}

function buildAnciaoOrinRig(team: 'ally' | 'enemy'): RiggedHero {
  const hitMaterials: THREE.MeshStandardMaterial[] = [];
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const robeMat = makeMat('#C84D14', 0.72, 0.08, hitMaterials, { bump: true, bumpScale: 0.04 });
  const goldTrimMat = makeMat('#E5A93B', 0.32, 0.68, hitMaterials);
  const leatherMat = makeMat('#4A2E1A', 0.76, 0.1, hitMaterials);
  const skinMat = makeMat('#F2C29B', 0.56, 0.02, hitMaterials);
  const hairMat = makeMat('#F5F1E8', 0.74, 0.02, hitMaterials, { bump: true });
  const woodMat = makeMat('#5D381C', 0.88, 0.04, hitMaterials, { bump: true });

  // Velvet ornate robe cone
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.44, 0.84, 14), robeMat);
  skirt.position.y = 0.48;
  body.add(skirt);

  const trimStrip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.78, 0.08), goldTrimMat);
  trimStrip.position.set(0, 0.48, 0.36);
  body.add(trimStrip);

  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.045, 8, 16), leatherMat);
  belt.rotation.x = Math.PI / 2;
  belt.position.y = 0.68;
  body.add(belt);

  const shoulders = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.3, 0.32, 14), robeMat);
  shoulders.position.y = 0.94;
  body.add(shoulders);

  // Wise head + fluffy white hair + articulated bouncing beard!
  const head = new THREE.Group();
  head.position.set(0, 1.28, 0.02);
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 12), skinMat);
  head.add(face);

  const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 12), hairMat);
  hairBack.position.set(0, 0.04, -0.08);
  hairBack.scale.set(1.12, 1.0, 0.95);
  head.add(hairBack);

  [-0.09, 0.09].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), makeMat('#2B1A0E', 0.2, 0.1, hitMaterials));
    eye.position.set(ex, 0.02, 0.24);
    head.add(eye);
  });

  const beard = new THREE.Group();
  beard.position.set(0, -0.1, 0.18);
  const beardMain = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.44, 10), hairMat);
  beardMain.rotation.x = Math.PI;
  beardMain.position.y = -0.16;
  beard.add(beardMain);
  [-0.1, 0.1].forEach((mx) => {
    const stache = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), hairMat);
    stache.scale.set(1.3, 0.65, 0.8);
    stache.position.set(mx, 0.02, 0.04);
    beard.add(stache);
  });
  head.add(beard);
  body.add(head);

  // Right arm holding gnarled fiery wooden staff
  const rightArm = new THREE.Group();
  rightArm.position.set(-0.36, 0.98, 0);
  const rSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.42, 10), robeMat);
  rSleeve.position.set(-0.08, -0.18, 0.06);
  rSleeve.rotation.z = 0.24;
  rightArm.add(rSleeve);
  const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), skinMat);
  rHand.position.set(-0.14, -0.36, 0.12);
  rightArm.add(rHand);

  const staff = new THREE.Group();
  staff.position.set(-0.16, -0.15, 0.14);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.048, 1.48, 8), woodMat);
  shaft.position.y = 0.0;
  staff.add(shaft);
  const emberTip = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.14, 0),
    makeMat('#FF8C00', 0.18, 0.1, hitMaterials, { emissive: '#FF6B00', emissiveIntensity: 1.45 }),
  );
  emberTip.position.y = 0.72;
  staff.add(emberTip);
  rightArm.add(staff);
  body.add(rightArm);

  // Left arm for tossing fireball
  const leftArm = new THREE.Group();
  leftArm.position.set(0.36, 0.98, 0);
  const lSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.42, 10), robeMat);
  lSleeve.position.set(0.08, -0.18, 0.06);
  lSleeve.rotation.z = -0.24;
  leftArm.add(lSleeve);
  const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), skinMat);
  lHand.position.set(0.14, -0.36, 0.14);
  leftArm.add(lHand);
  body.add(leftArm);

  // Independent glowing 3D fireball that flies between hands during Orin's laughing toss taunt!
  const fireball = new THREE.Group();
  fireball.position.set(0.56, 1.06, 0.28);
  const fbCore = new THREE.Mesh(
    new THREE.SphereGeometry(0.15, 12, 12),
    new THREE.MeshBasicMaterial({ color: '#FFF3A8' }),
  );
  const fbGlow = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 12, 12),
    new THREE.MeshBasicMaterial({
      color: '#FF7A00',
      transparent: true,
      opacity: 0.58,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  fireball.add(fbCore, fbGlow);
  body.add(fireball);

  // Stubby hidden boots under robe
  const makeLeg = (side: -1 | 1) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.16, 0.18, 0.04);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.24), leatherMat);
    boot.position.set(0, -0.1, 0.04);
    leg.add(boot);
    return leg;
  };
  const leftLeg = makeLeg(1);
  const rightLeg = makeLeg(-1);
  body.add(leftLeg, rightLeg);

  return finalizeHero({
    cardId: 'anciao',
    team,
    root,
    body,
    head,
    beard,
    leftArm,
    rightArm,
    staff,
    fireball,
    leftLeg,
    rightLeg,
    hitMaterials,
  });
}

function finalizeHero(
  parts: Omit<RiggedHero, 'selectionRing' | 'shieldBubble' | 'applyPose' | 'dispose'>,
): RiggedHero {
  const { root, body, head, leftArm, rightArm, leftLeg, rightLeg, cardId, team, hitMaterials } =
    parts;

  addShadowFlag(body);

  // Subtle glowing team floor selection ring
  const ringColor = team === 'ally' ? '#38BDF8' : '#EF4444';
  const selectionRing = new THREE.Mesh(
    new THREE.RingGeometry(0.56, 0.72, 28),
    new THREE.MeshBasicMaterial({
      color: ringColor,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  selectionRing.rotation.x = -Math.PI / 2;
  selectionRing.position.y = 0.02;
  root.add(selectionRing);

  // Shield dome for combat shields
  const shieldBubble = new THREE.Mesh(
    new THREE.SphereGeometry(0.92, 16, 14),
    new THREE.MeshBasicMaterial({
      color: '#38BDF8',
      transparent: true,
      opacity: 0,
      wireframe: false,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  shieldBubble.position.y = 0.88;
  root.add(shieldBubble);

  const hero: RiggedHero = {
    ...parts,
    selectionRing,
    shieldBubble,
    applyPose({ elapsed, slotIndex, tauntProgress, animState, animProgress, hitFlash, hasShield }) {
      // Reset base transforms cleanly before layering active animation
      body.position.set(0, 0, 0);
      body.rotation.set(0, 0, 0);
      head.rotation.set(0, 0, 0);
      leftArm.rotation.set(0, 0, 0);
      rightArm.rotation.set(0, 0, 0);
      leftLeg.position.y = cardId === 'orbela' ? 0.42 : cardId === 'krik' ? 0.56 : cardId === 'tartan' ? 0.42 : cardId === 'anciao' ? 0.18 : 0.5;
      rightLeg.position.y = leftLeg.position.y;
      leftLeg.rotation.set(0, 0, 0);
      rightLeg.rotation.set(0, 0, 0);

      if (parts.leftWrist) parts.leftWrist.rotation.set(0, 0, 0);
      if (parts.rightWrist) parts.rightWrist.rotation.set(0, 0, 0);
      if (parts.neck) parts.neck.position.set(0, 0.96, 0.3);
      if (parts.jaw) parts.jaw.rotation.set(0, 0, 0);
      if (parts.beard) parts.beard.rotation.set(0, 0, 0);
      if (parts.fistSpark) (parts.fistSpark.material as THREE.MeshBasicMaterial).opacity = 0;
      if (parts.shellThumpRing) (parts.shellThumpRing.material as THREE.MeshBasicMaterial).opacity = 0;

      // Shield bubble shimmer
      (shieldBubble.material as THREE.MeshBasicMaterial).opacity = hasShield
        ? 0.18 + Math.sin(elapsed * 5) * 0.05
        : 0;

      // Hit flash feedback
      for (const m of hitMaterials) {
        if (m !== parts.crystalMat) {
          m.emissive.setHex(hitFlash > 0.15 ? 0xffffff : team === 'enemy' ? 0x220404 : 0x000000);
          m.emissiveIntensity = hitFlash > 0.15 ? hitFlash * 0.55 : team === 'enemy' ? 0.22 : 0;
        }
      }

      // Base gentle breathing idle (when not taunting)
      const idlePhase = elapsed * 2.5 + slotIndex * 1.15;
      body.position.y = Math.sin(idlePhase) * 0.035;
      head.rotation.y = Math.sin(elapsed * 0.9 + slotIndex) * 0.08;
      leftArm.rotation.z = 0.06 + Math.sin(idlePhase) * 0.05;
      rightArm.rotation.z = -0.06 - Math.sin(idlePhase) * 0.05;

      // Default glowing fireball hover beside Ancião Orin's left hand
      if (parts.fireball) {
        parts.fireball.position.set(0.56, 0.98 + Math.sin(elapsed * 4.5) * 0.05, 0.24);
        const fs = 0.95 + Math.sin(elapsed * 8) * 0.12;
        parts.fireball.scale.setScalar(fs);
      }

      // Default Orbela crystal pulse
      if (parts.crystalMat && parts.crystalGlow) {
        parts.crystalMat.emissiveIntensity = 0.78 + Math.sin(elapsed * 3.8) * 0.16;
        (parts.crystalGlow.material as THREE.MeshBasicMaterial).opacity =
          0.18 + Math.sin(elapsed * 3.8) * 0.06;
      }

      // --- FULL ARTICULATED 3D TAUNT ANIMATIONS IN MENU ---
      if (tauntProgress !== null && tauntProgress >= 0 && tauntProgress <= 1) {
        const p = tauntProgress;

        if (cardId === 'orbela') {
          // Orbela: slams both stone fists together twice & amber crystal flares bright!
          const slamWave = Math.abs(Math.sin(p * Math.PI * 2));
          const windup = Math.sin(p * Math.PI * 4);
          leftArm.rotation.x = -1.15 * slamWave;
          rightArm.rotation.x = -1.15 * slamWave;
          leftArm.rotation.z = windup < 0 ? 0.55 : -0.68;
          rightArm.rotation.z = windup < 0 ? -0.55 : 0.68;
          body.position.y = Math.max(0, windup) * -0.06;

          const clangPeak = Math.max(0, Math.sin(p * Math.PI * 2) ** 6);
          if (parts.crystalMat && parts.crystalGlow) {
            parts.crystalMat.emissiveIntensity = 0.85 + clangPeak * 2.1;
            (parts.crystalGlow.material as THREE.MeshBasicMaterial).opacity = 0.22 + clangPeak * 0.55;
            parts.crystalGlow.scale.setScalar(1 + clangPeak * 0.48);
          }
          if (parts.fistSpark) {
            (parts.fistSpark.material as THREE.MeshBasicMaterial).opacity = clangPeak * 0.95;
            parts.fistSpark.scale.setScalar(0.6 + clangPeak * 1.6);
            parts.fistSpark.rotation.z = p * 12;
          }
        } else if (cardId === 'krik') {
          // Krik: hops playfully from foot to foot & waves right hand making a "vem cá!" gesture!
          const step = Math.sin(p * Math.PI * 6);
          body.position.y = Math.abs(step) * 0.24;
          body.rotation.z = step * 0.14;
          leftLeg.position.y = 0.56 + Math.max(0, step) * 0.22;
          rightLeg.position.y = 0.56 + Math.max(0, -step) * 0.22;
          // Right arm raised toward camera doing beckoning wave!
          rightArm.rotation.x = -1.45;
          rightArm.rotation.z = -0.25;
          rightArm.rotation.y = Math.sin(p * Math.PI * 8) * 0.35;
          head.rotation.z = -step * 0.12;
        } else if (cardId === 'velo') {
          // Velo: twirls both silver swords in 3D wrists, then points right blade straight at the camera!
          if (p < 0.6) {
            const sp = p / 0.6;
            leftArm.rotation.z = 0.55;
            rightArm.rotation.z = -0.55;
            leftArm.rotation.x = -0.45;
            rightArm.rotation.x = -0.45;
            if (parts.leftWrist) parts.leftWrist.rotation.x = sp * Math.PI * 10;
            if (parts.rightWrist) parts.rightWrist.rotation.x = -sp * Math.PI * 10;
            body.rotation.y = Math.sin(sp * Math.PI * 2) * 0.22;
          } else {
            const pt = (p - 0.6) / 0.4;
            const thrust = Math.sin(Math.min(1, pt * 1.4) * Math.PI * 0.5);
            body.rotation.y = 0.28 * thrust;
            rightArm.rotation.x = -1.52 * thrust; // Point right sword straight at camera!
            rightArm.rotation.z = 0.12 * thrust;
            leftArm.rotation.x = 0.35 * thrust;
            head.rotation.x = 0.08 * thrust;
          }
        } else if (cardId === 'tartan') {
          // Tartan: stretches neck forward biting the air twice, then thumps his spiky shell!
          if (p < 0.56) {
            const bp = p / 0.56;
            const lunge = Math.abs(Math.sin(bp * Math.PI * 2));
            if (parts.neck) parts.neck.position.set(0, 0.96, 0.3 + lunge * 0.34);
            if (parts.jaw) parts.jaw.rotation.x = lunge * 0.65; // Snaps jaw wide open & shut!
            body.rotation.x = lunge * 0.12;
          } else {
            const tp = (p - 0.56) / 0.44;
            const thump = Math.abs(Math.sin(tp * Math.PI * 2));
            rightArm.rotation.z = -0.5 + thump * 1.1;
            rightArm.rotation.x = -0.65 * thump;
            body.rotation.z = thump * 0.08;
            if (parts.shellThumpRing) {
              (parts.shellThumpRing.material as THREE.MeshBasicMaterial).opacity = thump * 0.72;
              parts.shellThumpRing.scale.setScalar(0.85 + thump * 0.85);
            }
          }
        } else if (cardId === 'anciao') {
          // Ancião Orin: laughs heartily (shoulders/head/beard bouncing) & tosses fireball hand to hand!
          const toss = Math.sin(p * Math.PI * 2); // -1 (right) .. +1 (left)
          const arcY = Math.abs(Math.cos(p * Math.PI * 2)) * 0.78;
          const laughBounce = Math.abs(Math.sin(p * Math.PI * 8));

          head.rotation.x = -0.14 - laughBounce * 0.14;
          body.position.y = laughBounce * 0.08;
          if (parts.beard) parts.beard.rotation.x = laughBounce * 0.28;

          // Arms catch & toss rhythmically
          leftArm.rotation.x = -0.55 - Math.max(0, toss) * 0.45;
          rightArm.rotation.x = -0.45 - Math.max(0, -toss) * 0.35;

          if (parts.fireball) {
            parts.fireball.position.set(toss * 0.58, 1.04 + arcY, 0.32);
            parts.fireball.scale.setScalar(1.05 + laughBounce * 0.18);
          }
        }
        return;
      }

      // --- LIVE COMBAT ANIMATIONS ---
      if (animState === 'lunge') {
        const s = Math.sin(animProgress * Math.PI);
        body.rotation.x = s * 0.36;
        rightArm.rotation.x = -s * 1.45;
        if (cardId === 'tartan' && parts.neck && parts.jaw) {
          parts.neck.position.z = 0.3 + s * 0.35;
          parts.jaw.rotation.x = s * 0.7;
        }
      } else if (animState === 'special') {
        const s = Math.sin(animProgress * Math.PI);
        leftArm.rotation.x = -s * 1.55;
        rightArm.rotation.x = -s * 1.55;
        if (cardId === 'orbela' && parts.crystalMat) {
          parts.crystalMat.emissiveIntensity = 1.0 + s * 2.4;
        }
        if (cardId === 'anciao' && parts.fireball) {
          parts.fireball.position.set(0, 1.85 + s * 0.4, 0.28);
          parts.fireball.scale.setScalar(1.4 + s * 0.8);
        }
      } else if (animState === 'leap') {
        body.rotation.x = animProgress < 0.5 ? -0.45 : 0.6;
        leftLeg.rotation.x = -0.65;
        rightLeg.rotation.x = 0.45;
      } else if (animState === 'spin') {
        leftArm.rotation.z = 1.3;
        rightArm.rotation.z = -1.3;
        if (parts.leftWrist) parts.leftWrist.rotation.x = animProgress * Math.PI * 8;
        if (parts.rightWrist) parts.rightWrist.rotation.x = -animProgress * Math.PI * 8;
      }
    },
    dispose() {
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
          else m.material.dispose();
        }
      });
    },
  };

  return hero;
}

export function buildRiggedArena1Hero(cardId: string, team: 'ally' | 'enemy'): RiggedHero {
  switch (cardId) {
    case 'orbela':
      return buildOrbelaRig(team);
    case 'krik':
      return buildKrikRig(team);
    case 'velo':
      return buildVeloRig(team);
    case 'tartan':
      return buildTartanRig(team);
    case 'anciao':
      return buildAnciaoOrinRig(team);
    default:
      return buildOrbelaRig(team);
  }
}
