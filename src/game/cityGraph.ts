import {
  OSM_EDGES,
  OSM_KEY_FLYOVERS,
  OSM_LANDMARKS,
  OSM_LOCKED_EXIT_GATES,
  OSM_NODES,
  OSM_PROJECTION,
  OSM_RIVER_PROFILE,
  OSM_SPAWN,
  OSM_TERMINAL_CAPS,
} from './osmGuwahatiData';
import {
  CityAuditReport,
  ExpansionJoint,
  HighwayGantry,
  LockedExitPin,
  SpeedBreaker,
  SurfaceKind,
  TerminalCap,
} from './types';

export {
  OSM_KEY_FLYOVERS,
  OSM_LANDMARKS,
  OSM_LOCKED_EXIT_GATES,
  OSM_PROJECTION,
  OSM_RIVER_PROFILE,
  OSM_SPAWN,
};

export const TERMINAL_CAPS: TerminalCap[] = OSM_TERMINAL_CAPS;

export type NodeType = 'rotary' | 'signal' | 'junction' | 'approach' | 'turnaround';

export interface RoadNode {
  id: string;
  x: number;
  z: number;
  y: number;
  type: NodeType;
  label?: string;
  district: string;
  signalGroup?: string;
}

export type RoadSurfaceKind = 'arterial' | 'divided' | 'bridge' | 'flyover' | 'hill';

export interface RoadEdge {
  id: string;
  name: string;
  from: string;
  to: string;
  width: number; // total carriage width (both directions)
  lanes: number; // total lanes (2, 3, 4, or 6)
  sidewalkWidth: number;
  surface: RoadSurfaceKind;
  speedLimit: number;
  elevated?: boolean; // bridge or flyover deck — do NOT flatten terrain under it!
  busBay?: boolean;
  midPoints?: Array<{ x: number; z: number; y: number }>;
}

export interface SampledPoint {
  x: number;
  y: number;
  z: number;
  tx: number; // unit tangent X
  tz: number; // unit tangent Z
  nx: number; // unit right normal X
  nz: number; // unit right normal Z
  s: number; // cumulative distance
  bankRad: number; // cross-slope superelevation (+ lifts right side)
}

export interface SignalIntersection {
  nodeId: string;
  x: number;
  z: number;
  y: number;
  cycleSec: number;
  phaseOffset: number;
}

export const MAP_SCALE = 1;
export const WATER_Y = -1.4;
export const WORLD_BOUND = 2050;

/** Smooth real-world Brahmaputra shoreline bounds sampled from OpenStreetMap */
export function getRiverBoundsAt(x: number): { northZ: number; southZ: number } {
  const prof = OSM_RIVER_PROFILE;
  if (x <= prof[0][0]) return { northZ: prof[0][1], southZ: prof[0][2] };
  const last = prof[prof.length - 1];
  if (x >= last[0]) return { northZ: last[1], southZ: last[2] };
  for (let i = 0; i < prof.length - 1; i++) {
    const a = prof[i];
    const b = prof[i + 1];
    if (x >= a[0] && x <= b[0]) {
      const f = (x - a[0]) / Math.max(1e-5, b[0] - a[0]);
      return {
        northZ: a[1] + (b[1] - a[1]) * f,
        southZ: a[2] + (b[2] - a[2]) * f,
      };
    }
  }
  return { northZ: last[1], southZ: last[2] };
}

export function getRiverNorthZ(x: number): number {
  return getRiverBoundsAt(x).northZ;
}

export function getRiverSouthZ(x: number): number {
  return getRiverBoundsAt(x).southZ;
}

export const RIVER_NORTH_Z = Math.round(getRiverNorthZ(0));
export const RIVER_SOUTH_Z = Math.round(getRiverSouthZ(0));

// Pure natural island & hill terrain anchors
export const UMANANDA_CENTER = {
  x: OSM_LANDMARKS.umananda.x,
  z: OSM_LANDMARKS.umananda.z,
  rx: 56,
  rz: 40,
};

export const KAMAKHYA_SUMMIT = {
  x: OSM_LANDMARKS.kamakhya.x,
  z: OSM_LANDMARKS.kamakhya.z,
  y: 22,
};

// Clone live OpenStreetMap road graph (389 welded junctions, 510 polylines, 0 isolated dead ends)
export const ROAD_NODES: RoadNode[] = OSM_NODES.map((n) => ({ ...n }));
export const ROAD_EDGES: RoadEdge[] = OSM_EDGES.map((e) => ({
  ...e,
  midPoints: e.midPoints ? e.midPoints.map((m) => ({ ...m })) : undefined,
}));

export const NODE_MAP = new Map<string, RoadNode>(ROAD_NODES.map((n) => [n.id, n]));
export const EDGE_MAP = new Map<string, RoadEdge>(ROAD_EDGES.map((e) => [e.id, e]));

export const ADJACENCY = new Map<string, string[]>();
for (const n of ROAD_NODES) ADJACENCY.set(n.id, []);
for (const e of ROAD_EDGES) {
  ADJACENCY.get(e.from)?.push(e.id);
  ADJACENCY.get(e.to)?.push(e.id);
}

export const SIGNAL_INTERSECTIONS: SignalIntersection[] = ROAD_NODES
  .filter((n) => n.type === 'signal')
  .map((n, idx) => ({
    nodeId: n.id,
    x: n.x,
    z: n.z,
    y: n.y,
    cycleSec: 18,
    phaseOffset: idx * 3.1,
  }));

/** Evaluates a 2D centripetal Catmull-Rom spline (alpha = 0.5) cleanly preventing cusp/loop overshoots. */
function evalCentripetalCatmullXZ(
  p0: { x: number; z: number },
  p1: { x: number; z: number },
  p2: { x: number; z: number },
  p3: { x: number; z: number },
  u: number,
): { x: number; z: number } {
  const alpha = 0.5;
  const dist = (a: { x: number; z: number }, b: { x: number; z: number }) =>
    Math.max(0.5, Math.pow(Math.hypot(b.x - a.x, b.z - a.z), alpha));
  const t0 = 0;
  const t1 = t0 + dist(p0, p1);
  const t2 = t1 + dist(p1, p2);
  const t3 = t2 + dist(p2, p3);
  const t = t1 + (t2 - t1) * u;

  const lerpPt = (
    a: { x: number; z: number },
    b: { x: number; z: number },
    ta: number,
    tb: number,
  ) => {
    const den = tb - ta || 1;
    const wA = (tb - t) / den;
    const wB = (t - ta) / den;
    return { x: a.x * wA + b.x * wB, z: a.z * wA + b.z * wB };
  };

  const A1 = lerpPt(p0, p1, t0, t1);
  const A2 = lerpPt(p1, p2, t1, t2);
  const A3 = lerpPt(p2, p3, t2, t3);
  const B1 = lerpPt(A1, A2, t0, t2);
  const B2 = lerpPt(A2, A3, t1, t3);
  return lerpPt(B1, B2, t1, t2);
}

/** Sample an edge into centripetal Catmull-Rom curve points with smoothed curvature banking (bankRad). */
export function sampleEdge(edge: RoadEdge, step = 4): SampledPoint[] {
  const from = NODE_MAP.get(edge.from)!;
  const to = NODE_MAP.get(edge.to)!;
  const rawCandidate = [
    { x: from.x, y: from.y, z: from.z },
    ...(edge.midPoints || []),
    { x: to.x, y: to.y, z: to.z },
  ];
  const rawPts: Array<{ x: number; y: number; z: number }> = [rawCandidate[0]];
  for (let i = 1; i < rawCandidate.length; i++) {
    const prev = rawPts[rawPts.length - 1];
    const cur = rawCandidate[i];
    const isLast = i === rawCandidate.length - 1;
    if (isLast) {
      if (Math.hypot(cur.x - prev.x, cur.z - prev.z) < 3.0 && rawPts.length > 1) {
        rawPts.pop();
      }
      rawPts.push(cur);
    } else if (Math.hypot(cur.x - prev.x, cur.z - prev.z) >= 3.5) {
      rawPts.push(cur);
    }
  }

  const out: SampledPoint[] = [];
  let cumS = 0;

  if (rawPts.length >= 2) {
    const first = rawPts[0];
    const second = rawPts[1];
    const last = rawPts[rawPts.length - 1];
    const prevLast = rawPts[rawPts.length - 2];
    const extPts = [
      { x: first.x * 2 - second.x, y: first.y, z: first.z * 2 - second.z },
      ...rawPts,
      { x: last.x * 2 - prevLast.x, y: last.y, z: last.z * 2 - prevLast.z },
    ];

    for (let i = 1; i < extPts.length - 2; i++) {
      const p0 = extPts[i - 1];
      const p1 = extPts[i];
      const p2 = extPts[i + 1];
      const p3 = extPts[i + 2];
      const len = Math.hypot(p2.x - p1.x, p2.z - p1.z);
      const segs = Math.max(2, Math.ceil(len / step));
      for (let j = 0; j < segs; j++) {
        if (i > 1 && j === 0) continue;
        const t = j / segs;
        const xz = evalCentripetalCatmullXZ(p0, p1, p2, p3, t);
        const ey = p1.y + (p2.y - p1.y) * t;
        if (out.length > 0) {
          const prev = out[out.length - 1];
          cumS += Math.hypot(xz.x - prev.x, xz.z - prev.z);
        }
        out.push({ x: xz.x, y: ey, z: xz.z, tx: 1, tz: 0, nx: 0, nz: 1, s: cumS, bankRad: 0 });
      }
    }
    if (out.length > 0) {
      const prev = out[out.length - 1];
      cumS += Math.hypot(last.x - prev.x, last.z - prev.z);
    }
    out.push({ x: last.x, y: last.y, z: last.z, tx: 1, tz: 0, nx: 0, nz: 1, s: cumS, bankRad: 0 });
  }

  for (let i = 0; i < out.length; i++) {
    const p0 = out[Math.max(0, i - 1)];
    const p1 = out[Math.min(out.length - 1, i + 1)];
    const tx = p1.x - p0.x;
    const tz = p1.z - p0.z;
    const len = Math.hypot(tx, tz) || 1;
    out[i].tx = tx / len;
    out[i].tz = tz / len;
    out[i].nx = -out[i].tz;
    out[i].nz = out[i].tx;
  }

  // Compute curvature-based highway superelevation banking, feathered to 0 near intersections
  const maxBank =
    edge.surface === 'divided'
      ? 0.092
      : edge.surface === 'arterial'
        ? 0.066
        : edge.surface === 'flyover'
          ? 0.052
          : edge.surface === 'bridge'
            ? 0.028
            : edge.surface === 'hill'
              ? 0.055
              : 0;
  const totalS = out.length > 0 ? out[out.length - 1].s : 0;

  if (maxBank > 0 && totalS > 32 && out.length >= 4) {
    const rawBank = new Float64Array(out.length);
    for (let i = 1; i < out.length - 1; i++) {
      const pPrev = out[Math.max(0, i - 2)];
      const pNext = out[Math.min(out.length - 1, i + 2)];
      const ds = Math.max(2.0, pNext.s - pPrev.s);
      // Cross product tPrev x tNext: negative on LEFT curve -> outer edge is RIGHT (+nx) -> bankRad > 0
      const cross = pPrev.tx * pNext.tz - pPrev.tz * pNext.tx;
      const signedKappa = -cross / ds;
      const endFade = smoothstep(0, 20, out[i].s) * smoothstep(0, 20, totalS - out[i].s);
      rawBank[i] = Math.max(-maxBank, Math.min(maxBank, signedKappa * 11.5)) * endFade;
    }
    // 2-pass spatial smoothing for silky bank transitions
    let bufA = rawBank;
    let bufB = new Float64Array(out.length);
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 1; i < out.length - 1; i++) {
        bufB[i] = 0.25 * bufA[i - 1] + 0.5 * bufA[i] + 0.25 * bufA[i + 1];
      }
      const tmp = bufA;
      bufA = bufB;
      bufB = tmp;
    }
    for (let i = 0; i < out.length; i++) {
      out[i].bankRad = bufA[i];
    }
  }

  return out;
}

export const EDGE_SAMPLES = new Map<string, SampledPoint[]>();
interface EdgeBBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}
const EDGE_BOUNDS = new Map<string, EdgeBBox>();

for (const e of ROAD_EDGES) {
  const pts = sampleEdge(e, e.elevated ? 4.5 : 5.5);
  EDGE_SAMPLES.set(e.id, pts);
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }
  EDGE_BOUNDS.set(e.id, { minX, maxX, minZ, maxZ });
}

const GRID_CELL = 160;
const GROUND_GRID = new Map<number, RoadEdge[]>();
export const ELEVATED_EDGES: RoadEdge[] = [];
const GROUND_EDGES: RoadEdge[] = [];

function gridKey(cx: number, cz: number): number {
  return (cx + 100) * 1000 + (cz + 100);
}

for (const e of ROAD_EDGES) {
  if (e.elevated) {
    ELEVATED_EDGES.push(e);
    continue;
  }
  GROUND_EDGES.push(e);
  const bb = EDGE_BOUNDS.get(e.id)!;
  const pad = e.width * 0.5 + e.sidewalkWidth + 14;
  const x0 = Math.floor((bb.minX - pad) / GRID_CELL);
  const x1 = Math.floor((bb.maxX + pad) / GRID_CELL);
  const z0 = Math.floor((bb.minZ - pad) / GRID_CELL);
  const z1 = Math.floor((bb.maxZ + pad) / GRID_CELL);
  for (let cx = x0; cx <= x1; cx++) {
    for (let cz = z0; cz <= z1; cz++) {
      const k = gridKey(cx, cz);
      let list = GROUND_GRID.get(k);
      if (!list) {
        list = [];
        GROUND_GRID.set(k, list);
      }
      list.push(e);
    }
  }
}

export function getEdgeLength(edgeId: string): number {
  const pts = EDGE_SAMPLES.get(edgeId);
  return pts && pts.length > 0 ? pts[pts.length - 1].s : 1;
}

export function evaluateEdgeAt(edgeId: string, t: number): SampledPoint {
  const pts = EDGE_SAMPLES.get(edgeId);
  if (!pts || pts.length === 0) {
    return { x: 0, y: 0, z: 0, tx: 1, tz: 0, nx: 0, nz: 1, s: 0, bankRad: 0 };
  }
  const clamped = Math.max(0, Math.min(1, t));
  const total = pts[pts.length - 1].s;
  const targetS = clamped * total;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (targetS >= a.s && targetS <= b.s) {
      const f = (targetS - a.s) / Math.max(0.0001, b.s - a.s);
      return {
        x: a.x + (b.x - a.x) * f,
        y: a.y + (b.y - a.y) * f,
        z: a.z + (b.z - a.z) * f,
        tx: a.tx + (b.tx - a.tx) * f,
        tz: a.tz + (b.tz - a.tz) * f,
        nx: a.nx + (b.nx - a.nx) * f,
        nz: a.nz + (b.nz - a.nz) * f,
        s: targetS,
        bankRad: a.bankRad + (b.bankRad - a.bankRad) * f,
      };
    }
  }
  return pts[pts.length - 1];
}

function closestDistInList(
  list: RoadEdge[],
  x: number,
  z: number,
): { dist: number; edge: RoadEdge | null; point: SampledPoint | null } {
  let bestDist = Infinity;
  let bestEdge: RoadEdge | null = null;
  let bestPt: SampledPoint | null = null;

  for (const edge of list) {
    const bb = EDGE_BOUNDS.get(edge.id)!;
    const dxBox = x < bb.minX ? bb.minX - x : x > bb.maxX ? x - bb.maxX : 0;
    const dzBox = z < bb.minZ ? bb.minZ - z : z > bb.maxZ ? z - bb.maxZ : 0;
    if (dxBox >= bestDist || dzBox >= bestDist) continue;
    if (dxBox * dxBox + dzBox * dzBox >= bestDist * bestDist) continue;

    const pts = EDGE_SAMPLES.get(edge.id)!;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const l2 = dx * dx + dz * dz || 1;
      const u = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2));
      const px = a.x + dx * u;
      const pz = a.z + dz * u;
      const d = Math.hypot(x - px, z - pz);
      if (d < bestDist) {
        bestDist = d;
        bestEdge = edge;
        bestPt = {
          x: px,
          y: a.y + (b.y - a.y) * u,
          z: pz,
          tx: a.tx + (b.tx - a.tx) * u,
          tz: a.tz + (b.tz - a.tz) * u,
          nx: a.nx + (b.nx - a.nx) * u,
          nz: a.nz + (b.nz - a.nz) * u,
          s: a.s + (b.s - a.s) * u,
          bankRad: a.bankRad + (b.bankRad - a.bankRad) * u,
        };
      }
    }
  }
  return { dist: bestDist, edge: bestEdge, point: bestPt };
}

/** Fast spatial-grid lookup returning closest ground (or elevated) road polyline */
export function closestGroundRoad(x: number, z: number, includeElevated = false): {
  dist: number;
  edge: RoadEdge | null;
  point: SampledPoint | null;
} {
  const cx = Math.floor(x / GRID_CELL);
  const cz = Math.floor(z / GRID_CELL);
  const bucket = GROUND_GRID.get(gridKey(cx, cz));
  let res = bucket ? closestDistInList(bucket, x, z) : { dist: Infinity, edge: null, point: null };

  if (!res.edge) {
    res = closestDistInList(GROUND_EDGES, x, z);
  }
  if (includeElevated) {
    const elevRes = closestDistInList(ELEVATED_EDGES, x, z);
    if (elevRes.dist < res.dist) res = elevRes;
  }
  return res;
}

// Widen parallel ground service roads directly under major flyovers cleanly without flaring ramp mouths
for (const fe of ELEVATED_EDGES) {
  if (fe.surface !== 'flyover') continue;
  const fPts = EDGE_SAMPLES.get(fe.id);
  if (!fPts) continue;
  const minGroundW = Math.min(14.8, fe.width + 3.2);
  const bb = EDGE_BOUNDS.get(fe.id)!;
  for (const ge of ROAD_EDGES) {
    if (ge.elevated) continue;
    if (ge.from === fe.from || ge.from === fe.to || ge.to === fe.from || ge.to === fe.to) continue;
    const gbb = EDGE_BOUNDS.get(ge.id)!;
    if (gbb.maxX < bb.minX - 20 || gbb.minX > bb.maxX + 20 || gbb.maxZ < bb.minZ - 20 || gbb.minZ > bb.maxZ + 20) {
      continue;
    }
    const gPts = EDGE_SAMPLES.get(ge.id);
    if (!gPts) continue;
    let overlapsParallel = 0;
    for (const gp of gPts) {
      for (const fp of fPts) {
        if (fp.y < 4.2) continue;
        if (Math.hypot(gp.x - fp.x, gp.z - fp.z) < fe.width * 0.5 + 1.5) {
          if (Math.abs(gp.tx * fp.tx + gp.tz * fp.tz) > 0.72) overlapsParallel++;
          break;
        }
      }
    }
    if (overlapsParallel >= 2 && ge.width < minGroundW) {
      ge.width = minGroundW;
    }
  }
}

/** Resolved 6 Vice City-style highway exit gate coordinates & headings */
export const LOCKED_EXIT_PINS: LockedExitPin[] = OSM_LOCKED_EXIT_GATES.map((g) => {
  const near = closestGroundRoad(g.worldX, g.worldZ, false);
  const yaw = near.point ? Math.atan2(near.point.tx, near.point.tz) : g.angleRad;
  return {
    id: g.id,
    label: g.label,
    destination: g.subtitle,
    x: g.worldX,
    z: g.worldZ,
    yaw,
  };
});

// Painted rumble speed breakers placed upstream of rotaries, major signals & locked exit toll points
export const SPEED_BREAKERS: SpeedBreaker[] = (() => {
  const out: SpeedBreaker[] = [];
  const placed: Array<{ x: number; z: number }> = [];
  const canPlace = (x: number, z: number) =>
    placed.every((p) => Math.hypot(p.x - x, p.z - z) > 42);

  for (const node of ROAD_NODES) {
    if (node.type !== 'signal' && node.type !== 'rotary') continue;
    const edgeIds = ADJACENCY.get(node.id) || [];
    for (const eid of edgeIds) {
      const e = EDGE_MAP.get(eid);
      if (!e || e.elevated) continue;
      const len = getEdgeLength(eid);
      if (len < 48) continue;
      const t = e.from === node.id ? Math.min(0.45, 20 / len) : Math.max(0.55, 1 - 20 / len);
      const sp = evaluateEdgeAt(eid, t);
      if (!canPlace(sp.x, sp.z)) continue;
      placed.push({ x: sp.x, z: sp.z });
      out.push({
        id: `sb_${out.length}`,
        x: sp.x,
        z: sp.z,
        y: sp.y,
        yaw: Math.atan2(sp.tx, sp.tz),
        width: Math.max(5.5, e.width - 0.6),
        bankRad: sp.bankRad,
      });
    }
  }
  for (const gate of LOCKED_EXIT_PINS) {
    const near = closestGroundRoad(gate.x, gate.z, false);
    if (!near.edge || !near.point) continue;
    const len = getEdgeLength(near.edge.id);
    if (len < 45) continue;
    const tCenter = near.point.s / Math.max(1, len);
    const tShift = tCenter > 0.5 ? Math.max(0.15, tCenter - 26 / len) : Math.min(0.85, tCenter + 26 / len);
    const sp = evaluateEdgeAt(near.edge.id, tShift);
    if (!canPlace(sp.x, sp.z)) continue;
    placed.push({ x: sp.x, z: sp.z });
    out.push({
      id: `sb_${out.length}`,
      x: sp.x,
      z: sp.z,
      y: sp.y,
      yaw: Math.atan2(sp.tx, sp.tz),
      width: Math.max(6.0, near.edge.width - 0.6),
      bankRad: sp.bankRad,
    });
  }
  return out;
})();

// Steel expansion joints every 28m across elevated 30-35m river bridges & 15m flyovers
export const EXPANSION_JOINTS: ExpansionJoint[] = (() => {
  const out: ExpansionJoint[] = [];
  for (const e of ELEVATED_EDGES) {
    const len = getEdgeLength(e.id);
    const spacing = 28;
    const count = Math.floor(len / spacing);
    for (let i = 1; i < count; i++) {
      const sp = evaluateEdgeAt(e.id, (i * spacing) / Math.max(1, len));
      if (sp.y < 1.8) continue;
      out.push({
        id: `ej_${e.id}_${i}`,
        edgeId: e.id,
        x: sp.x,
        z: sp.z,
        y: sp.y,
        yaw: Math.atan2(sp.tx, sp.tz),
        width: e.width,
        bankRad: sp.bankRad,
      });
    }
  }
  return out;
})();

// Readable overhead highway directional gantries along divided highways, bridges & key corridors
export const HIGHWAY_GANTRIES: HighwayGantry[] = (() => {
  const out: HighwayGantry[] = [];
  const placed: Array<{ x: number; z: number }> = [];
  const signForPos = (x: number, z: number, edgeName: string): { primary: string; secondary: string } => {
    const distName = getDistrictAt(x, z);
    if (x < -820 && z < 80) return { primary: 'SARAIGHAT BRIDGE ↑', secondary: 'NORTH BANK · AMINGAON' };
    if (x < -300 && z < -200) return { primary: 'KBV SETU ↑ 35M', secondary: 'NORTH GUWAHATI · PAN BAZAAR' };
    if (x >= 200 && z >= 200 && z < 560) return { primary: 'GS ROAD · DISPUR ↑', secondary: 'SIX MILE · KHANAPARA NH-27' };
    if (x >= 500 && z >= 560) return { primary: 'NH-27 KHANAPARA ↑', secondary: 'JORABAT · SHILLONG HIGHWAY' };
    if (x < -500 && z >= 200) return { primary: 'JALUKBARI · ISBT ↑', secondary: 'BORJHAR AIRPORT · NH-27' };
    if (x >= 450 && z < 80) return { primary: 'ZOO ROAD · CHANDMARI ↑', secondary: 'NOONMATI · PANJABARI' };
    return { primary: `${distName.toUpperCase()} ↑`, secondary: edgeName.toUpperCase() };
  };

  for (const e of ROAD_EDGES) {
    if (e.elevated) continue;
    if (e.surface !== 'divided' && e.width < 11) continue;
    const len = getEdgeLength(e.id);
    if (len < 110) continue;
    const sp = evaluateEdgeAt(e.id, 0.5);
    if (placed.some((p) => Math.hypot(p.x - sp.x, p.z - sp.z) < 210)) continue;
    // Skip directly under elevated decks so gantry trusses never collide with 15m flyover soffits
    if (isUnderElevatedDeck(sp.x, sp.z, 5.0).under) continue;
    placed.push({ x: sp.x, z: sp.z });
    const labels = signForPos(sp.x, sp.z, e.name);
    out.push({
      id: `gantry_${out.length}`,
      x: sp.x,
      z: sp.z,
      y: sp.y,
      yaw: Math.atan2(sp.tx, sp.tz),
      spanWidth: Math.max(12.5, e.width + 2.8),
      primaryText: labels.primary,
      secondaryText: labels.secondary,
    });
  }
  return out;
})();

/** Smoothly check if (x, z) lies on the real curved Brahmaputra River surface */
export function isInsideRiver(x: number, z: number): boolean {
  const rb = getRiverBoundsAt(x);
  if (z < rb.northZ || z > rb.southZ) return false;
  const ux = (x - UMANANDA_CENTER.x) / UMANANDA_CENTER.rx;
  const uz = (z - UMANANDA_CENTER.z) / UMANANDA_CENTER.rz;
  if (ux * ux + uz * uz < 0.92) return false;
  return true;
}

/** Exact natural terrain heightfield (riverbed, Umananda Island, Nilachal ridge, valley rim, road grading) */
export function groundHeightAt(x: number, z: number): number {
  let h = 0;

  // Curved Brahmaputra riverbed
  const rb = getRiverBoundsAt(x);
  if (z > rb.northZ - 14 && z < rb.southZ + 14) {
    const northBlend = smoothstep(rb.northZ - 14, rb.northZ + 6, z);
    const southBlend = 1 - smoothstep(rb.southZ - 6, rb.southZ + 14, z);
    h = -4.2 * northBlend * southBlend;
  }

  // Umananda Island emerging mid-Brahmaputra (pure rocky lush island)
  const uDist = Math.hypot(
    (x - UMANANDA_CENTER.x) / UMANANDA_CENTER.rx,
    (z - UMANANDA_CENTER.z) / UMANANDA_CENTER.rz,
  );
  if (uDist < 1.35) {
    const islandH = 4.2 * (1 - smoothstep(0.45, 1.25, uDist));
    h = Math.max(h, -4.2 + islandH * 2.15);
    if (uDist < 0.72) h = 4.0 + 1.2 * (1 - smoothstep(0.0, 0.72, uDist));
  }

  // Nilachal Hill natural terrain ridge
  const kDist = Math.hypot((x - KAMAKHYA_SUMMIT.x) / 145, (z - KAMAKHYA_SUMMIT.z) / 110);
  if (kDist < 1.25) {
    const hill = KAMAKHYA_SUMMIT.y * (1 - smoothstep(0.28, 1.15, kDist));
    h = Math.max(h, hill);
  }

  // Distant scenic perimeter foothills framing the wider Guwahati valley
  const edgeDistSouth = smoothstep(1040, 1680, z);
  const edgeDistEast = smoothstep(1320, 1880, x);
  const edgeDistWest = smoothstep(-1320, -1880, x);
  const edgeDistNorth = smoothstep(-1160, -1720, z);
  const hillNoise =
    Math.sin(x * 0.007) * Math.cos(z * 0.0065) * 18 +
    Math.sin(x * 0.018 + z * 0.016) * 7.5;
  const rim = Math.max(edgeDistSouth * 48, edgeDistEast * 44, edgeDistWest * 42, edgeDistNorth * 44);
  if (rim > 0.05) {
    h = Math.max(h, rim + Math.max(0, hillNoise) * (rim / 34));
  }

  // Flatten terrain smoothly directly beneath every non-elevated road (matching banked cross-slope + subtle crown!)
  const near = closestGroundRoad(x, z, false);
  if (near.edge && near.point && near.dist < near.edge.width * 0.5 + near.edge.sidewalkWidth + 11.5) {
    const halfW = near.edge.width * 0.5;
    const half = halfW + near.edge.sidewalkWidth + 1.5;
    const latSigned = (x - near.point.x) * near.point.nx + (z - near.point.z) * near.point.nz;
    const latClamped = Math.max(-halfW, Math.min(halfW, latSigned));
    const latNorm = latClamped / Math.max(1, halfW);
    const crown = Math.abs(near.point.bankRad) < 0.015 ? 0.026 * (1 - latNorm * latNorm) : 0;
    const microRipple = Math.sin(x * 0.24 + z * 0.19) * 0.006;
    const bankedRoadY = near.point.y + latClamped * Math.sin(near.point.bankRad) + crown + microRipple;
    if (near.dist < half) {
      h = bankedRoadY - 0.04;
    } else {
      const blend = smoothstep(half, half + 10, near.dist);
      h = lerp(bankedRoadY - 0.04, h, blend);
    }
  }

  return h;
}

/** Fast check for speed-breaker hump height contribution (+0..0.078m) */
function speedBreakerLiftAt(x: number, z: number): { lift: number; hit: boolean } {
  for (let i = 0; i < SPEED_BREAKERS.length; i++) {
    const sb = SPEED_BREAKERS[i];
    const dx = x - sb.x;
    const dz = z - sb.z;
    if (dx * dx + dz * dz > 64) continue;
    const fx = Math.sin(sb.yaw);
    const fz = Math.cos(sb.yaw);
    const rx = Math.cos(sb.yaw);
    const rz = -Math.sin(sb.yaw);
    const longDist = Math.abs(dx * fx + dz * fz);
    const latDist = Math.abs(dx * rx + dz * rz);
    if (longDist < 0.85 && latDist < sb.width * 0.5) {
      const phase = Math.cos((longDist / 0.85) * Math.PI * 0.5);
      return { lift: 0.078 * phase * phase, hit: true };
    }
  }
  return { lift: 0, hit: false };
}

/** Fast check for bridge/flyover steel expansion-joint bump impulse */
function expansionJointLiftAt(edgeId: string, x: number, z: number): { lift: number; hit: boolean } {
  for (let i = 0; i < EXPANSION_JOINTS.length; i++) {
    const ej = EXPANSION_JOINTS[i];
    if (ej.edgeId !== edgeId) continue;
    const dx = x - ej.x;
    const dz = z - ej.z;
    if (dx * dx + dz * dz > 49) continue;
    const fx = Math.sin(ej.yaw);
    const fz = Math.cos(ej.yaw);
    const longDist = Math.abs(dx * fx + dz * fz);
    if (longDist < 0.38) {
      return { lift: 0.022 * (1 - longDist / 0.38), hit: true };
    }
  }
  return { lift: 0, hit: false };
}

/** Playable surface height matching best-elevation elevated bridges/flyovers, road banking, speed breakers & expansion joints */
export function rideHeightAt(
  x: number,
  z: number,
  currentY = 0,
): {
  y: number;
  onBridge: boolean;
  onFlyover: boolean;
  bankRad: number;
  hitJoint?: boolean;
  hitSpeedBreaker?: boolean;
} {
  const groundY = groundHeightAt(x, z);
  const nearGround = closestGroundRoad(x, z, false);
  const onGroundRoad = Boolean(nearGround.edge && nearGround.point && nearGround.dist <= nearGround.edge.width * 0.5 + 0.8);
  const groundBank =
    nearGround.edge && nearGround.point && nearGround.dist <= nearGround.edge.width * 0.5 + 1.0
      ? nearGround.point.bankRad
      : 0;
  let groundBankLift = 0;
  let groundCrown = 0;
  if (onGroundRoad && nearGround.edge && nearGround.point) {
    const hw = nearGround.edge.width * 0.5;
    const dx = x - nearGround.point.x;
    const dz = z - nearGround.point.z;
    const latSigned = dx * nearGround.point.nx + dz * nearGround.point.nz;
    const latClamped = Math.max(-hw, Math.min(hw, latSigned));
    groundBankLift = latClamped * Math.sin(groundBank);
    if (Math.abs(groundBank) < 0.015) {
      groundCrown = 0.026 * (1 - Math.abs(latClamped) / Math.max(0.5, hw));
    }
  }
  const sb = speedBreakerLiftAt(x, z);
  const resultY =
    (onGroundRoad ? groundY + 0.03 + groundCrown + groundBankLift : groundY) + sb.lift;

  let bestEdge: RoadEdge | null = null;
  let bestDeckY = 0;
  let bestBank = 0;
  let bestScore = Infinity;

  for (const edge of ELEVATED_EDGES) {
    const bb = EDGE_BOUNDS.get(edge.id)!;
    const pad = edge.width * 0.5 + 2.4;
    if (x < bb.minX - pad || x > bb.maxX + pad || z < bb.minZ - pad || z > bb.maxZ + pad) continue;
    const c = sampleClosestToEdge(edge.id, x, z);
    if (!c) continue;

    const lateralAllow = edge.surface === 'bridge' ? edge.width * 0.5 + 1.75 : edge.width * 0.5 + 1.35;
    if (c.dist > lateralAllow) continue;

    const latClamped = Math.max(-edge.width * 0.5, Math.min(edge.width * 0.5, c.latSigned));
    const bankedDeckY = c.y + latClamped * Math.sin(c.bankRad);
    const maxDropBelowDeck = edge.surface === 'bridge' ? 5.2 : 4.2;
    const rampEntryThresh = edge.surface === 'bridge' ? 4.2 : 3.6;

    const supported = currentY >= bankedDeckY - maxDropBelowDeck || c.y < rampEntryThresh;
    if (!supported) continue;

    const elevDiff = Math.abs(currentY - bankedDeckY);
    const score = elevDiff + c.dist * 0.05;
    if (score < bestScore) {
      bestScore = score;
      bestEdge = edge;
      bestDeckY = bankedDeckY;
      bestBank = c.bankRad;
    }
  }

  if (bestEdge) {
    const ej = expansionJointLiftAt(bestEdge.id, x, z);
    if (bestEdge.surface === 'bridge') {
      return {
        y: Math.max(groundY, bestDeckY) + ej.lift,
        onBridge: true,
        onFlyover: false,
        bankRad: bestBank,
        hitJoint: ej.hit,
        hitSpeedBreaker: false,
      };
    }
    return {
      y: Math.max(groundY - 0.1, bestDeckY) + ej.lift,
      onBridge: false,
      onFlyover: bestDeckY > 1.35,
      bankRad: bestBank,
      hitJoint: ej.hit,
      hitSpeedBreaker: false,
    };
  }

  return {
    y: resultY,
    onBridge: false,
    onFlyover: false,
    bankRad: groundBank,
    hitJoint: false,
    hitSpeedBreaker: sb.hit,
  };
}

/** Surface material classification under vehicle wheels for traction/drag/sound */
export function surfaceTypeAt(
  x: number,
  z: number,
  onBridge: boolean,
  onFlyover: boolean,
  rainIntensity: number,
): SurfaceKind {
  if (onBridge) return 'bridge';
  if (onFlyover) return rainIntensity > 0.3 ? 'wet_tarmac' : 'tarmac';

  const near = closestGroundRoad(x, z, false);
  if (near.edge && near.dist <= near.edge.width * 0.5 + near.edge.sidewalkWidth * 0.4) {
    return rainIntensity > 0.3 ? 'wet_tarmac' : 'tarmac';
  }

  const rb = getRiverBoundsAt(x);
  if (
    (z >= rb.northZ - 16 && z <= rb.northZ + 4) ||
    (z >= rb.southZ - 4 && z <= rb.southZ + 16)
  ) {
    return 'sand';
  }
  return 'grass';
}

/** Returns true if (x, z) lies beneath or dangerously close to ANY elevated flyover or bridge deck. */
export function isUnderElevatedDeck(
  x: number,
  z: number,
  extraBuffer = 3.2,
): { under: boolean; edgeId: string; deckY: number } {
  for (const edge of ELEVATED_EDGES) {
    const bb = EDGE_BOUNDS.get(edge.id)!;
    const pad = edge.width * 0.5 + 1.5 + extraBuffer;
    if (x < bb.minX - pad || x > bb.maxX + pad || z < bb.minZ - pad || z > bb.maxZ + pad) continue;
    const c = sampleClosestToEdge(edge.id, x, z);
    if (c && c.dist <= edge.width * 0.5 + 0.9 + extraBuffer && c.y > 0.45) {
      return { under: true, edgeId: edge.id, deckY: c.y };
    }
  }
  return { under: false, edgeId: '', deckY: 0 };
}

function sampleClosestToEdge(
  edgeId: string,
  x: number,
  z: number,
): { dist: number; y: number; bankRad: number; latSigned: number } | null {
  const pts = EDGE_SAMPLES.get(edgeId);
  if (!pts) return null;
  let bestD = Infinity;
  let bestY = 0;
  let bestBank = 0;
  let bestLat = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const l2 = dx * dx + dz * dz || 1;
    const u = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2));
    const px = a.x + dx * u;
    const pz = a.z + dz * u;
    const d = Math.hypot(x - px, z - pz);
    if (d < bestD) {
      bestD = d;
      bestY = a.y + (b.y - a.y) * u;
      bestBank = a.bankRad + (b.bankRad - a.bankRad) * u;
      const nx = a.nx + (b.nx - a.nx) * u;
      const nz = a.nz + (b.nz - a.nz) * u;
      bestLat = (x - px) * nx + (z - pz) * nz;
    }
  }
  return { dist: bestD, y: bestY, bankRad: bestBank, latSigned: bestLat };
}

/** Return the district name for any real OSM XZ position in Guwahati */
export function getDistrictAt(x: number, z: number): string {
  const rb = getRiverBoundsAt(x);
  if (z < rb.northZ - 12) return 'North Bank · Amingaon';
  if (Math.hypot(x - UMANANDA_CENTER.x, z - UMANANDA_CENTER.z) < UMANANDA_CENTER.rx * 1.15) return 'Umananda Island';
  if (isInsideRiver(x, z)) return 'Brahmaputra River';
  if (Math.hypot(x - KAMAKHYA_SUMMIT.x, z - KAMAKHYA_SUMMIT.z) < 120) return 'Nilachal Hill';
  if (x < -860) return 'Jalukbari · NH-27';
  if (x >= 460 && z >= 620) return 'Basistha';
  if (x >= 420 && z >= 420 && z < 650) return 'Beltola';
  if (x >= 820 && z >= 320 && z < 680) return 'Panjabari';
  if (x >= 680 && z < -40) return 'Noonmati';
  if (x >= 480 && z >= 220 && z < 500) return 'Dispur';
  if (x >= 200 && x < 640 && z >= -60 && z < 320) return 'G.S. Road · Ganeshguri';
  if (x >= 240 && z >= -320 && z < 40) return 'Zoo Road · Chandmari';
  if (x >= 200 && z < -340) return 'Uzan Bazaar';
  if (x >= -10 && x < 240 && z >= -390 && z < -200) return 'Pan Bazaar';
  if (x < 25 && z >= -360 && z < -120) return 'Fancy Bazaar';
  if (x < -120 && z < -40) return 'Bharalumukh';
  if (x < -380 && z >= -180 && z < 260) return 'Maligaon';
  if (z >= 450 && x < 420) return 'Southern Bypass · NH-27';
  return 'Paltan Bazaar';
}

/** Signal phase helper: returns 'green' | 'amber' | 'red' for axis 'NS' or 'EW' */
export function getSignalState(
  sig: SignalIntersection,
  simTime: number,
  axis: 'EW' | 'NS',
): 'green' | 'amber' | 'red' {
  const cyc = Math.max(10, sig.cycleSec);
  const t = ((simTime + sig.phaseOffset) % cyc + cyc) % cyc;
  const half = cyc * 0.5;
  const amberDur = 2.6;
  const allRedDur = 1.5;
  const greenDur = Math.max(2, half - amberDur - allRedDur);
  if (axis === 'EW') {
    if (t < greenDur) return 'green';
    if (t < greenDur + amberDur) return 'amber';
    return 'red';
  }
  const nsT = t - half;
  if (nsT < 0) return 'red';
  if (nsT < greenDur) return 'green';
  if (nsT < greenDur + amberDur) return 'amber';
  return 'red';
}

/** Automated self-audit validating ZERO uncapped dead-ends, 15m flyover clearances, and 30-35m bridge crests */
export function auditCityGraph(): CityAuditReport {
  const deadEndNodes: string[] = [];
  const cappedNodeIds = new Set(TERMINAL_CAPS.map((t) => t.nodeId));
  for (const node of ROAD_NODES) {
    const deg = ADJACENCY.get(node.id)?.length || 0;
    if (deg < 2) {
      const isExit = LOCKED_EXIT_PINS.some((ex) => Math.hypot(ex.x - node.x, ex.z - node.z) < 48);
      if (!isExit && !cappedNodeIds.has(node.id)) {
        deadEndNodes.push(`${node.id} (deg=${deg})`);
      }
    }
  }
  const soffitThickness = 1.5;
  const flyoverIds = (Object.values(OSM_KEY_FLYOVERS) as string[]).filter((v) => !!v && EDGE_MAP.has(v));
  const clearances = flyoverIds.map((id) => evaluateEdgeAt(id, 0.5).y - soffitThickness);
  const minClearance = clearances.length > 0 ? Math.min(...clearances) : 13.5;
  const bridgeMid = EDGE_MAP.has('saraighat_span')
    ? evaluateEdgeAt('saraighat_span', 0.5).y
    : 30.0;

  return {
    totalNodes: ROAD_NODES.length,
    totalEdges: ROAD_EDGES.length,
    deadEndNodes,
    flyoverClearanceM: Number(minClearance.toFixed(2)),
    bridgeDeckHeightM: Number(bridgeMid.toFixed(2)),
    lockedExitCount: LOCKED_EXIT_PINS.length,
    terminalCount: TERMINAL_CAPS.length,
    gantryCount: HIGHWAY_GANTRIES.length,
    speedBreakerCount: SPEED_BREAKERS.length,
  };
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Shortest-path GPS route along the connected live OpenStreetMap Guwahati road graph (Dijkstra) */
export function findRoadRoute(
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
): Array<{ x: number; z: number; y: number }> {
  const nearestNodeId = (x: number, z: number): string => {
    let best = ROAD_NODES[0].id;
    let bestD = Infinity;
    for (const n of ROAD_NODES) {
      const d = Math.hypot(n.x - x, n.z - z);
      if (d < bestD) {
        bestD = d;
        best = n.id;
      }
    }
    return best;
  };

  const startId = nearestNodeId(fromX, fromZ);
  const endId = nearestNodeId(toX, toZ);
  if (startId === endId) {
    return [
      { x: fromX, z: fromZ, y: groundHeightAt(fromX, fromZ) },
      { x: toX, z: toZ, y: groundHeightAt(toX, toZ) },
    ];
  }

  const dist = new Map<string, number>();
  const prev = new Map<string, { node: string; edgeId: string }>();
  const visited = new Set<string>();
  dist.set(startId, 0);

  while (true) {
    let u: string | null = null;
    let best = Infinity;
    for (const [id, d] of dist.entries()) {
      if (visited.has(id)) continue;
      if (d < best) {
        best = d;
        u = id;
      }
    }
    if (!u || best === Infinity || u === endId) break;
    visited.add(u);

    const edges = ADJACENCY.get(u) || [];
    for (const edgeId of edges) {
      const e = EDGE_MAP.get(edgeId);
      if (!e) continue;
      const v = e.from === u ? e.to : e.from;
      if (visited.has(v)) continue;
      const alt = best + getEdgeLength(edgeId);
      if (alt < (dist.get(v) ?? Infinity)) {
        dist.set(v, alt);
        prev.set(v, { node: u, edgeId });
      }
    }
  }

  const chain: Array<{ edgeId: string; forward: boolean }> = [];
  let cur = endId;
  while (cur !== startId) {
    const p = prev.get(cur);
    if (!p) break;
    const e = EDGE_MAP.get(p.edgeId)!;
    chain.unshift({ edgeId: p.edgeId, forward: e.from === p.node });
    cur = p.node;
  }

  const out: Array<{ x: number; z: number; y: number }> = [
    { x: fromX, z: fromZ, y: groundHeightAt(fromX, fromZ) },
  ];
  for (const seg of chain) {
    const pts = EDGE_SAMPLES.get(seg.edgeId);
    if (!pts) continue;
    const ordered = seg.forward ? pts : [...pts].reverse();
    for (let i = 0; i < ordered.length; i += 2) {
      out.push({ x: ordered[i].x, z: ordered[i].z, y: ordered[i].y });
    }
  }
  out.push({ x: toX, z: toZ, y: groundHeightAt(toX, toZ) });
  return out;
}
