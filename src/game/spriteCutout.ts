// Client-side edge-flood alpha cutout + transparent-bound trimmer for painted hero sprites & icons.
// Preserves interior whites (Ancião's beard, glossy eye speculars, Velo's silver blades)
// because flood-fill walks inward from image edges matching the sampled background color.

const cutoutCache = new Map<string, Promise<string>>();

export interface CutoutOptions {
  /** 'flood' keeps enclosed whites; 'lacy' removes inner background gaps too (tumbleweed twigs). */
  mode?: 'flood' | 'lacy';
  /** Tolerance for matching sampled corner background color (default 44). */
  tolerance?: number;
  /** Trim empty transparent padding around the sprite so feet align precisely on the ground line. */
  trim?: boolean;
}

export function loadTransparentSprite(src: string, options: CutoutOptions = {}): Promise<string> {
  const mode = options.mode ?? 'flood';
  const tolerance = options.tolerance ?? 44;
  const trim = options.trim ?? true;
  const key = `${mode}:${tolerance}:${trim ? '1' : '0'}:${src}`;
  const existing = cutoutCache.get(key);
  if (existing) return existing;

  const promise = new Promise<string>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(src);
          return;
        }
        ctx.drawImage(img, 0, 0);
        const imgData = ctx.getImageData(0, 0, w, h);
        const data = imgData.data;

        // Sample average background RGB from the 4 corners
        const cornerIdx = [0, (w - 1) * 4, (h - 1) * w * 4, ((h - 1) * w + (w - 1)) * 4];
        let bgR = 0;
        let bgG = 0;
        let bgB = 0;
        for (const ci of cornerIdx) {
          bgR += data[ci];
          bgG += data[ci + 1];
          bgB += data[ci + 2];
        }
        bgR /= 4;
        bgG /= 4;
        bgB /= 4;

        const colorDist = (r: number, g: number, b: number) =>
          Math.hypot(r - bgR, g - bgG, b - bgB);

        if (mode === 'lacy') {
          for (let i = 0; i < data.length; i += 4) {
            const d = colorDist(data[i], data[i + 1], data[i + 2]);
            if (d <= tolerance) {
              data[i + 3] = 0;
            } else if (d <= tolerance + 38) {
              data[i + 3] = Math.round(((d - tolerance) / 38) * 255);
            }
          }
        } else {
          const visited = new Uint8Array(w * h);
          const queue = new Int32Array(w * h);
          let head = 0;
          let tail = 0;

          const enqueue = (x: number, y: number) => {
            if (x < 0 || x >= w || y < 0 || y >= h) return;
            const idx = y * w + x;
            if (visited[idx]) return;
            const p = idx * 4;
            if (colorDist(data[p], data[p + 1], data[p + 2]) <= tolerance) {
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

          // Anti-aliased soft edge feather pass
          for (let y = 1; y < h - 1; y++) {
            for (let x = 1; x < w - 1; x++) {
              const idx = y * w + x;
              const p = idx * 4;
              if (data[p + 3] === 0) continue;
              const touchesBg =
                visited[idx - 1] ||
                visited[idx + 1] ||
                visited[idx - w] ||
                visited[idx + w];
              if (touchesBg) {
                const d = colorDist(data[p], data[p + 1], data[p + 2]);
                if (d < tolerance + 30) {
                  data[p + 3] = Math.max(0, Math.min(225, Math.round(((d - tolerance) / 30) * 225)));
                }
              }
            }
          }
        }

        ctx.putImageData(imgData, 0, 0);

        if (!trim) {
          resolve(canvas.toDataURL('image/png'));
          return;
        }

        let minX = w;
        let minY = h;
        let maxX = 0;
        let maxY = 0;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            if (data[(y * w + x) * 4 + 3] > 24) {
              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
            }
          }
        }

        if (maxX <= minX || maxY <= minY) {
          resolve(canvas.toDataURL('image/png'));
          return;
        }

        const pad = 4;
        const sx = Math.max(0, minX - pad);
        const sy = Math.max(0, minY - pad);
        const sw = Math.min(w - sx, maxX - minX + 1 + pad * 2);
        const sh = Math.min(h - sy, maxY - minY + 1 + pad * 2);

        const out = document.createElement('canvas');
        out.width = sw;
        out.height = sh;
        const outCtx = out.getContext('2d');
        outCtx?.drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);
        resolve(out.toDataURL('image/png'));
      } catch {
        resolve(src);
      }
    };
    img.onerror = () => resolve(src);
    img.src = src;
  });

  cutoutCache.set(key, promise);
  return promise;
}
