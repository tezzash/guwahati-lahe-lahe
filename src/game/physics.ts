import { rideHeightAt, surfaceTypeAt } from './cityGraph';
import { getPanBazarGraph } from './panBazarGraph';
import { USE_OLD_WORLD } from './projection';
import { SurfaceKind, VEHICLE_CATALOG, VehicleId } from './types';

let interiorSurfaceY: number | null = null;

export function setInteriorSurfaceOverride(groundY: number | null): void {
  interiorSurfaceY = groundY;
}

function sampleActiveRideHeight(x: number, z: number, currentY: number) {
  if (interiorSurfaceY !== null) {
    return {
      y: interiorSurfaceY,
      onBridge: false,
      onFlyover: false,
      bankRad: 0,
      hitJoint: false,
      hitSpeedBreaker: false,
    };
  }
  if (!USE_OLD_WORLD) {
    const s = getPanBazarGraph().sampleRideHeight(x, z, currentY);
    return {
      y: s.y,
      onBridge: s.onBridge,
      onFlyover: false,
      bankRad: 0,
      hitJoint: false,
      hitSpeedBreaker: false,
    };
  }
  return rideHeightAt(x, z, currentY);
}

function sampleActiveSurface(x: number, z: number, onBridge: boolean, _onFlyover: boolean, rainIntensity: number, currentY = 0): SurfaceKind {
  if (interiorSurfaceY !== null) return 'tarmac';
  if (!USE_OLD_WORLD) {
    const s = getPanBazarGraph().sampleRideHeight(x, z, currentY);
    if (s.surface === 'grass') return 'grass';
    if (s.onBridge) return rainIntensity > 0.35 ? 'wet_tarmac' : 'bridge';
    return rainIntensity > 0.35 ? 'wet_tarmac' : 'tarmac';
  }
  return surfaceTypeAt(x, z, onBridge, _onFlyover, rainIntensity);
}

export type ColliderEntityKind = VehicleId | 'bus' | 'van';

export interface ObbDimensions {
  hw: number; // half-width (meters)
  hl: number; // half-length (meters)
  h: number;  // full height (meters)
}

/**
 * Tight mesh-fitted Oriented Bounding Box extents matched 1:1 to `models.ts` geometry.
 * Ensures narrow cycles/scooties/bikes and hatchbacks can pass closely beside traffic without invisible gaps.
 */
export const ENTITY_OBB_EXTENTS: Record<ColliderEntityKind, ObbDimensions> = {
  foot:           { hw: 0.32, hl: 0.28, h: 1.78 },
  cycle:          { hw: 0.33, hl: 0.94, h: 1.25 },
  scooty:         { hw: 0.35, hl: 0.90, h: 1.35 },
  bike:           { hw: 0.39, hl: 1.06, h: 1.35 },
  bullet_350:     { hw: 0.41, hl: 1.09, h: 1.38 },
  streetfighter:  { hw: 0.40, hl: 1.04, h: 1.35 },
  adv_tourer:     { hw: 0.45, hl: 1.14, h: 1.52 },
  hand_rickshaw:  { hw: 0.62, hl: 1.24, h: 1.72 },
  auto:           { hw: 0.71, hl: 1.25, h: 1.88 },
  toto:           { hw: 0.64, hl: 1.30, h: 1.86 },
  van:            { hw: 0.94, hl: 1.94, h: 2.20 },
  car:            { hw: 0.94, hl: 2.04, h: 1.58 },
  car_sedan:      { hw: 0.94, hl: 2.26, h: 1.52 },
  car_ambassador: { hw: 0.96, hl: 2.18, h: 1.66 },
  car_crossover:  { hw: 0.96, hl: 2.14, h: 1.68 },
  car_mpv:        { hw: 0.98, hl: 2.38, h: 1.84 },
  car_suv:        { hw: 1.04, hl: 2.42, h: 1.94 },
  car_jeep:       { hw: 0.98, hl: 2.04, h: 1.88 },
  car_pickup:     { hw: 1.02, hl: 2.52, h: 1.88 },
  car_ev:         { hw: 0.84, hl: 1.56, h: 1.62 },
  car_coupe:      { hw: 0.99, hl: 2.24, h: 1.36 },
  bus:            { hw: 1.33, hl: 4.16, h: 3.55 },
};

export interface StaticObbCollider {
  x: number;
  z: number;
  yaw: number;
  hw: number;
  hl: number;
  minY: number;
  maxY: number;
  kind: 'pier' | 'barrier' | 'pillar' | 'gate' | 'pole' | 'median' | 'building';
}

export interface ParapetSegment {
  x: number;
  z: number;
  yaw: number;
  hw: number;
  hl: number;
  minY: number;
  maxY: number;
  deckY: number;
}

export interface SatResult {
  hit: boolean;
  mtvX: number; // unit normal pushing A out of B
  mtvZ: number;
  depth: number;
  contactX: number;
  contactZ: number;
  cornerBias: number; // -1..1 signed longitudinal leverage for yaw deflection
}

export function createSatResult(): SatResult {
  return { hit: false, mtvX: 0, mtvZ: 0, depth: 0, contactX: 0, contactZ: 0, cornerBias: 0 };
}

/**
 * Zero-allocation 2D Separating Axis Theorem (SAT) OBB vs OBB test.
 * Convention matches Three.js `rotation.y = yaw`:
 *  - Right vector u = (cos(yaw), -sin(yaw))
 *  - Forward vector v = (sin(yaw), cos(yaw))
 */
export function testObbVsObb(
  ax: number,
  az: number,
  ayaw: number,
  ahw: number,
  ahl: number,
  bx: number,
  bz: number,
  byaw: number,
  bhw: number,
  bhl: number,
  out: SatResult,
): boolean {
  const ac = Math.cos(ayaw);
  const as = Math.sin(ayaw);
  const bc = Math.cos(byaw);
  const bs = Math.sin(byaw);

  // Local axes in XZ plane
  const aux = ac;
  const auz = -as;
  const avx = as;
  const avz = ac;

  const bux = bc;
  const buz = -bs;
  const bvx = bs;
  const bvz = bc;

  const dx = ax - bx;
  const dz = az - bz;

  // Quick bounding-circle broadphase reject
  const maxR = Math.hypot(ahw, ahl) + Math.hypot(bhw, bhl);
  if (dx * dx + dz * dz > maxR * maxR) {
    out.hit = false;
    return false;
  }

  let minOverlap = Infinity;
  let bestAxisX = 0;
  let bestAxisZ = 0;

  // Test the 4 candidate separating axes
  for (let idx = 0; idx < 4; idx++) {
    let lx = 0;
    let lz = 0;
    if (idx === 0) {
      lx = aux;
      lz = auz;
    } else if (idx === 1) {
      lx = avx;
      lz = avz;
    } else if (idx === 2) {
      lx = bux;
      lz = buz;
    } else {
      lx = bvx;
      lz = bvz;
    }

    const rA = ahw * Math.abs(aux * lx + auz * lz) + ahl * Math.abs(avx * lx + avz * lz);
    const rB = bhw * Math.abs(bux * lx + buz * lz) + bhl * Math.abs(bvx * lx + bvz * lz);
    const dist = dx * lx + dz * lz;
    const overlap = rA + rB - Math.abs(dist);
    if (overlap <= 0) {
      out.hit = false;
      return false;
    }
    if (overlap < minOverlap) {
      minOverlap = overlap;
      const sign = dist >= 0 ? 1 : -1;
      bestAxisX = lx * sign;
      bestAxisZ = lz * sign;
    }
  }

  out.hit = true;
  out.mtvX = bestAxisX;
  out.mtvZ = bestAxisZ;
  out.depth = minOverlap;
  // Approximate contact point toward B along inward normal
  out.contactX = ax - bestAxisX * Math.min(ahw, ahl);
  out.contactZ = az - bestAxisZ * Math.min(ahw, ahl);
  // Compute signed longitudinal projection for realistic corner scrape yaw deflection
  const relLong = (out.contactX - ax) * avx + (out.contactZ - az) * avz;
  out.cornerBias = Math.max(-1, Math.min(1, relLong / Math.max(0.2, ahl)));
  return true;
}

export function overlapsVertical(aMinY: number, aMaxY: number, bMinY: number, bMaxY: number): boolean {
  return aMaxY > bMinY + 0.08 && bMaxY > aMinY + 0.08;
}

export interface VehiclePhysicsState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  vy: number;
  yaw: number;
  yawRate: number;
  yawSpinVel: number;
  steerAngle: number;
  grounded: boolean;
  onBridge: boolean;
  onFlyover: boolean;
  surface: SurfaceKind;
  speedForward: number;
  speedLateral: number;
  speedTotal: number;
  gear: string;
  rpm: number;
  rpmPct: number;
  slipRatio: number;
  pitch: number;
  roll: number;
  heave: number;
  pitchVel: number;
  rollVel: number;
  heaveVel: number;
  coyoteTimer: number;
  roadBankRad: number;
  scrapeImpulse: number;
  scrapeX: number;
  scrapeZ: number;
  wheelCompress: [number, number, number, number];
  jointHitImpulse: number;
  bumpHitImpulse: number;
  prevJointHit: boolean;
  prevBumpHit: boolean;
}

export function createVehiclePhysicsState(x: number, y: number, z: number, yaw: number): VehiclePhysicsState {
  return {
    x,
    y,
    z,
    vx: 0,
    vz: 0,
    vy: 0,
    yaw,
    yawRate: 0,
    yawSpinVel: 0,
    steerAngle: 0,
    grounded: true,
    onBridge: false,
    onFlyover: false,
    surface: 'tarmac',
    speedForward: 0,
    speedLateral: 0,
    speedTotal: 0,
    gear: 'N',
    rpm: 900,
    rpmPct: 0.12,
    slipRatio: 0,
    pitch: 0,
    roll: 0,
    heave: 0,
    pitchVel: 0,
    rollVel: 0,
    heaveVel: 0,
    coyoteTimer: 0,
    roadBankRad: 0,
    scrapeImpulse: 0,
    scrapeX: x,
    scrapeZ: z,
    wheelCompress: [0, 0, 0, 0],
    jointHitImpulse: 0,
    bumpHitImpulse: 0,
    prevJointHit: false,
    prevBumpHit: false,
  };
}

export interface PhysicsControlsInput {
  throttle: number; // -1..1 (forward positive, reverse/brake negative)
  steer: number;    // -1..1 (left positive, right negative)
  handbrake: boolean;
  sprint: boolean;
  jumpPressed: boolean;
  rainIntensity: number;
  damagePct?: number;
  outOfFuel?: boolean;
}

const SURFACE_PHYSICS: Record<SurfaceKind, { grip: number; drag: number }> = {
  tarmac:     { grip: 1.0,  drag: 0.015 },
  wet_tarmac: { grip: 0.78, drag: 0.022 },
  bridge:     { grip: 0.96, drag: 0.016 },
  sand:       { grip: 0.62, drag: 0.075 },
  grass:      { grip: 0.68, drag: 0.062 },
};

const GEAR_RATIOS = [0.24, 0.41, 0.62, 0.82, 1.0];

/**
 * Advances realistic GTA/Forza-inspired 2D planar vehicle & suspension physics or inertial on-foot movement.
 */
export function stepVehiclePhysics(
  st: VehiclePhysicsState,
  vehicleId: VehicleId,
  input: PhysicsControlsInput,
  dt: number,
  cameraYaw: number,
): void {
  const spec = VEHICLE_CATALOG[vehicleId];
  st.scrapeImpulse = 0;
  st.jointHitImpulse = 0;
  st.bumpHitImpulse = 0;

  if (vehicleId === 'foot') {
    st.wheelCompress[0] = 0;
    st.wheelCompress[1] = 0;
    st.wheelCompress[2] = 0;
    st.wheelCompress[3] = 0;
    stepFootPhysics(st, spec.maxSpeed, input, dt, cameraYaw);
    return;
  }

  // Adaptive sub-stepping prevents high-speed tunneling across ramp mouths, deck seams, or thin barriers
  const estSpeed = Math.hypot(st.vx, st.vz);
  const substeps = Math.max(1, Math.min(4, Math.ceil((estSpeed * dt) / 0.55)));
  const subDt = dt / substeps;

  for (let sub = 0; sub < substeps; sub++) {
    stepVehicleSubstep(st, vehicleId, spec, input, subDt);
  }
}

function stepVehicleSubstep(
  st: VehiclePhysicsState,
  vehicleId: VehicleId,
  spec: (typeof VEHICLE_CATALOG)[VehicleId],
  input: PhysicsControlsInput,
  dt: number,
): void {
  // Vehicle orientation vectors
  const fx = Math.sin(st.yaw);
  const fz = Math.cos(st.yaw);
  const rx = Math.cos(st.yaw);
  const rz = -Math.sin(st.yaw);

  // Decompose current planar velocity into vehicle forward & lateral speeds
  let vF = st.vx * fx + st.vz * fz;
  let vL = st.vx * rx + st.vz * rz;
  const speedAbs = Math.hypot(vF, vL);

  const surfSpec = SURFACE_PHYSICS[st.surface];
  const offroadBonus = (st.surface === 'sand' || st.surface === 'grass') ? spec.offroadGrip : 1.0;
  const awdRainBonus = spec.drivetrain === 'awd' && st.surface === 'wet_tarmac' ? 1.12 : 1.0;
  const bankGripBonus = 1 + Math.min(0.16, Math.abs(st.roadBankRad) * 1.5);
  const gripMult = surfSpec.grip * spec.grip * offroadBonus * awdRainBonus * bankGripBonus;

  const dmg = input.damagePct ?? 0;
  const damageMult = dmg > 45 ? 1 - ((Math.min(100, dmg) - 45) / 55) * 0.28 : 1;
  const fuelMult = input.outOfFuel ? 0.22 : 1;
  const isTotoSurge = vehicleId === 'toto' && input.sprint && !input.outOfFuel;
  const effectiveMaxSpeed = (isTotoSurge ? spec.maxSpeed * 1.18 : spec.maxSpeed) * damageMult * (input.outOfFuel ? 0.34 : 1);
  const effectiveAccel = (isTotoSurge ? spec.accel * 1.34 : spec.accel) * damageMult * fuelMult;

  // Steering: smooth speed-sensitive Ackermann steering tuned per vehicle class
  const speedRatio = Math.min(1, speedAbs / effectiveMaxSpeed);
  const classSteerScale =
    vehicleId === 'auto' || vehicleId === 'toto' || vehicleId === 'hand_rickshaw'
      ? 1.24
      : vehicleId === 'car' || vehicleId === 'car_coupe' || vehicleId === 'car_ev'
        ? 1.14
        : spec.category === 'bikes'
          ? 1.18
          : vehicleId === 'car_ambassador'
            ? 0.96
            : 1.04;
  const highSpeedStabilizer = 1 - speedRatio * (vehicleId === 'car' ? 0.44 : 0.54);
  const targetSteer = input.steer * (0.64 * classSteerScale * highSpeedStabilizer + 0.16);
  const steerSpeed = input.steer !== 0 ? (vehicleId === 'car_ambassador' ? 6.4 : 8.6) : 11.2;
  st.steerAngle += (targetSteer - st.steerAngle) * Math.min(1, dt * steerSpeed);

  // Calculate active gear & RPM curve from speed
  let gearNum = 1;
  let rpmNorm = 0.12;
  if (vF < -0.6) {
    st.gear = 'R';
    rpmNorm = Math.min(1, 0.18 + Math.abs(vF) / (effectiveMaxSpeed * 0.38));
  } else if (speedAbs < 0.4 && Math.abs(input.throttle) < 0.05) {
    st.gear = 'N';
    rpmNorm = 0.12;
  } else {
    const fwdFrac = Math.max(0, vF) / effectiveMaxSpeed;
    const count = Math.max(1, spec.gearCount);
    gearNum = Math.min(count, Math.max(1, Math.floor(fwdFrac * count) + 1));
    st.gear = count === 1 ? 'D' : String(gearNum);
    const prevTop = (gearNum - 1) / count;
    const curTop = gearNum / count;
    const inGear = (fwdFrac - prevTop) / Math.max(0.08, curTop - prevTop);
    rpmNorm = Math.max(0.24, Math.min(0.98, 0.25 + inGear * 0.72));
  }
  st.rpmPct += (rpmNorm - st.rpmPct) * Math.min(1, dt * 11);
  st.rpm = Math.round(850 + st.rpmPct * Math.max(100, spec.maxRpm - 850));

  // Longitudinal drive / braking torque curve (EVs & Totos deliver instant low-end torque)
  const isInstantEv = spec.drivetrain === 'ev' || vehicleId === 'toto';
  const torqueBand = isInstantEv
    ? 1.08 - st.rpmPct * 0.16
    : 0.74 + Math.sin(st.rpmPct * Math.PI) * 0.36;
  let accelLong = 0;

  if (input.throttle > 0.02) {
    if (vF < -1.0) {
      accelLong = spec.brake * 1.25;
    } else {
      const topCapFactor = Math.max(0, 1 - Math.pow(Math.max(0, vF) / effectiveMaxSpeed, 2.2));
      const gearBoost = spec.gearCount > 1 ? 1.15 - (gearNum - 1) * 0.1 : isInstantEv ? 1.14 : 1.0;
      accelLong = input.throttle * effectiveAccel * torqueBand * gearBoost * topCapFactor * (0.75 + 0.25 * gripMult);
    }
  } else if (input.throttle < -0.02) {
    if (vF > 0.9) {
      accelLong = input.throttle * spec.brake * (0.7 + 0.3 * gripMult);
    } else {
      const revMax = effectiveMaxSpeed * 0.36;
      const revFactor = Math.max(0, 1 - Math.abs(Math.min(0, vF)) / revMax);
      accelLong = input.throttle * effectiveAccel * 0.62 * revFactor;
    }
  }

  // Handbrake clamps longitudinal velocity smoothly while loosening rear lateral grip
  if (input.handbrake) {
    const hbSign = vF >= 0 ? -1 : 1;
    if (Math.abs(vF) > 0.4) {
      accelLong += hbSign * spec.brake * 0.88;
    } else {
      vF = 0;
    }
  }

  // Rolling resistance + quadratic aero drag
  const dragDecel =
    surfSpec.drag * vF * 18 +
    (vF * Math.abs(vF)) * (effectiveAccel / (effectiveMaxSpeed * effectiveMaxSpeed)) * 0.58;
  vF += (accelLong - dragDecel) * dt;

  if (Math.abs(input.throttle) < 0.02 && Math.abs(vF) < 0.32) {
    vF *= Math.max(0, 1 - dt * 8);
  }

  // Lateral tire friction / Pacejka-clamped slip resistance + gravity assist on banked curves
  const rwdSlipBias = spec.drivetrain === 'rwd' ? (input.handbrake ? 0.30 : 0.92) : input.handbrake ? 0.38 : 1.0;
  const maxLatAccel = 26.0 * gripMult * rwdSlipBias;
  const desiredLatCounter = -vL * (input.handbrake ? 3.2 : 8.8) * gripMult;
  const bankPull = st.grounded && Math.abs(st.roadBankRad) > 0.005 ? -9.81 * Math.sin(st.roll * 0.65) : 0;
  const clampedLatAccel = Math.max(-maxLatAccel, Math.min(maxLatAccel, desiredLatCounter + bankPull));
  vL += clampedLatAccel * dt;

  // Yaw integration from bicycle steering kinematics
  const minSteerSpeed = 0.5;
  const steerAuthority = Math.min(1, speedAbs / 3.4);
  const reverseFlip = vF < -0.25 ? -1 : 1;
  const driftTurnBoost = input.handbrake && speedAbs > 6 ? (spec.drivetrain === 'rwd' ? 1.48 : 1.38) : 1.0;
  const targetYawRate =
    speedAbs > minSteerSpeed
      ? st.steerAngle * spec.turnRate * steerAuthority * reverseFlip * driftTurnBoost * (0.72 + 0.28 * gripMult)
      : 0;
  st.yawRate += (targetYawRate - st.yawRate) * Math.min(1, dt * 11);
  st.yawSpinVel *= Math.max(0, 1 - dt * 6.5);
  st.yaw += (st.yawRate + st.yawSpinVel) * dt;

  const nfx = Math.sin(st.yaw);
  const nfz = Math.cos(st.yaw);
  // (+cos(yaw), -sin(yaw)) corresponds to +X local (LEFT side of vehicle mesh)
  const nrx = Math.cos(st.yaw);
  const nrz = -Math.sin(st.yaw);
  st.vx = vF * nfx + vL * nrx;
  st.vz = vF * nfz + vL * nrz;
  st.speedForward = vF;
  st.speedLateral = vL;
  st.speedTotal = Math.hypot(st.vx, st.vz);

  const slipAngleFactor = speedAbs > 3.5 ? Math.min(1, Math.abs(vL) / Math.max(4, speedAbs * 0.48)) : 0;
  const hbSlip = input.handbrake && speedAbs > 5 ? 0.72 : 0;
  const burnoutSlip = vF < 4 && input.throttle > 0.7 && vehicleId !== 'cycle' ? 0.35 : 0;
  st.slipRatio = Math.min(1, Math.max(slipAngleFactor, hbSlip, burnoutSlip));

  // Integrate planar position
  st.x += st.vx * dt;
  st.z += st.vz * dt;

  // 4-wheel surface & banked suspension sampling (+nrx/+nrz is +X local LEFT, -nrx/-nrz is -X local RIGHT)
  const ext = ENTITY_OBB_EXTENTS[vehicleId];
  const halfTrack = ext.hw * 0.78;
  const halfBase = spec.wheelbase * 0.5;
  const queryY = st.y;
  const hFL = sampleActiveRideHeight(st.x + nfx * halfBase + nrx * halfTrack, st.z + nfz * halfBase + nrz * halfTrack, queryY);
  const hFR = sampleActiveRideHeight(st.x + nfx * halfBase - nrx * halfTrack, st.z + nfz * halfBase - nrz * halfTrack, queryY);
  const hRL = sampleActiveRideHeight(st.x - nfx * halfBase + nrx * halfTrack, st.z - nfz * halfBase + nrz * halfTrack, queryY);
  const hRR = sampleActiveRideHeight(st.x - nfx * halfBase - nrx * halfTrack, st.z - nfz * halfBase - nrz * halfTrack, queryY);
  const centerSample = sampleActiveRideHeight(st.x, st.z, queryY);

  // Curb-step climb assist: generous cap on elevated ramps so high-speed ascents never fall beneath the deck
  const onDeck = centerSample.onBridge || centerSample.onFlyover || hFL.onBridge || hFR.onFlyover || hFR.onBridge || hFL.onFlyover;
  const maxStepRise = onDeck ? 0.48 : 0.24;
  const curbClamp = (wy: number) => Math.min(wy, st.y + maxStepRise);
  const wFLy = curbClamp(hFL.y);
  const wFRy = curbClamp(hFR.y);
  const wRLy = curbClamp(hRL.y);
  const wRRy = curbClamp(hRR.y);

  const avgWheelY = (wFLy + wFRy + wRLy + wRRy) * 0.25;
  const targetSurfaceY = Math.max(curbClamp(centerSample.y), avgWheelY);
  st.onBridge = centerSample.onBridge;
  st.onFlyover = centerSample.onFlyover;
  st.roadBankRad = centerSample.bankRad;
  st.surface = sampleActiveSurface(st.x, st.z, st.onBridge, st.onFlyover, input.rainIntensity, st.y);

  // Expansion joint & speed breaker rising-edge triggers
  const anyJoint = Boolean(hFL.hitJoint || hFR.hitJoint || hRL.hitJoint || hRR.hitJoint || centerSample.hitJoint);
  const anyBump = Boolean(
    hFL.hitSpeedBreaker || hFR.hitSpeedBreaker || hRL.hitSpeedBreaker || hRR.hitSpeedBreaker || centerSample.hitSpeedBreaker,
  );
  if (anyJoint && !st.prevJointHit && speedAbs > 2.8 && st.grounded) {
    const imp = Math.min(1, speedAbs / 28);
    st.jointHitImpulse = Math.max(st.jointHitImpulse, imp);
    st.pitchVel += 0.34 * imp;
  }
  if (anyBump && !st.prevBumpHit && speedAbs > 2.2 && st.grounded) {
    const imp = Math.min(1, speedAbs / 20);
    st.bumpHitImpulse = Math.max(st.bumpHitImpulse, imp);
    st.heaveVel += 0.38 * imp;
    st.pitchVel -= 0.78 * imp;
  }
  st.prevJointHit = anyJoint;
  st.prevBumpHit = anyBump;

  // Per-wheel vertical travel offsets for 3D animated wheel rigs
  const travelCap = spec.suspensionTravel;
  st.wheelCompress[0] = Math.max(-travelCap, Math.min(travelCap, wFLy - targetSurfaceY - st.heave));
  st.wheelCompress[1] = Math.max(-travelCap, Math.min(travelCap, wFRy - targetSurfaceY - st.heave));
  st.wheelCompress[2] = Math.max(-travelCap, Math.min(travelCap, wRLy - targetSurfaceY - st.heave));
  st.wheelCompress[3] = Math.max(-travelCap, Math.min(travelCap, wRRy - targetSurfaceY - st.heave));

  // Gravity & air time over flyover crests / steep hill jumps (clamped cleanly so vehicles never sink below deck)
  if (st.y > targetSurfaceY + 0.14 || st.vy > 0.5) {
    st.vy -= 24.0 * dt;
    st.y += st.vy * dt;
    if (st.y <= targetSurfaceY) {
      const impactV = Math.abs(st.vy);
      st.heaveVel -= Math.min(1.6, impactV * 0.15);
      st.y = targetSurfaceY;
      st.vy = 0;
      st.grounded = true;
    } else {
      st.grounded = false;
    }
  } else {
    st.y = Math.max(st.y - (onDeck ? 0.35 : 0.6), targetSurfaceY);
    if (st.y < targetSurfaceY) st.y = targetSurfaceY;
    st.vy = 0;
    st.grounded = true;
  }

  // Spring-damper chassis pitch & roll from banked road slope + longitudinal/lateral G-transfer
  const frontAvg = (wFLy + wFRy) * 0.5;
  const rearAvg = (wRLy + wRRy) * 0.5;
  const leftAvg = (wFLy + wRLy) * 0.5;
  const rightAvg = (wFRy + wRRy) * 0.5;

  const slopePitch = Math.atan2(rearAvg - frontAvg, Math.max(0.5, spec.wheelbase));
  const slopeRoll = Math.atan2(leftAvg - rightAvg, Math.max(0.4, halfTrack * 2));

  const accelPitchBias = -(accelLong / Math.max(10, spec.accel)) * (spec.category === 'cars' ? 0.045 : 0.065) * spec.bodyRollFactor;
  const isTwoWheeler = spec.drivetrain === '2wheel' || vehicleId === 'cycle';
  const lateralG = vF * st.yawRate;
  const dynRollBias = isTwoWheeler
    ? Math.max(-0.42, Math.min(0.42, -lateralG * 0.022 * spec.bodyRollFactor))
    : Math.max(-0.24, Math.min(0.24, lateralG * (spec.drivetrain === '3wheel' ? 0.011 : 0.0068) * spec.bodyRollFactor));

  const targetPitch = slopePitch + accelPitchBias;
  const targetRoll = slopeRoll + dynRollBias;

  const kSpring = 46;
  const cDamp = 10.5;
  st.pitchVel += ((targetPitch - st.pitch) * kSpring - st.pitchVel * cDamp) * dt;
  st.pitch += st.pitchVel * dt;

  st.rollVel += ((targetRoll - st.roll) * kSpring - st.rollVel * cDamp) * dt;
  st.roll += st.rollVel * dt;

  st.heaveVel += ((0 - st.heave) * 58 - st.heaveVel * 12) * dt;
  st.heave = Math.max(-spec.suspensionTravel, Math.min(spec.suspensionTravel, st.heave + st.heaveVel * dt));
}

function stepFootPhysics(
  st: VehiclePhysicsState,
  maxSpeed: number,
  input: PhysicsControlsInput,
  dt: number,
  cameraYaw: number,
): void {
  const moveSpeed = input.sprint ? maxSpeed * 1.38 : maxSpeed;
  // On foot: steer is strafe (A=+1, D=-1), throttle is forward/back (W=+1, S=-1)
  const rawMag = Math.hypot(input.steer, input.throttle);
  const fSin = Math.sin(cameraYaw);
  const fCos = Math.cos(cameraYaw);
  const rCos = Math.cos(cameraYaw);
  const rSin = -Math.sin(cameraYaw);

  let targetVx = 0;
  let targetVz = 0;
  if (rawMag > 0.05) {
    // Camera-relative world movement direction: forward along -cameraForward (camera looks along -sin, -cos)
    const dirForward = input.throttle / Math.max(1, rawMag);
    const dirRight = -input.steer / Math.max(1, rawMag);
    const wx = -fSin * dirForward + rCos * dirRight;
    const wz = -fCos * dirForward + rSin * dirRight;
    const wLen = Math.hypot(wx, wz) || 1;
    targetVx = (wx / wLen) * moveSpeed;
    targetVz = (wz / wLen) * moveSpeed;

    const targetYaw = Math.atan2(wx, wz);
    let diff = targetYaw - st.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    st.yaw += diff * Math.min(1, dt * 13);
  }

  const blend = rawMag > 0.05 ? 14 : 16;
  st.vx += (targetVx - st.vx) * Math.min(1, dt * blend);
  st.vz += (targetVz - st.vz) * Math.min(1, dt * blend);
  st.speedTotal = Math.hypot(st.vx, st.vz);
  st.speedForward = st.speedTotal;
  st.speedLateral = 0;
  st.gear = st.speedTotal > 0.25 ? 'WALK' : 'IDLE';
  st.rpmPct = Math.min(1, st.speedTotal / (maxSpeed * 1.38));
  st.rpm = Math.round(60 + st.rpmPct * 110);
  st.slipRatio = 0;

  st.x += st.vx * dt;
  st.z += st.vz * dt;

  const sample = sampleActiveRideHeight(st.x, st.z, st.y);
  st.onBridge = sample.onBridge;
  st.onFlyover = sample.onFlyover;
  st.surface = sampleActiveSurface(st.x, st.z, st.onBridge, st.onFlyover, input.rainIntensity, st.y);

  if (st.grounded) {
    st.coyoteTimer = 0.14;
  } else {
    st.coyoteTimer = Math.max(0, st.coyoteTimer - dt);
  }

  if (input.jumpPressed && st.coyoteTimer > 0) {
    st.vy = 8.4;
    st.grounded = false;
    st.coyoteTimer = 0;
  }

  if (!st.grounded || st.y > sample.y + 0.08) {
    st.vy -= 22.0 * dt;
    st.y += st.vy * dt;
    if (st.y <= sample.y) {
      st.y = sample.y;
      st.vy = 0;
      st.grounded = true;
    }
  } else {
    st.y = sample.y;
    st.vy = 0;
    st.grounded = true;
  }

  st.pitch *= Math.max(0, 1 - dt * 12);
  st.roll *= Math.max(0, 1 - dt * 12);
  st.heave *= Math.max(0, 1 - dt * 12);
}

/**
 * Resolves OBB collision with tangential wall/vehicle sliding (retains 88-96% tangent momentum,
 * zero phantom snagging or sticky reversals).
 */
export function applySlidingCollision(
  st: VehiclePhysicsState,
  mtvX: number,
  mtvZ: number,
  depth: number,
  cornerBias: number,
  separationScale = 1.0,
  restitution = 0.08,
  tangentRetain = 0.93,
): void {
  // Position projection out of penetration
  st.x += mtvX * depth * separationScale;
  st.z += mtvZ * depth * separationScale;

  // Normal component of velocity (mtv points outward from obstacle toward player)
  const vn = st.vx * mtvX + st.vz * mtvZ;
  if (vn < 0) {
    const impactSpeed = -vn;
    // Tangent vector perpendicular to mtv
    const tx = -mtvZ;
    const tz = mtvX;
    const vt = st.vx * tx + st.vz * tz;

    // Reflect only tiny normal bounce + retain tangential sliding speed
    const newVn = impactSpeed * restitution;
    const glazeKeep = impactSpeed < 4.5 ? 0.96 : tangentRetain;
    const newVt = vt * glazeKeep;

    st.vx = mtvX * newVn + tx * newVt;
    st.vz = mtvZ * newVn + tz * newVt;

    // Gentle corner deflection + realistic impact spin torque on corner blows
    if (impactSpeed > 2.5 && Math.abs(vt) > 1.5) {
      const fx = Math.sin(st.yaw);
      const fz = Math.cos(st.yaw);
      const cross = fx * mtvZ - fz * mtvX;
      st.yaw += cross * Math.min(0.08, impactSpeed * 0.005) * (0.5 + 0.5 * Math.abs(cornerBias));
    }
    if (impactSpeed > 3.5 && Math.abs(cornerBias) > 0.15) {
      const rx = Math.cos(st.yaw);
      const rz = -Math.sin(st.yaw);
      const latPush = mtvX * rx + mtvZ * rz;
      st.yawSpinVel += latPush * cornerBias * Math.min(3.5, impactSpeed * 0.24);
    }

    if (impactSpeed > st.scrapeImpulse) {
      st.scrapeImpulse = impactSpeed;
    }
  }
}

export const GEAR_RATIOS_REF = GEAR_RATIOS;
