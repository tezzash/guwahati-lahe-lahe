// Multi-Scale Calculation-Driven Guwahati Road Graph, River Ribbon & Locked Exits
// Built directly from live OpenStreetMap (ODbL) geometry via mapProjectionEngine.ts
// Features: Radial core-zoom warp, crossing splitting, <18m cluster welding, twin corridor merging,
// curvature-safe spline smoothing, 15m flyovers (<=11.5% grade), 30-35m river bridges, zero dead-ends.

import {
  buildRadialWarpLUT,
  computeHeroZones,
  computeLockedExitBarriers,
  computeRoadDimensions,
  DEFAULT_PROJECTION_CONFIG,
  projectGpsToWorld,
  solveElevatedFeature,
} from './mapProjectionEngine';
import {
  OSM_BACKBONE_WAYS,
  OSM_BRIDGES,
  OSM_FLYOVERS,
  OSM_LOCKED_EXITS,
  OSM_RIVER_STATIONS,
} from './osmCalcInput';
import type { RoadEdge, RoadNode } from './cityGraph';
import type { TerminalCap, TerminalCapKind } from './types';

const cfg = DEFAULT_PROJECTION_CONFIG;
const lut = buildRadialWarpLUT(cfg);

// 1. Anchors for districts, terrain hills, Umananda Island & Dighalipukhuri tank
const rawHeroes = computeHeroZones(lut, cfg);
export const OSM_LANDMARKS: Record<string, { x: number; z: number; cx?: number; cz?: number; hw?: number; hd?: number }> = {};
for (const h of rawHeroes) {
  if (h.id === 'dighalipukhuri') {
    OSM_LANDMARKS[h.id] = {
      x: h.worldX,
      z: h.worldZ,
      cx: h.worldX,
      cz: h.worldZ,
      hw: Math.round(h.worldWidthM * 0.5),
      hd: Math.round(h.worldDepthM * 0.5),
    };
  } else {
    OSM_LANDMARKS[h.id] = {
      x: h.worldX,
      z: h.worldZ,
    };
  }
}

const pPan = projectGpsToWorld(26.1886, 91.7445, lut);
const pPaltan = projectGpsToWorld(26.1816, 91.7506, lut);
const pFancy = projectGpsToWorld(26.1846, 91.7377, lut);
const pUzan = projectGpsToWorld(26.1924, 91.7555, lut);
const pUmananda = projectGpsToWorld(26.1966, 91.7449, lut);
const pKamakhya = projectGpsToWorld(26.1664, 91.7055, lut);

OSM_LANDMARKS['panBazaar'] = OSM_LANDMARKS['pan_bazaar_core'] || pPan;
OSM_LANDMARKS['paltan'] = OSM_LANDMARKS['paltan_station'] || pPaltan;
OSM_LANDMARKS['fancy'] = OSM_LANDMARKS['fancy_bazaar'] || pFancy;
OSM_LANDMARKS['uzan'] = pUzan;
OSM_LANDMARKS['umananda'] = OSM_LANDMARKS['umananda'] || pUmananda;
OSM_LANDMARKS['kamakhya'] = OSM_LANDMARKS['kamakhya'] || pKamakhya;
OSM_LANDMARKS['guCampus'] = OSM_LANDMARKS['gauhati_university'] || projectGpsToWorld(26.1536, 91.6626, lut);
OSM_LANDMARKS['dispur'] = OSM_LANDMARKS['dispur_secretariat'] || projectGpsToWorld(26.1408, 91.7902, lut);
OSM_LANDMARKS['beltola'] = OSM_LANDMARKS['beltola_bazaar'] || projectGpsToWorld(26.1255, 91.7985, lut);
OSM_LANDMARKS['noonmati'] = OSM_LANDMARKS['noonmati_refinery'] || projectGpsToWorld(26.1835, 91.8124, lut);
OSM_LANDMARKS['basistha'] = OSM_LANDMARKS['basistha_temple'] || projectGpsToWorld(26.1066, 91.7977, lut);
OSM_LANDMARKS['kalakshetra'] = OSM_LANDMARKS['kalakshetra'] || projectGpsToWorld(26.1301, 91.8226, lut);
OSM_LANDMARKS['maligaon'] = projectGpsToWorld(26.1607, 91.7062, lut);
OSM_LANDMARKS['ganeshguri'] = projectGpsToWorld(26.1512, 91.7847, lut);
OSM_LANDMARKS['sixmile'] = projectGpsToWorld(26.1316, 91.8079, lut);
OSM_LANDMARKS['isbtLokhra'] = projectGpsToWorld(26.1132, 91.741, lut);

// 2. Spatial Vertex Welding & Main-Corridor Road Graph Construction
const WELD_RADIUS = 8.5;
const CELL_SIZE = 9.0;
const nodeBuckets = new Map<string, number[]>();
let osmNodesList: RoadNode[] = [];
let osmEdgesList: RoadEdge[] = [];
const seenPairKeys = new Set<string>();

function cellKey(cx: number, cz: number): string {
  return `${cx}_${cz}`;
}

function classifyDistrictSimple(x: number, z: number): string {
  if (x < -860) return 'Gauhati University';
  if (x >= 460 && z >= 620) return 'Basistha';
  if (x >= 420 && z >= 420 && z < 650) return 'Beltola';
  if (x >= 820 && z >= 320) return 'Kalakshetra';
  if (x >= 680 && z < -40) return 'Noonmati';
  if (x >= 460 && z >= 220 && z < 500) return 'Dispur';
  if (x >= 200 && x < 640 && z >= -60 && z < 320) return 'G.S. Road';
  if (x >= 220 && z < 40) return 'Zoo Road · Uzan';
  if (x < -380 && z >= -180 && z < 260) return 'Maligaon';
  if (z < -260 && x < 180) return 'North Bank';
  if (x < 0 && z >= -360 && z < -100) return 'Fancy Bazaar';
  if (x >= -10 && x < 240 && z < -160) return 'Pan Bazaar';
  return 'Paltan Bazaar';
}

function getOrCreateWeldedNode(
  x: number,
  z: number,
  type: RoadNode['type'] = 'junction',
  allowWeld = true,
  weldDist = WELD_RADIUS,
): string {
  if (allowWeld) {
    const cx = Math.floor(x / CELL_SIZE);
    const cz = Math.floor(z / CELL_SIZE);
    let bestIdx = -1;
    let bestD = weldDist;
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        const list = nodeBuckets.get(cellKey(cx + dx, cz + dz));
        if (!list) continue;
        for (const idx of list) {
          const n = osmNodesList[idx];
          if (!n || n.type === 'approach') continue;
          const d = Math.hypot(n.x - x, n.z - z);
          if (d < bestD) {
            bestD = d;
            bestIdx = idx;
          }
        }
      }
    }
    if (bestIdx >= 0) {
      return osmNodesList[bestIdx].id;
    }
  }

  const idx = osmNodesList.length;
  const id = `n_${idx}`;
  const rx = Math.round(x * 10) / 10;
  const rz = Math.round(z * 10) / 10;
  osmNodesList.push({
    id,
    x: rx,
    z: rz,
    y: 0,
    type,
    district: classifyDistrictSimple(rx, rz),
  });
  const cx = Math.floor(rx / CELL_SIZE);
  const cz = Math.floor(rz / CELL_SIZE);
  const k = cellKey(cx, cz);
  let bucket = nodeBuckets.get(k);
  if (!bucket) {
    bucket = [];
    nodeBuckets.set(k, bucket);
  }
  bucket.push(idx);
  return id;
}

const groundRoadVerts: Array<{ x: number; z: number }> = [];
let edgeCounter = 0;
const priorityRank: Record<string, number> = { trunk: 3, primary: 2, secondary: 1 };

// Keep Guwahati's core highway & arterial road spine (trunk, primary, secondary)
const groundWays = OSM_BACKBONE_WAYS.filter(
  (w) => w.c === 'trunk' || w.c === 'primary' || w.c === 'secondary',
).sort((a, b) => (priorityRank[b.c] || 0) - (priorityRank[a.c] || 0));

for (const way of groundWays) {
  if (way.p.length < 2) continue;
  const roadClass = way.c === 'trunk' ? 'trunk' : way.c === 'primary' ? 'primary' : 'secondary';
  const dim = computeRoadDimensions(roadClass, false, cfg);
  const surface: RoadEdge['surface'] = way.c === 'trunk' ? 'divided' : 'arterial';

  const rawProjected = way.p.map(([lat, lon]) => projectGpsToWorld(lat, lon, lut));
  const projected: Array<{ x: number; z: number }> = [rawProjected[0]];
  for (let i = 1; i < rawProjected.length; i++) {
    const prev = projected[projected.length - 1];
    const cur = rawProjected[i];
    if (Math.hypot(cur.x - prev.x, cur.z - prev.z) >= 4.0 || i === rawProjected.length - 1) {
      projected.push(cur);
    }
  }
  if (projected.length < 2) continue;
  for (const pt of projected) groundRoadVerts.push(pt);

  let segStartNodeId = getOrCreateWeldedNode(projected[0].x, projected[0].z, 'junction', true, WELD_RADIUS);
  let midPts: Array<{ x: number; z: number; y: number }> = [];

  for (let i = 1; i < projected.length; i++) {
    const pt = projected[i];
    const isLast = i === projected.length - 1;
    const cx = Math.floor(pt.x / CELL_SIZE);
    const cz = Math.floor(pt.z / CELL_SIZE);
    let existingId: string | null = null;
    let bestD = WELD_RADIUS;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const list = nodeBuckets.get(cellKey(cx + dx, cz + dz));
        if (!list) continue;
        for (const nIdx of list) {
          const n = osmNodesList[nIdx];
          if (!n || n.id === segStartNodeId) continue;
          const d = Math.hypot(n.x - pt.x, n.z - pt.z);
          if (d < bestD) {
            bestD = d;
            existingId = n.id;
          }
        }
      }
    }

    if (existingId || isLast) {
      const endNodeId = existingId || getOrCreateWeldedNode(pt.x, pt.z, 'junction', true, WELD_RADIUS);
      if (endNodeId !== segStartNodeId) {
        const aId = segStartNodeId < endNodeId ? segStartNodeId : endNodeId;
        const bId = segStartNodeId < endNodeId ? endNodeId : segStartNodeId;
        const midRef = midPts.length > 0 ? midPts[Math.floor(midPts.length / 2)] : pt;
        const pairKey = `${aId}|${bId}|${Math.round(midRef.x / 24)}_${Math.round(midRef.z / 24)}`;
        if (!seenPairKeys.has(pairKey)) {
          seenPairKeys.add(pairKey);
          osmEdgesList.push({
            id: `e_${edgeCounter++}`,
            name:
              way.c === 'trunk'
                ? 'NH-27 Divided Highway'
                : way.c === 'primary'
                  ? 'Guwahati Arterial Road'
                  : 'Guwahati Collector Road',
            from: segStartNodeId,
            to: endNodeId,
            width: dim.carriageWidthM,
            lanes: dim.lanes,
            sidewalkWidth: dim.sidewalkWidthM,
            surface,
            speedLimit: dim.speedLimitKmh,
            elevated: false,
            midPoints: midPts.length > 0 ? midPts : undefined,
          });
        }
      }
      segStartNodeId = endNodeId;
      midPts = [];
    } else {
      midPts.push({ x: Math.round(pt.x * 10) / 10, z: Math.round(pt.z * 10) / 10, y: 0 });
    }
  }
}

// Helper: node lookup and edge vertex assembly
function nodeLookup(nodes: RoadNode[]): Map<string, RoadNode> {
  return new Map(nodes.map((n) => [n.id, n]));
}

function findNearestNodeIdIn(
  nodes: RoadNode[],
  x: number,
  z: number,
  excludeIds: Set<string>,
  maxDist: number,
): string | null {
  let best: string | null = null;
  let bestD = maxDist;
  for (const n of nodes) {
    if (excludeIds.has(n.id) || n.type === 'approach') continue;
    const d = Math.hypot(n.x - x, n.z - z);
    if (d < bestD) {
      bestD = d;
      best = n.id;
    }
  }
  return best;
}

function getEdgeVertsFromMap(e: RoadEdge, nMap: Map<string, RoadNode>): Array<{ x: number; z: number; y: number }> | null {
  const nA = nMap.get(e.from);
  const nB = nMap.get(e.to);
  if (!nA || !nB) return null;
  return [
    { x: nA.x, z: nA.z, y: nA.y },
    ...(e.midPoints || []),
    { x: nB.x, z: nB.z, y: nB.y },
  ];
}

function approxEdgeLenFromMap(e: RoadEdge, nMap: Map<string, RoadNode>): number {
  const pts = getEdgeVertsFromMap(e, nMap);
  if (!pts) return 0;
  let len = 0;
  for (let i = 1; i < pts.length; i++) {
    len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
  }
  return len;
}

/** Splits an edge cleanly at segment si / projected point (px, pz), trimming degenerate <3.5m midPoints adjacent to splitNode. */
function splitEdgeAtVertex(
  edges: RoadEdge[],
  edgeIdx: number,
  verts: Array<{ x: number; z: number; y: number }>,
  segIdx: number,
  splitNodeId: string,
  sx: number,
  sz: number,
): void {
  const edge = edges[edgeIdx];
  const cleanTrim = (arr: Array<{ x: number; z: number; y: number }>, nearStart: { x: number; z: number }, nearEnd: { x: number; z: number }) =>
    arr.filter(
      (p) =>
        Math.hypot(p.x - nearStart.x, p.z - nearStart.z) > 4.5 &&
        Math.hypot(p.x - nearEnd.x, p.z - nearEnd.z) > 4.5,
    );

  const startPt = verts[0];
  const endPt = verts[verts.length - 1];
  const splitPt = { x: sx, z: sz };
  const rawMidA = verts.slice(1, segIdx + 1);
  const rawMidB = verts.slice(segIdx + 1, verts.length - 1);
  const midA = cleanTrim(rawMidA, startPt, splitPt);
  const midB = cleanTrim(rawMidB, splitPt, endPt);

  const repl: RoadEdge[] = [];
  if (edge.from !== splitNodeId) {
    repl.push({
      ...edge,
      id: `${edge.id}_a_${edgeCounter++}`,
      to: splitNodeId,
      midPoints: midA.length > 0 ? midA : undefined,
    });
  }
  if (splitNodeId !== edge.to) {
    repl.push({
      ...edge,
      id: `${edge.id}_b_${edgeCounter++}`,
      from: splitNodeId,
      midPoints: midB.length > 0 ? midB : undefined,
    });
  }
  edges.splice(edgeIdx, 1, ...repl);
}

/** Finds closest ground edge within maxDist, splits it cleanly at the projected intersection, and returns the split node ID. */
function splitClosestGroundEdgeAt(
  x: number,
  z: number,
  maxDist: number,
  excludeNodeIds: Set<string>,
  prefDir?: { dx: number; dz: number },
): string | null {
  const nMap = nodeLookup(osmNodesList);
  let bestScore = Infinity;
  let bestEdgeIdx = -1;
  let bestSegIdx = -1;
  let bestPx = x;
  let bestPz = z;
  let bestDist = maxDist;

  for (let ei = 0; ei < osmEdgesList.length; ei++) {
    const e = osmEdgesList[ei];
    if (e.elevated) continue;
    if (excludeNodeIds.has(e.from) || excludeNodeIds.has(e.to)) continue;
    const verts = getEdgeVertsFromMap(e, nMap);
    if (!verts) continue;
    for (let si = 0; si < verts.length - 1; si++) {
      const a = verts[si];
      const b = verts[si + 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len2 = dx * dx + dz * dz || 1;
      const u = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / len2));
      const px = a.x + dx * u;
      const pz = a.z + dz * u;
      const d = Math.hypot(x - px, z - pz);
      if (d > maxDist) continue;
      let score = d;
      if (prefDir) {
        const sLen = Math.sqrt(len2) || 1;
        const align = Math.abs((dx / sLen) * prefDir.dx + (dz / sLen) * prefDir.dz);
        score = d - align * 6.5;
      }
      if (score < bestScore) {
        bestScore = score;
        bestDist = d;
        bestEdgeIdx = ei;
        bestSegIdx = si;
        bestPx = px;
        bestPz = pz;
      }
    }
  }

  if (bestEdgeIdx < 0 || bestDist > maxDist) return null;
  const edge = osmEdgesList[bestEdgeIdx];
  const verts = getEdgeVertsFromMap(edge, nMap)!;
  const nFrom = nMap.get(edge.from)!;
  const nTo = nMap.get(edge.to)!;

  if (Math.hypot(bestPx - nFrom.x, bestPz - nFrom.z) < 8.0) return nFrom.id;
  if (Math.hypot(bestPx - nTo.x, bestPz - nTo.z) < 8.0) return nTo.id;

  const splitNodeId = getOrCreateWeldedNode(bestPx, bestPz, 'junction', true, 6.0);
  if (splitNodeId === edge.from || splitNodeId === edge.to) return splitNodeId;
  const sn = osmNodesList.find((n) => n.id === splitNodeId)!;
  splitEdgeAtVertex(osmEdgesList, bestEdgeIdx, verts, bestSegIdx, splitNodeId, sn.x, sn.z);
  return splitNodeId;
}

// 3a. Stitch short dead-end stubs onto nearby junctions
const degCount = new Map<string, number>();
for (const e of osmEdgesList) {
  degCount.set(e.from, (degCount.get(e.from) || 0) + 1);
  degCount.set(e.to, (degCount.get(e.to) || 0) + 1);
}
for (const n of [...osmNodesList]) {
  if ((degCount.get(n.id) || 0) <= 1) {
    const exclude = new Set<string>([n.id]);
    for (const e of osmEdgesList) {
      if (e.from === n.id) exclude.add(e.to);
      if (e.to === n.id) exclude.add(e.from);
    }
    let targetId = findNearestNodeIdIn(osmNodesList, n.x, n.z, exclude, 26);
    if (!targetId) {
      targetId = splitClosestGroundEdgeAt(n.x, n.z, 26, exclude);
    }
    if (targetId && targetId !== n.id) {
      const aId = n.id < targetId ? n.id : targetId;
      const bId = n.id < targetId ? targetId : n.id;
      const pk = `${aId}|${bId}|stitch`;
      if (!seenPairKeys.has(pk)) {
        seenPairKeys.add(pk);
        osmEdgesList.push({
          id: `e_${edgeCounter++}`,
          name: 'Junction Connector',
          from: n.id,
          to: targetId,
          width: 9.2,
          lanes: 2,
          sidewalkWidth: 1.7,
          surface: 'arterial',
          speedLimit: 40,
          elevated: false,
        });
        degCount.set(n.id, (degCount.get(n.id) || 0) + 1);
        degCount.set(targetId, (degCount.get(targetId) || 0) + 1);
      }
    }
  }
}

// 3b. Split ALL unshared at-grade ground crossings into true welded junction nodes
function splitGroundCrossings(nodes: RoadNode[], edges: RoadEdge[], maxPasses = 4): void {
  const segCross = (
    ax: number, az: number, bx: number, bz: number,
    cx: number, cz: number, dx: number, dz: number,
  ): { x: number; z: number; s: number; t: number } | null => {
    const rX = bx - ax;
    const rZ = bz - az;
    const sX = dx - cx;
    const sZ = dz - cz;
    const denom = rX * sZ - rZ * sX;
    if (Math.abs(denom) < 1e-4) return null;
    const qpx = cx - ax;
    const qpz = cz - az;
    const s = (qpx * sZ - qpz * sX) / denom;
    const t = (qpx * rZ - qpz * rX) / denom;
    if (s <= 0.02 || s >= 0.98 || t <= 0.02 || t >= 0.98) return null;
    return { x: ax + s * rX, z: az + s * rZ, s, t };
  };

  for (let pass = 0; pass < maxPasses; pass++) {
    let splitPerformed = false;
    const nMap = nodeLookup(nodes);
    const groundIdx: number[] = [];
    const bboxes: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }> = [];
    const vertsCache: Array<Array<{ x: number; z: number; y: number }>> = [];

    for (let i = 0; i < edges.length; i++) {
      const e = edges[i];
      if (e.elevated) continue;
      const verts = getEdgeVertsFromMap(e, nMap);
      if (!verts || verts.length < 2) continue;
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const v of verts) {
        if (v.x < minX) minX = v.x;
        if (v.x > maxX) maxX = v.x;
        if (v.z < minZ) minZ = v.z;
        if (v.z > maxZ) maxZ = v.z;
      }
      groundIdx.push(i);
      bboxes.push({ minX: minX - 2, maxX: maxX + 2, minZ: minZ - 2, maxZ: maxZ + 2 });
      vertsCache.push(verts);
    }

    let hitFound = false;
    for (let a = 0; a < groundIdx.length && !hitFound; a++) {
      const ea = edges[groundIdx[a]];
      const ba = bboxes[a];
      const va = vertsCache[a];
      for (let b = a + 1; b < groundIdx.length && !hitFound; b++) {
        const eb = edges[groundIdx[b]];
        const bb = bboxes[b];
        if (ba.maxX < bb.minX || ba.minX > bb.maxX || ba.maxZ < bb.minZ || ba.minZ > bb.maxZ) continue;
        if (ea.from === eb.from || ea.from === eb.to || ea.to === eb.from || ea.to === eb.to) continue;
        const vb = vertsCache[b];

        for (let si = 0; si < va.length - 1 && !hitFound; si++) {
          for (let sj = 0; sj < vb.length - 1 && !hitFound; sj++) {
            const inter = segCross(
              va[si].x, va[si].z, va[si + 1].x, va[si + 1].z,
              vb[sj].x, vb[sj].z, vb[sj + 1].x, vb[sj + 1].z,
            );
            if (!inter) continue;

            // Choose an existing nearby ground node if within 9m, otherwise create crossing junction node
            let splitId: string | null = null;
            let bestND = 9.0;
            for (const cand of nodes) {
              if (cand.type === 'approach') continue;
              const d = Math.hypot(cand.x - inter.x, cand.z - inter.z);
              if (d < bestND) {
                bestND = d;
                splitId = cand.id;
              }
            }
            if (!splitId) {
              const rx = Math.round(inter.x * 10) / 10;
              const rz = Math.round(inter.z * 10) / 10;
              splitId = `nx_${nodes.length}_${edgeCounter}`;
              nodes.push({
                id: splitId,
                x: rx,
                z: rz,
                y: 0,
                type: 'junction',
                district: classifyDistrictSimple(rx, rz),
              });
            }
            const sn = nodes.find((nn) => nn.id === splitId)!;
            // Split both edges cleanly (high index first so lower index stays valid)
            const idxA = groundIdx[a];
            const idxB = groundIdx[b];
            if (idxB > idxA) {
              splitEdgeAtVertex(edges, idxB, vb, sj, splitId, sn.x, sn.z);
              splitEdgeAtVertex(edges, idxA, va, si, splitId, sn.x, sn.z);
            } else {
              splitEdgeAtVertex(edges, idxA, va, si, splitId, sn.x, sn.z);
              splitEdgeAtVertex(edges, idxB, vb, sj, splitId, sn.x, sn.z);
            }
            splitPerformed = true;
            hitFound = true;
          }
        }
      }
    }
    if (!splitPerformed) break;
  }
}

splitGroundCrossings(osmNodesList, osmEdgesList, 40);

// 4. River Profile: Project real North & South banks with road-safe shore clearance (>=12m)
const rawRiverStations = OSM_RIVER_STATIONS.map((st) => {
  const nPt = projectGpsToWorld(st.northLat, st.lon, lut);
  const sPt = projectGpsToWorld(st.southLat, st.lon, lut);
  const x = Math.round(((nPt.x + sPt.x) * 0.5) * 10) / 10;
  let northZ = nPt.z;
  let southZ = sPt.z;
  const midZ = (northZ + southZ) * 0.5;

  for (const rv of groundRoadVerts) {
    if (Math.abs(rv.x - x) > 115) continue;
    if (rv.z > midZ && rv.z < southZ + 12) {
      southZ = Math.min(southZ, rv.z - 12);
    } else if (rv.z <= midZ && rv.z > northZ - 12) {
      northZ = Math.max(northZ, rv.z + 12);
    }
  }

  if (Math.abs(x - pUmananda.x) < 160) {
    northZ = Math.min(northZ, pUmananda.z - 125);
    southZ = Math.max(southZ, pUmananda.z + 120);
  }

  if (southZ - northZ < 165) {
    const c = (northZ + southZ) * 0.5;
    northZ = c - 82.5;
    southZ = c + 82.5;
  }

  return [x, Math.round(northZ * 10) / 10, Math.round(southZ * 10) / 10] as const;
}).sort((a, b) => a[0] - b[0]);

for (let i = 0; i < rawRiverStations.length; i++) {
  const [sx, snz, ssz] = rawRiverStations[i];
  const prevX = i > 0 ? rawRiverStations[i - 1][0] : sx - 120;
  const nextX = i < rawRiverStations.length - 1 ? rawRiverStations[i + 1][0] : sx + 120;
  let nz = snz;
  let sz = ssz;
  const midZ = (nz + sz) * 0.5;
  for (const rv of groundRoadVerts) {
    if (rv.x < prevX || rv.x > nextX) continue;
    if (rv.z > midZ && rv.z < sz + 12) sz = Math.min(sz, rv.z - 12);
    else if (rv.z <= midZ && rv.z > nz - 12) nz = Math.max(nz, rv.z + 12);
  }
  if (sz - nz < 155) {
    const c = (nz + sz) * 0.5;
    nz = c - 77.5;
    sz = c + 77.5;
  }
  rawRiverStations[i] = [sx, Math.round(nz * 10) / 10, Math.round(sz * 10) / 10];
}

export const OSM_RIVER_PROFILE = rawRiverStations;

/** Smooth C1 parabolic-ease-in -> steady highway grade -> parabolic-ease-out ramp curve (max slope = 1.282 * H / L). */
function easeRamp(u: number): number {
  const t = Math.max(0, Math.min(1, u));
  const e = 0.22;
  if (t < e) return (t * t) / (2 * e * (1 - e));
  if (t > 1 - e) {
    const r = 1 - t;
    return 1 - (r * r) / (2 * e * (1 - e));
  }
  return (t - 0.5 * e) / (1 - e);
}

/** Connects an elevated bridge or flyover end tangentially onto the ground network. */
function connectElevatedEndpoint(
  x: number,
  z: number,
  dirX: number,
  dirZ: number,
  excludeIds: Set<string>,
  nodeSnapDist: number,
  edgeSplitDist: number,
): string {
  const splitHit = splitClosestGroundEdgeAt(x, z, edgeSplitDist, excludeIds, { dx: dirX, dz: dirZ });
  if (splitHit && !excludeIds.has(splitHit)) return splitHit;
  const nearNode = findNearestNodeIdIn(osmNodesList, x, z, excludeIds, nodeSnapDist);
  if (nearNode) return nearNode;
  const wideSplit = splitClosestGroundEdgeAt(x, z, 180, excludeIds, { dx: dirX, dz: dirZ });
  if (wideSplit && !excludeIds.has(wideSplit)) return wideSplit;
  const wideNode = findNearestNodeIdIn(osmNodesList, x, z, excludeIds, 200);
  if (wideNode) return wideNode;
  return getOrCreateWeldedNode(x, z, 'approach', false);
}

// 5. Elevated Brahmaputra Bridges (30m, 32m, and KBV Setu capped cleanly at 35.0m crest!)
for (const b of OSM_BRIDGES) {
  if (b.pts.length < 2) continue;
  const projectedPts = b.pts.map(([lat, lon]) => projectGpsToWorld(lat, lon, lut));
  let pA = { ...projectedPts[0] };
  let pB = { ...projectedPts[projectedPts.length - 1] };
  const straightLen = Math.hypot(pB.x - pA.x, pB.z - pA.z);
  const peakCrestY = b.name.includes('New') ? 32.0 : b.name.includes('Kumar') ? 35.0 : 30.0;
  const baseDeckY = peakCrestY - 1.5;
  const s = solveElevatedFeature(b.name, 'bridge', b.realLengthM, straightLen, b.centerLat, b.centerLon, lut, cfg, baseDeckY);

  const aNext = projectedPts[1];
  const aLen = Math.hypot(aNext.x - pA.x, aNext.z - pA.z) || 1;
  const aDirX = (aNext.x - pA.x) / aLen;
  const aDirZ = (aNext.z - pA.z) / aLen;

  const bPrev = projectedPts[projectedPts.length - 2];
  const bLen = Math.hypot(pB.x - bPrev.x, pB.z - bPrev.z) || 1;
  const bDirX = (pB.x - bPrev.x) / bLen;
  const bDirZ = (pB.z - bPrev.z) / bLen;

  if (s.extensionPerEndM > 0) {
    const ext = Math.min(265, s.extensionPerEndM);
    pA = { x: pA.x - aDirX * ext, z: pA.z - aDirZ * ext };
    pB = { x: pB.x + bDirX * ext, z: pB.z + bDirZ * ext };
  }

  const fromId = connectElevatedEndpoint(pA.x, pA.z, aDirX, aDirZ, new Set(), 240, 95);
  const toId = connectElevatedEndpoint(pB.x, pB.z, bDirX, bDirZ, new Set([fromId]), 240, 95);
  const nFrom = osmNodesList.find((n) => n.id === fromId)!;
  const nTo = osmNodesList.find((n) => n.id === toId)!;

  const edgeId = b.name.includes('New')
    ? 'new_saraighat_span'
    : b.name.includes('Kumar')
      ? 'kbv_setu_span'
      : 'saraighat_span';

  const dim = computeRoadDimensions('bridge', false, cfg);
  const spanDx = nTo.x - nFrom.x;
  const spanDz = nTo.z - nFrom.z;
  const spanLen = Math.hypot(spanDx, spanDz) || 1;
  const spanUx = spanDx / spanLen;
  const spanUz = spanDz / spanLen;
  const monoPts = projectedPts.filter((mp) => {
    const proj = (mp.x - nFrom.x) * spanUx + (mp.z - nFrom.z) * spanUz;
    return proj > 28 && proj < spanLen - 28;
  });

  const fullPts = [
    { x: nFrom.x, z: nFrom.z },
    ...monoPts,
    { x: nTo.x, z: nTo.z },
  ];
  const cumD: number[] = [0];
  for (let i = 1; i < fullPts.length; i++) {
    cumD.push(cumD[i - 1] + Math.hypot(fullPts[i].x - fullPts[i - 1].x, fullPts[i].z - fullPts[i - 1].z));
  }
  const totalD = Math.max(1, cumD[cumD.length - 1]);
  const steps = Math.max(24, Math.round(totalD / 20));
  const midPoints: Array<{ x: number; z: number; y: number }> = [];
  const rampFrac = 0.36;

  for (let j = 1; j < steps; j++) {
    const t = j / steps;
    const targetD = t * totalD;
    let segIdx = 0;
    while (segIdx < cumD.length - 2 && cumD[segIdx + 1] < targetD) segIdx++;
    const segSpan = Math.max(0.001, cumD[segIdx + 1] - cumD[segIdx]);
    const localU = Math.max(0, Math.min(1, (targetD - cumD[segIdx]) / segSpan));
    const wx = fullPts[segIdx].x + (fullPts[segIdx + 1].x - fullPts[segIdx].x) * localU;
    const wz = fullPts[segIdx].z + (fullPts[segIdx + 1].z - fullPts[segIdx].z) * localU;

    const archY =
      t < rampFrac
        ? baseDeckY * easeRamp(t / rampFrac)
        : t > 1 - rampFrac
          ? baseDeckY * easeRamp((1 - t) / rampFrac)
          : baseDeckY + Math.sin(((t - rampFrac) / (1 - rampFrac * 2)) * Math.PI) * 1.5;
    midPoints.push({
      x: Math.round(wx * 10) / 10,
      z: Math.round(wz * 10) / 10,
      y: Math.round(Math.min(peakCrestY, Math.max(0.15, archY)) * 10) / 10,
    });
  }

  osmEdgesList.push({
    id: edgeId,
    name: b.name,
    from: fromId,
    to: toId,
    width: dim.carriageWidthM,
    lanes: dim.lanes,
    sidewalkWidth: dim.sidewalkWidthM,
    surface: 'bridge',
    speedLimit: dim.speedLimitKmh,
    elevated: true,
    midPoints,
  });
}

// 6. Solved Named 15.0m Flyovers (guaranteed total span >= 390m and ramp grade <= 11.2%)
const computedFlyoverEdges: Record<string, string> = {};
let flyIdx = 0;

for (const f of OSM_FLYOVERS) {
  if (f.pts.length < 2) continue;
  const projectedPts = f.pts.map(([lat, lon]) => projectGpsToWorld(lat, lon, lut));
  const startP = projectedPts[0];
  const endP = projectedPts[projectedPts.length - 1];
  const rawLen = Math.hypot(endP.x - startP.x, endP.z - startP.z);
  if (rawLen < 8) continue;

  const s = solveElevatedFeature(f.name, 'flyover', f.realLengthM, rawLen, f.centerLat, f.centerLon, lut, cfg);
  const nextP = projectedPts[1];
  const sLen = Math.hypot(nextP.x - startP.x, nextP.z - startP.z) || 1;
  const sDirX = (nextP.x - startP.x) / sLen;
  const sDirZ = (nextP.z - startP.z) / sLen;

  const prevP = projectedPts[projectedPts.length - 2];
  const eLen = Math.hypot(endP.x - prevP.x, endP.z - prevP.z) || 1;
  const eDirX = (endP.x - prevP.x) / eLen;
  const eDirZ = (endP.z - prevP.z) / eLen;

  const ext = Math.max(s.extensionPerEndM, Math.max(0, Math.ceil((410 - rawLen) * 0.5)));
  const pA = { x: startP.x - sDirX * ext, z: startP.z - sDirZ * ext };
  const pB = { x: endP.x + eDirX * ext, z: endP.z + eDirZ * ext };

  let fromId = connectElevatedEndpoint(pA.x, pA.z, sDirX, sDirZ, new Set(), 70, 65);
  let toId = connectElevatedEndpoint(pB.x, pB.z, eDirX, eDirZ, new Set([fromId]), 70, 65);
  if (fromId === toId) continue;

  let nFrom = osmNodesList.find((n) => n.id === fromId)!;
  let nTo = osmNodesList.find((n) => n.id === toId)!;

  // Guard against close node snaps shrinking a short flyover ramp below 390m (e.g. Chandmari)
  const snappedDist = Math.hypot(nTo.x - nFrom.x, nTo.z - nFrom.z);
  if (snappedDist < 385) {
    const needEach = (395 - snappedDist) * 0.5;
    const ux = (nTo.x - nFrom.x) / Math.max(1, snappedDist);
    const uz = (nTo.z - nFrom.z) / Math.max(1, snappedDist);
    const newFrom = getOrCreateWeldedNode(nFrom.x - ux * needEach, nFrom.z - uz * needEach, 'approach', false);
    const newTo = getOrCreateWeldedNode(nTo.x + ux * needEach, nTo.z + uz * needEach, 'approach', false);
    // Connect extended approach points directly to the snapped ground nodes so cars can drive right onto the ramp
    osmEdgesList.push(
      {
        id: `e_ramp_a_${flyIdx}_${edgeCounter++}`,
        name: `${f.name} Approach`,
        from: newFrom,
        to: fromId,
        width: 11.4,
        lanes: 3,
        sidewalkWidth: 1.5,
        surface: 'arterial',
        speedLimit: 50,
        elevated: false,
      },
      {
        id: `e_ramp_b_${flyIdx}_${edgeCounter++}`,
        name: `${f.name} Approach`,
        from: toId,
        to: newTo,
        width: 11.4,
        lanes: 3,
        sidewalkWidth: 1.5,
        surface: 'arterial',
        speedLimit: 50,
        elevated: false,
      },
    );
    fromId = newFrom;
    toId = newTo;
    nFrom = osmNodesList.find((n) => n.id === fromId)!;
    nTo = osmNodesList.find((n) => n.id === toId)!;
  }

  const edgeId = `fly_${flyIdx++}`;
  const lower = f.name.toLowerCase();
  const cleanKey = lower.includes('ganeshguri')
    ? 'ganeshguri'
    : lower.includes('maligaon')
      ? 'maligaon'
      : lower.includes('zoo')
        ? 'zoo'
        : lower.includes('noonmati')
          ? 'noonmati'
          : lower.includes('sixmile')
            ? 'sixmile'
            : lower.includes('basistha')
              ? 'basistha'
              : lower.includes('dispur')
                ? 'dispur'
                : lower.includes('bhangagarh')
                  ? 'bhangagarh'
                  : lower.includes('khanapara')
                    ? 'khanapara'
                    : edgeId;
  computedFlyoverEdges[cleanKey] = edgeId;

  const dim = computeRoadDimensions('flyover', false, cfg);
  const fSpanDx = nTo.x - nFrom.x;
  const fSpanDz = nTo.z - nFrom.z;
  const fSpanLen = Math.hypot(fSpanDx, fSpanDz) || 1;
  const fUx = fSpanDx / fSpanLen;
  const fUz = fSpanDz / fSpanLen;
  const interior = projectedPts.slice(1, -1).filter((mp) => {
    const proj = (mp.x - nFrom.x) * fUx + (mp.z - nFrom.z) * fUz;
    return proj > 24 && proj < fSpanLen - 24;
  });
  const fullPts = [
    { x: nFrom.x, z: nFrom.z },
    ...interior,
    { x: nTo.x, z: nTo.z },
  ];
  const cumD: number[] = [0];
  for (let i = 1; i < fullPts.length; i++) {
    cumD.push(cumD[i - 1] + Math.hypot(fullPts[i].x - fullPts[i - 1].x, fullPts[i].z - fullPts[i - 1].z));
  }
  const totalD = Math.max(1, cumD[cumD.length - 1]);
  const steps = Math.max(18, Math.round(totalD / 16));
  const midPoints: Array<{ x: number; z: number; y: number }> = [];
  const minRampLen = (1.29 * s.targetDeckY) / 0.112;
  const rampFrac = Math.min(0.45, Math.max(0.36, minRampLen / totalD));

  for (let j = 1; j < steps; j++) {
    const t = j / steps;
    const targetD = t * totalD;
    let segIdx = 0;
    while (segIdx < cumD.length - 2 && cumD[segIdx + 1] < targetD) segIdx++;
    const segSpan = Math.max(0.001, cumD[segIdx + 1] - cumD[segIdx]);
    const localU = Math.max(0, Math.min(1, (targetD - cumD[segIdx]) / segSpan));
    const wx = fullPts[segIdx].x + (fullPts[segIdx + 1].x - fullPts[segIdx].x) * localU;
    const wz = fullPts[segIdx].z + (fullPts[segIdx + 1].z - fullPts[segIdx].z) * localU;
    const rampY =
      t < rampFrac
        ? s.targetDeckY * easeRamp(t / rampFrac)
        : t > 1 - rampFrac
          ? s.targetDeckY * easeRamp((1 - t) / rampFrac)
          : s.targetDeckY;
    midPoints.push({
      x: Math.round(wx * 10) / 10,
      z: Math.round(wz * 10) / 10,
      y: Math.round(Math.max(0, rampY) * 10) / 10,
    });
  }

  osmEdgesList.push({
    id: edgeId,
    name: f.name,
    from: fromId,
    to: toId,
    width: dim.carriageWidthM,
    lanes: dim.lanes,
    sidewalkWidth: dim.sidewalkWidthM,
    surface: 'flyover',
    speedLimit: dim.speedLimitKmh,
    elevated: true,
    midPoints,
  });
}

// 7. Keep Largest Connected Component via BFS
function filterLargestComponent(nodes: RoadNode[], edges: RoadEdge[]): { nodes: RoadNode[]; edges: RoadEdge[] } {
  const adj = new Map<string, string[]>();
  for (const n of nodes) adj.set(n.id, []);
  for (const e of edges) {
    adj.get(e.from)?.push(e.to);
    adj.get(e.to)?.push(e.from);
  }
  const visited = new Set<string>();
  let bestComp = new Set<string>();
  for (const n of nodes) {
    if (visited.has(n.id)) continue;
    const comp = new Set<string>();
    const q: string[] = [n.id];
    visited.add(n.id);
    comp.add(n.id);
    while (q.length > 0) {
      const u = q.pop()!;
      for (const v of adj.get(u) || []) {
        if (!visited.has(v)) {
          visited.add(v);
          comp.add(v);
          q.push(v);
        }
      }
    }
    if (comp.size > bestComp.size) bestComp = comp;
  }
  return {
    nodes: nodes.filter((n) => bestComp.has(n.id)),
    edges: edges.filter((e) => bestComp.has(e.from) && bestComp.has(e.to)),
  };
}

let { nodes: connectedNodes, edges: connectedEdges } = filterLargestComponent(osmNodesList, osmEdgesList);

// 8. Contract tight junction clusters (< 18m) cleanly without distorting elevated spans
function contractTightClusters(nodes: RoadNode[], edges: RoadEdge[], radiusM = 18.0): { nodes: RoadNode[]; edges: RoadEdge[] } {
  let curNodes = nodes;
  let curEdges = edges;

  for (let iter = 0; iter < 5; iter++) {
    const nMap = nodeLookup(curNodes);
    const parent = new Map<string, string>(curNodes.map((n) => [n.id, n.id]));
    const find = (id: string): string => {
      let r = id;
      while (parent.get(r) !== r) r = parent.get(r)!;
      let cur = id;
      while (cur !== r) {
        const nxt = parent.get(cur)!;
        parent.set(cur, r);
        cur = nxt;
      }
      return r;
    };

    // Never merge opposite ends of an elevated bridge/flyover
    const protectedPairs = new Set<string>();
    const elevNodeSet = new Set<string>();
    for (const e of curEdges) {
      if (!e.elevated) continue;
      elevNodeSet.add(e.from);
      elevNodeSet.add(e.to);
      const a = e.from < e.to ? e.from : e.to;
      const b = e.from < e.to ? e.to : e.from;
      protectedPairs.add(`${a}|${b}`);
    }

    let mergedAny = false;
    // First contract any short ground edge < radiusM, then any ground node pair < radiusM
    for (let i = 0; i < curNodes.length; i++) {
      const a = curNodes[i];
      for (let j = i + 1; j < curNodes.length; j++) {
        const b = curNodes[j];
        if (Math.hypot(a.x - b.x, a.z - b.z) >= radiusM) continue;
        const ra = find(a.id);
        const rb = find(b.id);
        if (ra === rb) continue;
        // Keep distinct elevated endpoints separate
        if (elevNodeSet.has(ra) && elevNodeSet.has(rb)) continue;
        const pa = ra < rb ? ra : rb;
        const pb = ra < rb ? rb : ra;
        if (protectedPairs.has(`${pa}|${pb}`)) continue;
        // Prefer keeping elevated approach node or lower index node fixed
        const keep = elevNodeSet.has(rb) ? rb : ra;
        const drop = keep === rb ? ra : rb;
        parent.set(drop, keep);
        mergedAny = true;
      }
    }

    if (!mergedAny) break;

    const groups = new Map<string, RoadNode[]>();
    for (const n of curNodes) {
      const r = find(n.id);
      if (!groups.has(r)) groups.set(r, []);
      groups.get(r)!.push(n);
    }

    const repNodes: RoadNode[] = [];
    for (const [r, members] of groups.entries()) {
      if (members.length === 1) {
        repNodes.push(members[0]);
      } else {
        const fixedElev = members.find((m) => elevNodeSet.has(m.id));
        if (fixedElev) {
          repNodes.push({ ...fixedElev, id: r });
        } else {
          let sx = 0, sz = 0;
          for (const m of members) {
            sx += m.x;
            sz += m.z;
          }
          const rx = Math.round((sx / members.length) * 10) / 10;
          const rz = Math.round((sz / members.length) * 10) / 10;
          const base = members[0];
          repNodes.push({
            ...base,
            id: r,
            x: rx,
            z: rz,
            district: classifyDistrictSimple(rx, rz),
          });
        }
      }
    }

    const newEdges: RoadEdge[] = [];
    const newNMap = nodeLookup(repNodes);
    for (const e of curEdges) {
      const nf = find(e.from);
      const nt = find(e.to);
      if (nf === nt && !e.elevated) {
        const len = approxEdgeLenFromMap({ ...e, from: nf, to: nt }, newNMap);
        if (len < 60) continue;
      }
      newEdges.push({ ...e, from: nf, to: nt });
    }
    curNodes = repNodes;
    curEdges = newEdges;
  }

  return filterLargestComponent(curNodes, curEdges);
}

({ nodes: connectedNodes, edges: connectedEdges } = contractTightClusters(connectedNodes, connectedEdges, 18.0));

// 9. Merge parallel twin carriageways (both same-node duplicates and parallel side-by-side corridors)
function mergeParallelTwins(nodes: RoadNode[], edges: RoadEdge[]): { nodes: RoadNode[]; edges: RoadEdge[] } {
  let curNodes = [...nodes];
  let curEdges = [...edges];
  const nMap = nodeLookup(curNodes);

  // Sample N interior points evenly along an edge
  const samplePts = (e: RoadEdge, count = 7): Array<{ x: number; z: number; tx: number; tz: number }> => {
    const verts = getEdgeVertsFromMap(e, nMap);
    if (!verts || verts.length < 2) return [];
    const cum: number[] = [0];
    for (let i = 1; i < verts.length; i++) {
      cum.push(cum[i - 1] + Math.hypot(verts[i].x - verts[i - 1].x, verts[i].z - verts[i - 1].z));
    }
    const tot = cum[cum.length - 1];
    if (tot < 0.5) return [];
    const out: Array<{ x: number; z: number; tx: number; tz: number }> = [];
    for (let k = 0; k < count; k++) {
      const d = (k / (count - 1)) * tot;
      let s = 0;
      while (s < cum.length - 2 && cum[s + 1] < d) s++;
      const span = Math.max(0.001, cum[s + 1] - cum[s]);
      const u = (d - cum[s]) / span;
      const dx = verts[s + 1].x - verts[s].x;
      const dz = verts[s + 1].z - verts[s].z;
      const l = Math.hypot(dx, dz) || 1;
      out.push({
        x: verts[s].x + dx * u,
        z: verts[s].z + dz * u,
        tx: dx / l,
        tz: dz / l,
      });
    }
    return out;
  };

  // Pass A: Collapse duplicate edges sharing exact (from, to) when close in space
  const byPair = new Map<string, RoadEdge[]>();
  const keptPassA: RoadEdge[] = [];
  for (const e of curEdges) {
    if (e.elevated) {
      keptPassA.push(e);
      continue;
    }
    const a = e.from < e.to ? e.from : e.to;
    const b = e.from < e.to ? e.to : e.from;
    const key = `${a}|${b}`;
    if (!byPair.has(key)) byPair.set(key, []);
    byPair.get(key)!.push(e);
  }

  for (const group of byPair.values()) {
    if (group.length === 1) {
      keptPassA.push(group[0]);
      continue;
    }
    // Cluster twins whose midpoints sit within 26m laterally
    const used = new Array(group.length).fill(false);
    for (let i = 0; i < group.length; i++) {
      if (used[i]) continue;
      used[i] = true;
      let best = { ...group[i] };
      const pBest = samplePts(best, 5);
      for (let j = i + 1; j < group.length; j++) {
        if (used[j]) continue;
        const cand = group[j];
        const pCand = samplePts(cand, 5);
        if (pBest.length === 5 && pCand.length === 5) {
          const sameOrder =
            Math.hypot(pBest[0].x - pCand[0].x, pBest[0].z - pCand[0].z) <=
            Math.hypot(pBest[0].x - pCand[4].x, pBest[0].z - pCand[4].z);
          let avgSep = 0;
          for (let k = 1; k <= 3; k++) {
            const other = sameOrder ? pCand[k] : pCand[4 - k];
            avgSep += Math.hypot(pBest[k].x - other.x, pBest[k].z - other.z);
          }
          avgSep /= 3;
          if (avgSep < 26) {
            used[j] = true;
            // Average interior midpoints cleanly when merging twin carriageways
            if (pBest.length === 5 && pCand.length === 5) {
              const avgMids: Array<{ x: number; z: number; y: number }> = [];
              for (let k = 1; k <= 3; k++) {
                const other = sameOrder ? pCand[k] : pCand[4 - k];
                avgMids.push({
                  x: Math.round(((pBest[k].x + other.x) * 0.5) * 10) / 10,
                  z: Math.round(((pBest[k].z + other.z) * 0.5) * 10) / 10,
                  y: 0,
                });
              }
              best.midPoints = avgMids;
            }
            if (cand.surface === 'divided' || best.surface === 'divided' || Math.max(cand.width, best.width) >= 11.4) {
              best.surface = 'divided';
              best.width = 14.4;
              best.lanes = 4;
              best.speedLimit = 65;
              best.name = 'NH-27 Divided Highway';
            }
          }
        }
      }
      keptPassA.push(best);
    }
  }
  curEdges = keptPassA;

  // Pass B: Remove redundant side-by-side parallel ground corridors running within 18m along >=70% of length
  const elevEndpoints = new Set<string>();
  for (const e of curEdges) {
    if (e.elevated) {
      elevEndpoints.add(e.from);
      elevEndpoints.add(e.to);
    }
  }

  const surfScore = (e: RoadEdge) => (e.surface === 'divided' ? 2000 : 1000) + e.width * 20 + approxEdgeLenFromMap(e, nMap);
  const groundOrder = curEdges
    .filter((e) => !e.elevated)
    .sort((a, b) => surfScore(a) - surfScore(b));

  const droppedIds = new Set<string>();
  for (const minor of groundOrder) {
    if (droppedIds.has(minor.id)) continue;
    const minorSamples = samplePts(minor, 7);
    if (minorSamples.length < 3) continue;

    let matchedMajor: RoadEdge | null = null;
    for (const major of curEdges) {
      if (major.elevated || major.id === minor.id || droppedIds.has(major.id)) continue;
      if (surfScore(major) < surfScore(minor)) continue;
      const majorSamples = samplePts(major, 9);
      if (majorSamples.length < 2) continue;

      let alignedHits = 0;
      for (const mp of minorSamples) {
        let bestD = Infinity;
        let bestDot = 0;
        for (let k = 0; k < majorSamples.length - 1; k++) {
          const a = majorSamples[k];
          const b = majorSamples[k + 1];
          const dx = b.x - a.x;
          const dz = b.z - a.z;
          const l2 = dx * dx + dz * dz || 1;
          const u = Math.max(0, Math.min(1, ((mp.x - a.x) * dx + (mp.z - a.z) * dz) / l2));
          const px = a.x + dx * u;
          const pz = a.z + dz * u;
          const d = Math.hypot(mp.x - px, mp.z - pz);
          if (d < bestD) {
            bestD = d;
            const sLen = Math.sqrt(l2) || 1;
            bestDot = Math.abs(mp.tx * (dx / sLen) + mp.tz * (dz / sLen));
          }
        }
        if (bestD < 18.0 && bestDot > 0.85) alignedHits++;
      }
      if (alignedHits >= 5) {
        matchedMajor = major;
        break;
      }
    }

    if (!matchedMajor) continue;
    // Check if dropping `minor` would disconnect anything, and redirect its non-shared endpoint onto `matchedMajor`
    const alive = curEdges.filter((e) => !droppedIds.has(e.id) && e.id !== minor.id);
    const incOf = (nid: string) => alive.filter((e) => e.from === nid || e.to === nid);
    const endsToCheck = [minor.from, minor.to];
    let canSafelyDrop = true;

    for (const endId of endsToCheck) {
      if (endId === matchedMajor.from || endId === matchedMajor.to) continue;
      if (elevEndpoints.has(endId)) {
        // Snap endId to nearest endpoint of matchedMajor only if within 24m
        const en = nMap.get(endId)!;
        const mF = nMap.get(matchedMajor.from)!;
        const mT = nMap.get(matchedMajor.to)!;
        const bestEnd = Math.hypot(en.x - mF.x, en.z - mF.z) <= Math.hypot(en.x - mT.x, en.z - mT.z) ? mF : mT;
        if (Math.hypot(en.x - bestEnd.x, en.z - bestEnd.z) > 24) {
          canSafelyDrop = false;
        }
        continue;
      }
      const inc = incOf(endId);
      if (inc.length === 0) continue;
      const en = nMap.get(endId)!;
      const mF = nMap.get(matchedMajor.from)!;
      const mT = nMap.get(matchedMajor.to)!;
      const dF = Math.hypot(en.x - mF.x, en.z - mF.z);
      const dT = Math.hypot(en.x - mT.x, en.z - mT.z);
      const snapTarget = dF <= dT ? matchedMajor.from : matchedMajor.to;
      const snapD = Math.min(dF, dT);
      if (snapD > 26) {
        canSafelyDrop = false;
      } else {
        for (const eOther of inc) {
          if (eOther.from === endId && eOther.to !== snapTarget) eOther.from = snapTarget;
          else if (eOther.to === endId && eOther.from !== snapTarget) eOther.to = snapTarget;
        }
      }
    }

    if (canSafelyDrop) {
      droppedIds.add(minor.id);
      if (matchedMajor.surface !== 'divided' && (minor.surface === 'divided' || matchedMajor.width >= 11.4)) {
        matchedMajor.surface = 'divided';
        matchedMajor.width = 14.4;
        matchedMajor.lanes = 4;
        matchedMajor.speedLimit = 65;
        matchedMajor.name = 'NH-27 Divided Highway';
      }
    }
  }

  curEdges = curEdges.filter((e) => !droppedIds.has(e.id) && (e.elevated || e.from !== e.to));

  // Pass C: Collapse any duplicate (from, to) pairs newly created by Pass B endpoint redirection
  const finalByPair = new Map<string, RoadEdge[]>();
  const dedupedFinal: RoadEdge[] = [];
  for (const e of curEdges) {
    if (e.elevated) {
      dedupedFinal.push(e);
      continue;
    }
    const a = e.from < e.to ? e.from : e.to;
    const b = e.from < e.to ? e.to : e.from;
    const k = `${a}|${b}`;
    if (!finalByPair.has(k)) finalByPair.set(k, []);
    finalByPair.get(k)!.push(e);
  }
  for (const grp of finalByPair.values()) {
    if (grp.length === 1) {
      dedupedFinal.push(grp[0]);
      continue;
    }
    grp.sort((x, y) => surfScore(y) - surfScore(x));
    const best = { ...grp[0] };
    const pBest = samplePts(best, 5);
    for (let j = 1; j < grp.length; j++) {
      const cand = grp[j];
      const pCand = samplePts(cand, 5);
      if (pBest.length === 5 && pCand.length === 5) {
        const sameOrder =
          Math.hypot(pBest[0].x - pCand[0].x, pBest[0].z - pCand[0].z) <=
          Math.hypot(pBest[0].x - pCand[4].x, pBest[0].z - pCand[4].z);
        let avgSep = 0;
        for (let k = 1; k <= 3; k++) {
          const other = sameOrder ? pCand[k] : pCand[4 - k];
          avgSep += Math.hypot(pBest[k].x - other.x, pBest[k].z - other.z);
        }
        avgSep /= 3;
        if (avgSep < 36) {
          if (cand.surface === 'divided' || best.surface === 'divided') {
            best.surface = 'divided';
            best.width = 14.4;
            best.lanes = 4;
            best.speedLimit = 65;
            best.name = 'NH-27 Divided Highway';
          }
          continue;
        }
      }
      dedupedFinal.push(cand);
    }
    dedupedFinal.push(best);
  }

  return filterLargestComponent(curNodes, dedupedFinal);
}

({ nodes: connectedNodes, edges: connectedEdges } = mergeParallelTwins(connectedNodes, connectedEdges));

// Run one more crossing check + cluster clean after twin merging
splitGroundCrossings(connectedNodes, connectedEdges, 15);
({ nodes: connectedNodes, edges: connectedEdges } = contractTightClusters(connectedNodes, connectedEdges, 17.5));

// 10. Iteratively prune short non-essential deg===1 stubs
const LOCKED_GATE_PREVIEW = computeLockedExitBarriers(OSM_LOCKED_EXITS, lut, cfg);
const KEY_LANDMARK_PTS = [
  pPan, pPaltan, pUzan, pKamakhya,
  OSM_LANDMARKS['guCampus'], OSM_LANDMARKS['dispur'], OSM_LANDMARKS['beltola'],
  OSM_LANDMARKS['noonmati'], OSM_LANDMARKS['basistha'], OSM_LANDMARKS['kalakshetra'],
  OSM_LANDMARKS['maligaon'], OSM_LANDMARKS['ganeshguri'], OSM_LANDMARKS['isbtLokhra'],
].filter(Boolean);

let prunedChanged = true;
for (let pass = 0; pass < 4 && prunedChanged; pass++) {
  prunedChanged = false;
  const nMap = nodeLookup(connectedNodes);
  const inc = new Map<string, RoadEdge[]>();
  for (const e of connectedEdges) {
    if (!inc.has(e.from)) inc.set(e.from, []);
    if (!inc.has(e.to)) inc.set(e.to, []);
    inc.get(e.from)!.push(e);
    inc.get(e.to)!.push(e);
  }
  const removeEdgeIds = new Set<string>();
  const removeNodeIds = new Set<string>();
  for (const n of connectedNodes) {
    const list = inc.get(n.id) || [];
    if (list.length !== 1) continue;
    const e = list[0];
    if (e.elevated) continue;
    const nearExit = LOCKED_GATE_PREVIEW.some((g) => Math.hypot(g.worldX - n.x, g.worldZ - n.z) < 75);
    const nearHero = KEY_LANDMARK_PTS.some((lp) => Math.hypot(lp.x - n.x, lp.z - n.z) < 65);
    if (nearExit || nearHero) continue;
    const len = approxEdgeLenFromMap(e, nMap);
    if (len < 125 && e.surface !== 'divided') {
      removeEdgeIds.add(e.id);
      removeNodeIds.add(n.id);
      prunedChanged = true;
    }
  }
  if (prunedChanged) {
    connectedEdges = connectedEdges.filter((e) => !removeEdgeIds.has(e.id));
    connectedNodes = connectedNodes.filter((n) => !removeNodeIds.has(n.id));
  }
}

// 11. Collapse degree-2 same-surface ground nodes into continuous smoothed curves
let mergeChanged = true;
for (let pass = 0; pass < 6 && mergeChanged; pass++) {
  mergeChanged = false;
  const nMap = nodeLookup(connectedNodes);
  const inc = new Map<string, RoadEdge[]>();
  for (const e of connectedEdges) {
    if (!inc.has(e.from)) inc.set(e.from, []);
    if (!inc.has(e.to)) inc.set(e.to, []);
    inc.get(e.from)!.push(e);
    inc.get(e.to)!.push(e);
  }
  const mergedAway = new Set<string>();
  const dropEdges = new Set<string>();
  const addEdges: RoadEdge[] = [];

  for (const n of connectedNodes) {
    if (n.type === 'approach' || n.type === 'rotary' || n.type === 'signal') continue;
    const list = inc.get(n.id) || [];
    if (list.length !== 2) continue;
    const [e1, e2] = list;
    if (dropEdges.has(e1.id) || dropEdges.has(e2.id)) continue;
    if (e1.elevated || e2.elevated) continue;
    if (e1.surface !== e2.surface || Math.abs(e1.width - e2.width) > 0.6) continue;

    const u1 = e1.from === n.id ? e1.to : e1.from;
    const u2 = e2.from === n.id ? e2.to : e2.from;
    if (u1 === u2 || mergedAway.has(u1) || mergedAway.has(u2)) continue;
    if (approxEdgeLenFromMap(e1, nMap) + approxEdgeLenFromMap(e2, nMap) > 520) continue;

    const m1 = e1.from === u1 ? [...(e1.midPoints || [])] : [...(e1.midPoints || [])].reverse();
    const m2 = e2.from === n.id ? [...(e2.midPoints || [])] : [...(e2.midPoints || [])].reverse();
    const combinedMids = [...m1, { x: n.x, z: n.z, y: n.y }, ...m2];

    dropEdges.add(e1.id);
    dropEdges.add(e2.id);
    mergedAway.add(n.id);
    addEdges.push({
      ...e1,
      from: u1,
      to: u2,
      midPoints: combinedMids.length > 0 ? combinedMids : undefined,
    });
    mergeChanged = true;
  }
  if (mergeChanged) {
    connectedEdges = [...connectedEdges.filter((e) => !dropEdges.has(e.id)), ...addEdges];
    connectedNodes = connectedNodes.filter((n) => !mergedAway.has(n.id));
  }
}

// Re-merge any parallel twins created by cluster contraction or degree-2 merging
({ nodes: connectedNodes, edges: connectedEdges } = mergeParallelTwins(connectedNodes, connectedEdges));

// 12. Sanitize every edge's control points & smooth sharp bends so curv * halfWidth < 0.70 (zero spline hooks or folds)
{
  const nMap = nodeLookup(connectedNodes);
  for (const edge of connectedEdges) {
    const nFrom = nMap.get(edge.from);
    const nTo = nMap.get(edge.to);
    if (!nFrom || !nTo) continue;

    // Normalize ground widths so sharp connector lanes never balloon past fold-safe limits
    if (!edge.elevated) {
      edge.width = edge.surface === 'divided' ? Math.min(14.4, Math.max(12.8, edge.width)) : Math.min(11.4, Math.max(8.8, edge.width));
    }

    if (!edge.midPoints || edge.midPoints.length === 0) continue;

    // Step A: Deduplicate near-endpoint & near-neighbor control points that create Catmull-Rom chord hooks
    const minSep = edge.elevated ? 4.2 : 7.5;
    const minEndSep = edge.elevated ? 4.8 : 8.0;
    let pts: Array<{ x: number; z: number; y: number }> = [];
    for (const mp of edge.midPoints) {
      if (Math.hypot(mp.x - nFrom.x, mp.z - nFrom.z) < minEndSep) continue;
      if (Math.hypot(mp.x - nTo.x, mp.z - nTo.z) < minEndSep) continue;
      const prev = pts.length > 0 ? pts[pts.length - 1] : { x: nFrom.x, z: nFrom.z };
      if (Math.hypot(mp.x - prev.x, mp.z - prev.z) < minSep) continue;
      pts.push({ ...mp });
    }

    if (!edge.elevated && pts.length > 0) {
      // Step B: Unwrap all hairpin/reversal spikes & out-of-bounds endpoint overshoots
      const edgeDx = nTo.x - nFrom.x;
      const edgeDz = nTo.z - nFrom.z;
      const edgeSpan = Math.hypot(edgeDx, edgeDz) || 1;
      const edgeUx = edgeDx / edgeSpan;
      const edgeUz = edgeDz / edgeSpan;

      let full = [{ x: nFrom.x, z: nFrom.z, y: nFrom.y }, ...pts, { x: nTo.x, z: nTo.z, y: nTo.y }];
      // Trim immediate overshoot vertices that sit behind nFrom or past nTo along the chord
      while (full.length > 2) {
        const p1 = full[1];
        const proj = (p1.x - nFrom.x) * edgeUx + (p1.z - nFrom.z) * edgeUz;
        if (proj < -1.0 && Math.hypot(p1.x - nFrom.x, p1.z - nFrom.z) < 42) {
          full.splice(1, 1);
        } else {
          break;
        }
      }
      while (full.length > 2) {
        const pn = full[full.length - 2];
        const proj = (pn.x - nFrom.x) * edgeUx + (pn.z - nFrom.z) * edgeUz;
        if (proj > edgeSpan + 1.0 && Math.hypot(pn.x - nTo.x, pn.z - nTo.z) < 42) {
          full.splice(full.length - 2, 1);
        } else {
          break;
        }
      }

      let changed = true;
      for (let p = 0; p < 16 && changed; p++) {
        changed = false;
        const nextFull = [full[0]];
        for (let i = 1; i < full.length - 1; i++) {
          const prev = nextFull[nextFull.length - 1];
          const cur = full[i];
          const nxt = full[i + 1];
          const v1x = cur.x - prev.x;
          const v1z = cur.z - prev.z;
          const v2x = nxt.x - cur.x;
          const v2z = nxt.z - cur.z;
          const l1 = Math.hypot(v1x, v1z);
          const l2 = Math.hypot(v2x, v2z);
          if (l1 < 2.0 || l2 < 2.0) {
            changed = true;
            continue;
          }
          const cosAng = (v1x * v2x + v1z * v2z) / (l1 * l2);
          if (cosAng < 0.0) {
            changed = true;
            continue;
          }
          nextFull.push(cur);
        }
        nextFull.push(full[full.length - 1]);
        full = nextFull;
      }

      // Step C: Smooth sharp bends via corner beveling + spatial relaxation so curves never pinch wide ribbons
      const effectiveHw = Math.max(edge.width * 0.5, 9.2);
      const maxAllowCurv = 0.36 / effectiveHw;
      for (let pass = 0; pass < 10; pass++) {
        if (full.length < 3) break;
        const beveled: Array<{ x: number; z: number; y: number }> = [full[0]];
        for (let i = 1; i < full.length - 1; i++) {
          const prev = full[i - 1];
          const cur = full[i];
          const nxt = full[i + 1];
          const v1x = cur.x - prev.x;
          const v1z = cur.z - prev.z;
          const v2x = nxt.x - cur.x;
          const v2z = nxt.z - cur.z;
          const l1 = Math.hypot(v1x, v1z) || 1;
          const l2 = Math.hypot(v2x, v2z) || 1;
          const cosA = (v1x * v2x + v1z * v2z) / (l1 * l2);
          const approxKappa = (2 * Math.sqrt(Math.max(0, 1 - cosA * cosA))) / Math.max(8, l1 + l2);
          if (cosA < 0.86 || approxKappa > maxAllowCurv) {
            const cut1 = Math.min(0.36, 11.5 / l1);
            const cut2 = Math.min(0.36, 11.5 / l2);
            beveled.push({
              x: Math.round((cur.x - v1x * cut1) * 10) / 10,
              z: Math.round((cur.z - v1z * cut1) * 10) / 10,
              y: cur.y,
            });
            beveled.push({
              x: Math.round((cur.x + v2x * cut2) * 10) / 10,
              z: Math.round((cur.z + v2z * cut2) * 10) / 10,
              y: cur.y,
            });
          } else {
            beveled.push(cur);
          }
        }
        beveled.push(full[full.length - 1]);

        const smoothed = beveled.map((p) => ({ ...p }));
        for (let i = 1; i < beveled.length - 1; i++) {
          const prev = beveled[i - 1];
          const cur = beveled[i];
          const nxt = beveled[i + 1];
          smoothed[i].x = Math.round((0.25 * prev.x + 0.5 * cur.x + 0.25 * nxt.x) * 10) / 10;
          smoothed[i].z = Math.round((0.25 * prev.z + 0.5 * cur.z + 0.25 * nxt.z) * 10) / 10;
        }
        full = smoothed;
      }

      // Final dedupe & reversal guard after smoothing
      pts = [];
      for (let i = 1; i < full.length - 1; i++) {
        const mp = full[i];
        if (Math.hypot(mp.x - nFrom.x, mp.z - nFrom.z) < 6.5) continue;
        if (Math.hypot(mp.x - nTo.x, mp.z - nTo.z) < 6.5) continue;
        const prev = pts.length > 0 ? pts[pts.length - 1] : { x: nFrom.x, z: nFrom.z };
        if (Math.hypot(mp.x - prev.x, mp.z - prev.z) < 6.0) continue;
        pts.push(mp);
      }
    }

    edge.midPoints = pts.length > 0 ? pts : undefined;
  }

  // 12b. Harmonize bridge/flyover ramp mouths with connected ground approaches & curve sharp landings
  const finalAdj = new Map<string, RoadEdge[]>();
  for (const e of connectedEdges) {
    if (!finalAdj.has(e.from)) finalAdj.set(e.from, []);
    if (!finalAdj.has(e.to)) finalAdj.set(e.to, []);
    finalAdj.get(e.from)!.push(e);
    finalAdj.get(e.to)!.push(e);
  }
  for (const elev of connectedEdges) {
    if (!elev.elevated) continue;
    for (const isStart of [true, false]) {
      const nid = isStart ? elev.from : elev.to;
      const node = nMap.get(nid);
      if (!node) continue;
      const groundConn = (finalAdj.get(nid) || []).filter((e) => !e.elevated);
      if (groundConn.length === 0) continue;

      // Tangent pointing AWAY from the elevated structure along its approach ramp
      const elevNeighbor = elev.midPoints && elev.midPoints.length > 0
        ? (isStart ? elev.midPoints[0] : elev.midPoints[elev.midPoints.length - 1])
        : nMap.get(isStart ? elev.to : elev.from)!;
      const inDx = node.x - elevNeighbor.x;
      const inDz = node.z - elevNeighbor.z;
      const inLen = Math.hypot(inDx, inDz) || 1;
      const inUx = inDx / inLen;
      const inUz = inDz / inLen;

      // Harmonize approach width so bridge/flyover mouths never pinch abruptly onto narrow lanes
      for (const ge of groundConn) {
        if (elev.surface === 'bridge' && ge.width < 11.4) {
          ge.width = 11.4;
          ge.lanes = Math.max(ge.lanes, 3);
        } else if (elev.surface === 'flyover' && groundConn.length === 1 && ge.width < elev.width) {
          ge.width = Math.min(elev.width, 11.4);
          ge.lanes = Math.max(ge.lanes, 3);
        }
      }

      // If single continuing ground road meets the ramp at an angle (e.g. Zoo Rd fly_1 or Panjabari fly_13),
      // insert a gentle 24m tangent lead-out point on the ground continuation so cars turn smoothly after landing
      if (groundConn.length === 1) {
        const ge = groundConn[0];
        const gFromStart = ge.from === nid;
        const otherPt = ge.midPoints && ge.midPoints.length > 0
          ? (gFromStart ? ge.midPoints[0] : ge.midPoints[ge.midPoints.length - 1])
          : nMap.get(gFromStart ? ge.to : ge.from)!;
        const outDx = otherPt.x - node.x;
        const outDz = otherPt.z - node.z;
        const outLen = Math.hypot(outDx, outDz) || 1;
        const outUx = outDx / outLen;
        const outUz = outDz / outLen;
        const dot = inUx * outUx + inUz * outUz;

        if (dot > -0.25 && dot < 0.78 && outLen > 28) {
          const leadDist = Math.min(22, outLen * 0.28);
          const blendUx = inUx * 0.78 + outUx * 0.22;
          const blendUz = inUz * 0.78 + outUz * 0.22;
          const bLen = Math.hypot(blendUx, blendUz) || 1;
          const leadPt = {
            x: Math.round((node.x + (blendUx / bLen) * leadDist) * 10) / 10,
            z: Math.round((node.z + (blendUz / bLen) * leadDist) * 10) / 10,
            y: 0,
          };
          const mps = ge.midPoints ? [...ge.midPoints] : [];
          if (gFromStart) mps.unshift(leadPt);
          else mps.push(leadPt);
          ge.midPoints = mps;
        }
      }
    }
  }
}

// 13. Classify ground traffic signals & rotaries safely clear of elevated decks
const elevatedPts: Array<{ x: number; z: number; y: number }> = [];
for (const e of connectedEdges) {
  if (!e.elevated || !e.midPoints) continue;
  for (const mp of e.midPoints) {
    if (mp.y > 1.2) elevatedPts.push(mp);
  }
}
const finalDeg = new Map<string, number>();
const nodeEdgesMap = new Map<string, RoadEdge[]>();
for (const e of connectedEdges) {
  finalDeg.set(e.from, (finalDeg.get(e.from) || 0) + 1);
  finalDeg.set(e.to, (finalDeg.get(e.to) || 0) + 1);
  if (!nodeEdgesMap.has(e.from)) nodeEdgesMap.set(e.from, []);
  if (!nodeEdgesMap.has(e.to)) nodeEdgesMap.set(e.to, []);
  nodeEdgesMap.get(e.from)!.push(e);
  nodeEdgesMap.get(e.to)!.push(e);
}

const placedControlNodes: Array<{ x: number; z: number }> = [];
for (const n of connectedNodes) {
  if (n.type === 'approach') continue;
  const d = finalDeg.get(n.id) || 0;
  if (d >= 4 && placedControlNodes.every((pc) => Math.hypot(n.x - pc.x, n.z - pc.z) > 95)) {
    const nearElev = elevatedPts.some((ep) => Math.hypot(ep.x - n.x, ep.z - n.z) < 22);
    if (!nearElev) {
      n.type = d >= 5 ? 'rotary' : 'signal';
      placedControlNodes.push({ x: n.x, z: n.z });
    }
  }
}

export const OSM_LOCKED_EXIT_GATES = computeLockedExitBarriers(OSM_LOCKED_EXITS, lut, cfg);

// 14. Purposeful Dead-End Termini (Barricades, Gas Stations, Roadside Dhabas) for any deg===1 stub
const GAS_NAMES = [
  'IOCL Highway Fuel Plaza',
  'Assam Oil Fuel Point',
  'Brahmaputra Energy Bay',
  'Kamrup Highway Fuels',
];
const DHABA_NAMES = [
  'Luitpar Heritage Dhaba',
  'Xoru Maa Kitchen',
  'Kaziranga Tea & Pitha',
  'Khorika Highway Diner',
];
const BARRICADE_NAMES = [
  'PWD Road Closure',
  'Highway Maintenance End',
  'City Corridor Barricade',
];

const terminalCapsList: TerminalCap[] = [];
let gasCount = 0;
let dhabaCount = 0;
let barCount = 0;

for (const n of connectedNodes) {
  if ((finalDeg.get(n.id) || 0) !== 1) continue;
  const nearLockedExit = OSM_LOCKED_EXIT_GATES.some((g) => Math.hypot(g.worldX - n.x, g.worldZ - n.z) < 48);
  if (nearLockedExit) continue;

  const incEdge = nodeEdgesMap.get(n.id)?.[0];
  if (!incEdge || incEdge.elevated) continue;
  const otherId = incEdge.from === n.id ? incEdge.to : incEdge.from;
  const otherNode = connectedNodes.find((cn) => cn.id === otherId);
  if (!otherNode) continue;

  let prevX = otherNode.x;
  let prevZ = otherNode.z;
  if (incEdge.midPoints && incEdge.midPoints.length > 0) {
    const mp = incEdge.from === n.id ? incEdge.midPoints[0] : incEdge.midPoints[incEdge.midPoints.length - 1];
    prevX = mp.x;
    prevZ = mp.z;
  }
  const dx = n.x - prevX;
  const dz = n.z - prevZ;
  const len = Math.hypot(dx, dz) || 1;
  const yaw = Math.atan2(-dx / len, -dz / len);

  const idx = terminalCapsList.length;
  let kind: TerminalCapKind = 'barricade';
  let name = '';
  if ((incEdge.surface === 'divided' || incEdge.surface === 'arterial') && idx % 3 === 0) {
    kind = 'gas_station';
    name = GAS_NAMES[gasCount++ % GAS_NAMES.length];
  } else if (idx % 3 === 1) {
    kind = 'restaurant';
    name = DHABA_NAMES[dhabaCount++ % DHABA_NAMES.length];
  } else {
    kind = 'barricade';
    name = BARRICADE_NAMES[barCount++ % BARRICADE_NAMES.length];
  }

  n.type = 'turnaround';
  terminalCapsList.push({
    id: `term_${idx}`,
    nodeId: n.id,
    kind,
    name,
    x: n.x,
    z: n.z,
    yaw,
    roadWidth: incEdge.width,
  });
}

// 15. Snap spawn cleanly onto the nearest connected ground road node near Pan Bazaar / Paltan Bazaar
const targetSpawnX = Math.round(OSM_LANDMARKS['paltan'].x * 0.5 + OSM_LANDMARKS['panBazaar'].x * 0.5);
const targetSpawnZ = Math.round(OSM_LANDMARKS['paltan'].z * 0.5 + OSM_LANDMARKS['panBazaar'].z * 0.5);
let spawnNode = connectedNodes[0];
let bestSpawnD = Infinity;
for (const n of connectedNodes) {
  if (n.type === 'approach') continue;
  const dist = Math.hypot(n.x - targetSpawnX, n.z - targetSpawnZ);
  if (dist < bestSpawnD) {
    bestSpawnD = dist;
    spawnNode = n;
  }
}

export const OSM_SPAWN = {
  x: spawnNode ? spawnNode.x : targetSpawnX,
  z: spawnNode ? spawnNode.z : targetSpawnZ,
} as const;

export const OSM_NODES: RoadNode[] = connectedNodes;
export const OSM_EDGES: RoadEdge[] = connectedEdges;
export const OSM_KEY_FLYOVERS = computedFlyoverEdges;
export const OSM_PROJECTION = { config: cfg, lut };
export const OSM_TERMINAL_CAPS: TerminalCap[] = terminalCapsList;
