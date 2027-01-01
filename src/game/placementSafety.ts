/**
 * Shared map-wide placement safety utility ensuring buildings, market hubs,
 * kiosks, vendors, booths, and event props NEVER block drivable roads,
 * bridge-to-road ramps/junctions, water bodies, or the NFR railway corridor.
 */
import type { PanBazarRoadGraph } from './panBazarGraph';
import { isPointOnRailCorridor } from './guwahatiRailNetwork';

export function pointInWater(graph: PanBazarRoadGraph, x: number, z: number): boolean {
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

export function getRoadAndBridgeClearance(
  graph: PanBazarRoadGraph,
  x: number,
  z: number,
): { minRoadGap: number; minBridgeGap: number } {
  let minRoadGap = Infinity;
  let minBridgeGap = Infinity;
  for (const sp of graph.spans) {
    if (sp.walkOnly) continue;
    const pts = sp.trimmedPoints.length >= 2 ? sp.trimmedPoints : sp.points;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const abx = b.x - a.x;
      const abz = b.z - a.z;
      const lenSq = abx * abx + abz * abz;
      const t = lenSq < 1e-4 ? 0 : Math.max(0, Math.min(1, ((x - a.x) * abx + (z - a.z) * abz) / lenSq));
      const px = a.x + t * abx;
      const pz = a.z + t * abz;
      const w = a.w + (b.w - a.w) * t;
      const gap = Math.hypot(x - px, z - pz) - w * 0.5;
      if (gap < minRoadGap) minRoadGap = gap;
      if (sp.isBridge && gap < minBridgeGap) minBridgeGap = gap;
    }
  }
  return { minRoadGap, minBridgeGap };
}

export function isSpotClear(
  graph: PanBazarRoadGraph,
  x: number,
  z: number,
  minRoadGap = 6.0,
  minBridgeGap = 20.0,
  railPadM = 11.0,
): boolean {
  if (pointInWater(graph, x, z)) return false;
  if (railPadM > 0 && isPointOnRailCorridor(x, z, railPadM)) return false;
  const c = getRoadAndBridgeClearance(graph, x, z);
  return c.minRoadGap >= minRoadGap && c.minBridgeGap >= minBridgeGap;
}

/**
 * Searches outward from (x, z) in concentric rings to find the nearest spot that
 * stays safely off drivable roads, clear of bridge ramps/approaches, out of water,
 * and outside the NFR rail right-of-way.
 */
export function findSafeOffroadSpot(
  graph: PanBazarRoadGraph,
  x: number,
  z: number,
  minRoadGap = 6.0,
  minBridgeGap = 20.0,
  maxRadius = 110,
  railPadM = 11.0,
): { x: number; z: number } {
  if (isSpotClear(graph, x, z, minRoadGap, minBridgeGap, railPadM)) {
    return { x, z };
  }
  for (let r = 4; r <= maxRadius; r += 4) {
    const steps = Math.max(12, Math.floor((Math.PI * 2 * r) / 5));
    for (let i = 0; i < steps; i++) {
      const ang = (i / steps) * Math.PI * 2;
      const cx = x + Math.cos(ang) * r;
      const cz = z + Math.sin(ang) * r;
      if (isSpotClear(graph, cx, cz, minRoadGap, minBridgeGap, railPadM)) {
        return { x: cx, z: cz };
      }
    }
  }
  return { x, z };
}
