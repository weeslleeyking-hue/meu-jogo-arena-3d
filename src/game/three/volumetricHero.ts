// Volumetric 3D Hero Builder with genuine sculpted 3D mass ("massa") via distance-transform relief shells:
// - Every hero gets a plump, rounded, watertight 3D body (inflated front shell + inflated back shell +
//   solid hero-colored rim walls) built directly from their high-resolution CGI silhouette!
// - Zero flat cardboard sheets, ZERO brown sphere poking out of Orbela's belly, and 100% original textures preserved!
// - Full 4-view turnaround mode (FRONT, SIDE, BACK, TOP) smoothly cross-fades Orbela's real sculpted views during orbit.

import * as THREE from 'three';
import { buildReliefBodyGeometries } from './reliefMesh';
import { createEmberShield, createShieldBubble } from './shieldBubble';
import { createTartanShellRig, evaluateTartanShellSequence } from './tartanShell';

export interface HeroExtraViews {
  sideTex: THREE.Texture;
  sideAspect: number;
  topTex: THREE.Texture;
  topAspect: number;
}

export interface VolumetricHero {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  ring: THREE.Mesh;
  shieldDome: THREE.Mesh;
  fireball?: THREE.Group;
  crystalGlow?: THREE.Mesh;
  accentLight?: THREE.PointLight;
  hasDeathClip?: boolean;
  animator?: import('../battleSim').HeroAnimatorController;
  getOrbWorldPos?: (out: THREE.Vector3) => boolean;
  resetToIdle?: () => void;
  setEnemyHiddenFactor: (opacity: number) => void;
  applyPose: (opts: {
    elapsed: number;
    slotIndex: number;
    tauntProgress: number | null;
    isBattle: boolean;
    animState: 'idle' | 'lunge' | 'special' | 'leap' | 'burrow' | 'spin' | 'hit' | 'dead';
    animProgress: number;
    animTimer?: number;
    animDuration?: number;
    hitFlash: number;
    hasShield: boolean;
    emberShield?: number;
    emberShieldMax?: number;
    baseYaw: number;
    facingYaw?: number;
    battleSpeed?: number;
    hitStop?: boolean;
    camWorldPos?: THREE.Vector3;
  }) => void;
  dispose: () => void;
}

// Balanced, slightly smaller hero heights so all 5 breathe cleanly across the wide V formation
const HERO_HEIGHT: Record<string, number> = {
  orbela: 1.72,
  krik: 1.76,
  velo: 1.82,
  tartan: 1.72,
  anciao: 1.84,
};

// Solid front-to-back 3D sculpted mass depth per hero (tankier heroes get thicker, chunkier volume!)
const HERO_MASS: Record<string, { depth: number; rimHalf: number }> = {
  orbela: { depth: 0.44, rimHalf: 0.14 },
  tartan: { depth: 0.46, rimHalf: 0.14 },
  anciao: { depth: 0.36, rimHalf: 0.11 },
  velo: { depth: 0.28, rimHalf: 0.085 },
  krik: { depth: 0.27, rimHalf: 0.08 },
};

function pulseBump(p: number, center: number, halfWidth: number): number {
  const d = Math.abs(p - center);
  if (d >= halfWidth) return 0;
  return Math.cos((d / halfWidth) * (Math.PI / 2));
}

function smoothEnv(p: number, edge = 0.12): number {
  if (p < edge) return Math.sin((p / edge) * (Math.PI / 2));
  if (p > 1 - edge) return Math.sin(((1 - p) / edge) * (Math.PI / 2));
  return 1;
}

const _tmpHeroWorld = new THREE.Vector3();
const _tmpDir = new THREE.Vector3();

export function buildVolumetricHero(
  cardId: string,
  team: 'ally' | 'enemy',
  frontTex: THREE.Texture,
  backTex: THREE.Texture,
  aspect: number,
  extraViews?: HeroExtraViews,
): VolumetricHero {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const h = HERO_HEIGHT[cardId] ?? 2.04;
  const w = h * Math.max(0.7, Math.min(1.38, aspect || 0.92));
  const mass = HERO_MASS[cardId] ?? { depth: 0.32, rimHalf: 0.095 };

  // Ground team selection ring
  const ringMat = new THREE.MeshBasicMaterial({
    color: team === 'ally' ? 0x4fc3f7 : 0xf87171,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.56, 0.71, 32), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  root.add(ring);

  // Translucent 3D Fresnel shield bubble wrapping entire hero (floor to above head)
  const shieldBubble = createShieldBubble(h);
  const shieldDome = shieldBubble.dome;
  root.add(shieldDome);

  // Red spiked Escudo de Brasas rig exclusively for Ancião Orin (Mago)
  const emberShieldRig = cardId === 'anciao' ? createEmberShield(h) : null;
  if (emberShieldRig) root.add(emberShieldRig.group);

  // Sculpted 3D spinning turtle shell exclusively for Tartan's special ("Casco Giratório")
  const tartanShellRig = cardId === 'tartan' ? createTartanShellRig() : null;
  if (tartanShellRig) root.add(tartanShellRig.group);
  let lastTartanElapsed = -1;

  const has4Views = Boolean(extraViews);
  const fadeMats: THREE.Material[] = [ringMat];
  const flashMats: THREE.MeshStandardMaterial[] = [];
  const disposableGeos: THREE.BufferGeometry[] = [ring.geometry];
  const disposableMats: THREE.Material[] = [ringMat];
  const clonedTextures: THREE.Texture[] = [];

  let outerOpacity = 1.0;

  // Build watertight inflated 3D relief shells directly from the hero's exact CGI silhouette!
  // Gives EVERY hero genuine plump 3D mass ("massa") with ZERO protruding spheres or lost textures!
  const relief = buildReliefBodyGeometries(frontTex, w, h, mass.depth, mass.rimHalf);
  disposableGeos.push(relief.frontGeo, relief.backGeo, relief.rimGeo);

  // Sculpted 3D FRONT shell facing +Z (100% crisp original CGI front texture!)
  const frontMat = new THREE.MeshStandardMaterial({
    map: frontTex,
    alphaTest: 0.34,
    transparent: true,
    roughness: 0.68,
    metalness: 0.08,
    side: THREE.FrontSide,
  });
  fadeMats.push(frontMat);
  flashMats.push(frontMat);
  disposableMats.push(frontMat);
  const frontMesh = new THREE.Mesh(relief.frontGeo, frontMat);
  frontMesh.castShadow = true;
  frontMesh.receiveShadow = true;
  const frontDepth = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    map: frontTex,
    alphaTest: 0.42,
  });
  frontMesh.customDepthMaterial = frontDepth;
  disposableMats.push(frontDepth);
  bodyPivot.add(frontMesh);

  // Sculpted 3D BACK shell facing -Z (100% crisp original CGI back texture!)
  const backMat = new THREE.MeshStandardMaterial({
    map: backTex,
    alphaTest: 0.34,
    transparent: true,
    roughness: 0.7,
    metalness: 0.08,
    side: THREE.FrontSide,
  });
  fadeMats.push(backMat);
  flashMats.push(backMat);
  disposableMats.push(backMat);
  const backMesh = new THREE.Mesh(relief.backGeo, backMat);
  backMesh.castShadow = true;
  backMesh.receiveShadow = true;
  const backDepth = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    map: backTex,
    alphaTest: 0.42,
  });
  backMesh.customDepthMaterial = backDepth;
  disposableMats.push(backDepth);
  bodyPivot.add(backMesh);

  // Solid vertex-colored watertight rim walls sealing the perimeter between front & back shells!
  const rimMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.84,
    metalness: 0.06,
    transparent: true,
    opacity: 1,
    side: THREE.DoubleSide,
  });
  fadeMats.push(rimMat);
  flashMats.push(rimMat);
  disposableMats.push(rimMat);
  const rimMesh = new THREE.Mesh(relief.rimGeo, rimMat);
  rimMesh.castShadow = true;
  bodyPivot.add(rimMesh);

  let sideRightMesh: THREE.Mesh | undefined;
  let sideRightMat: THREE.MeshStandardMaterial | undefined;
  let sideLeftMesh: THREE.Mesh | undefined;
  let sideLeftMat: THREE.MeshStandardMaterial | undefined;
  let topMesh: THREE.Mesh | undefined;
  let topMat: THREE.MeshStandardMaterial | undefined;

  if (extraViews) {
    // Full 4-view turnaround mode (Orbela's FRONT / SIDE / BACK / TOP sculpted views!)
    // Side planes carry a subtle rounded pillow bulge too so side views ALSO feel thick & 3D!
    const sideW = h * Math.max(0.55, Math.min(1.15, extraViews.sideAspect || 0.78));
    const sideRelief = buildReliefBodyGeometries(extraViews.sideTex, sideW, h, mass.depth * 0.65, 0.04);
    disposableGeos.push(sideRelief.frontGeo, sideRelief.backGeo, sideRelief.rimGeo);

    sideRightMat = new THREE.MeshStandardMaterial({
      map: extraViews.sideTex,
      alphaTest: 0.28,
      transparent: true,
      roughness: 0.7,
      metalness: 0.08,
      side: THREE.FrontSide,
    });
    fadeMats.push(sideRightMat);
    flashMats.push(sideRightMat);
    disposableMats.push(sideRightMat);
    sideRightMesh = new THREE.Mesh(sideRelief.frontGeo, sideRightMat);
    sideRightMesh.rotation.y = -Math.PI / 2;
    sideRightMesh.castShadow = true;
    const srDepth = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      map: extraViews.sideTex,
      alphaTest: 0.42,
    });
    sideRightMesh.customDepthMaterial = srDepth;
    disposableMats.push(srDepth);
    bodyPivot.add(sideRightMesh);

    const sideMirrorTex = extraViews.sideTex.clone();
    sideMirrorTex.wrapS = THREE.RepeatWrapping;
    sideMirrorTex.repeat.set(-1, 1);
    sideMirrorTex.offset.set(1, 0);
    sideMirrorTex.needsUpdate = true;
    clonedTextures.push(sideMirrorTex);

    sideLeftMat = new THREE.MeshStandardMaterial({
      map: sideMirrorTex,
      alphaTest: 0.28,
      transparent: true,
      roughness: 0.7,
      metalness: 0.08,
      side: THREE.FrontSide,
    });
    fadeMats.push(sideLeftMat);
    flashMats.push(sideLeftMat);
    disposableMats.push(sideLeftMat);
    sideLeftMesh = new THREE.Mesh(sideRelief.frontGeo, sideLeftMat);
    sideLeftMesh.rotation.y = Math.PI / 2;
    sideLeftMesh.castShadow = true;
    const slDepth = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      map: sideMirrorTex,
      alphaTest: 0.42,
    });
    sideLeftMesh.customDepthMaterial = slDepth;
    disposableMats.push(slDepth);
    bodyPivot.add(sideLeftMesh);

    // Overhead TOP crown plane positioned high near the crystal dome (NEVER slicing through belly!)
    const topW = w * 0.9;
    const topD = topW / Math.max(0.75, Math.min(1.6, extraViews.topAspect || 1.25));
    const topGeo = new THREE.PlaneGeometry(topW, topD);
    disposableGeos.push(topGeo);

    topMat = new THREE.MeshStandardMaterial({
      map: extraViews.topTex,
      alphaTest: 0.28,
      transparent: true,
      roughness: 0.68,
      metalness: 0.08,
      side: THREE.DoubleSide,
    });
    fadeMats.push(topMat);
    flashMats.push(topMat);
    disposableMats.push(topMat);
    topMesh = new THREE.Mesh(topGeo, topMat);
    topMesh.position.set(0, h * 0.86, 0);
    topMesh.rotation.x = -Math.PI / 2;
    topMesh.visible = false;
    bodyPivot.add(topMesh);
  }

  // Hero-specific real 3D glowing accents & props
  let crystalGlow: THREE.Mesh | undefined;
  let fireball: THREE.Group | undefined;
  let accentLight: THREE.PointLight | undefined;

  if (cardId === 'orbela') {
    const cGeo = new THREE.SphereGeometry(0.42, 12, 10);
    const cMat = new THREE.MeshBasicMaterial({
      color: 0xffb32c,
      transparent: true,
      opacity: 0.2,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    disposableGeos.push(cGeo);
    disposableMats.push(cMat);
    crystalGlow = new THREE.Mesh(cGeo, cMat);
    crystalGlow.position.set(0, h * 0.82, 0.04);
    bodyPivot.add(crystalGlow);

    accentLight = new THREE.PointLight(0xffa420, 1.0, 4.5);
    accentLight.position.set(0, h * 0.85, 0.34);
    bodyPivot.add(accentLight);
  }

  if (cardId === 'anciao') {
    fireball = new THREE.Group();
    const coreGeo = new THREE.SphereGeometry(0.2, 12, 12);
    const coreMat = new THREE.MeshBasicMaterial({ color: 0xfff3a8 });
    const haloGeo = new THREE.SphereGeometry(0.3, 12, 12);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xff7b00,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    disposableGeos.push(coreGeo, haloGeo);
    disposableMats.push(coreMat, haloMat);
    fireball.add(new THREE.Mesh(coreGeo, coreMat), new THREE.Mesh(haloGeo, haloMat));
    fireball.position.set(w * 0.36, h * 0.62, 0.42);
    bodyPivot.add(fireball);

    accentLight = new THREE.PointLight(0xff8c1a, 1.3, 3.8);
    accentLight.position.copy(fireball.position);
    bodyPivot.add(accentLight);
  }

  const updateDirectionalFade = (camWorldPos?: THREE.Vector3) => {
    if (!has4Views || !sideRightMat || !sideLeftMat || !topMat) {
      frontMat.opacity = outerOpacity;
      backMat.opacity = outerOpacity;
      rimMat.opacity = outerOpacity;
      return;
    }

    if (!camWorldPos) {
      frontMat.opacity = outerOpacity;
      backMat.opacity = outerOpacity;
      rimMat.opacity = outerOpacity;
      sideRightMat.opacity = 0;
      sideLeftMat.opacity = 0;
      topMat.opacity = 0;
      if (sideRightMesh) sideRightMesh.visible = false;
      if (sideLeftMesh) sideLeftMesh.visible = false;
      if (topMesh) topMesh.visible = false;
      return;
    }

    bodyPivot.getWorldPosition(_tmpHeroWorld);
    _tmpDir.set(
      camWorldPos.x - _tmpHeroWorld.x,
      camWorldPos.y - (_tmpHeroWorld.y + h * 0.5),
      camWorldPos.z - _tmpHeroWorld.z,
    );
    if (_tmpDir.lengthSq() < 0.0001) return;
    _tmpDir.normalize();

    const yaw = bodyPivot.rotation.y;
    const cosY = Math.cos(-yaw);
    const sinY = Math.sin(-yaw);
    const lx = _tmpDir.x * cosY + _tmpDir.z * sinY;
    const lz = -_tmpDir.x * sinY + _tmpDir.z * cosY;
    const ly = _tmpDir.y;

    const absZ = Math.abs(lz);
    const absX = Math.abs(lx);

    const rawFront = lz > 0 ? Math.pow(absZ, 2.2) : 0;
    const rawBack = lz < 0 ? Math.pow(absZ, 2.2) : 0;
    const rawRight = lx < 0 ? Math.pow(absX, 2.2) : 0;
    const rawLeft = lx > 0 ? Math.pow(absX, 2.2) : 0;
    const horizMax = Math.max(0.001, rawFront, rawBack, rawRight, rawLeft);

    let frontW = rawFront / horizMax;
    let backW = rawBack / horizMax;
    let sideRightW = rawRight / horizMax;
    let sideLeftW = rawLeft / horizMax;

    frontW = frontW < 0.36 ? 0 : Math.min(1, (frontW - 0.36) / 0.52);
    backW = backW < 0.36 ? 0 : Math.min(1, (backW - 0.36) / 0.52);
    sideRightW = sideRightW < 0.36 ? 0 : Math.min(1, (sideRightW - 0.36) / 0.52);
    sideLeftW = sideLeftW < 0.36 ? 0 : Math.min(1, (sideLeftW - 0.36) / 0.52);

    // Reveal TOP amber crown only from genuinely steep overhead camera angles
    const topW = ly > 0.72 ? Math.min(1, (ly - 0.72) / 0.22) : 0;
    const vertKeep = 1 - topW * 0.55;

    frontW *= vertKeep;
    backW *= vertKeep;
    sideRightW *= vertKeep;
    sideLeftW *= vertKeep;

    const sideMax = Math.max(sideRightW, sideLeftW);
    const rimW = Math.max(0, 1 - sideMax * 1.15);

    frontMesh.visible = frontW * outerOpacity > 0.03;
    backMesh.visible = backW * outerOpacity > 0.03;
    rimMesh.visible = rimW * outerOpacity > 0.03;
    if (sideRightMesh) sideRightMesh.visible = sideRightW * outerOpacity > 0.03;
    if (sideLeftMesh) sideLeftMesh.visible = sideLeftW * outerOpacity > 0.03;
    if (topMesh) topMesh.visible = topW * outerOpacity > 0.03;

    frontMat.opacity = frontW * outerOpacity;
    backMat.opacity = backW * outerOpacity;
    rimMat.opacity = rimW * outerOpacity;
    sideRightMat.opacity = sideRightW * outerOpacity;
    sideLeftMat.opacity = sideLeftW * outerOpacity;
    topMat.opacity = topW * outerOpacity;

    frontMat.depthWrite = frontW > 0.78;
    backMat.depthWrite = backW > 0.78;
    rimMat.depthWrite = rimW > 0.78;
    sideRightMat.depthWrite = sideRightW > 0.78;
    sideLeftMat.depthWrite = sideLeftW > 0.78;
    topMat.depthWrite = topW > 0.85;
  };

  const setEnemyHiddenFactor = (opacity: number) => {
    outerOpacity = opacity;
    const vis = opacity > 0.02;
    root.visible = vis;
    if (!vis) return;
    ringMat.opacity = 0.9 * opacity;
    if (!has4Views) {
      frontMat.opacity = opacity;
      backMat.opacity = opacity;
      rimMat.opacity = opacity;
    }
  };

  const applyPose: VolumetricHero['applyPose'] = ({
    elapsed,
    slotIndex,
    tauntProgress,
    isBattle,
    animState,
    animProgress,
    animTimer = 0,
    hitFlash,
    hasShield,
    emberShield,
    emberShieldMax,
    baseYaw,
    camWorldPos,
  }) => {
    const dtTartan = lastTartanElapsed < 0 ? 0.016 : Math.min(0.05, Math.max(0.001, elapsed - lastTartanElapsed));
    lastTartanElapsed = elapsed;

    shieldBubble.update(hasShield, elapsed, slotIndex, outerOpacity);
    emberShieldRig?.update(emberShield ?? 0, emberShieldMax ?? 600, elapsed, slotIndex, outerOpacity);

    const breath = Math.sin(elapsed * 2.1 + slotIndex * 1.35);
    let posY = 0;
    let posZ = 0;
    let scaleX = 1 - breath * 0.012;
    let scaleY = 1 + breath * 0.02;
    let scaleZ = 1 + breath * 0.015;
    let rotX = 0;
    let rotY = baseYaw;
    let rotZ = Math.sin(elapsed * 1.05 + slotIndex * 1.7) * 0.016;
    let tartanBodyOpacityMult = 1;

    const flash = Math.max(0, Math.min(1, hitFlash));
    for (const m of flashMats) {
      m.emissive.setHex(flash > 0.08 ? 0xff4444 : 0x000000);
      m.emissiveIntensity = flash * 0.85;
    }

    if (tauntProgress !== null && !isBattle) {
      const p = Math.max(0, Math.min(1, tauntProgress));
      const env = smoothEnv(p, 0.14);

      if (cardId === 'orbela') {
        const slam1 = pulseBump(p, 0.34, 0.14) * env;
        const slam2 = pulseBump(p, 0.72, 0.14) * env;
        const slam = Math.max(slam1, slam2);
        const rise = pulseBump(p, 0.16, 0.12) * env;
        posY = rise * 0.12 - slam * 0.04;
        scaleY = 1 + rise * 0.04 - slam * 0.06;
        scaleX = 1 + slam * 0.08;
        scaleZ = 1 + slam * 0.08;
        rotX = -rise * 0.06 + slam * 0.08;
        rotY = baseYaw + Math.sin(p * Math.PI * 2) * 0.34 * env;
        if (crystalGlow) {
          (crystalGlow.material as THREE.MeshBasicMaterial).opacity = 0.22 + slam * 0.68;
          crystalGlow.scale.setScalar(1 + slam * 0.72);
        }
        if (accentLight) accentLight.intensity = 1.0 + slam * 4.5;
      } else if (cardId === 'krik') {
        if (p < 0.62) {
          const hp = p / 0.62;
          const lift = Math.abs(Math.sin(hp * Math.PI * 3)) * env;
          const sway = Math.sin(hp * Math.PI * 1.5) * env;
          posY = lift * 0.62;
          rotZ = sway * 0.1;
          rotY = baseYaw + sway * 0.18;
          scaleY = 1 + lift * 0.06 - (1 - lift) * 0.03 * env;
          scaleX = 1 - lift * 0.04 + (1 - lift) * 0.03 * env;
        } else {
          const q = (p - 0.62) / 0.38;
          const bow = Math.sin(q * Math.PI) * env;
          rotX = bow * 0.14;
          rotY = baseYaw + Math.sin(q * Math.PI * 2) * 0.15 * env;
          posZ = bow * 0.28;
        }
      } else if (cardId === 'velo') {
        if (p < 0.58) {
          const q = p / 0.58;
          const eased = q < 0.5 ? 2 * q * q : 1 - Math.pow(-2 * q + 2, 2) / 2;
          rotY = baseYaw + eased * Math.PI * 2;
          posY = Math.sin(q * Math.PI) * 0.32 * env;
        } else {
          const q = (p - 0.58) / 0.42;
          const thrust = Math.sin(q * Math.PI) * env;
          posZ = thrust * 0.45;
          rotX = thrust * 0.08;
          scaleX = 1 + thrust * 0.06;
          scaleY = 1 + thrust * 0.06;
        }
      } else if (cardId === 'tartan') {
        if (p < 0.48) {
          const q = p / 0.48;
          const lunge = Math.max(pulseBump(q, 0.28, 0.18), pulseBump(q, 0.72, 0.18)) * env;
          posZ = lunge * 0.42;
          rotX = lunge * 0.14;
          scaleY = 1 - lunge * 0.04;
          scaleX = 1 + lunge * 0.06;
        } else {
          const q = (p - 0.48) / 0.52;
          const lift = Math.max(pulseBump(q, 0.24, 0.18), pulseBump(q, 0.68, 0.18)) * env;
          const slam = Math.max(pulseBump(q, 0.4, 0.1), pulseBump(q, 0.82, 0.1)) * env;
          posY = lift * 0.48;
          scaleY = 1 + lift * 0.06 - slam * 0.1;
          scaleX = 1 - lift * 0.04 + slam * 0.12;
        }
      } else if (cardId === 'anciao') {
        const bounce = Math.abs(Math.sin(p * Math.PI * 6)) * env;
        posY = bounce * 0.12;
        rotZ = Math.sin(p * Math.PI * 3) * 0.055 * env;
        if (fireball) {
          const u = p * 3;
          const seg = Math.floor(Math.min(2.999, u));
          const frac = u - seg;
          const toLeft = seg % 2 === 0;
          const x0 = toLeft ? w * 0.36 : -w * 0.36;
          const x1 = toLeft ? -w * 0.36 : w * 0.36;
          fireball.position.x = x0 + (x1 - x0) * frac;
          fireball.position.y = h * 0.6 + Math.sin(frac * Math.PI) * 0.92;
          fireball.position.z = 0.44 + Math.sin(frac * Math.PI) * 0.24;
          fireball.scale.setScalar(0.95 + Math.sin(frac * Math.PI) * 0.35);
          if (accentLight) {
            accentLight.position.copy(fireball.position);
            accentLight.intensity = 1.6 + Math.sin(frac * Math.PI) * 1.4;
          }
        }
      }
    } else if (isBattle) {
      if (animState === 'lunge') {
        const k = Math.sin(animProgress * Math.PI);
        posZ = (team === 'ally' ? -0.65 : 0.65) * k;
        scaleY = 1 + k * 0.05;
        rotX = (team === 'ally' ? -0.14 : 0.14) * k;
      } else if (animState === 'leap') {
        const k = Math.sin(animProgress * Math.PI);
        posY = k * 3.1;
        scaleY = 1 + k * 0.08;
      } else if (animState === 'spin' && cardId === 'tartan' && tartanShellRig) {
        const phase = evaluateTartanShellSequence(animTimer);
        tartanShellRig.update(phase, baseYaw, dtTartan, outerOpacity);
        if (phase.active) {
          scaleX = phase.bodyScale;
          scaleY = phase.bodyScale;
          scaleZ = phase.bodyScale;
          posY = phase.bodyYOffset;
          rotY = baseYaw;
          rotZ = 0;
          tartanBodyOpacityMult = phase.bodyOpacity;
        }
      } else if (animState === 'spin') {
        rotY = baseYaw + animProgress * Math.PI * 6;
        posY = Math.sin(animProgress * Math.PI) * 0.38;
      } else if (animState === 'special') {
        const k = Math.sin(animProgress * Math.PI);
        posY = k * 0.26;
        scaleX = 1 + k * 0.1;
        scaleY = 1 + k * 0.1;
        if (crystalGlow) {
          (crystalGlow.material as THREE.MeshBasicMaterial).opacity = 0.3 + k * 0.7;
          crystalGlow.scale.setScalar(1 + k * 1.1);
        }
        if (accentLight) accentLight.intensity = 1.4 + k * 4.5;
      } else if (animState === 'hit') {
        const s = Math.sin(animProgress * Math.PI * 6) * (1 - animProgress);
        rotZ = s * 0.12;
      }
    } else {
      if (crystalGlow) {
        const g = Math.sin(elapsed * 2.4) * 0.5 + 0.5;
        (crystalGlow.material as THREE.MeshBasicMaterial).opacity = 0.14 + g * 0.16;
        crystalGlow.scale.setScalar(0.95 + g * 0.1);
      }
      if (accentLight && cardId === 'orbela') {
        accentLight.intensity = 0.92 + Math.sin(elapsed * 2.4) * 0.26;
      }
      if (fireball) {
        fireball.position.set(w * 0.36, h * 0.62 + Math.sin(elapsed * 3.2) * 0.07, 0.42);
        fireball.scale.setScalar(1 + Math.sin(elapsed * 5.0) * 0.06);
        if (accentLight) {
          accentLight.position.copy(fireball.position);
          accentLight.intensity = 1.3;
        }
      }
    }

    // Keep Tartan's shell particle pool stepping smoothly even after returning to idle
    if (tartanShellRig && !(isBattle && animState === 'spin')) {
      tartanShellRig.update(evaluateTartanShellSequence(-1), baseYaw, dtTartan, outerOpacity);
    }

    bodyPivot.position.set(0, posY, posZ);
    bodyPivot.scale.set(scaleX, scaleY, scaleZ);
    bodyPivot.rotation.set(rotX, rotY, rotZ);

    updateDirectionalFade(camWorldPos);

    if (tartanBodyOpacityMult < 0.999) {
      const effOp = outerOpacity * tartanBodyOpacityMult;
      const bodyVis = effOp > 0.02;
      frontMesh.visible = bodyVis;
      backMesh.visible = bodyVis;
      rimMesh.visible = bodyVis;
      frontMat.opacity = effOp;
      backMat.opacity = effOp;
      rimMat.opacity = effOp;
    } else if (tartanShellRig) {
      frontMesh.visible = outerOpacity > 0.03;
      backMesh.visible = outerOpacity > 0.03;
      rimMesh.visible = outerOpacity > 0.03;
    }

    const ringScale = Math.max(0.7, 1 - posY * 0.12);
    ring.scale.setScalar(ringScale);
  };

  const dispose = () => {
    shieldBubble.dispose();
    emberShieldRig?.dispose();
    tartanShellRig?.dispose();
    for (const g of disposableGeos) g.dispose();
    for (const m of disposableMats) m.dispose();
    for (const t of clonedTextures) t.dispose();
  };

  return {
    root,
    bodyPivot,
    ring,
    shieldDome,
    fireball,
    crystalGlow,
    accentLight,
    setEnemyHiddenFactor,
    applyPose,
    dispose,
  };
}
