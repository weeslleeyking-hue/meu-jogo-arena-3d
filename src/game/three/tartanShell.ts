// Sculpted 3D Spinning Turtle Shell for Tartan's special ("Casco Giratório").
// Matches Tartan's emerald-and-gold spiked carapace artwork:
// - Procedural canvas hexagonal scute carapace texture
// - Riveted golden armor rim plates encircling the shell equator
// - 11 bone-green conical spikes arranged across crown & middle/outer rings
// - Solid lower plastron belly closure so tilts never look hollow
// - Built-in pooled dust puffs & golden-emerald impact sparks
// - Exact 5-step C1-smooth spinning top sequence:
//     1. ENCOLHER    (0.00 -> 0.30s): limbs/head pull into shell
//     2. GIRAR       (0.30 -> 1.02s): accelerates like a top (3.6 full turns)
//     3. AVANÇAR     (1.02 -> 1.52s): charges target spinning (+5.0 turns), impact at 1.52s
//     4. VOLTAR      (1.52 -> 2.20s): returns & decelerates (+3.4 turns, 12.0 total exact!)
//     5. DESENCOLHER (2.20 -> 2.50s): limbs/head pop back out to normal size

import * as THREE from 'three';

export const TARTAN_TUCK_SEC = 0.30;
export const TARTAN_SPINUP_END = 1.02;
export const TARTAN_IMPACT_SEC = 1.52;
export const TARTAN_RETURN_END = 2.20;
export const TARTAN_TOTAL_SEC = 2.50;

const T_SPINUP = TARTAN_SPINUP_END - TARTAN_TUCK_SEC; // 0.72
const T_ADVANCE = TARTAN_IMPACT_SEC - TARTAN_SPINUP_END; // 0.50
const T_RETURN = TARTAN_RETURN_END - TARTAN_IMPACT_SEC; // 0.68
const T_UNTUCK = TARTAN_TOTAL_SEC - TARTAN_RETURN_END; // 0.30

// Total angle = 12 full turns (24 * PI) so stopping yaw matches starting yaw with ZERO snap!
const OMEGA_PEAK = (12 * Math.PI * 2) / (0.5 * T_SPINUP + T_ADVANCE + 0.5 * T_RETURN); // 20*PI rad/s

export interface TartanShellPhase {
  active: boolean;
  bodyScale: number;
  bodyYOffset: number;
  bodyOpacity: number;
  shellVisible: boolean;
  shellScale: number;
  shellYawOffset: number;
  shellTiltX: number;
  shellTiltZ: number;
  shellLiftY: number;
  isSpinningFast: boolean;
  isImpactMoment: boolean;
  spinSpeedNorm: number; // 0..1
}

export function evaluateTartanShellSequence(elapsedSec: number): TartanShellPhase {
  if (elapsedSec < 0 || elapsedSec >= TARTAN_TOTAL_SEC) {
    return {
      active: false,
      bodyScale: 1,
      bodyYOffset: 0,
      bodyOpacity: 1,
      shellVisible: false,
      shellScale: 0,
      shellYawOffset: 0,
      shellTiltX: 0,
      shellTiltZ: 0,
      shellLiftY: 0,
      isSpinningFast: false,
      isImpactMoment: false,
      spinSpeedNorm: 0,
    };
  }

  // Step 1: ENCOLHER (0.00 -> 0.30s)
  if (elapsedSec < TARTAN_TUCK_SEC) {
    const u = elapsedSec / TARTAN_TUCK_SEC;
    const easeIn = u * u * u;
    const bodyScale = Math.max(0.08, 1 - easeIn * 0.92);
    const bodyOpacity = u < 0.72 ? 1 : Math.max(0, 1 - (u - 0.72) / 0.28);
    // Shell pops straight into full silhouette while limbs shrink into it
    const shellScale = 0.88 + 0.12 * (1 - Math.pow(1 - u, 3));
    return {
      active: true,
      bodyScale,
      bodyYOffset: easeIn * 0.42,
      bodyOpacity,
      shellVisible: true,
      shellScale,
      shellYawOffset: 0,
      shellTiltX: 0,
      shellTiltZ: 0,
      shellLiftY: -0.06 * (1 - u),
      isSpinningFast: false,
      isImpactMoment: false,
      spinSpeedNorm: 0,
    };
  }

  // Step 2: GIRAR (0.30 -> 1.02s) — accelerates like a spinning top (3.6 full turns)
  if (elapsedSec < TARTAN_SPINUP_END) {
    const dt = elapsedSec - TARTAN_TUCK_SEC;
    const u = dt / T_SPINUP;
    const angle = 0.5 * OMEGA_PEAK * (dt * dt) / T_SPINUP;
    const wobble = u * 0.095;
    return {
      active: true,
      bodyScale: 0.05,
      bodyYOffset: 0.45,
      bodyOpacity: 0,
      shellVisible: true,
      shellScale: 1,
      shellYawOffset: angle,
      shellTiltX: Math.sin(angle * 0.35) * wobble,
      shellTiltZ: Math.cos(angle * 0.35) * wobble,
      shellLiftY: u * 0.14,
      isSpinningFast: u > 0.35,
      isImpactMoment: false,
      spinSpeedNorm: u,
    };
  }

  // Step 3: AVANÇAR (1.02 -> 1.52s) — constant blistering peak spin (+5.0 full turns)
  if (elapsedSec < TARTAN_IMPACT_SEC) {
    const dt = elapsedSec - TARTAN_SPINUP_END;
    const u = dt / T_ADVANCE;
    const thetaAtSpinup = 0.5 * OMEGA_PEAK * T_SPINUP;
    const angle = thetaAtSpinup + OMEGA_PEAK * dt;
    return {
      active: true,
      bodyScale: 0.05,
      bodyYOffset: 0.45,
      bodyOpacity: 0,
      shellVisible: true,
      shellScale: 1 + (u > 0.85 ? (u - 0.85) * 0.5 : 0),
      shellYawOffset: angle,
      shellTiltX: 0.11, // leans slightly forward while charging!
      shellTiltZ: Math.sin(angle * 0.3) * 0.08,
      shellLiftY: 0.14 + Math.sin(u * Math.PI) * 0.08,
      isSpinningFast: true,
      isImpactMoment: u >= 0.94,
      spinSpeedNorm: 1,
    };
  }

  // Step 4: VOLTAR (1.52 -> 2.20s) — smoothly decelerates to 0 (+3.4 full turns -> 12.0 exact!)
  if (elapsedSec < TARTAN_RETURN_END) {
    const dt = elapsedSec - TARTAN_IMPACT_SEC;
    const u = dt / T_RETURN;
    const thetaAtImpact = 0.5 * OMEGA_PEAK * T_SPINUP + OMEGA_PEAK * T_ADVANCE;
    const angle = thetaAtImpact + OMEGA_PEAK * (dt - (dt * dt) / (2 * T_RETURN));
    const speedNorm = Math.max(0, 1 - u);
    const wobble = speedNorm * 0.095;
    return {
      active: true,
      bodyScale: 0.05,
      bodyYOffset: 0.45,
      bodyOpacity: 0,
      shellVisible: true,
      shellScale: 1,
      shellYawOffset: angle,
      shellTiltX: Math.sin(angle * 0.35) * wobble,
      shellTiltZ: Math.cos(angle * 0.35) * wobble,
      shellLiftY: speedNorm * 0.14,
      isSpinningFast: speedNorm > 0.3,
      isImpactMoment: dt < 0.08,
      spinSpeedNorm: speedNorm,
    };
  }

  // Step 5: DESENCOLHER (2.20 -> 2.50s) — limbs/head smoothly emerge back to normal size
  const dt = elapsedSec - TARTAN_RETURN_END;
  const u = Math.min(1, dt / T_UNTUCK);
  const easeOut = 1 - Math.pow(1 - u, 3);
  const bodyScale = 0.08 + 0.92 * easeOut;
  const bodyOpacity = u < 0.2 ? u / 0.2 : 1;
  return {
    active: true,
    bodyScale,
    bodyYOffset: (1 - easeOut) * 0.42,
    bodyOpacity,
    shellVisible: u < 0.92,
    shellScale: Math.max(0.01, 1 - Math.pow(u, 2.2) * 0.24),
    shellYawOffset: 0, // exactly 12.0 * 2π = 0 mod 2π -> faces forward with zero snap!
    shellTiltX: 0,
    shellTiltZ: 0,
    shellLiftY: 0,
    isSpinningFast: false,
    isImpactMoment: false,
    spinSpeedNorm: 0,
  };
}

let _cachedShellTex: THREE.CanvasTexture | null = null;

function getShellScuteTexture(): THREE.CanvasTexture {
  if (_cachedShellTex) return _cachedShellTex;

  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Rich emerald carapace base
  ctx.fillStyle = '#0F4D2A';
  ctx.fillRect(0, 0, w, h);

  // Tile organic hexagonal scutes with lighter emerald centers & dark carved seams
  const r = 34;
  const hexH = r * Math.sqrt(3);
  for (let row = -1; row < Math.ceil(h / hexH) + 2; row++) {
    for (let col = -1; col < Math.ceil(w / (r * 1.5)) + 2; col++) {
      const cx = col * r * 1.5;
      const cy = row * hexH + (col % 2 === 0 ? 0 : hexH / 2);

      // Dark outer seam
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const px = cx + Math.cos(a) * (r * 0.96);
        const py = cy + Math.sin(a) * (r * 0.96);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = '#093019';
      ctx.fill();

      // Raised inner bevel plate
      const g = ctx.createRadialGradient(cx, cy, 3, cx, cy, r * 0.85);
      g.addColorStop(0, '#3C9E53');
      g.addColorStop(0.55, '#1B733C');
      g.addColorStop(1, '#0F4724');
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const px = cx + Math.cos(a) * (r * 0.82);
        const py = cy + Math.sin(a) * (r * 0.82);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = g;
      ctx.fill();

      ctx.strokeStyle = 'rgba(130, 224, 120, 0.25)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }

  // Subtle horizontal golden belt accent near lower equator
  const rimGrad = ctx.createLinearGradient(0, h * 0.72, 0, h);
  rimGrad.addColorStop(0, 'rgba(20, 80, 40, 0)');
  rimGrad.addColorStop(0.5, 'rgba(180, 132, 48, 0.55)');
  rimGrad.addColorStop(1, 'rgba(92, 62, 18, 0.9)');
  ctx.fillStyle = rimGrad;
  ctx.fillRect(0, h * 0.72, w, h * 0.28);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  _cachedShellTex = tex;
  return tex;
}

interface ShellParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  age: number;
  life: number;
  kind: 'dust' | 'spark';
  active: boolean;
}

export interface TartanShellRig {
  group: THREE.Group;
  triggerImpact: () => void;
  update: (phase: TartanShellPhase, baseYaw: number, dt: number, outerOpacity: number) => void;
  dispose: () => void;
}

export function createTartanShellRig(): TartanShellRig {
  const group = new THREE.Group();
  group.visible = false;

  const spinPivot = new THREE.Group();
  spinPivot.position.y = 0.74;
  group.add(spinPivot);

  const scuteTex = getShellScuteTexture();
  const shellMat = new THREE.MeshStandardMaterial({
    map: scuteTex,
    roughness: 0.42,
    metalness: 0.14,
    transparent: true,
    opacity: 1,
  });

  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xd9a13b,
    roughness: 0.32,
    metalness: 0.72,
    emissive: 0x3b2204,
    emissiveIntensity: 0.3,
    transparent: true,
    opacity: 1,
  });

  const bellyMat = new THREE.MeshStandardMaterial({
    color: 0x164a28,
    roughness: 0.65,
    metalness: 0.08,
    transparent: true,
    opacity: 1,
  });

  const spikeMat = new THREE.MeshStandardMaterial({
    color: 0x8abf52,
    roughness: 0.36,
    metalness: 0.12,
    emissive: 0x1c3a0d,
    emissiveIntensity: 0.22,
    transparent: true,
    opacity: 1,
  });

  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [shellMat, goldMat, bellyMat, spikeMat];

  // Upper plump emerald dome (carapace)
  const domeGeo = new THREE.SphereGeometry(0.76, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.56);
  disposableGeos.push(domeGeo);
  const domeMesh = new THREE.Mesh(domeGeo, shellMat);
  domeMesh.scale.set(1.06, 0.92, 1.02);
  domeMesh.castShadow = true;
  domeMesh.receiveShadow = true;
  spinPivot.add(domeMesh);

  // Lower solid plastron belly closure so the spinning top always looks thick & watertight
  const bellyGeo = new THREE.SphereGeometry(0.74, 24, 10, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5);
  disposableGeos.push(bellyGeo);
  const bellyMesh = new THREE.Mesh(bellyGeo, bellyMat);
  bellyMesh.scale.set(1.03, 0.38, 0.98);
  bellyMesh.position.y = -0.02;
  bellyMesh.castShadow = true;
  spinPivot.add(bellyMesh);

  // Riveted golden armor collar ring around the equator
  const rimGeo = new THREE.TorusGeometry(0.76, 0.075, 10, 32);
  disposableGeos.push(rimGeo);
  const rimMesh = new THREE.Mesh(rimGeo, goldMat);
  rimMesh.rotation.x = Math.PI / 2;
  rimMesh.scale.set(1.05, 1.0, 1.0);
  rimMesh.position.y = -0.04;
  rimMesh.castShadow = true;
  spinPivot.add(rimMesh);

  // 12 beveled gold armor plates around the collar rim so fast spin gleams like metal!
  const plateGeo = new THREE.BoxGeometry(0.24, 0.14, 0.09);
  disposableGeos.push(plateGeo);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const plate = new THREE.Mesh(plateGeo, goldMat);
    plate.position.set(Math.cos(a) * 0.82, -0.04, Math.sin(a) * 0.78);
    plate.rotation.y = -a + Math.PI / 2;
    spinPivot.add(plate);
  }

  // 11 bone-green conical spikes erupting radially from the carapace matching Tartan's art
  const spikeGeo = new THREE.ConeGeometry(0.115, 0.34, 6);
  spikeGeo.translate(0, 0.14, 0);
  disposableGeos.push(spikeGeo);
  const _up = new THREE.Vector3(0, 1, 0);
  const _dir = new THREE.Vector3();
  const addSpike = (theta: number, elev: number, sc: number) => {
    _dir.set(Math.cos(elev) * Math.cos(theta), Math.sin(elev), Math.cos(elev) * Math.sin(theta)).normalize();
    const sp = new THREE.Mesh(spikeGeo, spikeMat);
    sp.position.set(_dir.x * 0.76, _dir.y * 0.65, _dir.z * 0.73);
    sp.quaternion.setFromUnitVectors(_up, _dir);
    sp.scale.setScalar(sc);
    sp.castShadow = true;
    spinPivot.add(sp);
  };
  addSpike(0, Math.PI / 2, 1.15); // center crown spike
  for (let i = 0; i < 5; i++) addSpike((i / 5) * Math.PI * 2 + 0.18, 0.84, 1.0); // inner ring
  for (let i = 0; i < 5; i++) addSpike((i / 5) * Math.PI * 2 + 0.8, 0.42, 0.92); // outer ring

  // Glowing floor whirlwind ring spinning beneath the shell during fast spin
  const swirlGeo = new THREE.RingGeometry(0.55, 1.18, 28);
  const swirlMat = new THREE.MeshBasicMaterial({
    color: 0xa3e635,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  disposableGeos.push(swirlGeo);
  disposableMats.push(swirlMat);
  const swirlRing = new THREE.Mesh(swirlGeo, swirlMat);
  swirlRing.rotation.x = -Math.PI / 2;
  swirlRing.position.y = 0.08;
  group.add(swirlRing);

  // Pooled dust puffs & bright gold-emerald impact sparks
  const dustGeo = new THREE.SphereGeometry(0.11, 7, 7);
  const sparkGeo = new THREE.OctahedronGeometry(0.055, 0);
  disposableGeos.push(dustGeo, sparkGeo);

  const particles: ShellParticle[] = [];
  for (let i = 0; i < 26; i++) {
    const isSpark = i >= 12;
    const mat = new THREE.MeshBasicMaterial({
      color: isSpark ? (i % 2 === 0 ? 0xffe066 : 0x74f288) : 0xdcb47e,
      transparent: true,
      opacity: 0,
      blending: isSpark ? THREE.AdditiveBlending : THREE.NormalBlending,
      depthWrite: false,
    });
    disposableMats.push(mat);
    const mesh = new THREE.Mesh(isSpark ? sparkGeo : dustGeo, mat);
    mesh.visible = false;
    group.add(mesh);
    particles.push({
      mesh,
      vel: new THREE.Vector3(),
      age: 0,
      life: 0.35,
      kind: isSpark ? 'spark' : 'dust',
      active: false,
    });
  }

  let emitAccum = 0;
  let impactFired = false;

  const spawnBurst = (count: number, kind: 'dust' | 'spark', speedScale: number) => {
    let spawned = 0;
    for (const p of particles) {
      if (p.active || p.kind !== kind) continue;
      p.active = true;
      p.age = 0;
      p.life = kind === 'spark' ? 0.28 + Math.random() * 0.22 : 0.32 + Math.random() * 0.24;
      p.mesh.visible = true;
      const a = Math.random() * Math.PI * 2;
      const rad = 0.55 + Math.random() * 0.28;
      p.mesh.position.set(
        Math.cos(a) * rad,
        kind === 'spark' ? 0.45 + Math.random() * 0.45 : 0.14 + Math.random() * 0.16,
        Math.sin(a) * rad,
      );
      const spd = (kind === 'spark' ? 2.4 + Math.random() * 2.6 : 1.0 + Math.random() * 1.4) * speedScale;
      p.vel.set(Math.cos(a) * spd, kind === 'spark' ? 1.2 + Math.random() * 1.9 : 0.6 + Math.random() * 0.7, Math.sin(a) * spd);
      p.mesh.scale.setScalar(kind === 'spark' ? 1.0 : 0.8 + Math.random() * 0.6);
      spawned += 1;
      if (spawned >= count) break;
    }
  };

  const triggerImpact = () => {
    spawnBurst(12, 'spark', 1.35);
    spawnBurst(10, 'dust', 1.25);
  };

  const update = (phase: TartanShellPhase, baseYaw: number, dt: number, outerOpacity: number) => {
    const anyActiveParticle = particles.some((p) => p.active);
    group.visible = phase.shellVisible || anyActiveParticle;

    spinPivot.visible = phase.shellVisible;
    if (phase.shellVisible) {
      spinPivot.scale.setScalar(phase.shellScale);
      spinPivot.position.y = 0.72 + phase.shellLiftY;
      spinPivot.rotation.set(phase.shellTiltX, baseYaw + phase.shellYawOffset, phase.shellTiltZ);

      shellMat.opacity = outerOpacity;
      goldMat.opacity = outerOpacity;
      bellyMat.opacity = outerOpacity;
      spikeMat.opacity = outerOpacity;
      goldMat.emissiveIntensity = 0.25 + phase.spinSpeedNorm * 0.9;

      swirlRing.visible = phase.spinSpeedNorm > 0.1;
      swirlMat.opacity = phase.spinSpeedNorm * 0.52 * outerOpacity;
      swirlRing.scale.setScalar(0.9 + phase.spinSpeedNorm * 0.35);
      swirlRing.rotation.z += dt * (4 + phase.spinSpeedNorm * 18);

      if (phase.isSpinningFast) {
        emitAccum += dt;
        if (emitAccum >= 0.055) {
          emitAccum = 0;
          spawnBurst(2, 'dust', 0.85);
          if (phase.spinSpeedNorm > 0.7) spawnBurst(1, 'spark', 0.9);
        }
      }

      if (phase.isImpactMoment && !impactFired) {
        impactFired = true;
        triggerImpact();
      } else if (!phase.isImpactMoment) {
        impactFired = false;
      }
    } else {
      swirlRing.visible = false;
      impactFired = false;
    }

    // Step pooled dust puffs & sparks
    for (const p of particles) {
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      const k = p.age / p.life;
      p.vel.y -= (p.kind === 'spark' ? 6.5 : 1.2) * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      if (p.kind === 'spark') {
        p.mesh.rotation.x += dt * 14;
        p.mesh.rotation.z += dt * 16;
        p.mesh.scale.setScalar(Math.max(0.1, 1 - k * 0.7));
      } else {
        p.mesh.scale.setScalar(0.8 + k * 1.45);
      }
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - k) * (p.kind === 'spark' ? 0.96 : 0.6) * outerOpacity;
    }
  };

  const dispose = () => {
    for (const g of disposableGeos) g.dispose();
    for (const m of disposableMats) m.dispose();
  };

  return { group, triggerImpact, update, dispose };
}
