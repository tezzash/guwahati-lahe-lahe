/**
 * Authentic Guwahati, Assam Environmental Horizon & River System:
 *  - Seamless procedural wave normal map (animated scroll)
 *  - Muddy-silver Brahmaputra River expanse curving cleanly north of the urban grid
 *  - Animated distant Assam IWT river ferries with dusk-lit upper decks
 *  - Lush, misty green surrounding hills outside the urban grid:
 *      • Nilachal Hill (west) crowned with multi-tiered Kamakhya-style domed shikhara temple
 *      • Narakasur Hill (south) & Nabagraha / Kharghuli Hills (east)
 *      • North Guwahati / Agyathuri Ridge (far bank) & Umananda Island (mid-river)
 *  - Hundreds of InstancedMesh tropical hill trees grounded flush on hill slopes
 *  - Soft drifting translucent hill-mist ribbons
 */
import * as THREE from 'three';
import type { PanBazarRoadGraph } from './panBazarGraph';

export interface GuwahatiEnvironmentBuild {
  group: THREE.Group;
  riverWaterMat: THREE.MeshStandardMaterial;
  pondWaterMat: THREE.MeshStandardMaterial;
  riverNormalMap: THREE.CanvasTexture;
  stats: {
    hillCount: number;
    hillTrees: number;
    distantFerries: number;
    templeSilhouettes: number;
    mistBands: number;
  };
  update: (simTime: number, timeOfDay: number, rainIntensity: number) => void;
  dispose: () => void;
}

/** Generates a seamless tileable gentle river wave normal map in linear space. */
export function makeWaveNormalMap(size = 256): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    const img = ctx.createImageData(size, size);
    const data = img.data;
    const h = (u: number, v: number): number => {
      const a = u * Math.PI * 2;
      const b = v * Math.PI * 2;
      return (
        Math.sin(a * 2 + b * 1) * 0.34 +
        Math.cos(a * 4 - b * 3) * 0.22 +
        Math.sin(a * 6 + b * 5) * 0.14 +
        Math.cos(a * 3 + b * 7) * 0.11 +
        Math.sin(a * 9 - b * 4) * 0.08
      );
    };
    const eps = 1 / size;
    const strength = 2.6;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const v = y / size;
        const hx = h(u + eps, v) - h(u - eps, v);
        const hy = h(u, v + eps) - h(u, v - eps);
        const nx = -hx * strength;
        const ny = -hy * strength;
        const nz = 1.0;
        const invLen = 1 / Math.hypot(nx, ny, nz);
        const idx = (y * size + x) * 4;
        data[idx] = Math.round(((nx * invLen) * 0.5 + 0.5) * 255);
        data[idx + 1] = Math.round(((ny * invLen) * 0.5 + 0.5) * 255);
        data[idx + 2] = Math.round(((nz * invLen) * 0.5 + 0.5) * 255);
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  // Normal maps MUST remain linear (NoColorSpace)
  return tex;
}

/** Deterministic pseudo-random helper */
function hash2(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/** Smooth multi-octave organic ridge height helper */
function ridgeFbm(x: number, z: number): number {
  return (
    Math.sin(x * 0.0042 + z * 0.0021) * 0.42 +
    Math.cos(x * 0.0079 - z * 0.0063) * 0.28 +
    Math.sin(x * 0.015 + z * 0.012) * 0.17 +
    Math.cos(x * 0.029 - z * 0.024) * 0.08
  );
}

interface HillSpec {
  name: string;
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  height: number;
  temple?: boolean;
  templeScale?: number;
  tintBase: number;
  tintTop: number;
}

function sampleHillY(h: HillSpec, wx: number, wz: number): number {
  const dx = (wx - h.cx) / h.rx;
  const dz = (wz - h.cz) / h.rz;
  const d2 = dx * dx + dz * dz;
  if (d2 >= 1.0) return -0.8;
  const falloff = Math.pow(1 - d2, 1.48);
  const organic = 0.84 + 0.26 * ridgeFbm(wx - h.cx * 0.2, wz + h.cz * 0.2);
  return Math.max(-0.6, h.height * falloff * organic - 0.6);
}

function buildHillMesh(h: HillSpec, segs: number): { mesh: THREE.Mesh; peakY: number } {
  const geo = new THREE.PlaneGeometry(h.rx * 2.1, h.rz * 2.1, segs, segs);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cBase = new THREE.Color(h.tintBase);
  const cTop = new THREE.Color(h.tintTop);
  const cRock = new THREE.Color(0x63675b);
  const cTmp = new THREE.Color();

  let peakY = 0;
  for (let i = 0; i < pos.count; i++) {
    const lx = pos.getX(i);
    const lz = pos.getZ(i);
    const wx = h.cx + lx;
    const wz = h.cz + lz;
    const y = sampleHillY(h, wx, wz);
    pos.setY(i, y);
    if (y > peakY) peakY = y;

    const elevT = Math.max(0, Math.min(1, y / Math.max(1, h.height * 0.88)));
    const rockNoise = Math.max(0, Math.sin(wx * 0.031) * Math.cos(wz * 0.027));
    cTmp.copy(cBase).lerp(cTop, elevT);
    if (elevT > 0.35 && elevT < 0.78 && rockNoise > 0.62) {
      cTmp.lerp(cRock, (rockNoise - 0.62) * 0.9);
    }
    colors[i * 3] = cTmp.r;
    colors[i * 3 + 1] = cTmp.g;
    colors[i * 3 + 2] = cTmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.35,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(h.cx, 0, h.cz);
  mesh.name = h.name;
  mesh.frustumCulled = true;
  mesh.receiveShadow = false;
  mesh.castShadow = false;
  return { mesh, peakY };
}

/**
 * Multi-part Nilachal-style Assamese beehive-domed shikhara temple (inspired by Kamakhya Temple)
 * with cream plastered body, ribbed terracotta dome, golden kalasha finial, and warm sanctum halo.
 */
function buildKamakhyaTemple(scale: number, sanctumGlowMat: THREE.MeshBasicMaterial): THREE.Group {
  const g = new THREE.Group();
  const plinthMat = new THREE.MeshStandardMaterial({ color: 0xbda78a, roughness: 0.9 });
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xf4e8d1, roughness: 0.86 });
  const domeMat = new THREE.MeshStandardMaterial({ color: 0xd9c2a3, roughness: 0.82 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x9c4632, roughness: 0.84 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xf5c542, roughness: 0.25, metalness: 0.85 });

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(22, 4.5, 16), plinthMat);
  plinth.position.y = 2.0;
  g.add(plinth);

  // Main mandapa hall (sloped red Nilachal roof)
  const hall = new THREE.Mesh(new THREE.BoxGeometry(15, 7.5, 11.5), bodyMat);
  hall.position.set(-2.5, 7.6, 0);
  g.add(hall);
  const hallRoof = new THREE.Mesh(new THREE.ConeGeometry(10.8, 5.2, 4), roofMat);
  hallRoof.rotation.y = Math.PI / 4;
  hallRoof.scale.set(1.18, 1.0, 0.9);
  hallRoof.position.set(-2.5, 13.8, 0);
  g.add(hallRoof);

  // Iconic Kamakhya beehive-shaped Nilachal shikhara dome
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 6.4, 9.5, 12), bodyMat);
  drum.position.set(6.5, 8.8, 0);
  g.add(drum);
  const domePts: THREE.Vector2[] = [
    new THREE.Vector2(0.01, 14.5),
    new THREE.Vector2(1.4, 13.4),
    new THREE.Vector2(3.6, 10.6),
    new THREE.Vector2(5.1, 6.5),
    new THREE.Vector2(5.8, 0.0),
  ];
  const dome = new THREE.Mesh(new THREE.LatheGeometry(domePts, 14), domeMat);
  dome.position.set(6.5, 13.2, 0);
  g.add(dome);

  // Secondary smaller domes (Assamese pancharatna cluster silhouette)
  for (const [ox, oz] of [[-7.2, 3.8], [-7.2, -3.8]] as const) {
    const subDome = new THREE.Mesh(new THREE.SphereGeometry(2.8, 10, 8), domeMat);
    subDome.scale.set(1, 1.35, 1);
    subDome.position.set(ox, 11.2, oz);
    g.add(subDome);
    const subGold = new THREE.Mesh(new THREE.ConeGeometry(0.65, 3.2, 8), goldMat);
    subGold.position.set(ox, 16.0, oz);
    g.add(subGold);
  }

  // Golden Kalasha spire & trident finial
  const spire = new THREE.Mesh(new THREE.ConeGeometry(1.45, 7.6, 10), goldMat);
  spire.position.set(6.5, 31.2, 0);
  g.add(spire);
  const orb = new THREE.Mesh(new THREE.SphereGeometry(1.25, 10, 8), goldMat);
  orb.position.set(6.5, 27.6, 0);
  g.add(orb);

  // Warm dusk sanctum halo ring visible across the city horizon
  const halo = new THREE.Mesh(new THREE.SphereGeometry(6.2, 10, 8), sanctumGlowMat);
  halo.position.set(6.5, 16.5, 0);
  g.add(halo);

  g.scale.setScalar(scale);
  return g;
}

/** Composite distant Assam IWT steel river ferry with lit cabin deck windows */
function buildDistantFerry(hullHex: number, winGlowMat: THREE.MeshBasicMaterial): THREE.Group {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: hullHex, roughness: 0.65, metalness: 0.25 });
  const deckMat = new THREE.MeshStandardMaterial({ color: 0xebe8df, roughness: 0.78 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x20405b, roughness: 0.72 });

  const hull = new THREE.Mesh(new THREE.BoxGeometry(8.5, 2.2, 26), hullMat);
  hull.position.y = 0.85;
  g.add(hull);
  const bow = new THREE.Mesh(new THREE.ConeGeometry(4.4, 7.2, 4), hullMat);
  bow.rotation.x = Math.PI / 2;
  bow.rotation.y = Math.PI / 4;
  bow.scale.set(1.36, 0.38, 1.0);
  bow.position.set(0, 0.85, 16.2);
  g.add(bow);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(7.2, 3.6, 17.5), deckMat);
  cabin.position.set(0, 3.5, -0.5);
  g.add(cabin);
  const glowBand = new THREE.Mesh(new THREE.BoxGeometry(7.5, 1.05, 15.8), winGlowMat);
  glowBand.position.set(0, 3.9, -0.5);
  g.add(glowBand);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.45, 18.6), roofMat);
  roof.position.set(0, 5.45, -0.5);
  g.add(roof);
  const wheelhouse = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.4, 5.4), deckMat);
  wheelhouse.position.set(0, 6.7, 3.8);
  g.add(wheelhouse);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 4.8, 6), hullMat);
  mast.position.set(0, 9.6, 4.2);
  g.add(mast);

  // Subtle silvery wake foam chevron behind stern
  const wakeMat = new THREE.MeshBasicMaterial({
    color: 0xe6eceb,
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const wakeGeo = new THREE.PlaneGeometry(14, 34);
  wakeGeo.rotateX(-Math.PI / 2);
  const wake = new THREE.Mesh(wakeGeo, wakeMat);
  wake.position.set(0, 0.14, -27);
  g.add(wake);

  return g;
}

export function createGuwahatiEnvironment(_graph: PanBazarRoadGraph): GuwahatiEnvironmentBuild {
  const root = new THREE.Group();
  root.name = 'guwahati_authentic_environment';
  const disposables: Array<{ dispose: () => void }> = [];

  // ── 1. Muddy-Silver Brahmaputra River & Pond Normal-Mapped Water ────────────
  const riverNormalMap = makeWaveNormalMap(256);
  riverNormalMap.repeat.set(28, 12);
  disposables.push(riverNormalMap);

  const pondNormalMap = makeWaveNormalMap(128);
  pondNormalMap.repeat.set(5, 5);
  disposables.push(pondNormalMap);

  const riverWaterMat = new THREE.MeshStandardMaterial({
    color: 0x7b7a6c, // authentic muddy-silver Assam Brahmaputra silt tone
    normalMap: riverNormalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.24,
    metalness: 0.34,
    envMapIntensity: 0.92,
    side: THREE.DoubleSide,
  });
  const pondWaterMat = new THREE.MeshStandardMaterial({
    color: 0x456862, // calmer mossy-silver Dighalipukhuri water
    normalMap: pondNormalMap,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughness: 0.2,
    metalness: 0.3,
    envMapIntensity: 0.85,
    side: THREE.DoubleSide,
  });
  disposables.push(riverWaterMat, pondWaterMat);

  // Wide sweeping Brahmaputra main channel north of the Guwahati city grid
  const riverShape = new THREE.Shape();
  // Curved natural south riverbank hugging safely outside northern city roads
  const southBank: Array<[number, number]> = [
    [-4600, 420],
    [-2600, 120],
    [-1960, -140],
    [-1320, -680],
    [-920, -1420],
    [-480, -1620],
    [160, -1580],
    [820, -1640],
    [1680, -1820],
    [2550, -1960],
    [3520, -2160],
    [4800, -2420],
    [6200, -2460],
  ];
  riverShape.moveTo(southBank[0][0], -southBank[0][1]);
  for (let i = 1; i < southBank.length; i++) {
    riverShape.lineTo(southBank[i][0], -southBank[i][1]);
  }
  riverShape.lineTo(6200, 4400);
  riverShape.lineTo(-4600, 4400);
  riverShape.closePath();

  const riverGeo = new THREE.ShapeGeometry(riverShape, 1);
  riverGeo.rotateX(-Math.PI / 2);
  // Assign clean world-scaled UVs so normal map ripples stay even everywhere
  const rPos = riverGeo.attributes.position;
  const rUv = new Float32Array(rPos.count * 2);
  for (let i = 0; i < rPos.count; i++) {
    rUv[i * 2] = rPos.getX(i) / 480;
    rUv[i * 2 + 1] = rPos.getZ(i) / 480;
  }
  riverGeo.setAttribute('uv', new THREE.BufferAttribute(rUv, 2));
  riverGeo.computeVertexNormals();
  const riverMesh = new THREE.Mesh(riverGeo, riverWaterMat);
  riverMesh.position.y = 0.06;
  riverMesh.name = 'brahmaputra_wide_river';
  riverMesh.receiveShadow = false;
  root.add(riverMesh);
  disposables.push(riverGeo);

  // Subtle muddy sandbar bank (char) strip curving along the far northern shoal
  const sandMat = new THREE.MeshStandardMaterial({ color: 0xb9aa8c, roughness: 0.96, metalness: 0.0 });
  const sandBarGeo = new THREE.CylinderGeometry(165, 220, 2.2, 16);
  const sandBar = new THREE.Mesh(sandBarGeo, sandMat);
  sandBar.scale.set(2.4, 1, 0.55);
  sandBar.position.set(1120, 0.25, -2420);
  root.add(sandBar);
  disposables.push(sandMat, sandBarGeo);

  // ── 2. Distant Animated River Ferries on the Brahmaputra ───────────────────
  const ferryGlowMat = new THREE.MeshBasicMaterial({ color: 0xffe49e });
  disposables.push(ferryGlowMat);
  const ferries: Array<{ grp: THREE.Group; baseX: number; baseZ: number; span: number; dir: number; speed: number; ph: number }> = [];
  const ferrySpecs = [
    { x: -120, z: -1980, span: 980, dir: 1, speed: 12.5, col: 0x166552 },
    { x: 640, z: -2220, span: 1200, dir: -1, speed: 10.2, col: 0x1e4e8c },
    { x: -940, z: -1860, span: 760, dir: 1, speed: 11.4, col: 0x92400e },
    { x: 1850, z: -2420, span: 1100, dir: -1, speed: 13.0, col: 0x1f5f5b },
    { x: -1580, z: -1120, span: 620, dir: 1, speed: 9.0, col: 0x2563eb },
  ];
  ferrySpecs.forEach((fs, idx) => {
    const f = buildDistantFerry(fs.col, ferryGlowMat);
    f.position.set(fs.x, 0.08, fs.z);
    f.rotation.y = fs.dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    root.add(f);
    ferries.push({ grp: f, baseX: fs.x, baseZ: fs.z, span: fs.span, dir: fs.dir, speed: fs.speed, ph: idx * 1.4 });
  });

  // ── 3. Lush Misty Hills Outside the Urban Grid (Nilachal, Narakasur, East, North) ──
  const sanctumGlowMat = new THREE.MeshBasicMaterial({
    color: 0xffd27a,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
  });
  disposables.push(sanctumGlowMat);

  const hills: HillSpec[] = [
    // Nilachal Hill (west — crowned with Kamakhya Temple silhouette!)
    {
      name: 'nilachal_hill_kamakhya',
      cx: -2680,
      cz: 260,
      rx: 820,
      rz: 720,
      height: 195,
      temple: true,
      templeScale: 1.55,
      tintBase: 0x2b4d2b,
      tintTop: 0x456e39,
    },
    // West flank foothills blending Nilachal southward
    {
      name: 'nilachal_south_spur',
      cx: -2320,
      cz: 1160,
      rx: 680,
      rz: 580,
      height: 128,
      tintBase: 0x2c4f2e,
      tintTop: 0x4b743d,
    },
    // Narakasur Hill (south/southeast overlooking Paltan Bazar & G.S. Road)
    {
      name: 'narakasur_hill_main',
      cx: 680,
      cz: 2040,
      rx: 1080,
      rz: 680,
      height: 178,
      temple: true,
      templeScale: 1.15,
      tintBase: 0x2a4b2c,
      tintTop: 0x4c7340,
    },
    {
      name: 'narakasur_west_ridge',
      cx: -560,
      cz: 1980,
      rx: 820,
      rz: 580,
      height: 132,
      tintBase: 0x2c5130,
      tintTop: 0x4e7540,
    },
    // Nabagraha / Chitrachal / Kharghuli Hills (east of Pan Bazar & Uzan Bazar)
    {
      name: 'nabagraha_hill_east',
      cx: 2920,
      cz: 420,
      rx: 960,
      rz: 840,
      height: 185,
      temple: true,
      templeScale: 1.2,
      tintBase: 0x2b4d2e,
      tintTop: 0x4a703a,
    },
    {
      name: 'kharghuli_hill_ne',
      cx: 3820,
      cz: -820,
      rx: 920,
      rz: 760,
      height: 162,
      tintBase: 0x2c4d30,
      tintTop: 0x486e3b,
    },
    // Umananda Peacock Island mid-river (iconic Guwahati landmark!)
    {
      name: 'umananda_island',
      cx: -260,
      cz: -2340,
      rx: 175,
      rz: 120,
      height: 46,
      temple: true,
      templeScale: 0.72,
      tintBase: 0x355c31,
      tintTop: 0x527841,
    },
    // North Guwahati / Agyathuri distant hills across the Brahmaputra horizon
    {
      name: 'north_guwahati_west',
      cx: -1450,
      cz: -3650,
      rx: 1650,
      rz: 640,
      height: 168,
      tintBase: 0x2f4f37,
      tintTop: 0x4a6c4c,
    },
    {
      name: 'north_guwahati_center',
      cx: 980,
      cz: -3780,
      rx: 1850,
      rz: 680,
      height: 192,
      tintBase: 0x2d4c36,
      tintTop: 0x4c6f50,
    },
    {
      name: 'north_guwahati_east',
      cx: 3450,
      cz: -3860,
      rx: 1620,
      rz: 660,
      height: 172,
      tintBase: 0x2f4f39,
      tintTop: 0x496d4d,
    },
  ];

  let templeSilhouettes = 0;
  const hillTreeSpots: Array<{ x: number; y: number; z: number; s: number; tint: number }> = [];

  for (const h of hills) {
    const segs = h.name === 'umananda_island' ? 18 : 24;
    const { mesh, peakY } = buildHillMesh(h, segs);
    root.add(mesh);
    disposables.push(mesh.geometry, mesh.material as THREE.Material);

    if (h.temple) {
      const temple = buildKamakhyaTemple(h.templeScale ?? 1.0, sanctumGlowMat);
      const tY = Math.max(peakY * 0.92, sampleHillY(h, h.cx, h.cz) - 2.5);
      temple.position.set(h.cx, tY, h.cz);
      temple.rotation.y = h.cx < 0 ? Math.PI * 0.35 : -Math.PI * 0.25;
      root.add(temple);
      templeSilhouettes++;
    }

    // Scatter lush tropical hill forest canopies flush on slope heights
    const count = h.name === 'umananda_island' ? 28 : Math.min(95, Math.round((h.rx * h.rz) / 9000));
    for (let i = 0; i < count; i++) {
      const r1 = hash2(h.cx + i * 13.7, h.cz - i * 9.3);
      const r2 = hash2(h.cz + i * 7.1, h.cx + i * 19.9);
      const ang = r1 * Math.PI * 2;
      const dist = h.temple ? 0.16 + Math.sqrt(r2) * 0.72 : Math.sqrt(r2) * 0.86;
      const wx = h.cx + Math.cos(ang) * h.rx * dist;
      const wz = h.cz + Math.sin(ang) * h.rz * dist;
      const wy = sampleHillY(h, wx, wz);
      if (wy < 4.5) continue;
      hillTreeSpots.push({
        x: wx,
        y: wy,
        z: wz,
        s: h.name === 'umananda_island' ? 0.9 + r1 * 0.7 : 1.7 + r1 * 1.9,
        tint: r2 > 0.9 ? 0xc24926 : r2 > 0.5 ? 0x264c29 : 0x3b6932, // tropical sal + rare gulmohar splash
      });
    }
  }

  // Render all distant hillside trees in just 2 instanced draw calls
  if (hillTreeSpots.length > 0) {
    const tTrunkGeo = new THREE.CylinderGeometry(0.9, 1.4, 7.5, 5);
    tTrunkGeo.translate(0, 3.2, 0);
    const tCrownGeo = new THREE.IcosahedronGeometry(7.2, 1);
    tCrownGeo.scale(1.22, 0.78, 1.22);
    tCrownGeo.translate(0, 8.8, 0);
    const tTrunkMat = new THREE.MeshStandardMaterial({ color: 0x453528, roughness: 0.96 });
    const tCrownMat = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0.0 });

    const trunks = new THREE.InstancedMesh(tTrunkGeo, tTrunkMat, hillTreeSpots.length);
    const crowns = new THREE.InstancedMesh(tCrownGeo, tCrownMat, hillTreeSpots.length);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const p = new THREE.Vector3();
    const sc = new THREE.Vector3();
    const col = new THREE.Color();

    hillTreeSpots.forEach((ht, idx) => {
      q.identity();
      p.set(ht.x, ht.y - 1.2, ht.z);
      sc.set(ht.s, ht.s * (0.85 + (idx % 4) * 0.09), ht.s);
      m4.compose(p, q, sc);
      trunks.setMatrixAt(idx, m4);
      crowns.setMatrixAt(idx, m4);
      col.setHex(ht.tint);
      crowns.setColorAt(idx, col);
    });
    trunks.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
    if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
    trunks.computeBoundingSphere();
    crowns.computeBoundingSphere();
    root.add(trunks, crowns);
    disposables.push(tTrunkGeo, tCrownGeo, tTrunkMat, tCrownMat);
  }

  // ── 4. Soft Drifting Misty Green Hill Ribbons ───────────────────────────────
  const mistMat = new THREE.MeshBasicMaterial({
    color: 0xdce6df,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  disposables.push(mistMat);
  const mistBands: Array<{ mesh: THREE.Mesh; baseX: number; ph: number }> = [];
  const mistSpecs = [
    { x: -2420, y: 82, z: 220, w: 1200, h: 95, rotY: Math.PI * 0.48 },
    { x: -2150, y: 54, z: 980, w: 980, h: 78, rotY: Math.PI * 0.42 },
    { x: 640, y: 78, z: 1620, w: 1750, h: 96, rotY: 0.08 },
    { x: -480, y: 60, z: 1680, w: 1250, h: 80, rotY: -0.06 },
    { x: 2560, y: 86, z: 320, w: 1380, h: 95, rotY: -Math.PI * 0.45 },
    { x: 420, y: 64, z: -2950, w: 2800, h: 110, rotY: 0.02 },
  ];
  mistSpecs.forEach((ms, i) => {
    const mg = new THREE.PlaneGeometry(ms.w, ms.h);
    const m = new THREE.Mesh(mg, mistMat);
    m.position.set(ms.x, ms.y, ms.z);
    m.rotation.y = ms.rotY;
    root.add(m);
    mistBands.push({ mesh: m, baseX: ms.x, ph: i * 1.3 });
    disposables.push(mg);
  });

  const update = (simTime: number, timeOfDay: number, rainIntensity: number) => {
    // Gentle downstream current scrolling along the Brahmaputra normal maps
    riverNormalMap.offset.x = (simTime * 0.018) % 1;
    riverNormalMap.offset.y = (simTime * 0.006) % 1;
    pondNormalMap.offset.x = (simTime * 0.007) % 1;
    pondNormalMap.offset.y = Math.sin(simTime * 0.14) * 0.04;

    const waveAmp = 0.42 + rainIntensity * 0.48;
    riverWaterMat.normalScale.set(waveAmp, waveAmp);
    pondWaterMat.normalScale.set(0.24 + rainIntensity * 0.32, 0.24 + rainIntensity * 0.32);

    // Subtle muddy-silver color shift across golden hour, day, monsoon & night
    const isNight = timeOfDay >= 18.2 || timeOfDay < 5.6;
    const isGolden = (timeOfDay >= 15.8 && timeOfDay < 18.2) || (timeOfDay >= 5.6 && timeOfDay < 8.0);
    if (isNight) {
      riverWaterMat.color.setHex(0x3a4347);
      pondWaterMat.color.setHex(0x233332);
      ferryGlowMat.color.setHex(0xffdf80);
      sanctumGlowMat.opacity = 0.32;
      mistMat.opacity = 0.09 + rainIntensity * 0.08;
    } else if (isGolden) {
      riverWaterMat.color.setHex(0x9b8e78); // warm golden muddy-silver sheen
      pondWaterMat.color.setHex(0x526b61);
      ferryGlowMat.color.setHex(0xffe7a8);
      sanctumGlowMat.opacity = 0.22;
      mistMat.opacity = 0.2 + rainIntensity * 0.1;
    } else {
      riverWaterMat.color.setHex(rainIntensity > 0.3 ? 0x6f736d : 0x7e7d70);
      pondWaterMat.color.setHex(0x456862);
      ferryGlowMat.color.setHex(0xd4dde0);
      sanctumGlowMat.opacity = 0.06;
      mistMat.opacity = 0.13 + rainIntensity * 0.16;
    }

    // Drift distant ferries smoothly along the river channel
    for (const f of ferries) {
      const cycle = ((simTime * f.speed + f.ph * 80) % (f.span * 2)) - f.span;
      f.grp.position.x = f.baseX + cycle * f.dir;
      f.grp.position.y = 0.08 + Math.sin(simTime * 1.15 + f.ph) * 0.16;
      f.grp.rotation.z = Math.sin(simTime * 0.8 + f.ph) * 0.018;
    }

    // Slowly drift hill mist ribbons
    for (const mb of mistBands) {
      mb.mesh.position.x = mb.baseX + Math.sin(simTime * 0.055 + mb.ph) * 65;
    }
  };

  const dispose = () => {
    for (const d of disposables) d.dispose();
  };

  return {
    group: root,
    riverWaterMat,
    pondWaterMat,
    riverNormalMap,
    stats: {
      hillCount: hills.length,
      hillTrees: hillTreeSpots.length,
      distantFerries: ferries.length,
      templeSilhouettes,
      mistBands: mistBands.length,
    },
    update,
    dispose,
  };
}
