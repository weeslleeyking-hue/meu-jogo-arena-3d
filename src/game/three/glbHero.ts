// Official Rigged & Animated GLB Hero Loader (Orbela: /models/orbela_anim.glb).
// - Loads the rigged Mixamo SkinnedMesh + 6 official animations from /models/orbela_anim.glb
//   via GLTFLoader and drives them with THREE.AnimationMixer + 0.3s smooth crossFade.
// - Reuses the exact embedded PBR textures (albedo, normal, metallic/roughness) from
//   /models/orbela.glb (100% identical Tripo3D UV layout — 495/495 exact match!) so every
//   stone, armor, amber crystal, and sapphire texture stays razor sharp.
// - Strict keyword animation matching (case-insensitive):
//   * "mixamo"        -> idle loop (default whenever alive & not performing another action)
//   * "parado"        -> IGNORED completely (never played)
//   * "soco"          -> basic attack ("soco no chao", impact at ~70%)
//   * "jump" / "knee" -> special attack ("Jump attack", impact at ~45%)
//   * "taunt"         -> provocation in place when special becomes ready
//   * "tomando dano"  -> hit reaction (never interrupts an ongoing attack)
//   * "dying"         -> death (clamps & freezes on final frame, never returns to idle)

import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import type { HeroAnimActionKey, HeroAnimatorController } from '../battleSim';
import type { VolumetricHero } from './volumetricHero';
import { createEmberShield, createShieldBubble } from './shieldBubble';

const _sharedLoader = new GLTFLoader();

const ANIM_GLB_URLS: Record<string, string> = {
  orbela: '/models/orbela_anim.glb',
  anciao: '/models/orin_parte1.glb',
};

const TEX_GLB_URLS: Record<string, string> = {
  orbela: '/models/orbela.glb',
  anciao: '/models/anciao_orin.glb',
};

const GLB_HEIGHT: Record<string, number> = {
  orbela: 1.78,
  anciao: 1.84,
};

// Exact impact progress fractions measured from the Mixamo Hips vertical slam curves:
// - Orbela "soco no chao" (2.70s): lowest fist slam at t=1.90s -> 70.4%
// - Orbela "Jump attack" (3.83s): lowest landing slam at t=1.70s -> 44.3%
// - Orin "ORIN_OrbAttack" (1.40s, 30fps): frame 24 launch at t=0.80s (57.1%), fireball hits ~1.23s -> 88%
// - Orin "ORIN_StaffSlam" (1.63s, 30fps): lowest slam impact at t=0.80s -> 49%
const BASIC_IMPACT_PROGRESS = 0.70;
const SPECIAL_IMPACT_PROGRESS = 0.45;
const ORIN_ORB_LAUNCH_PROGRESS = 0.80 / 1.40;
const ORIN_BASIC_IMPACT_PROGRESS = 0.88;
const ORIN_STAFF_SLAM_IMPACT_PROGRESS = 0.49;
const ORIN_DEATH_DURATION = 3.0;
const CROSSFADE_SEC = 0.18;
const BASIC_CLIP_SPEED = 1.45;
const SPECIAL_CLIP_SPEED = 1.55;

const animGltfCache = new Map<string, Promise<GLTF>>();
const texMaterialCache = new Map<string, Promise<THREE.MeshStandardMaterial | null>>();
const _sparkVelTmp = new THREE.Vector3();
const _orbWorldTmp = new THREE.Vector3();

function loadAnimGltf(url: string): Promise<GLTF> {
  const existing = animGltfCache.get(url);
  if (existing) return existing;
  const p = new Promise<GLTF>((resolve, reject) => {
    _sharedLoader.load(url, resolve, undefined, reject);
  });
  animGltfCache.set(url, p);
  return p;
}

function loadSourceMaterial(url: string): Promise<THREE.MeshStandardMaterial | null> {
  const existing = texMaterialCache.get(url);
  if (existing) return existing;
  const p = new Promise<THREE.MeshStandardMaterial | null>((resolve) => {
    _sharedLoader.load(
      url,
      (gltf) => {
        let found: THREE.MeshStandardMaterial | null = null;
        gltf.scene.traverse((child) => {
          if (!found && (child as THREE.Mesh).isMesh) {
            const m = (child as THREE.Mesh).material;
            const first = Array.isArray(m) ? m[0] : m;
            if (first && (first as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
              found = first as THREE.MeshStandardMaterial;
            }
          }
        });
        resolve(found);
      },
      undefined,
      () => resolve(null),
    );
  });
  texMaterialCache.set(url, p);
  return p;
}

// Keep Mixamo vertical height (Z in Z-up Armature space) for jumps, slams & falling dead,
// while stripping horizontal XY root drift so battleSim controls exact world movement cleanly.
function stripHorizontalRootMotion(clip: THREE.AnimationClip): THREE.AnimationClip {
  const cloned = clip.clone();
  for (const track of cloned.tracks) {
    if (
      track.name.endsWith('.position') &&
      /hips/i.test(track.name) &&
      track instanceof THREE.VectorKeyframeTrack
    ) {
      const vals = track.values;
      if (vals.length >= 3) {
        const x0 = vals[0];
        const y0 = vals[1];
        for (let i = 0; i < vals.length; i += 3) {
          vals[i] = x0;
          vals[i + 1] = y0;
        }
      }
    }
  }
  return cloned;
}

function resolveOrbelaClips(rawClips: THREE.AnimationClip[]): {
  clips: Partial<Record<HeroAnimActionKey, THREE.AnimationClip>>;
  availableNames: string[];
} {
  // Completely ignore any clip whose name contains "parado" (case-insensitive).
  const usable = rawClips.filter((c) => !c.name.toLowerCase().includes('parado'));
  const availableNames = rawClips.map((c) => c.name);

  const findBy = (pred: (lower: string) => boolean): THREE.AnimationClip | undefined =>
    usable.find((c) => pred(c.name.toLowerCase()));

  const clips: Partial<Record<HeroAnimActionKey, THREE.AnimationClip>> = {
    idle: findBy((n) => n.includes('mixamo')),
    basic: findBy((n) => n.includes('soco')),
    special: findBy((n) => n.includes('jump') || n.includes('knee')),
    taunt: findBy((n) => n.includes('taunt')),
    hit: findBy((n) => n.includes('tomando dano')),
    dying: findBy((n) => n.includes('dying')),
  };

  const missing = (Object.keys(clips) as HeroAnimActionKey[]).filter((k) => !clips[k]);
  if (missing.length > 0) {
    console.warn(
      `[Orbela GLB] Animações não encontradas: [${missing.join(', ')}]. Clips disponíveis no arquivo: [${availableNames.join(', ')}]`,
    );
  }

  for (const key of Object.keys(clips) as HeroAnimActionKey[]) {
    if (clips[key]) {
      clips[key] = stripHorizontalRootMotion(clips[key]!);
    }
  }

  return { clips, availableNames };
}

function resolveOrinClips(rawClips: THREE.AnimationClip[]): {
  clips: Partial<Record<HeroAnimActionKey, THREE.AnimationClip>>;
  availableNames: string[];
} {
  const availableNames = rawClips.map((c) => c.name);
  const byExactOrSub = (exact: string, sub: string): THREE.AnimationClip | undefined =>
    THREE.AnimationClip.findByName(rawClips, exact) ??
    rawClips.find((c) => c.name.toLowerCase().includes(sub));

  // Keep every clip verbatim from ORIN_parte1.glb (no scale stripping, no retargeting)
  const staffSlam = byExactOrSub('ORIN_StaffSlam', 'staffslam');
  const clips: Partial<Record<HeroAnimActionKey, THREE.AnimationClip>> = {
    idle: byExactOrSub('ORIN_Idle', 'idle'),
    basic: byExactOrSub('ORIN_OrbAttack', 'orbattack'),
    special: staffSlam,
    taunt: staffSlam,
    hit: byExactOrSub('ORIN_Hit', 'hit'),
    dying: byExactOrSub('ORIN_Death', 'death'),
  };

  const missing = (Object.keys(clips) as HeroAnimActionKey[]).filter((k) => !clips[k]);
  if (missing.length > 0) {
    console.warn(
      `[ORIN GLB] Animações não encontradas: [${missing.join(', ')}]. Clips disponíveis: [${availableNames.join(', ')}]`,
    );
  }
  return { clips, availableNames };
}

function createOrinMaterial(
  baseMat: THREE.MeshStandardMaterial | null,
  fallbackMat: THREE.MeshStandardMaterial,
  isEnemy: boolean,
): {
  material: THREE.MeshStandardMaterial;
  uniforms: {
    uDissolve: { value: number };
    uDeathTime: { value: number };
    uFireIntensity: { value: number };
  };
} {
  const material = (baseMat ?? fallbackMat).clone();
  if (material.map) {
    material.map.colorSpace = THREE.SRGBColorSpace;
    material.map.needsUpdate = true;
  }
  if (material.emissiveMap) {
    material.emissiveMap.colorSpace = THREE.SRGBColorSpace;
  }
  material.envMapIntensity = 0.92;
  if (material.roughnessMap) material.roughness = 1.0;
  if (material.metalnessMap) material.metalness = Math.min(0.6, material.metalness);
  material.transparent = isEnemy;
  material.opacity = 1;
  material.depthWrite = true;
  material.customProgramCacheKey = () => 'orin-parte1-fire-dissolve-v1';

  const uniforms = {
    uDissolve: { value: 0 },
    uDeathTime: { value: 0 },
    uFireIntensity: { value: 0 },
  };

  // Bottom-to-top fiery dematerialization (feet & hands first, head last) synced with ORIN_Death.
  // When uDissolve === 0, zero discard and zero emissive tint are applied.
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uDissolve = uniforms.uDissolve;
    shader.uniforms.uDeathTime = uniforms.uDeathTime;
    shader.uniforms.uFireIntensity = uniforms.uFireIntensity;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vOrinLocalPos;
varying vec2 vOrinUv;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vOrinLocalPos = position;
vOrinUv = uv;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uDissolve;
uniform float uDeathTime;
uniform float uFireIntensity;
varying vec3 vOrinLocalPos;
varying vec2 vOrinUv;
float orinHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}
float orinNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(orinHash(i), orinHash(i + vec2(1.0, 0.0)), u.x),
    mix(orinHash(i + vec2(0.0, 1.0)), orinHash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
if (uDissolve > 0.001) {
  float n1 = orinNoise(vOrinUv * 10.0 + vec2(0.0, -uDeathTime * 2.2));
  float n2 = orinNoise(vOrinLocalPos.xz * 14.0 + vec2(uDeathTime * 1.1, -uDeathTime * 2.6));
  float fireN = n1 * 0.65 + n2 * 0.35;
  // Feet (y~0) and outstretched hands (|x|>0.14) burn first; head (y~1) burns last.
  float handBias = smoothstep(0.14, 0.30, abs(vOrinLocalPos.x)) * 0.24;
  float h = vOrinLocalPos.y - handBias + (fireN - 0.5) * 0.16;
  float threshold = uDissolve * 1.28 - 0.10;
  if (h < threshold) {
    discard;
  }
  float edge = 1.0 - smoothstep(threshold, threshold + 0.16, h);
  float emberFlicker = 0.65 + 0.35 * sin(uDeathTime * 19.0 + vOrinLocalPos.y * 20.0 + n1 * 6.0);
  vec3 hotCore = vec3(1.0, 0.92, 0.45);
  vec3 flameOrange = vec3(1.0, 0.34, 0.03);
  vec3 rimColor = mix(flameOrange, hotCore, pow(edge, 1.7));
  totalEmissiveRadiance += rimColor * edge * 3.8 * uFireIntensity;
  totalEmissiveRadiance += vec3(1.0, 0.28, 0.02) * emberFlicker * 0.55 * uFireIntensity;
}`,
      );
  };

  return { material, uniforms };
}

function createOrbelaMaterial(
  baseMat: THREE.MeshStandardMaterial | null,
  fallbackMat: THREE.MeshStandardMaterial,
  isEnemy: boolean,
): {
  material: THREE.MeshStandardMaterial;
  uniforms: { uCrystalGlow: { value: number } };
} {
  const material = (baseMat ?? fallbackMat).clone();
  const uniforms = { uCrystalGlow: { value: 0.16 } };

  material.envMapIntensity = 1.08;
  material.transparent = isEnemy;
  material.opacity = 1;
  material.depthWrite = true;
  material.customProgramCacheKey = () => 'orbela-rigged-crystal-v4';

  // Bind-space local Y stays pinned to the chest amber crystal & belt sapphire gem across all bone poses.
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uCrystalGlow = uniforms.uCrystalGlow;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying float vOrbelaLocalY;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vOrbelaLocalY = position.y;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uCrystalGlow;
varying float vOrbelaLocalY;`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
{
  float amberDiff = diffuseColor.r - diffuseColor.b;
  float isAmber = smoothstep(0.16, 0.36, amberDiff)
                * smoothstep(0.24, 0.50, diffuseColor.r)
                * smoothstep(0.03, 0.18, diffuseColor.g)
                * (1.0 - smoothstep(0.14, 0.32, diffuseColor.b));
  float domeZone = smoothstep(0.45, 0.54, vOrbelaLocalY);
  float crystalMask = isAmber * domeZone;

  float isBlueGem = smoothstep(0.06, 0.18, diffuseColor.b - diffuseColor.r)
                  * smoothstep(0.10, 0.25, diffuseColor.b)
                  * smoothstep(0.18, 0.24, vOrbelaLocalY)
                  * (1.0 - smoothstep(0.30, 0.38, vOrbelaLocalY));

  totalEmissiveRadiance += vec3(1.0, 0.54, 0.08) * crystalMask * uCrystalGlow;
  totalEmissiveRadiance += vec3(0.18, 0.68, 1.0) * isBlueGem * (uCrystalGlow * 0.4);
}`,
      );
  };

  return { material, uniforms };
}

export function hasGlbModel(cardId: string): boolean {
  return Boolean(ANIM_GLB_URLS[cardId]);
}

// Finds arm, leg, and head bones on a rigged Tartan GLB so they can shrink into the shell
// while leaving carapace/spine bones untouched. Logs all bones to console if none match.
export function findTartanLimbBones(modelRoot: THREE.Object3D): THREE.Bone[] {
  const allBones: THREE.Bone[] = [];
  const matched: THREE.Bone[] = [];
  const limbPattern = /(arm|hand|forearm|shoulder|braco|braço|mao|mão|leg|thigh|calf|shin|foot|toe|perna|coxa|canela|pe|pé|head|neck|jaw|cabeca|cabeça|pescoco|pescoço|tail|cauda|rabo)/i;
  const keepPattern = /(shell|casco|carapace|hips|pelvis|root|spine|chest|torso)/i;

  modelRoot.traverse((obj) => {
    if ((obj as THREE.Bone).isBone) {
      const bone = obj as THREE.Bone;
      allBones.push(bone);
      if (limbPattern.test(bone.name) && !keepPattern.test(bone.name)) {
        matched.push(bone);
      }
    }
  });

  if (matched.length === 0) {
    console.warn(
      '[Tartan GLB] Nenhum bone de braço/perna/cabeça encontrado pelos nomes. Lista completa de bones:',
      allBones.map((b) => b.name),
    );
  }
  return matched;
}

interface SparkShard {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  age: number;
  life: number;
  active: boolean;
}

export async function buildGlbHero(
  cardId: string,
  team: 'ally' | 'enemy',
): Promise<VolumetricHero> {
  const animUrl = ANIM_GLB_URLS[cardId];
  const texUrl = TEX_GLB_URLS[cardId];

  const [gltf, sourceTexMat] = await Promise.all([
    loadAnimGltf(animUrl),
    texUrl ? loadSourceMaterial(texUrl) : Promise.resolve(null),
  ]);

  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Clone with SkeletonUtils so ally Orbela and enemy Orbela have completely independent rigs!
  const modelScene = cloneSkinned(gltf.scene);

  let skinnedMesh: THREE.SkinnedMesh | null = null;
  let originalMat: THREE.MeshStandardMaterial | null = null;
  modelScene.traverse((child) => {
    if ((child as THREE.SkinnedMesh).isSkinnedMesh) {
      skinnedMesh = child as THREE.SkinnedMesh;
      skinnedMesh.castShadow = true;
      skinnedMesh.receiveShadow = true;
      skinnedMesh.frustumCulled = false;
      const m = Array.isArray(skinnedMesh.material)
        ? skinnedMesh.material[0]
        : skinnedMesh.material;
      if (m && (m as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
        originalMat = m as THREE.MeshStandardMaterial;
      }
    } else if ((child as THREE.Mesh).isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
      child.frustumCulled = false;
    }
  });

  const isOrbela = cardId === 'orbela';
  const isAnciao = cardId === 'anciao';

  // Preserve original embedded PBR textures via 100%-matching UV atlas:
  // - Orbela: crystal shader on orbela.glb textures
  // - Ancião Orin (ORIN_parte1.glb): bottom-to-top fiery death dissolve shader on anciao_orin.glb textures
  let heroMats: THREE.MeshStandardMaterial[] = [];
  let orbelaMat: THREE.MeshStandardMaterial | null = null;
  let orbelaUniforms: { uCrystalGlow: { value: number } } | null = null;
  let orinUniforms: {
    uDissolve: { value: number };
    uDeathTime: { value: number };
    uFireIntensity: { value: number };
  } | null = null;

  if (isOrbela) {
    const res = createOrbelaMaterial(
      sourceTexMat,
      originalMat ?? new THREE.MeshStandardMaterial({ color: 0x8d6e63, roughness: 0.78 }),
      team === 'enemy',
    );
    orbelaMat = res.material;
    orbelaUniforms = res.uniforms;
    heroMats = [orbelaMat];
    if (skinnedMesh) {
      (skinnedMesh as THREE.SkinnedMesh).material = orbelaMat;
    }
  } else if (isAnciao) {
    const res = createOrinMaterial(
      sourceTexMat,
      originalMat ?? new THREE.MeshStandardMaterial({ color: 0xc86428, roughness: 0.78 }),
      team === 'enemy',
    );
    orinUniforms = res.uniforms;
    heroMats = [res.material];
    modelScene.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        (child as THREE.Mesh).material = res.material;
      }
    });
  } else {
    modelScene.traverse((child) => {
      if (!(child as THREE.Mesh).isMesh) return;
      const mesh = child as THREE.Mesh;
      const rawList = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const clonedList = rawList.map((raw) => {
        const std =
          raw && (raw as THREE.MeshStandardMaterial).isMeshStandardMaterial
            ? (raw as THREE.MeshStandardMaterial).clone()
            : new THREE.MeshStandardMaterial({ color: 0xc86428, roughness: 0.72, metalness: 0.1 });
        if (std.map) {
          std.map.colorSpace = THREE.SRGBColorSpace;
          std.map.needsUpdate = true;
        }
        if (std.emissiveMap) {
          std.emissiveMap.colorSpace = THREE.SRGBColorSpace;
        }
        std.envMapIntensity = 0.92;
        if (std.roughnessMap) std.roughness = 1.0;
        if (std.metalnessMap) std.metalness = Math.min(0.6, std.metalness);
        std.transparent = team === 'enemy';
        std.opacity = 1;
        std.depthWrite = true;
        std.needsUpdate = true;
        heroMats.push(std);
        return std;
      });
      mesh.material = Array.isArray(mesh.material) ? clonedList : clonedList[0];
    });
  }

  // Create AnimationMixer & map native embedded clips directly inside the GLB
  const hasEmbeddedAnims = gltf.animations.length > 0;
  const mixer = hasEmbeddedAnims ? new THREE.AnimationMixer(modelScene) : null;
  const { clips } = hasEmbeddedAnims
    ? isAnciao
      ? resolveOrinClips(gltf.animations)
      : resolveOrbelaClips(gltf.animations)
    : { clips: {} as Partial<Record<HeroAnimActionKey, THREE.AnimationClip>> };

  const actions: Partial<Record<HeroAnimActionKey, THREE.AnimationAction>> = {};
  const actionToKey = new Map<THREE.AnimationAction, HeroAnimActionKey>();

  if (mixer) {
    for (const key of Object.keys(clips) as HeroAnimActionKey[]) {
      const clip = clips[key];
      if (!clip) continue;
      const action = mixer.clipAction(clip);
      if (key === 'idle') {
        action.setLoop(THREE.LoopRepeat, Infinity);
        action.clampWhenFinished = false;
      } else if (key === 'dying') {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
      } else {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = false;
      }
      actions[key] = action;
      actionToKey.set(action, key);
    }
  }

  // Start immediately on "mixamo" idle loop so bounds & first frame render cleanly
  let currentAction: THREE.AnimationAction | null = null;
  let currentKey: HeroAnimActionKey = 'idle';
  let isDead = false;
  let finishedSeq = 0;
  let lastFinishedKey: HeroAnimActionKey | null = null;
  let procActionAge = 0;
  let procActionDur = 0.65;
  let deathAge = 0;

  if (actions.idle && mixer) {
    currentAction = actions.idle;
    currentAction.reset().play();
    mixer.update(0.001);
  }

  // Measure height & feet grounding from body geometry bounds (uniform scale on all 3 axes!)
  const targetH = GLB_HEIGHT[cardId] ?? 2.04;
  let geomBox: THREE.Box3 | null = null;
  if (isAnciao) {
    modelScene.traverse((child) => {
      if (!geomBox && (child as THREE.Mesh).isMesh && /body/i.test(child.name)) {
        const g = (child as THREE.Mesh).geometry;
        g.computeBoundingBox();
        geomBox = g.boundingBox;
      }
    });
  }
  if (!geomBox && skinnedMesh) {
    const g = (skinnedMesh as THREE.SkinnedMesh).geometry;
    g.computeBoundingBox();
    geomBox = g.boundingBox;
  }

  let rawH = 1;
  let rawMinY = 0;
  let rawCenterX = 0;
  let rawCenterZ = 0;
  if (isAnciao && geomBox) {
    const b = geomBox as THREE.Box3;
    rawH = b.max.y - b.min.y;
    rawMinY = b.min.y;
    rawCenterX = (b.min.x + b.max.x) * 0.5;
    rawCenterZ = (b.min.z + b.max.z) * 0.5;
  } else {
    modelScene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(modelScene);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    rawH = size.y > 0.15 ? size.y : geomBox ? (geomBox as THREE.Box3).max.y - (geomBox as THREE.Box3).min.y : 1;
    rawMinY = size.y > 0.15 ? box.min.y : geomBox ? (geomBox as THREE.Box3).min.y : 0;
    rawCenterX = size.y > 0.15 ? center.x : geomBox ? ((geomBox as THREE.Box3).min.x + (geomBox as THREE.Box3).max.x) * 0.5 : 0;
    rawCenterZ = size.y > 0.15 ? center.z : geomBox ? ((geomBox as THREE.Box3).min.z + (geomBox as THREE.Box3).max.z) * 0.5 : 0;
  }

  const scale = targetH / Math.max(0.001, rawH);
  const modelWrap = new THREE.Group();
  modelScene.scale.set(scale, scale, scale);
  modelScene.position.set(-rawCenterX * scale, -rawMinY * scale, -rawCenterZ * scale);
  modelWrap.add(modelScene);
  bodyPivot.add(modelWrap);

  // Ground team selection ring
  const ringMat = new THREE.MeshBasicMaterial({
    color: team === 'ally' ? 0x4fc3f7 : 0xf87171,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.58, 0.73, 32), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  root.add(ring);

  // Expanding floor shockwave ring triggered on heavy slam impacts
  const shockMat = new THREE.MeshBasicMaterial({
    color: 0xffb347,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const shockRing = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.72, 32), shockMat);
  shockRing.rotation.x = -Math.PI / 2;
  shockRing.position.y = 0.05;
  shockRing.visible = false;
  root.add(shockRing);
  let shockAge = 99;
  const shockLife = 0.45;

  // Translucent 3D Fresnel shield bubble wrapping entire hero (floor to above head)
  const shieldBubble = createShieldBubble(targetH);
  const shieldDome = shieldBubble.dome;
  root.add(shieldDome);

  // Red spiked Escudo de Brasas rig exclusively for Ancião Orin (Mago)
  const emberShieldRig = isAnciao ? createEmberShield(targetH) : null;
  if (emberShieldRig) root.add(emberShieldRig.group);

  // Locate LeftHand bone for Orin's charging magic orb (no child parenting — stays uniform scale!).
  const orinLeftHand = isAnciao ? modelScene.getObjectByName('mixamorig:LeftHand') ?? null : null;
  const orbGroup = isAnciao ? new THREE.Group() : null;
  const orbCoreMat = isAnciao
    ? new THREE.MeshBasicMaterial({
        color: 0xffe484,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    : null;
  const orbHaloMat = isAnciao
    ? new THREE.MeshBasicMaterial({
        color: 0xff7b1c,
        transparent: true,
        opacity: 0.52,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    : null;
  const orbLight = isAnciao ? new THREE.PointLight(0xff9b2f, 0, 3.6) : null;
  const orbCoreGeo = isAnciao ? new THREE.SphereGeometry(0.11, 14, 14) : null;
  const orbHaloGeo = isAnciao ? new THREE.SphereGeometry(0.19, 12, 12) : null;
  if (orbGroup && orbCoreGeo && orbCoreMat && orbHaloGeo && orbHaloMat && orbLight) {
    orbGroup.add(new THREE.Mesh(orbCoreGeo, orbCoreMat));
    orbGroup.add(new THREE.Mesh(orbHaloGeo, orbHaloMat));
    orbGroup.add(orbLight);
    root.add(orbGroup);
  }

  // Rising fire flames & ember particles covering Orin for all 3.0s of ORIN_Death
  const deathEmberGeo = isAnciao ? new THREE.OctahedronGeometry(0.055, 0) : null;
  const deathEmberBaseMat = isAnciao
    ? new THREE.MeshBasicMaterial({
        color: 0xff8a1f,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    : null;
  const deathFireLight = isAnciao ? new THREE.PointLight(0xff5a12, 0, 6.0) : null;
  if (deathFireLight) {
    deathFireLight.position.set(0, 1.05, 0);
    root.add(deathFireLight);
  }
  const deathEmbers: Array<{
    mesh: THREE.Mesh;
    vel: THREE.Vector3;
    age: number;
    life: number;
    phase: number;
    baseRadius: number;
    active: boolean;
  }> = [];
  if (deathEmberGeo && deathEmberBaseMat) {
    for (let i = 0; i < 28; i++) {
      const m = new THREE.Mesh(deathEmberGeo, deathEmberBaseMat.clone());
      m.visible = false;
      m.renderOrder = 25;
      root.add(m);
      deathEmbers.push({
        mesh: m,
        vel: new THREE.Vector3(),
        age: 0,
        life: 0.8,
        phase: Math.random() * Math.PI * 2,
        baseRadius: 0.25,
        active: false,
      });
    }
  }

  // Pooled 3D stone/amber spark shards on slam impacts
  const sparkGeo = new THREE.OctahedronGeometry(0.034, 0);
  const sparkMat = new THREE.MeshBasicMaterial({
    color: 0xffd56b,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sparkPool: SparkShard[] = [];
  for (let i = 0; i < 14; i++) {
    const m = new THREE.Mesh(sparkGeo, sparkMat.clone());
    m.visible = false;
    root.add(m);
    sparkPool.push({
      mesh: m,
      vel: new THREE.Vector3(),
      age: 0,
      life: 0.36,
      active: false,
    });
  }

  const impactLight = new THREE.PointLight(0xffa838, 0, 3.2);
  impactLight.position.set(0, 0.38, 0);
  root.add(impactLight);
  let impactLightEnergy = 0;

  const triggerSlamBurst = (count: number, power: number) => {
    shockAge = 0;
    shockRing.visible = true;
    shockRing.scale.setScalar(0.75);
    impactLightEnergy = Math.max(impactLightEnergy, 2.8 * power);

    let spawned = 0;
    for (const s of sparkPool) {
      if (s.active) continue;
      s.active = true;
      s.age = 0;
      s.life = 0.28 + Math.random() * 0.24;
      s.mesh.visible = true;
      const angle = Math.random() * Math.PI * 2;
      const rad = 0.28 + Math.random() * 0.24;
      s.mesh.position.set(Math.cos(angle) * rad, 0.16 + Math.random() * 0.12, Math.sin(angle) * rad);
      const speed = (1.6 + Math.random() * 2.1) * power;
      _sparkVelTmp.set(
        Math.cos(angle) * speed,
        (1.4 + Math.random() * 1.8) * power,
        Math.sin(angle) * speed,
      );
      s.vel.copy(_sparkVelTmp);
      s.mesh.scale.set(0.7, 2.1, 0.7);
      (s.mesh.material as THREE.MeshBasicMaterial).color.setHex(
        Math.random() > 0.35 ? 0xffd56b : 0xff7b1c,
      );
      spawned++;
      if (spawned >= count) break;
    }
  };

  // Smooth 0.22s crossFade transition helper (or procedural state switch for clip-less GLBs)
  const crossFadeTo = (key: HeroAnimActionKey, forceRestart = false) => {
    if (!mixer) {
      if (isDead && key !== 'dying') return;
      currentKey = key;
      procActionAge = 0;
      procActionDur =
        key === 'special' ? 1.32 : key === 'basic' ? 1.10 : key === 'taunt' ? 1.38 : key === 'hit' ? 0.38 : 0.95;
      if (key === 'dying') deathAge = 0;
      return;
    }

    const next = actions[key];
    if (!next) {
      // If clip missing, mark non-idle action finished immediately so game never stalls
      if (key !== 'idle' && key !== 'dying') {
        finishedSeq += 1;
        lastFinishedKey = key;
      }
      return;
    }
    if (isDead && key !== 'dying') return;
    if (!forceRestart && currentAction === next && currentKey === key) return;

    const prev = currentAction;
    const clipSpeed = isAnciao
      ? 1
      : key === 'special'
        ? SPECIAL_CLIP_SPEED
        : key === 'basic'
          ? BASIC_CLIP_SPEED
          : 1;
    next.enabled = true;
    next.paused = false;
    next.reset();
    next.setEffectiveWeight(1);
    next.setEffectiveTimeScale(clipSpeed);

    if (prev && prev !== next) {
      prev.paused = false;
      next.play();
      next.crossFadeFrom(prev, CROSSFADE_SEC, false);
    } else {
      next.play();
    }

    currentAction = next;
    currentKey = key;
  };

  // Real AnimationMixer 'finished' event listener — drives turn handoff cleanly!
  const onMixerFinished = (ev: { action: THREE.AnimationAction }) => {
    const finishedKey = actionToKey.get(ev.action);
    if (!finishedKey) return;
    // Ignore stale finished events from an older replaced action
    if (ev.action !== currentAction) return;

    finishedSeq += 1;
    lastFinishedKey = finishedKey;

    if (finishedKey === 'dying') {
      // Freeze permanently on final frame — never fade back to Idle!
      isDead = true;
      return;
    }

    crossFadeTo('idle', false);
  };
  if (mixer) {
    mixer.addEventListener('finished', onMixerFinished);
  }

  let slamBurstFiredForAction = false;

  const animator: HeroAnimatorController = {
    playAttack: (kind, _timeScale) => {
      if (isDead) {
        return {
          impactProgress: isAnciao
            ? kind === 'special'
              ? ORIN_STAFF_SLAM_IMPACT_PROGRESS
              : ORIN_BASIC_IMPACT_PROGRESS
            : kind === 'special'
              ? SPECIAL_IMPACT_PROGRESS
              : BASIC_IMPACT_PROGRESS,
        };
      }
      slamBurstFiredForAction = false;
      crossFadeTo(kind === 'special' ? 'special' : 'basic', true);
      return {
        impactProgress: isAnciao
          ? kind === 'special'
            ? ORIN_STAFF_SLAM_IMPACT_PROGRESS
            : ORIN_BASIC_IMPACT_PROGRESS
          : mixer
            ? kind === 'special'
              ? SPECIAL_IMPACT_PROGRESS
              : BASIC_IMPACT_PROGRESS
            : kind === 'special'
              ? 0.56
              : 0.78,
      };
    },
    playTaunt: (_timeScale) => {
      if (isDead) return;
      slamBurstFiredForAction = false;
      crossFadeTo('taunt', true);
    },
    playHit: (_timeScale) => {
      if (isDead) return;
      // Never interrupt an ongoing attack animation!
      if (currentKey === 'basic' || currentKey === 'special') return;
      crossFadeTo('hit', true);
    },
    playDying: (_timeScale) => {
      if (isDead) return;
      isDead = true;
      deathAge = 0;
      crossFadeTo('dying', true);
    },
    playIdle: () => {
      if (isDead) return;
      crossFadeTo('idle', false);
    },
    resetForRound: () => {
      isDead = false;
      slamBurstFiredForAction = false;
      lastFinishedKey = null;
      currentKey = 'idle';
      procActionAge = 0;
      deathAge = 0;
      // Restore uniform character scale, full visibility, and clear death fire dissolve on respawn!
      modelScene.visible = true;
      modelScene.scale.set(scale, scale, scale);
      if (orinUniforms) {
        orinUniforms.uDissolve.value = 0;
        orinUniforms.uDeathTime.value = 0;
        orinUniforms.uFireIntensity.value = 0;
      }
      for (const e of deathEmbers) {
        e.active = false;
        e.mesh.visible = false;
      }
      if (deathFireLight) deathFireLight.intensity = 0;
      if (mixer && actions.idle) {
        mixer.stopAllAction();
        actions.idle.reset().setEffectiveWeight(1).play();
        currentAction = actions.idle;
        mixer.update(0.001);
      }
    },
    isPlayingOneShot: () => currentKey !== 'idle' && currentKey !== 'dying',
    getCurrentActionKey: () => currentKey,
    getCurrentProgress: () => {
      if (!mixer) {
        return currentKey === 'idle' ? 1 : Math.min(1, procActionAge / Math.max(0.01, procActionDur));
      }
      if (!currentAction) return 1;
      const dur = currentAction.getClip().duration || 1;
      return Math.max(0, Math.min(1, currentAction.time / dur));
    },
    getLastFinishedSeq: () => finishedSeq,
    getLastFinishedKey: () => lastFinishedKey,
  };

  let outerOpacity = 1.0;
  let prevElapsed = -1;
  let crystalSmooth = 0.16;
  let lobbyTauntActive = false;
  let lobbyTauntBurstFired = false;

  const damp = THREE.MathUtils.damp;

  const setEnemyHiddenFactor = (opacity: number) => {
    outerOpacity = opacity;
    const vis = opacity > 0.02;
    root.visible = vis;
    if (!vis) return;
    ringMat.opacity = 0.9 * opacity;
    const shouldTrans = opacity < 0.995;
    for (const mat of heroMats) {
      if (mat.transparent !== shouldTrans) {
        mat.transparent = shouldTrans;
        mat.needsUpdate = true;
      }
      mat.opacity = opacity;
      mat.depthWrite = opacity > 0.78;
    }
  };

  const applyPose: VolumetricHero['applyPose'] = ({
    elapsed,
    slotIndex,
    tauntProgress,
    isBattle,
    animState,
    animProgress,
    hitFlash,
    hasShield,
    emberShield = 0,
    emberShieldMax = 600,
    baseYaw,
    facingYaw,
    battleSpeed = 1,
    hitStop = false,
  }) => {
    const isFirstFrame = prevElapsed < 0;
    const dt = isFirstFrame ? 0.016 : Math.min(0.05, Math.max(0.001, elapsed - prevElapsed));
    prevElapsed = elapsed;

    // Lobby tap/auto taunt trigger — ORIN_StaffSlam plays natively inside ORIN_parte1.glb!
    if (!isBattle) {
      if (tauntProgress !== null && !lobbyTauntActive) {
        lobbyTauntActive = true;
        lobbyTauntBurstFired = false;
        animator.playTaunt(1);
      } else if (tauntProgress === null && lobbyTauntActive) {
        lobbyTauntActive = false;
        lobbyTauntBurstFired = false;
      }
      if (
        isAnciao &&
        currentKey === 'taunt' &&
        !lobbyTauntBurstFired &&
        animator.getCurrentProgress() >= ORIN_STAFF_SLAM_IMPACT_PROGRESS
      ) {
        lobbyTauntBurstFired = true;
        triggerSlamBurst(16, 1.35);
      }
    } else {
      lobbyTauntActive = false;
      lobbyTauntBurstFired = false;
    }

    const stepDt = hitStop ? 0 : dt * (isBattle && !isDead ? battleSpeed : 1);

    if (mixer) {
      // Advance native AnimationMixer (pauses cleanly on critical hit freeze-frame!)
      mixer.update(stepDt);

      if (isDead || animState === 'dead') {
        deathAge += dt;
      }

      // Trigger crisp shockwave ring + amber spark shards on real ground impacts
      if (isAnciao) {
        if (currentKey === 'special' && !slamBurstFiredForAction) {
          if (animator.getCurrentProgress() >= ORIN_STAFF_SLAM_IMPACT_PROGRESS) {
            slamBurstFiredForAction = true;
            triggerSlamBurst(18, 1.45);
          }
        }
      } else if (currentKey === 'basic' && !slamBurstFiredForAction) {
        if (animator.getCurrentProgress() >= BASIC_IMPACT_PROGRESS) {
          slamBurstFiredForAction = true;
          triggerSlamBurst(10, 1.0);
        }
      } else if (currentKey === 'special' && !slamBurstFiredForAction) {
        if (animator.getCurrentProgress() >= SPECIAL_IMPACT_PROGRESS) {
          slamBurstFiredForAction = true;
          triggerSlamBurst(16, 1.4);
        }
      }
    } else if (isDead || animState === 'dead') {
      deathAge += dt;
    }

    // Orient toward target during attack and back to baseYaw on return
    const desiredYaw = facingYaw !== undefined ? facingYaw : baseYaw;
    if (isFirstFrame) {
      bodyPivot.rotation.y = desiredYaw;
    } else {
      let diff = desiredYaw - bodyPivot.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      bodyPivot.rotation.y += diff * (1 - Math.exp(-12 * dt));
    }

    bodyPivot.rotation.x = 0;
    bodyPivot.rotation.z = 0;
    bodyPivot.position.set(0, 0, 0);
    bodyPivot.scale.set(1, 1, 1);

    // Ancião Orin charging LeftHand orb (glows brightly before frame 24 = 0.80s, launches at 0.571!)
    if (isAnciao && orbGroup && orbCoreMat && orbHaloMat && orbLight && orinLeftHand) {
      const aliveVis = !isDead && animState !== 'dead';
      if (!aliveVis) {
        orbGroup.visible = false;
        orbLight.intensity = 0;
      } else {
        let orbScale = 0.55 + Math.sin(elapsed * 3.4 + slotIndex) * 0.08;
        let orbAlpha = 0.58;
        let lightInt = 0.85;
        if (currentKey === 'basic') {
          const p = animator.getCurrentProgress();
          if (p < ORIN_ORB_LAUNCH_PROGRESS) {
            const charge = p / ORIN_ORB_LAUNCH_PROGRESS;
            const pulse = 1 + Math.sin(elapsed * 26) * 0.12 * charge;
            orbScale = (0.48 + charge * 1.15) * pulse;
            orbAlpha = 0.72 + charge * 0.28;
            lightInt = 1.1 + charge * 3.4;
          } else {
            // Orb just left the hand at frame 24! Fade back in gently at end of clip
            const tail = (p - ORIN_ORB_LAUNCH_PROGRESS) / (1 - ORIN_ORB_LAUNCH_PROGRESS);
            orbScale = tail > 0.75 ? ((tail - 0.75) / 0.25) * 0.45 : 0.001;
            orbAlpha = tail > 0.75 ? ((tail - 0.75) / 0.25) * 0.5 : 0;
            lightInt = orbAlpha * 0.9;
          }
        } else if (currentKey === 'special' || currentKey === 'taunt') {
          orbScale = 0.42;
          orbAlpha = 0.45;
          lightInt = 0.7;
        }
        orbGroup.visible = orbAlpha > 0.02;
        if (orbGroup.visible) {
          root.updateMatrixWorld(true);
          orinLeftHand.getWorldPosition(_orbWorldTmp);
          root.worldToLocal(_orbWorldTmp);
          orbGroup.position.copy(_orbWorldTmp);
          orbGroup.scale.set(orbScale, orbScale, orbScale);
          orbCoreMat.opacity = Math.min(1, orbAlpha * 1.05 * outerOpacity);
          orbHaloMat.opacity = Math.min(0.85, orbAlpha * 0.62 * outerOpacity);
          orbLight.intensity = lightInt * outerOpacity;
        }
      }
    }

    // Ancião Orin ORIN_Death fiery bottom-to-top dematerialization + rising embers across all 3.0s
    if (isAnciao && orinUniforms) {
      const dyingNow = isDead || animState === 'dead';
      if (dyingNow) {
        const dp = Math.max(0, Math.min(1, deathAge / ORIN_DEATH_DURATION));
        orinUniforms.uDissolve.value = dp;
        orinUniforms.uDeathTime.value = deathAge;
        orinUniforms.uFireIntensity.value = dp < 0.92 ? 1 : (1 - dp) / 0.08;
        if (deathAge >= ORIN_DEATH_DURATION + 0.08) {
          modelScene.visible = false;
        }
        if (deathFireLight) {
          const flick = 0.78 + 0.22 * Math.sin(deathAge * 23);
          deathFireLight.position.y = 0.6 + dp * 1.4;
          deathFireLight.intensity = (dp < 0.85 ? 4.8 : (1 - dp) * 32) * flick * outerOpacity;
        }
        // Spawn & advance swirling fire/ember particles across entire 3.0s
        for (const e of deathEmbers) {
          if (!e.active && deathAge < ORIN_DEATH_DURATION - 0.12 && Math.random() < 0.35) {
            e.active = true;
            e.age = 0;
            e.life = 0.55 + Math.random() * 0.55;
            e.phase = Math.random() * Math.PI * 2;
            const ang = Math.random() * Math.PI * 2;
            e.baseRadius = 0.14 + Math.random() * 0.42;
            const frontY = 0.12 + dp * 1.9;
            e.mesh.position.set(
              Math.cos(ang) * e.baseRadius,
              Math.max(0.08, frontY + (Math.random() - 0.45) * 0.85),
              Math.sin(ang) * e.baseRadius,
            );
            e.vel.set(
              Math.cos(ang) * (0.18 + Math.random() * 0.25),
              1.1 + Math.random() * 1.45,
              Math.sin(ang) * (0.18 + Math.random() * 0.25),
            );
            const mat = e.mesh.material as THREE.MeshBasicMaterial;
            const r = Math.random();
            mat.color.setHex(r > 0.65 ? 0xffe46b : r > 0.28 ? 0xff7b1c : 0xff3b12);
            e.mesh.visible = true;
          }
          if (!e.active) continue;
          e.age += dt;
          if (e.age >= e.life) {
            e.active = false;
            e.mesh.visible = false;
            continue;
          }
          const k = e.age / e.life;
          e.mesh.position.addScaledVector(e.vel, dt);
          e.mesh.position.x += Math.sin(e.age * 9 + e.phase) * dt * 0.35;
          e.mesh.position.z += Math.cos(e.age * 8 + e.phase) * dt * 0.35;
          e.mesh.rotation.x += dt * 7;
          e.mesh.rotation.y += dt * 10;
          const es = (1 - k * 0.68) * (0.75 + Math.sin(k * Math.PI) * 0.65);
          e.mesh.scale.set(es, es * 1.6, es);
          (e.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.95 * outerOpacity;
        }
      } else {
        orinUniforms.uDissolve.value = 0;
        orinUniforms.uFireIntensity.value = 0;
        if (deathFireLight) deathFireLight.intensity = 0;
        for (const e of deathEmbers) {
          if (e.active) {
            e.age += dt;
            if (e.age >= e.life) {
              e.active = false;
              e.mesh.visible = false;
            }
          }
        }
      }
    }

    // Shield bubble & ground ring visibility
    shieldBubble.update(hasShield && !isDead, elapsed, slotIndex, outerOpacity);
    if (emberShieldRig) {
      emberShieldRig.update(
        isDead ? 0 : emberShield,
        emberShieldMax,
        elapsed,
        slotIndex,
        outerOpacity,
      );
    }
    ring.visible = animState !== 'dead' && !isDead;

    // Subtle internal amber crystal pulse (Orbela only)
    if (orbelaUniforms) {
      const crystalTarget =
        currentKey === 'special'
          ? 1.35
          : currentKey === 'basic'
            ? 0.95
            : currentKey === 'taunt'
              ? 0.82
              : 0.16 + (Math.sin(elapsed * 2.0 + slotIndex) * 0.5 + 0.5) * 0.2;
      crystalSmooth = damp(crystalSmooth, crystalTarget, 10, dt);
      orbelaUniforms.uCrystalGlow.value = isDead ? 0.04 : crystalSmooth;
    }

    // Combat red emissive hit flash across all hero materials
    const flash = Math.max(0, Math.min(1, hitFlash));
    for (const mat of heroMats) {
      mat.emissive.setHex(flash > 0.08 ? 0xff4433 : 0x000000);
      mat.emissiveIntensity = flash * 0.68;
    }

    // Step expanding floor shockwave ring
    if (shockAge < shockLife) {
      shockAge += dt;
      const k = Math.min(1, shockAge / shockLife);
      shockRing.scale.setScalar(0.75 + k * 2.35);
      shockMat.opacity = (1 - k) * 0.85 * outerOpacity;
      if (k >= 1) shockRing.visible = false;
    }

    // Step pooled 3D spark shards
    for (const s of sparkPool) {
      if (!s.active) continue;
      s.age += dt;
      if (s.age >= s.life) {
        s.active = false;
        s.mesh.visible = false;
        continue;
      }
      const k = s.age / s.life;
      s.vel.y -= 7.2 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.rotation.x += dt * 12;
      s.mesh.rotation.z += dt * 15;
      const sc = 1 - k * 0.65;
      s.mesh.scale.set(0.7 * sc, 2.0 * sc, 0.7 * sc);
      (s.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - k) * outerOpacity;
    }

    impactLightEnergy = damp(impactLightEnergy, 0, 14, dt);
    impactLight.intensity = impactLightEnergy;
  };

  const getOrbWorldPos = isAnciao && orinLeftHand
    ? (out: THREE.Vector3): boolean => {
        root.updateMatrixWorld(true);
        orinLeftHand.getWorldPosition(out);
        return true;
      }
    : undefined;

  const dispose = () => {
    if (mixer) {
      mixer.removeEventListener('finished', onMixerFinished);
      mixer.stopAllAction();
      mixer.uncacheRoot(modelScene);
    }
    for (const mat of heroMats) mat.dispose();
    orbCoreGeo?.dispose();
    orbCoreMat?.dispose();
    orbHaloGeo?.dispose();
    orbHaloMat?.dispose();
    deathEmberGeo?.dispose();
    deathEmberBaseMat?.dispose();
    for (const e of deathEmbers) {
      (e.mesh.material as THREE.Material).dispose();
    }
    ring.geometry.dispose();
    ringMat.dispose();
    shockRing.geometry.dispose();
    shockMat.dispose();
    shieldBubble.dispose();
    emberShieldRig?.dispose();
    sparkGeo.dispose();
    sparkMat.dispose();
    for (const s of sparkPool) {
      (s.mesh.material as THREE.Material).dispose();
    }
  };

  return {
    root,
    bodyPivot,
    ring,
    shieldDome,
    hasDeathClip: true,
    animator,
    getOrbWorldPos,
    resetToIdle: () => animator.resetForRound(),
    setEnemyHiddenFactor,
    applyPose,
    dispose,
  };
}
