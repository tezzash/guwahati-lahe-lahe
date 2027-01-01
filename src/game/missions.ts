import {
  EDGE_MAP,
  OSM_LANDMARKS,
  ROAD_EDGES,
  ROAD_NODES,
  TERMINAL_CAPS,
  evaluateEdgeAt,
  findRoadRoute,
  getDistrictAt,
  getEdgeLength,
  groundHeightAt,
} from './cityGraph';
import {
  ContractKind,
  ContractOffer,
  PitstopPrompt,
  VEHICLE_CATALOG,
  VehicleId,
} from './types';

export interface DistrictGuideEntry {
  id: string;
  tagline: string;
  bonusInr: number;
}

export const ALL_GUWAHATI_DISTRICTS: DistrictGuideEntry[] = [
  { id: 'Pan Bazaar', tagline: 'Bookshops, Cotton University & riverside ghats', bonusInr: 100 },
  { id: 'Paltan Bazaar', tagline: 'Guwahati Junction rail hub & ASTC bus spine', bonusInr: 100 },
  { id: 'Fancy Bazaar', tagline: 'Bustling wholesale lanes & Jail Road spice market', bonusInr: 120 },
  { id: 'Uzan Bazaar', tagline: 'Leafy Assam-type bungalows & Brahmaputra views', bonusInr: 120 },
  { id: 'Bharalumukh', tagline: 'Gateway curve climbing toward Saraighat', bonusInr: 120 },
  { id: 'Maligaon', tagline: 'NF Railway headquarters & flyover junction', bonusInr: 130 },
  { id: 'Nilachal Hill', tagline: 'Winding hill climb to Maa Kamakhya Mandir', bonusInr: 180 },
  { id: 'Jalukbari · NH-27', tagline: 'Gauhati University rotary & Saraighat approach', bonusInr: 140 },
  { id: 'North Bank · Amingaon', tagline: 'Northern Brahmaputra plains & bridge landing', bonusInr: 160 },
  { id: 'Zoo Road · Chandmari', tagline: 'Assam State Zoo corridor & flyover sweep', bonusInr: 130 },
  { id: 'G.S. Road · Ganeshguri', tagline: 'Wide divided commercial artery & flyover', bonusInr: 120 },
  { id: 'Dispur', tagline: 'Assam Secretariat & Last Gate civic plaza', bonusInr: 140 },
  { id: 'Beltola', tagline: 'Southern bazaar ring & Sixmile link', bonusInr: 140 },
  { id: 'Basistha', tagline: 'NH-27 southern foothills & temple highway', bonusInr: 160 },
];

export interface SpeedTrapDef {
  id: string;
  name: string;
  x: number;
  z: number;
  y: number;
  radius: number;
  speedLimitKmh: number;
}

function buildSpeedTraps(): SpeedTrapDef[] {
  const traps: SpeedTrapDef[] = [];
  const addFromEdge = (id: string, name: string, edgeId: string, u: number, limit: number) => {
    if (!EDGE_MAP.has(edgeId)) return;
    const p = evaluateEdgeAt(edgeId, u);
    traps.push({
      id,
      name,
      x: p.x,
      z: p.z,
      y: p.y,
      radius: 19,
      speedLimitKmh: limit,
    });
  };

  addFromEdge('trap_saraighat', 'Saraighat Bridge Radar', 'saraighat_span', 0.5, 60);
  addFromEdge('trap_new_bridge', 'Kumar Bhaskar Setu Radar', 'new_brahmaputra_span', 0.5, 70);

  // Also add two surface/flyover traps anchored onto nearest connected major road nodes
  const fallbackAnchors = [
    {
      id: 'trap_gs_road',
      name: 'GS Road Ganeshguri Camera',
      ax: OSM_LANDMARKS.ganeshguri?.x ?? 420,
      az: OSM_LANDMARKS.ganeshguri?.z ?? 210,
      limit: 55,
    },
    {
      id: 'trap_jalukbari',
      name: 'Jalukbari NH-27 Trap',
      ax: OSM_LANDMARKS.guCampus?.x ?? -980,
      az: OSM_LANDMARKS.guCampus?.z ?? 20,
      limit: 65,
    },
  ];

  for (const a of fallbackAnchors) {
    let bestN = ROAD_NODES[0];
    let bestD = Infinity;
    for (const n of ROAD_NODES) {
      if (n.type === 'approach') continue;
      const d = Math.hypot(n.x - a.ax, n.z - a.az);
      if (d < bestD) {
        bestD = d;
        bestN = n;
      }
    }
    if (bestN) {
      traps.push({
        id: a.id,
        name: a.name,
        x: bestN.x,
        z: bestN.z,
        y: bestN.y,
        radius: 20,
        speedLimitKmh: a.limit,
      });
    }
  }
  return traps;
}

export const SPEED_TRAPS: SpeedTrapDef[] = buildSpeedTraps();

const ASSAMESE_CLIENTS = [
  'Rupam Hazarika',
  'Ananya Barooah',
  'Bhaben Kalita',
  'Mousumi Das',
  'Pranab Goswami',
  'Dimpi Bora',
  'Nayanmoni Saikia',
  'Juri Kakoti',
];

const DRIVABLE_NODES = ROAD_NODES.filter(
  (n) =>
    n.type !== 'approach' &&
    n.type !== 'turnaround' &&
    Math.abs(n.y) < 18 &&
    !getDistrictAt(n.x, n.z).includes('River'),
);

function pickNodeAtDistance(
  fromX: number,
  fromZ: number,
  minDist: number,
  maxDist: number,
  excludeX?: number,
  excludeZ?: number,
) {
  const candidates = DRIVABLE_NODES.filter((n) => {
    const d = Math.hypot(n.x - fromX, n.z - fromZ);
    if (d < minDist || d > maxDist) return false;
    if (excludeX !== undefined && excludeZ !== undefined) {
      if (Math.hypot(n.x - excludeX, n.z - excludeZ) < 180) return false;
    }
    return true;
  });
  if (candidates.length === 0) {
    return DRIVABLE_NODES[Math.floor(Math.random() * DRIVABLE_NODES.length)] || ROAD_NODES[0];
  }
  return candidates[Math.floor(Math.random() * candidates.length)];
}

function estimateRouteMeters(x1: number, z1: number, x2: number, z2: number): number {
  const pts = findRoadRoute(x1, z1, x2, z2);
  if (pts.length < 2) return Math.round(Math.hypot(x2 - x1, z2 - z1) * 1.15);
  let len = 0;
  for (let i = 1; i < pts.length; i++) {
    len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
  }
  return Math.max(180, Math.round(len));
}

export function generateContractOffers(
  playerX: number,
  playerZ: number,
  activeVehicle: VehicleId,
): ContractOffer[] {
  const spec = VEHICLE_CATALOG[activeVehicle];
  const offers: ContractOffer[] = [];
  const usedPickups: Array<{ x: number; z: number }> = [];

  const kinds: Array<{
    kind: ContractKind;
    title: string;
    minDrop: number;
    maxDrop: number;
    ratePer100m: number;
    baseInr: number;
    rec: 'cars' | 'bikes' | 'rickshaws' | 'walk';
  }> =
    spec.category === 'rickshaws'
      ? [
          {
            kind: 'passenger_fare',
            title: 'Bazaar Passenger Fare',
            minDrop: 320,
            maxDrop: 780,
            ratePer100m: 26,
            baseInr: 65,
            rec: 'rickshaws',
          },
          {
            kind: 'tea_express',
            title: 'Gamosa & Spice Parcel',
            minDrop: 260,
            maxDrop: 680,
            ratePer100m: 24,
            baseInr: 55,
            rec: 'rickshaws',
          },
          {
            kind: 'vip_transfer',
            title: 'Heritage Ghat Drop',
            minDrop: 460,
            maxDrop: 980,
            ratePer100m: 30,
            baseInr: 90,
            rec: 'cars',
          },
        ]
      : spec.category === 'bikes'
        ? [
            {
              kind: 'tea_express',
              title: 'Hot Assam Tea Express',
              minDrop: 380,
              maxDrop: 950,
              ratePer100m: 28,
              baseInr: 75,
              rec: 'bikes',
            },
            {
              kind: 'passenger_fare',
              title: 'Quick Flyover Drop',
              minDrop: 480,
              maxDrop: 1120,
              ratePer100m: 30,
              baseInr: 85,
              rec: 'bikes',
            },
            {
              kind: 'bridge_sprint',
              title: 'Saraighat Courier Run',
              minDrop: 760,
              maxDrop: 1650,
              ratePer100m: 34,
              baseInr: 120,
              rec: 'bikes',
            },
          ]
        : [
            {
              kind: 'vip_transfer',
              title: 'Dispur Executive Ride',
              minDrop: 520,
              maxDrop: 1280,
              ratePer100m: 32,
              baseInr: 110,
              rec: 'cars',
            },
            {
              kind: 'bridge_sprint',
              title: 'Cross-Brahmaputra Run',
              minDrop: 820,
              maxDrop: 1780,
              ratePer100m: 36,
              baseInr: 145,
              rec: 'cars',
            },
            {
              kind: 'tea_express',
              title: 'Upper Assam Crate Dispatch',
              minDrop: 440,
              maxDrop: 1020,
              ratePer100m: 28,
              baseInr: 95,
              rec: 'cars',
            },
          ];

  kinds.forEach((tpl, idx) => {
    const pickup = pickNodeAtDistance(
      playerX,
      playerZ,
      110,
      540,
      usedPickups[0]?.x,
      usedPickups[0]?.z,
    );
    usedPickups.push({ x: pickup.x, z: pickup.z });

    let drop = pickNodeAtDistance(pickup.x, pickup.z, tpl.minDrop, tpl.maxDrop, playerX, playerZ);
    // For bridge sprint, encourage north/south bank crossing if possible
    if (tpl.kind === 'bridge_sprint') {
      const northCandidates = DRIVABLE_NODES.filter(
        (n) => getDistrictAt(n.x, n.z) === 'North Bank · Amingaon',
      );
      if (northCandidates.length > 0 && getDistrictAt(pickup.x, pickup.z) !== 'North Bank · Amingaon') {
        drop = northCandidates[Math.floor(Math.random() * northCandidates.length)];
      }
    }

    const distanceM = estimateRouteMeters(pickup.x, pickup.z, drop.x, drop.z);
    const rewardInr = Math.round((tpl.baseInr + (distanceM / 100) * tpl.ratePer100m) / 5) * 5;
    const pickupDistrict = getDistrictAt(pickup.x, pickup.z);
    const dropDistrict = getDistrictAt(drop.x, drop.z);
    const clientName = ASSAMESE_CLIENTS[Math.floor(Math.random() * ASSAMESE_CLIENTS.length)];

    offers.push({
      id: `job_${Date.now()}_${idx}_${Math.floor(Math.random() * 999)}`,
      kind: tpl.kind,
      title: tpl.title,
      clientName,
      pickupLabel: pickup.label || pickupDistrict,
      pickupX: pickup.x,
      pickupZ: pickup.z,
      dropLabel: drop.label || dropDistrict,
      dropX: drop.x,
      dropZ: drop.z,
      distanceM,
      rewardInr,
      recommendedCategory: tpl.rec,
    });
  });

  return offers;
}

export function findNearbyPitstop(
  x: number,
  z: number,
  speedTotal: number,
  fuelPct: number,
  damagePct: number,
  activeVehicle: VehicleId,
): PitstopPrompt | null {
  if (speedTotal > 8.2) return null;
  const spec = VEHICLE_CATALOG[activeVehicle];
  const isEv = spec.drivetrain === 'ev' || activeVehicle === 'toto';
  const nonMotor = spec.drivetrain === 'foot' || spec.drivetrain === 'pedal';

  for (const cap of TERMINAL_CAPS) {
    if (cap.kind === 'barricade') continue;
    const d = Math.hypot(cap.x - x, cap.z - z);
    if (d > 22) continue;

    if (cap.kind === 'gas_station') {
      const needsService = fuelPct < 96 || damagePct > 3;
      if (!needsService && nonMotor) continue;
      const costInr = nonMotor ? 0 : Math.min(180, Math.max(25, Math.round((100 - fuelPct) * 1.1 + damagePct * 0.9)));
      return {
        id: cap.id,
        kind: 'gas_station',
        name: cap.name,
        costInr,
        actionLabel: isEv ? 'Fast Charge & Service' : 'Refuel & Service',
      };
    }

    if (cap.kind === 'restaurant') {
      const costInr = 45;
      return {
        id: cap.id,
        kind: 'restaurant',
        name: cap.name,
        costInr,
        actionLabel: 'Assam Chai & Quick Repair',
      };
    }
  }

  return null;
}

export function snapRoadWaypointY(x: number, z: number): number {
  let bestY = groundHeightAt(x, z);
  let bestD = Infinity;
  for (const e of ROAD_EDGES) {
    if (e.elevated) continue;
    const len = getEdgeLength(e.id);
    if (len <= 0) continue;
    const mid = evaluateEdgeAt(e.id, 0.5);
    const d = Math.hypot(mid.x - x, mid.z - z);
    if (d < bestD && d < len * 0.65) {
      bestD = d;
      bestY = Math.max(bestY, mid.y);
    }
  }
  return bestY;
}

/**
 * Generates taxi passenger fares and local delivery runs strictly snapped to drivable
 * ground-level roads inside Pan Bazar, featuring real landmarks like Cotton University,
 * Dighalipukhuri Park, Boat Ride Ghat, Guwahati Station, and Kamakhya Gate.
 */
export function generatePanBazarOffers(
  graph: import('./panBazarGraph').PanBazarRoadGraph,
  portals: Array<{ id: string; name: string; x: number; z: number }>,
  playerX: number,
  playerZ: number,
  activeVehicle: VehicleId,
  extraStops: Array<{ label: string; x: number; z: number }> = [],
): ContractOffer[] {
  interface Stop {
    label: string;
    x: number;
    z: number;
  }
  const stops: Stop[] = [];

  // Snap each landmark portal gate to the closest ground-level drivable road point
  const groundSpans = graph.spans.filter((sp) => !sp.walkOnly && !sp.isBridge && sp.highway !== 'construction' && sp.length >= 16);
  const snapToRoad = (wx: number, wz: number): { x: number; z: number; roadName: string } => {
    let bestD2 = Infinity;
    let bx = wx;
    let bz = wz;
    let roadName = 'Pan Bazar Road';
    for (const sp of groundSpans) {
      const pts = sp.trimmedPoints.length >= 2 ? sp.trimmedPoints : sp.points;
      for (const p of pts) {
        const d2 = (p.x - wx) * (p.x - wx) + (p.z - wz) * (p.z - wz);
        if (d2 < bestD2) {
          bestD2 = d2;
          bx = p.x;
          bz = p.z;
          roadName = sp.name || 'Pan Bazar Road';
        }
      }
    }
    return { x: bx, z: bz, roadName };
  };

  for (const p of portals) {
    const s = snapToRoad(p.x, p.z);
    stops.push({ label: p.name, x: s.x, z: s.z });
  }
  for (const es of extraStops) {
    const s = snapToRoad(es.x, es.z);
    if (stops.some((st) => Math.hypot(st.x - s.x, st.z - s.z) < 75)) continue;
    stops.push({ label: es.label, x: s.x, z: s.z });
    if (stops.length >= 22) break;
  }

  // Add distinct named ground-level bazaar hubs spaced cleanly apart
  const seenNames = new Set<string>();
  for (const sp of groundSpans) {
    if (!sp.name || sp.name.endsWith('road') || seenNames.has(sp.name)) continue;
    const pts = sp.trimmedPoints.length >= 2 ? sp.trimmedPoints : sp.points;
    const mid = pts[Math.floor(pts.length / 2)];
    if (!mid) continue;
    if (stops.some((st) => Math.hypot(st.x - mid.x, st.z - mid.z) < 95)) continue;
    seenNames.add(sp.name);
    stops.push({ label: sp.name, x: mid.x, z: mid.z });
    if (stops.length >= 14) break;
  }

  // Fallback if sparse
  if (stops.length < 3 && groundSpans.length >= 2) {
    for (let i = 0; i < groundSpans.length && stops.length < 6; i += Math.max(1, Math.floor(groundSpans.length / 6))) {
      const pts = groundSpans[i].trimmedPoints;
      const mid = pts[Math.floor(pts.length / 2)];
      if (mid) stops.push({ label: groundSpans[i].name || 'Pan Bazar Lane', x: mid.x, z: mid.z });
    }
  }
  if (stops.length < 2) return [];

  const spec = VEHICLE_CATALOG[activeVehicle];
  const templates: Array<{ kind: ContractKind; title: string; baseInr: number; ratePer100m: number; rec: 'cars' | 'bikes' | 'rickshaws' | 'walk' }> =
    spec.category === 'rickshaws'
      ? [
          { kind: 'passenger_fare', title: 'Pan Bazar Auto Fare', baseInr: 55, ratePer100m: 26, rec: 'rickshaws' },
          { kind: 'tea_express', title: 'Assam Tea & Pitha Drop', baseInr: 45, ratePer100m: 24, rec: 'rickshaws' },
          { kind: 'vip_transfer', title: 'Dighalipukhuri Ghat Ride', baseInr: 70, ratePer100m: 28, rec: 'rickshaws' },
        ]
      : spec.category === 'bikes'
        ? [
            { kind: 'tea_express', title: 'Hot Chai Courier Run', baseInr: 65, ratePer100m: 28, rec: 'bikes' },
            { kind: 'passenger_fare', title: 'Cotton Univ Express', baseInr: 75, ratePer100m: 30, rec: 'bikes' },
            { kind: 'bridge_sprint', title: 'Station Parcel Dash', baseInr: 95, ratePer100m: 32, rec: 'bikes' },
          ]
        : [
            { kind: 'passenger_fare', title: 'Pan Bazar Taxi Fare', baseInr: 85, ratePer100m: 30, rec: 'cars' },
            { kind: 'vip_transfer', title: 'Heritage Landmark Drop', baseInr: 105, ratePer100m: 34, rec: 'cars' },
            { kind: 'tea_express', title: 'Fancy Bazar Crate Run', baseInr: 90, ratePer100m: 28, rec: 'cars' },
          ];

  const offers: ContractOffer[] = [];
  const usedPickups = new Set<number>();

  templates.forEach((tpl, idx) => {
    // Pick a pickup reasonably close to player
    const byDist = stops
      .map((s, i) => ({ s, i, d: Math.hypot(s.x - playerX, s.z - playerZ) }))
      .sort((a, b) => Math.abs(a.d - (140 + idx * 90)) - Math.abs(b.d - (140 + idx * 90)));
    const pChoice = byDist.find((x) => !usedPickups.has(x.i)) || byDist[idx % byDist.length];
    usedPickups.add(pChoice.i);

    // Pick a drop at least 160m away from pickup
    const drops = stops
      .map((s, i) => ({ s, i, d: Math.hypot(s.x - pChoice.s.x, s.z - pChoice.s.z) }))
      .filter((x) => x.i !== pChoice.i && x.d >= 160);
    const dChoice = drops.length > 0
      ? drops[(idx + Math.floor(Math.random() * drops.length)) % drops.length]
      : stops.map((s, i) => ({ s, i, d: Math.hypot(s.x - pChoice.s.x, s.z - pChoice.s.z) })).sort((a, b) => b.d - a.d)[0];

    const distanceM = Math.max(120, Math.round(dChoice.d * 1.18));
    const rewardInr = Math.round((tpl.baseInr + (distanceM / 100) * tpl.ratePer100m) / 5) * 5;
    const clientName = ASSAMESE_CLIENTS[Math.floor(Math.random() * ASSAMESE_CLIENTS.length)];

    offers.push({
      id: `pb_job_${Date.now()}_${idx}_${Math.floor(Math.random() * 999)}`,
      kind: tpl.kind,
      title: tpl.title,
      clientName,
      pickupLabel: pChoice.s.label,
      pickupX: pChoice.s.x,
      pickupZ: pChoice.s.z,
      dropLabel: dChoice.s.label,
      dropX: dChoice.s.x,
      dropZ: dChoice.s.z,
      distanceM,
      rewardInr,
      recommendedCategory: tpl.rec,
    });
  });

  return offers;
}

