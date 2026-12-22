// Builds watertight, distance-transform inflated 3D relief shells (front + back + colored rim walls)
// directly from any hero's high-resolution CGI sprite alpha silhouette!
// Gives every hero genuine rounded 3D mass ("massa"), curved lighting normals, and solid closed side edges
// while keeping 100% of their original crisp painted CGI front & back textures!

import * as THREE from 'three';

export interface ReliefBodyGeos {
  frontGeo: THREE.BufferGeometry;
  backGeo: THREE.BufferGeometry;
  rimGeo: THREE.BufferGeometry;
}

const _fallbackCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;

function extractAlphaAndColorGrid(
  tex: THREE.Texture,
  gw: number,
  gh: number,
): { opaque: Uint8Array; dist: Float32Array; r: Uint8Array; g: Uint8Array; b: Uint8Array; maxDist: number } | null {
  const img = tex.image as HTMLImageElement | HTMLCanvasElement | undefined;
  if (!img || !_fallbackCanvas) return null;

  try {
    _fallbackCanvas.width = gw;
    _fallbackCanvas.height = gh;
    const ctx = _fallbackCanvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.clearRect(0, 0, gw, gh);
    ctx.drawImage(img as CanvasImageSource, 0, 0, gw, gh);
    const data = ctx.getImageData(0, 0, gw, gh).data;

    const total = gw * gh;
    const opaque = new Uint8Array(total);
    const r = new Uint8Array(total);
    const g = new Uint8Array(total);
    const b = new Uint8Array(total);
    const dist = new Float32Array(total);

    const INF = 1e6;
    for (let i = 0; i < total; i++) {
      const p = i * 4;
      r[i] = data[p];
      g[i] = data[p + 1];
      b[i] = data[p + 2];
      const isSolid = data[p + 3] > 38;
      opaque[i] = isSolid ? 1 : 0;
      dist[i] = isSolid ? INF : 0;
    }

    // Two-pass Chamfer 2D distance transform (O(N), ultra-fast)
    const diag = 1.4142;
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        const i = y * gw + x;
        let d = dist[i];
        if (d === 0) continue;
        if (x > 0) d = Math.min(d, dist[i - 1] + 1);
        if (y > 0) d = Math.min(d, dist[i - gw] + 1);
        if (x > 0 && y > 0) d = Math.min(d, dist[i - gw - 1] + diag);
        if (x < gw - 1 && y > 0) d = Math.min(d, dist[i - gw + 1] + diag);
        dist[i] = d;
      }
    }
    let maxDist = 0;
    for (let y = gh - 1; y >= 0; y--) {
      for (let x = gw - 1; x >= 0; x--) {
        const i = y * gw + x;
        let d = dist[i];
        if (d === 0) continue;
        if (x < gw - 1) d = Math.min(d, dist[i + 1] + 1);
        if (y < gh - 1) d = Math.min(d, dist[i + gw] + 1);
        if (x < gw - 1 && y < gh - 1) d = Math.min(d, dist[i + gw + 1] + diag);
        if (x > 0 && y < gh - 1) d = Math.min(d, dist[i + gw - 1] + diag);
        dist[i] = d;
        if (d > maxDist) maxDist = d;
      }
    }

    // Smooth distance field once so normals wrap gently like clay/CGI sculpture
    const smoothed = new Float32Array(total);
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        const i = y * gw + x;
        if (!opaque[i]) {
          smoothed[i] = 0;
          continue;
        }
        let sum = dist[i] * 2;
        let cnt = 2;
        const dirs = [
          [x - 1, y],
          [x + 1, y],
          [x, y - 1],
          [x, y + 1],
        ];
        for (const [nx, ny] of dirs) {
          if (nx >= 0 && nx < gw && ny >= 0 && ny < gh) {
            sum += dist[ny * gw + nx];
            cnt++;
          }
        }
        smoothed[i] = sum / cnt;
      }
    }

    return { opaque, dist: smoothed, r, g, b, maxDist: Math.max(4, maxDist) };
  } catch {
    return null;
  }
}

export function buildReliefBodyGeometries(
  frontTex: THREE.Texture,
  w: number,
  h: number,
  maxDepth: number,
  rimHalf = 0.085,
): ReliefBodyGeos {
  const segX = 32;
  const segY = 32;
  const gw = segX + 1;
  const gh = segY + 1;

  const frontGeo = new THREE.PlaneGeometry(w, h, segX, segY);
  const backGeo = new THREE.PlaneGeometry(w, h, segX, segY);

  const grid = extractAlphaAndColorGrid(frontTex, gw, gh);

  if (!grid) {
    // Graceful fallback pillow curve if canvas readback fails
    frontGeo.translate(0, h / 2, rimHalf);
    backGeo.rotateY(Math.PI);
    backGeo.translate(0, h / 2, -rimHalf);
    return {
      frontGeo,
      backGeo,
      rimGeo: new THREE.BufferGeometry(),
    };
  }

  const { opaque, dist, r, g, b, maxDist } = grid;
  const fPos = frontGeo.attributes.position as THREE.BufferAttribute;
  const bPos = backGeo.attributes.position as THREE.BufferAttribute;

  // Height map builder: plump rounded statue volume peaking cleanly inside torso/head/shell
  const depthAt = (gx: number, gy: number): number => {
    const cx = Math.max(0, Math.min(gw - 1, gx));
    const cy = Math.max(0, Math.min(gh - 1, gy));
    const idx = cy * gw + cx;
    if (!opaque[idx]) return 0;
    const nd = Math.max(0, Math.min(1, dist[idx] / (maxDist * 0.88)));
    // Soft dome easing gives rich rounded 3D mass without pointy ridges
    const dome = Math.sqrt(Math.sin(nd * (Math.PI / 2)));
    // Gently reinforce upper-middle torso volume vs very narrow feet base
    const verticalWeight = 0.72 + 0.28 * Math.sin(((gh - 1 - cy) / (gh - 1)) * Math.PI);
    return dome * maxDepth * verticalWeight;
  };

  for (let iy = 0; iy < gh; iy++) {
    for (let ix = 0; ix < gw; ix++) {
      const i = iy * gw + ix;
      const d = depthAt(ix, iy);
      const isSolid = opaque[i] === 1;
      const zOut = isSolid ? rimHalf + d : 0;

      // Front vertex faces +Z (ix goes left->right matching image X)
      fPos.setZ(i, zOut);

      // Back plane will be rotated PI around Y: mirror ix so back depth aligns seamlessly with front silhouette!
      const mirIx = gw - 1 - ix;
      const bd = depthAt(mirIx, iy);
      const bSolid = opaque[iy * gw + mirIx] === 1;
      bPos.setZ(i, bSolid ? rimHalf + bd : 0);
    }
  }

  fPos.needsUpdate = true;
  bPos.needsUpdate = true;

  frontGeo.computeVertexNormals();
  backGeo.computeVertexNormals();

  frontGeo.translate(0, h / 2, 0);
  backGeo.rotateY(Math.PI);
  backGeo.translate(0, h / 2, 0);

  // Build watertight textured 3D rim walls along every silhouette boundary edge so 90° side views
  // reveal solid hero-colored mass all around the character!
  const rimVerts: number[] = [];
  const rimColors: number[] = [];
  const rimIndices: number[] = [];
  let vCursor = 0;

  const pushQuad = (
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    cr: number,
    cg: number,
    cb: number,
  ) => {
    const shade = 0.76; // Slightly darkened side wall gives crisp sculptural depth separation
    const fr = (cr / 255) * shade;
    const fg = (cg / 255) * shade;
    const fb = (cb / 255) * shade;

    rimVerts.push(x0, y0, z0, x1, y1, z1, x1, y1, -z1, x0, y0, -z0);
    for (let k = 0; k < 4; k++) rimColors.push(fr, fg, fb);
    rimIndices.push(vCursor, vCursor + 1, vCursor + 2, vCursor, vCursor + 2, vCursor + 3);
    vCursor += 4;
  };

  const cellW = w / segX;
  const cellH = h / segY;
  const halfW = w / 2;

  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const idx = iy * gw + ix;
      if (!opaque[idx]) continue;
      // Only build walls right along the solid silhouette perimeter!
      const topEmpty = iy === 0 || !opaque[(iy - 1) * gw + ix];
      const botEmpty = iy === segY - 1 || !opaque[(iy + 1) * gw + ix];
      const leftEmpty = ix === 0 || !opaque[iy * gw + (ix - 1)];
      const rightEmpty = ix === segX - 1 || !opaque[iy * gw + (ix + 1)];
      if (!topEmpty && !botEmpty && !leftEmpty && !rightEmpty) continue;

      const xL = ix * cellW - halfW;
      const xR = xL + cellW;
      const yT = h - iy * cellH;
      const yB = yT - cellH;
      const zRim = rimHalf + 0.04;
      const cr = r[idx];
      const cg = g[idx];
      const cb = b[idx];

      if (topEmpty) pushQuad(xL, yT, zRim, xR, yT, zRim, cr, cg, cb);
      if (botEmpty) pushQuad(xR, yB, zRim, xL, yB, zRim, cr, cg, cb);
      if (leftEmpty) pushQuad(xL, yB, zRim, xL, yT, zRim, cr, cg, cb);
      if (rightEmpty) pushQuad(xR, yT, zRim, xR, yB, zRim, cr, cg, cb);
    }
  }

  const rimGeo = new THREE.BufferGeometry();
  if (rimVerts.length > 0) {
    rimGeo.setAttribute('position', new THREE.Float32BufferAttribute(rimVerts, 3));
    rimGeo.setAttribute('color', new THREE.Float32BufferAttribute(rimColors, 3));
    rimGeo.setIndex(rimIndices);
    rimGeo.computeVertexNormals();
  }

  return { frontGeo, backGeo, rimGeo };
}
