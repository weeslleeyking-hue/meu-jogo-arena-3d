import * as THREE from 'three';
import type { ArenaDef } from '../types';
import {
  createArenaFloorTexture,
  createSaloonSignTexture,
  createWesternSkyTexture,
} from './textures';

export interface BuiltArena {
  group: THREE.Group;
  dispose: () => void;
  update: (elapsed: number, allyAdvantage: number) => void;
}

function makeStd(
  color: string | number,
  roughness = 0.78,
  metalness = 0.05,
  emissive?: string | number,
  emissiveIntensity = 0,
) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    emissive: emissive ? new THREE.Color(emissive) : new THREE.Color(0x000000),
    emissiveIntensity,
  });
}

function buildBleacherCrowd(
  parent: THREE.Group,
  x: number,
  z: number,
  rotY: number,
  shirtPalette: string[],
  woodColor: string,
  crowdList: Array<{ mesh: THREE.Object3D; baseY: number; phase: number; side: 'ally' | 'enemy' }>,
  side: 'ally' | 'enemy',
  isWestern: boolean,
): void {
  const stand = new THREE.Group();
  stand.position.set(x, 0, z);
  stand.rotation.y = rotY;
  parent.add(stand);

  const woodMat = makeStd(woodColor, 0.86, 0.04);
  const darkWood = makeStd('#4A301B', 0.9, 0.02);
  const hatColors = ['#6D4C30', '#C4A478', '#4A3728', '#8D6E63', '#D7B98E'];

  // Front wooden arena fence railing separating bleachers from sand
  const railTop = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.16, 0.18), darkWood);
  railTop.position.set(0, 1.02, 0.76);
  railTop.castShadow = true;
  stand.add(railTop);

  const railMid = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.12, 0.14), woodMat);
  railMid.position.set(0, 0.56, 0.76);
  stand.add(railMid);

  [-4.4, -2.2, 0, 2.2, 4.4].forEach((px) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.25, 0.22), darkWood);
    post.position.set(px, 0.62, 0.76);
    post.castShadow = true;
    stand.add(post);
  });

  // 3 stepped wooden bleacher rows
  for (let row = 0; row < 3; row++) {
    const bench = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.56, 1.38), woodMat);
    bench.position.set(0, 0.28 + row * 0.68, -row * 1.18);
    bench.castShadow = true;
    bench.receiveShadow = true;
    stand.add(bench);

    // Spectators per row
    for (let i = -3; i <= 3; i++) {
      const spec = new THREE.Group();
      const sy = 0.56 + row * 0.68;
      spec.position.set(i * 1.2 + (row % 2) * 0.18, sy, -row * 1.18);

      const shirt = shirtPalette[Math.abs(i * 3 + row) % shirtPalette.length];
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.34), makeStd(shirt, 0.78));
      torso.position.y = 0.28;
      torso.castShadow = true;
      spec.add(torso);

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 8, 8), makeStd('#E6C3A1', 0.72));
      head.position.y = 0.74;
      spec.add(head);

      // Cowboy hats for western spectators
      const hatMat = makeStd(
        isWestern ? hatColors[Math.abs(i + row * 2) % hatColors.length] : '#4A321F',
        0.82,
      );
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.31, 0.06, 10), hatMat);
      brim.position.y = 0.91;
      spec.add(brim);

      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.18, 8), hatMat);
      crown.position.y = 1.02;
      spec.add(crown);

      stand.add(spec);
      crowdList.push({
        mesh: spec,
        baseY: sy,
        phase: Math.random() * Math.PI * 2,
        side,
      });
    }
  }

  // Western terracotta/orange fabric canopy awnings over the bleachers!
  if (isWestern) {
    const awningColor = side === 'ally' ? '#D95D24' : '#8C3B24';
    const stripeColor = side === 'ally' ? '#E87A35' : '#B54B2A';
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(4.8, 0.08, 2.2),
      makeStd(awningColor, 0.88),
    );
    awning.position.set(side === 'ally' ? 1.8 : -1.8, 3.05, -1.65);
    awning.rotation.x = 0.26;
    awning.castShadow = true;
    stand.add(awning);

    // Secondary canopy section
    const awning2 = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 0.08, 2.2),
      makeStd(stripeColor, 0.88),
    );
    awning2.position.set(side === 'ally' ? -2.3 : 2.3, 3.05, -1.65);
    awning2.rotation.x = 0.26;
    awning2.castShadow = true;
    stand.add(awning2);

    // Canopy wooden support poles
    [-4.1, -0.4, 4.1].forEach((px) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 3.3, 6), darkWood);
      pole.position.set(px, 1.65, -2.5);
      stand.add(pole);
    });
  }
}

function buildElkSkullSign(x: number, z: number, rotY: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;

  const postMat = makeStd('#5C3B22', 0.9);
  const boneMat = makeStd('#F2E9D6', 0.58, 0.04);

  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 3.4, 8), postMat);
  post.position.y = 1.7;
  post.castShadow = true;
  g.add(post);

  const board = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.05, 0.18), makeStd('#7E5130', 0.84));
  board.position.set(0, 2.85, 0.12);
  board.castShadow = true;
  g.add(board);

  // Sculpted Longhorn / Elk Skull
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 10), boneMat);
  cranium.position.set(0, 2.98, 0.34);
  cranium.scale.set(0.92, 1.08, 0.82);
  g.add(cranium);

  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.38, 0.26), boneMat);
  snout.position.set(0, 2.66, 0.42);
  g.add(snout);

  // Eye sockets
  const eyeMat = makeStd('#2A1C12', 0.9);
  [-0.1, 0.1].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 6), eyeMat);
    eye.position.set(ex, 2.97, 0.55);
    g.add(eye);
  });

  // Sweeping wide longhorn antlers
  [-1, 1].forEach((dir) => {
    const baseHorn = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.95, 7), boneMat);
    baseHorn.position.set(dir * 0.52, 3.16, 0.3);
    baseHorn.rotation.z = dir * -1.18;
    g.add(baseHorn);

    const tipHorn = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.55, 7), boneMat);
    tipHorn.position.set(dir * 0.98, 3.42, 0.32);
    tipHorn.rotation.z = dir * -0.45;
    g.add(tipHorn);
  });

  return g;
}

function buildSaguaroCactus(x: number, z: number, scale = 1): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.scale.setScalar(scale);

  const cactusMat = makeStd('#5B7A3B', 0.86);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 3.2, 10), cactusMat);
  trunk.position.y = 1.6;
  trunk.castShadow = true;
  g.add(trunk);

  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), cactusMat);
  cap.position.y = 3.2;
  g.add(cap);

  // Left arm curving up
  const lOut = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.85, 8), cactusMat);
  lOut.position.set(-0.55, 1.85, 0);
  lOut.rotation.z = Math.PI * 0.48;
  lOut.castShadow = true;
  g.add(lOut);
  const lUp = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.21, 1.35, 8), cactusMat);
  lUp.position.set(-0.92, 2.45, 0);
  lUp.castShadow = true;
  g.add(lUp);
  const lCap = new THREE.Mesh(new THREE.SphereGeometry(0.19, 8, 6), cactusMat);
  lCap.position.set(-0.92, 3.12, 0);
  g.add(lCap);

  // Right arm curving up
  const rOut = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.72, 8), cactusMat);
  rOut.position.set(0.48, 1.45, 0);
  rOut.rotation.z = -Math.PI * 0.48;
  rOut.castShadow = true;
  g.add(rOut);
  const rUp = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 1.05, 8), cactusMat);
  rUp.position.set(0.78, 1.92, 0);
  rUp.castShadow = true;
  g.add(rUp);
  const rCap = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 6), cactusMat);
  rCap.position.set(0.78, 2.44, 0);
  g.add(rCap);

  return g;
}

function buildWoodenBarrel(x: number, y: number, z: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.3, 0.78, 10), makeStd('#7C4E27', 0.85));
  body.position.y = 0.39;
  body.castShadow = true;
  g.add(body);
  const ironMat = makeStd('#3E342C', 0.55, 0.5);
  [0.16, 0.62].forEach((hy) => {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.315, 0.025, 6, 12), ironMat);
    hoop.rotation.x = Math.PI / 2;
    hoop.position.y = hy;
    g.add(hoop);
  });
  return g;
}

function buildPottedCactus(x: number, y: number, z: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.34, 8), makeStd('#B65E39', 0.84));
  pot.position.y = 0.17;
  g.add(pot);
  const cactus = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.62, 8), makeStd('#5B7A3B', 0.85));
  cactus.position.y = 0.56;
  g.add(cactus);
  const top = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), makeStd('#5B7A3B', 0.85));
  top.position.y = 0.87;
  g.add(top);
  return g;
}

function buildHangingLantern(x: number, y: number, z: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.28), makeStd('#3B2A1E', 0.6, 0.4));
  g.add(frame);
  const glow = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 8, 8),
    makeStd('#FFD070', 0.2, 0.05, '#FF9E2C', 1.7),
  );
  g.add(glow);
  return g;
}

function buildStylizedTree(x: number, z: number, scale = 1, haunted = false): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.scale.setScalar(scale);

  const trunkMat = makeStd(haunted ? '#2A2524' : '#6A4426', 0.9);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.38, 2.1, 8), trunkMat);
  trunk.position.y = 1.05;
  trunk.castShadow = true;
  g.add(trunk);

  if (haunted) {
    [-1, 1].forEach((d) => {
      const br = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.16, 1.5, 6), trunkMat);
      br.position.set(d * 0.52, 2.2, 0);
      br.rotation.z = d * -0.75;
      g.add(br);
    });
    const lantern = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.2, 0),
      makeStd('#4EE1B8', 0.2, 0.1, '#4EE1B8', 1.2),
    );
    lantern.position.set(0.75, 1.85, 0.2);
    g.add(lantern);
  } else {
    const leafColors = ['#2E7D32', '#3F9B43', '#52B74E'];
    [
      [0, 2.65, 0, 1.28],
      [-0.55, 2.25, 0.35, 0.85],
      [0.52, 2.35, -0.3, 0.9],
    ].forEach(([lx, ly, lz, r], idx) => {
      const crown = new THREE.Mesh(
        new THREE.DodecahedronGeometry(r, 1),
        makeStd(leafColors[idx], 0.82),
      );
      crown.position.set(lx, ly, lz);
      crown.castShadow = true;
      g.add(crown);
    });
  }
  return g;
}

export function buildArenaScene(arena: ArenaDef, maxAnisotropy: number): BuiltArena {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const crowdList: Array<{ mesh: THREE.Object3D; baseY: number; phase: number; side: 'ally' | 'enemy' }> = [];
  let singleBackTumbleweed: THREE.Group | null = null;
  const wisps: Array<{ mesh: THREE.Mesh; baseX: number; baseY: number; baseZ: number; phase: number }> = [];

  // Extended outer ground so world never floats in a void
  const outerGround = new THREE.Mesh(
    new THREE.PlaneGeometry(120, 120),
    makeStd(arena.theme === 'western' ? '#CE9352' : arena.groundSecondary, 0.92, 0.02),
  );
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.y = -0.04;
  outerGround.receiveShadow = true;
  group.add(outerGround);

  // Main playable 3D arena floor with crisp procedural markings & double painted rings
  const floorTex = createArenaFloorTexture(arena, maxAnisotropy);
  disposables.push(floorTex);
  const arenaFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(15.2, 15.2),
    new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.86,
      metalness: 0.03,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  arenaFloor.rotation.x = -Math.PI / 2;
  arenaFloor.position.y = 0.01;
  arenaFloor.receiveShadow = true;
  group.add(arenaFloor);

  // Left & Right Bleachers (Arquibancadas) with cheering opposing crowds!
  const leftColors = ['#38BDF8', '#0284C7', '#E0F2FE', '#60A5FA', '#A7F3D0'];
  const rightColors = ['#F87171', '#DC2626', '#FEE2E2', '#FB923C', '#FDE68A'];
  const woodCol = arena.theme === 'haunted' ? '#332F2E' : '#855832';
  const isWestern = arena.theme === 'western';

  buildBleacherCrowd(group, -9.2, 0, Math.PI * 0.5, leftColors, woodCol, crowdList, 'ally', isWestern);
  buildBleacherCrowd(group, 9.2, 0, -Math.PI * 0.5, rightColors, woodCol, crowdList, 'enemy', isWestern);

  if (isWestern) {
    // --- ARENA 1: CÂNION DO FAROESTE (exact match to target screenshot!) ---

    // 1. Warm golden sunset canyon sky & mesa backdrop behind the Saloon
    const skyTex = createWesternSkyTexture();
    disposables.push(skyTex);
    const skyBackdrop = new THREE.Mesh(
      new THREE.PlaneGeometry(46, 18),
      new THREE.MeshBasicMaterial({ map: skyTex, fog: false }),
    );
    skyBackdrop.position.set(0, 7.6, -20.5);
    group.add(skyBackdrop);

    // Warm desert sandstone boulders flanking the far ridge
    const rockMat = makeStd('#B6623B', 0.92);
    const darkRockMat = makeStd('#8C4626', 0.94);
    [
      [-11.5, -13.5, 2.6, 2.1],
      [-7.2, -14.2, 1.9, 1.6],
      [7.4, -14.0, 2.1, 1.7],
      [11.8, -13.2, 2.8, 2.2],
      [-11.0, -7.2, 1.1, 0.8],
      [11.0, -7.0, 1.15, 0.85],
    ].forEach(([rx, rz, rw, rh], idx) => {
      const rock = new THREE.Mesh(
        new THREE.DodecahedronGeometry(rw * 0.55, 0),
        idx % 2 === 0 ? rockMat : darkRockMat,
      );
      rock.position.set(rx, rh * 0.45, rz);
      rock.scale.set(1.2, 0.85, 0.95);
      rock.castShadow = true;
      rock.receiveShadow = true;
      group.add(rock);
    });

    // 2. Grand Western SALOON ("SALOON · CÂNION DO FAROESTE") centered behind arena
    const saloon = new THREE.Group();
    saloon.position.set(0, 0, -10.8);
    group.add(saloon);

    const wallMat = makeStd('#8C542D', 0.88);
    const plankMat = makeStd('#734220', 0.9);
    const trimMat = makeStd('#4F2C14', 0.86);
    const roofMat = makeStd('#6B4022', 0.9);

    // Main wooden saloon hall
    const mainBox = new THREE.Mesh(new THREE.BoxGeometry(10.8, 4.1, 4.0), wallMat);
    mainBox.position.y = 2.05;
    mainBox.castShadow = true;
    mainBox.receiveShadow = true;
    saloon.add(mainBox);

    // Raised wooden porch deck & front stairs
    const porch = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.46, 2.4), plankMat);
    porch.position.set(0, 0.23, 2.75);
    porch.receiveShadow = true;
    saloon.add(porch);

    const step1 = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.22, 0.7), trimMat);
    step1.position.set(0, 0.11, 4.15);
    saloon.add(step1);

    // Sloped porch overhang roof
    const porchRoof = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.24, 2.8), roofMat);
    porchRoof.position.set(0, 3.35, 2.65);
    porchRoof.rotation.x = 0.22;
    porchRoof.castShadow = true;
    saloon.add(porchRoof);

    // Porch wooden support columns
    [-5.1, -1.9, 1.9, 5.1].forEach((px) => {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.1, 0.24), trimMat);
      col.position.set(px, 1.8, 3.65);
      col.castShadow = true;
      saloon.add(col);
    });

    // Porch railings on left/right sides
    [-3.5, 3.5].forEach((rx) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.12, 0.14), trimMat);
      rail.position.set(rx, 1.05, 3.65);
      saloon.add(rail);
    });

    // Upper stepped western facade + iconic "SALOON CÂNION DO FAROESTE" sign
    const upperWall = new THREE.Mesh(new THREE.BoxGeometry(11.2, 2.2, 0.6), wallMat);
    upperWall.position.set(0, 5.0, 1.75);
    upperWall.castShadow = true;
    saloon.add(upperWall);

    const crownTrim = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.65, 0.8), trimMat);
    crownTrim.position.set(0, 6.25, 1.82);
    saloon.add(crownTrim);

    const signTex = createSaloonSignTexture();
    disposables.push(signTex);
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 1.95, 0.22),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.72, metalness: 0.08 }),
    );
    signBoard.position.set(0, 5.0, 2.15);
    signBoard.castShadow = true;
    saloon.add(signBoard);

    // Decorative skull crest mounted above SALOON sign
    const crestBone = makeStd('#F2E9D6', 0.6);
    const cHead = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 8), crestBone);
    cHead.position.set(0, 6.25, 2.3);
    cHead.scale.set(0.95, 0.9, 0.75);
    saloon.add(cHead);
    [-1, 1].forEach((d) => {
      const h = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.68, 6), crestBone);
      h.position.set(d * 0.42, 6.38, 2.32);
      h.rotation.z = d * -1.1;
      saloon.add(h);
    });

    // Hanging festive pennant flags along upper wings
    const flagColors = ['#DC2626', '#2563EB', '#EAB308', '#16A34A'];
    [-4.6, -3.9, -3.2, 3.2, 3.9, 4.6].forEach((fx, idx) => {
      const flag = new THREE.Mesh(
        new THREE.ConeGeometry(0.22, 0.55, 3),
        makeStd(flagColors[idx % flagColors.length], 0.8),
      );
      flag.position.set(fx, 4.45, 2.18);
      flag.rotation.z = Math.PI;
      saloon.add(flag);
    });

    // Glowing hanging porch lanterns (upper & lower)
    [-5.0, -3.0, 3.0, 5.0].forEach((lx) => {
      saloon.add(buildHangingLantern(lx, 4.6, 2.35));
    });
    [-1.4, 1.4].forEach((lx) => {
      saloon.add(buildHangingLantern(lx, 2.85, 3.5));
    });

    // Warm glowing saloon windows & wooden swinging double doors
    const winGlowMat = makeStd('#FF9F2E', 0.25, 0.05, '#FF6B1A', 1.35);
    [-3.1, 3.1].forEach((wx) => {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.55, 0.16), trimMat);
      frame.position.set(wx, 1.9, 2.02);
      saloon.add(frame);

      const pane = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.25, 0.12), winGlowMat);
      pane.position.set(wx, 1.9, 2.06);
      saloon.add(pane);

      // Mullion crossbars
      const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.3, 0.15), trimMat);
      vBar.position.set(wx, 1.9, 2.08);
      saloon.add(vBar);
      const hBar = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.08, 0.15), trimMat);
      hBar.position.set(wx, 1.9, 2.08);
      saloon.add(hBar);
    });

    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.9, 2.25, 0.18), trimMat);
    doorFrame.position.set(0, 1.42, 2.02);
    saloon.add(doorFrame);
    [-0.4, 0.4].forEach((dx) => {
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.74, 1.75, 0.12), makeStd('#5A3418', 0.88));
      door.position.set(dx, 1.32, 2.1);
      saloon.add(door);
    });

    // Porch props: barrels & potted cacti matching screenshot
    saloon.add(buildWoodenBarrel(-4.1, 0.46, 2.9));
    saloon.add(buildWoodenBarrel(-3.3, 0.46, 2.75));
    saloon.add(buildPottedCactus(-4.7, 0.0, 4.15));
    saloon.add(buildPottedCactus(3.5, 0.0, 4.15));
    saloon.add(buildPottedCactus(4.3, 0.0, 4.05));

    // Small roof spectators peeking on top edges
    [-4.8, 4.8].forEach((sx, idx) => {
      const spec = new THREE.Group();
      const baseY = 6.12;
      spec.position.set(sx, baseY, 1.8);
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.46, 0.3),
        makeStd(idx === 0 ? '#38BDF8' : '#F87171', 0.78),
      );
      spec.add(body);
      saloon.add(spec);
      crowdList.push({
        mesh: spec,
        baseY,
        phase: idx * 2.1,
        side: idx === 0 ? 'ally' : 'enemy',
      });
    });

    // 3. Tall multi-arm saguaro cacti flanking left & right of the Saloon
    group.add(buildSaguaroCactus(-7.6, -8.8, 1.25));
    group.add(buildSaguaroCactus(7.5, -8.4, 1.32));

    // 4. Two symmetrical wooden longhorn skull signposts flanking the front edges of bleachers
    group.add(buildElkSkullSign(-6.6, -5.2, 0.38));
    group.add(buildElkSkullSign(6.6, -5.2, -0.38));

    // 5. SINGLE natural rolling tumbleweed strictly confined to the open gap in front of the Saloon!
    // Never crosses or clips into either bleacher (x strictly inside [-4.8, 4.8], z = -6.75).
    const twGroup = new THREE.Group();
    const twMat1 = new THREE.MeshStandardMaterial({
      color: '#8D673A',
      roughness: 0.96,
      wireframe: true,
    });
    const twMat2 = new THREE.MeshStandardMaterial({
      color: '#B58952',
      roughness: 0.95,
      wireframe: true,
    });
    const outerTwig = new THREE.Mesh(new THREE.IcosahedronGeometry(0.58, 1), twMat1);
    const innerTwig = new THREE.Mesh(new THREE.DodecahedronGeometry(0.4, 1), twMat2);
    innerTwig.rotation.set(0.6, 0.9, 0.3);
    twGroup.add(outerTwig, innerTwig);
    twGroup.position.set(2.2, 0.62, -6.75);
    twGroup.castShadow = true;
    group.add(twGroup);
    singleBackTumbleweed = twGroup;
  } else if (arena.theme === 'forest') {
    [
      [-8.5, -8.5, 1.15],
      [-5.2, -10.5, 1.3],
      [0, -11.2, 1.4],
      [5.4, -10.4, 1.2],
      [8.8, -8.2, 1.1],
      [-11.5, -5.2, 1.15],
      [11.5, -4.8, 1.25],
      [-11.8, 5.5, 1.05],
      [11.8, 5.8, 1.1],
    ].forEach(([tx, tz, sc]) => {
      group.add(buildStylizedTree(tx, tz, sc, false));
    });
    const rockMat = makeStd('#7B848C', 0.88);
    [
      [-7.2, -6.5],
      [7.2, -6.4],
      [-7.1, 6.2],
      [7.1, 6.2],
    ].forEach(([rx, rz]) => {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.85, 0), rockMat);
      rock.position.set(rx, 0.45, rz);
      rock.castShadow = true;
      group.add(rock);
    });
  } else if (arena.theme === 'haunted') {
    [
      [-7.8, -8.5, 1.25],
      [-4.2, -10.8, 1.35],
      [4.5, -10.5, 1.3],
      [8.1, -8.2, 1.2],
      [-11.2, -4.6, 1.25],
      [11.2, -4.8, 1.2],
    ].forEach(([tx, tz, sc]) => {
      group.add(buildStylizedTree(tx, tz, sc, true));
    });
    const wispMat = makeStd('#66FFE0', 0.2, 0.1, '#4EE1B8', 1.4);
    for (let i = 0; i < 8; i++) {
      const wisp = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), wispMat);
      const bx = -7 + (i / 7) * 14;
      const bz = -6 + (i % 3) * 4;
      wisp.position.set(bx, 1.8, bz);
      group.add(wisp);
      wisps.push({ mesh: wisp, baseX: bx, baseY: 1.7 + (i % 2) * 0.6, baseZ: bz, phase: i * 1.1 });
    }
  } else {
    const pillarMat = makeStd(arena.accentColor, 0.35, 0.45, arena.accentColor, 0.22);
    [
      [-7.6, -7.8],
      [-3.5, -10.2],
      [3.5, -10.2],
      [7.6, -7.8],
      [-7.6, 7.6],
      [7.6, 7.6],
    ].forEach(([px, pz], idx) => {
      const h = 3.2 + (idx % 2) * 1.2;
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.62, h, 6), pillarMat);
      p.position.set(px, h / 2, pz);
      p.castShadow = true;
      group.add(p);
    });
  }

  return {
    group,
    update(elapsed: number, allyAdvantage: number) {
      const allyExcite = 1 + Math.max(0, allyAdvantage) * 2.1;
      const enemyExcite = 1 + Math.max(0, -allyAdvantage) * 2.1;

      for (const s of crowdList) {
        const excite = s.side === 'ally' ? allyExcite : enemyExcite;
        const hop = Math.abs(Math.sin(elapsed * (3.1 * excite) + s.phase)) * (0.12 * excite);
        s.mesh.position.y = s.baseY + hop;
      }

      // Single graceful tumbleweed strictly inside open back gap [-4.8, 4.8] in front of the Saloon!
      if (singleBackTumbleweed) {
        const span = 9.6; // -4.8 .. +4.8 (never touches bleachers or skull signs!)
        const rawX = ((elapsed * 0.95) % span) - span / 2;
        const edgeDist = Math.min(rawX - -span / 2, span / 2 - rawX);
        const fadeScale = Math.max(0.01, Math.min(1, edgeDist / 1.15));
        singleBackTumbleweed.position.x = rawX;
        singleBackTumbleweed.position.z = -6.75 + Math.sin(elapsed * 1.1) * 0.22;
        singleBackTumbleweed.position.y = 0.56 * fadeScale + Math.abs(Math.sin(elapsed * 3.8)) * 0.16;
        singleBackTumbleweed.scale.setScalar(fadeScale);
        singleBackTumbleweed.rotation.z = -elapsed * 1.7;
        singleBackTumbleweed.rotation.x = Math.sin(elapsed * 0.9) * 0.35;
      }

      for (const w of wisps) {
        w.mesh.position.y = w.baseY + Math.sin(elapsed * 1.8 + w.phase) * 0.45;
        w.mesh.position.x = w.baseX + Math.cos(elapsed * 1.1 + w.phase) * 0.5;
      }
    },
    dispose() {
      disposables.forEach((d) => d.dispose());
      group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
          else m.material.dispose();
        }
      });
    },
  };
}
