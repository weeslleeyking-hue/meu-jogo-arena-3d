// Procedural glowing hexagonal energy shield bubble replicating the reference design:
// - Seamless tileable hexagon lattice drawn purely on an offscreen HTML5 Canvas (zero external image)
// - Low center opacity so the hero stays razor-sharp inside + glowing cyan-blue Fresnel rim
// - Luminous glossy glass sheen highlight
// - Matching glowing cyan-white energy ring + soft spark aura on the floor right at the bubble base
// - Slow rotation, subtle breathing pulse, and snappy open animation when shield activates

import * as THREE from 'three';

export interface ShieldBubbleRig {
  dome: THREE.Mesh;
  update: (visible: boolean, elapsed: number, slotIndex: number, outerOpacity?: number) => void;
  dispose: () => void;
}

let _cachedHexTex: THREE.CanvasTexture | null = null;
let _cachedRingTex: THREE.CanvasTexture | null = null;

function getHexLatticeTexture(): THREE.CanvasTexture {
  if (_cachedHexTex) return _cachedHexTex;

  // Seamless flat-top hex grid using exact integer wrapping counts (cols even!)
  const cols = 6;
  const rows = 4;
  const r = 48;
  const dx = 1.5 * r;
  const dy = Math.sqrt(3) * r;
  const w = Math.round(cols * dx);
  const h = Math.round(rows * dy);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  const drawHex = (cx: number, cy: number, radius: number) => {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i;
      const px = cx + Math.cos(a) * radius;
      const py = cy + Math.sin(a) * radius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  };

  // Paint all hexes (plus wrapped boundary copies so UV RepeatWrapping has zero seams)
  const centers: Array<[number, number]> = [];
  for (let c = -1; c <= cols + 1; c++) {
    for (let row = -1; row <= rows + 1; row++) {
      const cx = c * dx;
      const cy = row * dy + (Math.abs(c) % 2 === 1 ? dy * 0.5 : 0);
      centers.push([cx, cy]);
    }
  }

  // Pass 1: Faint glowing inner edge bevel fill (subtle cell structure)
  for (const [cx, cy] of centers) {
    const grad = ctx.createRadialGradient(cx, cy, r * 0.25, cx, cy, r);
    grad.addColorStop(0, 'rgba(30, 155, 255, 0.0)');
    grad.addColorStop(0.75, 'rgba(56, 189, 248, 0.09)');
    grad.addColorStop(1, 'rgba(125, 211, 252, 0.24)');
    drawHex(cx, cy, r * 0.985);
    ctx.fillStyle = grad;
    ctx.fill();
  }

  // Pass 2: Soft wide outer cyan glow along hex borders
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(56, 198, 255, 0.52)';
  ctx.lineWidth = 6.5;
  for (const [cx, cy] of centers) {
    drawHex(cx, cy, r);
    ctx.stroke();
  }

  // Pass 3: Razor-sharp bright cyan-white core wireframe line
  ctx.strokeStyle = 'rgba(220, 248, 255, 0.96)';
  ctx.lineWidth = 2.4;
  for (const [cx, cy] of centers) {
    drawHex(cx, cy, r);
    ctx.stroke();
  }

  // Pass 4: Tiny bright spark dots at each hex corner junction
  ctx.fillStyle = 'rgba(235, 252, 255, 0.92)';
  for (const [cx, cy] of centers) {
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  _cachedHexTex = tex;
  return tex;
}

function getGroundRingTexture(): THREE.CanvasTexture {
  if (_cachedRingTex) return _cachedRingTex;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;

  ctx.clearRect(0, 0, size, size);

  // Soft electric blue aura radiating both inward and outward around the bubble base ring
  const grad = ctx.createRadialGradient(half, half, half * 0.48, half, half, half);
  grad.addColorStop(0.0, 'rgba(56, 189, 248, 0.0)');
  grad.addColorStop(0.42, 'rgba(56, 189, 248, 0.14)');
  grad.addColorStop(0.62, 'rgba(86, 208, 255, 0.65)');
  grad.addColorStop(0.69, 'rgba(230, 250, 255, 1.0)');
  grad.addColorStop(0.75, 'rgba(72, 198, 255, 0.72)');
  grad.addColorStop(0.88, 'rgba(28, 130, 255, 0.22)');
  grad.addColorStop(1.0, 'rgba(28, 130, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Scattered tiny luminous dust sparks clinging around the energy ring base
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2 + Math.sin(i * 19.3) * 0.18;
    const rr = half * (0.66 + (Math.sin(i * 41.7) * 0.5 + 0.5) * 0.24);
    const px = half + Math.cos(a) * rr;
    const py = half + Math.sin(a) * rr;
    const sr = 1.2 + (Math.cos(i * 23.1) * 0.5 + 0.5) * 2.1;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(235, 252, 255, 0.92)' : 'rgba(90, 210, 255, 0.75)';
    ctx.beginPath();
    ctx.arc(px, py, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  _cachedRingTex = tex;
  return tex;
}

export function createShieldBubble(heroHeight: number): ShieldBubbleRig {
  const radius = Math.max(1.24, heroHeight * 0.65);
  // Center sphere so its bottom cuts cleanly into the floor, forming a generous dome from ground to above head
  const centerY = radius * 0.76;
  const baseIntersectR = Math.sqrt(Math.max(0.25, radius * radius - centerY * centerY));

  const hexTex = getHexLatticeTexture();
  const ringTex = getGroundRingTexture();

  // Outer anchor mesh (invisible dummy carrier keeping VolumetricHero.shieldDome typed as THREE.Mesh)
  const geo = new THREE.SphereGeometry(radius, 40, 28);
  const anchorMat = new THREE.MeshBasicMaterial({
    visible: false,
    depthWrite: false,
  });
  const dome = new THREE.Mesh(geo, anchorMat);
  dome.position.y = centerY;
  dome.visible = false;

  // Back hemisphere translucent subtle tint so the hero stands sharply inside a glass-like sphere
  const bubbleMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
    uniforms: {
      uHexMap: { value: hexTex },
      uTime: { value: 0 },
      uOpacity: { value: 1 },
      uRimColor: { value: new THREE.Color(0x6be0ff) },
      uFillColor: { value: new THREE.Color(0x0b7bd6) },
    },
    vertexShader: `
varying vec2 vUv;
varying vec3 vNormalWorld;
varying vec3 vViewDir;
varying float vLocalY;
void main() {
  vUv = uv;
  vLocalY = position.y;
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vNormalWorld = normalize(mat3(modelMatrix) * normal);
  vViewDir = normalize(cameraPosition - worldPos.xyz);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`,
    fragmentShader: `
uniform sampler2D uHexMap;
uniform float uTime;
uniform float uOpacity;
uniform vec3 uRimColor;
uniform vec3 uFillColor;
varying vec2 vUv;
varying vec3 vNormalWorld;
varying vec3 vViewDir;
varying float vLocalY;

void main() {
  // Smooth bottom clip cleanly at floor level
  if (vLocalY < -${centerY.toFixed(3)}) discard;

  vec3 n = normalize(vNormalWorld);
  vec3 v = normalize(vViewDir);
  float ndv = clamp(abs(dot(n, v)), 0.0, 1.0);
  float fresnel = pow(1.0 - ndv, 2.15);
  float rimSharp = pow(1.0 - ndv, 4.2);

  // Tile seamless hexagon lattice evenly across sphere circumference
  vec2 hexUv = vUv * vec2(2.6, 1.65);
  hexUv.x += uTime * 0.018;
  vec4 hexSample = texture2D(uHexMap, hexUv);
  float hexAlpha = hexSample.a;

  // Glossy curved upper-left highlight sheen matching the reference glass dome
  vec3 lightDir = normalize(vec3(-0.55, 0.72, 0.42));
  vec3 halfVec = normalize(lightDir + v);
  float spec = pow(max(dot(n, halfVec), 0.0), 42.0) * 0.55;

  // Bright base contact glow right where the dome meets the arena floor
  float floorProx = 1.0 - smoothstep(-${centerY.toFixed(3)}, -${(centerY - 0.34).toFixed(3)}, vLocalY);

  // Low transparent fill in center (clear view of hero!) + bright glowing hex edges & rim
  float baseAlpha = 0.07 + fresnel * 0.44 + hexAlpha * (0.28 + 0.52 * fresnel) + floorProx * 0.45 + spec * 0.45;
  float alpha = clamp(baseAlpha, 0.0, 0.92) * uOpacity;

  vec3 hexGlowCol = mix(uRimColor, vec3(0.88, 0.98, 1.0), clamp(rimSharp + spec * 0.6 + floorProx * 0.45, 0.0, 1.0));
  vec3 col = uFillColor * (0.35 + fresnel * 0.65);
  col += hexGlowCol * (hexAlpha * (0.65 + 0.95 * fresnel) + fresnel * 0.72 + rimSharp * 0.55 + floorProx * 0.65 + spec);

  gl_FragColor = vec4(col, alpha);
}
`,
  });

  const hexSphere = new THREE.Mesh(geo, bubbleMat);
  hexSphere.renderOrder = 20;
  dome.add(hexSphere);

  // Glowing cyan-white base ring resting flat on the sand right where the dome touches the floor
  const ringPlaneSize = baseIntersectR * 3.15;
  const ringGeo = new THREE.PlaneGeometry(ringPlaneSize, ringPlaneSize);
  const ringMat = new THREE.MeshBasicMaterial({
    map: ringTex,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const groundRing = new THREE.Mesh(ringGeo, ringMat);
  groundRing.rotation.x = -Math.PI / 2;
  groundRing.position.y = -centerY + 0.06;
  groundRing.renderOrder = 22;
  dome.add(groundRing);

  let wasVisible = false;
  let openAnim = 0; // 0 -> 1 snappy open curve
  let lastElapsed = -1;

  const update = (visible: boolean, elapsed: number, slotIndex: number, outerOpacity = 1) => {
    const dt = lastElapsed < 0 ? 0.016 : Math.min(0.05, Math.max(0.001, elapsed - lastElapsed));
    lastElapsed = elapsed;

    const show = visible && outerOpacity > 0.03;
    if (show && !wasVisible) {
      openAnim = 0;
    }
    wasVisible = show;
    dome.visible = show;
    if (!show) return;

    // Snappy open pop-in animation (~0.26s)
    openAnim = Math.min(1, openAnim + dt / 0.26);
    const popScale =
      openAnim < 1
        ? 0.25 + 0.79 * (1 - Math.pow(1 - openAnim, 3))
        : 1.0 + Math.sin(elapsed * 2.1 + slotIndex * 1.1) * 0.012;

    dome.scale.setScalar(popScale);

    // Gentle pulse + slow rotation of the hexagonal lattice
    const pulse = 0.92 + Math.sin(elapsed * 2.4 + slotIndex * 1.1) * 0.08;
    const fadeIn = Math.min(1, openAnim * 1.6);

    bubbleMat.uniforms.uTime.value = elapsed;
    bubbleMat.uniforms.uOpacity.value = pulse * fadeIn * outerOpacity;
    hexSphere.rotation.y = elapsed * 0.18;

    ringMat.opacity = (0.86 + Math.sin(elapsed * 2.8 + slotIndex) * 0.1) * fadeIn * outerOpacity;
    groundRing.rotation.z = -elapsed * 0.14;
  };

  const dispose = () => {
    geo.dispose();
    anchorMat.dispose();
    bubbleMat.dispose();
    ringGeo.dispose();
    ringMat.dispose();
  };

  return { dome, update, dispose };
}

// =============================================================================
// ESCUDO DE BRASAS (Ancião Orin) — Red Spiked Hex Energy Shield!
// Replicates the fiery crimson/orange hex dome with outward crystal spikes,
// glowing fiery base ring, rising activation flames, and progressive cracks
// as shield value drops from 600 -> 0.
// =============================================================================

export interface EmberShieldRig {
  group: THREE.Group;
  update: (
    emberValue: number,
    emberMax: number,
    elapsed: number,
    slotIndex: number,
    outerOpacity?: number,
  ) => void;
  dispose: () => void;
}

let _cachedEmberRingTex: THREE.CanvasTexture | null = null;
let _cachedCrackTex: THREE.CanvasTexture | null = null;

function getEmberGroundRingTexture(): THREE.CanvasTexture {
  if (_cachedEmberRingTex) return _cachedEmberRingTex;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;

  ctx.clearRect(0, 0, size, size);

  const grad = ctx.createRadialGradient(half, half, half * 0.45, half, half, half);
  grad.addColorStop(0.0, 'rgba(255, 60, 20, 0.0)');
  grad.addColorStop(0.42, 'rgba(255, 50, 15, 0.16)');
  grad.addColorStop(0.62, 'rgba(255, 90, 25, 0.72)');
  grad.addColorStop(0.69, 'rgba(255, 220, 120, 1.0)');
  grad.addColorStop(0.76, 'rgba(255, 70, 20, 0.75)');
  grad.addColorStop(0.9, 'rgba(200, 20, 10, 0.25)');
  grad.addColorStop(1.0, 'rgba(180, 10, 0, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2 + Math.sin(i * 15.7) * 0.18;
    const rr = half * (0.64 + (Math.sin(i * 33.1) * 0.5 + 0.5) * 0.28);
    const px = half + Math.cos(a) * rr;
    const py = half + Math.sin(a) * rr;
    const sr = 1.4 + (Math.cos(i * 21.7) * 0.5 + 0.5) * 2.4;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 235, 140, 0.95)' : 'rgba(255, 95, 25, 0.8)';
    ctx.beginPath();
    ctx.arc(px, py, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  _cachedEmberRingTex = tex;
  return tex;
}

function getCrackTexture(): THREE.CanvasTexture {
  if (_cachedCrackTex) return _cachedCrackTex;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  // Branching fracture lines drawn procedurally so low-HP ember shields visibly crack
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  ctx.strokeStyle = 'rgba(255, 240, 180, 0.95)';
  ctx.lineCap = 'round';
  for (let i = 0; i < 16; i++) {
    let x = rand() * size;
    let y = rand() * size;
    let angle = rand() * Math.PI * 2;
    ctx.lineWidth = 1.8 + rand() * 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    const steps = 4 + Math.floor(rand() * 4);
    for (let s = 0; s < steps; s++) {
      angle += (rand() - 0.5) * 1.1;
      x += Math.cos(angle) * (14 + rand() * 20);
      y += Math.sin(angle) * (14 + rand() * 20);
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  _cachedCrackTex = tex;
  return tex;
}

export function createEmberShield(heroHeight: number): EmberShieldRig {
  const radius = Math.max(1.26, heroHeight * 0.66);
  const centerY = radius * 0.76;
  const baseIntersectR = Math.sqrt(Math.max(0.25, radius * radius - centerY * centerY));

  const hexTex = getHexLatticeTexture();
  const ringTex = getEmberGroundRingTexture();
  const crackTex = getCrackTexture();

  const group = new THREE.Group();
  group.visible = false;

  const domeHolder = new THREE.Group();
  domeHolder.position.y = centerY;
  group.add(domeHolder);

  const geo = new THREE.SphereGeometry(radius, 40, 28);
  const bubbleMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
    uniforms: {
      uHexMap: { value: hexTex },
      uCrackMap: { value: crackTex },
      uTime: { value: 0 },
      uOpacity: { value: 1 },
      uDamageFrac: { value: 0 },
    },
    vertexShader: `
varying vec2 vUv;
varying vec3 vNormalWorld;
varying vec3 vViewDir;
varying float vLocalY;
void main() {
  vUv = uv;
  vLocalY = position.y;
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vNormalWorld = normalize(mat3(modelMatrix) * normal);
  vViewDir = normalize(cameraPosition - worldPos.xyz);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`,
    fragmentShader: `
uniform sampler2D uHexMap;
uniform sampler2D uCrackMap;
uniform float uTime;
uniform float uOpacity;
uniform float uDamageFrac;
varying vec2 vUv;
varying vec3 vNormalWorld;
varying vec3 vViewDir;
varying float vLocalY;

void main() {
  if (vLocalY < -${centerY.toFixed(3)}) discard;

  vec3 n = normalize(vNormalWorld);
  vec3 v = normalize(vViewDir);
  float ndv = clamp(abs(dot(n, v)), 0.0, 1.0);
  float fresnel = pow(1.0 - ndv, 2.05);
  float rimSharp = pow(1.0 - ndv, 3.8);

  vec2 hexUv = vUv * vec2(2.6, 1.65);
  hexUv.x -= uTime * 0.015;
  float hexAlpha = texture2D(uHexMap, hexUv).a;

  // Dynamic fractures spread and glow hotter as shield value drains toward 0!
  float crackRaw = texture2D(uCrackMap, vUv * vec2(1.8, 1.4)).a;
  float crackVisible = smoothstep(0.08, 0.85, uDamageFrac * 1.15) * crackRaw;

  float floorProx = 1.0 - smoothstep(-${centerY.toFixed(3)}, -${(centerY - 0.36).toFixed(3)}, vLocalY);

  float alpha = clamp(
    0.08 + fresnel * 0.48 + hexAlpha * (0.30 + 0.50 * fresnel) + floorProx * 0.48 + crackVisible * 0.65,
    0.0,
    0.94
  ) * uOpacity;

  vec3 fillCol = vec3(0.75, 0.08, 0.02);
  vec3 edgeCol = mix(vec3(1.0, 0.25, 0.05), vec3(1.0, 0.82, 0.32), clamp(rimSharp * 0.85 + floorProx * 0.65 + crackVisible, 0.0, 1.0));
  vec3 col = fillCol * (0.4 + fresnel * 0.7)
           + edgeCol * (hexAlpha * (0.7 + 0.9 * fresnel) + fresnel * 0.8 + rimSharp * 0.6 + floorProx * 0.7 + crackVisible * 1.3);

  gl_FragColor = vec4(col, alpha);
}
`,
  });

  const hexSphere = new THREE.Mesh(geo, bubbleMat);
  hexSphere.renderOrder = 21;
  domeHolder.add(hexSphere);

  // Sharp fiery crimson crystal spikes erupting radially outward from the dome surface!
  const spikeGeo = new THREE.ConeGeometry(0.14, 0.48, 5);
  spikeGeo.translate(0, 0.22, 0);
  const spikeMat = new THREE.MeshStandardMaterial({
    color: 0xff2b12,
    emissive: 0xff5a12,
    emissiveIntensity: 0.95,
    transparent: true,
    opacity: 0.88,
    roughness: 0.22,
    metalness: 0.15,
    depthWrite: false,
  });
  const spikes: THREE.Mesh[] = [];
  const _up = new THREE.Vector3(0, 1, 0);
  const _dir = new THREE.Vector3();

  // Ring of dramatic spikes along outer upper & side rim silhouette matching reference image
  const spikeDefs: Array<[number, number, number]> = [
    [0.08, 0.88, 1.05],
    [0.62, 0.78, 0.95],
    [1.18, 0.95, 1.15],
    [1.76, 0.72, 0.88],
    [2.38, 0.85, 1.08],
    [2.98, 0.92, 1.12],
    [3.52, 0.76, 0.92],
    [4.12, 0.9, 1.14],
    [4.74, 0.78, 0.96],
    [5.36, 0.92, 1.05],
    [5.85, 0.74, 0.9],
    // Side silhouette mid-height spikes
    [0.12, 0.28, 1.18],
    [0.92, 0.18, 1.05],
    [1.92, 0.34, 1.1],
    [2.82, 0.22, 1.15],
    [3.78, 0.3, 1.08],
    [4.88, 0.2, 1.12],
    [5.65, 0.32, 1.05],
  ];
  for (const [theta, elev, scaleMult] of spikeDefs) {
    const phi = elev; // elevation above equator
    _dir.set(
      Math.cos(phi) * Math.cos(theta),
      Math.sin(phi),
      Math.cos(phi) * Math.sin(theta),
    ).normalize();
    const sp = new THREE.Mesh(spikeGeo, spikeMat);
    sp.position.copy(_dir).multiplyScalar(radius * 0.96);
    sp.quaternion.setFromUnitVectors(_up, _dir);
    sp.scale.setScalar(scaleMult);
    sp.userData.baseScale = scaleMult;
    sp.renderOrder = 22;
    domeHolder.add(sp);
    spikes.push(sp);
  }

  // Fiery glowing base energy ring resting flat on the arena sand
  const ringPlaneSize = baseIntersectR * 3.25;
  const ringGeo = new THREE.PlaneGeometry(ringPlaneSize, ringPlaneSize);
  const ringMat = new THREE.MeshBasicMaterial({
    map: ringTex,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const groundRing = new THREE.Mesh(ringGeo, ringMat);
  groundRing.rotation.x = -Math.PI / 2;
  groundRing.position.y = 0.065;
  groundRing.renderOrder = 23;
  group.add(groundRing);

  // Rising activation flame tongues bursting upward when Escudo de Brasas triggers!
  const flameGeo = new THREE.ConeGeometry(0.11, 0.55, 6);
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0xff7b1c,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flames: Array<{ mesh: THREE.Mesh; angle: number; speed: number; offset: number }> = [];
  for (let i = 0; i < 14; i++) {
    const fm = new THREE.Mesh(flameGeo, flameMat.clone());
    fm.visible = false;
    fm.renderOrder = 24;
    group.add(fm);
    flames.push({
      mesh: fm,
      angle: (i / 14) * Math.PI * 2,
      speed: 2.0 + (i % 3) * 0.55,
      offset: (i % 5) * 0.07,
    });
  }

  let wasActive = false;
  let openAnim = 0;
  let flameBurstAge = 99;
  let lastElapsed = -1;

  const update = (
    emberValue: number,
    emberMax: number,
    elapsed: number,
    slotIndex: number,
    outerOpacity = 1,
  ) => {
    const dt = lastElapsed < 0 ? 0.016 : Math.min(0.05, Math.max(0.001, elapsed - lastElapsed));
    lastElapsed = elapsed;

    const show = emberValue > 0 && outerOpacity > 0.03;
    if (show && !wasActive) {
      openAnim = 0;
      flameBurstAge = 0;
    }
    wasActive = show;
    group.visible = show;
    if (!show) return;

    const ratio = Math.max(0, Math.min(1, emberValue / Math.max(1, emberMax)));
    const damageFrac = 1 - ratio;

    openAnim = Math.min(1, openAnim + dt / 0.28);
    const popScale =
      openAnim < 1
        ? 0.25 + 0.8 * (1 - Math.pow(1 - openAnim, 3))
        : 1.0 + Math.sin(elapsed * 2.5 + slotIndex) * 0.014;
    domeHolder.scale.setScalar(popScale);

    // Shield gets weaker & more cracked as remaining value drains from 600 -> 0
    const strengthFade = 0.42 + ratio * 0.58;
    const pulse = 0.92 + Math.sin(elapsed * 3.0 + slotIndex * 1.1) * 0.08;
    const fadeIn = Math.min(1, openAnim * 1.6);

    bubbleMat.uniforms.uTime.value = elapsed;
    bubbleMat.uniforms.uDamageFrac.value = damageFrac;
    bubbleMat.uniforms.uOpacity.value = strengthFade * pulse * fadeIn * outerOpacity;
    domeHolder.rotation.y = elapsed * 0.22;

    spikeMat.opacity = (0.35 + ratio * 0.55) * fadeIn * outerOpacity;
    spikeMat.emissiveIntensity = (0.5 + ratio * 0.65) * pulse;
    for (const sp of spikes) {
      const base = (sp.userData.baseScale as number) ?? 1;
      sp.scale.setScalar(base * (0.62 + ratio * 0.42));
    }

    ringMat.opacity = (0.45 + ratio * 0.5) * pulse * fadeIn * outerOpacity;
    groundRing.rotation.z = elapsed * 0.2;

    // Step rising flame tongues on activation
    if (flameBurstAge < 0.95) {
      flameBurstAge += dt;
      for (const f of flames) {
        const ft = (flameBurstAge - f.offset) / 0.62;
        if (ft <= 0 || ft >= 1) {
          f.mesh.visible = false;
          continue;
        }
        f.mesh.visible = true;
        const rr = baseIntersectR * (0.95 + ft * 0.25);
        f.mesh.position.set(
          Math.cos(f.angle + ft * 0.4) * rr,
          0.18 + ft * (heroHeight * 1.15),
          Math.sin(f.angle + ft * 0.4) * rr,
        );
        const s = Math.sin(ft * Math.PI);
        f.mesh.scale.set(0.8 * s + 0.2, 1.3 * s + 0.3, 0.8 * s + 0.2);
        (f.mesh.material as THREE.MeshBasicMaterial).opacity = s * 0.92 * outerOpacity;
      }
    } else {
      for (const f of flames) f.mesh.visible = false;
    }
  };

  const dispose = () => {
    geo.dispose();
    bubbleMat.dispose();
    spikeGeo.dispose();
    spikeMat.dispose();
    ringGeo.dispose();
    ringMat.dispose();
    flameGeo.dispose();
    flameMat.dispose();
    for (const f of flames) (f.mesh.material as THREE.Material).dispose();
  };

  return { group, update, dispose };
}
