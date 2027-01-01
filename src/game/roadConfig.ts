/**
 * Single configuration file for road widths, bridge clearances, ramp profiles,
 * junction rounding, and overlap-narrowing bounds in Pan Bazar.
 *
 * All units are metres (1 world unit = 1 metre).
 */

export const ROAD_WIDTH_CONFIG = {
  // Base drivable road widths (metres) — strictly per spec
  baseWidths: {
    primary: 14,
    primary_link: 14,
    secondary: 12,
    secondary_link: 12,
    tertiary: 10,
    tertiary_link: 10,
    residential: 8,
    unclassified: 8,
    construction: 8,
    service: 6,
    living_street: 6,
    // Walk-only paths stay as they were
    footway: 2.2,
    steps: 2.4,
    path: 1.8,
  } as Record<string, number>,

  /** Extra width added to drivable bridges and ramps over their connected road width. */
  bridgeExtraWidthM: 2,

  /** Minimum clearance allowed between ground road surface and bridge deck underside. */
  minBridgeClearanceM: 6.0,

  /** Elevation of ground-level drivable roads above terrain plane y = 0. */
  groundRoadY: 0.04,

  /** Elevation of ground-level walk-only paths above terrain plane y = 0. */
  groundWalkY: 0.055,

  /** Rendered soffit/slab depth of drivable bridges (deck bottom = y - thickness). */
  bridgeDeckThicknessM: 0.85,

  /** Rendered soffit/slab depth of walk-only footbridges. */
  footbridgeDeckThicknessM: 0.45,

  /** Target deck top elevation for drivable bridges: 7.00 - 0.85 - 0.04 = 6.11m clear (>= 6.0m). */
  bridgeTargetY: 7.0,

  /** Target deck top elevation for walk-only footbridges: 6.55 - 0.45 - 0.04 = 6.06m clear (>= 6.0m). */
  footbridgeTargetY: 6.55,

  /** Maximum allowed drivable ramp grade (rise / run). */
  maxRampGrade: 0.08,

  /**
   * Fraction of total ramp length used for parabolic ease-in at start (and equal ease-out at end).
   * Peak slope = deltaY / (rampLength * (1 - rampEaseFraction)).
   * With deltaY = 6.96m, rampEaseFraction = 0.20, rampLength = 111m:
   *   peak slope = 6.96 / (111 * 0.80) = 7.84% (<= 8.0%).
   */
  rampEaseFraction: 0.2,

  /** Total horizontal ramp length (metres) for full 0.04m -> 7.00m drivable bridge climb. */
  drivableRampLengthM: 111,

  /** Maximum horizontal distance between subdivided polyline samples along bridge ramps. */
  rampSubdivideStepM: 8,

  /** Maximum length (metres) over which road width gradually tapers between connected roads. */
  widthTaperLengthM: 22,

  /** Number of quadratic curve steps used to round each junction corner between consecutive arms. */
  junctionCornerSteps: 5,

  /** Small gap (metres) kept between two non-junction same-layer roads after narrowing an overlap. */
  overlapClearGapM: 0.2,

  /** Safety floor when narrowing an overlapping stretch (never collapse below a single lane car width). */
  minNarrowedRoadWidthM: 3.2,

  /** Elevation difference below which two non-junction roads are considered same-layer for overlap checks. */
  sameLayerVerticalBandM: 3.0,

  /** Safety threshold for mesh vs physics height parity check (metres). */
  maxMeshPhysicsDiffM: 0.01,
} as const;

export function getBaseRoadWidth(highway: string, isBridge = false): number {
  const base = ROAD_WIDTH_CONFIG.baseWidths[highway] ?? 8;
  const isWalkOnly = highway === 'footway' || highway === 'steps' || highway === 'path';
  if (isWalkOnly) return base;
  return base + (isBridge ? ROAD_WIDTH_CONFIG.bridgeExtraWidthM : 0);
}

/**
 * Evaluates a smooth S-curve ramp profile (parabolic ease-in, constant-grade mid, parabolic ease-out)
 * climbing from `baseY` to `targetY` over horizontal distance `rampLengthM`.
 *
 * Guaranteed exact derivative bounds:
 *   0 <= dY/ds <= (targetY - baseY) / (rampLengthM * (1 - easeFraction))
 */
export function evaluateSmoothRampY(
  distFromGround: number,
  baseY: number,
  targetY: number,
  rampLengthM: number,
  easeFraction: number = ROAD_WIDTH_CONFIG.rampEaseFraction,
): number {
  const deltaY = targetY - baseY;
  if (deltaY <= 0 || distFromGround <= 0) return baseY;
  if (distFromGround >= rampLengthM) return targetY;

  const u = distFromGround / rampLengthM;
  const e = Math.max(0.01, Math.min(0.45, easeFraction));
  const peakNorm = 1 / (1 - e); // peak du/ds normalized slope

  if (u < e) {
    // Parabolic ease-in: f(u) = (peakNorm / (2 * e)) * u^2
    return baseY + deltaY * (peakNorm / (2 * e)) * u * u;
  }
  if (u <= 1 - e) {
    // Linear constant-grade core
    return baseY + deltaY * (peakNorm * (u - 0.5 * e));
  }
  // Parabolic ease-out: symmetric to ease-in
  const rem = 1 - u;
  return targetY - deltaY * (peakNorm / (2 * e)) * rem * rem;
}
