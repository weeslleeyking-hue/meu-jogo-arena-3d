import * as THREE from 'three';
import type { CardDef } from '../types';
import { getAmberCrystalTexture, getCrackedStoneTextures } from './textures';

// Shared helper for crisp grounded composite 3D unit models (3-12 parts each, bottom-center pivot y=0)
function makeMat(
  color: string | number,
  roughness = 0.65,
  metalness = 0.08,
  emissive?: string | number,
  emissiveIntensity = 0,
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    emissive: emissive ? new THREE.Color(emissive) : new THREE.Color(0x000000),
    emissiveIntensity,
  });
}

function addMesh(
  parent: THREE.Group,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

export function buildUnitModel(card: CardDef, team: 'ally' | 'enemy'): THREE.Group {
  const root = new THREE.Group();
  const bodyMat = makeMat(card.primaryColor, 0.62, 0.12);
  const accentMat = makeMat(card.accentColor, 0.32, 0.55, card.accentColor, 0.18);
  const darkMat = makeMat('#242933', 0.85, 0.1);
  const eyeMat = makeMat('#FFF6D1', 0.2, 0.1, '#FFE08A', 0.85);
  const skinMat = makeMat('#E6C3A1', 0.72, 0.02);

  // Subtle team base pedestal ring (flush on floor y=0.04)
  const ringColor = team === 'ally' ? '#38BDF8' : '#F87171';
  const baseRing = new THREE.Mesh(
    new THREE.RingGeometry(0.62, 0.82, 24),
    new THREE.MeshBasicMaterial({
      color: ringColor,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  baseRing.rotation.x = -Math.PI / 2;
  baseRing.position.y = 0.04;
  root.add(baseRing);

  const model = new THREE.Group();
  root.add(model);

  switch (card.archetype) {
    case 'mole': {
      // Topeira Perfuradora: plump body, miner helmet, iron digging claws, glowing headlamp
      addMesh(model, new THREE.SphereGeometry(0.55, 16, 14), bodyMat, 0, 0.52, 0).scale.set(1, 0.9, 1.15);
      addMesh(model, new THREE.ConeGeometry(0.28, 0.42, 10), skinMat, 0, 0.56, 0.58, Math.PI * 0.5);
      addMesh(model, new THREE.SphereGeometry(0.09, 10, 10), makeMat('#F28B82', 0.4), 0, 0.56, 0.8);
      // Helmet + glowing headlamp
      addMesh(model, new THREE.SphereGeometry(0.42, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), accentMat, 0, 0.82, 0.05);
      addMesh(model, new THREE.CylinderGeometry(0.11, 0.11, 0.1, 12), eyeMat, 0, 1.0, 0.36, Math.PI * 0.5);
      // Heavy iron digging claws
      [-0.52, 0.52].forEach((side) => {
        addMesh(model, new THREE.BoxGeometry(0.28, 0.16, 0.46), makeMat('#94A3B8', 0.28, 0.85), side, 0.32, 0.38);
      });
      break;
    }

    case 'griffin': {
      // Grifo Real: lion body, eagle crest, feathered wings, golden beak, tail
      addMesh(model, new THREE.BoxGeometry(0.68, 0.54, 1.05), bodyMat, 0, 0.72, -0.05);
      addMesh(model, new THREE.SphereGeometry(0.36, 14, 12), makeMat('#F3EFE6', 0.55), 0, 1.15, 0.38);
      addMesh(model, new THREE.ConeGeometry(0.14, 0.32, 8), makeMat('#FBBF24', 0.3, 0.7), 0, 1.12, 0.78, Math.PI * 0.52);
      // Wings
      [-0.68, 0.68].forEach((side) => {
        const w = addMesh(
          model,
          new THREE.BoxGeometry(0.95, 0.12, 0.64),
          accentMat,
          side,
          1.08,
          -0.05,
          0.1,
          side > 0 ? -0.3 : 0.3,
          side > 0 ? 0.38 : -0.38,
        );
        w.name = 'wing';
      });
      // Legs
      [
        [-0.24, -0.32],
        [0.24, -0.32],
        [-0.24, 0.28],
        [0.24, 0.28],
      ].forEach(([lx, lz]) => {
        addMesh(model, new THREE.CylinderGeometry(0.09, 0.08, 0.52, 8), bodyMat, lx, 0.26, lz);
      });
      addMesh(model, new THREE.CylinderGeometry(0.05, 0.07, 0.58, 8), accentMat, 0, 0.74, -0.68, -0.9);
      break;
    }

    case 'dragon': {
      // Dragão de Brasa: wide winged dragon, horned head, glowing ember belly, spiky tail
      addMesh(model, new THREE.BoxGeometry(0.76, 0.62, 1.18), bodyMat, 0, 0.85, -0.1);
      addMesh(model, new THREE.BoxGeometry(0.56, 0.32, 0.9), accentMat, 0, 0.62, -0.05);
      // Neck + Head + Horns
      addMesh(model, new THREE.CylinderGeometry(0.24, 0.3, 0.62, 10), bodyMat, 0, 1.28, 0.36, 0.45);
      addMesh(model, new THREE.BoxGeometry(0.46, 0.36, 0.62), bodyMat, 0, 1.54, 0.66);
      [-0.18, 0.18].forEach((s) => {
        addMesh(model, new THREE.ConeGeometry(0.08, 0.38, 6), makeMat('#FBBF24', 0.35, 0.6), s, 1.82, 0.46, -0.65);
        addMesh(model, new THREE.SphereGeometry(0.06, 8, 8), eyeMat, s * 0.9, 1.58, 0.95);
      });
      // Sprawling bat wings
      [-0.92, 0.92].forEach((side) => {
        addMesh(
          model,
          new THREE.BoxGeometry(1.18, 0.1, 0.84),
          bodyMat,
          side,
          1.34,
          -0.06,
          0.18,
          side > 0 ? -0.25 : 0.25,
          side > 0 ? 0.45 : -0.45,
        );
      });
      // Tail
      addMesh(model, new THREE.ConeGeometry(0.18, 0.9, 8), bodyMat, 0, 0.72, -0.95, -1.35);
      // Legs
      [
        [-0.3, -0.35],
        [0.3, -0.35],
        [-0.3, 0.25],
        [0.3, 0.25],
      ].forEach(([lx, lz]) => {
        addMesh(model, new THREE.CylinderGeometry(0.12, 0.1, 0.54, 8), darkMat, lx, 0.27, lz);
      });
      break;
    }

    case 'grasshopper': {
      // Gafanhoto Guerreiro: tall green chitin warrior holding GOLDEN MUSICAL INSTRUMENT!
      addMesh(model, new THREE.CapsuleGeometry(0.28, 0.68, 8, 12), bodyMat, 0, 0.72, 0, 0.15);
      addMesh(model, new THREE.SphereGeometry(0.28, 12, 12), bodyMat, 0, 1.32, 0.14);
      // Antennae
      [-0.14, 0.14].forEach((s) => {
        addMesh(model, new THREE.CylinderGeometry(0.025, 0.025, 0.65, 6), accentMat, s, 1.66, 0.24, 0.4, 0, s > 0 ? -0.35 : 0.35);
        addMesh(model, new THREE.SphereGeometry(0.07, 8, 8), eyeMat, s * 1.3, 1.35, 0.34);
      });
      // Folded warrior blade legs
      [-0.38, 0.38].forEach((s) => {
        addMesh(model, new THREE.BoxGeometry(0.12, 0.66, 0.18), makeMat('#2B6E2B', 0.5, 0.2), s, 0.46, -0.22, 0.35);
        addMesh(model, new THREE.BoxGeometry(0.1, 0.58, 0.14), bodyMat, s * 1.15, 0.32, 0.08, -0.3);
      });
      // Golden Lute / Instrument held diagonally!
      const inst = new THREE.Group();
      inst.position.set(0.32, 0.88, 0.42);
      inst.rotation.set(0.2, 0.25, -0.55);
      addMesh(inst, new THREE.SphereGeometry(0.26, 12, 10), accentMat, 0, 0, 0).scale.set(1, 0.5, 1.2);
      addMesh(inst, new THREE.BoxGeometry(0.08, 0.75, 0.08), makeMat('#78350F', 0.55), 0, 0.42, 0);
      model.add(inst);
      break;
    }

    case 'scorpion': {
      // Escorpião Peçonhento: segmented body, dual pincers, arched glowing poison stinger tail
      addMesh(model, new THREE.BoxGeometry(0.62, 0.34, 0.92), bodyMat, 0, 0.34, 0);
      // Dual pincers
      [-0.44, 0.44].forEach((s) => {
        addMesh(model, new THREE.BoxGeometry(0.2, 0.16, 0.56), bodyMat, s, 0.38, 0.54, 0, s > 0 ? -0.3 : 0.3);
        addMesh(model, new THREE.SphereGeometry(0.19, 10, 10), accentMat, s * 1.05, 0.38, 0.86);
      });
      // Arched poison tail
      addMesh(model, new THREE.BoxGeometry(0.22, 0.5, 0.22), bodyMat, 0, 0.64, -0.45, 0.35);
      addMesh(model, new THREE.BoxGeometry(0.18, 0.5, 0.18), bodyMat, 0, 1.04, -0.32, 0.95);
      addMesh(model, new THREE.ConeGeometry(0.15, 0.42, 8), accentMat, 0, 1.18, 0.06, Math.PI * 0.68);
      break;
    }

    case 'ghost':
    case 'soul': {
      // Fantasma do Pântano / Alma da Floresta: layered floating spectral cloak + lantern wisps
      addMesh(model, new THREE.ConeGeometry(0.54, 1.38, 12), bodyMat, 0, 0.82, 0);
      addMesh(model, new THREE.SphereGeometry(0.34, 12, 12), bodyMat, 0, 1.38, 0.05);
      [-0.12, 0.12].forEach((s) => {
        addMesh(model, new THREE.SphereGeometry(0.065, 8, 8), accentMat, s, 1.42, 0.32);
      });
      // Orbiting spirit wisps
      [-0.58, 0.58].forEach((s) => {
        addMesh(model, new THREE.OctahedronGeometry(0.15, 0), accentMat, s, 1.05, 0.25);
      });
      addMesh(model, new THREE.TorusGeometry(0.45, 0.04, 8, 24), accentMat, 0, 0.32, 0, Math.PI * 0.5);
      break;
    }

    case 'phoenix':
    case 'seraph': {
      // Fênix Solar / Serafim Ancestral: radiant wide wings + halo ring
      addMesh(model, new THREE.CapsuleGeometry(0.3, 0.72, 8, 12), bodyMat, 0, 0.86, 0);
      addMesh(model, new THREE.SphereGeometry(0.28, 12, 12), skinMat, 0, 1.46, 0.06);
      addMesh(model, new THREE.TorusGeometry(0.3, 0.045, 8, 24), accentMat, 0, 1.88, -0.04, Math.PI * 0.5);
      [-0.86, 0.86].forEach((s) => {
        addMesh(
          model,
          new THREE.BoxGeometry(1.12, 0.12, 0.56),
          accentMat,
          s,
          1.22,
          -0.14,
          0.12,
          s > 0 ? -0.35 : 0.35,
          s > 0 ? 0.5 : -0.5,
        );
      });
      addMesh(model, new THREE.CylinderGeometry(0.04, 0.06, 1.35, 8), accentMat, 0.44, 0.96, 0.36, 0.25);
      break;
    }

    case 'bear':
    case 'boar': {
      // Urso Guardião / Javali Trovão: broad tank silhouette
      addMesh(model, new THREE.BoxGeometry(0.86, 0.76, 0.98), bodyMat, 0, 0.68, 0);
      addMesh(model, new THREE.SphereGeometry(0.42, 12, 12), bodyMat, 0, 1.06, 0.42);
      [-0.24, 0.24].forEach((s) => {
        addMesh(model, new THREE.SphereGeometry(0.14, 10, 10), bodyMat, s, 1.36, 0.34);
        if (card.archetype === 'boar') {
          addMesh(model, new THREE.ConeGeometry(0.07, 0.38, 6), accentMat, s * 1.15, 0.96, 0.78, 0.7);
        }
      });
      addMesh(model, new THREE.BoxGeometry(0.92, 0.18, 0.62), accentMat, 0, 1.1, 0);
      [
        [-0.3, -0.3],
        [0.3, -0.3],
        [-0.3, 0.3],
        [0.3, 0.3],
      ].forEach(([lx, lz]) => {
        addMesh(model, new THREE.CylinderGeometry(0.14, 0.13, 0.42, 8), darkMat, lx, 0.21, lz);
      });
      break;
    }

    case 'frog': {
      // Sapo Alquímico: wide crouched frog + glowing lime poison throat sac
      addMesh(model, new THREE.SphereGeometry(0.54, 14, 12), bodyMat, 0, 0.45, 0).scale.set(1.15, 0.78, 1.05);
      addMesh(model, new THREE.SphereGeometry(0.32, 12, 10), accentMat, 0, 0.48, 0.42);
      [-0.26, 0.26].forEach((s) => {
        addMesh(model, new THREE.SphereGeometry(0.15, 10, 10), eyeMat, s, 0.84, 0.24);
        addMesh(model, new THREE.BoxGeometry(0.24, 0.16, 0.5), bodyMat, s * 1.85, 0.18, -0.1);
      });
      break;
    }

    case 'owl': {
      // Coruja Druida: plump feathered robe + emerald druid staff
      addMesh(model, new THREE.CapsuleGeometry(0.4, 0.58, 8, 12), bodyMat, 0, 0.72, 0);
      addMesh(model, new THREE.SphereGeometry(0.34, 12, 12), makeMat('#EFE9DC', 0.68), 0, 1.24, 0.08);
      addMesh(model, new THREE.ConeGeometry(0.09, 0.22, 6), makeMat('#F59E0B', 0.45), 0, 1.22, 0.42, Math.PI * 0.5);
      [-0.22, 0.22].forEach((s) => {
        addMesh(model, new THREE.ConeGeometry(0.09, 0.22, 6), bodyMat, s, 1.54, 0.02);
        addMesh(model, new THREE.SphereGeometry(0.07, 8, 8), accentMat, s * 0.6, 1.28, 0.34);
      });
      addMesh(model, new THREE.CylinderGeometry(0.04, 0.05, 1.4, 8), makeMat('#6B4423', 0.7), 0.48, 0.78, 0.24);
      addMesh(model, new THREE.OctahedronGeometry(0.16, 0), accentMat, 0.48, 1.52, 0.24);
      break;
    }

    case 'mantis': {
      // Louva-a-Deus Lâmina: sleek stance + gleaming scythe arms
      addMesh(model, new THREE.CapsuleGeometry(0.22, 0.72, 8, 10), bodyMat, 0, 0.74, -0.05, 0.25);
      addMesh(model, new THREE.ConeGeometry(0.24, 0.36, 6), bodyMat, 0, 1.38, 0.16, Math.PI);
      [-0.36, 0.36].forEach((s) => {
        addMesh(model, new THREE.BoxGeometry(0.1, 0.72, 0.22), accentMat, s, 1.02, 0.38, -0.45, 0, s > 0 ? -0.35 : 0.35);
      });
      [-0.22, 0.22].forEach((s) => {
        addMesh(model, new THREE.CylinderGeometry(0.04, 0.04, 0.52, 6), darkMat, s, 0.26, -0.1);
      });
      break;
    }

    case 'amber_golem': {
      // Colosso de Âmbar — sculpted directly from user turnaround (FRONT / SIDE / BACK / TOP)
      const { map: stoneMap, bump: stoneBump } = getCrackedStoneTextures();
      const amberTex = getAmberCrystalTexture();

      const stoneMat = new THREE.MeshStandardMaterial({
        map: stoneMap,
        bumpMap: stoneBump,
        bumpScale: 0.08,
        roughness: 0.92,
        metalness: 0.04,
      });

      const bronzeMat = new THREE.MeshStandardMaterial({
        color: '#B68A4A',
        roughness: 0.36,
        metalness: 0.78,
      });

      const crystalMat = new THREE.MeshStandardMaterial({
        map: amberTex,
        emissiveMap: amberTex,
        emissive: new THREE.Color('#FF9D1A'),
        emissiveIntensity: 0.95,
        roughness: 0.18,
        metalness: 0.12,
      });

      const redStrapMat = new THREE.MeshStandardMaterial({
        color: '#A12622',
        roughness: 0.85,
        metalness: 0.05,
      });

      const cyanGemMat = new THREE.MeshStandardMaterial({
        color: '#38BDF8',
        emissive: new THREE.Color('#0EA5E9'),
        emissiveIntensity: 1.05,
        roughness: 0.15,
        metalness: 0.25,
      });

      // 1. Squat round mossy boulder torso
      const torso = addMesh(model, new THREE.SphereGeometry(0.68, 22, 18), stoneMat, 0, 0.86, 0);
      torso.scale.set(1.06, 0.94, 0.96);

      // Subtle boulder shoulder humps
      [-0.56, 0.56].forEach((s) => {
        const sh = addMesh(model, new THREE.DodecahedronGeometry(0.38, 1), stoneMat, s, 1.06, -0.02);
        sh.scale.set(1.05, 0.85, 0.95);
        // Bronze shoulder trim band
        const shTrim = addMesh(model, new THREE.TorusGeometry(0.31, 0.042, 8, 16), bronzeMat, s * 1.02, 0.98, 0, Math.PI * 0.5, s > 0 ? -0.32 : 0.32);
        shTrim.scale.set(1.0, 0.9, 1.0);
      });

      // 2. Sculpted antique bronze/gold collar wrapping the amber dome
      const collar = addMesh(model, new THREE.TorusGeometry(0.49, 0.095, 12, 28), bronzeMat, 0, 1.38, 0.02, Math.PI * 0.5);
      collar.scale.set(1.06, 1.0, 1.08);
      const collarLip = addMesh(model, new THREE.CylinderGeometry(0.54, 0.6, 0.16, 20), bronzeMat, 0, 1.31, 0.02);
      collarLip.scale.set(1.04, 1, 1.02);

      // Ornate front V-shaped chest medallion (visible in FRONT view)
      const chestPlate = addMesh(model, new THREE.OctahedronGeometry(0.18, 0), bronzeMat, 0, 1.12, 0.64);
      chestPlate.scale.set(1.1, 1.45, 0.45);
      addMesh(model, new THREE.BoxGeometry(0.08, 0.42, 0.12), bronzeMat, 0, 0.95, 0.64);

      // Ornate rear bronze collar point (visible in BACK view)
      const backCrest = addMesh(model, new THREE.OctahedronGeometry(0.15, 0), bronzeMat, 0, 1.24, -0.58);
      backCrest.scale.set(1.2, 0.9, 0.42);

      // 3. Glowing faceted Amber-Orange Crystal Egg/Dome Head (signature TOP view!)
      const crystalPoints = [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.44, 0.0),
        new THREE.Vector2(0.45, 0.2),
        new THREE.Vector2(0.39, 0.44),
        new THREE.Vector2(0.24, 0.66),
        new THREE.Vector2(0.09, 0.78),
        new THREE.Vector2(0.0, 0.81),
      ];
      const crystalGeo = new THREE.LatheGeometry(crystalPoints, 18);
      addMesh(model, crystalGeo, crystalMat, 0, 1.34, 0.02);

      // 4. Lower bronze belt trim + glowing Cyan/Blue Diamond Gem
      const belt = addMesh(model, new THREE.TorusGeometry(0.48, 0.04, 8, 22), bronzeMat, 0, 0.48, 0.02, Math.PI * 0.48);
      belt.scale.set(1.06, 0.96, 1);
      const gem = addMesh(model, new THREE.OctahedronGeometry(0.125, 0), cyanGemMat, 0, 0.52, 0.58);
      gem.scale.set(0.95, 1.25, 0.5);

      // 5. Massive boulder arms, bronze bracers, crimson strap (right arm), chunky fists
      [-1, 1].forEach((dir) => {
        const arm = new THREE.Group();
        arm.position.set(dir * 0.72, 0.9, 0.08);
        arm.rotation.z = dir * 0.14;
        model.add(arm);

        // Upper stone arm
        const upper = addMesh(arm, new THREE.SphereGeometry(0.26, 12, 10), stoneMat, dir * 0.06, -0.18, 0);
        upper.scale.set(0.95, 1.25, 0.95);

        // Thick stone forearm angled slightly forward
        const forearm = addMesh(arm, new THREE.CylinderGeometry(0.22, 0.25, 0.48, 12), stoneMat, dir * 0.12, -0.48, 0.12, -0.22);
        forearm.castShadow = true;

        // Ornate bronze gauntlet cuff around wrist
        addMesh(arm, new THREE.TorusGeometry(0.25, 0.045, 8, 16), bronzeMat, dir * 0.13, -0.58, 0.16, Math.PI * 0.45);
        // Bracer armor plate
        const bracer = addMesh(arm, new THREE.BoxGeometry(0.14, 0.34, 0.32), bronzeMat, dir * 0.32, -0.46, 0.12, -0.18);
        bracer.rotation.z = dir * 0.12;

        // Signature crimson cloth wrap on RIGHT wrist (matches FRONT/TOP turnaround!)
        if (dir === -1) {
          addMesh(arm, new THREE.TorusGeometry(0.24, 0.04, 8, 14), redStrapMat, dir * 0.14, -0.5, 0.15, Math.PI * 0.45);
        }

        // Chunky sculpted stone fist with knuckles
        const fist = addMesh(arm, new THREE.DodecahedronGeometry(0.26, 1), stoneMat, dir * 0.12, -0.74, 0.2);
        fist.scale.set(1.05, 0.85, 1.1);
        for (let k = -1; k <= 1; k++) {
          addMesh(arm, new THREE.SphereGeometry(0.085, 8, 8), stoneMat, dir * 0.12 + k * 0.09, -0.84, 0.34);
        }
      });

      // 6. Stout sturdy stone legs with gold shin rings & flat grounded feet
      [-0.31, 0.31].forEach((lx) => {
        const leg = addMesh(model, new THREE.CylinderGeometry(0.18, 0.21, 0.42, 12), stoneMat, lx, 0.25, 0.02);
        leg.castShadow = true;
        // Gold band wrapping each leg
        addMesh(model, new THREE.TorusGeometry(0.2, 0.036, 8, 16), bronzeMat, lx, 0.28, 0.02, Math.PI * 0.5);
        // Grounded boulder foot flush at y = 0
        const foot = addMesh(model, new THREE.CylinderGeometry(0.2, 0.24, 0.16, 12), stoneMat, lx, 0.08, 0.08);
        foot.scale.set(1, 1, 1.25);
      });

      break;
    }

    case 'krik_hopper': {
      // Krik — Expressive green grasshopper warrior from screenshot!
      const shellMat = makeMat('#5CB847', 0.42, 0.12);
      const bellyMat = makeMat('#C6DC72', 0.65, 0.04);
      const vestMat = makeMat('#8B5228', 0.85, 0.04);
      const glossyEye = makeMat('#24381A', 0.12, 0.3);
      const shineMat = makeMat('#FFFFFF', 0.05, 0.1, '#FFFFFF', 0.7);

      // Torso + chest harness
      addMesh(model, new THREE.CapsuleGeometry(0.28, 0.54, 10, 14), shellMat, 0, 0.76, 0, 0.1);
      addMesh(model, new THREE.SphereGeometry(0.22, 12, 10), bellyMat, 0, 0.74, 0.16).scale.set(0.95, 1.25, 0.65);
      addMesh(model, new THREE.CylinderGeometry(0.29, 0.27, 0.26, 12), vestMat, 0, 0.8, 0);

      // Cute large expressive head
      const head = addMesh(model, new THREE.SphereGeometry(0.36, 16, 14), shellMat, 0, 1.38, 0.08);
      head.scale.set(1.06, 1.12, 0.96);

      // Glossy oversized cartoon eyes + highlights
      [-0.17, 0.17].forEach((s) => {
        addMesh(model, new THREE.SphereGeometry(0.145, 12, 12), glossyEye, s, 1.44, 0.34).scale.set(0.9, 1.15, 0.75);
        addMesh(model, new THREE.SphereGeometry(0.045, 8, 8), shineMat, s + 0.04, 1.5, 0.43);
        // Curved tall antennae
        addMesh(model, new THREE.CylinderGeometry(0.02, 0.032, 0.55, 6), shellMat, s * 0.9, 1.88, 0.12, -0.25, 0, s > 0 ? -0.35 : 0.35);
      });

      // Muscular bent green jumping legs
      [-0.36, 0.36].forEach((s) => {
        addMesh(model, new THREE.CapsuleGeometry(0.09, 0.46, 6, 10), shellMat, s * 1.1, 0.56, -0.14, 0.55, 0, s > 0 ? -0.2 : 0.2);
        addMesh(model, new THREE.CapsuleGeometry(0.075, 0.56, 6, 10), shellMat, s * 1.05, 0.34, 0.16, -0.35);
        // Arms
        addMesh(model, new THREE.CapsuleGeometry(0.065, 0.38, 6, 8), shellMat, s * 0.92, 0.88, 0.18, -0.65, 0, s > 0 ? -0.25 : 0.25);
      });
      // Foot pads
      [-0.24, 0.24].forEach((s) => {
        addMesh(model, new THREE.SphereGeometry(0.11, 8, 8), shellMat, s, 0.09, 0.18).scale.set(0.85, 0.65, 1.5);
      });
      break;
    }

    case 'velo_rogue': {
      // Velo — Cute hooded green twin-blade rogue from screenshot!
      const hoodMat = makeMat('#356D3B', 0.72, 0.06);
      const trimMat = makeMat('#1D4424', 0.82, 0.05);
      const leatherMat = makeMat('#4A3222', 0.85, 0.08);
      const bladeMat = makeMat('#DCE6F0', 0.18, 0.88);
      const eyeDark = makeMat('#1E2923', 0.25, 0.1);

      // Compact armored tunic torso
      addMesh(model, new THREE.CylinderGeometry(0.32, 0.38, 0.62, 12), hoodMat, 0, 0.68, 0);
      addMesh(model, new THREE.TorusGeometry(0.32, 0.055, 8, 16), leatherMat, 0, 0.48, 0, Math.PI * 0.5);
      // Scarf wrap around neck
      addMesh(model, new THREE.TorusGeometry(0.28, 0.09, 8, 16), trimMat, 0, 1.02, 0, Math.PI * 0.5);

      // Chibi face peeking from hood
      addMesh(model, new THREE.SphereGeometry(0.32, 14, 12), skinMat, 0, 1.3, 0.06);
      [-0.12, 0.12].forEach((s) => {
        addMesh(model, new THREE.SphereGeometry(0.065, 10, 10), eyeDark, s, 1.32, 0.34);
      });
      // Pointed green assassin hood / helmet matching screenshot!
      addMesh(model, new THREE.ConeGeometry(0.42, 0.68, 14), hoodMat, 0, 1.72, -0.04, -0.18);
      addMesh(model, new THREE.SphereGeometry(0.37, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), hoodMat, 0, 1.34, -0.04);

      // Boots
      [-0.16, 0.16].forEach((s) => {
        addMesh(model, new THREE.BoxGeometry(0.18, 0.36, 0.26), leatherMat, s, 0.18, 0.04);
      });

      // Twin gleaming silver swords held out ready for X-slash!
      [-0.48, 0.48].forEach((s) => {
        const arm = new THREE.Group();
        arm.position.set(s, 0.84, 0.08);
        model.add(arm);
        addMesh(arm, new THREE.SphereGeometry(0.13, 8, 8), hoodMat, 0, 0, 0);
        // Handle & guard
        addMesh(arm, new THREE.BoxGeometry(0.06, 0.2, 0.06), leatherMat, s > 0 ? 0.08 : -0.08, -0.1, 0.18, 0.7);
        addMesh(arm, new THREE.BoxGeometry(0.2, 0.05, 0.08), makeMat('#C9A050', 0.3, 0.75), s > 0 ? 0.08 : -0.08, -0.06, 0.24, 0.7);
        // Gleaming sword blade
        addMesh(
          arm,
          new THREE.BoxGeometry(0.09, 0.84, 0.03),
          bladeMat,
          s > 0 ? 0.14 : -0.14,
          -0.18,
          0.56,
          1.2,
          s > 0 ? 0.2 : -0.2,
        );
      });
      break;
    }

    case 'tartan_turtle': {
      // Tartan — Cute spiky armored green turtle from screenshot!
      const skinGreen = makeMat('#76AB49', 0.65, 0.04);
      const shellMat = makeMat('#4A6E2B', 0.78, 0.08);
      const ridgeMat = makeMat('#8FA34D', 0.7, 0.12);
      const eyeDark = makeMat('#1F2B16', 0.15, 0.2);
      const shineMat = makeMat('#FFFFFF', 0.1, 0.1, '#FFFFFF', 0.6);

      // Thick rounded domed shell
      const shell = addMesh(model, new THREE.SphereGeometry(0.68, 18, 14), shellMat, 0, 0.74, -0.12);
      shell.scale.set(1.06, 0.92, 1.15);

      // Protective spiked ridges covering the shell
      const spikePos: Array<[number, number, number]> = [
        [0, 1.38, -0.12],
        [-0.38, 1.24, -0.04],
        [0.38, 1.24, -0.04],
        [0, 1.22, -0.52],
        [-0.45, 1.06, -0.45],
        [0.45, 1.06, -0.45],
        [-0.58, 0.92, -0.06],
        [0.58, 0.92, -0.06],
      ];
      spikePos.forEach(([sx, sy, sz]) => {
        const sp = addMesh(model, new THREE.ConeGeometry(0.16, 0.34, 6), ridgeMat, sx, sy, sz);
        sp.rotation.x = sz < -0.3 ? -0.45 : 0;
        sp.rotation.z = sx < -0.25 ? 0.55 : sx > 0.25 ? -0.55 : 0;
      });

      // Friendly chubby turtle head protruding front-center
      const head = addMesh(model, new THREE.SphereGeometry(0.38, 16, 14), skinGreen, 0, 0.68, 0.56);
      head.scale.set(1.08, 0.94, 1.04);
      [-0.17, 0.17].forEach((s) => {
        addMesh(model, new THREE.SphereGeometry(0.085, 10, 10), eyeDark, s, 0.78, 0.88);
        addMesh(model, new THREE.SphereGeometry(0.03, 6, 6), shineMat, s + 0.02, 0.82, 0.95);
      });

      // Four thick grounded turtle legs
      [
        [-0.44, 0.36],
        [0.44, 0.36],
        [-0.46, -0.48],
        [0.46, -0.48],
      ].forEach(([lx, lz]) => {
        addMesh(model, new THREE.CylinderGeometry(0.18, 0.22, 0.44, 12), skinGreen, lx, 0.22, lz);
      });
      break;
    }

    case 'elder_mage': {
      // Ancião — Wise white-bearded fire wizard holding glowing fireball + staff!
      const robeMat = makeMat('#C85E24', 0.78, 0.08);
      const goldTrim = makeMat('#F5C147', 0.34, 0.72);
      const beardMat = makeMat('#F4F1EA', 0.85, 0.02);
      const staffWood = makeMat('#5A371E', 0.88, 0.04);
      const fireMat = new THREE.MeshStandardMaterial({
        color: '#FFD147',
        emissive: new THREE.Color('#FF7A00'),
        emissiveIntensity: 1.5,
        roughness: 0.15,
      });

      // Flowing orange-brown mage robe with gold hem
      addMesh(model, new THREE.ConeGeometry(0.58, 1.38, 16), robeMat, 0, 0.69, 0);
      addMesh(model, new THREE.TorusGeometry(0.55, 0.05, 8, 22), goldTrim, 0, 0.08, 0, Math.PI * 0.5);
      addMesh(model, new THREE.BoxGeometry(0.24, 1.1, 0.12), goldTrim, 0, 0.68, 0.34);

      // Shoulders / mantle
      addMesh(model, new THREE.CylinderGeometry(0.46, 0.56, 0.32, 14), robeMat, 0, 1.12, 0);
      addMesh(model, new THREE.TorusGeometry(0.44, 0.048, 8, 20), goldTrim, 0, 1.24, 0, Math.PI * 0.5);

      // Wise head + fluffy white hair + long flowing white beard
      addMesh(model, new THREE.SphereGeometry(0.32, 14, 12), skinMat, 0, 1.46, 0.04);
      addMesh(model, new THREE.SphereGeometry(0.36, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.6), beardMat, 0, 1.54, -0.02);
      // Beard
      const beard = addMesh(model, new THREE.ConeGeometry(0.28, 0.68, 12), beardMat, 0, 1.1, 0.28, Math.PI);
      beard.scale.set(1.12, 1, 0.72);
      // Eyebrows
      [-0.12, 0.12].forEach((s) => {
        addMesh(model, new THREE.BoxGeometry(0.14, 0.05, 0.06), beardMat, s, 1.54, 0.31);
        addMesh(model, new THREE.SphereGeometry(0.05, 8, 8), makeMat('#1F2937', 0.2), s, 1.48, 0.32);
      });

      // Right hand: carved wooden fire staff
      addMesh(model, new THREE.CylinderGeometry(0.055, 0.075, 1.85, 8), staffWood, -0.58, 0.94, 0.24, 0.08);
      addMesh(model, new THREE.TorusGeometry(0.16, 0.04, 8, 14), goldTrim, -0.58, 1.9, 0.3);
      addMesh(model, new THREE.OctahedronGeometry(0.14, 0), fireMat, -0.58, 1.9, 0.3);

      // Left hand: glowing golden-orange floating fireball!
      addMesh(model, new THREE.SphereGeometry(0.24, 14, 14), fireMat, 0.56, 1.15, 0.38);
      const halo = new THREE.Mesh(
        new THREE.SphereGeometry(0.34, 12, 12),
        new THREE.MeshBasicMaterial({
          color: '#FF9E1A',
          transparent: true,
          opacity: 0.36,
          depthWrite: false,
        }),
      );
      halo.position.set(0.56, 1.15, 0.38);
      model.add(halo);
      break;
    }

    default: {
      // Gunslinger, Barkeep, Scarecrow, Coyote, Werewolf
      addMesh(model, new THREE.BoxGeometry(0.56, 0.72, 0.4), bodyMat, 0, 0.74, 0);
      addMesh(model, new THREE.SphereGeometry(0.28, 12, 12), skinMat, 0, 1.32, 0.04);
      // Legs
      [-0.16, 0.16].forEach((s) => {
        addMesh(model, new THREE.BoxGeometry(0.18, 0.46, 0.2), darkMat, s, 0.23, 0);
      });

      if (card.archetype === 'gunslinger' || card.archetype === 'barkeep' || card.archetype === 'scarecrow') {
        // Wide brim cowboy / scarecrow hat
        addMesh(model, new THREE.CylinderGeometry(0.48, 0.52, 0.08, 14), darkMat, 0, 1.54, 0.04);
        addMesh(model, new THREE.CylinderGeometry(0.22, 0.26, 0.28, 12), bodyMat, 0, 1.7, 0.04);
      } else {
        // Wolf / Coyote snout + ears
        addMesh(model, new THREE.ConeGeometry(0.16, 0.36, 8), bodyMat, 0, 1.28, 0.34, Math.PI * 0.5);
        [-0.16, 0.16].forEach((s) => {
          addMesh(model, new THREE.ConeGeometry(0.08, 0.24, 6), bodyMat, s, 1.6, 0.02);
        });
      }

      // Signature prop in hand
      if (card.archetype === 'barkeep') {
        addMesh(model, new THREE.CylinderGeometry(0.16, 0.18, 0.36, 10), accentMat, 0.42, 0.88, 0.26);
      } else if (card.archetype === 'gunslinger') {
        addMesh(model, new THREE.BoxGeometry(0.1, 0.14, 0.48), accentMat, 0.4, 0.88, 0.38);
      } else {
        addMesh(model, new THREE.SphereGeometry(0.2, 10, 10), accentMat, 0.38, 0.88, 0.34);
      }
      break;
    }
  }

  // Face enemy team toward player (+Z), allies toward enemy (-Z)
  model.rotation.y = team === 'ally' ? Math.PI : 0;

  return root;
}
