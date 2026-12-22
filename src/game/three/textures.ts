import * as THREE from 'three';
import type { ArenaDef } from '../types';

export function createArenaFloorTexture(
  arena: ArenaDef,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const cx = size / 2;
  const cy = size / 2;

  // Base gradient fill
  const bg = ctx.createRadialGradient(cx, cy, 40, cx, cy, size * 0.55);
  bg.addColorStop(0, arena.groundPrimary);
  bg.addColorStop(1, arena.groundSecondary);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Theme surface grain
  let seed = arena.id * 913;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  if (arena.theme === 'western') {
    // Rich sunlit golden-ochre sand with soft shadows & pebbles (matching reference screenshot)
    const sandGrad = ctx.createRadialGradient(cx, cy, 40, cx, cy, size * 0.56);
    sandGrad.addColorStop(0, '#E8B87D');
    sandGrad.addColorStop(0.55, '#D4985B');
    sandGrad.addColorStop(1, '#A66939');
    ctx.fillStyle = sandGrad;
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 620; i++) {
      const r = 4 + rand() * 24;
      ctx.fillStyle = rand() > 0.45 ? 'rgba(255, 228, 178, 0.16)' : 'rgba(116, 62, 26, 0.14)';
      ctx.beginPath();
      ctx.ellipse(rand() * size, rand() * size, r * 1.4, r * 0.78, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    // Scattered desert pebbles & dust streaks
    for (let i = 0; i < 200; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(92, 52, 24, 0.25)' : 'rgba(255, 242, 210, 0.24)';
      ctx.beginPath();
      ctx.arc(rand() * size, rand() * size, 1.8 + rand() * 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Outer painted chalk border ring
    ctx.strokeStyle = 'rgba(255, 242, 218, 0.65)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, 336, 0, Math.PI * 2);
    ctx.stroke();

    // Terracotta outer ring
    ctx.strokeStyle = 'rgba(186, 86, 46, 0.78)';
    ctx.lineWidth = 16;
    ctx.beginPath();
    ctx.arc(cx, cy, 316, 0, Math.PI * 2);
    ctx.stroke();

    // Inner chalk & terracotta ring
    ctx.strokeStyle = 'rgba(255, 240, 210, 0.58)';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(cx, cy, 272, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(186, 86, 46, 0.62)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, 256, 0, Math.PI * 2);
    ctx.stroke();

    // Horizontal white battle line across the center
    ctx.fillStyle = 'rgba(255, 244, 224, 0.42)';
    ctx.fillRect(cx - 325, cy - 34, 650, 12);
    ctx.fillRect(cx - 325, cy + 22, 650, 12);
  } else if (arena.theme === 'forest') {
    // Lush Clash-of-Clans stylized grass blades & dirt patch
    for (let i = 0; i < 520; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(130, 214, 96, 0.18)' : 'rgba(42, 102, 42, 0.18)';
      const r = 10 + rand() * 26;
      ctx.beginPath();
      ctx.arc(rand() * size, rand() * size, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Soft bright dirt combat ellipse
    ctx.fillStyle = 'rgba(182, 146, 98, 0.34)';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 330, 310, 0, 0, Math.PI * 2);
    ctx.fill();

    // Tiny white wildflowers
    for (let i = 0; i < 90; i++) {
      const ang = rand() * Math.PI * 2;
      const dist = 330 + rand() * 165;
      ctx.fillStyle = rand() > 0.35 ? 'rgba(255, 248, 214, 0.7)' : 'rgba(252, 211, 77, 0.7)';
      ctx.beginPath();
      ctx.arc(cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (arena.theme === 'haunted') {
    // Misty swamp moss patches & dark bog swirls
    for (let i = 0; i < 360; i++) {
      ctx.fillStyle = rand() > 0.45 ? 'rgba(66, 138, 118, 0.18)' : 'rgba(14, 24, 26, 0.25)';
      const r = 14 + rand() * 38;
      ctx.beginPath();
      ctx.arc(rand() * size, rand() * size, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Glowing eerie rune ring
    ctx.strokeStyle = 'rgba(78, 225, 184, 0.36)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, 305, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(78, 225, 184, 0.2)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 240, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    // Generic rich painterly arena floor
    for (let i = 0; i < 380; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.12)';
      const r = 10 + rand() * 34;
      ctx.beginPath();
      ctx.arc(rand() * size, rand() * size, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Crisp shared arena dividing center line & team zones (Dota-style clarity)
  ctx.strokeStyle = 'rgba(255, 244, 214, 0.28)';
  ctx.lineWidth = 6;
  ctx.setLineDash([22, 14]);
  ctx.beginPath();
  ctx.moveTo(90, cy);
  ctx.lineTo(size - 90, cy);
  ctx.stroke();
  ctx.setLineDash([]);

  // Center medallion ring
  ctx.strokeStyle = arena.accentColor;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(cx, cy, 78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Subtle ally (bottom/+Z) & enemy (top/-Z) tactical pads
  const allyPads: Array<[number, number]> = [
    [-4.4, 3.8],
    [-2.2, 5.1],
    [0, 3.5],
    [2.2, 5.1],
    [4.4, 3.8],
  ];
  const enemyPads: Array<[number, number]> = [
    [-4.4, -3.8],
    [-2.2, -5.1],
    [0, -3.5],
    [2.2, -5.1],
    [4.4, -3.8],
  ];

  const toPx = (wx: number, wz: number): [number, number] => [
    cx + (wx / 14) * size,
    cy + (wz / 14) * size,
  ];

  allyPads.forEach(([wx, wz]) => {
    const [px, py] = toPx(wx, wz);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
    ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(px, py, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  });

  enemyPads.forEach(([wx, wz]) => {
    const [px, py] = toPx(wx, wz);
    ctx.strokeStyle = 'rgba(248, 113, 113, 0.55)';
    ctx.fillStyle = 'rgba(248, 113, 113, 0.14)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(px, py, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

let cachedStoneTex: { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } | null = null;
let cachedAmberTex: THREE.CanvasTexture | null = null;

export function getCrackedStoneTextures(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  if (cachedStoneTex) return cachedStoneTex;

  const size = 256;
  const mapCanvas = document.createElement('canvas');
  mapCanvas.width = size;
  mapCanvas.height = size;
  const ctx = mapCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;

  ctx.fillStyle = '#7E6850';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#B8B8B8';
  bctx.fillRect(0, 0, size, size);

  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Rocky mottling patches
  for (let i = 0; i < 240; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 6 + rand() * 20;
    const light = rand() > 0.45;
    ctx.fillStyle = light ? 'rgba(155, 130, 102, 0.25)' : 'rgba(66, 52, 38, 0.26)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    bctx.fillStyle = light ? 'rgba(230,230,230,0.22)' : 'rgba(70,70,70,0.22)';
    bctx.beginPath();
    bctx.arc(x, y, r, 0, Math.PI * 2);
    bctx.fill();
  }

  // Deep dark stone fracture cracks
  for (let i = 0; i < 26; i++) {
    let cx = rand() * size;
    let cy = rand() * size;
    ctx.strokeStyle = 'rgba(34, 24, 16, 0.85)';
    ctx.lineWidth = 1.6 + rand() * 2.2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);

    bctx.strokeStyle = 'rgba(18, 18, 18, 0.9)';
    bctx.lineWidth = 2.4 + rand() * 2.2;
    bctx.beginPath();
    bctx.moveTo(cx, cy);

    const steps = 4 + Math.floor(rand() * 4);
    for (let s = 0; s < steps; s++) {
      cx += (rand() - 0.5) * 44;
      cy += (rand() - 0.5) * 44;
      ctx.lineTo(cx, cy);
      bctx.lineTo(cx, cy);
    }
    ctx.stroke();
    bctx.stroke();

    // Subtle green moss tufts growing along crack edges
    if (rand() > 0.35) {
      ctx.fillStyle = 'rgba(92, 128, 52, 0.52)';
      ctx.beginPath();
      ctx.arc(cx, cy, 4 + rand() * 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const map = new THREE.CanvasTexture(mapCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;

  cachedStoneTex = { map, bump };
  return cachedStoneTex;
}

export function getAmberCrystalTexture(): THREE.CanvasTexture {
  if (cachedAmberTex) return cachedAmberTex;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(size * 0.5, size * 0.42, 12, size * 0.5, size * 0.5, size * 0.6);
  grad.addColorStop(0, '#FFF1A6');
  grad.addColorStop(0.45, '#FFB020');
  grad.addColorStop(0.85, '#E06B00');
  grad.addColorStop(1, '#B84400');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  let seed = 8831;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Faceted glowing amber crystal fractures
  for (let i = 0; i < 42; i++) {
    const x1 = rand() * size;
    const y1 = rand() * size;
    const x2 = x1 + (rand() - 0.5) * 70;
    const y2 = y1 + (rand() - 0.5) * 70;
    ctx.strokeStyle = rand() > 0.45 ? 'rgba(255, 245, 190, 0.55)' : 'rgba(170, 58, 0, 0.35)';
    ctx.lineWidth = 1.2 + rand() * 2.2;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  // Soft internal highlights
  for (let i = 0; i < 30; i++) {
    ctx.fillStyle = 'rgba(255, 238, 165, 0.18)';
    ctx.beginPath();
    ctx.arc(rand() * size, rand() * size, 6 + rand() * 14, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  cachedAmberTex = tex;
  return tex;
}

export function createSaloonSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 180;
  const ctx = canvas.getContext('2d')!;

  // Rich carved wood sign background
  const g = ctx.createLinearGradient(0, 0, 0, 180);
  g.addColorStop(0, '#6E4121');
  g.addColorStop(0.5, '#583217');
  g.addColorStop(1, '#3E210E');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 180);

  // Subtle horizontal wood plank lines
  ctx.strokeStyle = 'rgba(28, 12, 4, 0.42)';
  ctx.lineWidth = 3;
  [45, 90, 135].forEach((y) => {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  });

  // Inner carved border
  ctx.strokeStyle = '#C99658';
  ctx.lineWidth = 5;
  ctx.strokeRect(12, 12, 488, 156);

  // Gold carved lettering matching the screenshot
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(24, 10, 2, 0.85)';
  ctx.font = '700 84px "Fraunces", Georgia, serif';
  ctx.fillText('SALOON', 258, 76);
  ctx.fillStyle = '#E8BE82';
  ctx.fillText('SALOON', 256, 72);

  ctx.font = '700 28px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = 'rgba(24, 10, 2, 0.85)';
  ctx.fillText('CÂNION DO FAROESTE', 258, 136);
  ctx.fillStyle = '#F5DFBA';
  ctx.fillText('CÂNION DO FAROESTE', 256, 134);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createWesternSkyTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#F5B873');
  g.addColorStop(0.35, '#F9CF93');
  g.addColorStop(0.68, '#E89B63');
  g.addColorStop(1, '#B8663B');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);

  // Soft golden clouds
  ctx.fillStyle = 'rgba(255, 240, 210, 0.35)';
  [
    [110, 62, 72, 18],
    [390, 54, 88, 20],
    [255, 88, 65, 14],
  ].forEach(([cx, cy, rx, ry]) => {
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  });

  // Distant sandstone mesas silhouette
  ctx.fillStyle = 'rgba(182, 98, 56, 0.45)';
  ctx.beginPath();
  ctx.moveTo(0, 256);
  ctx.lineTo(0, 175);
  ctx.lineTo(52, 175);
  ctx.lineTo(68, 128);
  ctx.lineTo(148, 128);
  ctx.lineTo(168, 172);
  ctx.lineTo(290, 172);
  ctx.lineTo(318, 118);
  ctx.lineTo(410, 118);
  ctx.lineTo(432, 168);
  ctx.lineTo(512, 168);
  ctx.lineTo(512, 256);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
