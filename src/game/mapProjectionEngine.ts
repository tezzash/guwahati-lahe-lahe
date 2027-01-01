/**
 * Multi-Scale Map Projection & Engineering Calculation Engine for Guwahati
 *
 * Pure, deterministic TypeScript module (zero DOM / Three.js dependencies) used
 * both by the Node OSM blueprint generator and the interactive in-app calculator.
 *
 * Key design principle: Instead of one rigid 1:8 ratio for everything, apply a
 * strictly monotonic, invertible radial warp (zoomed-in dense core -> compressed
 * outer highways), non-linear river width compression, 1:1 physical lanes and
 * clearances, minimum-grade flyover ramp solving, and hero-zone compound buffers.
 */

export interface MapProjectionConfig {
  /** Reference GPS origin at Guwahati's dense urban core (Pan Bazaar / Paltan / Fancy) */
  originLat: number;
  originLon: number;
  /** Scale factor inside dense urban core (e.g., 1 / 5.2 = 0.1923) */
  coreScale: number;
  /** Real radius (m) where coreScale remains constant */
  coreRadiusRealM: number;
  /** Scale factor in mid-city ring (G.S. Road, Zoo Road, Dispur, Maligaon) */
  midScale: number;
  /** Real radius (m) where midScale is reached */
  midRadiusRealM: number;
  /** Scale factor for outer highways & suburbs (NH-27, Basistha, GU, North Bank) */
  outerScale: number;
  /** Real radius (m) where outerScale is reached */
  outerRadiusRealM: number;
  /** Playable world half-extent (X/Z boundary before Vice City-style locked exits) */
  playableHalfWidthM: number;
  playableHalfDepthM: number;
  /** Brahmaputra width clamping targets (game meters) */
  riverMinWidthM: number;
  riverMaxWidthM: number;
  /** Real river width (m) at which half-way compression curve bends */
  riverKneeRealM: number;
  /** Minimum navigable water channel margin around Umananda Island (each side) */
  umanandaChannelMarginM: number;
  /** Minimum under-deck clear height for flyovers (1:1 physical meters) */
  flyoverClearanceM: number;
  /** Structural girder + deck slab thickness (1:1 physical meters) */
  flyoverSoffitM: number;
  /** Maximum smooth road slope on flyover/bridge approaches (%) */
  maxRampGradePct: number;
  /** Vertical exaggeration divisor for hills (e.g. 3.5 = 1:3.5) */
  verticalScaleDivisor: number;
  /** Global multiplier applied to hero-zone compound footprints */
  heroScaleMultiplier: number;
  /** Target car lane width (1:1 physical meters) */
  laneWidthM: number;
  /** Extra width added on each side of a ground service road under a flyover */
  serviceRoadExtraLaneM: number;
}

export const DEFAULT_PROJECTION_CONFIG: MapProjectionConfig = {
  originLat: 26.1835,
  originLon: 91.7475,
  coreScale: 1 / 5.2,
  coreRadiusRealM: 1800,
  midScale: 1 / 7.8,
  midRadiusRealM: 4600,
  outerScale: 1 / 10.0,
  outerRadiusRealM: 9200,
  playableHalfWidthM: 1320,
  playableHalfDepthM: 1120,
  riverMinWidthM: 175,
  riverMaxWidthM: 340,
  riverKneeRealM: 2200,
  umanandaChannelMarginM: 75,
  flyoverClearanceM: 13.5,
  flyoverSoffitM: 1.5,
  maxRampGradePct: 10.5,
  verticalScaleDivisor: 3.5,
  heroScaleMultiplier: 1.0,
  laneWidthM: 3.3,
  serviceRoadExtraLaneM: 3.2,
};

export interface WorldPoint {
  x: number;
  z: number;
}

export interface RadialWarpLUT {
  originLat: number;
  originLon: number;
  mPerDegLat: number;
  mPerDegLon: number;
  maxRealR: number;
  stepRealM: number;
  worldRadii: Float64Array;
  localScales: Float64Array;
  maxWorldR: number;
}

function smoothCos(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 0.5 - 0.5 * Math.cos(c * Math.PI);
}

/** Local instantaneous linear scale (game m / real m) at real radial distance r */
export function localScaleAtRealRadius(rRealM: number, cfg: MapProjectionConfig): number {
  const r = Math.max(0, rRealM);
  if (r <= cfg.coreRadiusRealM) return cfg.coreScale;
  if (r <= cfg.midRadiusRealM) {
    const t = (r - cfg.coreRadiusRealM) / Math.max(1, cfg.midRadiusRealM - cfg.coreRadiusRealM);
    return cfg.coreScale + (cfg.midScale - cfg.coreScale) * smoothCos(t);
  }
  if (r <= cfg.outerRadiusRealM) {
    const t = (r - cfg.midRadiusRealM) / Math.max(1, cfg.outerRadiusRealM - cfg.midRadiusRealM);
    return cfg.midScale + (cfg.outerScale - cfg.midScale) * smoothCos(t);
  }
  return cfg.outerScale;
}

/** Build a strictly monotonic radial integral lookup table for O(1) projection & exact inverse */
export function buildRadialWarpLUT(cfg: MapProjectionConfig, maxRealR = 22000, samples = 550): RadialWarpLUT {
  const mPerDegLat = 110790;
  const mPerDegLon = 111320 * Math.cos((cfg.originLat * Math.PI) / 180);
  const stepRealM = maxRealR / samples;
  const worldRadii = new Float64Array(samples + 1);
  const localScales = new Float64Array(samples + 1);
  worldRadii[0] = 0;
  localScales[0] = localScaleAtRealRadius(0, cfg);

  // Trapezoidal numerical integration guarantees C1 continuity & zero foldovers
  for (let i = 1; i <= samples; i++) {
    const rPrev = (i - 1) * stepRealM;
    const rCurr = i * stepRealM;
    const sPrev = localScaleAtRealRadius(rPrev, cfg);
    const sCurr = localScaleAtRealRadius(rCurr, cfg);
    localScales[i] = sCurr;
    worldRadii[i] = worldRadii[i - 1] + 0.5 * (sPrev + sCurr) * stepRealM;
  }

  return {
    originLat: cfg.originLat,
    originLon: cfg.originLon,
    mPerDegLat,
    mPerDegLon,
    maxRealR,
    stepRealM,
    worldRadii,
    localScales,
    maxWorldR: worldRadii[samples],
  };
}

export function realRadiusToWorld(rRealM: number, lut: RadialWarpLUT): number {
  const r = Math.max(0, rRealM);
  if (r >= lut.maxRealR) {
    const lastS = lut.localScales[lut.localScales.length - 1];
    return lut.maxWorldR + (r - lut.maxRealR) * lastS;
  }
  const f = r / lut.stepRealM;
  const idx = Math.floor(f);
  const frac = f - idx;
  return lut.worldRadii[idx] + (lut.worldRadii[idx + 1] - lut.worldRadii[idx]) * frac;
}

/** Project GPS (lat, lon) -> Three.js world (x=East, z=South) */
export function projectGpsToWorld(lat: number, lon: number, lut: RadialWarpLUT): WorldPoint {
  const rx = (lon - lut.originLon) * lut.mPerDegLon;
  const rz = -(lat - lut.originLat) * lut.mPerDegLat;
  const rReal = Math.hypot(rx, rz);
  if (rReal < 1e-6) return { x: 0, z: 0 };
  const rWorld = realRadiusToWorld(rReal, lut);
  const factor = rWorld / rReal;
  return { x: rx * factor, z: rz * factor };
}

// ---------------------------------------------------------------------------
// 1:1 Physical road, lane, curb & under-flyover service road dimensions
// ---------------------------------------------------------------------------

export type RoadClassKey =
  | 'trunk'
  | 'primary'
  | 'secondary'
  | 'flyover'
  | 'bridge';

export interface RoadDimensionSpec {
  roadClass: RoadClassKey;
  label: string;
  lanes: number;
  oneway: boolean;
  carriageWidthM: number;
  medianWidthM: number;
  sidewalkWidthM: number;
  curbHeightM: number;
  totalCorridorWidthM: number;
  speedLimitKmh: number;
  maxBankDeg: number;
  underFlyoverGroundWidthM?: number;
}

export function computeRoadDimensions(
  roadClass: RoadClassKey,
  oneway: boolean,
  cfg: MapProjectionConfig,
): RoadDimensionSpec {
  const lw = cfg.laneWidthM;
  const r1 = (v: number) => Math.round(v * 100) / 100;
  switch (roadClass) {
    case 'trunk': {
      const lanes = oneway ? 2 : 4;
      const median = oneway ? 0 : 1.2;
      const cw = oneway ? lanes * lw + 0.6 : lanes * lw + median;
      return {
        roadClass,
        label: oneway ? 'NH-27 Highway (1-way carriageway)' : 'NH-27 Divided Highway',
        lanes,
        oneway,
        carriageWidthM: r1(cw),
        medianWidthM: median,
        sidewalkWidthM: 1.5,
        curbHeightM: 0.22,
        totalCorridorWidthM: r1(cw + 3.0),
        speedLimitKmh: 65,
        maxBankDeg: 3.5,
      };
    }
    case 'primary': {
      const lanes = oneway ? 2 : 3;
      const cw = oneway ? 8.2 : 11.4;
      return {
        roadClass,
        label: oneway ? 'Primary Arterial (1-way)' : 'Primary Arterial (G.S. / A.T. / GNB)',
        lanes,
        oneway,
        carriageWidthM: r1(cw),
        medianWidthM: 0,
        sidewalkWidthM: 1.9,
        curbHeightM: 0.2,
        totalCorridorWidthM: r1(cw + 3.8),
        speedLimitKmh: 50,
        maxBankDeg: 2.8,
      };
    }
    case 'secondary': {
      const lanes = 2;
      const cw = oneway ? 7.6 : 9.2;
      return {
        roadClass,
        label: 'Secondary Collector (Zoo / Rajgarh / VIP)',
        lanes,
        oneway,
        carriageWidthM: r1(cw),
        medianWidthM: 0,
        sidewalkWidthM: 1.7,
        curbHeightM: 0.18,
        totalCorridorWidthM: r1(cw + 3.4),
        speedLimitKmh: 40,
        maxBankDeg: 2.5,
      };
    }
    case 'flyover': {
      const lanes = oneway ? 2 : 3;
      const cw = oneway ? lw * 2 + 1.0 : 11.4;
      const serviceW = cw + cfg.serviceRoadExtraLaneM * 2;
      return {
        roadClass,
        label: oneway ? 'Elevated Flyover (1-way deck)' : 'Elevated Flyover Deck',
        lanes,
        oneway,
        carriageWidthM: r1(cw),
        medianWidthM: 0,
        sidewalkWidthM: 0.75,
        curbHeightM: 0.95,
        totalCorridorWidthM: r1(cw + 1.5),
        speedLimitKmh: 60,
        maxBankDeg: 2.0,
        underFlyoverGroundWidthM: r1(serviceW),
      };
    }
    case 'bridge': {
      const lanes = 4;
      const cw = 15.2;
      return {
        roadClass,
        label: 'Brahmaputra River Bridge Deck',
        lanes,
        oneway: false,
        carriageWidthM: r1(cw),
        medianWidthM: 0.8,
        sidewalkWidthM: 1.6,
        curbHeightM: 1.1,
        totalCorridorWidthM: r1(cw + 3.2),
        speedLimitKmh: 60,
        maxBankDeg: 1.0,
      };
    }
  }
}

// ---------------------------------------------------------------------------
// Flyover & bridge ramp grade solver (prevents stunt-ramp short flyovers!)
// ---------------------------------------------------------------------------

export interface ElevatedFeatureCalc {
  name: string;
  kind: 'flyover' | 'bridge';
  centerLat: number;
  centerLon: number;
  worldX: number;
  worldZ: number;
  realLengthM: number;
  projectedLengthM: number;
  uniform8LengthM: number;
  targetDeckY: number;
  clearanceUnderM: number;
  minRequiredLengthM: number;
  effectiveLengthM: number;
  extensionPerEndM: number;
  maxGradePct: number;
  status: 'natural' | 'extended' | 'river_span';
}

export function solveElevatedFeature(
  name: string,
  kind: 'flyover' | 'bridge',
  realLengthM: number,
  projectedLengthM: number,
  centerLat: number,
  centerLon: number,
  lut: RadialWarpLUT,
  cfg: MapProjectionConfig,
  bridgeOverrideDeckY?: number,
): ElevatedFeatureCalc {
  const wp = projectGpsToWorld(centerLat, centerLon, lut);
  const targetDeckY =
    kind === 'bridge'
      ? bridgeOverrideDeckY ?? 32.0
      : cfg.flyoverClearanceM + cfg.flyoverSoffitM;
  const clearanceUnderM = kind === 'bridge' ? targetDeckY - 2.2 : cfg.flyoverClearanceM;

  // Smooth cubic Hermite / parabolic crest-sag ramp peaks at ~1.24 * H / rampLen with zero-slope ground tie-ins
  const maxSlope = cfg.maxRampGradePct / 100;
  const slopeFactor = 1.24;
  const minRampLen = (slopeFactor * targetDeckY) / Math.max(0.03, maxSlope);
  const flatCrestMin = kind === 'bridge' ? 110 : 42;
  const minRequiredLengthM = Math.ceil(minRampLen * 2 + flatCrestMin);

  const effectiveLengthM = Math.max(projectedLengthM, minRequiredLengthM);
  const extensionPerEndM = Math.max(0, Math.round((effectiveLengthM - projectedLengthM) / 2));

  const actualRampLen = Math.max(10, (effectiveLengthM - flatCrestMin) / 2);
  const actualMaxGradePct = ((slopeFactor * targetDeckY) / actualRampLen) * 100;

  return {
    name,
    kind,
    centerLat,
    centerLon,
    worldX: Math.round(wp.x * 10) / 10,
    worldZ: Math.round(wp.z * 10) / 10,
    realLengthM: Math.round(realLengthM),
    projectedLengthM: Math.round(projectedLengthM),
    uniform8LengthM: Math.round(realLengthM / 8),
    targetDeckY: Math.round(targetDeckY * 100) / 100,
    clearanceUnderM: Math.round(clearanceUnderM * 100) / 100,
    minRequiredLengthM,
    effectiveLengthM: Math.round(effectiveLengthM),
    extensionPerEndM,
    maxGradePct: Math.round(actualMaxGradePct * 10) / 10,
    status: kind === 'bridge' ? 'river_span' : extensionPerEndM > 0 ? 'extended' : 'natural',
  };
}

// ---------------------------------------------------------------------------
// Hero Zone compound buffer specs (prevents miniature "toy" landmarks!)
// ---------------------------------------------------------------------------

export interface HeroZoneSpec {
  id: string;
  name: string;
  category: 'temple' | 'campus' | 'civic' | 'park' | 'island' | 'market' | 'transit' | 'industry';
  lat: number;
  lon: number;
  /** Approximate real-world compound footprint (meters E-W x N-S) */
  realWidthM: number;
  realDepthM: number;
  /** Desired element scale divisor (e.g., 2.5 means 1:2.5) */
  targetDivisor: number;
  /** Hard playable minimum so courtyards/parking/gates never feel toy-sized */
  minWorldWidthM: number;
  minWorldDepthM: number;
  /** Compound vertical elevation / terrace target (real relief m above river) */
  realReliefM: number;
  /** Desi approach layering ordered outer -> inner */
  approachLayers: string[];
  note: string;
}

export const HERO_ZONE_SPECS: HeroZoneSpec[] = [
  {
    id: 'kamakhya',
    name: 'Kamakhya Temple Complex',
    category: 'temple',
    lat: 26.1664,
    lon: 91.7055,
    realWidthM: 280,
    realDepthM: 210,
    targetDivisor: 2.2,
    minWorldWidthM: 128,
    minWorldDepthM: 96,
    realReliefM: 105,
    approachLayers: ['Nilachal Switchback', 'Entry Arch Gate', 'Prasad Bazaar Lane', 'Parking Apron', 'Stone Staircase', 'Sanctum Courtyard'],
    note: 'Hilltop terraced compound with full approach bazaar & parking bay.',
  },
  {
    id: 'umananda',
    name: 'Umananda Island & Temple',
    category: 'island',
    lat: 26.1966,
    lon: 91.7449,
    realWidthM: 185,
    realDepthM: 130,
    targetDivisor: 2.2,
    minWorldWidthM: 88,
    minWorldDepthM: 64,
    realReliefM: 26,
    approachLayers: ['River Ferry Ghat', 'Tea & Prasad Counter', 'Rock Steps', 'Shiva Mandir Terrace'],
    note: 'Sized to feel walkable with lush grove while preserving wide river channels.',
  },
  {
    id: 'dighalipukhuri',
    name: 'Dighalipukhuri Tank & Park',
    category: 'park',
    lat: 26.1869,
    lon: 91.7512,
    realWidthM: 165,
    realDepthM: 360,
    targetDivisor: 3.0,
    minWorldWidthM: 48,
    minWorldDepthM: 94,
    realReliefM: 0,
    approachLayers: ['Perimeter Ring Road', 'Tree-lined Promenade', 'Boating Jetty', 'Open Tank Water'],
    note: 'Enlarged slightly relative to core streets without overlapping ring roads.',
  },
  {
    id: 'gauhati_university',
    name: 'Gauhati University Campus',
    category: 'campus',
    lat: 26.1536,
    lon: 91.6626,
    realWidthM: 900,
    realDepthM: 620,
    targetDivisor: 3.8,
    minWorldWidthM: 220,
    minWorldDepthM: 155,
    realReliefM: 4,
    approachLayers: ['NH-27 Campus Gate', 'Clocktower Avenue', 'Tree-lined Lawn', 'Admin Block & Hostels'],
    note: 'Anchors western Jalukbari corridor with iconic white arch gate.',
  },
  {
    id: 'dispur_secretariat',
    name: 'Assam Secretariat (Dispur)',
    category: 'civic',
    lat: 26.1408,
    lon: 91.7902,
    realWidthM: 340,
    realDepthM: 260,
    targetDivisor: 2.8,
    minWorldWidthM: 120,
    minWorldDepthM: 92,
    realReliefM: 0,
    approachLayers: ['G.S. Road Service Lane', 'Security Arch', 'Ceremonial Lawn', 'Janata Bhawan Forecourt'],
    note: 'Framed with wide lawns and perimeter walls off G.S. Road.',
  },
  {
    id: 'kalakshetra',
    name: 'Srimanta Sankaradeva Kalakshetra',
    category: 'civic',
    lat: 26.1301,
    lon: 91.8226,
    realWidthM: 320,
    realDepthM: 240,
    targetDivisor: 2.6,
    minWorldWidthM: 118,
    minWorldDepthM: 90,
    realReliefM: 0,
    approachLayers: ['Panjabari Road Gate', 'Parking Plaza', 'Bamboo Heritage Courtyard', 'Namghar & Amphitheatre'],
    note: 'Eastern cultural showcase finale for Bihu events.',
  },
  {
    id: 'paltan_station',
    name: 'Guwahati Railway Station (Paltan)',
    category: 'transit',
    lat: 26.1816,
    lon: 91.7506,
    realWidthM: 260,
    realDepthM: 110,
    targetDivisor: 2.5,
    minWorldWidthM: 96,
    minWorldDepthM: 48,
    realReliefM: 0,
    approachLayers: ['Auto & Bus Forecourt', 'Foot Overbridge', 'Clock Facade Portico', 'Platform Tracks'],
    note: 'Busy arrival hub connecting Paltan Bazaar & G.S. Road.',
  },
  {
    id: 'fancy_bazaar',
    name: 'Fancy Bazaar Market Core',
    category: 'market',
    lat: 26.1846,
    lon: 91.7377,
    realWidthM: 280,
    realDepthM: 220,
    targetDivisor: 3.4,
    minWorldWidthM: 84,
    minWorldDepthM: 68,
    realReliefM: 0,
    approachLayers: ['M.G. Road Arch', 'Awning Shopfront Lanes', 'Wholesale Godown Alleys', 'Riverfront Ghat'],
    note: 'Tight desi market grid kept wide enough for autos and rickshaws.',
  },
  {
    id: 'pan_bazaar_core',
    name: 'Cotton Univ · High Court · Planetarium',
    category: 'civic',
    lat: 26.1924,
    lon: 91.7498,
    realWidthM: 340,
    realDepthM: 180,
    targetDivisor: 3.3,
    minWorldWidthM: 104,
    minWorldDepthM: 52,
    realReliefM: 2,
    approachLayers: ['Brahmaputra Promenade', 'Heritage Brick Frontage', 'Bookshop Strip', 'Ropeway Lower Terminal'],
    note: 'Academic & judicial riverfront spine near Umananda ferry ghat.',
  },
  {
    id: 'basistha_temple',
    name: 'Basistha Temple & Ashram',
    category: 'temple',
    lat: 26.1066,
    lon: 91.7977,
    realWidthM: 170,
    realDepthM: 150,
    targetDivisor: 2.4,
    minWorldWidthM: 76,
    minWorldDepthM: 68,
    realReliefM: 42,
    approachLayers: ['Basistha Chariali Road', 'Forest Stream Bridge', 'Ashram Courtyard', 'Stone Steps'],
    note: 'Foothill sanctuary anchoring the southern city border.',
  },
  {
    id: 'noonmati_refinery',
    name: 'Noonmati IOCL Refinery',
    category: 'industry',
    lat: 26.1835,
    lon: 91.8124,
    realWidthM: 520,
    realDepthM: 380,
    targetDivisor: 4.0,
    minWorldWidthM: 132,
    minWorldDepthM: 96,
    realReliefM: 4,
    approachLayers: ['Refinery Main Gate', 'Pipe Rack Yard', 'Storage Tank Farm', 'Distillation Towers'],
    note: 'Industrial skyline landmark on the eastern edge.',
  },
  {
    id: 'beltola_bazaar',
    name: 'Beltola Weekly Bazaar',
    category: 'market',
    lat: 26.1255,
    lon: 91.7985,
    realWidthM: 220,
    realDepthM: 150,
    targetDivisor: 3.0,
    minWorldWidthM: 74,
    minWorldDepthM: 54,
    realReliefM: 0,
    approachLayers: ['Six Mile Link Road', 'Canopy Stall Grid', 'Auto Stand', 'Market Plaza'],
    note: 'Southern desi market hub connecting Dispur and Basistha.',
  },
];

export interface HeroZoneCalc {
  id: string;
  name: string;
  category: HeroZoneSpec['category'];
  worldX: number;
  worldZ: number;
  realWidthM: number;
  realDepthM: number;
  uniform8WidthM: number;
  uniform8DepthM: number;
  worldWidthM: number;
  worldDepthM: number;
  effectiveDivisorX: number;
  worldElevationM: number;
  approachLayers: string[];
  note: string;
  overlapsWith: string[];
}

export function computeHeroZones(lut: RadialWarpLUT, cfg: MapProjectionConfig): HeroZoneCalc[] {
  const mult = Math.max(0.6, Math.min(1.6, cfg.heroScaleMultiplier));
  const zones: HeroZoneCalc[] = HERO_ZONE_SPECS.map((s) => {
    const wp = projectGpsToWorld(s.lat, s.lon, lut);
    const w = Math.max(s.minWorldWidthM * mult, (s.realWidthM / s.targetDivisor) * mult);
    const d = Math.max(s.minWorldDepthM * mult, (s.realDepthM / s.targetDivisor) * mult);
    return {
      id: s.id,
      name: s.name,
      category: s.category,
      worldX: Math.round(wp.x * 10) / 10,
      worldZ: Math.round(wp.z * 10) / 10,
      realWidthM: s.realWidthM,
      realDepthM: s.realDepthM,
      uniform8WidthM: Math.round(s.realWidthM / 8),
      uniform8DepthM: Math.round(s.realDepthM / 8),
      worldWidthM: Math.round(w),
      worldDepthM: Math.round(d),
      effectiveDivisorX: Math.round((s.realWidthM / w) * 10) / 10,
      worldElevationM: Math.round((s.realReliefM / cfg.verticalScaleDivisor) * 10) / 10,
      approachLayers: s.approachLayers,
      note: s.note,
      overlapsWith: [],
    };
  });

  // Pairwise footprint overlap check (with 8 m buffer clearance)
  for (let i = 0; i < zones.length; i++) {
    for (let j = i + 1; j < zones.length; j++) {
      const a = zones[i];
      const b = zones[j];
      const dx = Math.abs(a.worldX - b.worldX);
      const dz = Math.abs(a.worldZ - b.worldZ);
      const needX = (a.worldWidthM + b.worldWidthM) * 0.5 + 8;
      const needZ = (a.worldDepthM + b.worldDepthM) * 0.5 + 8;
      if (dx < needX && dz < needZ) {
        a.overlapsWith.push(b.name);
        b.overlapsWith.push(a.name);
      }
    }
  }
  return zones;
}

// ---------------------------------------------------------------------------
// Vice City-style locked city exit barrier calculation
// ---------------------------------------------------------------------------

export interface LockedExitCalc {
  id: string;
  label: string;
  subtitle: string;
  roadClass: string;
  worldX: number;
  worldZ: number;
  angleRad: number;
  roadWidthM: number;
  barrierCount: number;
}

export function computeLockedExitBarriers(
  exits: Array<{ id: string; label: string; subtitle: string; roadClass: RoadClassKey; lat: number; lon: number; angleDeg: number }>,
  lut: RadialWarpLUT,
  cfg: MapProjectionConfig,
): LockedExitCalc[] {
  return exits.map((ex) => {
    const wp = projectGpsToWorld(ex.lat, ex.lon, lut);
    // Clamp gently onto playable border frame if it extends past
    const x = Math.max(-cfg.playableHalfWidthM + 18, Math.min(cfg.playableHalfWidthM - 18, wp.x));
    const z = Math.max(-cfg.playableHalfDepthM + 18, Math.min(cfg.playableHalfDepthM - 18, wp.z));
    const dim = computeRoadDimensions(ex.roadClass, false, cfg);
    const barrierUnitM = 2.4;
    return {
      id: ex.id,
      label: ex.label,
      subtitle: ex.subtitle,
      roadClass: ex.roadClass,
      worldX: Math.round(x * 10) / 10,
      worldZ: Math.round(z * 10) / 10,
      angleRad: (ex.angleDeg * Math.PI) / 180,
      roadWidthM: dim.carriageWidthM,
      barrierCount: Math.max(3, Math.ceil((dim.carriageWidthM + 2.0) / barrierUnitM)),
    };
  });
}
