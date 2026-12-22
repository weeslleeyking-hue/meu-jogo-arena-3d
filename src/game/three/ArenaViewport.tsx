import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { ArenaBattleSim } from '../battleSim';
import { ARENAS, CARD_BY_ID } from '../data';
import type { BattleUnit, FloatingCombatText, StatusEffectType } from '../types';
import { buildArenaScene, type BuiltArena } from './arenas';
import { buildGlbHero } from './glbHero';
import { buildUnitModel } from './models';
import type { VolumetricHero } from './volumetricHero';

interface ArenaViewportProps {
  simRef: React.MutableRefObject<ArenaBattleSim>;
  arenaId: number;
  isLobby: boolean;
  onSnapshotTick: () => void;
}

interface OverlayUnit {
  uid: string;
  name: string;
  team: 'ally' | 'enemy';
  level: number;
  hp: number;
  maxHp: number;
  shield: number;
  turnCharge: number; // 0..2
  alive: boolean;
  statuses: Array<{ type: StatusEffectType; turns: number }>;
  sx: number;
  sy: number;
}

const STATUS_BADGE: Record<StatusEffectType, { label: string; color: string; bg: string }> = {
  veneno: { label: 'VEN', color: '#B7FF52', bg: 'rgba(65,115,24,0.92)' },
  alcool: { label: 'ALC', color: '#FFD166', bg: 'rgba(130,78,12,0.92)' },
  fogo: { label: 'FOGO', color: '#FF9E64', bg: 'rgba(145,42,16,0.94)' },
  reflexo: { label: 'REF', color: '#FFE066', bg: 'rgba(120,92,16,0.92)' },
  vulneravel: { label: 'VUL', color: '#F87171', bg: 'rgba(120,28,28,0.92)' },
  escudo: { label: 'ESC', color: '#7DD3FC', bg: 'rgba(20,76,120,0.92)' },
  sangramento: { label: 'SANG', color: '#FDA4AF', bg: 'rgba(136,19,55,0.94)' },
  atordoado: { label: 'ATORD', color: '#FEF08A', bg: 'rgba(133,77,14,0.94)' },
  defesa: { label: 'DEF', color: '#86EFAC', bg: 'rgba(20,83,45,0.94)' },
  cansado: { label: 'CANS', color: '#CBD5E1', bg: 'rgba(51,65,85,0.92)' },
};

// Reusable vectors outside loop (zero GC)
const _projVec = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function ArenaViewport({ simRef, arenaId, isLobby, onSnapshotTick }: ArenaViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const arenaIdRef = useRef(arenaId);
  const isLobbyRef = useRef(isLobby);
  const onTickRef = useRef(onSnapshotTick);

  arenaIdRef.current = arenaId;
  isLobbyRef.current = isLobby;
  onTickRef.current = onSnapshotTick;

  const [overlays, setOverlays] = useState<OverlayUnit[]>([]);
  const [floaters, setFloaters] = useState<FloatingCombatText[]>([]);
  const [webglError, setWebglError] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = Math.max(320, container.clientWidth || window.innerWidth);
    const height = Math.max(320, container.clientHeight || window.innerHeight);
    renderer.setSize(width, height);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

    const scene = new THREE.Scene();

    // Studio RoomEnvironment reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Dota 2 angled top-down PerspectiveCamera (allies bottom +Z, enemies top -Z)
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.5, 160);
    if (isLobbyRef.current) {
      camera.position.set(0, 5.9, 11.4);
      camera.lookAt(0, 0.95, -0.6);
    } else {
      camera.position.set(0, 14.6, 13.6);
      camera.lookAt(0, 0.35, -0.35);
    }

    // 3-point warm/cool outdoor studio rig
    const hemi = new THREE.HemisphereLight(0xdceeff, 0x6b4c35, 0.9);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.05);
    keyLight.position.set(11, 20, 12);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 55;
    keyLight.shadow.camera.left = -15;
    keyLight.shadow.camera.right = 15;
    keyLight.shadow.camera.top = 15;
    keyLight.shadow.camera.bottom = -15;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.72);
    rimLight.position.set(-10, 10, -14);
    scene.add(rimLight);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    // Dynamic arena swapper
    let activeArenaId = -1;
    let builtArena: BuiltArena | null = null;
    const baseSkyColor = new THREE.Color('#E89E5D');
    const baseFogColor = new THREE.Color('#E09B60');
    const meteorSkyColor = new THREE.Color('#E04F16');
    const meteorFogColor = new THREE.Color('#B8320A');

    const ensureArena = (targetId: number) => {
      if (targetId === activeArenaId && builtArena) return;
      if (builtArena) {
        scene.remove(builtArena.group);
        builtArena.dispose();
      }
      const def = ARENAS.find((a) => a.id === targetId) ?? ARENAS[0];
      baseSkyColor.set(def.skyColor);
      baseFogColor.set(def.fogColor);
      scene.background = baseSkyColor.clone();
      scene.fog = new THREE.FogExp2(baseFogColor.getHex(), def.theme === 'western' ? 0.011 : 0.017);
      builtArena = buildArenaScene(def, maxAniso);
      scene.add(builtArena.group);
      activeArenaId = def.id;
    };
    ensureArena(arenaIdRef.current);

    // Dynamic unit meshes mapped by uid
    const unitsLayer = new THREE.Group();
    scene.add(unitsLayer);
    const unitMeshes = new Map<string, { group: THREE.Group; cardId: string; glbHero?: VolumetricHero }>();
    const loadingUids = new Set<string>();

    // Dynamic 3D VFX bursts pool
    const vfxLayer = new THREE.Group();
    scene.add(vfxLayer);
    let lastVfxId = 0;
    const activeVfx: Array<{
      mesh: THREE.Mesh;
      born: number;
      duration: number;
      kind: string;
      fromX: number;
      fromY?: number;
      fromZ: number;
      toX: number;
      toZ: number;
      vx?: number;
      vy?: number;
      vz?: number;
    }> = [];
    const _vfxHandTmp = new THREE.Vector3();

    const spawn3dVfx = (
      fromX: number,
      fromZ: number,
      x: number,
      z: number,
      color: string,
      kind: string,
    ) => {
      let mesh: THREE.Mesh;
      if (
        kind === 'heal_ring' ||
        kind === 'reflect_wave' ||
        kind === 'burrow_burst' ||
        kind === 'leap_impact' ||
        kind === 'blade_tornado'
      ) {
        mesh = new THREE.Mesh(
          new THREE.RingGeometry(kind === 'blade_tornado' ? 0.8 : 0.4, kind === 'blade_tornado' ? 2.1 : 1.15, 24),
          new THREE.MeshBasicMaterial({
            color,
            transparent: true,
            opacity: 0.92,
            side: THREE.DoubleSide,
            depthWrite: false,
          }),
        );
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.set(x, kind === 'blade_tornado' ? 0.72 : 0.14, z);
      } else if (kind === 'meteor') {
        mesh = new THREE.Mesh(
          new THREE.SphereGeometry(0.68, 12, 12),
          new THREE.MeshBasicMaterial({
            color: '#FF7A2F',
            transparent: true,
            opacity: 0.95,
            depthWrite: false,
          }),
        );
        mesh.position.set(x + 1.8, 12.5, z - 1.2);
      } else if (kind === 'crystal_eruption') {
        mesh = new THREE.Mesh(
          new THREE.ConeGeometry(0.68, 1.85, 6),
          new THREE.MeshBasicMaterial({
            color: '#FFA500',
            transparent: true,
            opacity: 0.92,
            depthWrite: false,
          }),
        );
        mesh.position.set(x, 0.9, z);
      } else if (kind === 'orb_fireball') {
        mesh = new THREE.Mesh(
          new THREE.SphereGeometry(0.18, 14, 14),
          new THREE.MeshBasicMaterial({
            color: '#FFE082',
            transparent: true,
            opacity: 0.98,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        );
        mesh.position.set(fromX, 1.15, fromZ);
      } else {
        mesh = new THREE.Mesh(
          new THREE.SphereGeometry(kind === 'combo_boom' ? 1.05 : 0.55, 10, 10),
          new THREE.MeshBasicMaterial({
            color,
            transparent: true,
            opacity: 0.85,
            depthWrite: false,
          }),
        );
        mesh.position.set(x, 1.0, z);
      }
      let startX = fromX;
      let startY = 1.15;
      let startZ = fromZ;
      if (kind === 'orb_fireball') {
        let bestDist = 1.8;
        for (const u of simRef.current.snapshot.units) {
          if (u.cardId !== 'anciao') continue;
          const d = Math.hypot(u.homeX - fromX, u.homeZ - fromZ);
          if (d < bestDist) {
            const h = unitMeshes.get(u.uid)?.glbHero;
            if (h?.getOrbWorldPos?.(_vfxHandTmp)) {
              bestDist = d;
              startX = _vfxHandTmp.x;
              startY = _vfxHandTmp.y;
              startZ = _vfxHandTmp.z;
            }
          }
        }
        mesh.position.set(startX, startY, startZ);
      }
      vfxLayer.add(mesh);
      activeVfx.push({
        mesh,
        born: performance.now(),
        duration:
          kind === 'orb_fireball'
            ? Math.round(420 / Math.max(0.5, simRef.current.snapshot.speedMult))
            : kind === 'meteor'
              ? 620
              : kind === 'combo_boom' || kind === 'crystal_eruption'
                ? 560
                : 440,
        kind,
        fromX: startX,
        fromY: startY,
        fromZ: startZ,
        toX: x,
        toZ: z,
      });
    };

    const syncUnits = (units: BattleUnit[]) => {
      const aliveKeys = new Set<string>();
      for (const u of units) {
        aliveKeys.add(u.uid);
        const existing = unitMeshes.get(u.uid);
        if (existing && existing.cardId === u.cardId) continue;
        if (existing) {
          if (existing.glbHero) {
            simRef.current.unregisterHeroAnimator(u.uid);
            existing.glbHero.dispose();
          }
          unitsLayer.remove(existing.group);
          unitMeshes.delete(u.uid);
        }
        if (loadingUids.has(u.uid)) continue;
        const card = CARD_BY_ID[u.cardId];
        if (!card) continue;

        if (u.cardId === 'anciao') {
          loadingUids.add(u.uid);
          buildGlbHero('anciao', u.team)
            .then((hero) => {
              loadingUids.delete(u.uid);
              if (disposed || unitMeshes.has(u.uid)) {
                hero.dispose();
                return;
              }
              unitsLayer.add(hero.root);
              unitMeshes.set(u.uid, { group: hero.root, cardId: u.cardId, glbHero: hero });
              if (hero.animator) {
                simRef.current.registerHeroAnimator(u.uid, hero.animator);
              }
            })
            .catch((err) => {
              loadingUids.delete(u.uid);
              console.error('[ArenaViewport] Falha ao carregar Ancião Orin GLB:', err);
            });
        } else {
          const group = buildUnitModel(card, u.team);
          unitsLayer.add(group);
          unitMeshes.set(u.uid, { group, cardId: u.cardId });
        }
      }
      for (const [uid, entry] of unitMeshes.entries()) {
        if (!aliveKeys.has(uid)) {
          if (entry.glbHero) {
            simRef.current.unregisterHeroAnimator(uid);
            entry.glbHero.dispose();
          }
          unitsLayer.remove(entry.group);
          unitMeshes.delete(uid);
        }
      }
    };

    const handleResize = () => {
      if (!container) return;
      const w = Math.max(320, container.clientWidth || window.innerWidth);
      const h = Math.max(320, container.clientHeight || window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let frameId = 0;
    let lastNow = performance.now();
    let elapsed = 0;
    let uiAccum = 0;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    let disposed = false;
    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastNow) / 1000);
      lastNow = now;
      elapsed += dt;

      const sim = simRef.current;
      sim.step(dt);
      ensureArena(arenaIdRef.current);

      if (builtArena) {
        builtArena.update(elapsed, sim.snapshot.allyAdvantage);
      }

      // Sync & animate 3D unit meshes
      syncUnits(sim.snapshot.units);
      const w = container.clientWidth || width;
      const h = container.clientHeight || height;

      const nextOverlays: OverlayUnit[] = [];

      // Straight side-by-side lineup matching the exact mobile screenshot!
      const lobbySlots: Array<[number, number]> = [
        [-3.18, 0.55],
        [-1.6, 0.55],
        [0, 0.55],
        [1.6, 0.55],
        [3.18, 0.55],
      ];

      for (const u of sim.snapshot.units) {
        const entry = unitMeshes.get(u.uid);
        if (!entry) continue;

        if (isLobbyRef.current) {
          // Menu: hide enemy troops completely, show only allied squad facing straight forward!
          if (u.team === 'enemy') {
            entry.group.visible = false;
            continue;
          }
          const [lx, lz] = lobbySlots[u.slotIndex] ?? [u.x, u.z];
          const bob = Math.sin(elapsed * 2.7 + u.slotIndex * 0.95) * 0.05;
          entry.group.position.set(lx, bob, lz);
          entry.group.rotation.y = entry.glbHero ? 0 : Math.PI;
          entry.group.scale.set(1.08, 1.08, 1.08);
          entry.group.visible = true;
          if (entry.glbHero) {
            entry.glbHero.applyPose({
              elapsed,
              slotIndex: u.slotIndex,
              tauntProgress: null,
              isBattle: false,
              animState: 'idle',
              animProgress: 0,
              animTimer: 0,
              animDuration: 0.4,
              hitFlash: 0,
              hasShield: false,
              baseYaw: 0,
              camWorldPos: camera.position,
            });
          }
          continue;
        }

        const bob = u.alive && u.animState !== 'leap' && !entry.glbHero ? Math.sin(elapsed * 3.4 + u.slotIndex * 1.1) * 0.07 : 0;
        entry.group.position.set(u.x, u.burrowY + bob, u.z + u.knockOffsetZ);
        if (entry.glbHero) {
          entry.group.rotation.y = 0;
          entry.group.scale.set(1, 1, 1);
          entry.group.visible = u.alive || Boolean(entry.glbHero.hasDeathClip) || u.animState === 'burrow' || u.animState === 'leap';
          entry.glbHero.applyPose({
            elapsed,
            slotIndex: u.slotIndex,
            tauntProgress: null,
            isBattle: true,
            animState: u.animState,
            animProgress: u.animDuration > 0 ? Math.min(1, u.animTimer / u.animDuration) : 0,
            animTimer: u.animTimer,
            animDuration: u.animDuration,
            hitFlash: u.hitFlash,
            hasShield: u.shield > 0,
            emberShield: u.emberShield ?? 0,
            emberShieldMax: u.emberShieldMax ?? 600,
            baseYaw: u.team === 'ally' ? Math.PI : 0,
            facingYaw: u.facingYaw,
            battleSpeed: sim.snapshot.speedMult,
            hitStop: sim.snapshot.hitStopTimer > 0,
            camWorldPos: camera.position,
          });
        } else {
          entry.group.rotation.y = u.spinAngle; // Spin animation for Velo & Tartan specials!
          entry.group.visible = u.alive || u.animState === 'burrow' || u.animState === 'leap';

          // Gentle squash/pop on hit
          const s = u.hitFlash > 0.2 ? 1.12 : 1;
          entry.group.scale.set(s, u.hitFlash > 0.2 ? 0.92 : 1, s);
        }

        // Project unit head to screen coordinates for crisp DOM HP bar & Special bar
        _projVec.set(u.x, u.burrowY + 2.25, u.z);
        _projVec.project(camera);
        const sx = (_projVec.x * 0.5 + 0.5) * w;
        const sy = (-_projVec.y * 0.5 + 0.5) * h;
        u.screenX = sx;
        u.screenY = sy;
        u.visibleOnScreen = _projVec.z < 1;

        if (u.alive && u.visibleOnScreen && !isLobbyRef.current) {
          nextOverlays.push({
            uid: u.uid,
            name: CARD_BY_ID[u.cardId]?.name ?? u.cardId,
            team: u.team,
            level: u.level,
            hp: Math.ceil(u.hp),
            maxHp: Math.ceil(u.maxHp),
            shield: Math.ceil(u.shield),
            turnCharge: u.turnCharge,
            alive: u.alive,
            statuses: u.statuses.map((st) => ({ type: st.type, turns: st.turns })),
            sx,
            sy,
          });
        }
      }

      // Consume queued 3D VFX
      for (const ev of sim.vfxQueue) {
        if (ev.id > lastVfxId) {
          lastVfxId = ev.id;
          spawn3dVfx(ev.fromX, ev.fromZ, ev.toX, ev.toZ, ev.color, ev.kind);
        }
      }

      // Animate & dispose expired 3D VFX
      for (let i = activeVfx.length - 1; i >= 0; i--) {
        const v = activeVfx[i];
        const age = now - v.born;
        if (age >= v.duration) {
          if (v.kind === 'orb_fireball') {
            for (let k = 0; k < 12; k++) {
              const ang = (k / 12) * Math.PI * 2 + Math.random() * 0.4;
              const spd = 1.4 + Math.random() * 2.4;
              const pMesh = new THREE.Mesh(
                new THREE.OctahedronGeometry(0.08 + Math.random() * 0.05, 0),
                new THREE.MeshBasicMaterial({
                  color: k % 3 === 0 ? '#FFE082' : k % 3 === 1 ? '#FF7A1A' : '#FF3314',
                  transparent: true,
                  opacity: 0.98,
                  blending: THREE.AdditiveBlending,
                  depthWrite: false,
                }),
              );
              pMesh.position.set(v.toX, 1.05, v.toZ);
              vfxLayer.add(pMesh);
              activeVfx.push({
                mesh: pMesh,
                born: now,
                duration: 340 + Math.random() * 220,
                kind: 'fire_burst_spark',
                fromX: v.toX,
                fromY: 1.05,
                fromZ: v.toZ,
                toX: v.toX,
                toZ: v.toZ,
                vx: Math.cos(ang) * spd,
                vy: 1.2 + Math.random() * 2.1,
                vz: Math.sin(ang) * spd,
              });
            }
          }
          vfxLayer.remove(v.mesh);
          v.mesh.geometry.dispose();
          (v.mesh.material as THREE.Material).dispose();
          activeVfx.splice(i, 1);
          continue;
        }
        const t = age / v.duration;
        if (v.kind === 'fire_burst_spark') {
          const sec = age / 1000;
          v.mesh.position.set(
            v.fromX + (v.vx ?? 0) * sec,
            (v.fromY ?? 1.05) + (v.vy ?? 1.5) * sec - 2.6 * sec * sec,
            v.fromZ + (v.vz ?? 0) * sec,
          );
          v.mesh.rotation.x += dt * 10;
          v.mesh.rotation.y += dt * 12;
          v.mesh.scale.setScalar(1.05 - t * 0.8);
          (v.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - t;
        } else if (v.kind === 'meteor') {
          v.mesh.position.y = 12.5 * (1 - t) + 0.5;
          v.mesh.scale.setScalar(1 + t * 0.8);
          (v.mesh.material as THREE.MeshBasicMaterial).opacity = t > 0.8 ? (1 - t) * 5 : 0.96;
        } else if (v.kind === 'blade_tornado') {
          v.mesh.rotation.z += dt * 14;
          v.mesh.scale.setScalar(0.8 + t * 1.35);
          (v.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - t;
        } else if (v.kind === 'orb_fireball') {
          const ease = t * (1.25 - 0.25 * t);
          const sy = v.fromY ?? 1.15;
          v.mesh.position.set(
            v.fromX + (v.toX - v.fromX) * ease,
            sy + (1.05 - sy) * t + Math.sin(t * Math.PI) * 0.36,
            v.fromZ + (v.toZ - v.fromZ) * ease,
          );
          const mat = v.mesh.material as THREE.MeshBasicMaterial;
          if (t < 0.35) {
            mat.color.set('#FFE082');
          } else if (t < 0.72) {
            mat.color.set('#FF7A1A');
          } else {
            mat.color.set('#FF3314');
          }
          const sc = 0.95 + t * 1.15 + Math.sin(t * 28) * 0.12;
          v.mesh.scale.setScalar(sc);
          mat.opacity = t > 0.9 ? (1 - t) * 10.0 : 0.98;
        } else {
          const scale = v.kind === 'combo_boom' || v.kind === 'crystal_eruption' ? 1 + t * 2.1 : 1 + t * 1.4;
          v.mesh.scale.setScalar(scale);
          (v.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - t;
        }
      }

      // Dramatic orange sky flash during Ancião's Chuva de Meteoros!
      const flashRatio = Math.max(0, Math.min(1, sim.snapshot.skyFlashTimer / 1.4));
      if (scene.background instanceof THREE.Color) {
        scene.background.copy(baseSkyColor).lerp(meteorSkyColor, flashRatio * 0.85);
      }
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.copy(baseFogColor).lerp(meteorFogColor, flashRatio * 0.85);
      }

      // Responsive camera framing for BOTH mobile portrait (matches screenshot!) & desktop landscape
      const aspect = w / Math.max(1, h);
      const isPortrait = aspect < 0.85;
      const lobbyCamZ = isPortrait ? 21.0 : 18.5;
      const lobbyCamY = isPortrait ? 8.1 : 6.6;
      const battleCamZ = isPortrait ? 19.2 : 16.0;
      const battleCamY = isPortrait ? 19.0 : 16.0;

      const camX = isLobbyRef.current ? Math.sin(elapsed * 0.24) * 0.35 : 0;
      const camZ = isLobbyRef.current ? lobbyCamZ : battleCamZ;
      const camY = isLobbyRef.current ? lobbyCamY : battleCamY;
      camera.position.x = THREE.MathUtils.damp(camera.position.x, camX, 4.5, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, camY, 4.5, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, camZ, 4.5, dt);
      camera.lookAt(0, isLobbyRef.current ? 1.05 : 0.35, isLobbyRef.current ? 7.6 : 0.35);

      renderer.render(scene, camera);

      // Push React overlays smoothly (~15fps is super crisp for bars & avoids React overhead)
      uiAccum += dt;
      if (uiAccum >= 0.065) {
        uiAccum = 0;
        setOverlays(nextOverlays);
        setFloaters([...sim.floatTexts]);
        onTickRef.current();
      }

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      for (const [uid, entry] of unitMeshes.entries()) {
        if (entry.glbHero) {
          simRef.current.unregisterHeroAnimator(uid);
          entry.glbHero.dispose();
        }
      }
      if (builtArena) builtArena.dispose();
      renderer.dispose();
    };
  }, [simRef]);

  if (webglError) {
    return (
      <div className="absolute inset-0 flex items-center justify-center bg-[#18202B] text-center p-6">
        <p className="max-w-sm text-sm text-[#D6D3CD]">
          Não foi possível iniciar o WebGL 3D neste dispositivo. Atualize o navegador ou ative a aceleração gráfica.
        </p>
      </div>
    );
  }

  return (
    <div className="absolute inset-0 overflow-hidden">
      {/* Dedicated isolated WebGL canvas mount */}
      <div ref={mountRef} className="h-full w-full" />

      {/* Projected crisp 2D DOM Unit Health Bars (with exact HP numbers!), 3-turn Special bar & Status badges */}
      {!isLobby && (
        <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
          {overlays.map((u) => {
            const hpPct = Math.max(0, Math.min(100, (u.hp / Math.max(1, u.maxHp)) * 100));
            const shieldPct = Math.max(0, Math.min(100, (u.shield / Math.max(1, u.maxHp)) * 100));
            const specialReady = u.turnCharge >= 2;
            return (
              <div
                key={u.uid}
                className="absolute -translate-x-1/2 -translate-y-full"
                style={{ left: `${u.sx}px`, top: `${u.sy}px` }}
              >
                {/* Status tags */}
                {u.statuses.length > 0 && (
                  <div className="mb-0.5 flex items-center justify-center gap-0.5">
                    {u.statuses.slice(0, 3).map((st) => {
                      const meta = STATUS_BADGE[st.type];
                      return (
                        <span
                          key={st.type}
                          className="rounded px-1 py-px font-mono-num text-[9px] font-bold leading-none"
                          style={{ color: meta.color, backgroundColor: meta.bg }}
                        >
                          {meta.label}
                        </span>
                      );
                    })}
                  </div>
                )}

                {/* HP Bar with EXACT numeric health */}
                <div className="w-[74px] rounded border border-black/60 bg-[#0D131A]/90 p-[2px]">
                  <div className="relative h-[13px] w-full overflow-hidden rounded-[2px] bg-[#1E2630]">
                    <div
                      className={`h-full transition-all duration-100 ${
                        u.team === 'ally' ? 'bg-[#22C55E]' : 'bg-[#EF4444]'
                      }`}
                      style={{ width: `${hpPct}%` }}
                    />
                    {shieldPct > 0 && (
                      <div
                        className="absolute inset-y-0 left-0 bg-[#38BDF8]/70"
                        style={{ width: `${Math.min(100, shieldPct)}%` }}
                      />
                    )}
                    <div className="absolute inset-0 flex items-center justify-center font-mono-num text-[9.5px] font-bold leading-none text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.95)]">
                      {u.hp}/{u.maxHp}
                    </div>
                  </div>

                  {/* 3-Turn Special Charge Bar directly beneath HP */}
                  <div className="mt-[2px] flex items-center gap-[2px]">
                    {[0, 1, 2].map((pip) => {
                      const filled = specialReady || pip < u.turnCharge;
                      return (
                        <div
                          key={pip}
                          className={`h-[3px] flex-1 rounded-[1px] ${
                            specialReady
                              ? 'bg-[#FACC15]'
                              : filled
                                ? 'bg-[#F59E0B]'
                                : 'bg-white/18'
                          }`}
                        />
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}

          {/* Floating Damage Numbers + Dramatic RED Blood-Splash CRITICAL Hits! */}
          {floaters.map((ft) => (
            <div
              key={ft.id}
              className={`absolute whitespace-nowrap text-center ${
                ft.isCrit ? 'animate-crit-slash z-20' : 'animate-float-dmg z-10'
              }`}
              style={{ left: `${ft.x}px`, top: `${ft.y}px` }}
            >
              {ft.isCrit ? (
                <div className="relative flex flex-col items-center">
                  {/* Stylized blood-splash burst behind critical number */}
                  <svg
                    viewBox="0 0 80 48"
                    className="pointer-events-none absolute -top-3 h-14 w-24 opacity-90"
                    aria-hidden="true"
                  >
                    <path
                      d="M40 4 L47 16 L66 10 L54 24 L74 30 L52 32 L58 46 L40 36 L24 45 L28 31 L6 28 L24 22 L12 9 L32 16 Z"
                      fill="#991B1B"
                    />
                    <circle cx="14" cy="14" r="3" fill="#DC2626" />
                    <circle cx="67" cy="18" r="2.5" fill="#DC2626" />
                    <circle cx="60" cy="40" r="3.2" fill="#EF4444" />
                  </svg>
                  <span className="relative font-display text-2xl font-bold tracking-tight text-[#FF3B30] drop-shadow-[0_2px_2px_rgba(0,0,0,0.95)]">
                    CRÍTICO {ft.text}
                  </span>
                  {ft.subLabel && (
                    <span className="relative rounded bg-[#7F1D1D] px-1.5 py-0.5 text-[9px] font-bold text-[#FFE4E6]">
                      {ft.subLabel}
                    </span>
                  )}
                </div>
              ) : (
                <div className="flex flex-col items-center">
                  <span
                    className={`font-mono-num text-sm font-bold drop-shadow-[0_1.5px_1.5px_rgba(0,0,0,0.95)] ${
                      ft.isHeal ? 'text-[#34D399]' : ''
                    }`}
                    style={{ color: ft.isHeal ? '#34D399' : ft.color }}
                  >
                    {ft.text}
                  </span>
                  {ft.subLabel && (
                    <span
                      className="text-[9px] font-bold drop-shadow-[0_1px_1px_rgba(0,0,0,0.95)]"
                      style={{ color: ft.color }}
                    >
                      {ft.subLabel}
                    </span>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
