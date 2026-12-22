// Clean transparent 3D Arena 1 effect & grounding layer designed to sit seamlessly on top of the
// full-bleed photorealistic CGI Arena 1 artwork:
// - Invisible real shadow-catcher plane so every hero casts a grounded shadow onto the real painted sand
// - Zero floating square particles
// - Two small 3D rolling tumbleweeds strictly inside the open sandy corridor (never over bleachers!),
//   fading softly in and out at the open ends (60-second cycle)

import * as THREE from 'three';

export interface Arena1WorldHandles {
  root: THREE.Group;
  weed1: THREE.Group;
  weed2: THREE.Group;
  update: (elapsed: number, skyFlash: number, orbitFactor: number) => void;
  dispose: () => void;
}

interface TumbleweedRig {
  group: THREE.Group;
  mat: THREE.MeshStandardMaterial;
}

function buildTumbleweed3D(tex: THREE.Texture | null, radius: number): TumbleweedRig {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    color: tex ? 0xffffff : 0xb5894f,
    alphaTest: tex ? 0.35 : 0,
    transparent: true,
    opacity: 0,
    roughness: 0.92,
    side: THREE.DoubleSide,
  });
  if (tex) {
    for (let i = 0; i < 3; i++) {
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), mat);
      plane.rotation.y = (i * Math.PI) / 3;
      plane.castShadow = true;
      group.add(plane);
    }
    const cross = new THREE.Mesh(new THREE.PlaneGeometry(radius * 1.9, radius * 1.9), mat);
    cross.rotation.x = Math.PI / 2;
    group.add(cross);
  } else {
    const ball = new THREE.Mesh(new THREE.DodecahedronGeometry(radius, 0), mat);
    ball.castShadow = true;
    group.add(ball);
  }
  group.visible = false;
  return { group, mat };
}

export function buildArena1World(tumbleweedTex: THREE.Texture | null): Arena1WorldHandles {
  const root = new THREE.Group();

  // Invisible shadow-catcher plane so heroes & tumbleweeds cast real shadows straight onto the CGI sand!
  const shadowGeo = new THREE.PlaneGeometry(26, 26);
  const shadowMat = new THREE.ShadowMaterial({ opacity: 0.38 });
  const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.receiveShadow = true;
  root.add(shadowPlane);

  // Two small rolling 3D tumbleweeds restricted strictly to the open sandy corridor between fences
  const rig1 = buildTumbleweed3D(tumbleweedTex, 0.34);
  root.add(rig1.group);

  const rig2 = buildTumbleweed3D(tumbleweedTex, 0.26);
  root.add(rig2.group);

  const WEED_CYCLE = 60.0;
  // Open sandy ground span between the left and right wooden fences (zero overlap with bleachers!)
  const HALF_SPAN_LOBBY = 4.2;
  const HALF_SPAN_BATTLE = 4.4;

  const updateWeed = (
    rig: TumbleweedRig,
    elapsed: number,
    startOffset: number,
    rollDur: number,
    radius: number,
    laneZ: number,
    isLobbySide: boolean,
  ) => {
    const t = (elapsed - startOffset + WEED_CYCLE * 10) % WEED_CYCLE;
    if (t >= 0 && t <= rollDur) {
      const p = t / rollDur;
      const halfSpan = isLobbySide ? HALF_SPAN_LOBBY : HALF_SPAN_BATTLE;
      // Smooth fade in/out at open ends so it appears and disappears organically on the sand
      const edgeFade = Math.min(1, p / 0.16, (1 - p) / 0.16);
      const opacity = Math.max(0, Math.min(1, edgeFade));

      rig.group.visible = opacity > 0.02;
      rig.mat.opacity = opacity;
      rig.group.position.z = isLobbySide ? laneZ : -laneZ;
      rig.group.position.x = isLobbySide
        ? halfSpan - p * (halfSpan * 2)
        : -halfSpan + p * (halfSpan * 2);
      rig.group.position.y = radius + Math.abs(Math.sin(p * Math.PI * 8)) * 0.16;
      rig.group.rotation.z = isLobbySide ? p * Math.PI * 8 : -p * Math.PI * 8;
      rig.group.rotation.y = p * 2.0;
    } else {
      rig.group.visible = false;
      rig.mat.opacity = 0;
    }
  };

  const update = (elapsed: number, _skyFlash: number, orbitFactor: number) => {
    const isLobbySide = orbitFactor >= 0.5;
    // Far-back sandy corridor lanes (away from side bleachers and clear of fighters)
    updateWeed(rig1, elapsed, 2.5, 11.0, 0.34, 6.2, isLobbySide);
    updateWeed(rig2, elapsed, 6.5, 10.5, 0.26, 5.5, isLobbySide);
  };

  const dispose = () => {
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        for (const mat of mats) mat?.dispose();
      }
    });
  };

  return { root, weed1: rig1.group, weed2: rig2.group, update, dispose };
}
