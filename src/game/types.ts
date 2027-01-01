export type GamePhase = 'title' | 'playing' | 'paused';

export type VehicleId =
  | 'foot'
  | 'cycle'
  | 'scooty'
  | 'bike'
  | 'bullet_350'
  | 'streetfighter'
  | 'adv_tourer'
  | 'hand_rickshaw'
  | 'auto'
  | 'toto'
  | 'car'
  | 'car_sedan'
  | 'car_ambassador'
  | 'car_crossover'
  | 'car_mpv'
  | 'car_suv'
  | 'car_jeep'
  | 'car_pickup'
  | 'car_ev'
  | 'car_coupe';

export type VehicleCategory = 'cars' | 'bikes' | 'rickshaws' | 'walk';
export type DrivetrainKind = 'fwd' | 'rwd' | 'awd' | 'ev' | '2wheel' | '3wheel' | 'pedal' | 'foot';
export type HornKind = 'voice' | 'bell' | 'scooty' | 'bike' | 'thumper' | 'auto' | 'toto_party' | 'car' | 'retro' | 'suv' | 'ev';

export type WeatherMode = 'clear' | 'mist' | 'monsoon' | 'golden';
export type TimePreset = 'auto' | 'morning' | 'afternoon' | 'sunset' | 'night';

export type SurfaceKind = 'tarmac' | 'wet_tarmac' | 'bridge' | 'grass' | 'sand';

export type PhotoFilterPreset = 'none' | 'assam_gold' | 'monsoon_noir' | 'warm_sunset' | 'crisp_day' | 'vhs' | 'pop_art';

export type ModalType = null | 'map' | 'garage' | 'passport';

export type ContractKind = 'passenger_fare' | 'tea_express' | 'vip_transfer' | 'bridge_sprint';

export interface ContractOffer {
  id: string;
  kind: ContractKind;
  title: string;
  clientName: string;
  pickupLabel: string;
  pickupX: number;
  pickupZ: number;
  dropLabel: string;
  dropX: number;
  dropZ: number;
  distanceM: number;
  rewardInr: number;
  recommendedCategory: VehicleCategory;
}

export interface ActiveContract extends ContractOffer {
  stage: 'to_pickup' | 'to_drop';
  startedAtSec: number;
  elapsedSec: number;
  cleanBonusInr: number;
  isCourierRun?: boolean;
  fragile?: boolean;
  integrityPct?: number; // 0..100 for fragile chai/medical runs
  timeLimitSec?: number | null;
  checkpoints?: Array<{ label: string; x: number; z: number; reached: boolean }>;
}

export interface PitstopPrompt {
  id: string;
  kind: 'gas_station' | 'restaurant' | 'tea_garden';
  name: string;
  costInr: number;
  actionLabel: string;
}

export interface SaveState {
  version: number;
  activeVehicle: VehicleId;
  weatherMode: WeatherMode;
  timePreset: TimePreset;
  muted: boolean;
  playerX: number;
  playerY?: number;
  playerZ: number;
  playerYaw: number;
  totalDistanceKm: number;
  topSpeedKmh: number;
  vehicleColors?: Partial<Record<VehicleId, string>>;
  moneyInr?: number;
  fuelPct?: number;
  damagePct?: number;
  totalFaresDone?: number;
  bestSpeedTrapKmh?: number;
  discoveredDistricts?: string[];
  parkedVehicle?: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    kind: VehicleId;
  } | null;
  activeContract?: ActiveContract | null;
  visitedSpots?: string[];
  gamusaCollected?: string[];
  sunriseGhatsSnapped?: string[];
  triviaAnswered?: string[];
  receiptLog?: ReceiptEntry[];
  mudLevel?: number;
  garageUpgrades?: { gripTires: boolean; ledLamps: boolean; ecoEngine: boolean; hornPack: boolean };
  unlockedTrophies?: string[];
  bestSprintSec?: number | null;
  eventPreset?: 'normal' | 'durga_puja' | 'book_fair';
  graphicsPreset?: 'low' | 'balanced' | 'high' | 'ultra';
  colorblindMinimap?: boolean;
  touchWheelMode?: boolean;
  sandboxMode?: boolean;
  onboardingDone?: boolean;
}

export interface ReceiptEntry {
  id: string;
  label: string;
  amountInr: number;
  timeLabel: string;
}

export interface MinimapTrafficDot {
  x: number;
  z: number;
  kind: 'bus' | 'auto' | 'car' | 'van' | 'bike' | 'toto';
}

export interface HudSnapshot {
  phase: GamePhase;
  district: string;
  speedKmh: number;
  gear: string; // 'R' | 'N' | '1'..'6' | 'WALK'
  rpmPct: number; // 0..1
  slipRatio: number; // 0..1
  surfaceKind: SurfaceKind;
  elevationM: number;
  activeVehicle: VehicleId;
  vehicleColors: Partial<Record<VehicleId, string>>;
  lifestyleLabel: string;
  headlightsOn: boolean;
  hazardsOn: boolean;
  cruiseSpeedKmh: number | null;
  indicator: 'none' | 'left' | 'right';
  weather: WeatherMode;
  weatherPreset: WeatherMode | 'auto';
  timeOfDay: number; // 0..24
  timeLabel: string;
  timePreset: TimePreset;
  rainIntensity: number;
  customWaypoint: { x: number; z: number; label: string } | null;
  routePoints: Array<{ x: number; z: number }>;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  parkedVehiclePos: { x: number; z: number; name: string } | null;
  toast: { id: number; text: string; sub?: string; tone: 'info' | 'warn' } | null;
  modal: ModalType;
  muted: boolean;
  hasSave: boolean;
  trafficDots: MinimapTrafficDot[];
  lockedExits: LockedExitPin[];
  upcomingSignal: {
    state: 'green' | 'amber' | 'red';
    distance: number;
    label: string;
  } | null;
  radioStation: 'off' | 'folk' | 'lofi' | 'bihu' | 'rain' | 'funk';
  radioVolume: number;
  sfxVolume: number;
  cameraMode: 'close' | 'chase' | 'first_person' | 'hood';
  graphicsQuality: 'low' | 'medium' | 'high';
  frameRateLimit: 'low' | 'mid' | 'high';
  mouseSensitivity: number;
  invertY: boolean;
  mouseGyro: boolean;
  dynamicResScale: boolean;
  photoMode: boolean;
  photoFov: number;
  photoFilter: PhotoFilterPreset;
  photoHideUi: boolean;
  totalDistanceKm: number;
  topSpeedKmh: number;
  moneyInr: number;
  fuelPct: number;
  damagePct: number;
  healthPct: number;
  armorPct: number;
  wantedLevel: number;
  policeBlips: Array<{ x: number; z: number; yaw: number }>;
  neighborhoodBanner: { id: number; title: string; subtitle: string } | null;
  activeWeapon: 'unarmed' | 'pistol' | 'rifle' | 'grenade';
  ammoPistol: number;
  ammoRifle: number;
  ammoGrenade: number;
  aiming: boolean;
  reticleSpread: number;
  hitMarkerAlpha: number;
  hitMarkerKill: boolean;
  weaponWheelOpen: boolean;
  vehicleFireSec: number | null;
  seamlessPrompt: { label: string; sub: string; costInr?: number } | null;
  isOnRooftop: boolean;
  stuntMode: boolean;
  turboAutoActive: boolean;
  dancing: boolean;
  chaiBuffSec: number;
  chillAuraSec: number;
  comicPopup: { id: number; text: string; color: string; angle: number } | null;
  debugStats?: {
    fps: number;
    drawCalls: number;
    triangles: number;
    activeChunks: number;
  };
  totalFaresDone: number;
  bestSpeedTrapKmh: number;
  discoveredDistricts: string[];
  totalDistrictCount: number;
  activeContract: ActiveContract | null;
  availableOffers: ContractOffer[];
  pitstopNearby: PitstopPrompt | null;
  comboHud: { label: string; bonusInr: number; progress: number } | null;
  nearbyPortal: {
    id: LandmarkId;
    label: string;
    subtitle: string;
    action: 'enter' | 'exit';
  } | null;
  activeInterior: {
    id: LandmarkId;
    name: string;
    subtitle: string;
  } | null;
  portalFadeAlpha: number;
  portalLocations: Array<{ id: LandmarkId; name: string; x: number; z: number }>;
  landmarkPins?: Array<{ id: string; name: string; category: 'heritage' | 'cafe' | 'park' | 'tea_estate' | 'market' | 'food' | 'shop'; x: number; z: number }>;
  railTrackPoints?: Array<{ x: number; z: number }>;
  railTrains?: Array<{ x: number; z: number; yaw: number; label: string; kind: 'express' | 'lhb' | 'freight' }>;
  visitedSpots?: string[];
  bookLaneProgress?: number;
  foodCrawlProgress?: number;
  currentRoadName?: string;
  gamusaCollected?: string[];
  sunriseGhatsSnapped?: string[];
  triviaAnswered?: string[];
  receiptLog?: ReceiptEntry[];
  mudLevel?: number;
  garageUpgrades?: { gripTires: boolean; ledLamps: boolean; ecoEngine: boolean; hornPack: boolean };
  unlockedTrophies?: string[];
  bestSprintSec?: number | null;
  eventPreset?: 'normal' | 'durga_puja' | 'book_fair';
  graphicsPreset?: 'low' | 'balanced' | 'high' | 'ultra';
  colorblindMinimap?: boolean;
  touchWheelMode?: boolean;
  sandboxMode?: boolean;
  fuelPriceInr?: number;
  nearbyInteract?: {
    id: string;
    kind: 'gate' | 'plaque' | 'tribute';
    label: string;
    subtitle: string;
  } | null;
  activePlaque?: {
    id: string;
    title: string;
    year: string;
    body: string;
  } | null;
  boatingHud?: {
    boatStyle: BoatStyleId;
    tourActive: boolean;
    buoysCollected: number;
    totalBuoys: number;
    timeLeftS: number;
    score: number;
    speciesSpotted: string[];
    totalSpecies: number;
    bestScore: number;
    nextBuoyLabel?: string;
    completed?: boolean;
    isRiver?: boolean;
  } | null;
  interiorMap?: InteriorMinimapData | null;
}

export interface InteriorMinimapData {
  kind: 'lake' | 'park' | 'campus' | 'temple' | 'station' | 'heritage' | 'museum';
  title: string;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  exitGate: { x: number; z: number; label: string };
  subPortal?: { x: number; z: number; label: string };
  waterRect?: { x: number; z: number; w: number; d: number };
  islands?: Array<{ x: number; z: number; rx: number; rz: number }>;
  bridgeLine?: { x1: number; z1: number; x2: number; z2: number };
  tracks?: Array<{ z: number; x1: number; x2: number }>;
  highlights?: Array<{ x: number; z: number; label: string; color: string }>;
  buoys?: Array<{ x: number; z: number; active: boolean; done: boolean }>;
  wildlife?: Array<{ x: number; z: number; spotted: boolean; label: string }>;
}

export type BoatStyleId = 'rowboat' | 'swan_pedalo' | 'duck_pedalo' | 'iwt_ferry' | 'river_speedboat';

export type LandmarkId =
  | 'kamakhya_temple'
  | 'guwahati_station'
  | 'cotton_university'
  | 'digholi_pukhuri'
  | 'digholi_boating'
  | 'brahmaputra_ferry'
  | 'river_heritage'
  | 'assam_museum';

export interface VehicleSpec {
  id: VehicleId;
  category: VehicleCategory;
  drivetrain: DrivetrainKind;
  name: string;
  assameseNote: string;
  maxSpeed: number; // m/s in world coordinates
  accel: number;
  brake: number;
  turnRate: number;
  gearCount: number;
  maxRpm: number;
  grip: number;
  offroadGrip: number;
  bodyRollFactor: number;
  massKg: number;
  wheelbase: number;
  suspensionTravel: number;
  rainShelter: number; // 0..1
  lifestyleLabel: string;
  hornType: HornKind;
  description: string;
  accentHex: string;
  colorSwatches: string[];
}

export const VEHICLE_CATALOG: Record<VehicleId, VehicleSpec> = {
  foot: {
    id: 'foot',
    category: 'walk',
    drivetrain: 'foot',
    name: 'On Foot',
    assameseNote: 'Khuj karhi',
    maxSpeed: 4.2,
    accel: 24,
    brake: 30,
    turnRate: 6.5,
    gearCount: 1,
    maxRpm: 180,
    grip: 1.0,
    offroadGrip: 1.05,
    bodyRollFactor: 0.2,
    massKg: 72,
    wheelbase: 0.4,
    suspensionTravel: 0.04,
    rainShelter: 0,
    lifestyleLabel: 'On-Foot Explorer',
    hornType: 'voice',
    description: 'Walk Guwahati roads, flyover ramps, and Brahmaputra bridge walkways freely.',
    accentHex: '#b8aa96',
    colorSwatches: ['#2b6696', '#b84238', '#2f6f5e'],
  },
  // ── 10 CARS ──
  car: {
    id: 'car',
    category: 'cars',
    drivetrain: 'fwd',
    name: 'Guwahati Hatchback',
    assameseNote: 'City daily favorite',
    maxSpeed: 44.0,
    accel: 30,
    brake: 38,
    turnRate: 2.45,
    gearCount: 5,
    maxRpm: 6800,
    grip: 1.0,
    offroadGrip: 0.85,
    bodyRollFactor: 0.95,
    massKg: 1020,
    wheelbase: 2.46,
    suspensionTravel: 0.14,
    rainShelter: 1,
    lifestyleLabel: 'Guwahati Hatch',
    hornType: 'car',
    description: 'Nimble 5-speed hatchback tuned for Pan Bazar lanes and smooth GS Road overtakes.',
    accentHex: '#dce2e8',
    colorSwatches: ['#dce2e8', '#c63b33', '#2d5c8a', '#e3b23c'],
  },
  car_sedan: {
    id: 'car_sedan',
    category: 'cars',
    drivetrain: 'fwd',
    name: 'Executive Sedan',
    assameseNote: 'Silky highway poise',
    maxSpeed: 49.0,
    accel: 32,
    brake: 40,
    turnRate: 2.25,
    gearCount: 6,
    maxRpm: 6900,
    grip: 1.03,
    offroadGrip: 0.8,
    bodyRollFactor: 0.78,
    massKg: 1290,
    wheelbase: 2.72,
    suspensionTravel: 0.14,
    rainShelter: 1,
    lifestyleLabel: 'Executive Cruiser',
    hornType: 'car',
    description: 'Long-wheelbase three-box sedan with crisp 6-speed shifts and steady bridge aerodynamics.',
    accentHex: '#33485c',
    colorSwatches: ['#33485c', '#dfe4ea', '#5e2329', '#1f252c'],
  },
  car_ambassador: {
    id: 'car_ambassador',
    category: 'cars',
    drivetrain: 'rwd',
    name: 'Heritage Ambassador',
    assameseNote: 'Puroni abhijatya',
    maxSpeed: 38.0,
    accel: 22,
    brake: 29,
    turnRate: 2.05,
    gearCount: 4,
    maxRpm: 5200,
    grip: 0.92,
    offroadGrip: 0.94,
    bodyRollFactor: 1.28,
    massKg: 1360,
    wheelbase: 2.52,
    suspensionTravel: 0.19,
    rainShelter: 1,
    lifestyleLabel: 'Heritage Classic',
    hornType: 'retro',
    description: 'Iconic rounded steel fenders, plush couch suspension, and vintage twin-tone horn.',
    accentHex: '#efe2c4',
    colorSwatches: ['#efe2c4', '#1e2124', '#d8a62c', '#3d5c4e'],
  },
  car_crossover: {
    id: 'car_crossover',
    category: 'cars',
    drivetrain: 'fwd',
    name: 'Urban Crossover',
    assameseNote: 'Pothole & flyover champ',
    maxSpeed: 46.0,
    accel: 31,
    brake: 38,
    turnRate: 2.38,
    gearCount: 6,
    maxRpm: 6600,
    grip: 1.0,
    offroadGrip: 0.96,
    bodyRollFactor: 0.92,
    massKg: 1240,
    wheelbase: 2.58,
    suspensionTravel: 0.18,
    rainShelter: 1,
    lifestyleLabel: 'Urban Crossover',
    hornType: 'car',
    description: 'Raised ground clearance, protective cladding, and contrast roof built for monsoon streets.',
    accentHex: '#c85b2c',
    colorSwatches: ['#c85b2c', '#2a6b78', '#d9dde0', '#4f624c'],
  },
  car_mpv: {
    id: 'car_mpv',
    category: 'cars',
    drivetrain: 'fwd',
    name: '7-Seater Highway MPV',
    assameseNote: 'Family Kaziranga tourer',
    maxSpeed: 43.0,
    accel: 25,
    brake: 35,
    turnRate: 1.98,
    gearCount: 5,
    maxRpm: 6000,
    grip: 0.97,
    offroadGrip: 0.9,
    bodyRollFactor: 1.12,
    massKg: 1620,
    wheelbase: 2.86,
    suspensionTravel: 0.18,
    rainShelter: 1,
    lifestyleLabel: 'Highway Tourer',
    hornType: 'suv',
    description: 'Long-roof family carrier with heavy planted stability across rain-slicked NH-27 flyovers.',
    accentHex: '#6c7a88',
    colorSwatches: ['#6c7a88', '#edeae4', '#264466', '#693434'],
  },
  car_suv: {
    id: 'car_suv',
    category: 'cars',
    drivetrain: 'awd',
    name: 'Ladder-Frame SUV',
    assameseNote: 'Commanding hill torque',
    maxSpeed: 47.0,
    accel: 30,
    brake: 34,
    turnRate: 1.95,
    gearCount: 6,
    maxRpm: 5600,
    grip: 0.98,
    offroadGrip: 1.08,
    bodyRollFactor: 1.14,
    massKg: 1960,
    wheelbase: 2.82,
    suspensionTravel: 0.23,
    rainShelter: 1,
    lifestyleLabel: 'Full-Size SUV',
    hornType: 'suv',
    description: 'High-riding AWD bruiser with deep suspension travel, bull bar, and deep dual-tone horn.',
    accentHex: '#232930',
    colorSwatches: ['#232930', '#eae6de', '#3d4c3e', '#243c5e'],
  },
  car_jeep: {
    id: 'car_jeep',
    category: 'cars',
    drivetrain: 'awd',
    name: '4x4 Hill Jeep',
    assameseNote: 'Nilachal trail beast',
    maxSpeed: 41.0,
    accel: 31,
    brake: 33,
    turnRate: 2.32,
    gearCount: 5,
    maxRpm: 5800,
    grip: 0.96,
    offroadGrip: 1.16,
    bodyRollFactor: 1.16,
    massKg: 1580,
    wheelbase: 2.42,
    suspensionTravel: 0.26,
    rainShelter: 0.72,
    lifestyleLabel: '4x4 Trail Blazer',
    hornType: 'suv',
    description: 'Open-top roll-cage 4x4 with knobby tires that grip Brahmaputra sandbars and Nilachal climbs.',
    accentHex: '#8d2a24',
    colorSwatches: ['#8d2a24', '#3f5236', '#d6a431', '#22262b'],
  },
  car_pickup: {
    id: 'car_pickup',
    category: 'cars',
    drivetrain: 'rwd',
    name: 'Utility Pickup Camper',
    assameseNote: 'Assam tea-estate hauler',
    maxSpeed: 43.0,
    accel: 28,
    brake: 33,
    turnRate: 2.02,
    gearCount: 5,
    maxRpm: 5400,
    grip: 0.94,
    offroadGrip: 1.08,
    bodyRollFactor: 1.08,
    massKg: 1790,
    wheelbase: 2.98,
    suspensionTravel: 0.22,
    rainShelter: 1,
    lifestyleLabel: 'Tea-Estate Pickup',
    hornType: 'suv',
    description: 'Crew-cab utility truck carrying Assam tea crates in the rear bed with playful RWD drift.',
    accentHex: '#2e5942',
    colorSwatches: ['#2e5942', '#d9d4c7', '#8b3e24', '#2e4663'],
  },
  car_ev: {
    id: 'car_ev',
    category: 'cars',
    drivetrain: 'ev',
    name: 'Micro City EV',
    assameseNote: 'Zero-tailpipe zip',
    maxSpeed: 39.0,
    accel: 39,
    brake: 41,
    turnRate: 2.95,
    gearCount: 1,
    maxRpm: 11000,
    grip: 1.02,
    offroadGrip: 0.84,
    bodyRollFactor: 0.82,
    massKg: 890,
    wheelbase: 2.04,
    suspensionTravel: 0.12,
    rainShelter: 1,
    lifestyleLabel: 'Electric Commuter',
    hornType: 'ev',
    description: 'Featherweight instant-torque EV cube with futuristic cyan LED bar and tight U-turns.',
    accentHex: '#35a9c9',
    colorSwatches: ['#35a9c9', '#edf2f4', '#94c94b', '#4d5b69'],
  },
  car_coupe: {
    id: 'car_coupe',
    category: 'cars',
    drivetrain: 'rwd',
    name: 'Turbo Sport Coupe',
    assameseNote: 'Midnight Saraighat flyer',
    maxSpeed: 58.0,
    accel: 42,
    brake: 46,
    turnRate: 2.52,
    gearCount: 6,
    maxRpm: 8200,
    grip: 1.1,
    offroadGrip: 0.72,
    bodyRollFactor: 0.48,
    massKg: 1310,
    wheelbase: 2.54,
    suspensionTravel: 0.1,
    rainShelter: 1,
    lifestyleLabel: 'Street GT',
    hornType: 'car',
    description: 'Low-slung wide-body coupe with rear wing, razor-flat cornering, and 209 km/h top pace.',
    accentHex: '#d4362c',
    colorSwatches: ['#d4362c', '#e6b822', '#26619c', '#f0f2f5'],
  },

  // ── BIKES, SCOOTER & CYCLE ──
  scooty: {
    id: 'scooty',
    category: 'bikes',
    drivetrain: '2wheel',
    name: 'City Scooty',
    assameseNote: 'Easy lane runner',
    maxSpeed: 26.5,
    accel: 24,
    brake: 28,
    turnRate: 3.3,
    gearCount: 1,
    maxRpm: 6200,
    grip: 0.94,
    offroadGrip: 0.82,
    bodyRollFactor: 1.0,
    massKg: 112,
    wheelbase: 1.24,
    suspensionTravel: 0.09,
    rainShelter: 0.1,
    lifestyleLabel: 'Scooty Rider',
    hornType: 'scooty',
    description: 'CVT twist-and-go torque built for squeezing cleanly past slow-moving traffic.',
    accentHex: '#3f76a8',
    colorSwatches: ['#3f76a8', '#e8dfd1', '#b44858', '#4b6858'],
  },
  bike: {
    id: 'bike',
    category: 'bikes',
    drivetrain: '2wheel',
    name: '125cc Commuter Bike',
    assameseNote: 'Everyday street sprinter',
    maxSpeed: 37.0,
    accel: 32,
    brake: 33,
    turnRate: 2.8,
    gearCount: 5,
    maxRpm: 7600,
    grip: 0.96,
    offroadGrip: 0.88,
    bodyRollFactor: 1.0,
    massKg: 145,
    wheelbase: 1.34,
    suspensionTravel: 0.12,
    rainShelter: 0.05,
    lifestyleLabel: 'City Biker',
    hornType: 'bike',
    description: 'Punchy five-speed commuter built for daily hops across Paltan Bazaar and Chandmari.',
    accentHex: '#b93732',
    colorSwatches: ['#b93732', '#262b30', '#2b598a', '#c99b2a'],
  },
  bullet_350: {
    id: 'bullet_350',
    category: 'bikes',
    drivetrain: '2wheel',
    name: '350cc Heritage Thumper',
    assameseNote: 'Dug-dug Assam pride',
    maxSpeed: 40.0,
    accel: 28,
    brake: 32,
    turnRate: 2.45,
    gearCount: 5,
    maxRpm: 5600,
    grip: 0.98,
    offroadGrip: 0.98,
    bodyRollFactor: 0.9,
    massKg: 195,
    wheelbase: 1.42,
    suspensionTravel: 0.14,
    rainShelter: 0.05,
    lifestyleLabel: 'Royal Thumper',
    hornType: 'thumper',
    description: 'Teardrop steel tank, pea-shooter chrome pipe, and unmistakable low-RPM thump cadence.',
    accentHex: '#1f2326',
    colorSwatches: ['#1f2326', '#692222', '#354a36', '#c59c44'],
  },
  streetfighter: {
    id: 'streetfighter',
    category: 'bikes',
    drivetrain: '2wheel',
    name: '200cc Streetfighter',
    assameseNote: 'Sharp corner carver',
    maxSpeed: 46.5,
    accel: 39,
    brake: 41,
    turnRate: 3.05,
    gearCount: 6,
    maxRpm: 9400,
    grip: 1.04,
    offroadGrip: 0.84,
    bodyRollFactor: 1.08,
    massKg: 156,
    wheelbase: 1.36,
    suspensionTravel: 0.13,
    rainShelter: 0.05,
    lifestyleLabel: 'Naked Sport',
    hornType: 'bike',
    description: 'Aggressive tank shrouds, gold USD forks, and high-revving 6-speed flyover sprints.',
    accentHex: '#e35c1e',
    colorSwatches: ['#e35c1e', '#1f2428', '#2a78b5', '#d9dce0'],
  },
  adv_tourer: {
    id: 'adv_tourer',
    category: 'bikes',
    drivetrain: '2wheel',
    name: '400cc Hill ADV Tourer',
    assameseNote: 'Kamakhya-to-Shillong ready',
    maxSpeed: 45.0,
    accel: 36,
    brake: 37,
    turnRate: 2.65,
    gearCount: 6,
    maxRpm: 8500,
    grip: 1.0,
    offroadGrip: 1.14,
    bodyRollFactor: 0.96,
    massKg: 192,
    wheelbase: 1.48,
    suspensionTravel: 0.21,
    rainShelter: 0.18,
    lifestyleLabel: 'Hill ADV Rider',
    hornType: 'thumper',
    description: 'Tall windscreen, high mudguard beak, and twin panniers soaking up speed bumps effortlessly.',
    accentHex: '#d2b46e',
    colorSwatches: ['#d2b46e', '#2f5848', '#262b30', '#a6382e'],
  },
  cycle: {
    id: 'cycle',
    category: 'bikes',
    drivetrain: 'pedal',
    name: 'Hero Cycle',
    assameseNote: 'Sabse bharosa-mand',
    maxSpeed: 16.5,
    accel: 16,
    brake: 22,
    turnRate: 3.15,
    gearCount: 3,
    maxRpm: 140,
    grip: 0.88,
    offroadGrip: 0.9,
    bodyRollFactor: 1.0,
    massKg: 18,
    wheelbase: 1.12,
    suspensionTravel: 0.06,
    rainShelter: 0,
    lifestyleLabel: 'Pedal Commuter',
    hornType: 'bell',
    description: 'Nimble two-wheel balance for splitting narrow lanes and coastal river drives.',
    accentHex: '#2f6f5e',
    colorSwatches: ['#2f6f5e', '#1f2326', '#9b2e2e', '#325a82'],
  },

  // ── AUTO, TOTO & HAND RICKSHAW ──
  toto: {
    id: 'toto',
    category: 'rickshaws',
    drivetrain: '3wheel',
    name: 'Guwahati Electric Toto',
    assameseNote: 'E-rickshaw party star!',
    maxSpeed: 23.5,
    accel: 28,
    brake: 30,
    turnRate: 3.65,
    gearCount: 1,
    maxRpm: 4200,
    grip: 0.9,
    offroadGrip: 0.88,
    bodyRollFactor: 1.65,
    massKg: 340,
    wheelbase: 1.92,
    suspensionTravel: 0.16,
    rainShelter: 0.75,
    lifestyleLabel: 'Toto Pilot',
    hornType: 'toto_party',
    description: 'Festive electric Toto with swaying passengers, fairy-light trim, crazy tight turns & melody horn!',
    accentHex: '#18a8c9',
    colorSwatches: ['#18a8c9', '#f0b922', '#d64565', '#2da660'],
  },
  auto: {
    id: 'auto',
    category: 'rickshaws',
    drivetrain: '3wheel',
    name: 'Yellow Auto-Rickshaw',
    assameseNote: 'Aamar city icon',
    maxSpeed: 29.5,
    accel: 24,
    brake: 27,
    turnRate: 3.05,
    gearCount: 4,
    maxRpm: 5600,
    grip: 0.92,
    offroadGrip: 0.9,
    bodyRollFactor: 1.45,
    massKg: 420,
    wheelbase: 1.88,
    suspensionTravel: 0.14,
    rainShelter: 0.68,
    lifestyleLabel: 'Auto Driver',
    hornType: 'auto',
    description: 'Articulated front fork, peppy 4-speed 3-wheeler lean, and open-air monsoon canopy.',
    accentHex: '#e0a92b',
    colorSwatches: ['#e0a92b', '#2b7a4b', '#1c1f24', '#3874a8'],
  },
  hand_rickshaw: {
    id: 'hand_rickshaw',
    category: 'rickshaws',
    drivetrain: 'pedal',
    name: 'Heritage Hand Rickshaw',
    assameseNote: 'Fancy Bazaar nostalgia',
    maxSpeed: 12.8,
    accel: 18,
    brake: 24,
    turnRate: 3.45,
    gearCount: 2,
    maxRpm: 160,
    grip: 0.9,
    offroadGrip: 0.96,
    bodyRollFactor: 1.15,
    massKg: 135,
    wheelbase: 1.45,
    suspensionTravel: 0.08,
    rainShelter: 0.55,
    lifestyleLabel: 'Heritage Puller',
    hornType: 'bell',
    description: 'Classic twin-shaft pulled rickshaw with tall spoked wheels, hood canopy, and brass hand bell.',
    accentHex: '#7d2a24',
    colorSwatches: ['#7d2a24', '#2a5a75', '#3e623f', '#a67628'],
  },
};

export const VEHICLE_ORDER: VehicleId[] = [
  'car',
  'car_sedan',
  'car_ambassador',
  'car_crossover',
  'car_mpv',
  'car_suv',
  'car_jeep',
  'car_pickup',
  'car_ev',
  'car_coupe',
  'scooty',
  'bike',
  'bullet_350',
  'streetfighter',
  'adv_tourer',
  'cycle',
  'toto',
  'auto',
  'hand_rickshaw',
  'foot',
];

export interface LockedExitPin {
  id: string;
  label: string;
  destination: string;
  x: number;
  z: number;
  yaw: number;
}

export type TerminalCapKind = 'barricade' | 'gas_station' | 'restaurant';

export interface TerminalCap {
  id: string;
  nodeId: string;
  kind: TerminalCapKind;
  name: string;
  x: number;
  z: number;
  yaw: number;
  roadWidth: number;
}

export interface EngineCallbacks {
  onSnapshot: (snap: HudSnapshot) => void;
}

export interface SpeedBreaker {
  id: string;
  x: number;
  z: number;
  y: number;
  yaw: number;
  width: number;
  bankRad: number;
}

export interface ExpansionJoint {
  id: string;
  edgeId: string;
  x: number;
  z: number;
  y: number;
  yaw: number;
  width: number;
  bankRad: number;
}

export interface HighwayGantry {
  id: string;
  x: number;
  z: number;
  y: number;
  yaw: number;
  spanWidth: number;
  primaryText: string;
  secondaryText: string;
}

export interface CityAuditReport {
  totalNodes: number;
  totalEdges: number;
  deadEndNodes: string[];
  flyoverClearanceM: number;
  bridgeDeckHeightM: number;
  lockedExitCount: number;
  terminalCount?: number;
  gantryCount?: number;
  speedBreakerCount?: number;
}
