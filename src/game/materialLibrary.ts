/**
 * Global Shared MaterialLibrary & Geometry Merging Cache:
 *  - Generates procedural asphalt, sidewalk paver, brick, window facade, and neon textures ONCE at startup
 *  - Reuses cached MeshStandardMaterial instances across modules to eliminate duplicate GPU uploads
 *  - Provides mergeGroupByMaterial() powered by BufferGeometryUtils.mergeGeometries to cut draw calls
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export interface MaterialLibrary {
  textures: {
    paver: THREE.CanvasTexture;
    brick: THREE.CanvasTexture;
    windowFacade: THREE.CanvasTexture;
    asphaltRough: THREE.CanvasTexture;
    neonStrip: THREE.CanvasTexture;
  };
  materials: {
    sidewalk: THREE.MeshStandardMaterial;
    courtyard: THREE.MeshStandardMaterial;
    brickWall: THREE.MeshStandardMaterial;
    aoBuilding: THREE.MeshStandardMaterial;
    assamRoof: THREE.MeshStandardMaterial;
    waterTank: THREE.MeshStandardMaterial;
    acUnit: THREE.MeshStandardMaterial;
    awningGlow: THREE.MeshStandardMaterial;
    treeTrunk: THREE.MeshStandardMaterial;
    treeCanopy: THREE.MeshStandardMaterial;
    bush: THREE.MeshStandardMaterial;
    parkedCar: THREE.MeshStandardMaterial;
    asphaltRoad: THREE.MeshStandardMaterial;
  };
  dispose: () => void;
}

let cachedInstance: MaterialLibrary | null = null;

function makePaverTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#9aa0a6';
    ctx.fillRect(0, 0, 256, 256);
    const step = 32;
    for (let y = 0; y < 256; y += step) {
      for (let x = 0; x < 256; x += step) {
        const s = 138 + (((x * 13 + y * 29) >> 3) % 28);
        ctx.fillStyle = `rgb(${s},${s - 2},${s - 6})`;
        ctx.fillRect(x + 1, y + 1, step - 2, step - 2);
      }
    }
    ctx.strokeStyle = 'rgba(55,60,65,0.45)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 256; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 256);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(256, i);
      ctx.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeBrickTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#9b644b';
    ctx.fillRect(0, 0, 256, 128);
    for (let y = 0; y < 128; y += 16) {
      const off = (y / 16) % 2 === 0 ? 0 : 16;
      for (let x = -16; x < 256; x += 32) {
        const r = 138 + (((x * 7 + y * 13) >> 2) % 32);
        const g = 74 + (((x * 11 + y * 5) >> 2) % 18);
        const b = 56 + (((x * 5 + y * 17) >> 2) % 14);
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(x + off + 1, y + 1, 30, 14);
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeWindowFacadeTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#d4c6b2';
    ctx.fillRect(0, 0, 256, 256);
    for (let r = 0; r < 6; r++) {
      for (let col = 0; col < 6; col++) {
        const lit = ((r * 7 + col * 13) % 5) === 0;
        ctx.fillStyle = lit ? '#ffe49e' : '#314155';
        ctx.fillRect(col * 42 + 8, r * 42 + 10, 24, 24);
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeAsphaltRoughTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = 'rgb(206,206,206)';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1600; i++) {
      const x = (i * 197) % 256;
      const y = (i * 131) % 256;
      const v = 165 + ((i * 53) % 68);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, 2, 2);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  return t;
}

function makeNeonStripTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 32;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 128, 32);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(4, 10, 120, 12);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function getSharedMaterialLibrary(): MaterialLibrary {
  if (cachedInstance) return cachedInstance;

  const paver = makePaverTex();
  const brick = makeBrickTex();
  const windowFacade = makeWindowFacadeTex();
  const asphaltRough = makeAsphaltRoughTex();
  const neonStrip = makeNeonStripTex();

  cachedInstance = {
    textures: { paver, brick, windowFacade, asphaltRough, neonStrip },
    materials: {
      sidewalk: new THREE.MeshStandardMaterial({ map: paver, color: 0xadb4ba, roughness: 0.9, metalness: 0.04 }),
      courtyard: new THREE.MeshStandardMaterial({ color: 0x898f94, roughness: 0.92, metalness: 0.03 }),
      brickWall: new THREE.MeshStandardMaterial({ map: brick, roughness: 0.88 }),
      aoBuilding: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.84, metalness: 0.08 }),
      assamRoof: new THREE.MeshStandardMaterial({ color: 0x8a3b2e, roughness: 0.62, metalness: 0.32 }),
      waterTank: new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.42, metalness: 0.15 }),
      acUnit: new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.55, metalness: 0.35 }),
      awningGlow: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xffd180,
        emissiveIntensity: 0.85,
        roughness: 0.4,
      }),
      treeTrunk: new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.94 }),
      treeCanopy: new THREE.MeshStandardMaterial({ color: 0x2f6a37, roughness: 0.86 }),
      bush: new THREE.MeshStandardMaterial({ color: 0x3b7a3d, roughness: 0.88 }),
      parkedCar: new THREE.MeshStandardMaterial({ roughness: 0.34, metalness: 0.48 }),
      asphaltRoad: new THREE.MeshStandardMaterial({
        color: 0x3a3f46,
        roughnessMap: asphaltRough,
        roughness: 0.76,
        metalness: 0.14,
        envMapIntensity: 1.15,
      }),
    },
    dispose: () => {
      Object.values(cachedInstance!.textures).forEach((t) => t.dispose());
      Object.values(cachedInstance!.materials).forEach((m) => m.dispose());
      cachedInstance = null;
    },
  };

  return cachedInstance;
}

/** Merge static child meshes sharing identical material UUIDs inside a chunk group to drastically cut draw calls */
export function mergeChunkStaticMeshesByMaterial(group: THREE.Group): number {
  const buckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const toRemove: THREE.Mesh[] = [];

  group.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const rel = new THREE.Matrix4();

  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || (mesh as unknown as THREE.InstancedMesh).isInstancedMesh) return;
    if (Array.isArray(mesh.material)) return;
    if (mesh.userData?.noMerge) return;
    const rawGeo = mesh.geometry;
    if (!rawGeo || !rawGeo.attributes.position) return;
    // Preserve baked vertex-color AO meshes untouched
    if (rawGeo.attributes.color) return;

    const g = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo.clone();
    rel.multiplyMatrices(invRoot, mesh.matrixWorld);
    g.applyMatrix4(rel);
    if (!g.attributes.normal) g.computeVertexNormals();
    // Strip extra optional attributes so mergeGeometries never rejects mixed vertex layouts
    for (const key of Object.keys(g.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv') {
        g.deleteAttribute(key);
      }
    }
    if (!g.attributes.uv) {
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((g.attributes.position.count) * 2), 2));
    }

    const list = buckets.get(mesh.material) ?? [];
    list.push(g);
    buckets.set(mesh.material, list);
    toRemove.push(mesh);
  });

  let savedCalls = 0;
  for (const [mat, geos] of buckets.entries()) {
    if (geos.length < 2) {
      geos[0]?.dispose();
      continue;
    }
    const merged = mergeGeometries(geos, false);
    if (!merged) {
      geos.forEach((g) => g.dispose());
      continue;
    }
    geos.forEach((g) => g.dispose());
    const mergedMesh = new THREE.Mesh(merged, mat);
    mergedMesh.receiveShadow = true;
    mergedMesh.castShadow = false;
    group.add(mergedMesh);
    savedCalls += geos.length - 1;
  }

  for (const m of toRemove) {
    // Only remove meshes that belonged to a multi-mesh merged bucket
    const list = buckets.get(m.material as THREE.Material);
    if (list && list.length >= 2) {
      m.parent?.remove(m);
    }
  }
  return savedCalls;
}

let softParticleTex: THREE.CanvasTexture | null = null;

/** Shared soft radial-gradient sprite texture for THREE.Points (eliminates blocky square particles). */
export function getSoftParticleTexture(): THREE.CanvasTexture {
  if (softParticleTex) return softParticleTex;
  const sz = 64;
  const c = document.createElement('canvas');
  c.width = sz;
  c.height = sz;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(sz * 0.5, sz * 0.5, 0, sz * 0.5, sz * 0.5, sz * 0.5);
    grad.addColorStop(0.0, 'rgba(255,255,255,1.0)');
    grad.addColorStop(0.35, 'rgba(255,255,255,0.75)');
    grad.addColorStop(0.7, 'rgba(255,255,255,0.22)');
    grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, sz, sz);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  softParticleTex = tex;
  return tex;
}
