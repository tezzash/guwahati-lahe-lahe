/**
 * Authentic Exterior Northeast Frontier Railway (NFR) Broad-Gauge Rail Network for Guwahati.
 * Runs West→East: Kamakhya/Maligaon approach → Paltan Bazar (Guwahati Junction GHY) →
 * Bamunimaidam → Noonmati. Includes:
 *   - Twin broad-gauge tracks with gravel ballast bed, instanced concrete sleepers & steel rails
 *   - Overhead electrification (OHE) catenary masts & cross-arms
 *   - Exterior Solar-Powered Guwahati Junction (GHY) platform canopy & signage
 *   - Automatic railway level crossings ONLY where ground-level non-bridge roads intersect the track,
 *     with animated black/yellow boom gates & flashing red warning lamps
 *   - 3 live animated trains (Northeast Express ICF, Saraighat LHB Express, Upper Assam Freight)
 *   - Exported rail polyline & crossing states for Minimap, GPS Map, AI traffic yielding & audio bells
 */
import * as THREE from 'three';
import { PanBazarRoadGraph } from './panBazarGraph';
import { projectGpsToWorld } from './projection';

export interface RailPoint {
  x: number;
  z: number;
  tx: number;
  tz: number;
  nx: number;
  nz: number;
  s: number;
}

export interface RailCrossing {
  id: string;
  x: number;
  z: number;
  roadName: string;
  yaw: number;
  halfWidth: number;
  closed: boolean;
  gateAngle: number; // 0 = open (vertical), ~1.48 = closed (horizontal)
  boomL: THREE.Mesh;
  boomR: THREE.Mesh;
  lampA: THREE.MeshBasicMaterial;
  lampB: THREE.MeshBasicMaterial;
}

export interface RailTrainDot {
  x: number;
  z: number;
  yaw: number;
  label: string;
  kind: 'express' | 'lhb' | 'freight';
}

export interface RailCarCollider {
  x: number;
  z: number;
  yaw: number;
  hw: number;
  hl: number;
  h: number;
  kind: 'express' | 'lhb' | 'freight';
}

export interface GuwahatiRailNetworkSystem {
  group: THREE.Group;
  polyline: Array<{ x: number; z: number }>;
  crossings: RailCrossing[];
  trainDots: RailTrainDot[];
  trainColliders: RailCarCollider[];
  oheCount: number;
  sleeperCount: number;
  update: (simTime: number) => void;
  getNearestClosedCrossingDist: (x: number, z: number) => number;
  getNearestTrainDist: (x: number, z: number) => number;
  dispose: () => void;
}

const TRACK_OFFSET_M = 2.55; // 5.1m center-to-center double-track spacing

function makeStationBoardTex(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 496, 112);
  ctx.fillStyle = '#111827';
  ctx.font = 'bold 34px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('GUWAHATI JN  ·  GHY', 256, 56);
  ctx.font = 'bold 21px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('N.F. RAILWAY  ·  SOLAR STATION', 256, 94);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSolarCanopyTex(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#0f294a';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2;
  for (let x = 0; x <= 256; x += 32) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 128); ctx.stroke();
  }
  for (let y = 0; y <= 128; y += 32) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildRailPolyline(): { samples: RailPoint[]; totalLen: number; raw: Array<{ x: number; z: number }> } {
  // Real NFR corridor waypoints from West (Kamakhya/Maligaon) → GHY (Paltan Bazar) → Bamunimaidam → Noonmati
  const gpsWaypoints: Array<[number, number]> = [
    [26.1782, 91.7305], // West Kamakhya approach
    [26.1794, 91.7385], // Bharalumukh south rail approach
    [26.1812, 91.7450], // Athgaon / Fancy Bazar south corridor
    [26.1821, 91.7509], // Guwahati Junction (GHY, Paltan Bazar)
    [26.1826, 91.7565], // Solapara / Ulubari crossing edge
    [26.1835, 91.7640], // Lachit Nagar / Rajgarh north curve
    [26.1846, 91.7715], // Bamunimaidam Goods Yard
    [26.1852, 91.7820], // New Guwahati approach
    [26.1857, 91.7940], // Noonmati eastern line
  ];
  const pts3 = gpsWaypoints.map(([lat, lon]) => {
    const p = projectGpsToWorld(lat, lon);
    return new THREE.Vector3(p.x, 0, p.z);
  });
  const curve = new THREE.CatmullRomCurve3(pts3, false, 'centripetal', 0.35);
  const steps = 420;
  const spaced = curve.getSpacedPoints(steps);
  const samples: RailPoint[] = [];
  let sAcc = 0;
  for (let i = 0; i < spaced.length; i++) {
    const cur = spaced[i];
    const prev = spaced[Math.max(0, i - 1)];
    const next = spaced[Math.min(spaced.length - 1, i + 1)];
    if (i > 0) sAcc += Math.hypot(cur.x - prev.x, cur.z - prev.z);
    const dx = next.x - prev.x;
    const dz = next.z - prev.z;
    const len = Math.hypot(dx, dz) || 1;
    const tx = dx / len;
    const tz = dz / len;
    samples.push({ x: cur.x, z: cur.z, tx, tz, nx: -tz, nz: tx, s: sAcc });
  }
  return { samples, totalLen: sAcc, raw: spaced.map((p) => ({ x: p.x, z: p.z })) };
}

let cachedCorridor: {
  samples: RailPoint[];
  ghyX: number;
  ghyZ: number;
  ghyTx: number;
  ghyTz: number;
  ghyNx: number;
  ghyNz: number;
} | null = null;

function getCachedCorridor() {
  if (cachedCorridor) return cachedCorridor;
  const { samples } = buildRailPolyline();
  const ghyCoord = projectGpsToWorld(26.1821, 91.7509);
  let best = samples[0];
  let bestD = Infinity;
  for (const sp of samples) {
    const d = Math.hypot(sp.x - ghyCoord.x, sp.z - ghyCoord.z);
    if (d < bestD) {
      bestD = d;
      best = sp;
    }
  }
  cachedCorridor = {
    samples,
    ghyX: best.x,
    ghyZ: best.z,
    ghyTx: best.tx,
    ghyTz: best.tz,
    ghyNx: best.nx,
    ghyNz: best.nz,
  };
  return cachedCorridor;
}

/**
 * Returns true if (x, z) lies inside the double-track NFR railway right-of-way
 * (tracks + ballast + OHE poles + optional padM) or the Guwahati Junction (GHY)
 * platform canopy footprint. Used by panBazarDressing to strip overlapping OSM buildings.
 */
export function isPointOnRailCorridor(x: number, z: number, padM = 11.5): boolean {
  const c = getCachedCorridor();
  // Check GHY station platform box (136m long x 36m wide including canopies & buffer)
  const dxG = x - c.ghyX;
  const dzG = z - c.ghyZ;
  const alongG = Math.abs(dxG * c.ghyTx + dzG * c.ghyTz);
  const acrossG = Math.abs(dxG * c.ghyNx + dzG * c.ghyNz);
  if (alongG <= 68 + Math.max(0, padM - 8) && acrossG <= 18 + Math.max(0, padM - 8)) {
    return true;
  }
  const padSq = padM * padM;
  const samples = c.samples;
  for (let i = 0; i < samples.length - 1; i++) {
    const a = samples[i];
    const b = samples[i + 1];
    const abx = b.x - a.x;
    const abz = b.z - a.z;
    const abLenSq = abx * abx + abz * abz;
    if (abLenSq < 1e-4) continue;
    const t = Math.max(0, Math.min(1, ((x - a.x) * abx + (z - a.z) * abz) / abLenSq));
    const px = a.x + t * abx;
    const pz = a.z + t * abz;
    const dx = x - px;
    const dz = z - pz;
    if (dx * dx + dz * dz <= padSq) return true;
  }
  return false;
}

function sampleRailAtS(samples: RailPoint[], totalLen: number, sRaw: number): RailPoint {
  const s = Math.max(0, Math.min(totalLen, sRaw));
  // Binary search for fast lookup
  let lo = 0;
  let hi = samples.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].s <= s) lo = mid;
    else hi = mid;
  }
  const a = samples[lo];
  const b = samples[hi];
  const t = b.s > a.s ? (s - a.s) / (b.s - a.s) : 0;
  return {
    x: a.x + (b.x - a.x) * t,
    z: a.z + (b.z - a.z) * t,
    tx: a.tx + (b.tx - a.tx) * t,
    tz: a.tz + (b.tz - a.tz) * t,
    nx: a.nx + (b.nx - a.nx) * t,
    nz: a.nz + (b.nz - a.nz) * t,
    s,
  };
}

function segmentIntersect2D(
  ax: number, az: number, bx: number, bz: number,
  cx: number, cz: number, dx: number, dz: number,
): { x: number; z: number } | null {
  const rX = bx - ax;
  const rZ = bz - az;
  const sX = dx - cx;
  const sZ = dz - cz;
  const denom = rX * sZ - rZ * sX;
  if (Math.abs(denom) < 1e-6) return null;
  const t = ((cx - ax) * sZ - (cz - az) * sX) / denom;
  const u = ((cx - ax) * rZ - (cz - az) * rX) / denom;
  if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
    return { x: ax + t * rX, z: az + t * rZ };
  }
  return null;
}

interface TrainActor {
  kind: 'express' | 'lhb' | 'freight';
  label: string;
  direction: 1 | -1;
  speed: number;
  s: number;
  cars: THREE.Group[];
  carSpacing: number;
}

function buildTrainConsist(
  kind: 'express' | 'lhb' | 'freight',
  parent: THREE.Group,
): { cars: THREE.Group[]; carSpacing: number } {
  const cars: THREE.Group[] = [];
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x22262b, roughness: 0.6, metalness: 0.55 });
  const winGlow = new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xf59e0b, emissiveIntensity: 0.45, roughness: 0.2 });
  const headGlow = new THREE.MeshBasicMaterial({ color: 0xfffde6 });

  const locoHex = kind === 'express' ? 0x1e40af : kind === 'lhb' ? 0xb91c1c : 0x3f6212;
  const coachHex = kind === 'express' ? 0x1d4ed8 : kind === 'lhb' ? 0x991b1b : 0x7c2d12;
  const stripeHex = kind === 'express' ? 0xbae6fd : kind === 'lhb' ? 0xe5e7eb : 0xf59e0b;
  const locoMat = new THREE.MeshStandardMaterial({ color: locoHex, roughness: 0.45, metalness: 0.25 });
  const coachMat = new THREE.MeshStandardMaterial({ color: coachHex, roughness: 0.48, metalness: 0.2 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: stripeHex, roughness: 0.5 });

  // Locomotive (car 0)
  const loco = new THREE.Group();
  const lBody = new THREE.Mesh(new THREE.BoxGeometry(3.1, 3.6, 17.0), locoMat);
  lBody.position.y = 2.45;
  loco.add(lBody);
  const lRoof = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.45, 16.4), darkMetal);
  lRoof.position.y = 4.45;
  loco.add(lRoof);
  const lStripe = new THREE.Mesh(new THREE.BoxGeometry(3.16, 0.48, 17.05), stripeMat);
  lStripe.position.y = 2.15;
  loco.add(lStripe);
  const cabWin = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.9, 17.16), winGlow);
  cabWin.position.y = 3.2;
  loco.add(cabWin);
  const headlamp = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 6), headGlow);
  headlamp.position.set(0, 2.7, 8.62);
  loco.add(headlamp);
  // Bogie blocks
  for (const bz of [-5.2, 5.2]) {
    const bogie = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.85, 3.4), darkMetal);
    bogie.position.set(0, 0.65, bz);
    loco.add(bogie);
  }
  parent.add(loco);
  cars.push(loco);

  const carCount = kind === 'freight' ? 6 : 7;
  const freightCols = [0x1e3a5f, 0x991b1b, 0x166534, 0xd97706, 0x475569, 0x7c2d12];
  for (let i = 0; i < carCount; i++) {
    const cg = new THREE.Group();
    if (kind === 'freight') {
      const flat = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.45, 14.5), darkMetal);
      flat.position.y = 1.05;
      cg.add(flat);
      const container = new THREE.Mesh(
        new THREE.BoxGeometry(2.75, 2.65, 12.6),
        new THREE.MeshStandardMaterial({ color: freightCols[i % freightCols.length], roughness: 0.65, metalness: 0.18 }),
      );
      container.position.y = 2.6;
      cg.add(container);
    } else {
      const body = new THREE.Mesh(new THREE.BoxGeometry(3.05, 3.35, 16.2), coachMat);
      body.position.y = 2.4;
      cg.add(body);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.45, 16.0), darkMetal);
      roof.position.y = 4.25;
      cg.add(roof);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.11, 0.36, 16.24), stripeMat);
      stripe.position.y = 1.75;
      cg.add(stripe);
      const winBand = new THREE.Mesh(new THREE.BoxGeometry(3.12, 0.72, 13.8), winGlow);
      winBand.position.y = 2.85;
      cg.add(winBand);
    }
    for (const bz of [-4.8, 4.8]) {
      const bogie = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.75, 2.9), darkMetal);
      bogie.position.set(0, 0.6, bz);
      cg.add(bogie);
    }
    parent.add(cg);
    cars.push(cg);
  }

  return { cars, carSpacing: kind === 'freight' ? 15.8 : 17.6 };
}

export function createGuwahatiRailNetwork(graph: PanBazarRoadGraph): GuwahatiRailNetworkSystem {
  const group = new THREE.Group();
  group.name = 'guwahati_nfr_rail_network';
  const textures: THREE.Texture[] = [];

  const { samples, totalLen, raw } = buildRailPolyline();

  // ── 1. Gravel Ballast Bed + Continuous Steel Rails (Instanced per ~15m segment) ──
  const segStep = 4; // every 4 samples (~14m per straight chord)
  const segIndices: number[] = [];
  for (let i = 0; i < samples.length - segStep; i += segStep) segIndices.push(i);
  const segCount = segIndices.length;

  const ballastGeo = new THREE.BoxGeometry(9.4, 0.14, 1);
  const ballastMat = new THREE.MeshStandardMaterial({ color: 0x6f6960, roughness: 0.96 });
  const ballastInst = new THREE.InstancedMesh(ballastGeo, ballastMat, segCount);

  const railGeo = new THREE.BoxGeometry(0.14, 0.16, 1);
  const railMat = new THREE.MeshStandardMaterial({ color: 0x8b95a0, roughness: 0.42, metalness: 0.78 });
  const railInst = new THREE.InstancedMesh(railGeo, railMat, segCount * 4);

  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const yAxis = new THREE.Vector3(0, 1, 0);

  segIndices.forEach((si, idx) => {
    const a = samples[si];
    const b = samples[Math.min(samples.length - 1, si + segStep)];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1;
    const yaw = Math.atan2(dx, dz);
    const mx = (a.x + b.x) * 0.5;
    const mz = (a.z + b.z) * 0.5;
    const nx = -dz / len;
    const nz = dx / len;

    q.setFromAxisAngle(yAxis, yaw);
    p.set(mx, 0.08, mz);
    sc.set(1, 1, len + 0.35);
    m4.compose(p, q, sc);
    ballastInst.setMatrixAt(idx, m4);

    // 4 steel rails (2 tracks × 1.676m Indian broad gauge)
    const railOffs = [-TRACK_OFFSET_M - 0.84, -TRACK_OFFSET_M + 0.84, TRACK_OFFSET_M - 0.84, TRACK_OFFSET_M + 0.84];
    for (let r = 0; r < 4; r++) {
      p.set(mx + nx * railOffs[r], 0.23, mz + nz * railOffs[r]);
      m4.compose(p, q, sc);
      railInst.setMatrixAt(idx * 4 + r, m4);
    }
  });
  ballastInst.instanceMatrix.needsUpdate = true;
  railInst.instanceMatrix.needsUpdate = true;
  ballastInst.computeBoundingSphere();
  railInst.computeBoundingSphere();
  group.add(ballastInst, railInst);

  // ── 2. Instanced Concrete Broad-Gauge Sleepers ──
  const sleeperSpacing = 3.2; // crisp visual cadence with high FPS across 6km corridor
  const sleeperCountPerTrack = Math.floor(totalLen / sleeperSpacing);
  const sleeperGeo = new THREE.BoxGeometry(2.55, 0.1, 0.36);
  const sleeperMat = new THREE.MeshStandardMaterial({ color: 0x9b958a, roughness: 0.94 });
  const sleeperInst = new THREE.InstancedMesh(sleeperGeo, sleeperMat, sleeperCountPerTrack * 2);
  let sIdx = 0;
  for (let i = 0; i < sleeperCountPerTrack; i++) {
    const rp = sampleRailAtS(samples, totalLen, i * sleeperSpacing);
    const yaw = Math.atan2(rp.tx, rp.tz);
    q.setFromAxisAngle(yAxis, yaw);
    sc.set(1, 1, 1);
    for (const off of [-TRACK_OFFSET_M, TRACK_OFFSET_M]) {
      p.set(rp.x + rp.nx * off, 0.16, rp.z + rp.nz * off);
      m4.compose(p, q, sc);
      sleeperInst.setMatrixAt(sIdx++, m4);
    }
  }
  sleeperInst.instanceMatrix.needsUpdate = true;
  sleeperInst.computeBoundingSphere();
  group.add(sleeperInst);

  // ── 3. NFR Electrification (OHE) Catenary Portals every 75m ──
  const oheSpacing = 75;
  const oheCount = Math.floor(totalLen / oheSpacing);
  const mastMat = new THREE.MeshStandardMaterial({ color: 0x525d66, roughness: 0.72, metalness: 0.45 });
  const mastGeo = new THREE.BoxGeometry(0.28, 7.6, 0.28);
  const mastInst = new THREE.InstancedMesh(mastGeo, mastMat, oheCount * 2);
  const beamGeo = new THREE.BoxGeometry(10.6, 0.22, 0.22);
  const beamInst = new THREE.InstancedMesh(beamGeo, mastMat, oheCount);
  for (let i = 0; i < oheCount; i++) {
    const rp = sampleRailAtS(samples, totalLen, 25 + i * oheSpacing);
    const yaw = Math.atan2(rp.tx, rp.tz);
    q.setFromAxisAngle(yAxis, yaw);
    sc.set(1, 1, 1);
    p.set(rp.x + rp.nx * 5.0, 3.8, rp.z + rp.nz * 5.0);
    m4.compose(p, q, sc);
    mastInst.setMatrixAt(i * 2, m4);
    p.set(rp.x - rp.nx * 5.0, 3.8, rp.z - rp.nz * 5.0);
    m4.compose(p, q, sc);
    mastInst.setMatrixAt(i * 2 + 1, m4);
    p.set(rp.x, 7.35, rp.z);
    m4.compose(p, q, sc);
    beamInst.setMatrixAt(i, m4);
  }
  mastInst.instanceMatrix.needsUpdate = true;
  beamInst.instanceMatrix.needsUpdate = true;
  mastInst.computeBoundingSphere();
  beamInst.computeBoundingSphere();
  group.add(mastInst, beamInst);

  // ── 4. Exterior Solar-Powered Guwahati Junction (GHY) Platform Canopy ──
  const ghyCoord = projectGpsToWorld(26.1821, 91.7509);
  let bestGhy = samples[0];
  let bestGhyD = Infinity;
  for (const sp of samples) {
    const d = Math.hypot(sp.x - ghyCoord.x, sp.z - ghyCoord.z);
    if (d < bestGhyD) { bestGhyD = d; bestGhy = sp; }
  }
  const ghyGrp = new THREE.Group();
  ghyGrp.position.set(bestGhy.x, 0, bestGhy.z);
  ghyGrp.rotation.y = Math.atan2(bestGhy.tx, bestGhy.tz);

  const solarTex = makeSolarCanopyTex();
  if (solarTex) textures.push(solarTex);
  const canopyMat = solarTex
    ? new THREE.MeshStandardMaterial({ map: solarTex, roughness: 0.35, metalness: 0.45 })
    : new THREE.MeshStandardMaterial({ color: 0x0f294a, roughness: 0.35, metalness: 0.45 });
  const pfMat = new THREE.MeshStandardMaterial({ color: 0xd1cdc4, roughness: 0.9 });
  const yellowTrim = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.72 });

  for (const side of [-1, 1] as const) {
    const pf = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.95, 118), pfMat);
    pf.position.set(side * 7.6, 0.48, 0);
    ghyGrp.add(pf);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 118), yellowTrim);
    edge.position.set(side * 4.95, 0.96, 0);
    ghyGrp.add(edge);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.25, 108), canopyMat);
    canopy.position.set(side * 7.8, 5.4, 0);
    canopy.rotation.z = side * 0.08;
    ghyGrp.add(canopy);
    for (let pz = -48; pz <= 48; pz += 16) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 4.5, 8), mastMat);
      col.position.set(side * 7.8, 3.15, pz);
      ghyGrp.add(col);
    }
  }
  const boardTex = makeStationBoardTex();
  if (boardTex) {
    textures.push(boardTex);
    const boardMat = new THREE.MeshBasicMaterial({ map: boardTex, side: THREE.DoubleSide });
    for (const side of [-1, 1] as const) {
      const board = new THREE.Mesh(new THREE.PlaneGeometry(14, 3.2), boardMat);
      board.position.set(side * 10.6, 4.2, 0);
      board.rotation.y = side * (Math.PI / 2);
      ghyGrp.add(board);
    }
  }
  group.add(ghyGrp);

  // ── 5. Automatic Railway Level Crossings (Strictly Ground-Level Non-Bridge Roads!) ──
  const crossings: RailCrossing[] = [];
  const postMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
  const boomMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.65 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.7 });

  for (const sp of graph.spans) {
    if (sp.walkOnly || sp.isBridge || sp.highway === 'construction') continue;
    const pts = sp.trimmedPoints.length >= 2 ? sp.trimmedPoints : sp.points;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      if (a.y > 1.2 || b.y > 1.2) continue; // elevated approach/ramp — skip!
      for (let r = 0; r < raw.length - 1; r += 2) {
        const c = raw[r];
        const d = raw[Math.min(raw.length - 1, r + 2)];
        const hit = segmentIntersect2D(a.x, a.z, b.x, b.z, c.x, c.z, d.x, d.z);
        if (!hit) continue;
        if (crossings.some((ex) => Math.hypot(ex.x - hit.x, ex.z - hit.z) < 28)) continue;
        if (crossings.length >= 16) break;

        const rYaw = Math.atan2(b.x - a.x, b.z - a.z);
        const roadHW = Math.max(3.6, ((a.w + b.w) * 0.5) * 0.5);
        const railDX = d.x - c.x;
        const railDZ = d.z - c.z;
        const railLen = Math.hypot(railDX, railDZ) || 1;
        const railNX = -railDZ / railLen;
        const railNZ = railDX / railLen;

        const cGrp = new THREE.Group();
        cGrp.position.set(hit.x, 0, hit.z);
        cGrp.rotation.y = rYaw;

        const lampA = new THREE.MeshBasicMaterial({ color: 0x3b1212 });
        const lampB = new THREE.MeshBasicMaterial({ color: 0x3b1212 });

        const buildGateSide = (zSide: number): THREE.Mesh => {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 3.2, 8), postMat);
          post.position.set(roadHW + 1.2, 1.6, zSide);
          cGrp.add(post);

          const pivot = new THREE.Group();
          pivot.position.set(roadHW + 1.2, 1.25, zSide);
          const boom = new THREE.Mesh(new THREE.BoxGeometry(roadHW * 2 + 1.6, 0.14, 0.14), boomMat);
          boom.position.set(-(roadHW + 0.8), 0, 0);
          pivot.add(boom);
          for (let bs = 0; bs < 4; bs++) {
            const band = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.16, 0.16), stripeMat);
            band.position.set(-(1.4 + bs * (roadHW * 0.48)), 0, 0);
            pivot.add(band);
          }
          // Signal bulbs on mast
          const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), zSide > 0 ? lampA : lampB);
          bulb.position.set(roadHW + 1.2, 3.25, zSide);
          cGrp.add(bulb);
          cGrp.add(pivot);
          // Store boom pivot as Mesh-compatible Object3D cast
          return pivot as unknown as THREE.Mesh;
        };

        const boomL = buildGateSide(-6.8);
        const boomR = buildGateSide(6.8);
        void railNX; void railNZ;
        group.add(cGrp);

        crossings.push({
          id: `lc_${crossings.length}`,
          x: hit.x,
          z: hit.z,
          roadName: sp.name || 'Level Crossing',
          yaw: rYaw,
          halfWidth: roadHW,
          closed: false,
          gateAngle: 1.48,
          boomL,
          boomR,
          lampA,
          lampB,
        });
      }
    }
  }

  // ── 6. Three Live Scheduled Trains ──
  const trains: TrainActor[] = [
    { kind: 'express', label: 'Northeast Express', direction: 1, speed: 24, s: totalLen * 0.18, ...buildTrainConsist('express', group) },
    { kind: 'lhb', label: 'Saraighat Superfast', direction: -1, speed: 28, s: totalLen * 0.64, ...buildTrainConsist('lhb', group) },
    { kind: 'freight', label: 'Upper Assam Freight', direction: 1, speed: 15, s: totalLen * 0.44, ...buildTrainConsist('freight', group) },
  ];
  const trainDots: RailTrainDot[] = trains.map((t) => ({ x: 0, z: 0, yaw: 0, label: t.label, kind: t.kind }));
  const trainColliders: RailCarCollider[] = [];

  let prevSimT = -1;
  const update = (simTime: number) => {
    const dt = prevSimT < 0 ? 0.016 : Math.min(0.1, Math.max(0, simTime - prevSimT));
    prevSimT = simTime;
    trainColliders.length = 0;

    // Move live trains along their assigned broad-gauge track & sync solid OBB colliders
    for (let ti = 0; ti < trains.length; ti++) {
      const tr = trains[ti];
      tr.s += tr.direction * tr.speed * dt;
      if (tr.direction === 1 && tr.s > totalLen + 140) tr.s = -140;
      if (tr.direction === -1 && tr.s < -140) tr.s = totalLen + 140;

      const trackOff = tr.direction === 1 ? -TRACK_OFFSET_M : TRACK_OFFSET_M;
      for (let ci = 0; ci < tr.cars.length; ci++) {
        const carS = tr.s - tr.direction * ci * tr.carSpacing;
        const visible = carS >= -20 && carS <= totalLen + 20;
        tr.cars[ci].visible = visible;
        if (!visible) continue;
        const rp = sampleRailAtS(samples, totalLen, carS);
        const yaw = Math.atan2(rp.tx * tr.direction, rp.tz * tr.direction);
        const cx = rp.x + rp.nx * trackOff;
        const cz = rp.z + rp.nz * trackOff;
        tr.cars[ci].position.set(cx, 0.25, cz);
        tr.cars[ci].rotation.set(0, yaw, 0);
        const isLoco = ci === 0;
        trainColliders.push({
          x: cx,
          z: cz,
          yaw,
          hw: isLoco ? 1.65 : tr.kind === 'freight' ? 1.6 : 1.62,
          hl: isLoco ? 8.6 : tr.kind === 'freight' ? 7.4 : 8.2,
          h: isLoco ? 4.1 : tr.kind === 'freight' ? 3.6 : 3.9,
          kind: tr.kind,
        });
      }

      const head = sampleRailAtS(samples, totalLen, tr.s);
      trainDots[ti].x = head.x + head.nx * trackOff;
      trainDots[ti].z = head.z + head.nz * trackOff;
      trainDots[ti].yaw = Math.atan2(head.tx * tr.direction, head.tz * tr.direction);
    }

    // Update automated level crossings: close smoothly when any train is within 165m
    const blinkOn = Math.floor(simTime * 4) % 2 === 0;
    for (const lc of crossings) {
      let approaching = false;
      for (const tr of trains) {
        for (const car of tr.cars) {
          if (!car.visible) continue;
          if (Math.hypot(car.position.x - lc.x, car.position.z - lc.z) < 155) {
            approaching = true;
            break;
          }
        }
        if (approaching) break;
      }
      lc.closed = approaching;
      const targetAngle = approaching ? 0 : 1.48; // 0 = horizontal closed, 1.48 rad = raised vertical
      lc.gateAngle += (targetAngle - lc.gateAngle) * Math.min(1, dt * 4.5);
      lc.boomL.rotation.z = lc.gateAngle;
      lc.boomR.rotation.z = -lc.gateAngle;

      if (approaching) {
        lc.lampA.color.setHex(blinkOn ? 0xff2222 : 0x451212);
        lc.lampB.color.setHex(!blinkOn ? 0xff2222 : 0x451212);
      } else {
        lc.lampA.color.setHex(0x3b1212);
        lc.lampB.color.setHex(0x3b1212);
      }
    }
  };

  const getNearestClosedCrossingDist = (x: number, z: number): number => {
    let best = Infinity;
    for (const lc of crossings) {
      if (!lc.closed) continue;
      const d = Math.hypot(x - lc.x, z - lc.z);
      if (d < best) best = d;
    }
    return best;
  };

  const getNearestTrainDist = (x: number, z: number): number => {
    let best = Infinity;
    for (const td of trainDots) {
      const d = Math.hypot(x - td.x, z - td.z);
      if (d < best) best = d;
    }
    return best;
  };

  const dispose = () => {
    for (const t of textures) t.dispose();
  };

  return {
    group,
    polyline: raw,
    crossings,
    trainDots,
    trainColliders,
    oheCount,
    sleeperCount: sleeperCountPerTrack * 2,
    update,
    getNearestClosedCrossingDist,
    getNearestTrainDist,
    dispose,
  };
}
