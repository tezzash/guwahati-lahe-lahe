/**
 * Pan Bazar Street Details & Next-District Previews (Items #1–#10, #46–#49):
 *  - Assamese & English hand-painted shopfront fascia boards along H.B. & Jaswanta Road
 *  - Overhead cloth festival banners & Puja/Bihu welcome arches
 *  - Green-and-white Guwahati Smart City pole reflectors & painted lane arrows
 *  - Yellow-black speed-breaker humps near Cotton University & Don Bosco zones
 *  - Tactile yellow footpath paving strips at major zebra crossings
 *  - Concrete bus-bay shelters with route boards (Jalukbari, Khanapara, Dispur)
 *  - Auto & cycle-rickshaw stand painted bays with queue signposts
 *  - Blue-and-white GMC street-name blade signs on corners
 *  - Vintage Assamese cinema & book-fair wall posters
 *  - Time-reactive rolling corrugated metal shop shutters
 *  - Uzan Bazar painted stone retaining wall along riverfront road
 *  - Fancy Bazar Inner Wholesale Alley preview (spice sacks, brassware, hanging textiles)
 *  - Paltan Bazar Auto Plaza & Hotel Row storefronts near GHY station gate
 *  - Kamakhya / Nilachal Hill distant golden temple spire silhouette to the west
 */
import * as THREE from 'three';
import { PanBazarRoadGraph } from './panBazarGraph';
import { projectGpsToWorld } from './projection';
import { isSpotClear, findSafeOffroadSpot } from './placementSafety';

export interface SpeedBreakerSpot {
  x: number;
  z: number;
  radius: number;
}

export interface PanBazarStreetDetailsSystem {
  group: THREE.Group;
  speedBreakers: SpeedBreakerSpot[];
  stats: {
    fasciaBoards: number;
    festivalArches: number;
    laneArrows: number;
    speedBreakers: number;
    busShelters: number;
    autoStands: number;
    gmcSigns: number;
    posters: number;
    shutters: number;
    retainingWalls: number;
    wholesaleProps: number;
    hotelFronts: number;
    crosswalks: number;
    manholes: number;
    bladeSigns: number;
    storeGlows: number;
  };
  update: (simTime: number, timeOfDay: number, rainIntensity: number) => void;
  dispose: () => void;
}

function hash2(x: number, z: number): number {
  const s = Math.sin(x * 73.13 + z * 191.77) * 43758.5453123;
  return s - Math.floor(s);
}

function inWater(graph: PanBazarRoadGraph, x: number, z: number): boolean {
  for (const wp of graph.waterPolys) {
    const pts = wp.points;
    if (pts.length < 3) continue;
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i].x, zi = pts[i].z;
      const xj = pts[j].x, zj = pts[j].z;
      if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-6) + xi) {
        inside = !inside;
      }
    }
    if (inside) return true;
  }
  return false;
}

function makeTextTex(
  w: number,
  h: number,
  bg: string,
  fg: string,
  border: string,
  lines: string[],
  sub?: string,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = border;
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const fontSize = Math.max(18, Math.floor(h / (lines.length + (sub ? 1.5 : 1.0))));
    ctx.font = `bold ${fontSize}px system-ui, sans-serif`;
    const step = sub ? (h * 0.62) / lines.length : (h * 0.78) / lines.length;
    const startY = sub ? h * 0.28 : h * 0.5 - ((lines.length - 1) * step) / 2;
    lines.forEach((ln, i) => ctx.fillText(ln, w / 2, startY + i * step));
    if (sub) {
      ctx.font = `600 ${Math.max(12, Math.floor(fontSize * 0.58))}px system-ui, sans-serif`;
      ctx.fillStyle = border;
      ctx.fillText(sub, w / 2, h * 0.78);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeStripeTex(a: string, b: string, vertical = false): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 === 0 ? a : b;
      if (vertical) ctx.fillRect(i * 16, 0, 16, 128);
      else ctx.fillRect(0, i * 16, 128, 16);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  return t;
}

function makeArrowTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 128, 256);
    ctx.fillStyle = 'rgba(245,245,240,0.88)';
    ctx.beginPath();
    ctx.moveTo(64, 18);
    ctx.lineTo(112, 92);
    ctx.lineTo(80, 92);
    ctx.lineTo(80, 236);
    ctx.lineTo(48, 236);
    ctx.lineTo(48, 92);
    ctx.lineTo(16, 92);
    ctx.closePath();
    ctx.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createPanBazarStreetDetails(graph: PanBazarRoadGraph): PanBazarStreetDetailsSystem {
  const group = new THREE.Group();
  group.name = 'PanBazarStreetDetails';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };

  const dummy = new THREE.Object3D();
  const speedBreakers: SpeedBreakerSpot[] = [];

  const groundSpans = graph.spans.filter((sp) => !sp.walkOnly && !sp.isBridge && sp.trimmedPoints.length >= 2);
  const hbSpans = groundSpans.filter((s) => /H\.?\s*B\.?|Hem\s*Baruah|Jaswanta|Pan\s*Bazar/i.test(s.name || ''));
  const targetShopSpans = hbSpans.length >= 4 ? hbSpans : groundSpans.slice(0, 40);

  // ── #1 Hand-painted Assamese & English shopfront fascia boards ──────────────
  const fasciaTexts = [
    ['পাণবজাৰ পুস্তকালয়', 'PAN BAZAR BOOK MART'],
    ['অসম চাহ ভাণ্ডাৰ', 'ASSAM TEA HOUSE'],
    ['হেম বৰুৱা বেকাৰী', 'H.B. ROAD BAKERY'],
    ['যশোৱন্ত ফাৰ্মাচী', 'JASWANTA PHARMACY'],
    ['কামৰূপ ষ্টেচনাৰী', 'KAMRUP STATIONERY'],
    ['প্ৰাগজ্যোতি বস্ত্ৰালয়', 'SILK & GAMUSA EMPORIUM'],
  ];
  const fasciaColors = [
    ['#1d4ed8', '#fef08a', '#ffffff'],
    ['#7f1d1d', '#fde68a', '#fca5a5'],
    ['#14532d', '#fef9c3', '#bbf7d0'],
    ['#f8fafc', '#1e3a8a', '#dc2626'],
    ['#9a3412', '#fef3c7', '#fbbf24'],
    ['#4c1d95', '#fde047', '#f5d0fe'],
  ];
  const fasciaTexes = fasciaTexts.map((pair, i) =>
    trackTex(makeTextTex(256, 80, fasciaColors[i][0], fasciaColors[i][1], fasciaColors[i][2], [pair[0]], pair[1])),
  );
  const fasciaGeo = trackGeo(new THREE.BoxGeometry(4.4, 1.05, 0.14));
  const fasciaPostGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.065, 3.6, 6));
  const ironMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2c343d, roughness: 0.72, metalness: 0.45 }));

  const fasciaTransforms: Array<{ x: number; z: number; yaw: number; idx: number }> = [];
  for (const sp of targetShopSpans) {
    const pts = sp.trimmedPoints;
    for (let i = 1; i < pts.length; i++) {
      if (fasciaTransforms.length >= 64) break;
      const a = pts[i - 1], b = pts[i];
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      if (len < 12) continue;
      const tx = (b.x - a.x) / len;
      const tz = (b.z - a.z) / len;
      const nx = -tz, nz = tx;
      const side = hash2(a.x, b.z) > 0.5 ? 1 : -1;
      const mx = (a.x + b.x) * 0.5 + nx * side * ((a.w * 0.5) + 3.2);
      const mz = (a.z + b.z) * 0.5 + nz * side * ((a.w * 0.5) + 3.2);
      if (inWater(graph, mx, mz)) continue;
      if (!isSpotClear(graph, mx, mz, 4.0, 18.0)) continue;
      fasciaTransforms.push({ x: mx, z: mz, yaw: Math.atan2(tx, tz) + (side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5), idx: fasciaTransforms.length % fasciaTexes.length });
    }
  }
  const fasciaPostIM = new THREE.InstancedMesh(fasciaPostGeo, ironMat, Math.max(1, fasciaTransforms.length * 2));
  fasciaPostIM.count = fasciaTransforms.length * 2;
  let fpI = 0;
  fasciaTransforms.forEach((f) => {
    const mat = trackMat(new THREE.MeshStandardMaterial({ map: fasciaTexes[f.idx], roughness: 0.58 }));
    const board = new THREE.Mesh(fasciaGeo, mat);
    board.position.set(f.x, 3.65, f.z);
    board.rotation.y = f.yaw;
    group.add(board);

    const sx = Math.cos(f.yaw) * 1.95;
    const sz = -Math.sin(f.yaw) * 1.95;
    for (const s of [-1, 1]) {
      dummy.position.set(f.x + sx * s, 1.8, f.z + sz * s);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      fasciaPostIM.setMatrixAt(fpI++, dummy.matrix);
    }
  });
  fasciaPostIM.instanceMatrix.needsUpdate = true;
  group.add(fasciaPostIM);

  // ── #2 Overhead festival banners & Puja/Bihu welcome arches ─────────────────
  const bannerTexA = trackTex(makeTextTex(512, 96, '#991b1b', '#fef08a', '#fbbf24', ['বহাগ বিহুৰ শুভেচ্ছা · RONGALI BIHU'], 'PAN BAZAR CULTURAL COMMITTEE'));
  const bannerTexB = trackTex(makeTextTex(512, 96, '#1e3a8a', '#ffffff', '#f59e0b', ['স্বাগতম পাণবজাৰ · WELCOME PAN BAZAR'], 'HERITAGE HEART OF GUWAHATI'));
  const archSpanGeo = trackGeo(new THREE.BoxGeometry(10.8, 1.25, 0.22));
  const archPillarGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.22, 6.2, 8));
  const archPillarMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.6 }));
  let festivalArches = 0;
  for (let i = 0; i < groundSpans.length && festivalArches < 10; i += Math.max(1, Math.floor(groundSpans.length / 10))) {
    const sp = groundSpans[i];
    const p0 = sp.trimmedPoints[0], p1 = sp.trimmedPoints[sp.trimmedPoints.length - 1];
    const len = Math.hypot(p1.x - p0.x, p1.z - p0.z);
    if (len < 24) continue;
    const mx = (p0.x + p1.x) * 0.5, mz = (p0.z + p1.z) * 0.5;
    if (inWater(graph, mx, mz)) continue;
    const tx = (p1.x - p0.x) / len, tz = (p1.z - p0.z) / len;
    const yaw = Math.atan2(tx, tz);
    const arch = new THREE.Group();
    arch.position.set(mx, 0, mz);
    arch.rotation.y = yaw;
    const mat = trackMat(new THREE.MeshStandardMaterial({ map: festivalArches % 2 === 0 ? bannerTexA : bannerTexB, roughness: 0.65 }));
    const spanMesh = new THREE.Mesh(archSpanGeo, mat);
    spanMesh.position.y = 5.65;
    spanMesh.scale.x = Math.min(1.3, Math.max(0.85, (p0.w + 2.2) / 10.8));
    arch.add(spanMesh);
    const halfW = (p0.w + 2.0) * 0.5;
    for (const s of [-1, 1]) {
      const pil = new THREE.Mesh(archPillarGeo, archPillarMat);
      pil.position.set(s * halfW, 3.1, 0);
      arch.add(pil);
    }
    group.add(arch);
    festivalArches++;
  }

  // ── #3 Smart City green-white pole reflectors & painted lane arrows ─────────
  const arrowTex = trackTex(makeArrowTex());
  const arrowGeo = trackGeo(new THREE.PlaneGeometry(1.4, 2.8));
  arrowGeo.rotateX(-Math.PI / 2);
  const arrowMat = trackMat(new THREE.MeshBasicMaterial({ map: arrowTex, transparent: true, opacity: 0.78, depthWrite: false }));
  const reflectorGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.45, 0.08));
  const reflectorMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x16a34a, emissive: 0x22c55e, emissiveIntensity: 0.45, roughness: 0.35 }));
  const arrowPositions: Array<{ x: number; z: number; yaw: number }> = [];
  const refPositions: Array<{ x: number; z: number; yaw: number }> = [];
  for (let i = 0; i < groundSpans.length && arrowPositions.length < 110; i += 2) {
    const sp = groundSpans[i];
    const p0 = sp.trimmedPoints[0], p1 = sp.trimmedPoints[1];
    const len = Math.hypot(p1.x - p0.x, p1.z - p0.z);
    if (len < 16 || p0.w < 5.5) continue;
    const tx = (p1.x - p0.x) / len, tz = (p1.z - p0.z) / len;
    const nx = -tz, nz = tx;
    const yaw = Math.atan2(tx, tz);
    arrowPositions.push({ x: p0.x + tx * 6 + nx * 1.4, z: p0.z + tz * 6 + nz * 1.4, yaw });
    refPositions.push({ x: p0.x + tx * 3 + nx * (p0.w * 0.5 + 0.9), z: p0.z + tz * 3 + nz * (p0.w * 0.5 + 0.9), yaw });
  }
  const arrowIM = new THREE.InstancedMesh(arrowGeo, arrowMat, Math.max(1, arrowPositions.length));
  arrowIM.count = arrowPositions.length;
  arrowPositions.forEach((a, idx) => {
    dummy.position.set(a.x, 0.09, a.z);
    dummy.rotation.set(0, a.yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    arrowIM.setMatrixAt(idx, dummy.matrix);
  });
  arrowIM.instanceMatrix.needsUpdate = true;
  group.add(arrowIM);

  const refIM = new THREE.InstancedMesh(reflectorGeo, reflectorMat, Math.max(1, refPositions.length));
  refIM.count = refPositions.length;
  refPositions.forEach((r, idx) => {
    dummy.position.set(r.x, 1.35, r.z);
    dummy.rotation.set(0, r.yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    refIM.setMatrixAt(idx, dummy.matrix);
  });
  refIM.instanceMatrix.needsUpdate = true;
  group.add(refIM);

  // ── #4 Yellow-black speed-breaker humps near school/university zones ────────
  const humpTex = trackTex(makeStripeTex('#facc15', '#18181b', true));
  const humpGeo = trackGeo(new THREE.CylinderGeometry(0.55, 0.55, 1, 10, 1, false, 0, Math.PI));
  humpGeo.rotateZ(Math.PI / 2);
  humpGeo.scale(1, 0.24, 1.25);
  const humpMat = trackMat(new THREE.MeshStandardMaterial({ map: humpTex, roughness: 0.72 }));
  const schoolCoords = [
    { lat: 26.1869, lon: 91.7478 }, // Cotton University
    { lat: 26.1861, lon: 91.7492 }, // Don Bosco / Dighalipukhuri flank
    { lat: 26.1846, lon: 91.7458 }, // Pan Bazar road stretch
    { lat: 26.1893, lon: 91.7510 }, // Uzan Bazar school road
  ];
  for (const sc of schoolCoords) {
    const wp = projectGpsToWorld(sc.lat, sc.lon);
    let best: { x: number; z: number; yaw: number; w: number; d: number } | null = null;
    for (const sp of groundSpans) {
      for (let i = 1; i < sp.trimmedPoints.length; i++) {
        const a = sp.trimmedPoints[i - 1], b = sp.trimmedPoints[i];
        const mx = (a.x + b.x) * 0.5, mz = (a.z + b.z) * 0.5;
        const d = Math.hypot(mx - wp.x, mz - wp.z);
        if (!best || d < best.d) {
          best = { x: mx, z: mz, yaw: Math.atan2(b.x - a.x, b.z - a.z), w: Math.max(5, Math.min(10, a.w)), d };
        }
      }
    }
    if (best) {
      const m = new THREE.Mesh(humpGeo, humpMat);
      m.position.set(best.x, 0.04, best.z);
      m.rotation.y = best.yaw;
      m.scale.x = best.w;
      group.add(m);
      speedBreakers.push({ x: best.x, z: best.z, radius: best.w * 0.52 });
    }
  }

  // ── #5 Tactile yellow footpath paving strips at key crossings ───────────────
  const tactileTex = trackTex(makeStripeTex('#eab308', '#ca8a04', false));
  const tactileGeo = trackGeo(new THREE.BoxGeometry(2.6, 0.08, 0.62));
  const tactileMat = trackMat(new THREE.MeshStandardMaterial({ map: tactileTex, roughness: 0.78 }));
  const tacCount = Math.min(48, arrowPositions.length);
  const tacIM = new THREE.InstancedMesh(tactileGeo, tactileMat, Math.max(1, tacCount));
  tacIM.count = tacCount;
  for (let i = 0; i < tacCount; i++) {
    const r = refPositions[i];
    dummy.position.set(r.x, 0.07, r.z);
    dummy.rotation.set(0, r.yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    tacIM.setMatrixAt(i, dummy.matrix);
  }
  tacIM.instanceMatrix.needsUpdate = true;
  group.add(tacIM);

  // ── #6 Concrete bus-bay shelters with route boards ──────────────────────────
  const busRoutes = [
    ['PALTAN BAZAR ↔ JALUKBARI', 'VIA PAN BAZAR · MALIGAON'],
    ['PAN BAZAR ↔ KHANAPARA', 'VIA DISPUR · G.S. ROAD'],
    ['UZAN BAZAR ↔ BELTOLA', 'ASTC CITY EXPRESS'],
    ['FANCY BAZAR ↔ NOONMATI', 'VIA CHANDMARI'],
  ];
  const shelterConcMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.86 }));
  const shelterRoofMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.62 }));
  const benchMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.7 }));
  let busShelters = 0;
  for (let i = 2; i < groundSpans.length && busShelters < 8; i += Math.max(1, Math.floor(groundSpans.length / 8))) {
    const sp = groundSpans[i];
    const p0 = sp.trimmedPoints[0], p1 = sp.trimmedPoints[sp.trimmedPoints.length - 1];
    const len = Math.hypot(p1.x - p0.x, p1.z - p0.z);
    if (len < 18) continue;
    const tx = (p1.x - p0.x) / len, tz = (p1.z - p0.z) / len;
    const nx = -tz, nz = tx;
    const sx = (p0.x + p1.x) * 0.5 + nx * (p0.w * 0.5 + 3.0);
    const sz = (p0.z + p1.z) * 0.5 + nz * (p0.w * 0.5 + 3.0);
    if (inWater(graph, sx, sz)) continue;
    if (!isSpotClear(graph, sx, sz, 4.5, 20.0)) continue;
    const sh = new THREE.Group();
    sh.position.set(sx, 0, sz);
    sh.rotation.y = Math.atan2(tx, tz) + Math.PI * 0.5;
    const back = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.2, 2.5, 0.22)), shelterConcMat);
    back.position.set(0, 1.25, -1.0);
    const roof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.6, 0.24, 2.4)), shelterRoofMat);
    roof.position.set(0, 2.6, 0);
    const bench = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.8, 0.45, 0.55)), benchMat);
    bench.position.set(0, 0.42, -0.45);
    const rt = busRoutes[busShelters % busRoutes.length];
    const boardTex = trackTex(makeTextTex(256, 72, '#14532d', '#fef08a', '#86efac', [rt[0]], rt[1]));
    const board = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.4, 0.72, 0.14)), trackMat(new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.55 })));
    board.position.set(0, 2.95, 0.9);
    sh.add(back, roof, bench, board);
    group.add(sh);
    busShelters++;
  }

  // ── #7 Auto & cycle-rickshaw stand painted bays + queue signposts ───────────
  const autoTex = trackTex(makeTextTex(192, 96, '#facc15', '#18181b', '#14532d', ['AUTO / RICKSHAW'], 'STAND · QUEUE HERE'));
  const bayGeo = trackGeo(new THREE.PlaneGeometry(4.2, 7.2));
  bayGeo.rotateX(-Math.PI / 2);
  const bayMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.45, depthWrite: false }));
  const signPostGeo = trackGeo(new THREE.CylinderGeometry(0.05, 0.06, 2.6, 6));
  const signBoardGeo = trackGeo(new THREE.BoxGeometry(1.5, 0.75, 0.08));
  const signBoardMat = trackMat(new THREE.MeshStandardMaterial({ map: autoTex, roughness: 0.5 }));
  let autoStands = 0;
  for (let i = 5; i < groundSpans.length && autoStands < 6; i += Math.max(1, Math.floor(groundSpans.length / 6))) {
    const sp = groundSpans[i];
    const p0 = sp.trimmedPoints[0], p1 = sp.trimmedPoints[sp.trimmedPoints.length - 1];
    const len = Math.hypot(p1.x - p0.x, p1.z - p0.z);
    if (len < 16) continue;
    const tx = (p1.x - p0.x) / len, tz = (p1.z - p0.z) / len;
    const nx = -tz, nz = tx;
    const ax = (p0.x + p1.x) * 0.5 - nx * (p0.w * 0.5 + 2.6);
    const az = (p0.z + p1.z) * 0.5 - nz * (p0.w * 0.5 + 2.6);
    if (inWater(graph, ax, az)) continue;
    if (!isSpotClear(graph, ax, az, 4.0, 20.0)) continue;
    const g = new THREE.Group();
    g.position.set(ax, 0, az);
    g.rotation.y = Math.atan2(tx, tz);
    const bay = new THREE.Mesh(bayGeo, bayMat);
    bay.position.y = 0.08;
    const post = new THREE.Mesh(signPostGeo, ironMat);
    post.position.set(1.9, 1.3, 3.0);
    const sb = new THREE.Mesh(signBoardGeo, signBoardMat);
    sb.position.set(1.9, 2.45, 3.0);
    g.add(bay, post, sb);
    group.add(g);
    autoStands++;
  }

  // ── #8 Blue-and-white GMC street-name blade signs on corners ────────────────
  const gmcTex = trackTex(makeTextTex(256, 64, '#1d4ed8', '#ffffff', '#e0f2fe', ['GMC · PAN BAZAR WARD'], 'GUWAHATI'));
  const gmcMat = trackMat(new THREE.MeshStandardMaterial({ map: gmcTex, roughness: 0.48 }));
  const gmcBladeGeo = trackGeo(new THREE.BoxGeometry(1.45, 0.34, 0.06));
  const gmcCount = Math.min(36, refPositions.length);
  const gmcPoleIM = new THREE.InstancedMesh(signPostGeo, ironMat, Math.max(1, gmcCount));
  const gmcBladeIM = new THREE.InstancedMesh(gmcBladeGeo, gmcMat, Math.max(1, gmcCount));
  gmcPoleIM.count = gmcCount;
  gmcBladeIM.count = gmcCount;
  for (let i = 0; i < gmcCount; i++) {
    const r = refPositions[i];
    dummy.position.set(r.x + 0.5, 1.3, r.z);
    dummy.rotation.set(0, r.yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    gmcPoleIM.setMatrixAt(i, dummy.matrix);
    dummy.position.set(r.x + 0.5, 2.55, r.z);
    dummy.updateMatrix();
    gmcBladeIM.setMatrixAt(i, dummy.matrix);
  }
  gmcPoleIM.instanceMatrix.needsUpdate = true;
  gmcBladeIM.instanceMatrix.needsUpdate = true;
  group.add(gmcPoleIM, gmcBladeIM);

  // ── #9 Vintage Assamese cinema & book-fair wall posters ─────────────────────
  const posterTexA = trackTex(makeTextTex(192, 256, '#7c2d12', '#fef08a', '#fb923c', ['ASSAM BOOK', 'FAIR · 2027'], 'PAN BAZAR · FREE ENTRY'));
  const posterTexB = trackTex(makeTextTex(192, 256, '#1f2937', '#fde047', '#ef4444', ['জয়মতী ক্লাছিক', 'RETRO CINEMA'], 'EVENING SHOW 6 PM'));
  const posterGeo = trackGeo(new THREE.BoxGeometry(1.3, 1.8, 0.12));
  let posters = 0;
  for (let i = 0; i < fasciaTransforms.length && posters < 28; i += 2) {
    const f = fasciaTransforms[i];
    const pMat = trackMat(new THREE.MeshStandardMaterial({ map: posters % 2 === 0 ? posterTexA : posterTexB, roughness: 0.8 }));
    const pm = new THREE.Mesh(posterGeo, pMat);
    pm.position.set(f.x + Math.cos(f.yaw) * 2.5, 1.5, f.z - Math.sin(f.yaw) * 2.5);
    pm.rotation.y = f.yaw;
    group.add(pm);
    posters++;
  }

  // ── #10 Rolling corrugated metal shop shutters (morning open / evening close)
  const shutterTex = trackTex(makeStripeTex('#475569', '#64748b', false));
  const shutterGeo = trackGeo(new THREE.BoxGeometry(3.8, 2.8, 0.12));
  const shutterMat = trackMat(new THREE.MeshStandardMaterial({ map: shutterTex, roughness: 0.65, metalness: 0.55 }));
  const shutterCount = Math.min(44, fasciaTransforms.length);
  const shutterIM = new THREE.InstancedMesh(shutterGeo, shutterMat, Math.max(1, shutterCount));
  shutterIM.count = shutterCount;
  const updateShutters = (closedRatio: number) => {
    const h = Math.max(0.14, Math.min(1, closedRatio));
    for (let i = 0; i < shutterCount; i++) {
      const f = fasciaTransforms[i];
      dummy.position.set(f.x, 3.0 - h * 1.4, f.z);
      dummy.rotation.set(0, f.yaw, 0);
      dummy.scale.set(1, h, 1);
      dummy.updateMatrix();
      shutterIM.setMatrixAt(i, dummy.matrix);
    }
    shutterIM.instanceMatrix.needsUpdate = true;
  };
  updateShutters(0.15);
  group.add(shutterIM);

  // ── #46 Uzan Bazar painted stone retaining wall along riverside road ────────
  const wallGeo = trackGeo(new THREE.BoxGeometry(10.0, 2.1, 0.9));
  const wallTex = trackTex(makeStripeTex('#cbd5e1', '#94a3b8', true));
  const wallMat = trackMat(new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.88 }));
  const riverAnchor = projectGpsToWorld(26.1912, 91.7518);
  const wallIM = new THREE.InstancedMesh(wallGeo, wallMat, 18);
  for (let i = 0; i < 18; i++) {
    dummy.position.set(riverAnchor.x - 75 + i * 10.2, 0.85, riverAnchor.z - 6 + Math.sin(i * 0.35) * 3.5);
    dummy.rotation.set(0, Math.cos(i * 0.35) * 0.14, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    wallIM.setMatrixAt(i, dummy.matrix);
  }
  wallIM.instanceMatrix.needsUpdate = true;
  group.add(wallIM);

  // ── #47 Fancy Bazar Inner Wholesale Alley preview (spice sacks, brassware) ──
  const fbRaw = projectGpsToWorld(26.1835, 91.7378);
  const fbPos = findSafeOffroadSpot(graph, fbRaw.x, fbRaw.z, 8.0, 22.0);
  const sackGeo = trackGeo(new THREE.CylinderGeometry(0.42, 0.48, 0.85, 8));
  const sackColors = [0xd97706, 0xb91c1c, 0xca8a04, 0xa16207, 0x78350f];
  let wholesaleProps = 0;
  for (let i = 0; i < 20; i++) {
    const sm = trackMat(new THREE.MeshStandardMaterial({ color: sackColors[i % sackColors.length], roughness: 0.95 }));
    const sack = new THREE.Mesh(sackGeo, sm);
    const sPt = findSafeOffroadSpot(graph, fbPos.x - 16 + (i % 10) * 3.4, fbPos.z + (i < 10 ? -4.5 : 4.5), 4.0, 18.0);
    sack.position.set(sPt.x, 0.42, sPt.z);
    group.add(sack);
    wholesaleProps++;
  }
  const brassMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.78, roughness: 0.28 }));
  const brassGeo = trackGeo(new THREE.SphereGeometry(0.32, 8, 6));
  for (let i = 0; i < 8; i++) {
    const pot = new THREE.Mesh(brassGeo, brassMat);
    const pPt = findSafeOffroadSpot(graph, fbPos.x - 10 + i * 2.8, fbPos.z - 5.1, 4.0, 18.0);
    pot.position.set(pPt.x, 0.95, pPt.z);
    group.add(pot);
    wholesaleProps++;
  }
  const clothColors = [0xec4899, 0xef4444, 0xf59e0b, 0x06b6d4, 0x8b5cf6];
  const clothGeo = trackGeo(new THREE.BoxGeometry(1.1, 2.2, 0.08));
  for (let i = 0; i < 10; i++) {
    const cm = trackMat(new THREE.MeshStandardMaterial({ color: clothColors[i % clothColors.length], roughness: 0.85 }));
    const cl = new THREE.Mesh(clothGeo, cm);
    const cPt = findSafeOffroadSpot(graph, fbPos.x - 12 + i * 2.6, fbPos.z + (i % 2 === 0 ? -4.0 : 4.0), 4.0, 18.0);
    cl.position.set(cPt.x, 3.2, cPt.z);
    group.add(cl);
    wholesaleProps++;
  }

  // ── #48 Paltan Bazar Auto Plaza & Hotel Row storefronts near GHY gate ───────
  const pbPos = projectGpsToWorld(26.1823, 91.7503);
  const hotelColors = [0xe2e8f0, 0xfef3c7, 0xdbeafe, 0xfce7f3];
  const hotelNames = ['HOTEL BRAHMAPUTRA', 'STATION VIEW LODGE', 'PRAGJYOTI INN', 'GHY AUTO PLAZA'];
  let hotelFronts = 0;
  for (let i = 0; i < 4; i++) {
    const hSafe = findSafeOffroadSpot(graph, pbPos.x - 18 + i * 12, pbPos.z + 20, 7.5, 22.0, 120, 18.0);
    const hGrp = new THREE.Group();
    hGrp.position.set(hSafe.x, 0, hSafe.z);
    const body = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(9.6, 8.5 + (i % 2) * 3, 6.2)),
      trackMat(new THREE.MeshStandardMaterial({ color: hotelColors[i], roughness: 0.78 })),
    );
    body.position.y = (8.5 + (i % 2) * 3) * 0.5;
    const hTex = trackTex(makeTextTex(256, 64, '#0f172a', '#fde047', '#38bdf8', [hotelNames[i]], 'PALTAN BAZAR · 24H'));
    const sign = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(7.2, 1.15, 0.2)),
      trackMat(new THREE.MeshStandardMaterial({ map: hTex, emissive: 0x1e293b, emissiveIntensity: 0.35 })),
    );
    sign.position.set(0, 6.2, -3.2);
    hGrp.add(body, sign);
    group.add(hGrp);
    hotelFronts++;
  }

  // ── #49 Distant Kamakhya / Nilachal Hill golden spire silhouette (West) ─────
  const kamakhyaGroup = new THREE.Group();
  const hillPos = projectGpsToWorld(26.1665, 91.7055);
  const dirX = hillPos.x - graph.bounds.minX;
  kamakhyaGroup.position.set(graph.bounds.minX - 680 + Math.min(0, dirX * 0.01), 0, (graph.bounds.minZ + graph.bounds.maxZ) * 0.5 + 140);
  const hillMesh = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(420, 145, 16)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x1f3a2e, roughness: 0.96 })),
  );
  hillMesh.position.y = 70;
  const spireBase = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(10, 18, 22, 10)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.7 })),
  );
  spireBase.position.y = 148;
  const goldenSpire = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(9.5, 34, 12)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xb45309, emissiveIntensity: 0.35, metalness: 0.72, roughness: 0.26 })),
  );
  goldenSpire.position.y = 175;
  kamakhyaGroup.add(hillMesh, spireBase, goldenSpire);
  group.add(kamakhyaGroup);

  // ── Lived-in Urban Clutter: Zebra Crosswalks, Cast-Iron Manholes, Projecting Shop Signs & Glowing Storefronts ──
  const dummyObj = new THREE.Object3D();

  // 1) Crisp Zebra Crosswalks at major 3+ arm surface intersections (InstancedMesh, zero Z-fighting)
  const crosswalkTransforms: Array<{ x: number; y: number; z: number; yaw: number; w: number }> = [];
  for (const j of graph.junctions) {
    if (j.walkOnly || j.y > 0.35 || j.arms.length < 3) continue;
    for (const arm of j.arms) {
      if (arm.halfWidth < 3.6 || arm.mouthY > 0.35) continue;
      const mx = j.x + arm.dx * (arm.trimDist + 2.2);
      const mz = j.z + arm.dz * (arm.trimDist + 2.2);
      if (inWater(graph, mx, mz)) continue;
      const yaw = Math.atan2(arm.dx, arm.dz);
      const stripeCount = Math.min(7, Math.max(4, Math.floor((arm.halfWidth * 1.65) / 1.05)));
      const spanW = arm.halfWidth * 1.5;
      const nx = -arm.dz;
      const nz = arm.dx;
      for (let s = 0; s < stripeCount; s++) {
        const off = stripeCount === 1 ? 0 : (s / (stripeCount - 1) - 0.5) * spanW;
        crosswalkTransforms.push({
          x: mx + nx * off,
          y: arm.mouthY + 0.035,
          z: mz + nz * off,
          yaw,
          w: 0.52,
        });
      }
      if (crosswalkTransforms.length >= 640) break;
    }
    if (crosswalkTransforms.length >= 640) break;
  }
  if (crosswalkTransforms.length > 0) {
    const cwGeo = trackGeo(new THREE.PlaneGeometry(0.52, 2.8));
    cwGeo.rotateX(-Math.PI * 0.5);
    const cwMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe6e1d4,
        roughness: 0.86,
        metalness: 0.0,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    const cwInst = new THREE.InstancedMesh(cwGeo, cwMat, crosswalkTransforms.length);
    crosswalkTransforms.forEach((t, idx) => {
      dummyObj.position.set(t.x, t.y, t.z);
      dummyObj.rotation.set(0, t.yaw, 0);
      dummyObj.scale.set(1, 1, 1);
      dummyObj.updateMatrix();
      cwInst.setMatrixAt(idx, dummyObj.matrix);
    });
    cwInst.instanceMatrix.needsUpdate = true;
    cwInst.computeBoundingSphere();
    group.add(cwInst);
  }

  // 2) Cast-iron Manhole Covers along surface streets (embossed procedural texture)
  const manholeTransforms: Array<{ x: number; y: number; z: number }> = [];
  for (const sp of graph.spans) {
    if (sp.walkOnly || sp.isBridge || sp.length < 28) continue;
    const pts = sp.trimmedPoints.length >= 2 ? sp.trimmedPoints : sp.points;
    let distAcc = 12;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      const segLen = Math.hypot(b.x - a.x, b.z - a.z);
      if (segLen < 4 || a.y > 0.35 || b.y > 0.35) continue;
      distAcc += segLen;
      if (distAcc < 34) continue;
      distAcc = 0;
      const mx = (a.x + b.x) * 0.5;
      const mz = (a.z + b.z) * 0.5;
      const tx = (b.x - a.x) / segLen;
      const tz = (b.z - a.z) / segLen;
      const side = hash2(mx, mz) > 0.5 ? 1 : -1;
      const lat = Math.min(1.6, sp.width * 0.16) * side;
      const px = mx - tz * lat;
      const pz = mz + tx * lat;
      if (!inWater(graph, px, pz)) {
        manholeTransforms.push({ x: px, y: (a.y + b.y) * 0.5 + 0.028, z: pz });
      }
      if (manholeTransforms.length >= 260) break;
    }
    if (manholeTransforms.length >= 260) break;
  }
  if (manholeTransforms.length > 0) {
    const mhCanvas = document.createElement('canvas');
    mhCanvas.width = 64;
    mhCanvas.height = 64;
    const mhCtx = mhCanvas.getContext('2d');
    if (mhCtx) {
      mhCtx.fillStyle = '#2d3136';
      mhCtx.beginPath();
      mhCtx.arc(32, 32, 31, 0, Math.PI * 2);
      mhCtx.fill();
      mhCtx.strokeStyle = '#50565d';
      mhCtx.lineWidth = 4;
      mhCtx.stroke();
      mhCtx.strokeStyle = '#1b1f23';
      mhCtx.lineWidth = 2;
      for (let r = 10; r <= 24; r += 7) {
        mhCtx.beginPath();
        mhCtx.arc(32, 32, r, 0, Math.PI * 2);
        mhCtx.stroke();
      }
    }
    const mhTex = trackTex(new THREE.CanvasTexture(mhCanvas));
    mhTex.colorSpace = THREE.SRGBColorSpace;
    const mhGeo = trackGeo(new THREE.CircleGeometry(0.42, 12));
    mhGeo.rotateX(-Math.PI * 0.5);
    const mhMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: mhTex,
        roughness: 0.52,
        metalness: 0.72,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      }),
    );
    const mhInst = new THREE.InstancedMesh(mhGeo, mhMat, manholeTransforms.length);
    manholeTransforms.forEach((t, idx) => {
      dummyObj.position.set(t.x, t.y, t.z);
      dummyObj.rotation.set(0, idx * 0.7, 0);
      dummyObj.scale.setScalar(0.95 + (idx % 3) * 0.08);
      dummyObj.updateMatrix();
      mhInst.setMatrixAt(idx, dummyObj.matrix);
    });
    mhInst.instanceMatrix.needsUpdate = true;
    mhInst.computeBoundingSphere();
    group.add(mhInst);
  }

  // 3) Illuminated Projecting Shop Blade Signs & 4) Glowing Ground-Floor Storefront Strips
  const bladeTransforms: Array<{ x: number; z: number; yaw: number; color: number }> = [];
  const storeGlowTransforms: Array<{ x: number; z: number; yaw: number; len: number }> = [];
  const bladePalette = [0xf59e0b, 0x38bdf8, 0xf87171, 0x34d399, 0xa78bfa, 0xfbbf24];
  for (const sp of graph.spans) {
    if (sp.walkOnly || sp.isBridge || sp.highway === 'service' || sp.length < 22) continue;
    const pts = sp.trimmedPoints.length >= 2 ? sp.trimmedPoints : sp.points;
    let accum = 8;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      if (a.y > 0.35 || b.y > 0.35) continue;
      const segLen = Math.hypot(b.x - a.x, b.z - a.z);
      if (segLen < 6) continue;
      accum += segLen;
      if (accum < 22) continue;
      accum = 0;
      const tx = (b.x - a.x) / segLen;
      const tz = (b.z - a.z) / segLen;
      const nx = -tz;
      const nz = tx;
      const mx = (a.x + b.x) * 0.5;
      const mz = (a.z + b.z) * 0.5;
      const side = hash2(mx, mz) > 0.5 ? 1 : -1;
      const off = sp.width * 0.5 + 3.85;
      const sx = mx + nx * side * off;
      const sz = mz + nz * side * off;
      if (!isSpotClear(graph, sx, sz, 1.4, 5.2) || inWater(graph, sx, sz)) continue;
      const yaw = Math.atan2(nx * -side, nz * -side);
      if (bladeTransforms.length < 180) {
        const colIdx = Math.floor(hash2(sx * 1.7, sz * 2.3) * bladePalette.length) % bladePalette.length;
        bladeTransforms.push({ x: sx, z: sz, yaw, color: bladePalette[colIdx] });
      }
      if (storeGlowTransforms.length < 140 && hash2(sx * 3.1, sz * 1.9) > 0.25) {
        storeGlowTransforms.push({
          x: mx + nx * side * (sp.width * 0.5 + 4.3),
          z: mz + nz * side * (sp.width * 0.5 + 4.3),
          yaw: Math.atan2(tx, tz),
          len: 3.4 + (hash2(mx + 4, mz) * 2.2),
        });
      }
    }
  }

  const bladeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xffe4b5,
      emissiveIntensity: 0.25,
      roughness: 0.35,
      metalness: 0.2,
    }),
  );
  if (bladeTransforms.length > 0) {
    const bGeo = trackGeo(new THREE.BoxGeometry(0.14, 1.15, 0.72));
    const bInst = new THREE.InstancedMesh(bGeo, bladeMat, bladeTransforms.length);
    const poleGeo = trackGeo(new THREE.BoxGeometry(0.12, 0.12, 0.85));
    const poleMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x262d33, metalness: 0.65, roughness: 0.45 }));
    const pInst = new THREE.InstancedMesh(poleGeo, poleMat, bladeTransforms.length);
    const tintCol = new THREE.Color();
    bladeTransforms.forEach((bt, idx) => {
      dummyObj.position.set(bt.x, 3.85 + (idx % 3) * 0.55, bt.z);
      dummyObj.rotation.set(0, bt.yaw, 0);
      dummyObj.scale.set(1, 1, 1);
      dummyObj.updateMatrix();
      bInst.setMatrixAt(idx, dummyObj.matrix);
      tintCol.setHex(bt.color);
      bInst.setColorAt(idx, tintCol);

      dummyObj.position.set(bt.x - Math.sin(bt.yaw) * 0.42, 4.15 + (idx % 3) * 0.55, bt.z - Math.cos(bt.yaw) * 0.42);
      dummyObj.updateMatrix();
      pInst.setMatrixAt(idx, dummyObj.matrix);
    });
    bInst.instanceMatrix.needsUpdate = true;
    if (bInst.instanceColor) bInst.instanceColor.needsUpdate = true;
    bInst.computeBoundingSphere();
    pInst.instanceMatrix.needsUpdate = true;
    pInst.computeBoundingSphere();
    group.add(bInst, pInst);
  }

  const storeGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffe4ad,
      emissive: 0xffb85c,
      emissiveIntensity: 0.12,
      roughness: 0.5,
      metalness: 0.0,
      transparent: true,
      opacity: 0.72,
    }),
  );
  if (storeGlowTransforms.length > 0) {
    const sgGeo = trackGeo(new THREE.BoxGeometry(0.18, 2.2, 1.0));
    const sgInst = new THREE.InstancedMesh(sgGeo, storeGlowMat, storeGlowTransforms.length);
    storeGlowTransforms.forEach((sg, idx) => {
      dummyObj.position.set(sg.x, 1.45, sg.z);
      dummyObj.rotation.set(0, sg.yaw, 0);
      dummyObj.scale.set(1, 1, sg.len);
      dummyObj.updateMatrix();
      sgInst.setMatrixAt(idx, dummyObj.matrix);
    });
    sgInst.instanceMatrix.needsUpdate = true;
    sgInst.computeBoundingSphere();
    group.add(sgInst);
  }

  let lastShutterBand = -1;
  return {
    group,
    speedBreakers,
    stats: {
      fasciaBoards: fasciaTransforms.length,
      festivalArches,
      laneArrows: arrowPositions.length,
      speedBreakers: speedBreakers.length,
      busShelters,
      autoStands,
      gmcSigns: gmcCount,
      posters,
      shutters: shutterCount,
      retainingWalls: 18,
      wholesaleProps,
      hotelFronts,
      crosswalks: crosswalkTransforms.length,
      manholes: manholeTransforms.length,
      bladeSigns: bladeTransforms.length,
      storeGlows: storeGlowTransforms.length,
    },
    update: (_simTime: number, timeOfDay: number) => {
      // Closed early morning (<8.5) & night (>20.5)
      const isClosed = timeOfDay < 8.5 || timeOfDay > 20.5;
      const band = isClosed ? 1 : timeOfDay < 9.5 || timeOfDay > 19.5 ? 0.55 : 0.14;
      if (band !== lastShutterBand) {
        lastShutterBand = band;
        updateShutters(band);
      }
      const isDuskOrNight = timeOfDay >= 17.2 || timeOfDay < 6.0;
      const isGolden = timeOfDay >= 16.4 && timeOfDay < 17.4;
      reflectorMat.emissiveIntensity = isDuskOrNight ? 1.35 : 0.32;
      bladeMat.emissiveIntensity = isDuskOrNight ? 1.45 : isGolden ? 0.55 : 0.12;
      storeGlowMat.emissiveIntensity = isDuskOrNight ? 1.1 : isGolden ? 0.48 : 0.08;
      storeGlowMat.opacity = isDuskOrNight ? 0.78 : isGolden ? 0.42 : 0.16;
    },
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const t of textures) t.dispose();
    },
  };
}
