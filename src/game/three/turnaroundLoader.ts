// Reusable 4-view orthographic turnaround sheet slicer (FRONT | SIDE | BACK | TOP)
// Automatically locates each silhouette band left-to-right (excluding bottom text labels),
// removes the studio backdrop + soft contact floor shadow via edge-flood fill, and tightly trims each view.
// Works seamlessly for Orbela and any future hero turnaround sheets (Krik, Velo, Tartan, Ancião Orin).

import * as THREE from 'three';

export interface TurnaroundTextureEntry {
  tex: THREE.Texture;
  aspect: number;
}

export interface TurnaroundViewSet {
  front: TurnaroundTextureEntry;
  side: TurnaroundTextureEntry;
  back: TurnaroundTextureEntry;
  top: TurnaroundTextureEntry;
}

interface HorizSpan {
  x0: number;
  x1: number;
}

function makeTextureFromCanvas(canvas: HTMLCanvasElement): TurnaroundTextureEntry {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return {
    tex,
    aspect: canvas.width / Math.max(1, canvas.height),
  };
}

/**
 * Edge-flood background removal that preserves interior highlights (amber crystal glow, eyes, cyan gem)
 * while cleanly clearing the light studio backdrop and very pale neutral ground shadows.
 */
function cutAndTrimRegion(
  sourceCanvas: HTMLCanvasElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  bgR: number,
  bgG: number,
  bgB: number,
  tolerance: number,
): HTMLCanvasElement {
  const pad = 12;
  const c = document.createElement('canvas');
  c.width = sw + pad * 2;
  c.height = sh + pad * 2;
  const ctx = c.getContext('2d')!;
  // Fill border with sampled studio background so edge-flood enters smoothly from every edge
  ctx.fillStyle = `rgb(${Math.round(bgR)},${Math.round(bgG)},${Math.round(bgB)})`;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(sourceCanvas, sx, sy, sw, sh, pad, pad, sw, sh);

  const w = c.width;
  const h = c.height;
  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;

  const isBgLike = (r: number, g: number, b: number, distMul = 1.0): boolean => {
    const dist = Math.hypot(r - bgR, g - bgG, b - bgB);
    if (dist <= tolerance * distMul) return true;
    // Handle very soft neutral grey studio contact shadows beneath feet/body
    const chroma = Math.max(r, g, b) - Math.min(r, g, b);
    const lum = (r + g + b) / 3;
    return lum >= 198 && chroma <= 12 && dist <= tolerance * 1.9 * distMul;
  };

  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const enqueue = (x: number, y: number) => {
    if (x < 0 || x >= w || y < 0 || y >= h) return;
    const idx = y * w + x;
    if (visited[idx]) return;
    const p = idx * 4;
    if (isBgLike(data[p], data[p + 1], data[p + 2])) {
      visited[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < w; x++) {
    enqueue(x, 0);
    enqueue(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    enqueue(0, y);
    enqueue(w - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    data[idx * 4 + 3] = 0;
    const x = idx % w;
    const y = (idx - x) / w;
    enqueue(x + 1, y);
    enqueue(x - 1, y);
    enqueue(x, y + 1);
    enqueue(x, y - 1);
  }

  // Soft anti-aliased fringe feather along edges touching cleared background
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      const p = idx * 4;
      if (data[p + 3] === 0) continue;
      const touchesBg =
        visited[idx - 1] || visited[idx + 1] || visited[idx - w] || visited[idx + w];
      if (!touchesBg) continue;
      const r = data[p];
      const g = data[p + 1];
      const b = data[p + 2];
      const dist = Math.hypot(r - bgR, g - bgG, b - bgB);
      const chroma = Math.max(r, g, b) - Math.min(r, g, b);
      if (chroma <= 18 && dist < tolerance + 44) {
        const a = Math.max(0, Math.min(230, Math.round(((dist - tolerance * 0.55) / (tolerance * 0.45 + 44)) * 230)));
        data[p + 3] = a;
      } else if (dist < tolerance + 22) {
        data[p + 3] = Math.max(0, Math.min(235, Math.round(((dist - tolerance * 0.6) / 22) * 235)));
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);

  // Tightly trim transparent padding
  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 32) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX <= minX || maxY <= minY) return c;

  const trimPad = 4;
  const tx = Math.max(0, minX - trimPad);
  const ty = Math.max(0, minY - trimPad);
  const tw = Math.min(w - tx, maxX - minX + 1 + trimPad * 2);
  const th = Math.min(h - ty, maxY - minY + 1 + trimPad * 2);

  const out = document.createElement('canvas');
  out.width = tw;
  out.height = th;
  out.getContext('2d')!.drawImage(c, tx, ty, tw, th, 0, 0, tw, th);
  return out;
}

function findFourHorizontalSpans(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  yTop: number,
  yBot: number,
  bgR: number,
  bgG: number,
  bgB: number,
): HorizSpan[] {
  const colHasInk = new Uint8Array(w);
  for (let x = 0; x < w; x++) {
    let inkCount = 0;
    for (let y = yTop; y < yBot; y += 2) {
      const p = (y * w + x) * 4;
      const r = data[p];
      const g = data[p + 1];
      const b = data[p + 2];
      const dist = Math.hypot(r - bgR, g - bgG, b - bgB);
      const chroma = Math.max(r, g, b) - Math.min(r, g, b);
      // Ignore very faint floor shadows when detecting the solid figure spans
      if (dist > 34 || chroma > 14) {
        inkCount++;
        if (inkCount >= 4) {
          colHasInk[x] = 1;
          break;
        }
      }
    }
  }

  // Merge small internal gaps (<= 14px) and extract contiguous spans
  const raw: HorizSpan[] = [];
  let inSpan = false;
  let start = 0;
  let gap = 0;
  for (let x = 0; x < w; x++) {
    if (colHasInk[x]) {
      if (!inSpan) {
        inSpan = true;
        start = x;
      }
      gap = 0;
    } else if (inSpan) {
      gap++;
      if (gap > 14) {
        raw.push({ x0: start, x1: x - gap });
        inSpan = false;
      }
    }
  }
  if (inSpan) raw.push({ x0: start, x1: w - 1 });

  // Filter out tiny specks
  const filtered = raw.filter((s) => s.x1 - s.x0 > w * 0.05);
  if (filtered.length === 4) return filtered;

  // Fallback equal-ish quartiles if spacing was unusually close
  return [
    { x0: 0, x1: Math.floor(w * 0.28) },
    { x0: Math.floor(w * 0.27), x1: Math.floor(w * 0.45) },
    { x0: Math.floor(w * 0.45), x1: Math.floor(w * 0.72) },
    { x0: Math.floor(w * 0.71), x1: w - 1 },
  ];
}

export function loadTurnaroundSheet(url: string, tolerance = 34): Promise<TurnaroundViewSet> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        const sheet = document.createElement('canvas');
        sheet.width = w;
        sheet.height = h;
        const ctx = sheet.getContext('2d')!;
        ctx.drawImage(img, 0, 0);
        const imgData = ctx.getImageData(0, 0, w, h);
        const data = imgData.data;

        // Average background RGB from all 4 outer corners
        const corners = [
          0,
          (w - 1) * 4,
          (h - 1) * w * 4,
          ((h - 1) * w + (w - 1)) * 4,
        ];
        let bgR = 0;
        let bgG = 0;
        let bgB = 0;
        for (const ci of corners) {
          bgR += data[ci];
          bgG += data[ci + 1];
          bgB += data[ci + 2];
        }
        bgR /= 4;
        bgG /= 4;
        bgB /= 4;

        // Scan vertical region excluding the bottom FRONT / SIDE / BACK / TOP labels
        const yTop = Math.floor(h * 0.08);
        const yBot = Math.floor(h * 0.76);
        const spans = findFourHorizontalSpans(data, w, h, yTop, yBot, bgR, bgG, bgB);

        const padX = Math.max(8, Math.round(w * 0.01));
        const views = spans.map((sp) => {
          const sx = Math.max(0, sp.x0 - padX);
          const ex = Math.min(w, sp.x1 + padX);
          const sw = Math.max(16, ex - sx);
          const sh = Math.max(16, yBot - yTop);
          return cutAndTrimRegion(sheet, sx, yTop, sw, sh, bgR, bgG, bgB, tolerance);
        });

        resolve({
          front: makeTextureFromCanvas(views[0]),
          side: makeTextureFromCanvas(views[1]),
          back: makeTextureFromCanvas(views[2]),
          top: makeTextureFromCanvas(views[3]),
        });
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = (err) => reject(err);
    img.src = url;
  });
}
