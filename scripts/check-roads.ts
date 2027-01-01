/**
 * Pan Bazar Road Integrity Checker (`npm run check:roads`)
 *
 * Checks:
 *   1. Overlaps   — non-junction same-layer drivable segment overlaps after targeted narrowing
 *   2. Gaps       — junction mouth horizontal/vertical gaps & ramp-to-ground steps (> 0.02m)
 *   3. Grades     — drivable road/ramp segment grades (> 8.0%)
 *   4. Clearance  — bridge & footbridge deck underside clearance over ground roads (< 6.0m)
 *   5. Mesh/Phys  — height parity between road geometry and physics `sampleRideHeight` (> 0.01m)
 */

import { getPanBazarGraph, PanBazarSpan } from '../src/game/panBazarGraph';
import { ROAD_WIDTH_CONFIG } from '../src/game/roadConfig';

function closestPoint2D(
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
  if (len2 < 1e-8) return { x: ax, z: az, t: 0, dist: Math.hypot(px - ax, pz - az) };
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / len2));
  const cx = ax + dx * t;
  const cz = az + dz * t;
  return { x: cx, z: cz, t, dist: Math.hypot(px - cx, pz - cz) };
}

function segCross2D(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  cx: number,
  cz: number,
  dx: number,
  dz: number,
): { tA: number; tB: number; x: number; z: number } | null {
  const s1x = bx - ax;
  const s1z = bz - az;
  const s2x = dx - cx;
  const s2z = dz - cz;
  const denom = -s2x * s1z + s1x * s2z;
  if (Math.abs(denom) < 1e-9) return null;
  const s = (-s1z * (ax - cx) + s1x * (az - cz)) / denom;
  const t = (s2x * (az - cz) - s2z * (ax - cx)) / denom;
  if (s >= 0 && s <= 1 && t >= 0 && t <= 1) {
    return { tA: t, tB: s, x: ax + t * s1x, z: az + t * s1z };
  }
  return null;
}

const graph = getPanBazarGraph();
const drivableSpans = graph.spans.filter((sp) => !sp.walkOnly);
const bridgeSpans = graph.spans.filter((sp) => sp.isBridge);
const groundDrivableSpans = drivableSpans.filter((sp) => !sp.isBridge);

console.log('=== PAN BAZAR ROAD CHECK (Step 2b) ===');
console.log(
  `Ways: ${graph.stats.totalHighwayWays} total (${graph.stats.drivableWays} drivable, ${graph.stats.walkOnlyWays} walk-only) | ` +
    `Spans: ${graph.stats.spanCount} | Junctions: ${graph.stats.drivableJunctionCount} drivable, ${graph.stats.walkOnlyJunctionCount} walk-only | ` +
    `Edge barricades: ${graph.stats.edgeBarricadeCount}`,
);
console.log(
  `Config widths (m): primary=${ROAD_WIDTH_CONFIG.baseWidths.primary}, secondary=${ROAD_WIDTH_CONFIG.baseWidths.secondary}, ` +
    `tertiary=${ROAD_WIDTH_CONFIG.baseWidths.tertiary}, residential=${ROAD_WIDTH_CONFIG.baseWidths.residential}, ` +
    `service=${ROAD_WIDTH_CONFIG.baseWidths.service}, living_street=${ROAD_WIDTH_CONFIG.baseWidths.living_street}, ` +
    `bridgeExtra=+${ROAD_WIDTH_CONFIG.bridgeExtraWidthM}`,
);
console.log(
  `Bridge config: targetTopY=${ROAD_WIDTH_CONFIG.bridgeTargetY}m, soffit=${ROAD_WIDTH_CONFIG.bridgeDeckThicknessM}m, ` +
    `rampLen=${ROAD_WIDTH_CONFIG.drivableRampLengthM}m, ease=${ROAD_WIDTH_CONFIG.rampEaseFraction * 100}%, maxGrade=${(ROAD_WIDTH_CONFIG.maxRampGrade * 100).toFixed(1)}%`,
);

// 1. OVERLAPS (non-junction same-layer drivable segments after narrowing)
const ovGrid = new Map<string, Array<{ sp: PanBazarSpan; i: number }>>();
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
        const k = `${cx},${cz}`;
        let arr = ovGrid.get(k);
        if (!arr) {
          arr = [];
          ovGrid.set(k, arr);
        }
        arr.push({ sp, i });
      }
    }
  }
}

const groundOverlapIssues: Array<{
  a: string;
  b: string;
  nameA: string;
  nameB: string;
  sepM: number;
  needM: number;
  x: number;
  z: number;
}> = [];
const twinBridgeDecks: string[] = [];
const seenOverlapPairs = new Set<string>();

for (const spA of drivableSpans) {
  const ptsA = spA.trimmedPoints;
  for (let i = 0; i < ptsA.length; i++) {
    const p = ptsA[i];
    const cx = Math.floor(p.x / OV_CELL);
    const cz = Math.floor(p.z / OV_CELL);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const entries = ovGrid.get(`${cx + dx},${cz + dz}`);
        if (!entries) continue;
        for (const e of entries) {
          const spB = e.sp;
          if (spB.id <= spA.id) continue;
          if (
            spA.fromNodeId === spB.fromNodeId ||
            spA.fromNodeId === spB.toNodeId ||
            spA.toNodeId === spB.fromNodeId ||
            spA.toNodeId === spB.toNodeId
          ) {
            continue;
          }
          const ba = spB.trimmedPoints[e.i];
          const bb = spB.trimmedPoints[e.i + 1];
          const cp = closestPoint2D(p.x, p.z, ba.x, ba.z, bb.x, bb.z);
          const yB = ba.y + (bb.y - ba.y) * cp.t;
          if (Math.abs(p.y - yB) >= ROAD_WIDTH_CONFIG.sameLayerVerticalBandM) continue;
          const wB = ba.w + (bb.w - ba.w) * cp.t;
          const needM = p.w * 0.5 + wB * 0.5;
          if (cp.dist < needM - 0.05) {
            const pk = `${spA.id}|${spB.id}`;
            if (!seenOverlapPairs.has(pk)) {
              seenOverlapPairs.add(pk);
              if (spA.isBridge && spB.isBridge) {
                twinBridgeDecks.push(
                  `${spA.id} (${spA.name}, ${spA.width}m) + ${spB.id} (${spB.name}, ${spB.width}m) sep=${cp.dist.toFixed(2)}m at (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`,
                );
              } else {
                groundOverlapIssues.push({
                  a: spA.id,
                  b: spB.id,
                  nameA: spA.name,
                  nameB: spB.name,
                  sepM: Number(cp.dist.toFixed(2)),
                  needM: Number(needM.toFixed(2)),
                  x: Number(p.x.toFixed(1)),
                  z: Number(p.z.toFixed(1)),
                });
              }
            }
          }
        }
      }
    }
  }
}

// 1b. BRIDGE WIDTH INTEGRITY (every drivable bridge/ramp must keep its full configured width outside end tapers)
const bridgeWidthIssues: string[] = [];
for (const sp of drivableSpans) {
  if (!sp.isBridge) continue;
  const minActualW = Math.min(...sp.trimmedPoints.map((p) => p.w));
  const expectedMinW = Math.min(sp.startWidth, sp.endWidth, sp.width) - 0.05;
  if (minActualW < expectedMinW) {
    bridgeWidthIssues.push(
      `${sp.id} (${sp.name}): minW=${minActualW.toFixed(2)}m < expected=${expectedMinW.toFixed(2)}m (base=${sp.width}m)`,
    );
  }
}

// 2. GAPS (junction mouth vs trimmed span endpoints, ramp-to-ground vertical steps)
let maxGapHorizM = 0;
let maxGapVertM = 0;
const gapIssues: string[] = [];

for (const j of graph.junctions) {
  for (const arm of j.arms) {
    const sp = graph.spanMap.get(arm.spanId);
    if (!sp) continue;
    const endPt = arm.atStart ? sp.trimmedPoints[0] : sp.trimmedPoints[sp.trimmedPoints.length - 1];
    const mx = (arm.leftX + arm.rightX) * 0.5;
    const mz = (arm.leftZ + arm.rightZ) * 0.5;
    const dh = Math.hypot(endPt.x - mx, endPt.z - mz);
    const dv = Math.abs(endPt.y - arm.mouthY);
    if (dh > maxGapHorizM) maxGapHorizM = dh;
    if (dv > maxGapVertM) maxGapVertM = dv;
    if (dh > 0.05 || dv > 0.02) {
      gapIssues.push(
        `Junction ${j.nodeId} <-> ${sp.id} (${sp.name}): horiz=${dh.toFixed(3)}m vert=${dv.toFixed(3)}m`,
      );
    }
  }
}

// Check ground-touching endpoints of elevated drivable spans
for (const sp of drivableSpans) {
  if (!sp.isBridge) continue;
  for (const nid of [sp.fromNodeId, sp.toNodeId]) {
    const n = graph.nodes.get(nid);
    if (!n || n.isElevatedOnly) continue;
    const pt = nid === sp.fromNodeId ? sp.points[0] : sp.points[sp.points.length - 1];
    const dv = Math.abs(pt.y - ROAD_WIDTH_CONFIG.groundRoadY);
    if (dv > maxGapVertM) maxGapVertM = dv;
    if (dv > 0.02) {
      gapIssues.push(`Ramp-to-ground ${sp.id} at node ${nid}: vertStep=${dv.toFixed(3)}m`);
    }
  }
}

// 3. GRADES (drivable <= 8.0%)
let maxDrivableGrade = 0;
let maxDrivableGradeLoc = '';
const gradeIssues: string[] = [];

for (const sp of drivableSpans) {
  const pts = sp.points;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const horiz = Math.hypot(b.x - a.x, b.z - a.z);
    if (horiz < 0.05) continue;
    const grade = Math.abs(b.y - a.y) / horiz;
    if (grade > maxDrivableGrade) {
      maxDrivableGrade = grade;
      maxDrivableGradeLoc = `${sp.id} (${sp.name}) at (${((a.x + b.x) * 0.5).toFixed(1)}, ${((a.z + b.z) * 0.5).toFixed(1)})`;
    }
    if (grade > ROAD_WIDTH_CONFIG.maxRampGrade + 0.0005) {
      gradeIssues.push(
        `${sp.id} (${sp.name}) grade=${(grade * 100).toFixed(2)}% over ${horiz.toFixed(1)}m at (${a.x.toFixed(1)}, ${a.z.toFixed(1)})`,
      );
    }
  }
}

// 4. CLEARANCE (all bridge & footbridge decks crossing over ground drivable roads)
let minClearanceM = Infinity;
let minClearanceLoc = '';
const clearanceRecords: string[] = [];
const clearanceIssues: string[] = [];

for (const bw of bridgeSpans) {
  const thickness = bw.walkOnly
    ? ROAD_WIDTH_CONFIG.footbridgeDeckThicknessM
    : ROAD_WIDTH_CONFIG.bridgeDeckThicknessM;
  for (let i = 0; i < bw.points.length - 1; i++) {
    const a = bw.points[i];
    const b = bw.points[i + 1];
    for (const gw of groundDrivableSpans) {
      for (let j = 0; j < gw.points.length - 1; j++) {
        const c = gw.points[j];
        const d = gw.points[j + 1];
        // Ignore shared endpoints (ramp touching ground road)
        if (Math.hypot(a.x - c.x, a.z - c.z) < 0.1 || Math.hypot(a.x - d.x, a.z - d.z) < 0.1) continue;
        if (Math.hypot(b.x - c.x, b.z - c.z) < 0.1 || Math.hypot(b.x - d.x, b.z - d.z) < 0.1) continue;
        const hit = segCross2D(a.x, a.z, b.x, b.z, c.x, c.z, d.x, d.z);
        if (!hit) continue;
        const topY = a.y + (b.y - a.y) * hit.tA;
        const gY = c.y + (d.y - c.y) * hit.tB;
        const soffitY = topY - thickness;
        const clear = soffitY - gY;
        const kind = bw.walkOnly ? 'FOOTBRIDGE' : 'BRIDGE';
        const line = `${kind} ${bw.id} (${bw.name}) over ${gw.id} (${gw.name}) at (${hit.x.toFixed(1)}, ${hit.z.toFixed(1)}): top=${topY.toFixed(2)}m soffit=${soffitY.toFixed(2)}m ground=${gY.toFixed(2)}m clear=${clear.toFixed(2)}m`;
        clearanceRecords.push(line);
        if (clear < minClearanceM) {
          minClearanceM = clear;
          minClearanceLoc = line;
        }
        if (clear < ROAD_WIDTH_CONFIG.minBridgeClearanceM) {
          clearanceIssues.push(line);
        }
      }
    }
  }
}

// 5. MESH vs PHYSICS HEIGHT DIFFERENCES (drivable span midpoints/quarters & junction centres)
let maxMeshPhysDiffM = 0;
let checkedSamples = 0;
const parityIssues: string[] = [];

for (const sp of drivableSpans) {
  const pts = sp.trimmedPoints;
  if (pts.length < 2) continue;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    for (const t of [0.25, 0.5, 0.75]) {
      const mx = a.x + (b.x - a.x) * t;
      const my = a.y + (b.y - a.y) * t;
      const mz = a.z + (b.z - a.z) * t;
      const samp = graph.sampleRideHeight(mx, mz, my);
      const diff = Math.abs(samp.y - my);
      checkedSamples++;
      if (diff > maxMeshPhysDiffM) maxMeshPhysDiffM = diff;
      if (diff > ROAD_WIDTH_CONFIG.maxMeshPhysicsDiffM) {
        parityIssues.push(
          `Span ${sp.id} (${sp.name}) seg ${i} t=${t}: meshY=${my.toFixed(3)}m physY=${samp.y.toFixed(3)}m diff=${diff.toFixed(3)}m`,
        );
      }
    }
  }
}

for (const j of graph.junctions) {
  if (j.walkOnly) continue;
  const samp = graph.sampleRideHeight(j.x, j.z, j.y);
  const diff = Math.abs(samp.y - j.y);
  checkedSamples++;
  if (diff > maxMeshPhysDiffM) maxMeshPhysDiffM = diff;
  if (diff > ROAD_WIDTH_CONFIG.maxMeshPhysicsDiffM) {
    parityIssues.push(
      `Junction ${j.nodeId}: meshY=${j.y.toFixed(3)}m physY=${samp.y.toFixed(3)}m diff=${diff.toFixed(3)}m`,
    );
  }
}

// 6. SEQUENTIAL DRIVING SMOOTHNESS (catches staircase jumps using previous-frame prevY!)
let maxSeqBumpM = 0;
const seqBumpIssues: string[] = [];
for (const sp of drivableSpans) {
  let prevY: number | null = null;
  const pts = sp.trimmedPoints;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.max(1, Math.ceil(len / 0.5));
    const stepDs = Math.max(0.1, len / steps);
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const x = a.x + (b.x - a.x) * t;
      const z = a.z + (b.z - a.z) * t;
      const yExp = a.y + (b.y - a.y) * t;
      const samp = graph.sampleRideHeight(x, z, prevY ?? yExp);
      if (prevY !== null) {
        const dy = Math.abs(samp.y - prevY);
        const allowedDy = sp.isBridge ? stepDs * 0.14 + 0.04 : 0.045;
        if (dy > allowedDy) {
          if (dy > maxSeqBumpM) maxSeqBumpM = dy;
          seqBumpIssues.push(
            `${sp.id} (${sp.name}): ${prevY.toFixed(3)}m -> ${samp.y.toFixed(3)}m (step=${dy.toFixed(3)}m) at (${x.toFixed(1)}, ${z.toFixed(1)})`,
          );
        }
      }
      prevY = samp.y;
    }
  }
}

// 7. PASS-THROUGH & JUNCTION INTEGRITY (self-intersecting junctions, holes, bridge pass-throughs & lateral deck checks)
let junSelfIntersect = 0;
let junHoles = 0;
let spanHoles = 0;
let bridgePassThroughs = 0;
const integritySamples: string[] = [];

for (const j of graph.junctions) {
  const p = j.polygon;
  if (!p || p.length < 3) {
    junHoles++;
    if (integritySamples.length < 10) integritySamples.push(`Junction ${j.nodeId} invalid polygon (<3 pts)`);
    continue;
  }
  let si = false;
  for (let i = 0; i < p.length && !si; i++) {
    const a = p[i];
    const b = p[(i + 1) % p.length];
    for (let k = i + 2; k < p.length; k++) {
      if (i === 0 && k === p.length - 1) continue;
      const c = p[k];
      const d = p[(k + 1) % p.length];
      if (segCross2D(a.x, a.z, b.x, b.z, c.x, c.z, d.x, d.z)) {
        si = true;
        break;
      }
    }
  }
  if (si) {
    junSelfIntersect++;
    if (integritySamples.length < 10) integritySamples.push(`Junction ${j.nodeId} self-intersects`);
  }
  if (!j.walkOnly) {
    const r0 = graph.sampleRideHeight(j.x, j.z, j.y);
    if (!r0.onRoad || Math.abs(r0.y - j.y) > 0.35) {
      junHoles++;
      if (integritySamples.length < 10) integritySamples.push(`Junction ${j.nodeId} center hole (exp=${j.y.toFixed(2)} got=${r0.y.toFixed(2)})`);
    }
  }
}

for (const sp of drivableSpans) {
  const pts = sp.trimmedPoints;
  if (pts.length < 2) continue;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    if (len < 0.2) continue;
    const nx = -(b.z - a.z) / len;
    const nz = (b.x - a.x) / len;
    const steps = Math.max(2, Math.ceil(len / 4));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const x = a.x + (b.x - a.x) * t;
      const z = a.z + (b.z - a.z) * t;
      const y = a.y + (b.y - a.y) * t;
      const w = a.w + (b.w - a.w) * t;
      const r = graph.sampleRideHeight(x, z, y);
      if (!r.onRoad) {
        spanHoles++;
        if (integritySamples.length < 10) integritySamples.push(`Span ${sp.id} hole at (${x.toFixed(1)}, ${z.toFixed(1)})`);
      } else if (sp.isBridge && y > 1.5 && Math.abs(r.y - y) > 0.5) {
        bridgePassThroughs++;
        if (integritySamples.length < 10) integritySamples.push(`Bridge ${sp.id} height jump exp=${y.toFixed(2)} got=${r.y.toFixed(2)} (${r.spanId})`);
      }
      if (sp.isBridge && y > 1.5) {
        for (const frac of [-0.42, 0.42]) {
          const lr = graph.sampleRideHeight(x + nx * w * frac, z + nz * w * frac, y);
          if (!lr.onRoad || Math.abs(lr.y - y) > 0.5) {
            bridgePassThroughs++;
            if (integritySamples.length < 10) integritySamples.push(`Bridge ${sp.id} lateral(${frac}) exp=${y.toFixed(2)} got=${lr.y.toFixed(2)} onRoad=${lr.onRoad}`);
          }
        }
      }
    }
  }
}

// Print report
console.log('\n--- CHECK RESULTS ---');
console.log(
  `1. OVERLAPS (ground same-layer non-junction): ${groundOverlapIssues.length === 0 ? 'PASS' : 'WARN'} (${groundOverlapIssues.length} pairs)`,
);
for (const o of groundOverlapIssues.slice(0, 15)) {
  console.log(`   - ${o.a} (${o.nameA}) vs ${o.b} (${o.nameB}) sep=${o.sepM}m need=${o.needM}m at (${o.x}, ${o.z})`);
}
if (groundOverlapIssues.length > 15) console.log(`   ... +${groundOverlapIssues.length - 15} more`);
console.log(`   (Twin parallel bridge decks merged at full width: ${twinBridgeDecks.length} pairs)`);
for (const tb of twinBridgeDecks) console.log(`   - TWIN DECK: ${tb}`);

console.log(
  `1b. BRIDGE WIDTHS (full +2m preserved): ${bridgeWidthIssues.length === 0 ? 'PASS' : 'FAIL'} (${bridgeWidthIssues.length} narrowed bridges)`,
);
for (const bw of bridgeWidthIssues) console.log(`   - ${bw}`);

console.log(
  `2. GAPS (max horiz=${maxGapHorizM.toFixed(3)}m, max vert=${maxGapVertM.toFixed(3)}m): ${gapIssues.length === 0 ? 'PASS' : 'FAIL'} (${gapIssues.length} issues)`,
);
for (const g of gapIssues.slice(0, 10)) console.log(`   - ${g}`);

console.log(
  `3. GRADES (max drivable=${(maxDrivableGrade * 100).toFixed(2)}% on ${maxDrivableGradeLoc}): ${gradeIssues.length === 0 ? 'PASS' : 'FAIL'} (${gradeIssues.length} segments > 8.0%)`,
);
for (const g of gradeIssues.slice(0, 10)) console.log(`   - ${g}`);

console.log(
  `4. CLEARANCE (${clearanceRecords.length} crossings checked, min=${Number.isFinite(minClearanceM) ? `${minClearanceM.toFixed(2)}m` : 'n/a'}): ${clearanceIssues.length === 0 ? 'PASS' : 'FAIL'} (${clearanceIssues.length} < ${ROAD_WIDTH_CONFIG.minBridgeClearanceM}m)`,
);
for (const r of clearanceRecords) console.log(`   - ${r}`);
if (clearanceIssues.length > 0) console.log(`   FAILURES: ${clearanceIssues.length}`);

console.log(
  `5. MESH/PHYSICS HEIGHT PARITY (${checkedSamples} samples, maxDiff=${maxMeshPhysDiffM.toFixed(4)}m): ${parityIssues.length === 0 ? 'PASS' : 'FAIL'} (${parityIssues.length} > ${ROAD_WIDTH_CONFIG.maxMeshPhysicsDiffM}m)`,
);
for (const p of parityIssues.slice(0, 10)) console.log(`   - ${p}`);

console.log(
  `6. DRIVING SMOOTHNESS (0.5m sequential prevY trace, maxStep=${maxSeqBumpM.toFixed(3)}m): ${seqBumpIssues.length === 0 ? 'PASS' : 'WARN'} (${seqBumpIssues.length} bumps)`,
);
for (const sb of seqBumpIssues.slice(0, 10)) console.log(`   - ${sb}`);

const integrityFailCount = junSelfIntersect + junHoles + spanHoles + bridgePassThroughs;
console.log(
  `7. PASS-THROUGH & JUNCTION INTEGRITY: ${integrityFailCount === 0 ? 'PASS' : 'FAIL'} (junSelfIntersect=${junSelfIntersect}, junHoles=${junHoles}, spanHoles=${spanHoles}, bridgePassThroughs=${bridgePassThroughs})`,
);
for (const msg of integritySamples) console.log(`   - ${msg}`);

console.log(`\n--- NARROWED STRETCHES (${graph.narrowedStretches.length}) ---`);
for (const ns of graph.narrowedStretches.slice(0, 20)) {
  console.log(
    `   - ${ns.spanId} way=${ns.wayId} "${ns.name}" (${ns.highway}): ${ns.originalWidthM}m -> ${ns.narrowedWidthM}m over ${ns.lengthM}m at (${ns.x}, ${ns.z}) [near ${ns.overlapsSpanId} "${ns.overlapsName}"]${ns.clampedAtMinWidth ? ' [CLAMPED AT MIN]' : ''}`,
  );
}
if (graph.narrowedStretches.length > 20) {
  console.log(`   ... +${graph.narrowedStretches.length - 20} more`);
}

console.log(`\n--- SHORT RAMP CONNECTOR WAYS (${graph.insufficientRamps.length}) ---`);
for (const ir of graph.insufficientRamps) {
  console.log(
    `   - ${ir.spanId} way=${ir.wayId} "${ir.name}" (${ir.highway}): wayLen=${ir.availableLengthM.toFixed(1)}m < ${ir.requiredLengthM}m (continuesOntoNext=${ir.continuesOntoConnectedSpan}, topYAtWayEnd=${ir.maxAchievableTopY.toFixed(2)}m)`,
  );
}

const hasFatalFail =
  bridgeWidthIssues.length > 0 ||
  gapIssues.length > 0 ||
  gradeIssues.length > 0 ||
  clearanceIssues.length > 0 ||
  parityIssues.length > 0 ||
  integrityFailCount > 0;
console.log(`\nOVERALL: ${hasFatalFail ? 'FAIL' : groundOverlapIssues.length > 0 ? 'PASS WITH UNSEPARABLE AT-GRADE OVERLAPS (centre lines kept fixed)' : 'PASS'}`);
if (minClearanceLoc) {
  console.log(`Lowest crossing: ${minClearanceLoc}`);
}
process.exit(hasFatalFail ? 1 : 0);
