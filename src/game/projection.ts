/**
 * Single shared coordinate projection for the rebuilt Guwahati world.
 *
 * STEP 1 guarantees:
 * - Old warped world stays in the repository but is NOT loaded (`USE_OLD_WORLD = false`).
 * - Exact linear scale: 1 world unit = 1 metre everywhere (zero radial warp).
 * - Equirectangular tangent plane anchored at central Guwahati (Pan Bazar).
 * - Exact invertible GPS <-> world transforms shared by roads, physics, traffic, GPS, and minimap.
 */

export const USE_OLD_WORLD = false;
export const WORLD_UNITS_PER_METER = 1;
export const NEW_SAVE_KEY = 'guwahati_lahe_lahe_save_v4_1m';
export const OLD_SAVE_KEY = 'guwahati_lahe_lahe_save_v3';
export const WATER_Y = -1.4;

export const WORLD_ORIGIN = {
  lat: 26.1835,
  lon: 91.7475,
  label: 'Pan Bazar Core (Linear 1:1m Tangent Plane)',
} as const;

/** Metres per degree of latitude near 26.18° N (WGS84 local approximation). */
export const M_PER_DEG_LAT = 110790;

/** Metres per degree of longitude at the shared origin latitude. */
export const M_PER_DEG_LON = 111320 * Math.cos((WORLD_ORIGIN.lat * Math.PI) / 180);

export interface WorldPoint2D {
  x: number;
  z: number;
}

export interface GpsPoint {
  lat: number;
  lon: number;
}

/**
 * Linear, zero-warp GPS -> World (1 unit = 1 metre).
 * +X = East, -Z = North, +Z = South.
 */
export function projectGpsToWorld(lat: number, lon: number): WorldPoint2D {
  return {
    x: (lon - WORLD_ORIGIN.lon) * M_PER_DEG_LON * WORLD_UNITS_PER_METER,
    z: -(lat - WORLD_ORIGIN.lat) * M_PER_DEG_LAT * WORLD_UNITS_PER_METER,
  };
}

/**
 * Exact inverse World -> GPS transform (1 unit = 1 metre).
 */
export function unprojectWorldToGps(x: number, z: number): GpsPoint {
  return {
    lat: WORLD_ORIGIN.lat - z / (M_PER_DEG_LAT * WORLD_UNITS_PER_METER),
    lon: WORLD_ORIGIN.lon + x / (M_PER_DEG_LON * WORLD_UNITS_PER_METER),
  };
}

/** Flat horizontal distance in metres between two world points. */
export function distanceMeters(a: WorldPoint2D, b: WorldPoint2D): number {
  return Math.hypot(b.x - a.x, b.z - a.z);
}

/** Bounds of the temporary Step 1 flat 1:1m calibration pad (no invented roads). */
export const CLEAN_BASE_PAD = {
  minX: -160,
  maxX: 160,
  minZ: -48,
  maxZ: 160,
  deckY: 0,
  riverBedY: -3.6,
} as const;

/** Single source of truth for Step 1 clean base ground/water-bed elevation. */
export function cleanBaseHeightAt(x: number, z: number): number {
  if (
    x >= CLEAN_BASE_PAD.minX &&
    x <= CLEAN_BASE_PAD.maxX &&
    z >= CLEAN_BASE_PAD.minZ &&
    z <= CLEAN_BASE_PAD.maxZ
  ) {
    return CLEAN_BASE_PAD.deckY;
  }
  return CLEAN_BASE_PAD.riverBedY;
}

export function isCleanBaseWater(x: number, z: number): boolean {
  return cleanBaseHeightAt(x, z) < WATER_Y;
}
