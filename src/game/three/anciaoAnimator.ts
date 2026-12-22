// Dedicated Mixamo 65-bone procedural animator crafted specifically for the new 3D Ancião Orin model
// (/models/anciao_orin.glb). Every rotation is authored in true MODEL space (+Z forward, +Y up, +X left)
// and converted into each bone's exact rest parent frame so shoulders, elbows, spine, neck, and knees
// bend naturally with zero diagonal twists.
//
// Signature choreography:
// - Staff side (RightHand): slams firmly onto the ground for BOTH lobby taunt & Chuva de Meteoros special!
// - Orb side (LeftHand): holds a live glowing magic orb that:
//     * Idle waiting turn: periodically performs a power gesture making the orb vanish & reappear!
//     * Basic attack (ranged): raises & throws the orb toward the enemy target (projectile turns into fire!).
//     * Special (ranged): channels skyward energy while the right hand slams the staff on the ground.

import * as THREE from 'three';
import type { HeroAnimActionKey } from '../battleSim';

interface BoneBind {
  bone: THREE.Bone;
  restLocalQ: THREE.Quaternion;
  restParentWorldQInv: THREE.Quaternion;
  restParentWorldQ: THREE.Quaternion;
}

type BoneKey =
  | 'hips'
  | 'spine'
  | 'spine1'
  | 'spine2'
  | 'neck'
  | 'head'
  | 'leftShoulder'
  | 'leftArm'
  | 'leftForeArm'
  | 'leftHand'
  | 'rightShoulder'
  | 'rightArm'
  | 'rightForeArm'
  | 'rightHand'
  | 'leftUpLeg'
  | 'leftLeg'
  | 'rightUpLeg'
  | 'rightLeg';

const BONE_NAMES: Record<BoneKey, string> = {
  hips: 'mixamorig:Hips',
  spine: 'mixamorig:Spine',
  spine1: 'mixamorig:Spine1',
  spine2: 'mixamorig:Spine2',
  neck: 'mixamorig:Neck',
  head: 'mixamorig:Head',
  leftShoulder: 'mixamorig:LeftShoulder',
  leftArm: 'mixamorig:LeftArm',
  leftForeArm: 'mixamorig:LeftForeArm',
  leftHand: 'mixamorig:LeftHand',
  rightShoulder: 'mixamorig:RightShoulder',
  rightArm: 'mixamorig:RightArm',
  rightForeArm: 'mixamorig:RightForeArm',
  rightHand: 'mixamorig:RightHand',
  leftUpLeg: 'mixamorig:LeftUpLeg',
  leftLeg: 'mixamorig:LeftLeg',
  rightUpLeg: 'mixamorig:RightUpLeg',
  rightLeg: 'mixamorig:RightLeg',
};

const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _worldDeltaQ = new THREE.Quaternion();
const _tempQ = new THREE.Quaternion();
const _boneWorldPos = new THREE.Vector3();
const _rootWorldInv = new THREE.Matrix4();

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / Math.max(0.0001, b - a)));
  return t * t * (3 - 2 * t);
}

function bell(p: number, start: number, peak: number, end: number): number {
  if (p <= start || p >= end) return 0;
  if (p <= peak) return smoothstep(start, peak, p);
  return 1 - smoothstep(peak, end, p);
}

export interface AnciaoRigController {
  update: (params: {
    elapsed: number;
    slotIndex: number;
    isBattle: boolean;
    tauntProgress: number | null;
    actionKey: HeroAnimActionKey;
    actionProgress: number;
    isDead: boolean;
    deathAge: number;
    hitFlash: number;
    outerOpacity: number;
  }) => void;
  reset: () => void;
  /** Updates ONLY the live hand-tracked orb while an external GLB AnimationMixer drives the bones. */
  syncOrbsOnly: (elapsed: number, outerOpacity: number, staffGlow?: number) => void;
  dispose: () => void;
}

export function createAnciaoBoneAnimator(
  modelScene: THREE.Object3D,
  modelWrap: THREE.Group,
  root: THREE.Group,
  targetH: number,
): AnciaoRigController {
  modelScene.updateMatrixWorld(true);
  const sceneWorldQInv = new THREE.Quaternion();
  modelScene.getWorldQuaternion(sceneWorldQInv).invert();

  const foundBones = new Map<string, THREE.Bone>();
  modelScene.traverse((obj) => {
    if ((obj as THREE.Bone).isBone) {
      foundBones.set(obj.name, obj as THREE.Bone);
    }
  });

  const binds: Partial<Record<BoneKey, BoneBind>> = {};
  for (const key of Object.keys(BONE_NAMES) as BoneKey[]) {
    const bone = foundBones.get(BONE_NAMES[key]);
    if (!bone) continue;
    const parentWorldQ = new THREE.Quaternion();
    if (bone.parent) {
      bone.parent.getWorldQuaternion(parentWorldQ);
      parentWorldQ.premultiply(sceneWorldQInv);
    }
    binds[key] = {
      bone,
      restLocalQ: bone.quaternion.clone(),
      restParentWorldQ: parentWorldQ.clone(),
      restParentWorldQInv: parentWorldQ.clone().invert(),
    };
  }

  // Live glowing magic Orb anchored to Ancião Orin's real LeftHand bone (vanishes & reappears on idle gesture
  // and launches away during his ranged basic attack!).
  const orbCoreMat = new THREE.MeshBasicMaterial({
    color: 0xffd166,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const orbCore = new THREE.Mesh(new THREE.SphereGeometry(0.095, 16, 16), orbCoreMat);
  root.add(orbCore);

  const orbHaloMat = new THREE.MeshBasicMaterial({
    color: 0xff7b24,
    transparent: true,
    opacity: 0.48,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const orbHalo = new THREE.Mesh(new THREE.SphereGeometry(0.155, 14, 14), orbHaloMat);
  orbCore.add(orbHalo);

  const orbLight = new THREE.PointLight(0xffa030, 1.35, 3.0);
  root.add(orbLight);

  // Brief staff-slam ground energy flash right around the RightHand staff side during taunt & special
  const staffFlashMat = new THREE.MeshBasicMaterial({
    color: 0xff9a2e,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const staffFlash = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 12), staffFlashMat);
  staffFlash.visible = false;
  root.add(staffFlash);

  const resetBone = (bind: BoneBind) => {
    bind.bone.quaternion.copy(bind.restLocalQ);
  };

  /** Applies a model-space rotation (pitch X: +forward, yaw Y: +left, roll Z: +right-tilt) cleanly onto a bone's rest pose. */
  const setBoneModelRot = (key: BoneKey, pitch: number, yaw: number, roll: number) => {
    const bind = binds[key];
    if (!bind) return;
    _euler.set(pitch, yaw, roll, 'YXZ');
    _worldDeltaQ.setFromEuler(_euler);
    _tempQ
      .copy(bind.restParentWorldQInv)
      .multiply(_worldDeltaQ)
      .multiply(bind.restParentWorldQ)
      .multiply(bind.restLocalQ);
    bind.bone.quaternion.copy(_tempQ);
  };

  const reset = () => {
    for (const key of Object.keys(binds) as BoneKey[]) {
      const bind = binds[key];
      if (bind) resetBone(bind);
    }
    modelWrap.position.set(0, 0, 0);
    modelWrap.rotation.set(0, 0, 0);
    orbCore.visible = true;
    orbCoreMat.opacity = 0.92;
    orbHaloMat.opacity = 0.48;
    orbLight.intensity = 1.35;
    staffFlash.visible = false;
    staffFlashMat.opacity = 0;
  };

  const update: AnciaoRigController['update'] = ({
    elapsed,
    slotIndex,
    isBattle,
    tauntProgress,
    actionKey,
    actionProgress: p,
    isDead,
    deathAge,
    hitFlash,
    outerOpacity,
  }) => {
    // Baseline calm wizard breathing angles (always layered subtly when alive)
    const phase = elapsed * 2.1 + slotIndex * 1.1;
    const breath = Math.sin(phase);
    const sway = Math.sin(elapsed * 1.2 + slotIndex * 0.7);
    const lookScan = Math.sin(elapsed * 0.72 + slotIndex * 1.9);

    let rootY = 0;
    let rootZ = 0;
    let rootRotX = 0;
    let rootRotZ = 0;

    let hipsP = 0, hipsY = sway * 0.032, hipsR = sway * 0.016;
    let spP = breath * 0.028, spY = 0, spR = -sway * 0.012;
    let sp1P = breath * 0.024, sp1Y = lookScan * 0.024, sp1R = 0;
    let sp2P = breath * 0.016, sp2Y = 0, sp2R = 0;
    let neckP = -breath * 0.018, neckY = lookScan * 0.035, neckR = 0;
    let headP = -breath * 0.022, headY = lookScan * 0.06, headR = sway * 0.02;

    // Natural mage stance: LeftHand (Orb) slightly forward/open, RightHand (Staff) poised
    let lShP = 0, lShR = breath * 0.018;
    let lArmP = -0.06 + breath * 0.035, lArmY = 0, lArmR = 0.05 + breath * 0.02;
    let lForeP = -0.1 - breath * 0.03, lForeY = 0;
    let lHandP = 0;

    let rShP = 0, rShR = -breath * 0.018;
    let rArmP = -0.05 - breath * 0.04, rArmY = 0, rArmR = -0.04;
    let rForeP = -0.08 + breath * 0.035, rForeY = 0;
    let rHandP = 0;

    let lUpLegP = 0, lLegP = 0;
    let rUpLegP = 0, rLegP = 0;

    // Magic Orb visibility & flare
    let orbVis = 1.0;
    let orbScale = 0.92 + Math.sin(elapsed * 4.6 + slotIndex) * 0.1;
    let orbHex = 0xffd166;
    let haloHex = 0xff7b24;

    // Staff-slam energy glow
    let staffGlow = 0;
    let staffScale = 0.85;

    if (isDead) {
      // Dramatic collapse onto arena floor (orb fades out cleanly)
      const k1 = smoothstep(0.0, 0.34, deathAge);
      const k2 = smoothstep(0.26, 0.9, deathAge);
      const drop = 1 - Math.pow(1 - k2, 2.2);

      hipsP = k1 * 0.25;
      spP = k1 * 0.35 - k2 * 0.15;
      sp1P = k1 * 0.28;
      sp2P = k1 * 0.18;
      neckP = -k1 * 0.22 + k2 * 0.3;
      headP = -k1 * 0.25 + k2 * 0.35;
      headY = k2 * 0.28;

      lArmP = -0.55 * k1 + 0.45 * k2;
      lArmR = 0.42 * k2;
      lForeP = -0.75 * k1 + 0.5 * k2;

      rArmP = -0.55 * k1 + 0.48 * k2;
      rArmR = -0.45 * k2;
      rForeP = -0.75 * k1 + 0.55 * k2;

      lUpLegP = -0.5 * k1 + 0.35 * k2;
      lLegP = 0.85 * k1 - 0.55 * k2;
      rUpLegP = -0.45 * k1 + 0.3 * k2;
      rLegP = 0.8 * k1 - 0.5 * k2;

      rootRotX = -drop * (Math.PI * 0.48);
      rootRotZ = drop * 0.14;
      rootY = drop * 0.13;
      orbVis = Math.max(0, 1 - k1 * 1.4);
    } else if (!isBattle && tauntProgress !== null) {
      // LOBBY PROVOCATION / TAUNT: raises his staff HIGH and SLAMS it onto the ground!
      const raise = bell(tauntProgress, 0.04, 0.34, 0.52);
      const slam = bell(tauntProgress, 0.4, 0.54, 0.88);
      const hold = bell(tauntProgress, 0.5, 0.62, 0.92);

      spP = -0.14 * raise + 0.26 * slam;
      sp1P = -0.12 * raise + 0.18 * slam;
      spY = -0.16 * raise + 0.14 * slam;
      headP = -0.18 * raise + 0.12 * slam;

      // Staff arm (RightArm) lifts overhead then slams straight down!
      rShP = -0.18 * raise + 0.12 * slam;
      rShR = -0.15 * raise;
      rArmP = -1.55 * raise + 0.48 * slam;
      rArmR = -0.18 * raise;
      rForeP = -0.35 * raise + 0.22 * slam;
      rHandP = 0.18 * slam;

      // Orb arm (LeftArm) balances wide
      lArmP = -0.45 * raise - 0.25 * hold;
      lArmR = 0.42 * raise + 0.18 * slam;
      lForeP = -0.35 * raise;

      // Slight knee crouch on impact
      lUpLegP = -0.22 * slam;
      lLegP = 0.28 * slam;
      rUpLegP = -0.18 * slam;
      rLegP = 0.24 * slam;
      rootY = 0.06 * raise - 0.06 * slam;

      staffGlow = Math.max(raise * 0.65, bell(tauntProgress, 0.46, 0.54, 0.82));
      staffScale = 0.75 + slam * 0.85;
      orbScale = 1.0 + raise * 0.35;
    } else if (isBattle && actionKey === 'basic') {
      // RANGED BASIC ATTACK: Stays in his slot, charges the Orb in LeftHand, LAUNCHES it toward the target
      // (turns into blazing fire mid-flight!), then materializes a fresh orb at the end of recovery!
      const wind = bell(p, 0.0, 0.26, 0.44);
      const launch = bell(p, 0.24, 0.38, 0.68);
      const recover = smoothstep(0.76, 0.98, p);

      hipsY = 0.24 * wind - 0.22 * launch;
      spY = 0.26 * wind - 0.28 * launch;
      spP = -0.08 * wind + 0.2 * launch;
      sp1P = -0.06 * wind + 0.14 * launch;
      headY = -hipsY * 0.7;
      headP = 0.05 * wind - 0.08 * launch;

      // LeftArm (Orb hand) draws back charging, snaps forward launching the orb!
      lShP = -0.08 * wind - 0.12 * launch;
      lArmP = -0.58 * wind - 0.86 * launch;
      lArmY = 0.28 * wind - 0.1 * launch;
      lArmR = 0.32 * wind - 0.06 * launch;
      lForeP = -0.78 * wind + 0.2 * launch;
      lHandP = -0.2 * wind + 0.24 * launch;

      // RightArm (Staff hand) braces back for silhouette balance
      rArmP = -0.2 * wind + 0.14 * launch;
      rArmR = -0.22 * wind - 0.1 * launch;
      rForeP = -0.25 * wind;

      // Tiny planted stance shift (NEVER walks forward!)
      lUpLegP = -0.14 * launch;
      lLegP = 0.18 * launch;
      rUpLegP = 0.12 * launch;
      rLegP = 0.1 * wind;
      rootZ = -0.05 * wind + 0.09 * launch;

      if (p < 0.34) {
        // Charging intensely right before launch!
        const ch = smoothstep(0.0, 0.32, p);
        orbVis = 1.0;
        orbScale = 1.0 + ch * 0.75;
        orbHex = ch > 0.65 ? 0xffae2b : 0xffd166;
        haloHex = ch > 0.65 ? 0xff4512 : 0xff7b24;
      } else if (p < 0.78) {
        // Orb has LEFT his hand and is flying straight toward the enemy!
        orbVis = 0;
      } else {
        // Fresh orb materializes back in his open left palm
        orbVis = recover;
        orbScale = 0.3 + recover * 0.72;
      }
    } else if (isBattle && actionKey === 'special') {
      // SPECIAL (Chuva de Meteoros): Stays planted in his slot, raises staff HIGH skyward,
      // SLAMS the staff violently onto the ground at p=0.55 to call down fire from heaven!
      const raise = bell(p, 0.0, 0.36, 0.56);
      const slam = bell(p, 0.42, 0.56, 0.88);
      const settle = bell(p, 0.52, 0.64, 0.96);

      hipsP = -0.1 * raise + 0.18 * slam;
      spP = -0.22 * raise + 0.36 * slam;
      sp1P = -0.18 * raise + 0.24 * slam;
      sp2P = -0.12 * raise + 0.14 * slam;
      neckP = -0.18 * raise + 0.16 * slam;
      headP = -0.28 * raise + 0.22 * slam;

      // RightArm (STAFF) sweeps HIGH above his head, then CRASHES straight down onto the ground!
      rShP = -0.22 * raise + 0.18 * slam;
      rShR = -0.28 * raise;
      rArmP = -1.78 * raise + 0.62 * slam;
      rArmR = -0.24 * raise + 0.08 * slam;
      rForeP = -0.28 * raise + 0.25 * slam;
      rHandP = -0.15 * raise + 0.24 * slam;

      // LeftArm (ORB) raises open toward the sky channeling meteors
      lShR = 0.24 * raise;
      lArmP = -1.25 * raise - 0.35 * settle;
      lArmR = 0.52 * raise + 0.12 * slam;
      lForeP = -0.35 * raise + 0.18 * slam;

      lUpLegP = -0.16 * raise - 0.3 * slam;
      lLegP = 0.26 * raise + 0.34 * slam;
      rUpLegP = -0.1 * raise - 0.22 * slam;
      rLegP = 0.22 * raise + 0.26 * slam;

      rootY = 0.12 * raise - 0.09 * slam;
      rootZ = 0.06 * slam;

      staffGlow = Math.max(raise * 0.9, slam * 1.0);
      staffScale = 0.85 + raise * 0.65 + slam * 0.85;
      orbScale = 1.0 + raise * 0.65;
      orbHex = p < 0.52 ? 0xffae2b : 0xff511a;
      haloHex = 0xff3b1a;
    } else if (actionKey === 'hit' || hitFlash > 0.08) {
      // Crisp defensive stagger backwards
      const k = actionKey === 'hit' ? bell(p, 0.0, 0.24, 1.0) : Math.min(1, hitFlash);
      const shake = actionKey === 'hit' ? Math.sin(p * Math.PI * 5) * (1 - p) * 0.08 : 0;

      hipsP = 0.1 * k;
      spP = -0.22 * k;
      sp1P = -0.18 * k;
      spY = 0.14 * k + shake;
      headP = -0.22 * k;
      headR = shake * 1.5;

      lArmP = -0.45 * k;
      lArmR = 0.22 * k;
      lForeP = -0.68 * k;
      rArmP = -0.42 * k;
      rArmR = -0.18 * k;
      rForeP = -0.64 * k;

      lUpLegP = -0.14 * k;
      lLegP = 0.22 * k;
      rUpLegP = 0.12 * k;
      rLegP = 0.18 * k;

      rootZ = -0.12 * k;
      orbScale = 0.92 + k * 0.15;
    } else {
      // IDLE WAITING HIS TURN: periodically performs a subtle power gesture making the Orb VANISH & REAPPEAR!
      const cycle = 6.2;
      const localT = (elapsed + slotIndex * 1.9) % cycle;
      if (localT >= 2.2 && localT <= 4.35) {
        const g = (localT - 2.2) / 2.15; // 0..1 power gesture
        const raiseHand = bell(g, 0.0, 0.26, 0.92);
        const swirl = bell(g, 0.18, 0.34, 0.56);
        const reopen = bell(g, 0.58, 0.78, 1.0);

        // Subtle confident chest lift & left-hand mystical gesture
        spP += -0.05 * raiseHand;
        headP += 0.08 * raiseHand;
        headY += 0.18 * raiseHand;
        lArmP += -0.52 * raiseHand;
        lArmR += 0.18 * raiseHand + 0.12 * swirl;
        lForeP += -0.46 * raiseHand - 0.18 * swirl + 0.1 * reopen;
        lHandP += -0.3 * swirl + 0.24 * reopen;

        if (g < 0.32) {
          // Swells bright right before vanishing!
          const flare = smoothstep(0.08, 0.3, g);
          orbVis = 1.0;
          orbScale = 0.95 + flare * 0.52;
          orbHex = 0xffe08a;
        } else if (g < 0.44) {
          // Shrinks & snaps away!
          const vanish = 1 - smoothstep(0.32, 0.44, g);
          orbVis = vanish;
          orbScale = 1.45 * vanish;
        } else if (g < 0.66) {
          // Gone completely inside his closed gesture!
          orbVis = 0;
        } else {
          // Materializes smoothly back into his open palm!
          const appear = smoothstep(0.66, 0.88, g);
          orbVis = appear;
          orbScale = 0.18 + appear * 0.82;
          orbHex = appear < 0.7 ? 0xffe49e : 0xffd166;
        }
      }
    }

    // Apply all bone rotations in true model space
    setBoneModelRot('hips', hipsP, hipsY, hipsR);
    setBoneModelRot('spine', spP, spY, spR);
    setBoneModelRot('spine1', sp1P, sp1Y, sp1R);
    setBoneModelRot('spine2', sp2P, sp2Y, sp2R);
    setBoneModelRot('neck', neckP, neckY, neckR);
    setBoneModelRot('head', headP, headY, headR);

    setBoneModelRot('leftShoulder', lShP, 0, lShR);
    setBoneModelRot('leftArm', lArmP, lArmY, lArmR);
    setBoneModelRot('leftForeArm', lForeP, lForeY, 0);
    setBoneModelRot('leftHand', lHandP, 0, 0);

    setBoneModelRot('rightShoulder', rShP, 0, rShR);
    setBoneModelRot('rightArm', rArmP, rArmY, rArmR);
    setBoneModelRot('rightForeArm', rForeP, rForeY, 0);
    setBoneModelRot('rightHand', rHandP, 0, 0);

    setBoneModelRot('leftUpLeg', lUpLegP, 0, 0);
    setBoneModelRot('leftLeg', lLegP, 0, 0);
    setBoneModelRot('rightUpLeg', rUpLegP, 0, 0);
    setBoneModelRot('rightLeg', rLegP, 0, 0);

    modelWrap.position.set(0, rootY, rootZ);
    modelWrap.rotation.set(rootRotX, 0, rootRotZ);

    // Sync world matrices once so BOTH hand-tracked glows lock tightly onto the moving bones
    root.updateMatrixWorld(true);
    _rootWorldInv.copy(root.matrixWorld).invert();

    // Update live magic Orb on LeftHand
    if (orbVis > 0.02 && outerOpacity > 0.02) {
      const lHand = binds.leftHand?.bone;
      if (lHand) {
        lHand.getWorldPosition(_boneWorldPos);
        _boneWorldPos.applyMatrix4(_rootWorldInv);
        orbCore.position.copy(_boneWorldPos);
        orbCore.position.y += targetH * 0.045;
      } else {
        orbCore.position.set(0.36, targetH * 0.56, 0.28);
      }
      orbCore.visible = true;
      orbCore.scale.setScalar(Math.max(0.05, orbScale));
      orbCoreMat.color.setHex(orbHex);
      orbHaloMat.color.setHex(haloHex);
      orbCoreMat.opacity = 0.92 * orbVis * outerOpacity;
      orbHaloMat.opacity = 0.48 * orbVis * outerOpacity;
      orbLight.position.copy(orbCore.position);
      orbLight.color.setHex(haloHex);
      orbLight.intensity = 1.45 * orbVis * outerOpacity;
    } else {
      orbCore.visible = false;
      orbLight.intensity = 0;
    }

    // Update brief staff-slam energy glow on RightHand during taunt & special
    if (staffGlow > 0.04 && !isDead && outerOpacity > 0.02) {
      const rHand = binds.rightHand?.bone;
      if (rHand) {
        rHand.getWorldPosition(_boneWorldPos);
        _boneWorldPos.applyMatrix4(_rootWorldInv);
        staffFlash.position.copy(_boneWorldPos);
        staffFlash.position.y += targetH * 0.04;
      } else {
        staffFlash.position.set(-0.36, targetH * 0.62, 0.28);
      }
      staffFlash.visible = true;
      staffFlash.scale.setScalar(staffScale * (0.9 + Math.sin(elapsed * 24) * 0.14));
      staffFlashMat.opacity = staffGlow * 0.85 * outerOpacity;
    } else {
      staffFlash.visible = false;
      staffFlashMat.opacity = 0;
    }
  };

  const syncOrbsOnly: AnciaoRigController['syncOrbsOnly'] = (elapsed, outerOpacity, staffGlow = 0) => {
    root.updateMatrixWorld(true);
    _rootWorldInv.copy(root.matrixWorld).invert();
    const lHand = binds.leftHand?.bone;
    if (lHand && outerOpacity > 0.02) {
      lHand.getWorldPosition(_boneWorldPos);
      _boneWorldPos.applyMatrix4(_rootWorldInv);
      orbCore.position.copy(_boneWorldPos);
      orbCore.position.y += targetH * 0.045;
      orbCore.visible = true;
      orbCore.scale.setScalar(0.95 + Math.sin(elapsed * 5.2) * 0.1 + staffGlow * 0.35);
      orbCoreMat.color.setHex(staffGlow > 0.2 ? 0xffae2b : 0xffd166);
      orbHaloMat.color.setHex(staffGlow > 0.2 ? 0xff3b1a : 0xff7b24);
      orbCoreMat.opacity = 0.92 * outerOpacity;
      orbHaloMat.opacity = 0.48 * outerOpacity;
      orbLight.position.copy(orbCore.position);
      orbLight.intensity = (1.45 + staffGlow * 1.4) * outerOpacity;
    } else {
      orbCore.visible = false;
      orbLight.intensity = 0;
    }

    const rHand = binds.rightHand?.bone;
    if (staffGlow > 0.04 && rHand && outerOpacity > 0.02) {
      rHand.getWorldPosition(_boneWorldPos);
      _boneWorldPos.applyMatrix4(_rootWorldInv);
      staffFlash.position.copy(_boneWorldPos);
      staffFlash.position.y += targetH * 0.04;
      staffFlash.visible = true;
      staffFlash.scale.setScalar(0.85 + staffGlow * 0.95);
      staffFlashMat.opacity = staffGlow * 0.85 * outerOpacity;
    } else {
      staffFlash.visible = false;
      staffFlashMat.opacity = 0;
    }
  };

  const dispose = () => {
    orbCore.geometry.dispose();
    orbCoreMat.dispose();
    orbHalo.geometry.dispose();
    orbHaloMat.dispose();
    staffFlash.geometry.dispose();
    staffFlashMat.dispose();
  };

  return { update, reset, syncOrbsOnly, dispose };
}
