import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const portraitCache = new Map<string, string>();
const portraitPending = new Map<string, Promise<string>>();

function renderGlbPortrait(glbUrl: string): Promise<string> {
  const cached = portraitCache.get(glbUrl);
  if (cached) return Promise.resolve(cached);
  const inflight = portraitPending.get(glbUrl);
  if (inflight) return inflight;

  const task = new Promise<string>((resolve, reject) => {
    const loader = new GLTFLoader();
    loader.load(
      glbUrl,
      (gltf) => {
        const size = 192;
        const renderer = new THREE.WebGLRenderer({
          antialias: true,
          alpha: true,
          preserveDrawingBuffer: true,
        });
        renderer.setPixelRatio(1);
        renderer.setSize(size, size);
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.1;

        const scene = new THREE.Scene();
        const pmrem = new THREE.PMREMGenerator(renderer);
        scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
        pmrem.dispose();

        scene.add(new THREE.HemisphereLight(0xffe7c2, 0x2c3c55, 1.35));
        const key = new THREE.DirectionalLight(0xfff1d6, 2.2);
        key.position.set(2.2, 3.0, 3.6);
        scene.add(key);
        const rim = new THREE.DirectionalLight(0xff9c4a, 0.9);
        rim.position.set(-2.2, 1.8, -2.5);
        scene.add(rim);

        const model = gltf.scene;
        model.traverse((obj) => {
          if (!(obj as THREE.Mesh).isMesh) return;
          const m = (obj as THREE.Mesh).material;
          const list = Array.isArray(m) ? m : [m];
          list.forEach((mat) => {
            if ((mat as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
              const std = mat as THREE.MeshStandardMaterial;
              if (std.map) std.map.colorSpace = THREE.SRGBColorSpace;
              if (std.roughnessMap) std.roughness = 1.0;
              if (std.metalnessMap) std.metalness = Math.min(0.55, std.metalness);
            }
          });
        });

        model.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(model);
        const dim = new THREE.Vector3();
        const ctr = new THREE.Vector3();
        box.getSize(dim);
        box.getCenter(ctr);

        const s = 1.4 / Math.max(0.01, dim.y);
        model.scale.setScalar(s);
        model.position.set(-ctr.x * s, -box.min.y * s, -ctr.z * s);
        scene.add(model);

        const cam = new THREE.PerspectiveCamera(34, 1, 0.1, 20);
        // Frame upper body & face nicely in the card portrait square
        cam.position.set(0.28, 1.02, 2.05);
        cam.lookAt(0, 0.86, 0);

        renderer.render(scene, cam);
        const dataUrl = renderer.domElement.toDataURL('image/png');
        portraitCache.set(glbUrl, dataUrl);

        scene.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            (obj as THREE.Mesh).geometry.dispose();
            const mat = (obj as THREE.Mesh).material;
            if (Array.isArray(mat)) mat.forEach((mm) => mm.dispose());
            else mat.dispose();
          }
        });
        renderer.dispose();
        renderer.forceContextLoss();
        resolve(dataUrl);
      },
      undefined,
      (err) => reject(err),
    );
  }).finally(() => {
    portraitPending.delete(glbUrl);
  });

  portraitPending.set(glbUrl, task);
  return task;
}

interface GlbCardPortraitProps {
  glbUrl: string;
  alt: string;
  className?: string;
  fallbackUrl?: string;
}

export function GlbCardPortrait({ glbUrl, alt, className, fallbackUrl }: GlbCardPortraitProps) {
  const [src, setSrc] = useState<string>(() => portraitCache.get(glbUrl) ?? '');

  useEffect(() => {
    let active = true;
    renderGlbPortrait(glbUrl)
      .then((url) => {
        if (active) setSrc(url);
      })
      .catch(() => {
        if (active && fallbackUrl) setSrc(fallbackUrl);
      });
    return () => {
      active = false;
    };
  }, [glbUrl, fallbackUrl]);

  if (!src && !fallbackUrl) {
    return <div className={className} aria-label={alt} />;
  }

  return (
    <img
      src={src || fallbackUrl}
      alt={alt}
      draggable={false}
      className={className}
    />
  );
}
