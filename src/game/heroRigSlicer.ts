// Slices each trimmed transparent 3D CGI hero sprite into aligned layered body parts
// (arms, fists, legs, swords, head, crystal dome, open palm, fireball-free body) so that
// at rest the assembled hero is pixel-identical to the original 3D CGI render, while every
// taunt animates the ACTUAL rendered limbs independently in 3D perspective!

import { loadTransparentSprite } from './spriteCutout';

export interface SlicedPart {
  id: string;
  src: string;
  /** Bounds relative to the full trimmed hero image (0..100%) */
  leftPct: number;
  topPct: number;
  widthPct: number;
  heightPct: number;
  /** CSS transform-origin inside this part (e.g. '82% 20%') */
  origin: string;
  zIndex: number;
}

export interface HeroRigParts {
  fullSrc: string;
  aspect: number; // naturalWidth / naturalHeight of trimmed sprite
  parts: Record<string, SlicedPart>;
}

interface PartSpec {
  id: string;
  /** Normalized crop rect on the trimmed image [x0, y0, x1, y1] (0..1) */
  rect: [number, number, number, number];
  /** Remove this region from the base body layer? (true for clearly detached limbs/weapons/baked fireball) */
  eraseFromBase?: boolean;
  /** Feather radius in pixels inside the crop mask for seamless organic blends */
  feather?: number;
  /** Transform origin inside the cropped box */
  origin: string;
  zIndex: number;
  /** Use an elliptical clip instead of rounded rect (helps shoulders/heads blend smoothly) */
  shape?: 'rect' | 'ellipse';
  /** Expand erase slightly inside base or shrink slightly (default 0) */
  erasePad?: number;
}

const RIG_SPECS: Record<string, PartSpec[]> = {
  // Orbela: stone golem with two massive stone arms/fists cleanly erased from base (crystal glow uses additive overlay!)
  orbela: [
    {
      id: 'leftArm',
      rect: [0.0, 0.21, 0.29, 0.91],
      eraseFromBase: true,
      shape: 'rect',
      feather: 5,
      origin: '84% 16%',
      zIndex: 5,
    },
    {
      id: 'rightArm',
      rect: [0.71, 0.21, 1.0, 0.91],
      eraseFromBase: true,
      shape: 'rect',
      feather: 5,
      origin: '16% 16%',
      zIndex: 5,
    },
  ],

  // Krik: grasshopper warrior with cleanly separated waving arms & hopping legs!
  krik: [
    {
      id: 'leftArm',
      rect: [0.0, 0.44, 0.29, 0.77],
      eraseFromBase: true,
      shape: 'rect',
      feather: 4,
      origin: '84% 14%',
      zIndex: 5,
    },
    {
      id: 'rightArm',
      rect: [0.71, 0.44, 1.0, 0.77],
      eraseFromBase: true,
      shape: 'rect',
      feather: 4,
      origin: '16% 14%',
      zIndex: 5,
    },
    {
      id: 'leftLeg',
      rect: [0.06, 0.66, 0.46, 1.0],
      eraseFromBase: true,
      shape: 'rect',
      feather: 3,
      origin: '72% 10%',
      zIndex: 2,
    },
    {
      id: 'rightLeg',
      rect: [0.54, 0.66, 0.94, 1.0],
      eraseFromBase: true,
      shape: 'rect',
      feather: 3,
      origin: '28% 10%',
      zIndex: 2,
    },
  ],

  // Velo: hooded rogue with two cleanly protruding gleaming silver swords!
  velo: [
    {
      id: 'leftSword',
      rect: [0.0, 0.51, 0.32, 0.82],
      eraseFromBase: true,
      shape: 'rect',
      feather: 3,
      origin: '78% 18%',
      zIndex: 6,
    },
    {
      id: 'rightSword',
      rect: [0.68, 0.51, 1.0, 0.82],
      eraseFromBase: true,
      shape: 'rect',
      feather: 3,
      origin: '22% 18%',
      zIndex: 6,
    },
  ],

  // Tartan: cohesive full-body rig (no duplicate overlapping head/arm!) for crisp zero-glitch bite & shell-thump animations
  tartan: [],

  // Ancião Orin: fire wizard — erases static baked fireball, keeps staffSide & openHand cleanly separated (no duplicate beard!)
  anciao: [
    {
      id: 'bakedFireErase',
      rect: [0.74, 0.16, 1.0, 0.39],
      eraseFromBase: true,
      shape: 'ellipse',
      feather: 6,
      origin: '50% 50%',
      zIndex: 0,
    },
    {
      id: 'staffSide',
      rect: [0.0, 0.03, 0.31, 0.98],
      eraseFromBase: true,
      shape: 'rect',
      feather: 4,
      origin: '84% 48%',
      zIndex: 4,
    },
    {
      id: 'openHand',
      rect: [0.71, 0.39, 1.0, 0.56],
      eraseFromBase: true,
      shape: 'rect',
      feather: 4,
      origin: '14% 68%',
      zIndex: 5,
    },
  ],
};

const rigCache = new Map<string, Promise<HeroRigParts>>();

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function cropPartCanvas(
  srcCanvas: HTMLCanvasElement,
  spec: PartSpec,
): { dataUrl: string; sx: number; sy: number; sw: number; sh: number } {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  const sx = Math.max(0, Math.floor(spec.rect[0] * w));
  const sy = Math.max(0, Math.floor(spec.rect[1] * h));
  const ex = Math.min(w, Math.ceil(spec.rect[2] * w));
  const ey = Math.min(h, Math.ceil(spec.rect[3] * h));
  const sw = Math.max(1, ex - sx);
  const sh = Math.max(1, ey - sy);

  const out = document.createElement('canvas');
  out.width = sw;
  out.height = sh;
  const ctx = out.getContext('2d');
  if (!ctx) return { dataUrl: srcCanvas.toDataURL('image/png'), sx, sy, sw, sh };

  ctx.drawImage(srcCanvas, sx, sy, sw, sh, 0, 0, sw, sh);

  if (spec.shape === 'ellipse') {
    const mask = document.createElement('canvas');
    mask.width = sw;
    mask.height = sh;
    const mctx = mask.getContext('2d');
    if (mctx) {
      const cx = sw / 2;
      const cy = sh / 2;
      const rx = sw / 2;
      const ry = sh / 2;
      const grad = mctx.createRadialGradient(cx, cy, Math.min(rx, ry) * 0.62, cx, cy, Math.max(rx, ry));
      grad.addColorStop(0, 'rgba(255,255,255,1)');
      grad.addColorStop(0.84, 'rgba(255,255,255,1)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      mctx.save();
      mctx.translate(cx, cy);
      mctx.scale(rx / Math.max(1, Math.max(rx, ry)), ry / Math.max(1, Math.max(rx, ry)));
      mctx.translate(-cx, -cy);
      mctx.fillStyle = grad;
      mctx.beginPath();
      mctx.arc(cx, cy, Math.max(rx, ry), 0, Math.PI * 2);
      mctx.fill();
      mctx.restore();
      ctx.globalCompositeOperation = 'destination-in';
      ctx.drawImage(mask, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  return { dataUrl: out.toDataURL('image/png'), sx, sy, sw, sh };
}

export function loadHeroRigParts(
  cardId: string,
  rawSrc: string,
  cutoutTolerance = 42,
): Promise<HeroRigParts> {
  const key = `${cardId}:${cutoutTolerance}:${rawSrc}`;
  const existing = rigCache.get(key);
  if (existing) return existing;

  const promise = (async (): Promise<HeroRigParts> => {
    const trimmedSrc = await loadTransparentSprite(rawSrc, {
      mode: 'flood',
      tolerance: cutoutTolerance,
      trim: true,
    });
    const img = await loadImage(trimmedSrc);
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    const aspect = w / Math.max(1, h);

    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = w;
    srcCanvas.height = h;
    const sctx = srcCanvas.getContext('2d');
    if (!sctx) {
      return {
        fullSrc: trimmedSrc,
        aspect,
        parts: {},
      };
    }
    sctx.drawImage(img, 0, 0);

    const baseCanvas = document.createElement('canvas');
    baseCanvas.width = w;
    baseCanvas.height = h;
    const bctx = baseCanvas.getContext('2d');
    bctx?.drawImage(img, 0, 0);

    const specs = RIG_SPECS[cardId] ?? [];
    const parts: Record<string, SlicedPart> = {};

    for (const spec of specs) {
      const { dataUrl, sx, sy, sw, sh } = cropPartCanvas(srcCanvas, spec);

      if (spec.id !== 'bakedFireErase') {
        parts[spec.id] = {
          id: spec.id,
          src: dataUrl,
          leftPct: (sx / w) * 100,
          topPct: (sy / h) * 100,
          widthPct: (sw / w) * 100,
          heightPct: (sh / h) * 100,
          origin: spec.origin,
          zIndex: spec.zIndex,
        };
      }

      if (spec.eraseFromBase && bctx) {
        const pad = spec.erasePad ?? 0;
        bctx.save();
        bctx.globalCompositeOperation = 'destination-out';
        if (spec.shape === 'ellipse') {
          bctx.beginPath();
          bctx.ellipse(sx + sw / 2, sy + sh / 2, sw / 2 + pad, sh / 2 + pad, 0, 0, Math.PI * 2);
          bctx.fill();
        } else {
          bctx.fillRect(sx - pad, sy - pad, sw + pad * 2, sh + pad * 2);
        }
        bctx.restore();
      }
    }

    // Add the base body layer
    parts.base = {
      id: 'base',
      src: baseCanvas.toDataURL('image/png'),
      leftPct: 0,
      topPct: 0,
      widthPct: 100,
      heightPct: 100,
      origin: '50% 90%',
      zIndex: 3,
    };

    return {
      fullSrc: trimmedSrc,
      aspect,
      parts,
    };
  })();

  rigCache.set(key, promise);
  return promise;
}
