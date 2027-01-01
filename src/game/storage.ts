import { OSM_SPAWN } from './cityGraph';
import { getPanBazarGraph } from './panBazarGraph';
import { OLD_SAVE_KEY, USE_OLD_WORLD } from './projection';
import { SaveState, VEHICLE_ORDER, VehicleId } from './types';

const PAN_BAZAR_SAVE_KEY = 'guwahati_lahe_lahe_save_v5_panbazar';
const SAVE_KEY = USE_OLD_WORLD ? OLD_SAVE_KEY : PAN_BAZAR_SAVE_KEY;

export function createInitialSave(): SaveState {
  const pbSpawn = USE_OLD_WORLD ? null : getPanBazarGraph().spawn;
  return {
    version: USE_OLD_WORLD ? 3 : 5,
    activeVehicle: 'car',
    weatherMode: 'clear',
    timePreset: 'afternoon',
    muted: false,
    playerX: pbSpawn ? pbSpawn.x : OSM_SPAWN.x,
    playerY: pbSpawn ? pbSpawn.y : 0,
    playerZ: pbSpawn ? pbSpawn.z : OSM_SPAWN.z,
    playerYaw: pbSpawn ? pbSpawn.yaw : -Math.PI / 2,
    totalDistanceKm: 0,
    topSpeedKmh: 0,
    vehicleColors: {},
    moneyInr: 450,
    fuelPct: 100,
    damagePct: 0,
    totalFaresDone: 0,
    bestSpeedTrapKmh: 0,
    discoveredDistricts: ['Pan Bazar'],
    parkedVehicle: null,
    activeContract: null,
    visitedSpots: [],
    gamusaCollected: [],
    sunriseGhatsSnapped: [],
    triviaAnswered: [],
    receiptLog: [],
    mudLevel: 0,
    garageUpgrades: { gripTires: false, ledLamps: false, ecoEngine: false, hornPack: false },
    unlockedTrophies: [],
    bestSprintSec: null,
    eventPreset: 'normal',
    graphicsPreset: 'balanced',
    colorblindMinimap: false,
    touchWheelMode: false,
    sandboxMode: false,
    onboardingDone: false,
  };
}

export function hasSavedGame(): boolean {
  try {
    return window.localStorage.getItem(SAVE_KEY) !== null;
  } catch {
    return false;
  }
}

export function loadSave(): SaveState {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return createInitialSave();
    const parsed = JSON.parse(raw) as Partial<SaveState>;
    const base = createInitialSave();
    const validVehicles = new Set<VehicleId>(VEHICLE_ORDER);
    const pv = parsed.parkedVehicle;
    const validParked =
      pv &&
      typeof pv.x === 'number' &&
      typeof pv.y === 'number' &&
      typeof pv.z === 'number' &&
      typeof pv.yaw === 'number' &&
      validVehicles.has(pv.kind) &&
      pv.kind !== 'foot'
        ? { x: pv.x, y: pv.y, z: pv.z, yaw: pv.yaw, kind: pv.kind }
        : null;
    const ac = parsed.activeContract;
    const validContract =
      ac &&
      typeof ac.id === 'string' &&
      typeof ac.pickupX === 'number' &&
      typeof ac.pickupZ === 'number' &&
      typeof ac.dropX === 'number' &&
      typeof ac.dropZ === 'number' &&
      (ac.stage === 'to_pickup' || ac.stage === 'to_drop')
        ? ac
        : null;
    return {
      ...base,
      ...parsed,
      activeVehicle: validVehicles.has(parsed.activeVehicle as VehicleId)
        ? (parsed.activeVehicle as VehicleId)
        : base.activeVehicle,
      playerY: typeof parsed.playerY === 'number' && Number.isFinite(parsed.playerY) ? parsed.playerY : base.playerY,
      totalDistanceKm: typeof parsed.totalDistanceKm === 'number' ? parsed.totalDistanceKm : 0,
      topSpeedKmh: typeof parsed.topSpeedKmh === 'number' ? parsed.topSpeedKmh : 0,
      vehicleColors:
        parsed.vehicleColors && typeof parsed.vehicleColors === 'object' ? parsed.vehicleColors : {},
      moneyInr: typeof parsed.moneyInr === 'number' ? Math.max(0, Math.round(parsed.moneyInr)) : base.moneyInr,
      fuelPct: typeof parsed.fuelPct === 'number' ? Math.max(0, Math.min(100, parsed.fuelPct)) : 100,
      damagePct: typeof parsed.damagePct === 'number' ? Math.max(0, Math.min(100, parsed.damagePct)) : 0,
      totalFaresDone: typeof parsed.totalFaresDone === 'number' ? parsed.totalFaresDone : 0,
      bestSpeedTrapKmh: typeof parsed.bestSpeedTrapKmh === 'number' ? parsed.bestSpeedTrapKmh : 0,
      discoveredDistricts: Array.isArray(parsed.discoveredDistricts)
        ? parsed.discoveredDistricts.filter((d): d is string => typeof d === 'string')
        : base.discoveredDistricts,
      parkedVehicle: validParked,
      activeContract: validContract,
      visitedSpots: Array.isArray(parsed.visitedSpots) ? parsed.visitedSpots.filter((s): s is string => typeof s === 'string') : [],
      gamusaCollected: Array.isArray(parsed.gamusaCollected) ? parsed.gamusaCollected.filter((s): s is string => typeof s === 'string') : [],
      sunriseGhatsSnapped: Array.isArray(parsed.sunriseGhatsSnapped) ? parsed.sunriseGhatsSnapped.filter((s): s is string => typeof s === 'string') : [],
      triviaAnswered: Array.isArray(parsed.triviaAnswered) ? parsed.triviaAnswered.filter((s): s is string => typeof s === 'string') : [],
      receiptLog: Array.isArray(parsed.receiptLog) ? parsed.receiptLog.slice(0, 30) : [],
      mudLevel: typeof parsed.mudLevel === 'number' ? Math.max(0, Math.min(1, parsed.mudLevel)) : 0,
      garageUpgrades: parsed.garageUpgrades && typeof parsed.garageUpgrades === 'object'
        ? {
            gripTires: Boolean(parsed.garageUpgrades.gripTires),
            ledLamps: Boolean(parsed.garageUpgrades.ledLamps),
            ecoEngine: Boolean(parsed.garageUpgrades.ecoEngine),
            hornPack: Boolean(parsed.garageUpgrades.hornPack),
          }
        : base.garageUpgrades,
      unlockedTrophies: Array.isArray(parsed.unlockedTrophies) ? parsed.unlockedTrophies.filter((t): t is string => typeof t === 'string') : [],
      bestSprintSec: typeof parsed.bestSprintSec === 'number' ? parsed.bestSprintSec : null,
      eventPreset: parsed.eventPreset === 'durga_puja' || parsed.eventPreset === 'book_fair' ? parsed.eventPreset : 'normal',
      graphicsPreset: parsed.graphicsPreset === 'low' || parsed.graphicsPreset === 'balanced' || parsed.graphicsPreset === 'high' || parsed.graphicsPreset === 'ultra' ? parsed.graphicsPreset : 'balanced',
      colorblindMinimap: Boolean(parsed.colorblindMinimap),
      touchWheelMode: Boolean(parsed.touchWheelMode),
      sandboxMode: Boolean(parsed.sandboxMode),
      onboardingDone: Boolean(parsed.onboardingDone),
    };
  } catch {
    return createInitialSave();
  }
}

export function persistSave(state: SaveState): void {
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or sandbox errors cleanly
  }
}

export function clearSave(): void {
  try {
    window.localStorage.removeItem(SAVE_KEY);
  } catch {
    // Ignore
  }
}
