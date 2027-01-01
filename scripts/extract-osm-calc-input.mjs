import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const roadsRaw = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/osm_roads_raw.json'), 'utf8'));
const waterRaw = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/osm_water_raw.json'), 'utf8'));
const brahmaEastRaw = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/osm_brahma_east.json'), 'utf8'));

const M_PER_DEG_LAT = 110790;
const M_PER_DEG_LON = 111320 * Math.cos((26.1835 * Math.PI) / 180);

const distM = (a, b) => Math.hypot((b.lon - a.lon) * M_PER_DEG_LON, (b.lat - a.lat) * M_PER_DEG_LAT);
const r4 = (v) => Math.round(v * 10000) / 10000;

function rdpGps(pts, epsM) {
  if (pts.length <= 2) return pts;
  const a = pts[0];
  const b = pts[pts.length - 1];
  const dx = (b.lon - a.lon) * M_PER_DEG_LON;
  const dy = (b.lat - a.lat) * M_PER_DEG_LAT;
  const len = Math.hypot(dx, dy) || 1;
  let maxD = -1;
  let idx = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i];
    const px = (p.lon - a.lon) * M_PER_DEG_LON;
    const py = (p.lat - a.lat) * M_PER_DEG_LAT;
    const d = Math.abs(px * dy - py * dx) / len;
    if (d > maxD) {
      maxD = d;
      idx = i;
    }
  }
  if (maxD > epsM) {
    const left = rdpGps(pts.slice(0, idx + 1), epsM);
    const right = rdpGps(pts.slice(idx), epsM);
    return [...left.slice(0, -1), ...right];
  }
  return [a, b];
}

// 1. Extract real Brahmaputra River width & centerline stations (GPS)
const riverPts = [];
for (const doc of [waterRaw, brahmaEastRaw]) {
  for (const el of doc.elements) {
    if (el.type === 'relation' && el.tags?.natural === 'water' && el.tags?.water === 'river') {
      for (const m of el.members || []) {
        if (m.role !== 'outer' || !m.geometry) continue;
        for (const g of m.geometry) {
          if (g.lon >= 91.645 && g.lon <= 91.855 && g.lat >= 26.145 && g.lat <= 26.255) {
            riverPts.push({ lat: g.lat, lon: g.lon });
          }
        }
      }
    }
  }
}

const riverStations = [];
for (let lon = 91.655; lon <= 91.84; lon += 0.0075) {
  const bin = riverPts.filter((p) => Math.abs(p.lon - lon) <= 0.0045);
  if (bin.length < 4) continue;
  const lats = bin.map((p) => p.lat).sort((a, b) => a - b);
  const southLat = lats[Math.floor(lats.length * 0.03)];
  const northLat = lats[Math.min(lats.length - 1, Math.ceil(lats.length * 0.97))];
  const realWidthM = Math.round((northLat - southLat) * M_PER_DEG_LAT);
  if (realWidthM >= 600 && realWidthM <= 6500) {
    riverStations.push({
      lon: r4(lon),
      centerLat: r4((northLat + southLat) * 0.5),
      northLat: r4(northLat),
      southLat: r4(southLat),
      realWidthM,
    });
  }
}

// 2. Parse OSM road ways
const nodeMap = new Map();
for (const el of roadsRaw.elements) {
  if (el.type === 'node') nodeMap.set(el.id, { lat: el.lat, lon: el.lon });
}

const rawWays = [];
const bridgeGroups = new Map();
const flyoverGroups = new Map();

for (const el of roadsRaw.elements) {
  if (el.type !== 'way' || !el.nodes || el.nodes.length < 2 || !el.tags?.highway) continue;
  const hw = el.tags.highway;
  const name = (el.tags.name || el.tags.ref || '').trim();
  const pts = el.nodes.map((id) => nodeMap.get(id)).filter(Boolean);
  if (pts.length < 2) continue;

  let lenM = 0;
  for (let i = 1; i < pts.length; i++) lenM += distM(pts[i - 1], pts[i]);
  if (lenM < 25) continue;

  const isMajorBridge = /^(saraighat bridge|new saraighat bridge|kumar bhaskar varma setu)$/i.test(name);
  const isNamedFlyover =
    /flyover|overbridge/i.test(name) &&
    !/ramp|^flyover$/i.test(name) &&
    (el.tags.bridge === 'yes' || parseInt(el.tags.layer || '0', 10) >= 1 || /flyover|overbridge/i.test(name));

  if (isMajorBridge) {
    const key = /new saraighat/i.test(name)
      ? 'New Saraighat Bridge'
      : /kumar bhaskar/i.test(name)
        ? 'Kumar Bhaskar Varma Setu'
        : 'Saraighat Bridge';
    if (!bridgeGroups.has(key)) bridgeGroups.set(key, []);
    bridgeGroups.get(key).push({ pts, lenM, hw });
  } else if (isNamedFlyover && (el.tags.bridge === 'yes' || parseInt(el.tags.layer || '0', 10) >= 1)) {
    const cleanName = name.replace(/\s*\(.*?\)\s*/g, '').trim();
    if (!flyoverGroups.has(cleanName)) flyoverGroups.set(cleanName, []);
    flyoverGroups.get(cleanName).push({ pts, lenM, hw });
  }

  rawWays.push({ hw, name, pts, lenM, isBridge: isMajorBridge, isFlyover: isNamedFlyover });
}

function summarizeGroup(name, kind, segments) {
  let totalLat = 0;
  let totalLon = 0;
  let totalWeight = 0;
  let maxSingleLen = 0;
  let longest = segments[0];
  let sumLen = 0;
  for (const s of segments) {
    // Use longest carriageway length rather than doubling parallel 1-way carriageways
    if (s.lenM > maxSingleLen) {
      maxSingleLen = s.lenM;
      longest = s;
    }
    sumLen += s.lenM;
    for (const p of s.pts) {
      totalLat += p.lat;
      totalLon += p.lon;
      totalWeight++;
    }
  }
  const simple = rdpGps(longest.pts, 28);
  // Real length: keep longest continuous deck (plus gentle heuristic for split segments)
  const estRealLen =
    kind === 'bridge' ? Math.max(maxSingleLen, Math.min(sumLen, maxSingleLen * 1.15)) : maxSingleLen;
  return {
    name,
    kind,
    centerLat: r4(totalLat / Math.max(1, totalWeight)),
    centerLon: r4(totalLon / Math.max(1, totalWeight)),
    realLengthM: Math.round(estRealLen),
    wayCount: segments.length,
    pts: simple.map((p) => [r4(p.lat), r4(p.lon)]),
  };
}

const bridges = [...bridgeGroups.entries()].map(([name, segs]) => summarizeGroup(name, 'bridge', segs));
const flyovers = [...flyoverGroups.entries()]
  .map(([name, segs]) => summarizeGroup(name, 'flyover', segs))
  .filter((f) => f.realLengthM >= 90)
  .sort((a, b) => b.realLengthM - a.realLengthM);

// 3. Extract simplified GPS backbone polylines for live Blueprint Canvas
const backbone = [];
const clsOrder = { trunk: 0, primary: 1, secondary: 2, tertiary: 3, trunk_link: 4, primary_link: 4, secondary_link: 4 };
for (const w of rawWays) {
  if (w.lenM < (w.hw === 'tertiary' ? 140 : 70)) continue;
  const eps = w.hw === 'trunk' || w.hw === 'primary' ? 45 : 70;
  const sim = rdpGps(w.pts, eps);
  if (sim.length < 2) continue;
  backbone.push({
    c: w.isBridge ? 'bridge' : w.isFlyover ? 'flyover' : w.hw.replace('_link', ''),
    p: sim.map((pt) => [r4(pt.lat), r4(pt.lon)]),
  });
}

// Compute overall dataset road length (km)
const totalRealRoadKm = Math.round((rawWays.reduce((s, w) => s + w.lenM, 0) / 1000) * 10) / 10;

// 4. Key Vice City-style locked city exits aligned with real Guwahati highway exits
const lockedExits = [
  { id: 'exit_nh27_west', label: 'NH-27 West · Airport / Goalpara', subtitle: 'LGBI Airport corridor — Next Update', roadClass: 'trunk', lat: 26.1435, lon: 91.646, angleDeg: 90 },
  { id: 'exit_nh27_east', label: 'NH-27 East · Jorabat / Shillong', subtitle: 'Khanapara Meghalaya highway — Next Update', roadClass: 'trunk', lat: 26.1125, lon: 91.8255, angleDeg: 135 },
  { id: 'exit_north_bank_w', label: 'North Bank · Amingaon / Rangia', subtitle: 'Amingaon / IITG corridor — Next Update', roadClass: 'trunk', lat: 26.1975, lon: 91.676, angleDeg: 18 },
  { id: 'exit_north_bank_e', label: 'North Bank · North Guwahati', subtitle: 'Upper Brahmaputra bank — Next Update', roadClass: 'secondary', lat: 26.224, lon: 91.745, angleDeg: 0 },
  { id: 'exit_narengi', label: 'Narengi · Chandrapur Road', subtitle: 'Eastern foothills expansion — Next Update', roadClass: 'secondary', lat: 26.178, lon: 91.835, angleDeg: 90 },
  { id: 'exit_lokhra_s', label: 'Lokhra · Garbhanga Road', subtitle: 'Southern forest road — Next Update', roadClass: 'secondary', lat: 26.103, lon: 91.743, angleDeg: 0 },
];

const outPath = path.join(ROOT, 'src/game/osmCalcInput.ts');
const content = `// AUTO-GENERATED from live OpenStreetMap (ODbL) raw cache
// Re-generate anytime: node scripts/extract-osm-calc-input.mjs

import type { RoadClassKey } from './mapProjectionEngine';

export interface OsmRiverStation {
  lon: number;
  centerLat: number;
  northLat: number;
  southLat: number;
  realWidthM: number;
}

export interface OsmElevatedFeature {
  name: string;
  kind: 'bridge' | 'flyover';
  centerLat: number;
  centerLon: number;
  realLengthM: number;
  wayCount: number;
  pts: Array<[number, number]>;
}

export interface OsmBackboneWay {
  c: string;
  p: Array<[number, number]>;
}

export interface OsmLockedExitSeed {
  id: string;
  label: string;
  subtitle: string;
  roadClass: RoadClassKey;
  lat: number;
  lon: number;
  angleDeg: number;
}

export const OSM_CALC_STATS = {
  totalRawWays: ${rawWays.length},
  totalRealRoadKm: ${totalRealRoadKm},
  namedFlyoverCount: ${flyovers.length},
  riverBridgeCount: ${bridges.length},
  riverStationCount: ${riverStations.length},
} as const;

export const OSM_RIVER_STATIONS: OsmRiverStation[] = ${JSON.stringify(riverStations)};

export const OSM_BRIDGES: OsmElevatedFeature[] = ${JSON.stringify(bridges)};

export const OSM_FLYOVERS: OsmElevatedFeature[] = ${JSON.stringify(flyovers)};

export const OSM_BACKBONE_WAYS: OsmBackboneWay[] = ${JSON.stringify(backbone)};

export const OSM_LOCKED_EXITS: OsmLockedExitSeed[] = ${JSON.stringify(lockedExits)};
`;

fs.writeFileSync(outPath, content);
const kb = (fs.statSync(outPath).size / 1024).toFixed(1);
console.log(`Wrote ${outPath} (${kb} KB)`);
console.log('STATS:', {
  rawWays: rawWays.length,
  totalRealRoadKm,
  bridges: bridges.map((b) => `${b.name} (${b.realLengthM} m)`),
  flyovers: flyovers.map((f) => `${f.name} (${f.realLengthM} m)`),
  riverStations: riverStations.length,
  backboneWays: backbone.length,
});
