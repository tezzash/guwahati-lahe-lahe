/**
 * Single source of truth for the Pan Bazar OpenStreetMap road graph, geometry parameters,
 * junction polygons, walk-only enforcement, edge barricades, physics height queries, and GPS routing.
 *
 * Step 2b upgrades (Pan Bazar only):
 * - All widths, clearances, deck thicknesses, and ramp grades live in src/game/roadConfig.ts.
 * - Drivable bridges and ramps are +2m wider than their connected road.
 * - Junctions widen to match connected arms with rounded quadratic-Bezier corners (one polygon each).
 * - Widths taper gradually between connected roads along spans.
 * - Non-junction overlapping widened stretches are narrowed strictly along the overlap (never moving centre lines)
 *   and recorded in `graph.narrowedStretches`.
 * - Bridges target >= 6.0m clear underneath (7.00m top - 0.85m soffit - 0.04m ground = 6.11m clear)
 *   with smooth parabolic ease-in/ease-out ramps strictly <= 8.0% peak grade.
 * - Fast `getOverheadBridgeClearance(x, z, curY)` powers smooth chase camera lowering under decks.
 */

import { PAN_BAZAR_HIGHWAY_WAYS, PAN_BAZAR_NODES, PAN_BAZAR_WATER_WAYS } from './panBazarOsmData';
import { projectGpsToWorld } from './projection';
import {
  evaluateSmoothRampY,
  getBaseRoadWidth,
  ROAD_WIDTH_CONFIG,
} from './roadConfig';

export interface PanBazarNode {
  id: number;
  lat: number;
  lon: number;
  x: number;
  y: number;
  z: number;
  wayIds: number[];
  drivableWayIds: number[];
  walkOnlyWayIds: number[];
  isElevatedOnly: boolean;
  isJunction: boolean;
  junctionKind: 'none' | 'drivable' | 'walk_only';
  distToGroundM: number;
}

export interface PanBazarPolylinePoint {
  x: number;
  y: number;
  z: number;
  s: number;
  /** Full road width (metres) at this exact vertex (gradually tapered & overlap-narrowed). */
  w: number;
}

export interface PanBazarSpan {
  id: string;
  wayId: number;
  highway: string;
  name: string;
  walkOnly: boolean;
  oneway: boolean;
  isReverseOneway: boolean;
  isBridge: boolean;
  isTunnel: boolean;
  layer: number;
  surface: string;
  lanes: number;
  /** Base target width from roadConfig.ts (including +2m on drivable bridges/ramps). */
  width: number;
  halfWidth: number;
  fromNodeId: number;
  toNodeId: number;
  nodeIds: number[];
  points: PanBazarPolylinePoint[];
  length: number;
  trimStartM: number;
  trimEndM: number;
  trimmedPoints: PanBazarPolylinePoint[];
  /** True elevation-start/end widths matched at junction mouths for smooth tapering. */
  startWidth: number;
  endWidth: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface PanBazarJunctionArm {
  spanId: string;
  atStart: boolean;
  angle: number;
  dx: number;
  dz: number;
  halfWidth: number;
  trimDist: number;
  mouthY: number;
  leftX: number;
  leftZ: number;
  rightX: number;
  rightZ: number;
}

export interface PanBazarJunction {
  nodeId: number;
  x: number;
  y: number;
  z: number;
  walkOnly: boolean;
  arms: PanBazarJunctionArm[];
  /** Single ordered polygon per junction with rounded corner fillets. */
  polygon: Array<{ x: number; z: number; y: number }>;
  radius: number;
}

export interface PanBazarEdgeBarricade {
  nodeId: number;
  wayId: number;
  highway: string;
  name: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  width: number;
}

export interface PanBazarWaterPoly {
  id: number;
  name: string;
  points: Array<{ x: number; z: number }>;
}

export interface PanBazarBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  groundMinX: number;
  groundMaxX: number;
  groundMinZ: number;
  groundMaxZ: number;
}

export interface PanBazarSpawn {
  x: number;
  y: number;
  z: number;
  yaw: number;
  roadName: string;
  wayId: number;
}

export interface NarrowedStretchRecord {
  spanId: string;
  wayId: number;
  name: string;
  highway: string;
  originalWidthM: number;
  narrowedWidthM: number;
  lengthM: number;
  x: number;
  z: number;
  overlapsSpanId: string;
  overlapsWayId: number;
  overlapsName: string;
  clampedAtMinWidth: boolean;
}

export interface InsufficientRampRecord {
  spanId: string;
  wayId: number;
  name: string;
  highway: string;
  availableLengthM: number;
  requiredLengthM: number;
  continuesOntoConnectedSpan: boolean;
  maxAchievableTopY: number;
}

export interface PanBazarStats {
  totalHighwayWays: number;
  drivableWays: number;
  walkOnlyWays: number;
  spanCount: number;
  drivableJunctionCount: number;
  walkOnlyJunctionCount: number;
  edgeBarricadeCount: number;
  openDeadEndCount: number;
  waterPolyCount: number;
  bridgeWayCount: number;
  onewayWayCount: number;
  narrowedStretchCount: number;
  insufficientRampWayCount: number;
  highwayCounts: Record<string, number>;
}

export interface RideSample {
  y: number;
  onRoad: boolean;
  onBridge: boolean;
  onWalkOnly: boolean;
  roadName: string;
  highway: string;
  surface: 'tarmac' | 'wet_tarmac' | 'concrete' | 'brick' | 'grass';
  spanId: string | null;
  pushX: number;
  pushZ: number;
}

export interface OverheadBridgeSample {
  underBridge: boolean;
  clearanceM: number;
  deckTopY: number;
  deckBottomY: number;
  spanId: string | null;
}

export interface BridgeEdgeClamp {
  clamped: boolean;
  pushX: number;
  pushZ: number;
  normalX: number;
  normalZ: number;
  depth: number;
}

const DRIVABLE_HIGHWAYS = new Set([
  'primary',
  'primary_link',
  'secondary',
  'secondary_link',
  'tertiary',
  'tertiary_link',
  'residential',
  'service',
  'living_street',
  'unclassified',
  'construction',
]);

const WALK_ONLY_HIGHWAYS = new Set(['footway', 'steps', 'path']);

const EDGE_BARRICADE_HIGHWAYS = new Set([
  'primary',
  'primary_link',
  'secondary',
  'secondary_link',
  'tertiary',
  'tertiary_link',
  'unclassified',
]);

const GRID_CELL_M = 40;
const GROUND_MARGIN_M = 240;

function computeLanes(tags: Record<string, string>): number {
  const hw = tags.highway || 'residential';
  const rawLanes = tags.lanes ? parseInt(tags.lanes, 10) : NaN;
  const isOneway = tags.oneway === 'yes' || tags.oneway === '1' || tags.oneway === '-1';
  if (Number.isFinite(rawLanes) && rawLanes > 0) return rawLanes;
  switch (hw) {
    case 'primary':
      return isOneway ? 2 : 4;
    case 'secondary':
    case 'tertiary':
    case 'residential':
    case 'unclassified':
    case 'construction':
      return 2;
    default:
      return 1;
  }
}

function isWayElevated(tags: Record<string, string>): boolean {
  if (tags.bridge === 'yes') return true;
  const layer = tags.layer ? parseInt(tags.layer, 10) : 0;
  return Number.isFinite(layer) && layer > 0;
}

function buildPolylinePoints(
  nodeIds: number[],
  nodeMap: Map<number, PanBazarNode>,
  baseWidth: number,
  isElevated: boolean,
  walkOnly: boolean,
): { points: PanBazarPolylinePoint[]; length: number } {
  const baseY = walkOnly ? ROAD_WIDTH_CONFIG.groundWalkY : ROAD_WIDTH_CONFIG.groundRoadY;
  const targetY = walkOnly ? ROAD_WIDTH_CONFIG.footbridgeTargetY : ROAD_WIDTH_CONFIG.bridgeTargetY;
  const rampLen = walkOnly ? 24 : ROAD_WIDTH_CONFIG.drivableRampLengthM;
  const stepMax = ROAD_WIDTH_CONFIG.rampSubdivideStepM;

  const points: PanBazarPolylinePoint[] = [];
  let s = 0;

  for (let i = 0; i < nodeIds.length; i++) {
    const n = nodeMap.get(nodeIds[i]);
    if (!n) continue;

    // Walk-only footbridge decks (e.g. skywalks over G.N.B Road / MG Road) stay at full overhead clearance height.
    const nodeY =
      walkOnly && isElevated && n.drivableWayIds.length === 0 ? targetY : n.y;

    if (points.length === 0) {
      points.push({ x: n.x, y: nodeY, z: n.z, s: 0, w: baseWidth });
      continue;
    }

    const prevNode = nodeMap.get(nodeIds[i - 1])!;
    const segLen = Math.hypot(n.x - prevNode.x, n.z - prevNode.z);

    // Subdivide elevated ramp segments so parabolic ease-in/out renders & drives smoothly
    // without moving X/Z centre lines.
    const needsSubdiv =
      isElevated &&
      !walkOnly &&
      segLen > stepMax + 0.5 &&
      (prevNode.distToGroundM < rampLen + segLen || n.distToGroundM < rampLen + segLen);

    if (needsSubdiv) {
      const steps = Math.max(2, Math.ceil(segLen / stepMax));
      for (let k = 1; k < steps; k++) {
        const t = k / steps;
        const x = prevNode.x + (n.x - prevNode.x) * t;
        const z = prevNode.z + (n.z - prevNode.z) * t;
        const dA = Number.isFinite(prevNode.distToGroundM) ? prevNode.distToGroundM : Infinity;
        const dB = Number.isFinite(n.distToGroundM) ? n.distToGroundM : Infinity;
        const d =
          !Number.isFinite(dA) && !Number.isFinite(dB)
            ? Infinity
            : Math.min(dA + t * segLen, dB + (1 - t) * segLen);
        const y = Number.isFinite(d)
          ? evaluateSmoothRampY(d, baseY, targetY, rampLen)
          : targetY;
        s += Math.hypot(x - points[points.length - 1].x, z - points[points.length - 1].z);
        points.push({ x, y, z, s, w: baseWidth });
      }
    }

    s += Math.hypot(n.x - points[points.length - 1].x, n.z - points[points.length - 1].z);
    points.push({ x: n.x, y: nodeY, z: n.z, s, w: baseWidth });
  }

  return { points, length: s };
}

function samplePointAtS(pts: PanBazarPolylinePoint[], targetS: number): PanBazarPolylinePoint {
  if (pts.length === 0) return { x: 0, y: 0, z: 0, s: 0, w: 6 };
  if (targetS <= pts[0].s) return { ...pts[0] };
  const last = pts[pts.length - 1];
  if (targetS >= last.s) return { ...last };
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (targetS >= a.s && targetS <= b.s) {
      const span = Math.max(1e-6, b.s - a.s);
      const t = (targetS - a.s) / span;
      return {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        z: a.z + (b.z - a.z) * t,
        s: targetS,
        w: a.w + (b.w - a.w) * t,
      };
    }
  }
  return { ...last };
}

function slicePolylineByTrim(
  pts: PanBazarPolylinePoint[],
  trimStartM: number,
  trimEndM: number,
): PanBazarPolylinePoint[] {
  const total = pts[pts.length - 1]?.s ?? 0;
  if (total < 0.05 || pts.length < 2) return pts.map((p) => ({ ...p }));
  const s0 = Math.max(0, Math.min(total - 0.05, trimStartM));
  const s1 = Math.max(s0 + 0.05, Math.min(total, total - trimEndM));

  const out: PanBazarPolylinePoint[] = [samplePointAtS(pts, s0)];
  for (let i = 1; i < pts.length - 1; i++) {
    if (pts[i].s > s0 + 0.05 && pts[i].s < s1 - 0.05) {
      out.push({ ...pts[i] });
    }
  }
  out.push(samplePointAtS(pts, s1));
  return out;
}

function directionAlongSpan(span: PanBazarSpan, atStart: boolean): { dx: number; dz: number } {
  const pts = span.points;
  if (pts.length < 2) return { dx: 1, dz: 0 };
  if (atStart) {
    const a = pts[0];
    for (let i = 1; i < pts.length; i++) {
      const d = Math.hypot(pts[i].x - a.x, pts[i].z - a.z);
      if (d > 0.25) return { dx: (pts[i].x - a.x) / d, dz: (pts[i].z - a.z) / d };
    }
    const d = Math.hypot(pts[1].x - a.x, pts[1].z - a.z) || 1;
    return { dx: (pts[1].x - a.x) / d, dz: (pts[1].z - a.z) / d };
  }
  const b = pts[pts.length - 1];
  for (let i = pts.length - 2; i >= 0; i--) {
    const d = Math.hypot(pts[i].x - b.x, pts[i].z - b.z);
    if (d > 0.25) return { dx: (pts[i].x - b.x) / d, dz: (pts[i].z - b.z) / d };
  }
  const p = pts[pts.length - 2];
  const d = Math.hypot(p.x - b.x, p.z - b.z) || 1;
  return { dx: (p.x - b.x) / d, dz: (p.z - b.z) / d };
}

function pointInPolygon(x: number, z: number, poly: Array<{ x: number; z: number }>): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const zi = poly[i].z;
    const xj = poly[j].x;
    const zj = poly[j].z;
    const intersect = zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function closestPointOnSegment2D(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): { x: number; z: number; t: number; dist: number } {
  const dx = bx - ax;
  const dz = bz - az;
  const len2 = dx * dx + dz * dz;
  if (len2 < 1e-8) {
    return { x: ax, z: az, t: 0, dist: Math.hypot(px - ax, pz - az) };
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / len2));
  const cx = ax + dx * t;
  const cz = az + dz * t;
  return { x: cx, z: cz, t, dist: Math.hypot(px - cx, pz - cz) };
}

function rayIntersection2D(
  px: number,
  pz: number,
  dx: number,
  dz: number,
  qx: number,
  qz: number,
  ex: number,
  ez: number,
): { x: number; z: number; u: number; v: number } | null {
  const det = dx * ez - dz * ex;
  if (Math.abs(det) < 1e-5) return null;
  const rx = qx - px;
  const rz = qz - pz;
  const u = (rx * ez - rz * ex) / det;
  const v = (rx * dz - rz * dx) / det;
  return { x: px + dx * u, z: pz + dz * u, u, v };
}

function applySmoothWidthTaper(span: PanBazarSpan): void {
  const pts = span.points;
  const total = span.length;
  if (pts.length < 2 || total < 0.05) return;

  const taperMax = Math.min(ROAD_WIDTH_CONFIG.widthTaperLengthM, total * 0.45);
  for (const p of pts) {
    let w = span.width;
    if (taperMax > 0.25) {
      if (Math.abs(span.startWidth - span.width) > 0.01 && p.s < taperMax) {
        const t = p.s / taperMax;
        const smooth = t * t * (3 - 2 * t);
        w = span.startWidth + (span.width - span.startWidth) * smooth;
      }
      const distEnd = total - p.s;
      if (Math.abs(span.endWidth - span.width) > 0.01 && distEnd < taperMax) {
        const t = distEnd / taperMax;
        const smooth = t * t * (3 - 2 * t);
        const wEnd = span.endWidth + (span.width - span.endWidth) * smooth;
        // If both ends differ, blend smoothly by whichever end is closer
        w = distEnd < p.s ? wEnd : Math.min(w, wEnd);
      }
    }
    p.w = w;
  }
}

interface SpatialSegEntry {
  ax: number;
  ay: number;
  az: number;
  aw: number;
  bx: number;
  by: number;
  bz: number;
  bw: number;
  halfWidthMax: number;
  walkOnly: boolean;
  isBridge: boolean;
  spanId: string;
  roadName: string;
  highway: string;
  surfaceTag: string;
}

export interface PanBazarRoadGraph {
  nodes: Map<number, PanBazarNode>;
  spans: PanBazarSpan[];
  spanMap: Map<string, PanBazarSpan>;
  junctions: PanBazarJunction[];
  edgeBarricades: PanBazarEdgeBarricade[];
  waterPolys: PanBazarWaterPoly[];
  narrowedStretches: NarrowedStretchRecord[];
  insufficientRamps: InsufficientRampRecord[];
  bounds: PanBazarBounds;
  spawn: PanBazarSpawn;
  stats: PanBazarStats;
  adjacency: Map<number, Array<{ spanId: string; toNodeId: number; cost: number }>>;
  sampleRideHeight: (x: number, z: number, curY: number) => RideSample;
  getOverheadBridgeClearance: (x: number, z: number, curY: number) => OverheadBridgeSample;
  clampToBridgeEdge: (x: number, z: number, curY: number, halfVehicleW?: number) => BridgeEdgeClamp;
  findRoute: (fromX: number, fromZ: number, toX: number, toZ: number) => Array<{ x: number; y: number; z: number }>;
}

let cachedGraph: PanBazarRoadGraph | null = null;

function cellKey(cx: number, cz: number): string {
  return `${cx},${cz}`;
}

/** Exact interpolated elevation inside a junction triangle fan (matches rendered mesh 1:1). */
function sampleJunctionFanY(x: number, z: number, j: PanBazarJunction): number {
  const poly = j.polygon;
  const n = poly.length;
  if (n < 3) return j.y;
  let allFlat = true;
  for (let i = 0; i < n; i++) {
    if (Math.abs(poly[i].y - j.y) > 1e-4) {
      allFlat = false;
      break;
    }
  }
  if (allFlat) return j.y;

  const px = x - j.x;
  const pz = z - j.z;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    const ax = a.x - j.x;
    const az = a.z - j.z;
    const bx = b.x - j.x;
    const bz = b.z - j.z;
    const denom = ax * bz - az * bx;
    if (Math.abs(denom) < 1e-6) continue;
    const u = (px * bz - pz * bx) / denom;
    const v = (ax * pz - az * px) / denom;
    const w = 1 - u - v;
    if (u >= -0.08 && v >= -0.08 && w >= -0.08) {
      return Math.max(0, w) * j.y + Math.max(0, u) * a.y + Math.max(0, v) * b.y;
    }
  }
  return j.y;
}

function buildJunctionPolygon(
  nodeX: number,
  nodeZ: number,
  arms: PanBazarJunctionArm[],
  maxHW: number,
): { polygon: Array<{ x: number; z: number; y: number }>; radius: number } {
  const rawPts: Array<{ x: number; z: number; y: number; ang: number }> = [];
  const cornerSteps = ROAD_WIDTH_CONFIG.junctionCornerSteps;

  const pushPt = (x: number, z: number, y: number) => {
    rawPts.push({ x, z, y, ang: Math.atan2(z - nodeZ, x - nodeX) });
  };

  for (let i = 0; i < arms.length; i++) {
    const arm = arms[i];
    const nextArm = arms[(i + 1) % arms.length];

    pushPt(arm.rightX, arm.rightZ, arm.mouthY);
    pushPt(arm.leftX, arm.leftZ, arm.mouthY);

    if (arms.length >= 3) {
      const p0x = arm.leftX;
      const p0z = arm.leftZ;
      const p2x = nextArm.rightX;
      const p2z = nextArm.rightZ;
      const gapDist = Math.hypot(p2x - p0x, p2z - p0z);
      let dCorner = Math.atan2(p2z - nodeZ, p2x - nodeX) - Math.atan2(p0z - nodeZ, p0x - nodeX);
      if (dCorner < -Math.PI) dCorner += Math.PI * 2;
      if (dCorner > Math.PI) dCorner -= Math.PI * 2;

      // Only add Bezier fillet when nextArm.right lies strictly CCW from arm.left (no bowtie crossings!)
      if (gapDist > 1.2 && dCorner > 0.08 && dCorner < Math.PI * 0.95) {
        const hit = rayIntersection2D(p0x, p0z, -arm.dx, -arm.dz, p2x, p2z, -nextArm.dx, -nextArm.dz);
        const midX = (p0x + p2x) * 0.5;
        const midZ = (p0z + p2z) * 0.5;
        let ctrlX = midX + (nodeX - midX) * 0.42;
        let ctrlZ = midZ + (nodeZ - midZ) * 0.42;
        if (hit && hit.u > 0 && hit.v > 0) {
          const dHit = Math.hypot(hit.x - nodeX, hit.z - nodeZ);
          const dMid = Math.hypot(midX - nodeX, midZ - nodeZ);
          if (dHit < Math.max(dMid * 1.15, maxHW * 1.85)) {
            ctrlX = hit.x;
            ctrlZ = hit.z;
          }
        }
        for (let s = 1; s < cornerSteps; s++) {
          const t = s / cornerSteps;
          const omt = 1 - t;
          const bx = omt * omt * p0x + 2 * omt * t * ctrlX + t * t * p2x;
          const bz = omt * omt * p0z + 2 * omt * t * ctrlZ + t * t * p2z;
          const by = arm.mouthY + (nextArm.mouthY - arm.mouthY) * t;
          pushPt(bx, bz, by);
        }
      }
    }
  }

  // Strictly sort by polar angle around (nodeX, nodeZ) -> guaranteed non-self-intersecting star-shaped polygon!
  rawPts.sort((a, b) => a.ang - b.ang);
  const polyPts: Array<{ x: number; z: number; y: number }> = [];
  for (const p of rawPts) {
    const prev = polyPts[polyPts.length - 1];
    if (prev && Math.hypot(p.x - prev.x, p.z - prev.z) < 0.03) continue;
    polyPts.push({ x: p.x, z: p.z, y: p.y });
  }
  if (polyPts.length > 2) {
    const first = polyPts[0];
    const last = polyPts[polyPts.length - 1];
    if (Math.hypot(first.x - last.x, first.z - last.z) < 0.03) polyPts.pop();
  }

  let radius = maxHW;
  for (const p of polyPts) {
    const r = Math.hypot(p.x - nodeX, p.z - nodeZ);
    if (r > radius) radius = r;
  }
  return { polygon: polyPts, radius };
}

/** Recomputes trimmedPoints by inserting exact width-tapered/narrowed slice bounds. */
function buildWidthTrimmedPoints(span: PanBazarSpan): PanBazarPolylinePoint[] {
  return slicePolylineByTrim(span.points, span.trimStartM, span.trimEndM);
}

export function getPanBazarGraph(): PanBazarRoadGraph {
  if (cachedGraph) return cachedGraph;

  const nodes = new Map<number, PanBazarNode>();
  const highwayCounts: Record<string, number> = {};
  let drivableWays = 0;
  let walkOnlyWays = 0;
  let bridgeWayCount = 0;
  let onewayWayCount = 0;

  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  // 1. Register every node touched by highway ways using projection.ts (1 unit = 1 metre)
  for (const w of PAN_BAZAR_HIGHWAY_WAYS) {
    const hw = w.tags.highway || '';
    if (!hw) continue;
    highwayCounts[hw] = (highwayCounts[hw] || 0) + 1;
    const walkOnly = WALK_ONLY_HIGHWAYS.has(hw);
    if (walkOnly) walkOnlyWays++;
    else if (DRIVABLE_HIGHWAYS.has(hw)) drivableWays++;
    else continue;

    if (isWayElevated(w.tags)) bridgeWayCount++;
    if (w.tags.oneway === 'yes' || w.tags.oneway === '1' || w.tags.oneway === '-1') onewayWayCount++;

    const seenInWay = new Set<number>();
    for (const nid of w.nodes) {
      let node = nodes.get(nid);
      if (!node) {
        const ll = PAN_BAZAR_NODES[String(nid)];
        if (!ll) continue;
        const p = projectGpsToWorld(ll[0], ll[1]);
        node = {
          id: nid,
          lat: ll[0],
          lon: ll[1],
          x: p.x,
          y: walkOnly ? ROAD_WIDTH_CONFIG.groundWalkY : ROAD_WIDTH_CONFIG.groundRoadY,
          z: p.z,
          wayIds: [],
          drivableWayIds: [],
          walkOnlyWayIds: [],
          isElevatedOnly: true,
          isJunction: false,
          junctionKind: 'none',
          distToGroundM: Infinity,
        };
        nodes.set(nid, node);
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.z < minZ) minZ = p.z;
        if (p.z > maxZ) maxZ = p.z;
      }
      if (!seenInWay.has(nid)) {
        seenInWay.add(nid);
        node.wayIds.push(w.id);
        if (walkOnly) node.walkOnlyWayIds.push(w.id);
        else node.drivableWayIds.push(w.id);
      }
      if (!isWayElevated(w.tags)) {
        node.isElevatedOnly = false;
      }
      if (!walkOnly) {
        node.y = ROAD_WIDTH_CONFIG.groundRoadY;
      }
    }
  }

  // 2. Smooth parabolic-eased ramps (<= 8% peak grade) & >= 6.0m clearance under drivable bridges
  const elevAdj = new Map<number, Array<{ to: number; dist: number; walkOnly: boolean }>>();
  for (const w of PAN_BAZAR_HIGHWAY_WAYS) {
    if (!isWayElevated(w.tags)) continue;
    const hw = w.tags.highway || '';
    const walkOnly = WALK_ONLY_HIGHWAYS.has(hw);
    if (!walkOnly && !DRIVABLE_HIGHWAYS.has(hw)) continue;
    for (let i = 0; i < w.nodes.length - 1; i++) {
      const a = nodes.get(w.nodes[i]);
      const b = nodes.get(w.nodes[i + 1]);
      if (!a || !b) continue;
      const dist = Math.hypot(b.x - a.x, b.z - a.z);
      if (!elevAdj.has(a.id)) elevAdj.set(a.id, []);
      if (!elevAdj.has(b.id)) elevAdj.set(b.id, []);
      elevAdj.get(a.id)!.push({ to: b.id, dist, walkOnly });
      elevAdj.get(b.id)!.push({ to: a.id, dist, walkOnly });
    }
  }

  const distToGround = new Map<number, number>();
  const pq: Array<{ id: number; d: number }> = [];
  for (const node of nodes.values()) {
    if (!node.isElevatedOnly && elevAdj.has(node.id)) {
      distToGround.set(node.id, 0);
      node.distToGroundM = 0;
      pq.push({ id: node.id, d: 0 });
    }
  }
  while (pq.length > 0) {
    pq.sort((a, b) => a.d - b.d);
    const cur = pq.shift()!;
    if (cur.d > (distToGround.get(cur.id) ?? Infinity)) continue;
    const nbrs = elevAdj.get(cur.id) || [];
    for (const edge of nbrs) {
      const nd = cur.d + edge.dist;
      if (nd < (distToGround.get(edge.to) ?? Infinity)) {
        distToGround.set(edge.to, nd);
        pq.push({ id: edge.to, d: nd });
      }
    }
  }
  for (const node of nodes.values()) {
    const d = distToGround.get(node.id);
    if (d !== undefined) node.distToGroundM = d;
    if (!node.isElevatedOnly) continue;
    const isDrivableNode = node.drivableWayIds.length > 0;
    const base = isDrivableNode ? ROAD_WIDTH_CONFIG.groundRoadY : ROAD_WIDTH_CONFIG.groundWalkY;
    const cap = isDrivableNode ? ROAD_WIDTH_CONFIG.bridgeTargetY : ROAD_WIDTH_CONFIG.footbridgeTargetY;
    const rampLen = isDrivableNode ? ROAD_WIDTH_CONFIG.drivableRampLengthM : 24;
    if (d === undefined || !Number.isFinite(d)) {
      node.y = cap;
    } else {
      node.y = evaluateSmoothRampY(d, base, cap, rampLen);
    }
  }

  // 3. Identify junctions strictly where ways share a node
  for (const node of nodes.values()) {
    if (node.drivableWayIds.length >= 2) {
      node.isJunction = true;
      node.junctionKind = 'drivable';
    } else if (node.drivableWayIds.length === 0 && node.walkOnlyWayIds.length >= 2) {
      node.isJunction = true;
      node.junctionKind = 'walk_only';
    }
  }

  // 4. Split each raw OSM way into spans strictly at junction nodes (subdividing elevated ramps)
  const spans: PanBazarSpan[] = [];
  const spanMap = new Map<string, PanBazarSpan>();
  const incidentSpans = new Map<number, Array<{ span: PanBazarSpan; atStart: boolean }>>();

  const addIncident = (nid: number, span: PanBazarSpan, atStart: boolean) => {
    let arr = incidentSpans.get(nid);
    if (!arr) {
      arr = [];
      incidentSpans.set(nid, arr);
    }
    arr.push({ span, atStart });
  };

  for (const w of PAN_BAZAR_HIGHWAY_WAYS) {
    const hw = w.tags.highway || '';
    const walkOnly = WALK_ONLY_HIGHWAYS.has(hw);
    if (!walkOnly && !DRIVABLE_HIGHWAYS.has(hw)) continue;

    const isBridge = isWayElevated(w.tags);
    const width = getBaseRoadWidth(hw, isBridge);
    const lanes = computeLanes(w.tags);
    const isTunnel = w.tags.tunnel === 'yes' || (w.tags.layer ? parseInt(w.tags.layer, 10) < 0 : false);
    const layer = w.tags.layer ? parseInt(w.tags.layer, 10) || 0 : isBridge ? 1 : 0;
    const isOneway = w.tags.oneway === 'yes' || w.tags.oneway === '1' || w.tags.oneway === '-1';
    const isReverseOneway = w.tags.oneway === '-1';
    const surface = w.tags.surface || (hw === 'construction' ? 'gravel' : walkOnly ? 'paving' : 'asphalt');
    const name = w.tags.name || (walkOnly ? (hw === 'steps' ? 'Pedestrian Steps' : 'Footpath') : `${hw.replace('_', ' ')} road`);

    let segNodes: number[] = [w.nodes[0]];
    let segIdx = 0;

    const flushSpan = () => {
      if (segNodes.length < 2) return;
      const { points, length } = buildPolylinePoints(segNodes, nodes, width, isBridge, walkOnly);
      if (points.length < 2 || length < 0.05) return;
      const id = `${w.id}_${segIdx++}`;
      let sMinX = Infinity;
      let sMaxX = -Infinity;
      let sMinZ = Infinity;
      let sMaxZ = -Infinity;
      for (const p of points) {
        if (p.x < sMinX) sMinX = p.x;
        if (p.x > sMaxX) sMaxX = p.x;
        if (p.z < sMinZ) sMinZ = p.z;
        if (p.z > sMaxZ) sMaxZ = p.z;
      }
      const span: PanBazarSpan = {
        id,
        wayId: w.id,
        highway: hw,
        name,
        walkOnly,
        oneway: isOneway,
        isReverseOneway,
        isBridge,
        isTunnel,
        layer,
        surface,
        lanes,
        width,
        halfWidth: width * 0.5,
        fromNodeId: segNodes[0],
        toNodeId: segNodes[segNodes.length - 1],
        nodeIds: [...segNodes],
        points,
        length,
        trimStartM: 0,
        trimEndM: 0,
        trimmedPoints: points,
        startWidth: width,
        endWidth: width,
        minX: sMinX - width,
        maxX: sMaxX + width,
        minZ: sMinZ - width,
        maxZ: sMaxZ + width,
      };
      spans.push(span);
      spanMap.set(id, span);
      addIncident(span.fromNodeId, span, true);
      addIncident(span.toNodeId, span, false);
    };

    for (let i = 1; i < w.nodes.length; i++) {
      const nid = w.nodes[i];
      segNodes.push(nid);
      const n = nodes.get(nid);
      const shouldSplit =
        i < w.nodes.length - 1 &&
        n &&
        ((!walkOnly && n.junctionKind === 'drivable') || (walkOnly && n.junctionKind === 'walk_only'));
      if (shouldSplit) {
        flushSpan();
        segNodes = [nid];
      }
    }
    flushSpan();
  }

  // 4a. Keep walk-only footbridges at full clearance height across ground drivable roads,
  // then descend via a stair landing right at the ground end node (keeps OSM centreline fixed).
  const groundRoadSpansForFb = spans.filter((s) => !s.walkOnly && !s.isBridge);
  for (const fb of spans) {
    if (!fb.walkOnly || !fb.isBridge || fb.points.length < 2) continue;
    const nextPts: PanBazarPolylinePoint[] = [fb.points[0]];
    let modified = false;
    for (let i = 0; i < fb.points.length - 1; i++) {
      const a = fb.points[i];
      const b = fb.points[i + 1];
      const highA = a.y >= ROAD_WIDTH_CONFIG.footbridgeTargetY - 0.5 && b.y < 1.0;
      const highB = b.y >= ROAD_WIDTH_CONFIG.footbridgeTargetY - 0.5 && a.y < 1.0;
      if (highA || highB) {
        let crossesGroundRoad = false;
        let maxTFromHigh = 0;
        const segLen = Math.hypot(b.x - a.x, b.z - a.z);
        for (const gw of groundRoadSpansForFb) {
          for (let j = 0; j < gw.points.length - 1; j++) {
            const c = gw.points[j];
            const d = gw.points[j + 1];
            const o = (px: number, pz: number, qx: number, qz: number, rx: number, rz: number) =>
              (qz - pz) * (rx - qx) - (qx - px) * (rz - qz);
            const d1 = o(a.x, a.z, b.x, b.z, c.x, c.z);
            const d2 = o(a.x, a.z, b.x, b.z, d.x, d.z);
            const d3 = o(c.x, c.z, d.x, d.z, a.x, a.z);
            const d4 = o(c.x, c.z, d.x, d.z, b.x, b.z);
            if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) {
              crossesGroundRoad = true;
              const denom = (a.x - b.x) * (c.z - d.z) - (a.z - b.z) * (c.x - d.x);
              if (Math.abs(denom) > 1e-8) {
                const tA = ((a.x - c.x) * (c.z - d.z) - (a.z - c.z) * (c.x - d.x)) / denom;
                const tHigh = highA ? tA : 1 - tA;
                if (tHigh > maxTFromHigh) maxTFromHigh = tHigh;
              }
            }
          }
        }
        if (crossesGroundRoad && segLen > 1.0) {
          const deckT = Math.min(0.92, Math.max(maxTFromHigh + 0.08, (segLen - 0.5) / segLen));
          const tLanding = highA ? deckT : 1 - deckT;
          nextPts.push({
            x: a.x + (b.x - a.x) * tLanding,
            y: ROAD_WIDTH_CONFIG.footbridgeTargetY,
            z: a.z + (b.z - a.z) * tLanding,
            s: a.s + (b.s - a.s) * tLanding,
            w: a.w + (b.w - a.w) * tLanding,
          });
          modified = true;
        }
      }
      nextPts.push(b);
    }
    if (modified) {
      fb.points = nextPts;
      fb.trimmedPoints = nextPts;
    }
  }

  // 4b. Gradual width transitions at degree-2 road-class / bridge-approach transitions
  for (const node of nodes.values()) {
    if (!node.isJunction) continue;
    const isWalkJ = node.junctionKind === 'walk_only';
    const rawInc = (incidentSpans.get(node.id) || []).filter((inc) =>
      isWalkJ ? inc.span.walkOnly : !inc.span.walkOnly,
    );
    if (rawInc.length === 2) {
      const a = rawInc[0];
      const b = rawInc[1];
      if (Math.abs(a.span.width - b.span.width) > 0.01) {
        const joinW = (a.span.width + b.span.width) * 0.5;
        if (a.atStart) a.span.startWidth = joinW;
        else a.span.endWidth = joinW;
        if (b.atStart) b.span.startWidth = joinW;
        else b.span.endWidth = joinW;
      }
    }
  }
  for (const sp of spans) {
    applySmoothWidthTaper(sp);
  }

  // 4c. Record any drivable elevated ramp way shorter than full ramp length (reporting transparency)
  const insufficientRamps: InsufficientRampRecord[] = [];
  for (const sp of spans) {
    if (sp.walkOnly || !sp.isBridge) continue;
    const a = nodes.get(sp.fromNodeId);
    const b = nodes.get(sp.toNodeId);
    if (!a || !b) continue;
    const aGround = !a.isElevatedOnly;
    const bGround = !b.isElevatedOnly;
    if (aGround && bGround) continue; // short flat culvert/deck connecting two ground nodes
    if ((aGround || bGround) && sp.length < ROAD_WIDTH_CONFIG.drivableRampLengthM) {
      const otherId = aGround ? sp.toNodeId : sp.fromNodeId;
      const otherIncs = (incidentSpans.get(otherId) || []).filter(
        (i) => !i.span.walkOnly && i.span.isBridge && i.span.id !== sp.id,
      );
      insufficientRamps.push({
        spanId: sp.id,
        wayId: sp.wayId,
        name: sp.name,
        highway: sp.highway,
        availableLengthM: sp.length,
        requiredLengthM: ROAD_WIDTH_CONFIG.drivableRampLengthM,
        continuesOntoConnectedSpan: otherIncs.length > 0,
        maxAchievableTopY: evaluateSmoothRampY(
          sp.length,
          ROAD_WIDTH_CONFIG.groundRoadY,
          ROAD_WIDTH_CONFIG.bridgeTargetY,
          ROAD_WIDTH_CONFIG.drivableRampLengthM,
        ),
      });
    }
  }

  // 5. Build ONE polygon per junction node with rounded corner fillets & trim incident spans to it
  const junctions: PanBazarJunction[] = [];
  const nodeJunctionMap = new Map<number, PanBazarJunction>();
  let drivableJunctionCount = 0;
  let walkOnlyJunctionCount = 0;

  for (const node of nodes.values()) {
    if (!node.isJunction) continue;
    const isWalkJ = node.junctionKind === 'walk_only';
    const rawInc = (incidentSpans.get(node.id) || []).filter((inc) =>
      isWalkJ ? inc.span.walkOnly : !inc.span.walkOnly,
    );
    if (rawInc.length < 2) continue;

    // Sort arms counter-clockwise by angle
    const arms: PanBazarJunctionArm[] = rawInc
      .map((inc) => {
        const dir = directionAlongSpan(inc.span, inc.atStart);
        const endW = inc.atStart ? inc.span.startWidth : inc.span.endWidth;
        return {
          spanId: inc.span.id,
          atStart: inc.atStart,
          angle: Math.atan2(dir.dz, dir.dx),
          dx: dir.dx,
          dz: dir.dz,
          halfWidth: endW * 0.5,
          trimDist: 0,
          mouthY: node.y,
          leftX: node.x,
          leftZ: node.z,
          rightX: node.x,
          rightZ: node.z,
        };
      })
      .sort((a, b) => a.angle - b.angle);

    const maxHW = Math.max(...arms.map((a) => a.halfWidth));
    for (let i = 0; i < arms.length; i++) {
      const arm = arms[i];
      const sp = spanMap.get(arm.spanId)!;
      const prev = arms[(i - 1 + arms.length) % arms.length];
      const next = arms[(i + 1) % arms.length];

      let dPrev = arm.angle - prev.angle;
      if (dPrev <= 0) dPrev += Math.PI * 2;
      let dNext = next.angle - arm.angle;
      if (dNext <= 0) dNext += Math.PI * 2;
      const minDelta = Math.min(dPrev, dNext);

      const isBridgeGroundJunction =
        !isWalkJ && node.y < 0.15 && rawInc.some((inc) => inc.span.isBridge);
      let desiredTrim =
        arms.length === 2
          ? Math.max(isBridgeGroundJunction ? 0.85 : 0.55, maxHW * (isBridgeGroundJunction ? 0.45 : 0.35))
          : Math.max(
              arm.halfWidth * (isBridgeGroundJunction ? 1.05 : 0.95),
              Math.min(
                maxHW * 2.15,
                minDelta > 0.28
                  ? maxHW / Math.tan(Math.min(Math.PI * 0.45, minDelta * 0.5))
                  : maxHW * 1.45,
              ),
            );
      // Cap trim so very short road spans never collapse or invert
      desiredTrim = Math.min(desiredTrim, sp.length * 0.42);
      arm.trimDist = desiredTrim;

      if (arm.atStart) sp.trimStartM = Math.max(sp.trimStartM, desiredTrim);
      else sp.trimEndM = Math.max(sp.trimEndM, desiredTrim);

      const mouthPt = samplePointAtS(sp.points, arm.atStart ? desiredTrim : sp.length - desiredTrim);
      // Keep ground-level bridge-to-street junction mouths flush with the surface intersection
      // so vehicles never hit a vertical lip while turning off or onto a bridge apron.
      arm.mouthY =
        isBridgeGroundJunction && Math.abs(mouthPt.y - node.y) <= 0.4
          ? node.y
          : mouthPt.y;
      arm.halfWidth = mouthPt.w * 0.5;

      // Exact mouth corner points (+nx/-nx perpendicular to outward direction)
      const nx = -arm.dz;
      const nz = arm.dx;
      const mx = mouthPt.x;
      const mz = mouthPt.z;
      arm.rightX = mx - nx * arm.halfWidth;
      arm.rightZ = mz - nz * arm.halfWidth;
      arm.leftX = mx + nx * arm.halfWidth;
      arm.leftZ = mz + nz * arm.halfWidth;
    }

    const { polygon: polyPts, radius } = buildJunctionPolygon(node.x, node.z, arms, maxHW);

    const junObj: PanBazarJunction = {
      nodeId: node.id,
      x: node.x,
      y: node.y,
      z: node.z,
      walkOnly: isWalkJ,
      arms,
      polygon: polyPts,
      radius,
    };
    junctions.push(junObj);
    nodeJunctionMap.set(node.id, junObj);
    if (isWalkJ) walkOnlyJunctionCount++;
    else drivableJunctionCount++;
  }

  // Re-slice every span cleanly to its exact junction mouth trims
  for (const sp of spans) {
    sp.trimmedPoints = buildWidthTrimmedPoints(sp);
  }

  // Sync trimmed span endpoint elevations to junction arm.mouthY so bridge-to-ground
  // aprons are strictly flush (0.000m vertical step) without introducing steep grades.
  for (const j of junctions) {
    for (const arm of j.arms) {
      const sp = spanMap.get(arm.spanId);
      if (!sp || sp.trimmedPoints.length < 2) continue;
      const pts = sp.trimmedPoints;
      const endIdx = arm.atStart ? 0 : pts.length - 1;
      const endPt = pts[endIdx];
      const deltaY = arm.mouthY - endPt.y;
      if (Math.abs(deltaY) <= 1e-4) continue;
      const endS = endPt.s;
      const easeLen = Math.max(8, Math.min(20, sp.length * 0.5));
      if (arm.atStart) {
        for (let i = 0; i < pts.length; i++) {
          const dist = pts[i].s - endS;
          if (dist >= easeLen) break;
          const t = 1 - Math.max(0, dist) / easeLen;
          pts[i] = { ...pts[i], y: pts[i].y + deltaY * t };
        }
      } else {
        for (let i = pts.length - 1; i >= 0; i--) {
          const dist = endS - pts[i].s;
          if (dist >= easeLen) break;
          const t = 1 - Math.max(0, dist) / easeLen;
          pts[i] = { ...pts[i], y: pts[i].y + deltaY * t };
        }
      }
    }
  }

  // 5b. Non-junction overlap detection & targeted narrowing (without moving any centre lines!)
  const narrowedStretches: NarrowedStretchRecord[] = [];
  const drivableSpans = spans.filter((sp) => !sp.walkOnly);
  const ovGrid = new Map<string, Array<{ span: PanBazarSpan; segIdx: number }>>();
  const OV_CELL = 32;

  for (const sp of drivableSpans) {
    const pts = sp.trimmedPoints;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const pad = Math.max(a.w, b.w) * 0.5 + 1.0;
      const cMinX = Math.floor((Math.min(a.x, b.x) - pad) / OV_CELL);
      const cMaxX = Math.floor((Math.max(a.x, b.x) + pad) / OV_CELL);
      const cMinZ = Math.floor((Math.min(a.z, b.z) - pad) / OV_CELL);
      const cMaxZ = Math.floor((Math.max(a.z, b.z) + pad) / OV_CELL);
      for (let cx = cMinX; cx <= cMaxX; cx++) {
        for (let cz = cMinZ; cz <= cMaxZ; cz++) {
          const k = cellKey(cx, cz);
          let arr = ovGrid.get(k);
          if (!arr) {
            arr = [];
            ovGrid.set(k, arr);
          }
          arr.push({ span: sp, segIdx: i });
        }
      }
    }
  }

  const clearGap = ROAD_WIDTH_CONFIG.overlapClearGapM;
  const minW = ROAD_WIDTH_CONFIG.minNarrowedRoadWidthM;
  const layerBand = ROAD_WIDTH_CONFIG.sameLayerVerticalBandM;

  // Store original widths per trimmed vertex and record target narrowed widths (2 symmetric passes)
  const origWidths = new Map<string, number[]>();
  const targetWidths = new Map<string, number[]>();
  const overlapInfo = new Map<string, Array<{ otherSpan: PanBazarSpan; clamped: boolean } | null>>();

  for (const sp of drivableSpans) {
    origWidths.set(sp.id, sp.trimmedPoints.map((p) => p.w));
    targetWidths.set(sp.id, sp.trimmedPoints.map((p) => p.w));
    overlapInfo.set(sp.id, new Array(sp.trimmedPoints.length).fill(null));
  }

  for (let pass = 0; pass < 2; pass++) {
    for (const spA of drivableSpans) {
      // Never narrow bridges or ramps — keep every bridge at full configured (+2m) driving width.
      if (spA.isBridge) continue;
      const ptsA = spA.trimmedPoints;
      const tWA = targetWidths.get(spA.id)!;
      const infoA = overlapInfo.get(spA.id)!;

      for (let i = 0; i < ptsA.length; i++) {
        const p = ptsA[i];
        const cx = Math.floor(p.x / OV_CELL);
        const cz = Math.floor(p.z / OV_CELL);
        const seen = new Set<string>();

        for (let dx = -1; dx <= 1; dx++) {
          for (let dz = -1; dz <= 1; dz++) {
            const entries = ovGrid.get(cellKey(cx + dx, cz + dz));
            if (!entries) continue;
            for (const e of entries) {
              const spB = e.span;
              if (spB.id === spA.id) continue;
              if (
                spA.fromNodeId === spB.fromNodeId ||
                spA.fromNodeId === spB.toNodeId ||
                spA.toNodeId === spB.fromNodeId ||
                spA.toNodeId === spB.toNodeId
              ) {
                continue;
              }
              const dedup = `${spB.id}:${e.segIdx}`;
              if (seen.has(dedup)) continue;
              seen.add(dedup);

              const bPts = spB.trimmedPoints;
              const tWB = targetWidths.get(spB.id)!;
              const infoB = overlapInfo.get(spB.id)!;
              const ba = bPts[e.segIdx];
              const bb = bPts[e.segIdx + 1];
              const cp = closestPointOnSegment2D(p.x, p.z, ba.x, ba.z, bb.x, bb.z);
              const yB = ba.y + (bb.y - ba.y) * cp.t;
              if (Math.abs(p.y - yB) >= layerBand) continue;

              const wB = tWB[e.segIdx] + (tWB[e.segIdx + 1] - tWB[e.segIdx]) * cp.t;
              const requiredSep = tWA[i] * 0.5 + wB * 0.5 + clearGap * 0.5;
              if (cp.dist < requiredSep) {
                if (spB.isBridge) {
                  // Ground road beside a bridge ramp: ONLY narrow the ground road, preserve full bridge width.
                  const maxGroundW = cp.dist * 2 - wB - clearGap;
                  const clamped = maxGroundW < minW;
                  const newGroundW = Math.max(minW, Math.min(tWA[i], maxGroundW));
                  if (newGroundW < tWA[i] - 0.02) {
                    tWA[i] = newGroundW;
                    infoA[i] = { otherSpan: spB, clamped };
                  }
                } else {
                  const maxCombined = Math.max(minW * 2, cp.dist * 2 - clearGap);
                  const symW = Math.max(minW, maxCombined * 0.5);
                  const clamped = cp.dist - clearGap < minW;
                  if (symW < tWA[i] - 0.02) {
                    tWA[i] = symW;
                    infoA[i] = { otherSpan: spB, clamped };
                  }
                  const kA = e.segIdx;
                  const kB = e.segIdx + 1;
                  if (tWB[kA] > symW + 0.02 && cp.t < 0.85) {
                    tWB[kA] = Math.min(tWB[kA], symW);
                    infoB[kA] = { otherSpan: spA, clamped };
                  }
                  if (tWB[kB] > symW + 0.02 && cp.t > 0.15) {
                    tWB[kB] = Math.min(tWB[kB], symW);
                    infoB[kB] = { otherSpan: spA, clamped };
                  }
                }
              }
            }
          }
        }
      }
    }
  }

  // Apply narrowed widths smoothly back onto trimmedPoints and emit human-readable records
  for (const sp of drivableSpans) {
    const pts = sp.trimmedPoints;
    const ow = origWidths.get(sp.id)!;
    const tw = targetWidths.get(sp.id)!;
    const info = overlapInfo.get(sp.id)!;

    // Gentle downward transition smoothing so entering/exiting a narrowed stretch is gradual
    for (let i = 1; i < pts.length; i++) {
      const ds = Math.max(0.1, pts[i].s - pts[i - 1].s);
      tw[i] = Math.min(tw[i], tw[i - 1] + ds * 0.25);
    }
    for (let i = pts.length - 2; i >= 0; i--) {
      const ds = Math.max(0.1, pts[i + 1].s - pts[i].s);
      tw[i] = Math.min(tw[i], tw[i + 1] + ds * 0.25);
    }

    let minSpanW = sp.width;
    let runStart = -1;
    let runOther: PanBazarSpan | null = null;
    let runClamped = false;
    let runMinW = Infinity;
    let runOrigW = 0;

    const flushRun = (endIdx: number) => {
      if (runStart < 0 || !runOther) return;
      const a = pts[runStart];
      const b = pts[endIdx];
      const mid = pts[Math.floor((runStart + endIdx) * 0.5)];
      narrowedStretches.push({
        spanId: sp.id,
        wayId: sp.wayId,
        name: sp.name,
        highway: sp.highway,
        originalWidthM: Number(runOrigW.toFixed(2)),
        narrowedWidthM: Number(runMinW.toFixed(2)),
        lengthM: Number(Math.max(0.5, b.s - a.s).toFixed(1)),
        x: Number(mid.x.toFixed(1)),
        z: Number(mid.z.toFixed(1)),
        overlapsSpanId: runOther.id,
        overlapsWayId: runOther.wayId,
        overlapsName: runOther.name,
        clampedAtMinWidth: runClamped,
      });
      runStart = -1;
      runOther = null;
      runClamped = false;
      runMinW = Infinity;
    };

    for (let i = 0; i < pts.length; i++) {
      pts[i].w = tw[i];
      if (tw[i] < minSpanW) minSpanW = tw[i];
      if (ow[i] - tw[i] > 0.12 && info[i]) {
        if (runStart < 0) {
          runStart = i;
          runOther = info[i]!.otherSpan;
          runOrigW = ow[i];
        }
        runMinW = Math.min(runMinW, tw[i]);
        if (info[i]!.clamped) runClamped = true;
      } else {
        flushRun(Math.max(0, i - 1));
      }
    }
    flushRun(pts.length - 1);

    // Sync narrowed widths back onto span.points inside trimmed range so sampleRideHeight matches 1:1
    for (const p of sp.points) {
      if (p.s >= pts[0].s - 0.01 && p.s <= pts[pts.length - 1].s + 0.01) {
        p.w = samplePointAtS(pts, p.s).w;
      }
    }
    sp.halfWidth = sp.width * 0.5;
  }

  // Update junction mouth corner widths & rebuild polygon cleanly if a connected span was narrowed next to a junction
  for (const j of junctions) {
    if (j.walkOnly) continue;
    let changed = false;
    for (const arm of j.arms) {
      const sp = spanMap.get(arm.spanId);
      if (!sp) continue;
      const mouth = arm.atStart ? sp.trimmedPoints[0] : sp.trimmedPoints[sp.trimmedPoints.length - 1];
      if (Math.abs(mouth.w * 0.5 - arm.halfWidth) > 0.12) {
        arm.halfWidth = mouth.w * 0.5;
        const nx = -arm.dz;
        const nz = arm.dx;
        arm.rightX = mouth.x - nx * arm.halfWidth;
        arm.rightZ = mouth.z - nz * arm.halfWidth;
        arm.leftX = mouth.x + nx * arm.halfWidth;
        arm.leftZ = mouth.z + nz * arm.halfWidth;
        changed = true;
      }
    }
    if (changed) {
      const maxHW = Math.max(...j.arms.map((a) => a.halfWidth));
      const rebuilt = buildJunctionPolygon(j.x, j.z, j.arms, maxHW);
      j.polygon = rebuilt.polygon;
      j.radius = rebuilt.radius;
    }
  }

  // 6. Place visible area-edge barricades across drivable degree-1 ends that exit the area
  const edgeBarricades: PanBazarEdgeBarricade[] = [];
  let openDeadEndCount = 0;
  const edgePad = 240;

  for (const node of nodes.values()) {
    if (node.drivableWayIds.length !== 1) continue;
    const incs = (incidentSpans.get(node.id) || []).filter((i) => !i.span.walkOnly);
    if (incs.length !== 1) continue;
    const inc = incs[0];
    const sp = inc.span;
    if (sp.fromNodeId === sp.toNodeId) continue;

    const nearOuterEdge =
      node.x <= minX + edgePad ||
      node.x >= maxX - edgePad ||
      node.z <= minZ + edgePad ||
      node.z >= maxZ - edgePad;
    const isMajorExit = EDGE_BARRICADE_HIGHWAYS.has(sp.highway);

    if (nearOuterEdge || isMajorExit) {
      const inward = directionAlongSpan(sp, inc.atStart);
      const outDx = -inward.dx;
      const outDz = -inward.dz;
      const endPt = inc.atStart ? sp.trimmedPoints[0] : sp.trimmedPoints[sp.trimmedPoints.length - 1];
      edgeBarricades.push({
        nodeId: node.id,
        wayId: sp.wayId,
        highway: sp.highway,
        name: sp.name,
        x: node.x - outDx * 1.4,
        y: node.y,
        z: node.z - outDz * 1.4,
        yaw: Math.atan2(outDx, outDz),
        width: endPt.w + 1.4,
      });
    } else {
      openDeadEndCount++;
    }
  }

  // 7. Real OSM water polygons (ponds/reservoirs like Digholi Pukhuri, Lily pond)
  const waterPolys: PanBazarWaterPoly[] = [];
  for (const w of PAN_BAZAR_WATER_WAYS) {
    const pts: Array<{ x: number; z: number }> = [];
    for (const nid of w.nodes) {
      const ll = PAN_BAZAR_NODES[String(nid)];
      if (!ll) continue;
      pts.push(projectGpsToWorld(ll[0], ll[1]));
    }
    if (pts.length >= 3) {
      waterPolys.push({
        id: w.id,
        name: w.tags.name || 'Pond',
        points: pts,
      });
    }
  }

  // 7b. Smooth outward slip-road separation: push parallel ground road interiors away from
  // descending/ascending bridge ramps (keeping junction endpoints pinned exact so gaps = 0.000m!).
  const rampBridgeSpans = spans.filter((s) => !s.walkOnly && s.isBridge && s.trimmedPoints.length >= 2);
  for (const sp of spans) {
    if (sp.walkOnly || sp.isBridge || sp.trimmedPoints.length < 2) continue;
    const orig = sp.trimmedPoints;
    const totalS = orig[orig.length - 1].s - orig[0].s;
    if (totalS < 20) continue;

    // Quick bounding-box check against any ramp span
    const candidateRamps = rampBridgeSpans.filter(
      (br) =>
        br.fromNodeId !== sp.fromNodeId &&
        br.toNodeId !== sp.toNodeId &&
        br.fromNodeId !== sp.toNodeId &&
        br.toNodeId !== sp.fromNodeId &&
        !(br.maxX + 12 < sp.minX || br.minX - 12 > sp.maxX || br.maxZ + 12 < sp.minZ || br.minZ - 12 > sp.maxZ),
    );
    if (candidateRamps.length === 0) continue;

    // Subdivide long spans (~10m steps) so the slip-road curve pulls out smoothly with no sharp kinks
    const dense: PanBazarPolylinePoint[] = [];
    for (let i = 0; i < orig.length - 1; i++) {
      const a = orig[i];
      const b = orig[i + 1];
      const segLen = Math.hypot(b.x - a.x, b.z - a.z);
      const pieces = Math.max(1, Math.ceil(segLen / 10));
      for (let k = 0; k < pieces; k++) {
        const t = k / pieces;
        dense.push({
          x: a.x + (b.x - a.x) * t,
          y: a.y + (b.y - a.y) * t,
          z: a.z + (b.z - a.z) * t,
          s: a.s + (b.s - a.s) * t,
          w: a.w + (b.w - a.w) * t,
        });
      }
    }
    dense.push({ ...orig[orig.length - 1] });

    const s0 = dense[0].s;
    const s1 = dense[dense.length - 1].s;
    const easeLen = Math.min(18, totalS * 0.3);
    let anyMoved = false;

    for (let i = 1; i < dense.length - 1; i++) {
      const p = dense[i];
      // Ease smoothly to 0 at both pinned junction endpoints
      const dStart = p.s - s0;
      const dEnd = s1 - p.s;
      const u = Math.min(1, Math.min(dStart, dEnd) / Math.max(1, easeLen));
      const ease = u * u * (3 - 2 * u);
      if (ease < 0.02) continue;

      let sumPushX = 0;
      let sumPushZ = 0;
      let hitCount = 0;
      let maxPush = 0;
      for (const br of candidateRamps) {
        const bp = br.trimmedPoints;
        let bestSegPush = 0;
        let bestX = 0;
        let bestZ = 0;
        for (let j = 0; j < bp.length - 1; j++) {
          const ba = bp[j];
          const bb = bp[j + 1];
          // Only separate from the ramp portion (not high flat overpass decks over cross roads!)
          const avgBrY = (ba.y + bb.y) * 0.5;
          if (avgBrY > 5.85 || avgBrY < 0.08) continue;
          const cp = closestPointOnSegment2D(p.x, p.z, ba.x, ba.z, bb.x, bb.z);
          const brW = ba.w + (bb.w - ba.w) * cp.t;
          const targetSep = (brW + p.w) * 0.5 + 0.9;
          if (cp.dist >= targetSep || cp.dist < 0.05) continue;

          // Push outward along the ramp perpendicular away from ramp centreline
          const rdx = bb.x - ba.x;
          const rdz = bb.z - ba.z;
          const rlen = Math.hypot(rdx, rdz) || 1;
          const nx = -rdz / rlen;
          const nz = rdx / rlen;
          const toX = p.x - cp.x;
          const toZ = p.z - cp.z;
          const side = toX * nx + toZ * nz >= 0 ? 1 : -1;
          const need = Math.min(12.5, targetSep - cp.dist);
          if (need > bestSegPush) {
            bestSegPush = need;
            bestX = nx * side * need;
            bestZ = nz * side * need;
          }
        }
        if (bestSegPush > 0.05) {
          sumPushX += bestX;
          sumPushZ += bestZ;
          hitCount++;
          if (bestSegPush > maxPush) maxPush = bestSegPush;
        }
      }
      if (hitCount > 0 && maxPush > 0.05) {
        const lenSum = Math.hypot(sumPushX, sumPushZ);
        if (lenSum > 0.05) {
          const pushMag = Math.min(12.5, maxPush);
          p.x += (sumPushX / lenSum) * pushMag * ease;
          p.z += (sumPushZ / lenSum) * pushMag * ease;
          anyMoved = true;

          // Check post-push clearance to all ramp segments so we never widen back into a ramp
          let maxSafeW = sp.width;
          for (const br of candidateRamps) {
            const bp = br.trimmedPoints;
            for (let j = 0; j < bp.length - 1; j++) {
              const ba = bp[j];
              const bb = bp[j + 1];
              const avgBrY = (ba.y + bb.y) * 0.5;
              if (avgBrY > 5.85 || avgBrY < 0.08) continue;
              const cp = closestPointOnSegment2D(p.x, p.z, ba.x, ba.z, bb.x, bb.z);
              const brW = ba.w + (bb.w - ba.w) * cp.t;
              const roomW = (cp.dist - brW * 0.5 - 0.15) * 2;
              if (roomW < maxSafeW) maxSafeW = roomW;
            }
          }
          const desiredW = Math.min(sp.width, Math.max(p.w, ease > 0.65 ? 6.8 : p.w));
          p.w = Math.max(3.2, Math.min(desiredW, maxSafeW));
        }
      }
    }

    if (anyMoved) {
      // Refresh cumulative arc length and bounding box so downstream grids & checks stay exact
      let accS = 0;
      let minX = Infinity;
      let maxX = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;
      for (let i = 0; i < dense.length; i++) {
        const p = dense[i];
        if (i > 0) {
          accS += Math.hypot(p.x - dense[i - 1].x, p.z - dense[i - 1].z);
        }
        p.s = accS;
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.z < minZ) minZ = p.z;
        if (p.z > maxZ) maxZ = p.z;
      }
      sp.trimmedPoints = dense;
      sp.minX = minX;
      sp.maxX = maxX;
      sp.minZ = minZ;
      sp.maxZ = maxZ;
    }
  }

  // 8. Build spatial hash grid for fast O(1) physics ride-height, walk-only & overhead bridge queries
  const segGrid = new Map<string, SpatialSegEntry[]>();
  const junGrid = new Map<string, PanBazarJunction[]>();

  for (const sp of spans) {
    const pts = sp.trimmedPoints;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const hwMax = Math.max(a.w, b.w) * 0.5;
      const entry: SpatialSegEntry = {
        ax: a.x,
        ay: a.y,
        az: a.z,
        aw: a.w,
        bx: b.x,
        by: b.y,
        bz: b.z,
        bw: b.w,
        halfWidthMax: hwMax,
        walkOnly: sp.walkOnly,
        isBridge: sp.isBridge,
        spanId: sp.id,
        roadName: sp.name,
        highway: sp.highway,
        surfaceTag: sp.surface,
      };
      const pad = hwMax + 2.5;
      const cMinX = Math.floor((Math.min(a.x, b.x) - pad) / GRID_CELL_M);
      const cMaxX = Math.floor((Math.max(a.x, b.x) + pad) / GRID_CELL_M);
      const cMinZ = Math.floor((Math.min(a.z, b.z) - pad) / GRID_CELL_M);
      const cMaxZ = Math.floor((Math.max(a.z, b.z) + pad) / GRID_CELL_M);
      for (let cx = cMinX; cx <= cMaxX; cx++) {
        for (let cz = cMinZ; cz <= cMaxZ; cz++) {
          const k = cellKey(cx, cz);
          let arr = segGrid.get(k);
          if (!arr) {
            arr = [];
            segGrid.set(k, arr);
          }
          arr.push(entry);
        }
      }
    }
  }

  for (const j of junctions) {
    const r = j.radius + 2.5;
    const cMinX = Math.floor((j.x - r) / GRID_CELL_M);
    const cMaxX = Math.floor((j.x + r) / GRID_CELL_M);
    const cMinZ = Math.floor((j.z - r) / GRID_CELL_M);
    const cMaxZ = Math.floor((j.z + r) / GRID_CELL_M);
    for (let cx = cMinX; cx <= cMaxX; cx++) {
      for (let cz = cMinZ; cz <= cMaxZ; cz++) {
        const k = cellKey(cx, cz);
        let arr = junGrid.get(k);
        if (!arr) {
          arr = [];
          junGrid.set(k, arr);
        }
        arr.push(j);
      }
    }
  }

  // 9. Build drivable adjacency respecting OSM oneway tags
  const adjacency = new Map<number, Array<{ spanId: string; toNodeId: number; cost: number }>>();
  const pushAdj = (from: number, to: number, spanId: string, cost: number) => {
    let arr = adjacency.get(from);
    if (!arr) {
      arr = [];
      adjacency.set(from, arr);
    }
    arr.push({ spanId, toNodeId: to, cost });
  };
  for (const sp of spans) {
    if (sp.walkOnly) continue;
    if (sp.oneway) {
      if (sp.isReverseOneway) pushAdj(sp.toNodeId, sp.fromNodeId, sp.id, sp.length);
      else pushAdj(sp.fromNodeId, sp.toNodeId, sp.id, sp.length);
    } else {
      pushAdj(sp.fromNodeId, sp.toNodeId, sp.id, sp.length);
      pushAdj(sp.toNodeId, sp.fromNodeId, sp.id, sp.length);
    }
  }

  // 10. Pick clean Pan Bazar spawn right on a central ground-level Pan Bazar road
  let spawn: PanBazarSpawn = {
    x: 0,
    y: ROAD_WIDTH_CONFIG.groundRoadY,
    z: 0,
    yaw: 0,
    roadName: 'Pan Bazar Road',
    wayId: 0,
  };
  let bestScore = Infinity;
  for (const sp of spans) {
    if (sp.walkOnly || sp.isBridge || sp.length < 28) continue;
    const isPanBazarNamed = /hem baruah|motilal nehru|ananda ram baruah|collegiate/i.test(sp.name);
    const totalTrim = sp.trimmedPoints[sp.trimmedPoints.length - 1].s;
    const mid = samplePointAtS(sp.trimmedPoints, sp.trimmedPoints[0].s + (totalTrim - sp.trimmedPoints[0].s) * 0.5);
    const dOrigin = Math.hypot(mid.x, mid.z);
    const score =
      dOrigin +
      (isPanBazarNamed ? -500 : 0) +
      (sp.highway === 'tertiary' || sp.highway === 'primary' || sp.highway === 'secondary' ? -150 : 0);
    if (score < bestScore) {
      bestScore = score;
      const ahead = samplePointAtS(sp.trimmedPoints, mid.s + 3);
      const yaw = Math.atan2(ahead.x - mid.x, ahead.z - mid.z);
      spawn = {
        x: mid.x,
        y: mid.y,
        z: mid.z,
        yaw,
        roadName: sp.name,
        wayId: sp.wayId,
      };
    }
  }

  // 11. Unified O(1) surface sampling (shared mesh & physics elevations AND per-point widths!)
  const sampleRideHeight = (x: number, z: number, curY: number): RideSample => {
    const k = cellKey(Math.floor(x / GRID_CELL_M), Math.floor(z / GRID_CELL_M));
    const segs = segGrid.get(k);
    const juns = junGrid.get(k);

    let bestDriveScore = Infinity;
    let bestDriveY = 0;
    let bestDrive: SpatialSegEntry | null = null;
    let bestDriveJun: PanBazarJunction | null = null;

    let bestWalkY = -Infinity;
    let bestWalk: SpatialSegEntry | null = null;
    let bestWalkPushX = 0;
    let bestWalkPushZ = 0;

    if (juns) {
      for (const j of juns) {
        const dJ = Math.hypot(x - j.x, z - j.z);
        if (dJ > j.radius + 0.5) continue;
        if (pointInPolygon(x, z, j.polygon)) {
          const jy = sampleJunctionFanY(x, z, j);
          if (jy > curY + 0.85) continue;
          if (!j.walkOnly) {
            const dy = Math.abs(jy - curY);
            const layerPenalty = dy > 1.8 ? 100 : dy > 0.45 ? dy * 4.0 : 0;
            const score = layerPenalty + dy * 1.5 + dJ * 0.05;
            if (score < bestDriveScore) {
              bestDriveScore = score;
              bestDriveY = jy;
              bestDriveJun = j;
              bestDrive = null;
            }
          } else if (jy > bestWalkY) {
            bestWalkY = jy;
          }
        }
      }
    }

    if (segs) {
      for (const seg of segs) {
        const cp = closestPointOnSegment2D(x, z, seg.ax, seg.az, seg.bx, seg.bz);
        const hw = (seg.aw + (seg.bw - seg.aw) * cp.t) * 0.5;
        const edgePad = seg.isBridge ? 0.15 : 0.45;
        if (cp.dist > hw + edgePad) continue;
        const sy = seg.ay + (seg.by - seg.ay) * cp.t;
        if (sy > curY + 0.85) continue; // Underneath or beside a higher elevated bridge/overpass

        if (!seg.walkOnly) {
          // Strict vertical continuity: stay on the surface matching curY (never snap up onto an adjacent
          // higher deck or drop down onto a lower overlapping ramp while the current deck is under the wheels).
          const dy = Math.abs(sy - curY);
          const layerPenalty = dy > 1.8 ? 100 : dy > 0.45 ? dy * 4.0 : 0;
          const surfaceSwitchPenalty =
            dy > 0.25 && ((curY > 0.5 && !seg.isBridge) || (curY < 0.12 && seg.isBridge))
              ? 3.0
              : 0;
          const endCapPenalty = cp.t <= 0.001 || cp.t >= 0.999 ? 0.04 : 0;
          const score = layerPenalty + surfaceSwitchPenalty + dy * 1.5 + cp.dist * 0.12 + endCapPenalty;
          if (score < bestDriveScore) {
            bestDriveScore = score;
            bestDriveY = sy;
            bestDrive = seg;
            bestDriveJun = null;
          }
        } else if (sy > bestWalkY) {
          bestWalkY = sy;
          bestWalk = seg;
          const dx = x - cp.x;
          const dz = z - cp.z;
          const len = Math.hypot(dx, dz) || 1;
          const pushDist = hw + 0.45 - cp.dist;
          bestWalkPushX = (dx / len) * Math.max(0.25, pushDist);
          bestWalkPushZ = (dz / len) * Math.max(0.25, pushDist);
        }
      }
    }

    if (bestDrive || bestDriveJun) {
      const surfaceTag = bestDrive?.surfaceTag || 'asphalt';
      const surf = surfaceTag === 'concrete' || surfaceTag === 'paved' ? 'concrete' : 'tarmac';
      return {
        y: bestDriveY,
        onRoad: true,
        onBridge: Boolean(bestDrive?.isBridge || bestDriveY > 0.6),
        onWalkOnly: false,
        roadName: bestDrive?.roadName || 'Junction',
        highway: bestDrive?.highway || 'junction',
        surface: surf,
        spanId: bestDrive?.spanId || null,
        pushX: 0,
        pushZ: 0,
      };
    }

    if (bestWalk) {
      return {
        y: bestWalkY,
        onRoad: true,
        onBridge: bestWalk.isBridge || bestWalkY > 0.6,
        onWalkOnly: true,
        roadName: bestWalk.roadName,
        highway: bestWalk.highway,
        surface: 'brick',
        spanId: bestWalk.spanId,
        pushX: bestWalkPushX,
        pushZ: bestWalkPushZ,
      };
    }

    return {
      y: 0,
      onRoad: false,
      onBridge: false,
      onWalkOnly: false,
      roadName: 'Pan Bazar Ground',
      highway: 'ground',
      surface: 'grass',
      spanId: null,
      pushX: 0,
      pushZ: 0,
    };
  };

  // 11b. Fast O(1) overhead bridge deck query for smooth chase camera lowering under decks
  const getOverheadBridgeClearance = (x: number, z: number, curY: number): OverheadBridgeSample => {
    const k = cellKey(Math.floor(x / GRID_CELL_M), Math.floor(z / GRID_CELL_M));
    const segs = segGrid.get(k);
    if (!segs) {
      return { underBridge: false, clearanceM: Infinity, deckTopY: 0, deckBottomY: Infinity, spanId: null };
    }
    let bestBottom = Infinity;
    let bestTop = 0;
    let bestSpan: string | null = null;
    for (const seg of segs) {
      if (!seg.isBridge) continue;
      const cp = closestPointOnSegment2D(x, z, seg.ax, seg.az, seg.bx, seg.bz);
      const hw = (seg.aw + (seg.bw - seg.aw) * cp.t) * 0.5;
      if (cp.dist > hw + 1.8) continue;
      const topY = seg.ay + (seg.by - seg.ay) * cp.t;
      if (topY < curY + 2.2) continue;
      const thickness = seg.walkOnly
        ? ROAD_WIDTH_CONFIG.footbridgeDeckThicknessM
        : ROAD_WIDTH_CONFIG.bridgeDeckThicknessM;
      const bottomY = topY - thickness;
      if (bottomY > curY + 0.5 && bottomY < bestBottom) {
        bestBottom = bottomY;
        bestTop = topY;
        bestSpan = seg.spanId;
      }
    }
    if (!bestSpan) {
      return { underBridge: false, clearanceM: Infinity, deckTopY: 0, deckBottomY: Infinity, spanId: null };
    }
    return {
      underBridge: true,
      clearanceM: bestBottom - curY,
      deckTopY: bestTop,
      deckBottomY: bestBottom,
      spanId: bestSpan,
    };
  };

  // 12. Shortest-path routing along the exact same drivable oneway-aware OSM graph
  const findRoute = (fromX: number, fromZ: number, toX: number, toZ: number) => {
    let startId = -1;
    let endId = -1;
    let bestStart = Infinity;
    let bestEnd = Infinity;
    for (const n of nodes.values()) {
      if (n.drivableWayIds.length === 0) continue;
      const ds = Math.hypot(n.x - fromX, n.z - fromZ);
      const de = Math.hypot(n.x - toX, n.z - toZ);
      if (ds < bestStart) {
        bestStart = ds;
        startId = n.id;
      }
      if (de < bestEnd) {
        bestEnd = de;
        endId = n.id;
      }
    }
    if (startId < 0 || endId < 0 || startId === endId) {
      return [
        { x: fromX, y: sampleRideHeight(fromX, fromZ, 0).y, z: fromZ },
        { x: toX, y: sampleRideHeight(toX, toZ, 0).y, z: toZ },
      ];
    }

    const dist = new Map<number, number>([[startId, 0]]);
    const prev = new Map<number, { from: number; spanId: string }>();
    const visited = new Set<number>();

    while (visited.size < nodes.size) {
      let u = -1;
      let best = Infinity;
      for (const [id, d] of dist) {
        if (!visited.has(id) && d < best) {
          best = d;
          u = id;
        }
      }
      if (u < 0 || u === endId) break;
      visited.add(u);
      const nbrs = adjacency.get(u);
      if (!nbrs) continue;
      for (const edge of nbrs) {
        if (visited.has(edge.toNodeId)) continue;
        const alt = best + edge.cost;
        if (alt < (dist.get(edge.toNodeId) ?? Infinity)) {
          dist.set(edge.toNodeId, alt);
          prev.set(edge.toNodeId, { from: u, spanId: edge.spanId });
        }
      }
    }

    if (!prev.has(endId)) {
      return [
        { x: fromX, y: sampleRideHeight(fromX, fromZ, 0).y, z: fromZ },
        { x: toX, y: sampleRideHeight(toX, toZ, 0).y, z: toZ },
      ];
    }

    const chain: Array<{ spanId: string; forward: boolean }> = [];
    let cur = endId;
    while (cur !== startId) {
      const p = prev.get(cur);
      if (!p) break;
      const sp = spanMap.get(p.spanId)!;
      chain.unshift({ spanId: p.spanId, forward: sp.fromNodeId === p.from });
      cur = p.from;
    }

    const out: Array<{ x: number; y: number; z: number }> = [
      { x: fromX, y: sampleRideHeight(fromX, fromZ, 0).y, z: fromZ },
    ];
    for (const step of chain) {
      const sp = spanMap.get(step.spanId);
      if (!sp) continue;
      const ordered = step.forward ? sp.points : [...sp.points].reverse();
      for (const pt of ordered) {
        out.push({ x: pt.x, y: pt.y, z: pt.z });
      }
    }
    out.push({ x: toX, y: sampleRideHeight(toX, toZ, 0).y, z: toZ });
    return out;
  };

  const bounds: PanBazarBounds = {
    minX,
    maxX,
    minZ,
    maxZ,
    groundMinX: minX - GROUND_MARGIN_M,
    groundMaxX: maxX + GROUND_MARGIN_M,
    groundMinZ: minZ - GROUND_MARGIN_M,
    groundMaxZ: maxZ + GROUND_MARGIN_M,
  };

  const stats: PanBazarStats = {
    totalHighwayWays: drivableWays + walkOnlyWays,
    drivableWays,
    walkOnlyWays,
    spanCount: spans.length,
    drivableJunctionCount,
    walkOnlyJunctionCount,
    edgeBarricadeCount: edgeBarricades.length,
    openDeadEndCount,
    waterPolyCount: waterPolys.length,
    bridgeWayCount,
    onewayWayCount,
    narrowedStretchCount: narrowedStretches.length,
    insufficientRampWayCount: insufficientRamps.length,
    highwayCounts,
  };

  // 11c. Invisible physics edge containment for elevated bridges & ramps (no visual guardrails needed).
  // Allows free lane shifts across twin merged bridge decks and elevated junctions while preventing
  // vehicles from dropping off any open outer deck edge.
  const NO_CLAMP: BridgeEdgeClamp = { clamped: false, pushX: 0, pushZ: 0, normalX: 0, normalZ: 0, depth: 0 };
  const clampToBridgeEdge = (x: number, z: number, curY: number, halfVehicleW = 0.85): BridgeEdgeClamp => {
    if (curY < 0.68) return NO_CLAMP;
    const k = cellKey(Math.floor(x / GRID_CELL_M), Math.floor(z / GRID_CELL_M));
    const segs = segGrid.get(k);
    if (!segs || segs.length === 0) return NO_CLAMP;

    // Never clamp while safely inside an elevated junction polygon or transitioning onto a surface street
    const juns = junGrid.get(k);
    if (juns) {
      for (const j of juns) {
        if (j.walkOnly) continue;
        if (Math.hypot(x - j.x, z - j.z) > j.radius + 1.8) continue;
        if (pointInPolygon(x, z, j.polygon) || Math.hypot(x - j.x, z - j.z) <= j.radius + 1.2) {
          const jy = sampleJunctionFanY(x, z, j);
          if (Math.abs(jy - curY) <= 1.35) return NO_CLAMP;
        }
      }
    }
    // Never clamp if a drivable surface street sits right at the vehicle's height
    for (const seg of segs) {
      if (seg.walkOnly || seg.isBridge) continue;
      const cp = closestPointOnSegment2D(x, z, seg.ax, seg.az, seg.bx, seg.bz);
      const hw = (seg.aw + (seg.bw - seg.aw) * cp.t) * 0.5;
      const sy = seg.ay + (seg.by - seg.ay) * cp.t;
      if (cp.dist <= hw + 0.8 && Math.abs(sy - curY) <= 1.15) return NO_CLAMP;
    }

    let bestDist = Infinity;
    let bestExcess = -Infinity;
    let bestSeg: SpatialSegEntry | null = null;
    let bestCpX = x;
    let bestCpZ = z;
    let bestHw = 0;

    for (const seg of segs) {
      if (seg.walkOnly || !seg.isBridge) continue;
      const cp = closestPointOnSegment2D(x, z, seg.ax, seg.az, seg.bx, seg.bz);
      const hw = (seg.aw + (seg.bw - seg.aw) * cp.t) * 0.5;
      const sy = seg.ay + (seg.by - seg.ay) * cp.t;
      if (Math.abs(sy - curY) > 1.25) continue;
      // Ignore points far outside any deck (e.g., if somehow already off-deck)
      if (cp.dist > hw + 2.2) continue;

      const margin = Math.max(0.35, halfVehicleW * 0.72);
      const safeHw = Math.max(1.2, hw - margin);
      // If safely inside ANY adjacent deck (e.g., twin merged decks), allow seamless travel!
      if (cp.dist <= safeHw) return NO_CLAMP;

      const excess = cp.dist - safeHw;
      if (cp.dist < bestDist) {
        bestDist = cp.dist;
        bestExcess = excess;
        bestSeg = seg;
        bestCpX = cp.x;
        bestCpZ = cp.z;
        bestHw = hw;
      }
    }

    if (!bestSeg || bestExcess <= 0.01) return NO_CLAMP;

    // Push strictly inward toward the deck centreline (perpendicular to the bridge edge)
    const dx = bestCpX - x;
    const dz = bestCpZ - z;
    const len = Math.hypot(dx, dz) || 1;
    const nx = dx / len;
    const nz = dz / len;
    const depth = Math.min(2.4, bestExcess);

    // Extra guard: if stepping *past* the outer side actually lands inside another elevated deck, don't push!
    const probeX = x - nx * 1.4;
    const probeZ = z - nz * 1.4;
    for (const seg of segs) {
      if (seg === bestSeg || seg.walkOnly || !seg.isBridge) continue;
      const cp = closestPointOnSegment2D(probeX, probeZ, seg.ax, seg.az, seg.bx, seg.bz);
      const hw = (seg.aw + (seg.bw - seg.aw) * cp.t) * 0.5;
      const sy = seg.ay + (seg.by - seg.ay) * cp.t;
      if (Math.abs(sy - curY) <= 1.25 && cp.dist <= hw + 0.15) return NO_CLAMP;
    }

    void bestHw;
    return {
      clamped: true,
      pushX: nx * depth,
      pushZ: nz * depth,
      normalX: nx,
      normalZ: nz,
      depth,
    };
  };

  // Expose helper usage cleanly (prevents unused warning for nodeJunctionMap)
  void nodeJunctionMap;

  cachedGraph = {
    nodes,
    spans,
    spanMap,
    junctions,
    edgeBarricades,
    waterPolys,
    narrowedStretches,
    insufficientRamps,
    bounds,
    spawn,
    stats,
    adjacency,
    sampleRideHeight,
    getOverheadBridgeClearance,
    clampToBridgeEdge,
    findRoute,
  };
  return cachedGraph;
}
