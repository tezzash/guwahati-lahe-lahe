import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const roadsRaw = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/osm_roads_raw.json'), 'utf8'));
const waterRaw = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/osm_water_raw.json'), 'utf8'));
const brahmaEastRaw = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/osm_brahma_east.json'), 'utf8'));

// Real Guwahati GPS -> Three.js World projection (+X East, -Z North, +Z South)
// Scale 0.14 = ~1:7.14 linear scale (18 km real width -> 2,520 m inside 3,540 m valley)
const LAT0 = 26.165;
const LON0 = 91.745;
const M_PER_DEG_LAT = 110790;
const M_PER_DEG_LON = 111320 * Math.cos((LAT0 * Math.PI) / 180);
const SCALE = 0.14;
const CLIP_X = 1480;
const CLIP_Z = 1080;

const r1 = (v) => Math.round(v * 10) / 10;
const proj = (lat, lon) => ({
  x: r1((lon - LON0) * M_PER_DEG_LON * SCALE),
  z: r1(-(lat - LAT0) * M_PER_DEG_LAT * SCALE),
});

// ---------------------------------------------------------------------------
// 1. Extract real Brahmaputra River north/south shoreline curves from OSM
// ---------------------------------------------------------------------------
const riverPts = [];
for (const doc of [waterRaw, brahmaEastRaw]) {
  for (const el of doc.elements) {
    if (el.type === 'relation' && el.tags?.natural === 'water' && el.tags?.water === 'river') {
      for (const m of el.members || []) {
        if (m.role !== 'outer' || !m.geometry) continue;
        for (const g of m.geometry) {
          const p = proj(g.lat, g.lon);
          if (p.x >= -1900 && p.x <= 1900 && p.z >= -1600 && p.z <= 260) {
            riverPts.push(p);
          }
        }
      }
    }
  }
}

const rawBins = [];
for (let x = -1800; x <= 1800; x += 100) {
  const bin = riverPts.filter((p) => p.x >= x - 95 && p.x <= x + 95);
  if (bin.length >= 4) {
    const zs = bin.map((p) => p.z).sort((a, b) => a - b);
    const northZ = zs[Math.floor(zs.length * 0.02)];
    const southZ = zs[Math.min(zs.length - 1, Math.ceil(zs.length * 0.98))];
    if (southZ - northZ >= 100) rawBins.push({ x, northZ, southZ });
  }
}

function interpRiver(bins, targetX, key) {
  if (targetX <= bins[0].x) return bins[0][key];
  if (targetX >= bins[bins.length - 1].x) return bins[bins.length - 1][key];
  for (let i = 0; i < bins.length - 1; i++) {
    const a = bins[i];
    const b = bins[i + 1];
    if (targetX >= a.x && targetX <= b.x) {
      const f = (targetX - a.x) / Math.max(1, b.x - a.x);
      return a[key] + (b[key] - a[key]) * f;
    }
  }
  return bins[bins.length - 1][key];
}

const baseProfile = [];
for (let x = -1800; x <= 1800; x += 100) {
  baseProfile.push({
    x,
    northZ: interpRiver(rawBins, x, 'northZ'),
    southZ: interpRiver(rawBins, x, 'southZ'),
  });
}

const riverProfile = baseProfile.map((p, i) => {
  const prev = baseProfile[Math.max(0, i - 1)];
  const next = baseProfile[Math.min(baseProfile.length - 1, i + 1)];
  return [
    p.x,
    r1(prev.northZ * 0.25 + p.northZ * 0.5 + next.northZ * 0.25),
    r1(prev.southZ * 0.25 + p.southZ * 0.5 + next.southZ * 0.25),
  ];
});

function getRiverBoundsAt(x) {
  if (x <= riverProfile[0][0]) return { northZ: riverProfile[0][1], southZ: riverProfile[0][2] };
  const last = riverProfile[riverProfile.length - 1];
  if (x >= last[0]) return { northZ: last[1], southZ: last[2] };
  for (let i = 0; i < riverProfile.length - 1; i++) {
    const a = riverProfile[i];
    const b = riverProfile[i + 1];
    if (x >= a[0] && x <= b[0]) {
      const f = (x - a[0]) / (b[0] - a[0]);
      return {
        northZ: a[1] + (b[1] - a[1]) * f,
        southZ: a[2] + (b[2] - a[2]) * f,
      };
    }
  }
  return { northZ: last[1], southZ: last[2] };
}

// ---------------------------------------------------------------------------
// 2. Parse OSM road ways & classify road surface, width, lanes, bridge/flyover
// ---------------------------------------------------------------------------
const osmNodeMap = new Map();
for (const el of roadsRaw.elements) {
  if (el.type === 'node') {
    const p = proj(el.lat, el.lon);
    osmNodeMap.set(el.id, { id: el.id, x: p.x, z: p.z });
  }
}

const MAJOR_BRIDGE_MATCH = [
  { key: 'saraighat_span', match: (n) => /^saraighat bridge$/i.test(n) },
  { key: 'new_saraighat_span', match: (n) => /new saraighat bridge/i.test(n) },
  { key: 'kbv_setu_span', match: (n) => /kumar bhaskar varma setu/i.test(n) },
];

const FLYOVER_NAME_RE = /flyover|overbridge/i;

function classifyWay(w) {
  const t = w.tags || {};
  const hw = t.highway || 'tertiary';
  const name = (t.name || t.ref || '').trim();
  const isBridgeTag = t.bridge && t.bridge !== 'no';
  const layer = parseInt(t.layer || '0', 10) || 0;
  const oneway = t.oneway === 'yes' || t.oneway === '1' || hw.endsWith('_link');

  for (const b of MAJOR_BRIDGE_MATCH) {
    if (b.match(name)) {
      const width = b.key === 'kbv_setu_span' ? 15.6 : b.key === 'saraighat_span' ? 13.6 : 12.2;
      const lanes = b.key === 'kbv_setu_span' ? 6 : b.key === 'saraighat_span' ? 4 : 3;
      return { surface: 'bridge', width, lanes, sidewalkWidth: 1.6, speedLimit: 32, elevated: true, majorBridge: b.key };
    }
  }

  if ((isBridgeTag || layer >= 1) && (FLYOVER_NAME_RE.test(name) || hw === 'trunk' || hw === 'primary' || hw === 'secondary')) {
    const pts = (w.nodes || []).map((id) => osmNodeMap.get(id)).filter(Boolean);
    const overRiver = pts.some((p) => {
      const rb = getRiverBoundsAt(p.x);
      return p.z > rb.northZ + 12 && p.z < rb.southZ - 12;
    });
    if (overRiver) {
      return { surface: 'bridge', width: 12.4, lanes: 4, sidewalkWidth: 1.4, speedLimit: 32, elevated: true, majorBridge: null };
    }
    if (FLYOVER_NAME_RE.test(name)) {
      return {
        surface: 'flyover',
        width: oneway ? 8.2 : 11.4,
        lanes: oneway ? 2 : 4,
        sidewalkWidth: 0.75,
        speedLimit: 34,
        elevated: true,
        majorBridge: null,
      };
    }
  }

  if (/pandu kamakhya|kamakhya/i.test(name)) {
    return { surface: 'hill', width: 9.2, lanes: 2, sidewalkWidth: 1.6, speedLimit: 16, elevated: false, majorBridge: null };
  }
  if (hw === 'motorway' || hw === 'trunk') {
    return {
      surface: 'divided',
      width: oneway ? 9.6 : 16.4,
      lanes: oneway ? 2 : 4,
      sidewalkWidth: 1.8,
      speedLimit: 34,
      elevated: false,
      majorBridge: null,
    };
  }
  if (hw === 'primary') {
    return {
      surface: oneway ? 'arterial' : 'divided',
      width: oneway ? 9.4 : 15.6,
      lanes: oneway ? 2 : 4,
      sidewalkWidth: 2.2,
      speedLimit: 26,
      elevated: false,
      majorBridge: null,
    };
  }
  if (hw === 'secondary') {
    return {
      surface: /fancy|beltola|paltan/i.test(name) ? 'market' : 'arterial',
      width: oneway ? 8.8 : 12.8,
      lanes: 2,
      sidewalkWidth: 2.2,
      speedLimit: 22,
      elevated: false,
      majorBridge: null,
    };
  }
  if (hw.endsWith('_link')) {
    return { surface: 'arterial', width: 8.6, lanes: 2, sidewalkWidth: 1.2, speedLimit: 22, elevated: false, majorBridge: null };
  }
  return {
    surface: /fancy|bazaar|bazar|market/i.test(name) ? 'market' : 'arterial',
    width: oneway ? 8.4 : 11.4,
    lanes: 2,
    sidewalkWidth: 1.8,
    speedLimit: 20,
    elevated: false,
    majorBridge: null,
  };
}

// Keep ways strictly inside playable clip bounds
const rawWays = [];
for (const el of roadsRaw.elements) {
  if (el.type !== 'way' || !el.nodes || el.nodes.length < 2) continue;
  const hw = el.tags?.highway;
  if (!hw) continue;
  const cls = classifyWay(el);
  const name = (el.tags?.name || el.tags?.ref || hw).trim();
  let run = [];
  for (const nid of el.nodes) {
    const n = osmNodeMap.get(nid);
    if (!n) continue;
    if (Math.abs(n.x) <= CLIP_X && Math.abs(n.z) <= CLIP_Z) {
      run.push(nid);
    } else {
      if (run.length >= 2) rawWays.push({ osmId: el.id, name, hw, ...cls, nodes: run });
      run = [];
    }
  }
  if (run.length >= 2) rawWays.push({ osmId: el.id, name, hw, ...cls, nodes: run });
}

// ---------------------------------------------------------------------------
// 3. Split at true shared OSM junctions + Ramer-Douglas-Peucker curves
// ---------------------------------------------------------------------------
const nodeUseCount = new Map();
for (const w of rawWays) {
  for (let i = 0; i < w.nodes.length; i++) {
    const nid = w.nodes[i];
    const add = i === 0 || i === w.nodes.length - 1 ? 2 : 1;
    nodeUseCount.set(nid, (nodeUseCount.get(nid) || 0) + add);
  }
}

function rdp(pts, eps) {
  if (pts.length <= 2) return pts;
  const a = pts[0];
  const b = pts[pts.length - 1];
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = Math.hypot(dx, dz) || 1;
  let maxD = -1;
  let idx = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i];
    const d = Math.abs((p.x - a.x) * -dz + (p.z - a.z) * dx) / len;
    if (d > maxD) {
      maxD = d;
      idx = i;
    }
  }
  if (maxD > eps) {
    const left = rdp(pts.slice(0, idx + 1), eps);
    const right = rdp(pts.slice(idx), eps);
    return [...left.slice(0, -1), ...right];
  }
  return [a, b];
}

function polyLen(pts) {
  let l = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    l += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z);
  }
  return l;
}

let segments = [];
for (const w of rawWays) {
  let seg = [w.nodes[0]];
  for (let i = 1; i < w.nodes.length; i++) {
    const nid = w.nodes[i];
    seg.push(nid);
    const isBreak = i === w.nodes.length - 1 || (nodeUseCount.get(nid) || 0) >= 2;
    if (isBreak && seg.length >= 2) {
      const pts = seg.map((id) => {
        const n = osmNodeMap.get(id);
        return { x: n.x, z: n.z };
      });
      const simp = rdp(pts, 2.2);
      const from = seg[0];
      const to = seg[seg.length - 1];
      if (from !== to && polyLen(simp) >= 0.5) {
        segments.push({
          fromOsm: from,
          toOsm: to,
          name: w.name,
          hw: w.hw,
          surface: w.surface,
          width: w.width,
          lanes: w.lanes,
          sidewalkWidth: w.sidewalkWidth,
          speedLimit: w.speedLimit,
          elevated: w.elevated,
          majorBridge: w.majorBridge,
          pts: simp,
          osmId: w.osmId,
        });
      }
      seg = [nid];
    }
  }
}

// Keep non-bridge roads strictly out of the deep Brahmaputra water channel
segments = segments.filter((s) => {
  if (s.surface === 'bridge' || s.majorBridge || s.surface === 'flyover') return true;
  let wet = 0;
  for (const p of s.pts) {
    const rb = getRiverBoundsAt(p.x);
    if (p.z > rb.northZ + 20 && p.z < rb.southZ - 20) wet++;
  }
  return wet <= Math.floor(s.pts.length * 0.5);
});

// Merge degree-2 chains smoothly
function mergeDegree2(segs) {
  let changed = true;
  let list = segs.map((s, idx) => ({ ...s, _id: idx }));
  while (changed) {
    changed = false;
    const adj = new Map();
    for (const s of list) {
      if (!adj.has(s.fromOsm)) adj.set(s.fromOsm, []);
      if (!adj.has(s.toOsm)) adj.set(s.toOsm, []);
      adj.get(s.fromOsm).push(s);
      adj.get(s.toOsm).push(s);
    }
    const removed = new Set();
    const added = [];
    for (const [nid, inc] of adj.entries()) {
      if (inc.length !== 2) continue;
      const [a, b] = inc;
      if (removed.has(a._id) || removed.has(b._id) || a._id === b._id) continue;
      if (a.elevated !== b.elevated) continue;
      if (a.surface !== b.surface) continue;
      if (a.majorBridge !== b.majorBridge) continue;
      if (a.pts.length + b.pts.length > 42) continue;
      const aPts = a.toOsm === nid ? a.pts : [...a.pts].reverse();
      const bPts = b.fromOsm === nid ? b.pts : [...b.pts].reverse();
      const aStart = a.toOsm === nid ? a.fromOsm : a.toOsm;
      const bEnd = b.fromOsm === nid ? b.toOsm : b.fromOsm;
      if (aStart === bEnd) continue;
      removed.add(a._id);
      removed.add(b._id);
      added.push({
        ...a,
        _id: Math.random(),
        fromOsm: aStart,
        toOsm: bEnd,
        pts: rdp([...aPts, ...bPts.slice(1)], 2.2),
        width: Math.max(a.width, b.width),
        lanes: Math.max(a.lanes, b.lanes),
        name: a.name.length >= b.name.length ? a.name : b.name,
      });
      changed = true;
      break;
    }
    if (changed) list = [...list.filter((s) => !removed.has(s._id)), ...added];
  }
  return list;
}

segments = mergeDegree2(segments);

// Collapse duplicate parallel edges between identical node pairs
{
  const bestByPair = new Map();
  for (const s of segments) {
    const a = Math.min(s.fromOsm, s.toOsm);
    const b = Math.max(s.fromOsm, s.toOsm);
    const k = `${a}_${b}_${s.elevated ? 1 : 0}`;
    const prev = bestByPair.get(k);
    if (!prev || s.width > prev.width) bestByPair.set(k, s);
  }
  segments = [...bestByPair.values()];
}

function keepGiantComponent(segs) {
  const adj = new Map();
  for (const s of segs) {
    if (!adj.has(s.fromOsm)) adj.set(s.fromOsm, new Set());
    if (!adj.has(s.toOsm)) adj.set(s.toOsm, new Set());
    adj.get(s.fromOsm).add(s.toOsm);
    adj.get(s.toOsm).add(s.fromOsm);
  }
  const visited = new Set();
  let best = new Set();
  for (const st of adj.keys()) {
    if (visited.has(st)) continue;
    const comp = new Set([st]);
    const q = [st];
    visited.add(st);
    while (q.length) {
      const u = q.shift();
      for (const v of adj.get(u) || []) {
        if (!visited.has(v)) {
          visited.add(v);
          comp.add(v);
          q.push(v);
        }
      }
    }
    if (comp.size > best.size) best = comp;
  }
  return segs.filter((s) => best.has(s.fromOsm) && best.has(s.toOsm));
}

function pruneDeadEnds(segs) {
  let list = segs;
  while (true) {
    const deg = new Map();
    for (const s of list) {
      deg.set(s.fromOsm, (deg.get(s.fromOsm) || 0) + 1);
      deg.set(s.toOsm, (deg.get(s.toOsm) || 0) + 1);
    }
    const next = list.filter((s) => s.majorBridge || ((deg.get(s.fromOsm) || 0) >= 2 && (deg.get(s.toOsm) || 0) >= 2));
    if (next.length === list.length) break;
    list = next;
  }
  return list;
}

segments = keepGiantComponent(segments);
segments = pruneDeadEnds(segments);
segments = keepGiantComponent(segments);
segments = mergeDegree2(segments);

// District naming helper matching real projected Guwahati coordinates
function districtAt(x, z) {
  const rb = getRiverBoundsAt(x);
  if (z < rb.northZ - 12) return 'North Bank';
  if (x < -860) return 'Gauhati University';
  if (x < -440 && z < 80 && z > -140) return 'Nilachal Hill';
  if (x < -380 && z >= -180 && z < 260) return 'Maligaon';
  if (x < -120 && z < -40) return 'Bharalumukh';
  if (x < 25 && z >= -360 && z < -120) return 'Fancy Bazaar';
  if (x >= -10 && x < 240 && z >= -390 && z < -200) return 'Pan Bazaar';
  if (x >= 200 && z < -340) return 'Uzan Bazaar';
  if (x >= 680 && z < -40) return 'Noonmati · Refinery';
  if (x >= 460 && z >= 620) return 'Basistha Temple';
  if (x >= 420 && z >= 420 && z < 650) return 'Beltola Bazaar';
  if (x >= 820 && z >= 320 && z < 680) return 'Kalakshetra';
  if (x >= 480 && z >= 220 && z < 500) return 'Dispur';
  if (x >= 200 && x < 640 && z >= -60 && z < 320) return 'G.S. Road';
  if (x >= 240 && z >= -320 && z < 40) return 'Zoo Road';
  if (z >= 450 && x < 420) return 'Southern Bypass';
  return 'Paltan Bazaar';
}

// ---------------------------------------------------------------------------
// 4. Re-index nodes cleanly & compute realistic node types & heights
// ---------------------------------------------------------------------------
const osmToId = new Map();
const nodes = [];
const degMap = new Map();
const elevatedAdj = new Map();
const groundAdj = new Map();

for (const s of segments) {
  degMap.set(s.fromOsm, (degMap.get(s.fromOsm) || 0) + 1);
  degMap.set(s.toOsm, (degMap.get(s.toOsm) || 0) + 1);
  for (const nid of [s.fromOsm, s.toOsm]) {
    if (s.elevated) elevatedAdj.set(nid, (elevatedAdj.get(nid) || 0) + 1);
    else groundAdj.set(nid, (groundAdj.get(nid) || 0) + 1);
  }
}

function getNodeId(osmId) {
  if (!osmToId.has(osmId)) {
    const idx = nodes.length;
    const id = `n${idx}`;
    osmToId.set(osmId, id);
    const pt = osmNodeMap.get(osmId);
    const deg = degMap.get(osmId) || 0;
    const hasElev = (elevatedAdj.get(osmId) || 0) > 0;
    const hasGnd = (groundAdj.get(osmId) || 0) > 0;
    let type = 'junction';
    if (hasElev && hasGnd) type = 'approach';
    else if (deg >= 5) type = 'rotary';
    nodes.push({
      id,
      x: pt.x,
      z: pt.z,
      y: 0,
      type,
      district: districtAt(pt.x, pt.z),
    });
  }
  return osmToId.get(osmId);
}

// Ensure every river bridge keeps its exact canonical ID (pick longest segment for each)
const canonicalUsed = new Set();
const longestByBridge = new Map();
for (const s of segments) {
  if (!s.majorBridge) continue;
  const len = polyLen(s.pts);
  const prev = longestByBridge.get(s.majorBridge);
  if (!prev || len > prev.len) longestByBridge.set(s.majorBridge, { s, len });
}

// Cleanly assign elevation heights for river bridges and urban flyovers
const edges = [];
const flyoverEdgeIds = [];
let eIdx = 0;

for (const s of segments) {
  const from = getNodeId(s.fromOsm);
  const to = getNodeId(s.toOsm);

  let id;
  if (s.majorBridge && longestByBridge.get(s.majorBridge)?.s === s && !canonicalUsed.has(s.majorBridge)) {
    id = s.majorBridge;
    canonicalUsed.add(id);
  } else {
    id = `e${eIdx++}`;
  }

  const innerPts = s.pts.slice(1, -1);
  let midPoints;

  if (s.surface === 'bridge') {
    const isKbv = s.majorBridge === 'kbv_setu_span' || /bhaskar/i.test(s.name);
    const crestY = isKbv ? 18.6 : 17.4;
    const edgeY = 12.6;
    // Always produce smooth arched profile over Brahmaputra
    if (innerPts.length >= 2) {
      midPoints = innerPts.map((p, idx) => {
        const t = (idx + 1) / (innerPts.length + 1);
        const arch = Math.sin(t * Math.PI);
        return { x: p.x, z: p.z, y: r1(edgeY + (crestY - edgeY) * arch) };
      });
    } else {
      const a = s.pts[0];
      const b = s.pts[s.pts.length - 1];
      midPoints = [0.22, 0.5, 0.78].map((t) => {
        const arch = Math.sin(t * Math.PI);
        return {
          x: r1(a.x + (b.x - a.x) * t),
          z: r1(a.z + (b.z - a.z) * t),
          y: r1(edgeY + (crestY - edgeY) * arch),
        };
      });
    }
  } else if (s.surface === 'flyover') {
    // Only give elevated soffit deck to flyover spans >= 42m so short connectors ramp gracefully
    const totalLen = polyLen(s.pts);
    const peakY = totalLen >= 110 ? 9.2 : totalLen >= 55 ? 8.8 : 7.6;
    if (innerPts.length >= 2) {
      midPoints = innerPts.map((p, idx) => {
        const t = (idx + 1) / (innerPts.length + 1);
        const arch = Math.pow(Math.sin(t * Math.PI), 0.75);
        return { x: p.x, z: p.z, y: r1(peakY * arch) };
      });
    } else {
      const a = s.pts[0];
      const b = s.pts[s.pts.length - 1];
      midPoints = [0.25, 0.5, 0.75].map((t) => {
        const arch = Math.pow(Math.sin(t * Math.PI), 0.75);
        return {
          x: r1(a.x + (b.x - a.x) * t),
          z: r1(a.z + (b.z - a.z) * t),
          y: r1(peakY * arch),
        };
      });
    }
    if (totalLen >= 48) flyoverEdgeIds.push(id);
  } else if (innerPts.length > 0) {
    midPoints = innerPts.map((p) => ({ x: p.x, z: p.z, y: 0 }));
  }

  // Build concise clean edge object
  const edgeObj = {
    id,
    name: s.name,
    from,
    to,
    width: r1(s.width),
    lanes: s.lanes,
    sidewalkWidth: r1(s.sidewalkWidth),
    surface: s.surface,
    speedLimit: s.speedLimit,
    ...(s.elevated ? { elevated: true } : {}),
    ...(midPoints && midPoints.length > 0 ? { midPoints } : {}),
  };
  edges.push(edgeObj);
}

// Raise river bridge endpoint nodes smoothly (Wait: keep nodes that touch ground at y=0, ONLY raise pure bridge-only nodes)
for (const e of edges) {
  if (e.surface !== 'bridge') continue;
  for (const nid of [e.from, e.to]) {
    const n = nodes.find((nd) => nd.id === nid);
    if (!n) continue;
    const touchesGround = edges.some((o) => !o.elevated && (o.from === nid || o.to === nid));
    if (!touchesGround) n.y = 9.2;
  }
}

// ---------------------------------------------------------------------------
// 5. Pick 24 real major Guwahati Chariali signal intersections cleanly spaced!
// ---------------------------------------------------------------------------
const nodeById = new Map(nodes.map((n) => [n.id, n]));
const nodeDeg = new Map();
const nodeHasElev = new Set();
for (const e of edges) {
  nodeDeg.set(e.from, (nodeDeg.get(e.from) || 0) + 1);
  nodeDeg.set(e.to, (nodeDeg.get(e.to) || 0) + 1);
  if (e.elevated) {
    nodeHasElev.add(e.from);
    nodeHasElev.add(e.to);
  }
}

const candidates = nodes
  .filter((n) => {
    if (n.type === 'rotary' || nodeHasElev.has(n.id)) return false;
    const deg = nodeDeg.get(n.id) || 0;
    if (deg < 3) return false;
    const rb = getRiverBoundsAt(n.x);
    if (n.z > rb.northZ - 12 && n.z < rb.southZ + 12) return false;
    return true;
  })
  .sort((a, b) => (nodeDeg.get(b.id) || 0) - (nodeDeg.get(a.id) || 0));

const chosenSignals = [];
for (const n of candidates) {
  if (chosenSignals.length >= 24) break;
  if (chosenSignals.some((c) => Math.hypot(c.x - n.x, c.z - n.z) < 150)) continue;
  n.type = 'signal';
  n.signalGroup = `sig_${chosenSignals.length}`;
  chosenSignals.push(n);
}

// Find iconic named flyover edges for Ganheshguri, Sixmile, Noonmati, Nilachal/Maligaon, Zoo Rd
function findLongestMatching(re) {
  let best = null;
  let bestLen = -1;
  for (const e of edges) {
    if (e.surface !== 'flyover') continue;
    if (!re.test(e.name)) continue;
    const a = nodeById.get(e.from);
    const b = nodeById.get(e.to);
    const pts = [a, ...(e.midPoints || []), b];
    const len = polyLen(pts);
    if (len > bestLen) {
      bestLen = len;
      best = e.id;
    }
  }
  return best;
}

const keyFlyovers = {
  ganeshguri: findLongestMatching(/ganeshguri/i),
  maligaon: findLongestMatching(/maligaon/i),
  zoo: findLongestMatching(/zoo road/i),
  noonmati: findLongestMatching(/noonmati/i),
  sixmile: findLongestMatching(/sixmile|six mile/i),
  basistha: findLongestMatching(/basistha/i),
  dispur: findLongestMatching(/dispur|supermarket/i),
  bhangagarh: findLongestMatching(/bhangagarh/i),
  khanapara: findLongestMatching(/khanapara/i),
};

// Pick real OSM anchor coordinates for landmarks & spawn
const landmarks = {
  kamakhya: proj(26.16511, 91.70593),
  umananda: proj(26.19653, 91.74498),
  dighalipukhuri: { cx: 86.7, cz: -351.1, hw: 24.0, hd: 40.0 },
  ropewayLower: proj(26.1899, 91.7466),
  ropewayPylon: proj(26.1965, 91.7446),
  ropewayUpper: proj(26.2055, 91.7419),
  ferrySouth: proj(26.1904, 91.7495),
  ferryUmananda: proj(26.1956, 91.7458),
  paltan: proj(26.1820, 91.7505),
  fancy: proj(26.1846, 91.7376),
  panBazaar: proj(26.1865, 91.7484),
  uzan: proj(26.1908, 91.7545),
  highCourt: proj(26.19125, 91.75135),
  planetarium: proj(26.19148, 91.75198),
  guCampus: proj(26.15351, 91.66469),
  dispur: proj(26.14245, 91.79007),
  kalakshetra: proj(26.13112, 91.82328),
  noonmati: proj(26.18363, 91.81303),
  basistha: proj(26.11215, 91.79779),
  beltola: proj(26.1282, 91.7985),
  isbtLokhra: proj(26.11610, 91.72177),
  isbtKhanapara: proj(26.11893, 91.82253),
  ganeshguri: proj(26.1508, 91.7845),
  sixmile: proj(26.1312, 91.8058),
  maligaon: proj(26.1592, 91.6986),
};

// Choose spawn node closest to Paltan / Pan Bazaar ground road
const spawnNode = nodes
  .filter((n) => !nodeHasElev.has(n.id))
  .reduce((best, n) => {
    const d = Math.hypot(n.x - landmarks.panBazaar.x, n.z - landmarks.panBazaar.z);
    return d < best.d ? { n, d } : best;
  }, { n: nodes[0], d: Infinity }).n;

// Write clean TypeScript module src/game/osmGuwahatiData.ts
const outPath = path.join(ROOT, 'src/game/osmGuwahatiData.ts');
const tsContent = `// AUTO-GENERATED from LIVE OpenStreetMap (ODbL) via Overpass API
// Source timestamp: ${roadsRaw.osm3s?.timestamp_osm_base || 'live'}
// Re-generate anytime: node scripts/build-osm-guwahati.mjs
// Projection: Center (${LAT0}°N, ${LON0}°E) · Linear scale 1:${(1 / SCALE).toFixed(2)} (${SCALE} game m / real m)

import type { RoadEdge, RoadNode } from './cityGraph';

export const OSM_PROJECTION = {
  lat0: ${LAT0},
  lon0: ${LON0},
  metersPerDegLat: ${M_PER_DEG_LAT},
  metersPerDegLon: ${Number(M_PER_DEG_LON.toFixed(2))},
  scale: ${SCALE},
} as const;

/** Real Brahmaputra River shoreline profile sampled from OSM relation 9616555/9616556: [worldX, northBankZ, southBankZ] */
export const OSM_RIVER_PROFILE: ReadonlyArray<readonly [number, number, number]> = ${JSON.stringify(riverProfile)};

export const OSM_LANDMARKS = ${JSON.stringify(landmarks, null, 2)} as const;

export const OSM_SPAWN = { x: ${spawnNode.x}, z: ${spawnNode.z} } as const;

export const OSM_KEY_FLYOVERS = ${JSON.stringify(keyFlyovers, null, 2)} as const;

export const OSM_NODES: RoadNode[] = ${JSON.stringify(nodes)};

export const OSM_EDGES: RoadEdge[] = ${JSON.stringify(edges)};
`;

fs.writeFileSync(outPath, tsContent, 'utf8');

const totalLenM = edges.reduce((sum, e) => {
  const a = nodeById.get(e.from);
  const b = nodeById.get(e.to);
  return sum + polyLen([a, ...(e.midPoints || []), b]);
}, 0);

console.log('WROTE:', outPath, `(${Math.round(tsContent.length / 1024)} KB)`);
console.log('STATS:', {
  nodes: nodes.length,
  edges: edges.length,
  signals: chosenSignals.length,
  flyoverDeckEdges: flyoverEdgeIds.length,
  totalRoadKm: Number((totalLenM / 1000).toFixed(2)),
  bridges: [...canonicalUsed],
  keyFlyovers,
  spawn: { x: spawnNode.x, z: spawnNode.z, id: spawnNode.id },
});
