/**
 * Guwahati Real City Infrastructure & Skyline Dressing:
 *   - Green NH / City overhead direction gantries (strictly above ground arterials, posts off asphalt)
 *   - Paltan Bazar ASTC / Intercity Bus Stand off-road hub near Guwahati Junction
 *   - Painted zebra crossings along key commercial streets
 *   - Brahmaputra far-bank North Guwahati hills silhouette across the northern horizon
 */
import * as THREE from 'three';
import { PanBazarRoadGraph } from './panBazarGraph';
import { projectGpsToWorld } from './projection';

export interface GuwahatiCityInfraSystem {
  group: THREE.Group;
  gantryCount: number;
  zebraCount: number;
  busStandPos: { x: number; z: number };
  dispose: () => void;
}

function makeGantryTex(left: string, right: string): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#0f5c36';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 500, 116);
  ctx.beginPath();
  ctx.moveTo(256, 12);
  ctx.lineTo(256, 116);
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 24px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(left, 128, 56);
  ctx.fillText(right, 384, 56);

  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 28px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('←', 128, 96);
  ctx.fillText('→', 384, 96);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeAstcBoardTex(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#0c4a6e';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 112);
  ctx.fillStyle = '#fef9c3';
  ctx.font = 'bold 31px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ASTC · PALTAN BAZAR', 256, 56);
  ctx.fillStyle = '#bae6fd';
  ctx.font = '600 20px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('ISBT · DISPUR · TEZPUR · SHILLONG', 256, 94);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function pointInWater(graph: PanBazarRoadGraph, x: number, z: number): boolean {
  for (const wp of graph.waterPolys) {
    const pts = wp.points;
    if (pts.length < 3) continue;
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i].x, zi = pts[i].z;
      const xj = pts[j].x, zj = pts[j].z;
      if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-12) + xi) inside = !inside;
    }
    if (inside) return true;
  }
  return false;
}

function minRoadClearance(graph: PanBazarRoadGraph, x: number, z: number): number {
  let minC = Infinity;
  for (const sp of graph.spans) {
    if (sp.walkOnly || sp.highway === 'construction') continue;
    if (x < sp.minX - 28 || x > sp.maxX + 28 || z < sp.minZ - 28 || z > sp.maxZ + 28) continue;
    const pts = sp.trimmedPoints.length >= 2 ? sp.trimmedPoints : sp.points;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2));
      const cc = Math.hypot(x - (a.x + dx * t), z - (a.z + dz * t)) - (a.w + (b.w - a.w) * t) * 0.5;
      if (cc < minC) minC = cc;
    }
  }
  return minC;
}

const GANTRY_SPECS: Array<{ road: string; left: string; right: string }> = [
  { road: 'Ananda Ram Baruah Road', left: 'FANCY BAZAR', right: 'DIGHALIPUKHURI' },
  { road: 'Hem Baruah Road', left: 'FANCY BAZAR', right: 'PAN BAZAR' },
  { road: 'Mahatma Gandhi Road', left: 'UZAN BAZAR', right: 'KAMAKHYA GHAT' },
  { road: 'M C Road', left: 'SILPUKHURI', right: 'COTTON UNIV.' },
  { road: 'G.N.B Road', left: 'AMBARI', right: 'CHANDMARI' },
  { road: 'B. Baruah Road', left: 'DISPUR / GS RD', right: 'ULUBARI' },
  { road: 'Assam Trunk Road', left: 'GHY STATION', right: 'JALUKBARI' },
];

export function createGuwahatiCityInfra(graph: PanBazarRoadGraph): GuwahatiCityInfraSystem {
  const group = new THREE.Group();
  group.name = 'guwahati_city_infra';
  const textures: THREE.Texture[] = [];

  const steelMat = new THREE.MeshStandardMaterial({ color: 0x56626c, roughness: 0.62, metalness: 0.5 });

  // ── 1. Overhead Green Direction Gantries above Major Ground Arterials ──
  let gantryCount = 0;
  for (const spec of GANTRY_SPECS) {
    const spans = graph.spans.filter((s) => s.name === spec.road && !s.walkOnly && !s.isBridge && s.length >= 24);
    if (spans.length === 0) continue;
    const sp = spans[Math.floor(spans.length * 0.5)];
    const pts = sp.trimmedPoints.length >= 2 ? sp.trimmedPoints : sp.points;
    const idx = Math.floor((pts.length - 1) * 0.5);
    const a = pts[idx];
    const b = pts[idx + 1] ?? a;
    if (a.y > 0.8 || b.y > 0.8) continue;

    const mx = (a.x + b.x) * 0.5;
    const mz = (a.z + b.z) * 0.5;
    const yaw = Math.atan2(b.x - a.x, b.z - a.z);
    const spanW = Math.max(9.5, (a.w + b.w) * 0.5 + 3.4);

    const gGrp = new THREE.Group();
    gGrp.position.set(mx, 0, mz);
    gGrp.rotation.y = yaw;

    for (const side of [-1, 1] as const) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 7.6, 8), steelMat);
      leg.position.set(side * (spanW * 0.5), 3.8, 0);
      gGrp.add(leg);
    }
    const truss = new THREE.Mesh(new THREE.BoxGeometry(spanW + 0.6, 0.48, 0.48), steelMat);
    truss.position.y = 7.45;
    gGrp.add(truss);

    const tex = makeGantryTex(spec.left, spec.right);
    if (tex) {
      textures.push(tex);
      const signMat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(8.6, spanW - 0.8), 2.1), signMat);
      sign.position.set(0, 7.45, 0.28);
      gGrp.add(sign);
    }
    group.add(gGrp);
    gantryCount++;
  }

  // ── 2. Painted White Zebra Crossings on Key Ground Streets ──
  const zebraSpots: Array<{ x: number; z: number; yaw: number; width: number }> = [];
  for (const sp of graph.spans) {
    if (sp.walkOnly || sp.isBridge || !sp.name || sp.length < 30) continue;
    if (sp.highway !== 'primary' && sp.highway !== 'secondary' && sp.highway !== 'tertiary') continue;
    const pts = sp.trimmedPoints.length >= 2 ? sp.trimmedPoints : sp.points;
    if (pts.length < 2) continue;
    const a = pts[0];
    const b = pts[1];
    if (a.y > 0.5 || b.y > 0.5) continue;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1;
    const x = a.x + (dx / len) * 6.5;
    const z = a.z + (dz / len) * 6.5;
    if (zebraSpots.some((zs) => Math.hypot(zs.x - x, zs.z - z) < 35)) continue;
    if (zebraSpots.length >= 45) break;
    zebraSpots.push({ x, z, yaw: Math.atan2(dx, dz), width: Math.max(5.5, sp.width * 0.85) });
  }
  if (zebraSpots.length > 0) {
    const stripesPerZebra = 5;
    const stripeGeo = new THREE.PlaneGeometry(0.65, 3.2);
    stripeGeo.rotateX(-Math.PI / 2);
    const stripeMat = new THREE.MeshBasicMaterial({ color: 0xeae6dc, transparent: true, opacity: 0.78 });
    const inst = new THREE.InstancedMesh(stripeGeo, stripeMat, zebraSpots.length * stripesPerZebra);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const p = new THREE.Vector3();
    const sc = new THREE.Vector3(1, 1, 1);
    const yAxis = new THREE.Vector3(0, 1, 0);
    zebraSpots.forEach((zs, i) => {
      q.setFromAxisAngle(yAxis, zs.yaw);
      for (let k = 0; k < stripesPerZebra; k++) {
        const off = (k - 2) * (zs.width / 5.2);
        const v = new THREE.Vector3(off, 0.085, 0).applyQuaternion(q);
        p.set(zs.x + v.x, 0.085, zs.z + v.z);
        m4.compose(p, q, sc);
        inst.setMatrixAt(i * stripesPerZebra + k, m4);
      }
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    group.add(inst);
  }

  // ── 3. Paltan Bazar ASTC / Intercity Bus Terminal Hub ──
  const ghyBase = projectGpsToWorld(26.1815, 91.7514);
  let busX = ghyBase.x;
  let busZ = ghyBase.z + 55;
  for (let r = 0; r <= 120; r += 8) {
    let found = false;
    const steps = r === 0 ? 1 : 14;
    for (let k = 0; k < steps; k++) {
      const ang = (k / steps) * Math.PI * 2;
      const cx = ghyBase.x + Math.cos(ang) * r;
      const cz = ghyBase.z + Math.sin(ang) * r;
      if (pointInWater(graph, cx, cz)) continue;
      if (minRoadClearance(graph, cx, cz) < 8.5) continue;
      if (graph.sampleRideHeight(cx, cz, 0.5).onBridge) continue;
      busX = cx;
      busZ = cz;
      found = true;
      break;
    }
    if (found) break;
  }

  const astcGrp = new THREE.Group();
  astcGrp.position.set(busX, 0.04, busZ);
  const pad = new THREE.Mesh(
    new THREE.BoxGeometry(26, 0.2, 16),
    new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.92 }),
  );
  pad.position.y = 0.1;
  astcGrp.add(pad);
  const shelterRoof = new THREE.Mesh(
    new THREE.BoxGeometry(22, 0.35, 8.5),
    new THREE.MeshStandardMaterial({ color: 0x0c4a6e, roughness: 0.65 }),
  );
  shelterRoof.position.set(0, 4.8, -3.5);
  astcGrp.add(shelterRoof);
  for (const px of [-9, -3, 3, 9]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 4.6, 8), steelMat);
    col.position.set(px, 2.4, -3.5);
    astcGrp.add(col);
  }
  const astcBoardTex = makeAstcBoardTex();
  if (astcBoardTex) {
    textures.push(astcBoardTex);
    const board = new THREE.Mesh(
      new THREE.PlaneGeometry(11.5, 2.6),
      new THREE.MeshBasicMaterial({ map: astcBoardTex, side: THREE.DoubleSide }),
    );
    board.position.set(0, 5.4, 0.85);
    astcGrp.add(board);
  }
  // 2 iconic red/white ASTC parked buses in bays
  const busBodyMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.5 });
  const busTopMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 });
  for (const bx of [-5.8, 5.8]) {
    const bGrp = new THREE.Group();
    bGrp.position.set(bx, 0.2, 3.2);
    const low = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.5, 8.8), busBodyMat);
    low.position.y = 1.05;
    bGrp.add(low);
    const high = new THREE.Mesh(new THREE.BoxGeometry(2.45, 1.25, 8.7), busTopMat);
    high.position.y = 2.4;
    bGrp.add(high);
    astcGrp.add(bGrp);
  }
  group.add(astcGrp);

  // ── 4. Distant North Guwahati Hills Horizon Silhouette (Beyond Brahmaputra) ──
  const hillMat = new THREE.MeshBasicMaterial({ color: 0x2d443c, transparent: true, opacity: 0.72 });
  const hills: Array<[number, number, number, number]> = [
    [-1250, -1720, 480, 120],
    [-420, -1820, 620, 155],
    [520, -1760, 560, 140],
    [1520, -1840, 680, 165],
    [2580, -1790, 540, 130],
    [3580, -1820, 620, 145],
  ];
  for (const [hx, hz, hr, hh] of hills) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(hr, hh, 7), hillMat);
    cone.scale.set(1.6, 1, 0.65);
    cone.position.set(hx, hh * 0.42, hz);
    group.add(cone);
  }

  const dispose = () => {
    for (const t of textures) t.dispose();
  };

  return {
    group,
    gantryCount,
    zebraCount: zebraSpots.length,
    busStandPos: { x: busX, z: busZ },
    dispose,
  };
}
