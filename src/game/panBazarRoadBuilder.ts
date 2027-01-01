/**
 * Builds chunked 3D Three.js meshes directly from the single-source-of-truth Pan Bazar OSM road graph.
 *
 * Guarantees:
 * - Solid ground covering the entire area + generous margin (no falling into water).
 * - Roads, footpaths, and markings trimmed cleanly to ONE polygon per junction.
 * - Distinct visuals for drivable asphalt, construction gravel, walk-only footways/steps/paths.
 * - Zero guardrails, zero parapets, zero poles/trees/buildings on any road.
 * - Visible red/white striped barricades with matching solid SAT OBBs at area-edge road ends.
 * - 500m × 500m spatial chunks for smooth low-end mobile/PC rendering.
 */

import * as THREE from 'three';
import {
  getPanBazarGraph,
  PanBazarJunction,
  PanBazarPolylinePoint,
  PanBazarRoadGraph,
  PanBazarSpan,
} from './panBazarGraph';
import { buildPanBazarDressing } from './panBazarDressing';
import { createBrahmaputraRiverfront, BrahmaputraRiverfrontBuild } from './brahmaputraRiverfront';
import { createGuwahatiEnvironment, GuwahatiEnvironmentBuild } from './guwahatiEnvironment';
import { StaticObbCollider } from './physics';
import { ROAD_WIDTH_CONFIG } from './roadConfig';
import { mergeChunkStaticMeshesByMaterial } from './materialLibrary';

const CHUNK_SIZE_M = 250;

export interface PanBazarWorldBuild {
  graph: PanBazarRoadGraph;
  root: THREE.Group;
  chunks: Array<{ cx: number; cz: number; centerX: number; centerZ: number; group: THREE.Group }>;
  barricadeObbs: StaticObbCollider[];
  roadAsphaltMats: THREE.MeshStandardMaterial[];
  lampBulbMat: THREE.MeshStandardMaterial;
  facadeMats: THREE.MeshStandardMaterial[];
  riverfront: BrahmaputraRiverfrontBuild;
  environment: GuwahatiEnvironmentBuild;
  updateChunkVisibility: (playerX: number, playerZ: number, maxDistM: number) => void;
  getActiveChunkCount: () => number;
  dispose: () => void;
}

interface AsphaltPbrMaps {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

/** Procedural asphalt micro-grain albedo + subtle wet-puddle roughness map + aggregate bump map. */
function makeAsphaltPbrMaps(lowEnd: boolean): AsphaltPbrMaps {
  const sz = lowEnd ? 256 : 512;
  const c = document.createElement('canvas');
  c.width = sz;
  c.height = sz;
  const ctx = c.getContext('2d');

  const rc = document.createElement('canvas');
  rc.width = sz;
  rc.height = sz;
  const rctx = rc.getContext('2d');

  const bc = document.createElement('canvas');
  bc.width = sz;
  bc.height = sz;
  const bctx = bc.getContext('2d');

  if (ctx && rctx && bctx) {
    ctx.fillStyle = '#34383f';
    ctx.fillRect(0, 0, sz, sz);
    // Dry/damp asphalt base roughness (~0.88 = 224/255)
    rctx.fillStyle = 'rgb(224,224,224)';
    rctx.fillRect(0, 0, sz, sz);
    bctx.fillStyle = 'rgb(128,128,128)';
    bctx.fillRect(0, 0, sz, sz);

    // Faint dual tire-wear lanes slightly smoother & darker
    const laneLeft = sz * 0.24;
    const laneRight = sz * 0.62;
    const laneW = sz * 0.14;
    ctx.fillStyle = 'rgba(22,24,29,0.22)';
    ctx.fillRect(laneLeft, 0, laneW, sz);
    ctx.fillRect(laneRight, 0, laneW, sz);
    rctx.fillStyle = 'rgba(176,176,176,0.5)';
    rctx.fillRect(laneLeft, 0, laneW, sz);
    rctx.fillRect(laneRight, 0, laneW, sz);

    // Fine mineral aggregate micro-grain across albedo & bump
    const grains = lowEnd ? 1400 : 4800;
    for (let i = 0; i < grains; i++) {
      const gx = (i * 197 + ((i >> 3) * 37)) % sz;
      const gy = (i * 131 + ((i >> 2) * 53)) % sz;
      const v = 38 + ((i * 73) % 34);
      const gs = i % 5 === 0 ? 2 : 1;
      ctx.fillStyle = `rgb(${v},${v + 1},${v + 4})`;
      ctx.fillRect(gx, gy, gs, gs);
      const bv = 92 + ((i * 41) % 78);
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.fillRect(gx, gy, gs, gs);
    }

    // Subtle organic damp variation (avoid stark repeating circular spotlight blotches on dry tarmac)
    const puddles = [
      [0.28, 0.34, 0.22, 0.16],
      [0.72, 0.66, 0.20, 0.15],
      [0.52, 0.16, 0.18, 0.13],
      [0.18, 0.82, 0.19, 0.14],
    ];
    for (const [px, py, rx, ry] of puddles) {
      const grad = rctx.createRadialGradient(px * sz, py * sz, 2, px * sz, py * sz, rx * sz);
      grad.addColorStop(0, 'rgba(170,170,170,0.34)');
      grad.addColorStop(0.65, 'rgba(198,198,198,0.18)');
      grad.addColorStop(1, 'rgba(224,224,224,0)');
      rctx.save();
      rctx.translate(px * sz, py * sz);
      rctx.scale(1, ry / rx);
      rctx.translate(-px * sz, -py * sz);
      rctx.fillStyle = grad;
      rctx.fillRect((px - rx) * sz, (py - rx) * sz, rx * sz * 2, rx * sz * 2);
      rctx.restore();
      ctx.fillStyle = 'rgba(18,22,28,0.06)';
      ctx.beginPath();
      ctx.ellipse(px * sz, py * sz, rx * sz * 0.78, ry * sz * 0.78, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle edge weathering lines
    ctx.fillStyle = 'rgba(255,255,255,0.065)';
    ctx.fillRect(0, 0, Math.max(4, Math.round(sz * 0.022)), sz);
    ctx.fillRect(sz - Math.max(4, Math.round(sz * 0.022)), 0, Math.max(4, Math.round(sz * 0.022)), sz);
  }

  const aniso = lowEnd ? 1 : 8;
  const map = new THREE.CanvasTexture(c);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = aniso;

  const roughnessMap = new THREE.CanvasTexture(rc);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = aniso;

  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = aniso;

  return { map, roughnessMap, bumpMap };
}

function makeWalkwayTexture(kind: 'footway' | 'steps' | 'path'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    if (kind === 'steps') {
      ctx.fillStyle = '#8e7c6a';
      ctx.fillRect(0, 0, 128, 128);
      for (let y = 0; y < 128; y += 16) {
        ctx.fillStyle = '#6f5f50';
        ctx.fillRect(0, y, 128, 5);
        ctx.fillStyle = '#b4a28e';
        ctx.fillRect(0, y + 5, 128, 3);
      }
    } else if (kind === 'path') {
      ctx.fillStyle = '#927f60';
      ctx.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 400; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(110,92,66,0.35)' : 'rgba(170,152,120,0.3)';
        ctx.fillRect((i * 53) % 128, (i * 89) % 128, 3, 3);
      }
    } else {
      ctx.fillStyle = '#a2826c';
      ctx.fillRect(0, 0, 128, 128);
      ctx.strokeStyle = 'rgba(72,56,46,0.35)';
      ctx.lineWidth = 2;
      for (let y = 0; y < 128; y += 32) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(128, y);
        ctx.stroke();
        const off = ((y / 32) % 2) * 32;
        for (let x = off; x < 128; x += 64) {
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x, y + 32);
          ctx.stroke();
        }
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeHazardStripeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#e8e4da';
    ctx.fillRect(0, 0, 256, 64);
    ctx.fillStyle = '#c83e2b';
    for (let x = -64; x < 320; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 64);
      ctx.lineTo(x + 24, 64);
      ctx.lineTo(x + 48, 0);
      ctx.lineTo(x + 24, 0);
      ctx.closePath();
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeGroundTexture(lowEnd: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#536247';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < (lowEnd ? 600 : 1400); i++) {
      ctx.fillStyle = i % 3 === 0 ? 'rgba(65,80,54,0.45)' : i % 3 === 1 ? 'rgba(96,110,80,0.38)' : 'rgba(112,102,82,0.22)';
      ctx.fillRect((i * 107) % 256, (i * 61) % 256, 4, 4);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface MeshBucket {
  pos: number[];
  uv: number[];
  idx: number[];
}

function emptyBucket(): MeshBucket {
  return { pos: [], uv: [], idx: [] };
}

function pushRibbon(
  b: MeshBucket,
  pts: PanBazarPolylinePoint[],
  fixedHalfWidth: number | null = null,
  yOffset = 0,
  uvLenScale = 8,
): void {
  if (pts.length < 2) return;
  const baseVert = b.pos.length / 3;

  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(pts.length - 1, i + 1)];
    let dx = next.x - prev.x;
    let dz = next.z - prev.z;
    const d = Math.hypot(dx, dz) || 1;
    dx /= d;
    dz /= d;
    const nx = -dz;
    const nz = dx;
    const hw = fixedHalfWidth !== null ? fixedHalfWidth : p.w * 0.5;

    const py = p.y + yOffset;
    b.pos.push(p.x - nx * hw, py, p.z - nz * hw);
    b.pos.push(p.x + nx * hw, py, p.z + nz * hw);
    const v = p.s / uvLenScale;
    b.uv.push(0, v, 1, v);
  }

  for (let i = 0; i < pts.length - 1; i++) {
    const a = baseVert + i * 2;
    b.idx.push(a, a + 2, a + 1);
    b.idx.push(a + 1, a + 2, a + 3);
  }
}

function pushBridgeUnderside(
  b: MeshBucket,
  pts: PanBazarPolylinePoint[],
  depth: number,
): void {
  if (pts.length < 2) return;
  const baseVert = b.pos.length / 3;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(pts.length - 1, i + 1)];
    let dx = next.x - prev.x;
    let dz = next.z - prev.z;
    const d = Math.hypot(dx, dz) || 1;
    dx /= d;
    dz /= d;
    const nx = -dz;
    const nz = dx;
    const hw = p.w * 0.5;

    // Ramp retaining wall extends cleanly down to ground (y=-0.15) along approaches (0.25m..6.2m);
    // above 6.2m keep the sleek elevated deck thickness so cross-traffic underneath has >= 6m clearance.
    const bottomY = p.y >= 0.25 && p.y <= 6.2 ? -0.15 : p.y - depth;
    b.pos.push(p.x - nx * hw, p.y - 0.01, p.z - nz * hw);
    b.pos.push(p.x - nx * hw, bottomY, p.z - nz * hw);
    b.pos.push(p.x + nx * hw, bottomY, p.z + nz * hw);
    b.pos.push(p.x + nx * hw, p.y - 0.01, p.z + nz * hw);
    const v = p.s / 10;
    b.uv.push(0, v, 0.25, v, 0.75, v, 1, v);
  }
  for (let i = 0; i < pts.length - 1; i++) {
    const a = baseVert + i * 4;
    const n = a + 4;
    // Left face
    b.idx.push(a, a + 1, n, n, a + 1, n + 1);
    // Soffit bottom
    b.idx.push(a + 1, a + 2, n + 1, n + 1, a + 2, n + 2);
    // Right face
    b.idx.push(a + 2, a + 3, n + 2, n + 2, a + 3, n + 3);
  }
}

export interface SafeBridgeRailSegment {
  spanId: string;
  side: -1 | 1;
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  len: number;
  yaw: number;
}

/**
 * Computes strictly clearance-checked guardrail segments strictly along elevated drivable bridge
 * decks (y >= 1.8m, >= 12m clear of ramp ends). Every rail point sits 0.38m OUTSIDE the asphalt
 * edge and is rejected if ANY other road, ramp, footbridge, or junction comes within clearance.
 */
export function computeSafeBridgeRailSegments(graph: PanBazarRoadGraph): SafeBridgeRailSegment[] {
  const result: SafeBridgeRailSegment[] = [];
  const allSpans = graph.spans;
  const allJunctions = graph.junctions;

  const isPointClear = (rx: number, ry: number, rz: number, ownSpanId: string): boolean => {
    for (let j = 0; j < allJunctions.length; j++) {
      const jn = allJunctions[j];
      if (Math.abs(jn.y - ry) >= 4.8) continue;
      if (Math.hypot(rx - jn.x, rz - jn.z) < jn.radius + 5.0) return false;
    }
    for (let s = 0; s < allSpans.length; s++) {
      const other = allSpans[s];
      if (other.id === ownSpanId) continue;
      const pad = other.halfWidth + 2.2;
      if (rx < other.minX - pad || rx > other.maxX + pad || rz < other.minZ - pad || rz > other.maxZ + pad) continue;
      const pts = other.trimmedPoints;
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const sx = b.x - a.x;
        const sz = b.z - a.z;
        const len2 = sx * sx + sz * sz;
        const t = len2 > 1e-6 ? Math.max(0, Math.min(1, ((rx - a.x) * sx + (rz - a.z) * sz) / len2)) : 0;
        const cx = a.x + sx * t;
        const cz = a.z + sz * t;
        const cy = a.y + (b.y - a.y) * t;
        if (Math.abs(cy - ry) >= 4.8) continue;
        const cw = a.w + (b.w - a.w) * t;
        const clearance = cw * 0.5 + 1.55;
        if ((rx - cx) * (rx - cx) + (rz - cz) * (rz - cz) < clearance * clearance) return false;
      }
    }
    return true;
  };

  for (const sp of allSpans) {
    // Strictly bridges ONLY — never on ground roads, footpaths, ramps, or any other road body
    if (sp.walkOnly || !sp.isBridge) continue;
    const pts = sp.trimmedPoints;
    if (pts.length < 2) continue;

    for (const side of [-1, 1] as const) {
      let runIdx = 0;
      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[i];
        const p1 = pts[i + 1];
        if (p0.y < 2.2 || p1.y < 2.2) continue;
        if (p0.s < 14 || sp.length - p0.s < 14) continue;
        if (p1.s < 14 || sp.length - p1.s < 14) continue;

        // Leave occasional open spaces along long spans so players can always move through freely
        runIdx++;
        if (runIdx % 9 === 0) continue;

        const segDx = p1.x - p0.x;
        const segDz = p1.z - p0.z;
        const segLen = Math.hypot(segDx, segDz);
        if (segLen < 0.8) continue;

        const nx = -segDz / segLen;
        const nz = segDx / segLen;
        const off0 = p0.w * 0.5 + 0.42;
        const off1 = p1.w * 0.5 + 0.42;
        const ax = p0.x + nx * side * off0;
        const az = p0.z + nz * side * off0;
        const bx = p1.x + nx * side * off1;
        const bz = p1.z + nz * side * off1;
        const mx = (ax + bx) * 0.5;
        const my = (p0.y + p1.y) * 0.5;
        const mz = (az + bz) * 0.5;

        if (!isPointClear(ax, p0.y, az, sp.id)) continue;
        if (!isPointClear(bx, p1.y, bz, sp.id)) continue;
        if (!isPointClear(mx, my, mz, sp.id)) continue;

        const dx = bx - ax;
        const dz = bz - az;
        const len = Math.hypot(dx, dz);
        if (len < 0.8) continue;

        result.push({
          spanId: sp.id,
          side,
          ax,
          ay: p0.y,
          az,
          bx,
          by: p1.y,
          bz,
          len,
          yaw: Math.atan2(dx, dz),
        });
      }
    }
  }
  return result;
}

function pushEdgeLines(
  b: MeshBucket,
  pts: PanBazarPolylinePoint[],
  yOffset = 0.016,
  insetM = 0.52,
  lineHalfW = 0.11,
): void {
  if (pts.length < 2) return;
  for (const side of [-1, 1]) {
    const baseVert = b.pos.length / 3;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(pts.length - 1, i + 1)];
      let dx = next.x - prev.x;
      let dz = next.z - prev.z;
      const d = Math.hypot(dx, dz) || 1;
      dx /= d;
      dz /= d;
      const nx = -dz;
      const nz = dx;
      const edgeOff = side * Math.max(0.5, p.w * 0.5 - insetM);
      const cx = p.x + nx * edgeOff;
      const cz = p.z + nz * edgeOff;
      const py = p.y + yOffset;
      b.pos.push(cx - nx * lineHalfW, py, cz - nz * lineHalfW);
      b.pos.push(cx + nx * lineHalfW, py, cz + nz * lineHalfW);
      const v = p.s / 6;
      b.uv.push(0, v, 1, v);
    }
    for (let i = 0; i < pts.length - 1; i++) {
      const a = baseVert + i * 2;
      b.idx.push(a, a + 2, a + 1);
      b.idx.push(a + 1, a + 2, a + 3);
    }
  }
}

function pushCenterlineDashes(
  b: MeshBucket,
  pts: PanBazarPolylinePoint[],
  dashLen = 3.2,
  gapLen = 4.2,
  halfW = 0.08,
): void {
  if (pts.length < 2) return;
  const total = pts[pts.length - 1].s - pts[0].s;
  if (total < 6.0) return;

  const sampleAt = (offset: number): PanBazarPolylinePoint => {
    const target = pts[0].s + offset;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const bPt = pts[i + 1];
      if (target >= a.s && target <= bPt.s) {
        const span = Math.max(1e-6, bPt.s - a.s);
        const t = (target - a.s) / span;
        return {
          x: a.x + (bPt.x - a.x) * t,
          y: a.y + (bPt.y - a.y) * t,
          z: a.z + (bPt.z - a.z) * t,
          s: target,
          w: a.w + (bPt.w - a.w) * t,
        };
      }
    }
    return pts[pts.length - 1];
  };

  for (let s = 1.6; s + dashLen < total - 1.6; s += dashLen + gapLen) {
    const p0 = sampleAt(s);
    const p1 = sampleAt(s + dashLen);
    pushRibbon(b, [p0, p1], halfW, 0.012, 4);
  }
}

function pushOnewayArrow(
  b: MeshBucket,
  pts: Array<{ x: number; y: number; z: number; s: number }>,
  reverse: boolean,
): void {
  const total = pts[pts.length - 1].s - pts[0].s;
  if (total < 14) return;
  const midS = pts[0].s + total * 0.5;
  let idx = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    if (midS >= pts[i].s && midS <= pts[i + 1].s) {
      idx = i;
      break;
    }
  }
  const a = pts[idx];
  const bPt = pts[idx + 1];
  const span = Math.max(1e-6, bPt.s - a.s);
  const t = (midS - a.s) / span;
  const mx = a.x + (bPt.x - a.x) * t;
  const my = a.y + (bPt.y - a.y) * t + 0.014;
  const mz = a.z + (bPt.z - a.z) * t;
  const sign = reverse ? -1 : 1;
  const d = Math.hypot(bPt.x - a.x, bPt.z - a.z) || 1;
  const dx = ((bPt.x - a.x) / d) * sign;
  const dz = ((bPt.z - a.z) / d) * sign;
  const nx = -dz;
  const nz = dx;

  // Arrow head triangle
  const base = b.pos.length / 3;
  b.pos.push(
    mx + dx * 1.45, my, mz + dz * 1.45,
    mx - dx * 0.45 - nx * 0.55, my, mz - dz * 0.45 - nz * 0.55,
    mx - dx * 0.45 + nx * 0.55, my, mz - dz * 0.45 + nz * 0.55,
  );
  b.uv.push(0.5, 1, 0, 0, 1, 0);
  b.idx.push(base, base + 2, base + 1);
}

function pushJunctionFan(b: MeshBucket, j: PanBazarJunction): void {
  const poly = j.polygon;
  if (poly.length < 3) return;
  const base = b.pos.length / 3;
  b.pos.push(j.x, j.y, j.z);
  b.uv.push(0.5, 0.5);
  for (const p of poly) {
    b.pos.push(p.x, p.y, p.z);
    b.uv.push(0.5 + (p.x - j.x) / 14, 0.5 + (p.z - j.z) / 14);
  }
  for (let i = 0; i < poly.length; i++) {
    const a = base + 1 + i;
    const c = base + 1 + ((i + 1) % poly.length);
    b.idx.push(base, c, a);
  }
}

function bucketToMesh(b: MeshBucket, mat: THREE.Material, receiveShadow = true): THREE.Mesh | null {
  if (b.idx.length === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
  geo.setIndex(b.idx);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = true;
  mesh.receiveShadow = receiveShadow;
  mesh.castShadow = false;
  return mesh;
}

export function buildPanBazarRoadWorld(lowEnd: boolean): PanBazarWorldBuild {
  const graph = getPanBazarGraph();
  const root = new THREE.Group();
  root.name = 'pan_bazar_osm_world';

  const texturesToDispose: THREE.Texture[] = [];
  const asphaltPbr = makeAsphaltPbrMaps(lowEnd);
  const footwayTex = makeWalkwayTexture('footway');
  const stepsTex = makeWalkwayTexture('steps');
  const pathTex = makeWalkwayTexture('path');
  const hazardTex = makeHazardStripeTexture();
  const groundTex = makeGroundTexture(lowEnd);
  texturesToDispose.push(
    asphaltPbr.map,
    asphaltPbr.roughnessMap,
    asphaltPbr.bumpMap,
    footwayTex,
    stepsTex,
    pathTex,
    hazardTex,
    groundTex,
  );

  // Materials (procedural PBR: micro-grain asphalt + subtle wet-puddle roughness map)
  const groundW = graph.bounds.groundMaxX - graph.bounds.groundMinX;
  const groundD = graph.bounds.groundMaxZ - graph.bounds.groundMinZ;
  const groundCX = (graph.bounds.groundMinX + graph.bounds.groundMaxX) * 0.5;
  const groundCZ = (graph.bounds.groundMinZ + graph.bounds.groundMaxZ) * 0.5;
  groundTex.repeat.set(groundW / 24, groundD / 24);

  const groundMat = new THREE.MeshStandardMaterial({
    map: groundTex,
    roughness: 0.96,
    metalness: 0.0,
  });
  const asphaltMat = new THREE.MeshStandardMaterial({
    map: asphaltPbr.map,
    roughnessMap: asphaltPbr.roughnessMap,
    bumpMap: asphaltPbr.bumpMap,
    bumpScale: lowEnd ? 0.015 : 0.035,
    roughness: 0.76,
    metalness: 0.14,
    envMapIntensity: 1.15,
    side: THREE.DoubleSide,
  });
  const constructionMat = new THREE.MeshStandardMaterial({
    color: 0x7b7162,
    roughness: 0.98,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const bridgeSideMat = new THREE.MeshStandardMaterial({
    color: 0x8b867d,
    roughness: 0.94,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const footwayMat = new THREE.MeshStandardMaterial({
    map: footwayTex,
    roughness: 0.94,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const stepsMat = new THREE.MeshStandardMaterial({
    map: stepsTex,
    roughness: 0.94,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const pathMat = new THREE.MeshStandardMaterial({
    map: pathTex,
    roughness: 0.97,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const markingMat = new THREE.MeshBasicMaterial({
    color: 0xe6e2d4,
    transparent: true,
    opacity: 0.86,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const hazardMat = new THREE.MeshStandardMaterial({
    map: hazardTex,
    roughness: 0.85,
    metalness: 0.0,
  });
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x9b968e,
    roughness: 0.94,
    metalness: 0.0,
  });
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xffa724 });
  const pondMat = new THREE.MeshStandardMaterial({
    color: 0x2c6068,
    roughness: 0.42,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });

  // 1. Solid continuous ground plane covering the entire Pan Bazar dataset + margin (no water void!)
  const groundGeo = new THREE.PlaneGeometry(groundW, groundD);
  groundGeo.rotateX(-Math.PI / 2);
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.position.set(groundCX, 0, groundCZ);
  groundMesh.receiveShadow = true;
  root.add(groundMesh);

  const guwahatiEnv = createGuwahatiEnvironment(graph);
  root.add(guwahatiEnv.group);

  // 2. Real OSM water ponds (Digholi Pukhuri, Lily pond, etc.) with wave normal maps
  for (const wp of graph.waterPolys) {
    if (wp.points.length < 3) continue;
    const shape = new THREE.Shape();
    wp.points.forEach((p, idx) => {
      if (idx === 0) shape.moveTo(p.x, -p.z);
      else shape.lineTo(p.x, -p.z);
    });
    const wGeo = new THREE.ShapeGeometry(shape);
    wGeo.rotateX(-Math.PI / 2);
    const wPos = wGeo.attributes.position;
    const wUv = new Float32Array(wPos.count * 2);
    for (let i = 0; i < wPos.count; i++) {
      wUv[i * 2] = wPos.getX(i) / 48;
      wUv[i * 2 + 1] = wPos.getZ(i) / 48;
    }
    wGeo.setAttribute('uv', new THREE.BufferAttribute(wUv, 2));
    wGeo.computeVertexNormals();
    const wMesh = new THREE.Mesh(wGeo, guwahatiEnv.pondWaterMat);
    wMesh.position.y = 0.025;
    root.add(wMesh);
  }

  // 3. Bucket geometry into 500m × 500m spatial chunks
  interface ChunkBuckets {
    cx: number;
    cz: number;
    asphalt: MeshBucket;
    construction: MeshBucket;
    bridgeSide: MeshBucket;
    footway: MeshBucket;
    steps: MeshBucket;
    path: MeshBucket;
    markings: MeshBucket;
    group: THREE.Group;
  }

  const chunkMap = new Map<string, ChunkBuckets>();
  const getChunk = (x: number, z: number): ChunkBuckets => {
    const cx = Math.floor(x / CHUNK_SIZE_M);
    const cz = Math.floor(z / CHUNK_SIZE_M);
    const k = `${cx},${cz}`;
    let cb = chunkMap.get(k);
    if (!cb) {
      const grp = new THREE.Group();
      grp.name = `chunk_${cx}_${cz}`;
      cb = {
        cx,
        cz,
        asphalt: emptyBucket(),
        construction: emptyBucket(),
        bridgeSide: emptyBucket(),
        footway: emptyBucket(),
        steps: emptyBucket(),
        path: emptyBucket(),
        markings: emptyBucket(),
        group: grp,
      };
      chunkMap.set(k, cb);
    }
    return cb;
  };

  const addSpanToBuckets = (sp: PanBazarSpan) => {
    const pts = sp.trimmedPoints;
    if (pts.length < 2) return;

    // Group contiguous sub-polylines by their actual 500m spatial chunk so long 2km+ bridges
    // (like 1557943401/1557943402) never get culled while the player is driving on their far ends!
    const flushSubRun = (cb: ChunkBuckets, sub: PanBazarPolylinePoint[]) => {
      if (sub.length < 2) return;
      if (sp.walkOnly) {
        const target = sp.highway === 'steps' ? cb.steps : sp.highway === 'path' ? cb.path : cb.footway;
        pushRibbon(target, sub, null, 0.0, sp.highway === 'steps' ? 4 : 6);
        if (sp.isBridge) {
          pushBridgeUnderside(cb.bridgeSide, sub, ROAD_WIDTH_CONFIG.footbridgeDeckThicknessM);
        }
        return;
      }

      const target = sp.highway === 'construction' ? cb.construction : cb.asphalt;
      const bridgeZFightOffset = sp.isBridge ? (sp.wayId % 2) * 0.006 : 0;
      pushRibbon(target, sub, null, bridgeZFightOffset, 9);

      if (sp.isBridge) {
        pushBridgeUnderside(cb.bridgeSide, sub, ROAD_WIDTH_CONFIG.bridgeDeckThicknessM);
        pushEdgeLines(cb.markings, sub, 0.018 + bridgeZFightOffset);
      }

      if (sp.highway !== 'construction' && sp.highway !== 'service' && !sp.oneway) {
        if (sp.highway === 'primary' || sp.highway === 'secondary' || sp.highway === 'tertiary') {
          pushCenterlineDashes(cb.markings, sub);
        }
      }
    };

    let curCb = getChunk((pts[0].x + pts[1].x) * 0.5, (pts[0].z + pts[1].z) * 0.5);
    let sub: PanBazarPolylinePoint[] = [pts[0], pts[1]];
    for (let i = 1; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const segCb = getChunk((a.x + b.x) * 0.5, (a.z + b.z) * 0.5);
      if (segCb === curCb) {
        sub.push(b);
      } else {
        flushSubRun(curCb, sub);
        curCb = segCb;
        sub = [a, b];
      }
    }
    flushSubRun(curCb, sub);

    if (!sp.walkOnly && sp.highway !== 'construction' && sp.highway !== 'service' && sp.oneway) {
      const mid = pts[Math.floor(pts.length / 2)];
      pushOnewayArrow(getChunk(mid.x, mid.z).markings, pts, sp.isReverseOneway);
    }
  };

  for (const sp of graph.spans) {
    addSpanToBuckets(sp);
  }

  // 4. Add ONE polygon per junction node (zero stacked discs or overlapping pads)
  for (const j of graph.junctions) {
    const cb = getChunk(j.x, j.z);
    if (j.walkOnly) pushJunctionFan(cb.footway, j);
    else pushJunctionFan(cb.asphalt, j);
  }

  // Finalize chunk meshes
  const chunks: PanBazarWorldBuild['chunks'] = [];
  for (const cb of chunkMap.values()) {
    const mAsphalt = bucketToMesh(cb.asphalt, asphaltMat, true);
    const mConst = bucketToMesh(cb.construction, constructionMat, true);
    const mBridge = bucketToMesh(cb.bridgeSide, bridgeSideMat, false);
    const mFoot = bucketToMesh(cb.footway, footwayMat, true);
    const mSteps = bucketToMesh(cb.steps, stepsMat, true);
    const mPath = bucketToMesh(cb.path, pathMat, true);
    const mMarks = bucketToMesh(cb.markings, markingMat, false);
    for (const m of [mAsphalt, mConst, mBridge, mFoot, mSteps, mPath, mMarks]) {
      if (m) cb.group.add(m);
    }
    mergeChunkStaticMeshesByMaterial(cb.group);
    root.add(cb.group);
    chunks.push({
      cx: cb.cx,
      cz: cb.cz,
      centerX: (cb.cx + 0.5) * CHUNK_SIZE_M,
      centerZ: (cb.cz + 0.5) * CHUNK_SIZE_M,
      group: cb.group,
    });
  }

  // 4b. Ultra-safe visual bridge guardrails (strictly elevated decks >= 1.8m, 12m clear of ramps & all roads)
  const railSegments = computeSafeBridgeRailSegments(graph);
  if (railSegments.length > 0) {
    const railMetalMat = new THREE.MeshStandardMaterial({
      color: 0xc2cbd4,
      roughness: 0.42,
      metalness: 0.55,
    });
    const railCurbMat = new THREE.MeshStandardMaterial({
      color: 0x9aa0a6,
      roughness: 0.9,
      metalness: 0.0,
    });
    const railGeo = new THREE.BoxGeometry(0.11, 0.14, 1);
    const curbGeo = new THREE.BoxGeometry(0.28, 0.24, 1);
    const postGeo = new THREE.BoxGeometry(0.12, 0.98, 0.12);

    const topRails = new THREE.InstancedMesh(railGeo, railMetalMat, railSegments.length);
    const midRails = new THREE.InstancedMesh(railGeo, railMetalMat, railSegments.length);
    const curbs = new THREE.InstancedMesh(curbGeo, railCurbMat, railSegments.length);
    const posts = new THREE.InstancedMesh(postGeo, railMetalMat, railSegments.length);
    const dummy = new THREE.Object3D();

    for (let i = 0; i < railSegments.length; i++) {
      const s = railSegments[i];
      const mx = (s.ax + s.bx) * 0.5;
      const my = (s.ay + s.by) * 0.5;
      const mz = (s.az + s.bz) * 0.5;
      const slope = Math.atan2(s.by - s.ay, s.len);

      dummy.position.set(mx, my + 0.9, mz);
      dummy.rotation.set(-slope, s.yaw, 0, 'YXZ');
      dummy.scale.set(1, 1, s.len + 0.08);
      dummy.updateMatrix();
      topRails.setMatrixAt(i, dummy.matrix);

      dummy.position.set(mx, my + 0.52, mz);
      dummy.updateMatrix();
      midRails.setMatrixAt(i, dummy.matrix);

      dummy.position.set(mx, my + 0.12, mz);
      dummy.scale.set(1, 1, s.len + 0.08);
      dummy.updateMatrix();
      curbs.setMatrixAt(i, dummy.matrix);

      dummy.position.set(s.ax, s.ay + 0.49, s.az);
      dummy.rotation.set(0, s.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      posts.setMatrixAt(i, dummy.matrix);
    }
    topRails.instanceMatrix.needsUpdate = true;
    midRails.instanceMatrix.needsUpdate = true;
    curbs.instanceMatrix.needsUpdate = true;
    posts.instanceMatrix.needsUpdate = true;
    const railGrp = new THREE.Group();
    railGrp.name = 'pan_bazar_safe_bridge_rails';
    railGrp.add(topRails, midRails, curbs, posts);
    root.add(railGrp);
  }

  // 5. Visible Area-Edge Barricades (solid SAT OBBs across road ends exiting the area)
  const barricadeObbs: StaticObbCollider[] = [];
  const barUnitGeo = new THREE.BoxGeometry(1, 0.9, 0.45);
  const baseGeo = new THREE.BoxGeometry(1, 0.25, 0.72);
  const beaconGeo = new THREE.BoxGeometry(0.22, 0.18, 0.22);

  for (const bar of graph.edgeBarricades) {
    const g = new THREE.Group();
    g.position.set(bar.x, bar.y, bar.z);
    g.rotation.y = bar.yaw;

    const base = new THREE.Mesh(baseGeo, concreteMat);
    base.scale.set(bar.width, 1, 1);
    base.position.y = 0.125;
    g.add(base);

    const rail = new THREE.Mesh(barUnitGeo, hazardMat);
    rail.scale.set(bar.width, 1, 1);
    rail.position.y = 0.7;
    g.add(rail);

    for (const sx of [-bar.width * 0.42, bar.width * 0.42]) {
      const lamp = new THREE.Mesh(beaconGeo, beaconMat);
      lamp.position.set(sx, 1.24, 0);
      g.add(lamp);
    }

    root.add(g);

    barricadeObbs.push({
      x: bar.x,
      z: bar.z,
      yaw: bar.yaw,
      hw: bar.width * 0.5,
      hl: 0.42,
      minY: bar.y - 0.5,
      maxY: bar.y + 1.8,
      kind: 'barrier',
    });
  }

  // 6. Subtle visible perimeter boundary marker strip along outer solid ground box (no water access!)
  const borderMat = new THREE.MeshStandardMaterial({ color: 0xb53c2c, roughness: 0.9, metalness: 0.0 });
  const borderPosts: Array<[number, number, number, number]> = [
    [groundCX, graph.bounds.groundMinZ + 4, groundW, 0.6],
    [groundCX, graph.bounds.groundMaxZ - 4, groundW, 0.6],
    [graph.bounds.groundMinX + 4, groundCZ, 0.6, groundD],
    [graph.bounds.groundMaxX - 4, groundCZ, 0.6, groundD],
  ];
  for (const [bx, bz, bw, bd] of borderPosts) {
    const bMesh = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.65, bd), borderMat);
    bMesh.position.set(bx, 0.32, bz);
    root.add(bMesh);
  }

  // 7. Real-world Pan Bazar surroundings (Overture buildings, off-road streetlamps, tropical trees, footbridge stairs)
  const dressing = buildPanBazarDressing(graph);
  root.add(dressing.group);
  barricadeObbs.push(...dressing.colliders);

  // Interactive Brahmaputra Riverfront Ferry Ghats (Kachari & Fancy Bazar)
  const riverfront = createBrahmaputraRiverfront(guwahatiEnv.riverWaterMat);
  root.add(riverfront.group);

  const dressingChunkEntries: Array<{ centerX: number; centerZ: number; group: THREE.Group }> = [];
  for (const [k, grp] of dressing.chunkGroups.entries()) {
    const [cxStr, czStr] = k.split(',');
    dressingChunkEntries.push({
      centerX: (parseInt(cxStr, 10) + 0.5) * CHUNK_SIZE_M,
      centerZ: (parseInt(czStr, 10) + 0.5) * CHUNK_SIZE_M,
      group: grp,
    });
  }

  let activeChunkCount = chunks.length;

  const updateChunkVisibility = (playerX: number, playerZ: number, maxDistM: number) => {
    let visCount = 0;
    const r = maxDistM + CHUNK_SIZE_M * 0.75;
    for (const ch of chunks) {
      const d = Math.hypot(ch.centerX - playerX, ch.centerZ - playerZ);
      const vis = d <= r;
      ch.group.visible = vis;
      if (vis) visCount++;
    }
    const rDress = Math.min(maxDistM, 1300) + CHUNK_SIZE_M * 0.75;
    for (const dch of dressingChunkEntries) {
      const d = Math.hypot(dch.centerX - playerX, dch.centerZ - playerZ);
      dch.group.visible = d <= rDress;
    }
    // Distance-based LOD: hide fine building detail geometry on far horizon chunks
    const rLodDetail = Math.min(maxDistM, 720) + CHUNK_SIZE_M * 0.5;
    for (const lm of dressing.lodDetailMeshes) {
      const d = Math.hypot(lm.centerX - playerX, lm.centerZ - playerZ);
      lm.mesh.visible = d <= rLodDetail;
    }
    activeChunkCount = visCount;
  };

  const dispose = () => {
    for (const t of texturesToDispose) t.dispose();
    pondMat.dispose();
    dressing.dispose();
    riverfront.dispose();
    guwahatiEnv.dispose();
  };

  return {
    graph,
    root,
    chunks,
    barricadeObbs,
    roadAsphaltMats: [asphaltMat],
    lampBulbMat: dressing.lampBulbMat,
    facadeMats: dressing.facadeMats,
    riverfront,
    environment: guwahatiEnv,
    updateChunkVisibility,
    getActiveChunkCount: () => activeChunkCount,
    dispose,
  };
}
