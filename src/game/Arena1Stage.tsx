import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ARENA1_ASSETS } from './assets';
import { arenaAudio } from './audio';
import type { ArenaBattleSim } from './battleSim';
import { CARD_BY_ID } from './data';
import { loadTransparentSprite } from './spriteCutout';
import { FloatingCombatBadge } from './FloatingCombatBadge';
import { buildArena1World } from './three/arena1World';
import { buildGlbHero, hasGlbModel } from './three/glbHero';
import { loadTurnaroundSheet } from './three/turnaroundLoader';
import { buildVolumetricHero, type HeroExtraViews, type VolumetricHero } from './three/volumetricHero';
import type { BattleUnit, FloatingCombatText, StatusEffectType } from './types';

interface Arena1StageProps {
  simRef: React.MutableRefObject<ArenaBattleSim>;
  isLobby: boolean;
  onSnapshotTick: () => void;
}

interface OverlayUnit {
  uid: string;
  team: 'ally' | 'enemy';
  hp: number;
  maxHp: number;
  shield: number;
  emberShield: number;
  emberShieldMax: number;
  turnCharge: number;
  statuses: Array<{ type: StatusEffectType; turns: number }>;
  sx: number;
  sy: number;
}

const STATUS_BADGE: Record<StatusEffectType, { label: string; color: string; bg: string; iconUrl?: string }> = {
  veneno: { label: 'VEN', color: '#B7FF52', bg: 'rgba(65,115,24,0.92)' },
  alcool: { label: 'ALC', color: '#FFD166', bg: 'rgba(130,78,12,0.92)' },
  fogo: {
    label: 'FOGO',
    color: '#FF9E64',
    bg: 'rgba(145,42,16,0.94)',
    iconUrl: '/assets/icons/status_fogo.png',
  },
  reflexo: { label: 'REF', color: '#FFE066', bg: 'rgba(120,92,16,0.92)' },
  vulneravel: { label: 'VUL', color: '#F87171', bg: 'rgba(120,28,28,0.92)' },
  escudo: {
    label: 'ESC',
    color: '#7DD3FC',
    bg: 'rgba(20,76,120,0.92)',
    iconUrl: '/assets/icons/status_esc.png',
  },
  sangramento: {
    label: 'SANG',
    color: '#FDA4AF',
    bg: 'rgba(136,19,55,0.94)',
    iconUrl: '/assets/icons/status_sang.png',
  },
  atordoado: { label: 'ATORD', color: '#FEF08A', bg: 'rgba(133,77,14,0.94)' },
  defesa: { label: 'DEF', color: '#86EFAC', bg: 'rgba(20,83,45,0.94)' },
  cansado: { label: 'CANS', color: '#CBD5E1', bg: 'rgba(51,65,85,0.92)' },
};

const _projVec = new THREE.Vector3();
const TAUNT_DURATION = 3.4;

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

function playTauntSound(cardId: string) {
  if (cardId === 'orbela') arenaAudio.playFistClang();
  else if (cardId === 'krik') arenaAudio.playGrasshopperHop();
  else if (cardId === 'velo') arenaAudio.playBladeSlash();
  else if (cardId === 'tartan') arenaAudio.playTurtleBite();
  else if (cardId === 'anciao') arenaAudio.playElderLaugh();
}

function loadTextureFromDataUrl(url: string): Promise<{ tex: THREE.Texture; aspect: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const tex = new THREE.Texture(img);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      resolve({
        tex,
        aspect: (img.naturalWidth || 1) / Math.max(1, img.naturalHeight || 1),
      });
    };
    img.onerror = () => {
      const c = document.createElement('canvas');
      c.width = 4;
      c.height = 4;
      resolve({ tex: new THREE.CanvasTexture(c), aspect: 0.9 });
    };
    img.src = url;
  });
}

export function Arena1Stage({ simRef, isLobby, onSnapshotTick }: Arena1StageProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const isLobbyRef = useRef(isLobby);
  const prevIsLobbyRef = useRef(isLobby);
  const onTickRef = useRef(onSnapshotTick);
  isLobbyRef.current = isLobby;
  onTickRef.current = onSnapshotTick;

  const [overlays, setOverlays] = useState<OverlayUnit[]>([]);
  const [floaters, setFloaters] = useState<FloatingCombatText[]>([]);
  const [tauntLabel, setTauntLabel] = useState<string | null>(null);
  const [showBattleHud, setShowBattleHud] = useState(!isLobby);
  const bgImgRef = useRef<HTMLImageElement | null>(null);
  const meteorFlashRef = useRef<HTMLDivElement | null>(null);
  const orbitVeilRef = useRef<HTMLDivElement | null>(null);

  const orbitTriggerRef = useRef<{ active: boolean; from: number; to: number; elapsed: number; duration: number }>({
    active: false,
    from: isLobby ? 1 : 0,
    to: isLobby ? 1 : 0,
    elapsed: 0,
    duration: 1.45,
  });

  useEffect(() => {
    if (prevIsLobbyRef.current && !isLobby) {
      orbitTriggerRef.current = { active: true, from: 1, to: 0, elapsed: 0, duration: 1.45 };
      arenaAudio.unlock();
      arenaAudio.playBattleSpin();
      setShowBattleHud(false);
    } else if (!prevIsLobbyRef.current && isLobby) {
      orbitTriggerRef.current = { active: true, from: 0, to: 1, elapsed: 0, duration: 1.15 };
      setShowBattleHud(false);
    }
    prevIsLobbyRef.current = isLobby;
  }, [isLobby]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    let disposed = false;
    const isSoftwareGl = detectSoftwareGl();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const initW = Math.max(280, mount.clientWidth || 420);
    const initH = Math.max(400, mount.clientHeight || 740);
    renderer.setSize(initW, initH);
    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    // Subtle studio RoomEnvironment reflections for bronze armor, blades & amber crystal
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(44, initW / initH, 0.4, 90);

    // Warm golden-hour sunset lighting matching the Western Canyon Saloon
    const hemi = new THREE.HemisphereLight(0xffe7ba, 0x804721, 1.18);
    scene.add(hemi);

    const sunKey = new THREE.DirectionalLight(0xffe1ad, 2.15);
    sunKey.position.set(-7, 15, 8);
    sunKey.castShadow = !isSoftwareGl;
    sunKey.shadow.mapSize.width = 1024;
    sunKey.shadow.mapSize.height = 1024;
    sunKey.shadow.camera.near = 2;
    sunKey.shadow.camera.far = 42;
    sunKey.shadow.camera.left = -11;
    sunKey.shadow.camera.right = 11;
    sunKey.shadow.camera.top = 14;
    sunKey.shadow.camera.bottom = -14;
    sunKey.shadow.bias = -0.0005;
    sunKey.shadow.normalBias = 0.02;
    scene.add(sunKey);

    const warmRim = new THREE.DirectionalLight(0xff9c4a, 0.92);
    warmRim.position.set(8, 7, -10);
    scene.add(warmRim);

    // Transparent 3D grounding layer (real shadow catcher + dust + 60s rolling tumbleweeds)
    let world = buildArena1World(null);
    scene.add(world.root);

    // Texture cache for exact 3D CGI hero textures (full 4-view turnaround when available!)
    type HeroTexEntry = {
      front: THREE.Texture;
      back: THREE.Texture;
      aspect: number;
      extra?: HeroExtraViews;
    };
    const texCache = new Map<string, HeroTexEntry>();
    const loadHeroTextures = async (cardId: string): Promise<HeroTexEntry> => {
      if (texCache.has(cardId)) return texCache.get(cardId)!;

      // Prefer full 4-view turnaround sheet (FRONT, SIDE, BACK, TOP) when provided!
      const turnaroundUrl = ARENA1_ASSETS.heroesTurnaround[cardId];
      if (turnaroundUrl) {
        try {
          const views = await loadTurnaroundSheet(turnaroundUrl, 34);
          const entry: HeroTexEntry = {
            front: views.front.tex,
            back: views.back.tex,
            aspect: views.front.aspect,
            extra: {
              sideTex: views.side.tex,
              sideAspect: views.side.aspect,
              topTex: views.top.tex,
              topAspect: views.top.aspect,
            },
          };
          texCache.set(cardId, entry);
          return entry;
        } catch {
          // Fall through to standard 2-view textures if sheet fails to decode
        }
      }

      const frontRaw =
        ARENA1_ASSETS.heroes[cardId] ??
        CARD_BY_ID[cardId]?.portraitUrl ??
        ARENA1_ASSETS.heroes.orbela;
      const backRaw = ARENA1_ASSETS.heroesBack[cardId] ?? frontRaw;
      const tol = cardId === 'anciao' ? 32 : 42;
      const [frontCut, backCut] = await Promise.all([
        loadTransparentSprite(frontRaw, { mode: 'flood', tolerance: tol, trim: true }),
        loadTransparentSprite(backRaw, { mode: 'flood', tolerance: cardId === 'anciao' ? 38 : tol, trim: true }),
      ]);
      const [fRes, bRes] = await Promise.all([
        loadTextureFromDataUrl(frontCut),
        loadTextureFromDataUrl(backCut),
      ]);
      const entry: HeroTexEntry = { front: fRes.tex, back: bRes.tex, aspect: fRes.aspect };
      texCache.set(cardId, entry);
      return entry;
    };

    // Load tumbleweed lacy texture
    loadTransparentSprite(ARENA1_ASSETS.tumbleweed, { mode: 'lacy', tolerance: 46, trim: true })
      .then((url) => loadTextureFromDataUrl(url))
      .then(({ tex }) => {
        if (disposed) return;
        scene.remove(world.root);
        world.dispose();
        world = buildArena1World(tex);
        scene.add(world.root);
      })
      .catch(() => {});

    const unitsLayer = new THREE.Group();
    scene.add(unitsLayer);
    const heroesMap = new Map<string, { hero: VolumetricHero; cardId: string; team: 'ally' | 'enemy' }>();
    const loadingUids = new Set<string>();

    const syncUnits = (units: BattleUnit[]) => {
      const alive = new Set<string>();
      for (const u of units) {
        alive.add(u.uid);
        const existing = heroesMap.get(u.uid);
        if (existing && existing.cardId === u.cardId) continue;
        if (existing) {
          simRef.current.unregisterHeroAnimator(u.uid);
          unitsLayer.remove(existing.hero.root);
          existing.hero.dispose();
          heroesMap.delete(u.uid);
        }
        if (loadingUids.has(u.uid)) continue;
        loadingUids.add(u.uid);
        const attachHero = (hero: VolumetricHero) => {
          hero.root.userData = { uid: u.uid, slotIndex: u.slotIndex, team: u.team, cardId: u.cardId };
          unitsLayer.add(hero.root);
          heroesMap.set(u.uid, { hero, cardId: u.cardId, team: u.team });
          if (hero.animator) {
            simRef.current.registerHeroAnimator(u.uid, hero.animator);
          }
        };
        const loadFallback = () => {
          loadHeroTextures(u.cardId)
            .then(({ front, back, aspect, extra }) => {
              loadingUids.delete(u.uid);
              if (disposed || heroesMap.has(u.uid)) return;
              attachHero(buildVolumetricHero(u.cardId, u.team, front, back, aspect, extra));
            })
            .catch(() => loadingUids.delete(u.uid));
        };
        if (hasGlbModel(u.cardId)) {
          buildGlbHero(u.cardId, u.team)
            .then((hero) => {
              loadingUids.delete(u.uid);
              if (disposed || heroesMap.has(u.uid)) {
                hero.dispose();
                return;
              }
              attachHero(hero);
            })
            .catch((err) => {
              console.error(`[GLB Hero] Falha ao carregar modelo 3D de "${u.cardId}":`, err);
              if (u.cardId === 'anciao') {
                loadingUids.delete(u.uid);
                return;
              }
              loadFallback();
            });
        } else {
          loadFallback();
        }
      }
      for (const [uid, entry] of heroesMap.entries()) {
        if (!alive.has(uid)) {
          simRef.current.unregisterHeroAnimator(uid);
          unitsLayer.remove(entry.hero.root);
          entry.hero.dispose();
          heroesMap.delete(uid);
        }
      }
    };

    // 3D Combat VFX layer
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
      toX: number,
      toZ: number,
      color: string,
      kind: string,
    ) => {
      let mesh: THREE.Mesh;
      if (
        kind === 'heal_ring' ||
        kind === 'reflect_wave' ||
        kind === 'leap_impact' ||
        kind === 'blade_tornado' ||
        kind === 'ember_activate' ||
        kind === 'ember_shatter'
      ) {
        const innerR = kind === 'blade_tornado' ? 0.8 : kind === 'ember_activate' ? 0.6 : 0.42;
        const outerR = kind === 'blade_tornado' ? 2.1 : kind === 'ember_activate' ? 1.55 : kind === 'ember_shatter' ? 1.38 : 1.15;
        mesh = new THREE.Mesh(
          new THREE.RingGeometry(innerR, outerR, 28),
          new THREE.MeshBasicMaterial({
            color,
            transparent: true,
            opacity: kind === 'ember_activate' ? 0.96 : 0.9,
            side: THREE.DoubleSide,
            blending: kind === 'ember_activate' || kind === 'ember_shatter' ? THREE.AdditiveBlending : THREE.NormalBlending,
            depthWrite: false,
          }),
        );
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.set(toX, kind === 'blade_tornado' ? 0.72 : 0.16, toZ);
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
      } else if (kind === 'ember_reflect') {
        mesh = new THREE.Mesh(
          new THREE.SphereGeometry(0.18, 10, 10),
          new THREE.MeshBasicMaterial({
            color: '#FF3B1A',
            transparent: true,
            opacity: 0.98,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        );
        mesh.scale.set(1, 1, 2.6);
        mesh.position.set(fromX, 1.05, fromZ);
        mesh.lookAt(toX, 1.05, toZ);
      } else if (kind === 'meteor') {
        mesh = new THREE.Mesh(
          new THREE.SphereGeometry(0.68, 12, 12),
          new THREE.MeshBasicMaterial({ color: '#FF7A2F', transparent: true, opacity: 0.95, depthWrite: false }),
        );
        mesh.position.set(toX + 1.8, 12.2, toZ - 1.2);
      } else if (kind === 'crystal_eruption') {
        mesh = new THREE.Mesh(
          new THREE.ConeGeometry(0.58, 1.8, 6),
          new THREE.MeshBasicMaterial({ color: '#FFA500', transparent: true, opacity: 0.92, depthWrite: false }),
        );
        mesh.position.set(toX, 0.9, toZ);
      } else {
        mesh = new THREE.Mesh(
          new THREE.SphereGeometry(kind === 'combo_boom' ? 1.0 : 0.48, 10, 10),
          new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false }),
        );
        mesh.position.set(toX, 0.95, toZ);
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
            const h = heroesMap.get(u.uid)?.hero;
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
      mesh.renderOrder = 26;
      vfxLayer.add(mesh);
      activeVfx.push({
        mesh,
        born: performance.now(),
        duration:
          kind === 'orb_fireball'
            ? Math.round(420 / Math.max(0.5, simRef.current.snapshot.speedMult))
            : kind === 'ember_activate'
              ? 740
              : kind === 'ember_shatter'
                ? 480
                : kind === 'ember_reflect'
                  ? 280
                  : kind === 'meteor'
                    ? 660
                    : kind === 'crystal_eruption' || kind === 'combo_boom'
                      ? 560
                      : 440,
        kind,
        fromX: startX,
        fromY: startY,
        fromZ: startZ,
        toX,
        toZ,
      });
    };

    // Lobby natural taunt director (calm cadence: every ~4.6s, lasts 3.4s)
    let activeTauntSlot: number | null = null;
    let tauntElapsed = 0;
    let tauntCooldown = 1.6;
    let nextTauntSlot = 0;

    const triggerTaunt = (slotIdx: number, playAudio = true) => {
      activeTauntSlot = slotIdx;
      tauntElapsed = 0;
      tauntCooldown = 4.6;
      const allyUnit = simRef.current.snapshot.units.find(
        (u) => u.team === 'ally' && u.slotIndex === slotIdx,
      );
      if (allyUnit) {
        const card = CARD_BY_ID[allyUnit.cardId];
        if (card) {
          setTauntLabel(card.name);
          if (playAudio) playTauntSound(card.id);
        }
      }
    };

    // 3D raycast tap-to-taunt directly on any allied hero!
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const handlePointerDown = (ev: PointerEvent) => {
      if (!isLobbyRef.current) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const allyRoots: THREE.Object3D[] = [];
      for (const entry of heroesMap.values()) {
        if (entry.team === 'ally') allyRoots.push(entry.hero.root);
      }
      const hits = raycaster.intersectObjects(allyRoots, true);
      if (hits.length > 0) {
        let obj: THREE.Object3D | null = hits[0].object;
        while (obj && obj.userData?.slotIndex === undefined) obj = obj.parent;
        if (obj && typeof obj.userData.slotIndex === 'number') {
          arenaAudio.unlock();
          triggerTaunt(obj.userData.slotIndex, true);
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);

    const handleResize = () => {
      if (!mount) return;
      const w = Math.max(280, mount.clientWidth || 420);
      const h = Math.max(400, mount.clientHeight || 740);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    // Current orbit state: 1.0 = Lobby (in front of allies looking +Z), 0.0 = Battle (behind allies looking -Z toward enemies & Saloon!)
    let orbitFactor = isLobbyRef.current ? 1.0 : 0.0;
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
          frameId = window.setTimeout(cb, 70);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastNow) / 1000);
      lastNow = now;
      elapsed += dt;

      // Advance continuous 180° polar orbit camera transition (ZERO cut, ZERO flash!)
      const ot = orbitTriggerRef.current;
      let holdBattleSim = false;
      if (ot.active) {
        ot.elapsed += dt;
        const k = Math.min(1, ot.elapsed / ot.duration);
        const eased = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        orbitFactor = ot.from + (ot.to - ot.from) * eased;
        if (ot.to === 0 && k < 0.85) holdBattleSim = true;
        if (k >= 1) {
          ot.active = false;
          orbitFactor = ot.to;
          setShowBattleHud(ot.to === 0);
        }
      }

      const sim = simRef.current;
      if (!holdBattleSim) sim.step(dt);
      syncUnits(sim.snapshot.units);

      // Update world animations (lantern flicker, 2 rolling 60s tumbleweeds, dust motes, sky flash, orbit-aware arcs)
      const skyFlash = Math.max(0, Math.min(1, sim.snapshot.skyFlashTimer / 1.45));
      world.update(elapsed, skyFlash, orbitFactor);

      // Lobby natural taunt director
      if (isLobbyRef.current && orbitFactor > 0.92) {
        if (activeTauntSlot !== null) {
          tauntElapsed += dt;
          if (tauntElapsed >= TAUNT_DURATION) {
            activeTauntSlot = null;
            setTauntLabel(null);
          }
        } else {
          tauntCooldown -= dt;
          if (tauntCooldown <= 0) {
            triggerTaunt(nextTauntSlot, false);
            nextTauntSlot = (nextTauntSlot + 1) % 5;
          }
        }
      } else if (activeTauntSlot !== null) {
        activeTauntSlot = null;
        setTauntLabel(null);
      }

      // TRUE CONTINUOUS 180° POLAR CAMERA ORBIT (ZERO cut, ZERO flip!)
      // Responsive FOV so narrow portrait phones frame all 5 staggered heroes WITHOUT clipping!
      const vw = Math.max(280, mount.clientWidth || initW);
      const vh = Math.max(400, mount.clientHeight || initH);
      const aspect = vw / vh;
      const targetFov = aspect < 0.52 ? 66 : aspect < 0.65 ? 60 : aspect < 0.95 ? 54 : 44;
      if (Math.abs(camera.fov - targetFov) > 0.1) {
        camera.fov = targetFov;
        camera.updateProjectionMatrix();
      }
      const halfVFov = THREE.MathUtils.degToRad(camera.fov * 0.5);
      const tanHFov = Math.max(0.24, Math.tan(halfVFov) * aspect);
      const minDistForTeam = Math.min(19.5, 4.95 / tanHFov);

      const angle = orbitFactor * Math.PI; // 0 (Battle +Z) -> π (Lobby -Z)
      const midArc = Math.sin(angle); // Peaks at 1.0 halfway through the orbit (side view!)
      const lobbyDist = Math.max(9.6, Math.min(17.5, minDistForTeam));
      const battleDist = Math.max(16.4, Math.min(21.0, minDistForTeam + 2.6));
      const radius = THREE.MathUtils.lerp(battleDist, lobbyDist, orbitFactor) + midArc * 4.8;
      const camY = THREE.MathUtils.lerp(13.8, 5.1, orbitFactor) + midArc * 2.1;
      const swayX = isLobbyRef.current && orbitFactor > 0.95 ? Math.sin(elapsed * 0.25) * 0.2 : 0;

      // Subtle organic zoom/depth response on the photorealistic CGI Arena 1 map during the 180° orbit spin
      if (bgImgRef.current) {
        const zoom = 1.0 + midArc * 0.14;
        bgImgRef.current.style.transform = `scale(${zoom.toFixed(4)})`;
      }
      if (orbitVeilRef.current) {
        orbitVeilRef.current.style.opacity = (midArc * 0.28).toFixed(3);
      }
      if (meteorFlashRef.current) {
        meteorFlashRef.current.style.opacity = (skyFlash * 0.45).toFixed(3);
      }

      const shakeAmp = sim.snapshot.critShakeTimer > 0 ? Math.min(0.28, sim.snapshot.critShakeTimer * 1.15) : 0;
      const shakeX = shakeAmp > 0 ? Math.sin(elapsed * 78) * shakeAmp : 0;
      const shakeY = shakeAmp > 0 ? Math.cos(elapsed * 94) * shakeAmp * 0.72 : 0;

      const lookY = THREE.MathUtils.lerp(0.45, 0.95, orbitFactor);
      const lookZ = THREE.MathUtils.lerp(0.35, 8.20, orbitFactor);
      const camX = Math.sin(angle) * radius + swayX + shakeX;
      const camZ = lookZ + Math.cos(angle) * radius - (1 - orbitFactor) * 0.2;
      camera.position.set(camX, camY + shakeY, camZ);
      camera.lookAt(shakeX * 0.35, lookY + shakeY * 0.35, lookZ);

      // Smoothly reveal enemy team during orbit from Lobby -> Battle (hidden in Lobby!)
      const enemyOpacity = Math.max(0, Math.min(1, (0.78 - orbitFactor) / 0.45));

      const w = mount.clientWidth || initW;
      const h = mount.clientHeight || initH;
      const nextOverlays: OverlayUnit[] = [];

      for (const u of sim.snapshot.units) {
        const entry = heroesMap.get(u.uid);
        if (!entry) continue;
        const { hero } = entry;

        const isAlly = u.team === 'ally';
        const baseYaw = isAlly ? Math.PI : 0; // Allies ALWAYS face -Z (front faces Lobby cam & Enemy!); Enemies ALWAYS face +Z!
        hero.root.position.set(u.x, u.burrowY, u.z + u.knockOffsetZ);

        if (isAlly) {
          hero.root.visible =
            u.alive || Boolean(hero.hasDeathClip) || u.animState === 'burrow' || u.animState === 'leap';
        } else {
          hero.setEnemyHiddenFactor(
            u.alive || Boolean(hero.hasDeathClip) || u.animState === 'burrow' || u.animState === 'leap'
              ? enemyOpacity
              : 0,
          );
        }

        const isTaunting = isAlly && isLobbyRef.current && orbitFactor > 0.92 && activeTauntSlot === u.slotIndex;
        const tauntP = isTaunting ? Math.min(1, tauntElapsed / TAUNT_DURATION) : null;
        const animP = u.animDuration > 0 ? Math.min(1, u.animTimer / u.animDuration) : 0;

        hero.applyPose({
          elapsed,
          slotIndex: u.slotIndex,
          tauntProgress: tauntP,
          isBattle: !isLobbyRef.current && orbitFactor < 0.25,
          animState: u.animState,
          animProgress: animP,
          animTimer: u.animTimer,
          animDuration: u.animDuration,
          hitFlash: u.hitFlash,
          hasShield: u.shield > 0,
          emberShield: u.emberShield ?? 0,
          emberShieldMax: u.emberShieldMax ?? 600,
          baseYaw,
          facingYaw: u.facingYaw,
          battleSpeed: sim.snapshot.speedMult,
          hitStop: sim.snapshot.hitStopTimer > 0,
          camWorldPos: camera.position,
        });

        if (!isLobbyRef.current && orbitFactor < 0.15 && u.alive) {
          _projVec.set(u.x, u.burrowY + 2.08, u.z + u.knockOffsetZ);
          _projVec.project(camera);
          const sx = (_projVec.x * 0.5 + 0.5) * w;
          const sy = (-_projVec.y * 0.5 + 0.5) * h;
          u.screenX = sx;
          u.screenY = sy;
          u.visibleOnScreen = _projVec.z < 1;
          if (_projVec.z < 1) {
            nextOverlays.push({
              uid: u.uid,
              team: u.team,
              hp: Math.ceil(u.hp),
              maxHp: Math.ceil(u.maxHp),
              shield: Math.ceil(u.shield),
              emberShield: Math.ceil(u.emberShield ?? 0),
              emberShieldMax: Math.ceil(u.emberShieldMax ?? 600),
              turnCharge: u.turnCharge,
              statuses: u.statuses.map((st) => ({ type: st.type, turns: st.turns })),
              sx,
              sy,
            });
          }
        }
      }

      // Consume queued 3D VFX
      for (const ev of sim.vfxQueue) {
        if (ev.id > lastVfxId) {
          lastVfxId = ev.id;
          spawn3dVfx(ev.fromX, ev.fromZ, ev.toX, ev.toZ, ev.color, ev.kind);
        }
      }

      for (let i = activeVfx.length - 1; i >= 0; i--) {
        const v = activeVfx[i];
        const age = now - v.born;
        if (age >= v.duration) {
          if (v.kind === 'orb_fireball') {
            // Burst into rising fire/ember particles as the fireball dissipates on impact!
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
              pMesh.renderOrder = 27;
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
          v.mesh.position.y = 12.2 * (1 - t) + 0.45;
          v.mesh.scale.setScalar(1 + t * 0.85);
          (v.mesh.material as THREE.MeshBasicMaterial).opacity = t > 0.82 ? (1 - t) * 5.2 : 0.96;
        } else if (v.kind === 'blade_tornado') {
          v.mesh.rotation.z += dt * 14;
          v.mesh.scale.setScalar(0.8 + t * 1.4);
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
        } else if (v.kind === 'ember_reflect') {
          const ease = 1 - Math.pow(1 - t, 2);
          v.mesh.position.set(
            v.fromX + (v.toX - v.fromX) * ease,
            1.05 + Math.sin(t * Math.PI) * 0.42,
            v.fromZ + (v.toZ - v.fromZ) * ease,
          );
          v.mesh.lookAt(v.toX, 1.05, v.toZ);
          const s = 1 - t * 0.35;
          v.mesh.scale.set(s, s, 2.8 * s);
          (v.mesh.material as THREE.MeshBasicMaterial).opacity = t > 0.78 ? (1 - t) * 4.5 : 0.98;
        } else if (v.kind === 'ember_activate') {
          v.mesh.scale.setScalar(0.9 + t * 2.25);
          v.mesh.position.y = 0.14 + t * 0.38;
          (v.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.95;
        } else {
          v.mesh.scale.setScalar(
            1 + t * (v.kind === 'combo_boom' || v.kind === 'crystal_eruption' || v.kind === 'ember_shatter' ? 2.1 : 1.4),
          );
          (v.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - t;
        }
      }

      renderer.render(scene, camera);

      uiAccum += dt;
      if (uiAccum >= 0.045) {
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
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('resize', handleResize);
      for (const [uid, entry] of heroesMap.entries()) {
        simRef.current.unregisterHeroAnimator(uid);
        entry.hero.dispose();
      }
      for (const tc of texCache.values()) {
        tc.front.dispose();
        tc.back.dispose();
        tc.extra?.sideTex.dispose();
        tc.extra?.topTex.dispose();
      }
      world.dispose();
      renderer.dispose();
    };
  }, [simRef]);

  return (
    <div className="absolute inset-0 overflow-hidden bg-[#26140A]">
      {/* Full-bleed 100% photorealistic CGI Arena 1 map (Saloon, cheering bleachers, bull skulls & double-brick ring!) */}
      <img
        ref={bgImgRef}
        src={ARENA1_ASSETS.bg}
        alt="Arena 1 — Cânion do Faroeste"
        className="pointer-events-none absolute inset-0 h-full w-full select-none object-cover object-center transition-none"
        draggable={false}
      />

      {/* Subtle warm canyon atmospheric veil peaking smoothly at 90° mid-orbit */}
      <div
        ref={orbitVeilRef}
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(255,190,110,0.18)_0%,rgba(90,38,12,0.55)_100%)] opacity-0"
      />

      {/* Blazing orange sky tint during Ancião Orin's Chuva de Meteoros */}
      <div
        ref={meteorFlashRef}
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#FF5E00]/90 via-[#FF8C1A]/55 to-transparent opacity-0"
      />

      {/* Real continuous transparent 3D WebGL viewport (heroes + grounded shadows + 60s tumbleweeds + VFX) */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {/* Subtle name chip when a hero triggers their taunt in the lobby */}
      {isLobby && tauntLabel && (
        <div className="pointer-events-none absolute left-1/2 top-[19%] z-20 -translate-x-1/2 rounded-md border border-[#D4A045]/90 bg-[#0F172A]/88 px-3 py-0.5 text-[11px] font-bold tracking-wide text-[#FFE08A] shadow">
          {tauntLabel}
        </div>
      )}

      {/* Battle-only projected DOM HP bars, 3-turn special pips, status badges & blood-splash crits */}
      {showBattleHud && !isLobby && (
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
                {(u.statuses.length > 0 || u.emberShield > 0) && (
                  <div className="mb-1 flex items-center justify-center gap-1">
                    {u.emberShield > 0 && (
                      <div
                        title={`Escudo de Brasas (${u.emberShield})`}
                        className="flex items-center gap-[3px] rounded-full border border-[#FF6B35]/90 bg-[#3B0A04]/95 pl-[2px] pr-[5px] py-[1px] shadow-[0_0_8px_rgba(255,69,26,0.65)]"
                      >
                        <div className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-[radial-gradient(circle_at_35%_30%,#FF8A3D,#DC2626_65%,#7F1D1D)] shadow-[inset_0_1px_2px_rgba(255,255,255,0.45)]">
                          <svg viewBox="0 0 24 24" className="h-[11px] w-[11px] fill-[#FFF3D6] drop-shadow-[0_1px_1px_rgba(0,0,0,0.75)]">
                            <path d="M12 2.2 4.5 5.3v5.8c0 5.05 3.2 9.48 7.5 10.7 4.3-1.22 7.5-5.65 7.5-10.7V5.3L12 2.2Zm0 2.55 5 2.05v4.3c0 3.74-2.16 7.06-5 8.1-2.84-1.04-5-4.36-5-8.1V6.8l5-2.05Z" />
                            <path d="M12 6.8 9 8v3.1c0 2.25 1.25 4.28 3 5.15 1.75-.87 3-2.9 3-5.15V8l-3-1.2Z" />
                          </svg>
                        </div>
                        <span className="font-mono-num text-[9px] font-extrabold leading-none text-[#FFD7B5] drop-shadow-[0_1px_1px_rgba(0,0,0,0.95)]">
                          {u.emberShield}
                        </span>
                      </div>
                    )}
                    {u.statuses.slice(0, 4).map((st) => {
                      const meta = STATUS_BADGE[st.type];
                      if (meta.iconUrl) {
                        return (
                          <div
                            key={st.type}
                            title={`${meta.label} (${st.turns}t)`}
                            className="relative h-[20px] w-[20px] shrink-0"
                          >
                            <div className="h-full w-full overflow-hidden rounded-full bg-black shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
                              <img
                                src={meta.iconUrl}
                                alt={meta.label}
                                draggable={false}
                                className="h-full w-full scale-[1.06] object-cover"
                              />
                            </div>
                            <span className="absolute -bottom-1 -right-1 flex h-[11px] min-w-[11px] items-center justify-center rounded-full border border-black/80 bg-[#0B111C] px-[2px] font-mono-num text-[7.5px] font-extrabold leading-none text-white shadow">
                              {st.turns}
                            </span>
                          </div>
                        );
                      }
                      return (
                        <span
                          key={st.type}
                          className="rounded px-1 py-px font-mono-num text-[8px] font-bold leading-none"
                          style={{ color: meta.color, backgroundColor: meta.bg }}
                        >
                          {meta.label}
                        </span>
                      );
                    })}
                  </div>
                )}
                <div className="flex items-center gap-1">
                  <div className="w-[64px] rounded border border-black/75 bg-[#0D131A]/94 p-[1.5px] shadow">
                    <div className="relative h-[11px] w-full overflow-hidden rounded-[2px] bg-[#1E2630]">
                      <div
                        className={`h-full transition-all duration-100 ${
                          u.team === 'ally' ? 'bg-[#22C55E]' : 'bg-[#EF4444]'
                        }`}
                        style={{ width: `${hpPct}%` }}
                      />
                      {shieldPct > 0 && (
                        <div
                          className="absolute inset-y-0 left-0 bg-[#38BDF8]/80"
                          style={{ width: `${Math.min(100, shieldPct)}%` }}
                        />
                      )}
                      <div className="absolute inset-0 flex items-center justify-center font-mono-num text-[8px] font-bold leading-none text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.95)]">
                        {u.hp}/{u.maxHp}
                      </div>
                    </div>
                    <div className="mt-[2px] flex items-center gap-[2px]">
                      {[0, 1, 2].map((pip) => {
                        const fillPct = specialReady ? 100 : Math.max(0, Math.min(1, u.turnCharge - pip)) * 100;
                        return (
                          <div key={pip} className="h-[3px] flex-1 overflow-hidden rounded-[1px] bg-white/20">
                            <div
                              className={`h-full transition-all duration-150 ${
                                specialReady ? 'bg-[#FACC15]' : 'bg-[#F59E0B]'
                              }`}
                              style={{ width: `${fillPct}%` }}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                  {u.shield > 0 && (
                    <span className="rounded border border-[#38BDF8]/85 bg-[#0B2C45]/95 px-1 py-0.5 font-mono-num text-[9px] font-extrabold leading-none text-[#7DD3FC] shadow">
                      +{u.shield}
                    </span>
                  )}
                </div>
              </div>
            );
          })}

          {floaters.map((ft) => (
            <FloatingCombatBadge key={ft.id} ft={ft} />
          ))}
        </div>
      )}
    </div>
  );
}
