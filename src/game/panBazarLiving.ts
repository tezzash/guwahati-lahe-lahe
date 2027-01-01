import * as THREE from 'three';
import { buildVehicleRig, VehicleRig } from './models';
import { PanBazarPolylinePoint, PanBazarRoadGraph, PanBazarSpan } from './panBazarGraph';
import { ENTITY_OBB_EXTENTS } from './physics';
import { getPanBazarSignalState } from './panBazarPitstops';
import { TextureAtlas } from './textures';
import { MinimapTrafficDot, VehicleId } from './types';

export interface SignalLightQuery {
  x: number;
  z: number;
  phaseOffset: number;
  cycleSec: number;
}

export type PanBazarTrafficKind =
  | 'auto'
  | 'toto'
  | 'bus'
  | 'car'
  | 'car_sedan'
  | 'car_ambassador'
  | 'car_suv'
  | 'van'
  | 'bike'
  | 'scooty';

export type PedRole = 'commuter' | 'shopkeeper' | 'group';

export interface HijackResult {
  kind: PanBazarTrafficKind;
  variantLabel: string;
  customColor?: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
}

export interface CommotionResult {
  honkedKind: PanBazarTrafficKind | null;
  startledPeds: number;
}

export interface PanBazarTrafficUnit {
  kind: PanBazarTrafficKind;
  variantLabel: string;
  customColor?: number;
  rig: VehicleRig;
  span: PanBazarSpan;
  forward: boolean;
  distM: number;
  speed: number;
  maxSpeed: number;
  laneOffset: number;
  weavePhase: number;
  weaveAmp: number;
  weaveFreq: number;
  nudgeOffset: number;
  nudgeTimer: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  stopping: boolean;
  honkCooldown: number;
}

interface PedUnit {
  group: THREE.Group;
  legL: THREE.Object3D;
  legR: THREE.Object3D;
  armL: THREE.Object3D;
  armR: THREE.Object3D;
  umbrella: THREE.Object3D;
  phone: THREE.Object3D;
  role: PedRole;
  span: PanBazarSpan;
  forward: boolean;
  distM: number;
  speed: number;
  sideOffset: number;
  phase: number;
  panicTimer: number;
  panicMode: 'none' | 'flee' | 'record';
  lookTimer: number;
  dodgeDir: number;
  threatX: number;
  threatZ: number;
  hp: number;
  ragdollTimer: number;
  deadTimer: number;
  rx: number;
  rz: number;
  vx: number;
  vy: number;
  vz: number;
  floorY: number;
  routineSlot: number;
}

export interface PedHitResult {
  hit: boolean;
  killed: boolean;
  x: number;
  y: number;
  z: number;
}

interface CashPickup {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  amount: number;
  life: number;
}

export interface PanBazarLivingSystem {
  group: THREE.Group;
  vehicles: PanBazarTrafficUnit[];
  pedestrianCount: number;
  hijackNearest: (x: number, y: number, z: number, maxDist?: number) => HijackResult | null;
  triggerCommotion: (x: number, z: number, radius?: number) => CommotionResult;
  rayHitPed: (origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number, damage: number, knockback: number) => PedHitResult | null;
  damagePedsAt: (x: number, y: number, z: number, radius: number, damage: number, knockback: number) => number;
  checkVehiclePedHits: (px: number, py: number, pz: number, vx: number, vz: number, radius: number) => number;
  collectCash: (px: number, pz: number, radius?: number) => number;
  update: (
    dt: number,
    simTime: number,
    playerX: number,
    playerY: number,
    playerZ: number,
    playerVid: VehicleId,
    headlightsOn: boolean,
    rainIntensity: number,
    signals?: SignalLightQuery[],
    closedCrossings?: Array<{ x: number; z: number }>,
    playerSpeed?: number,
    onHonk?: (kind: PanBazarTrafficKind, dist: number) => void,
    timeOfDay?: number,
  ) => void;
  getMinimapDots: () => MinimapTrafficDot[];
  dispose: () => void;
}

function sampleSpanAtDist(
  span: PanBazarSpan,
  distM: number,
): { x: number; y: number; z: number; tx: number; tz: number; nx: number; nz: number; w: number } {
  const pts: PanBazarPolylinePoint[] = span.trimmedPoints.length >= 2 ? span.trimmedPoints : span.points;
  const maxS = pts[pts.length - 1].s;
  const startS = pts[0].s;
  const s = Math.max(startS, Math.min(maxS, distM));
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (s <= b.s || i === pts.length - 2) {
      const seg = Math.max(1e-4, b.s - a.s);
      const t = Math.max(0, Math.min(1, (s - a.s) / seg));
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz) || 1;
      const tx = dx / len;
      const tz = dz / len;
      return {
        x: a.x + dx * t,
        y: a.y + (b.y - a.y) * t,
        z: a.z + dz * t,
        tx,
        tz,
        nx: -tz,
        nz: tx,
        w: a.w + (b.w - a.w) * t,
      };
    }
  }
  const p = pts[0];
  return { x: p.x, y: p.y, z: p.z, tx: 1, tz: 0, nx: 0, nz: 1, w: p.w };
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function buildPedestrianMesh(
  shirtHex: number,
  bottomHex: number,
  skinHex: number,
  opts: { scale: number; hasBag: boolean; hasHeadwrap: boolean; wrapHex: number; isShopkeeper: boolean },
) {
  const g = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: skinHex, roughness: 0.78 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtHex, roughness: 0.85 });
  const botMat = new THREE.MeshStandardMaterial({ color: bottomHex, roughness: 0.9 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1b1715, roughness: 0.92 });

  const legGeo = new THREE.BoxGeometry(0.14, 0.72, 0.14);
  const legL = new THREE.Mesh(legGeo, botMat);
  legL.position.set(-0.09, 0.36, 0);
  g.add(legL);
  const legR = new THREE.Mesh(legGeo, botMat);
  legR.position.set(0.09, 0.36, 0);
  g.add(legR);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.54, 0.2), shirtMat);
  torso.position.set(0, 0.98, 0);
  g.add(torso);

  if (opts.isShopkeeper) {
    // Simple apron/gamusa shoulder cloth accent
    const apronMat = new THREE.MeshStandardMaterial({ color: opts.wrapHex, roughness: 0.82 });
    const apron = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.38, 0.22), apronMat);
    apron.position.set(0, 0.86, 0.01);
    g.add(apron);
  }

  if (opts.hasBag) {
    const bagMat = new THREE.MeshStandardMaterial({ color: opts.wrapHex, roughness: 0.86 });
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.28, 0.22), bagMat);
    bag.position.set(0.24, 0.82, -0.02);
    g.add(bag);
  }

  const armGeo = new THREE.BoxGeometry(0.1, 0.48, 0.1);
  const armL = new THREE.Mesh(armGeo, shirtMat);
  armL.position.set(-0.24, 0.96, 0);
  g.add(armL);
  const armR = new THREE.Mesh(armGeo, shirtMat);
  armR.position.set(0.24, 0.96, 0);
  g.add(armR);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.135, 8, 8), skinMat);
  head.position.set(0, 1.4, 0);
  g.add(head);

  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
  hair.position.set(0, 1.43, 0);
  g.add(hair);

  if (opts.hasHeadwrap) {
    const wrapMat = new THREE.MeshStandardMaterial({ color: opts.wrapHex, roughness: 0.82 });
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.142, 0.145, 0.08, 8), wrapMat);
    cap.position.set(0, 1.47, 0);
    g.add(cap);
  }

  const umbrellaGroup = new THREE.Group();
  const umbShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.015, 0.9, 5),
    new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.5 }),
  );
  umbShaft.position.y = 0.45;
  const umbCanopy = new THREE.Mesh(
    new THREE.ConeGeometry(0.68, 0.24, 8),
    new THREE.MeshStandardMaterial({ color: opts.wrapHex, roughness: 0.65, side: THREE.DoubleSide }),
  );
  umbCanopy.position.y = 0.92;
  umbrellaGroup.add(umbShaft, umbCanopy);
  umbrellaGroup.position.set(0.18, 1.05, 0.08);
  umbrellaGroup.visible = false;
  g.add(umbrellaGroup);

  const phone = new THREE.Mesh(
    new THREE.BoxGeometry(0.09, 0.16, 0.02),
    new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x38bdf8,
      emissiveIntensity: 2.2,
    }),
  );
  phone.position.set(0.24, 1.32, 0.34);
  phone.visible = false;
  g.add(phone);

  g.scale.setScalar(opts.scale);
  return { group: g, legL, legR, armL, armR, umbrella: umbrellaGroup, phone };
}

function toMinimapKind(kind: PanBazarTrafficKind): MinimapTrafficDot['kind'] {
  if (kind === 'bus') return 'bus';
  if (kind === 'auto') return 'auto';
  if (kind === 'toto') return 'toto';
  if (kind === 'van') return 'van';
  if (kind === 'bike' || kind === 'scooty') return 'bike';
  return 'car';
}

function computeVehicleLabel(kind: PanBazarTrafficKind, customColor?: number): string {
  if (kind === 'auto') return customColor === 0x111827 ? 'Yellow-Black Auto' : 'Yellow-Green Auto';
  if (kind === 'bus') {
    if (customColor === 0xf3f4f6) return 'White City Bus';
    if (customColor === 0xb0302e) return 'ASTC Red Bus';
    return 'Guwahati City Bus';
  }
  if (kind === 'toto') return 'Toto E-Rickshaw';
  if (kind === 'car') return 'Hatchback';
  if (kind === 'car_sedan') return 'City Sedan';
  if (kind === 'car_ambassador') return 'Classic Ambassador';
  if (kind === 'car_suv') return 'City SUV';
  if (kind === 'van') return 'City Van';
  if (kind === 'scooty') return 'Scooter';
  return 'Motorcycle';
}

function weaveAmplitudeFor(kind: PanBazarTrafficKind, rand: () => number): number {
  if (kind === 'bike' || kind === 'scooty') return 0.55 + rand() * 0.3;
  if (kind === 'auto' || kind === 'toto') return 0.34 + rand() * 0.2;
  if (kind === 'bus') return 0.06 + rand() * 0.04;
  return 0.16 + rand() * 0.12;
}

export function createPanBazarLivingSystem(
  graph: PanBazarRoadGraph,
  atlas: TextureAtlas,
  lowEnd: boolean,
): PanBazarLivingSystem {
  const group = new THREE.Group();
  group.name = 'pan_bazar_living';
  const rand = seededRand(202701);

  // Eligible ground-level drivable spans (never bridges, never walk-only, never construction stubs)
  const driveSpans = graph.spans.filter((sp) => {
    if (sp.walkOnly || sp.isBridge || sp.highway === 'construction') return false;
    const pts = sp.trimmedPoints.length >= 2 ? sp.trimmedPoints : sp.points;
    if (pts.length < 2) return false;
    const len = pts[pts.length - 1].s - pts[0].s;
    return len >= 26 && sp.width >= 5.2;
  });

  // Build adjacency map by nodeId for smooth traffic turns at junctions
  const nodeAdj = new Map<number, PanBazarSpan[]>();
  for (const sp of driveSpans) {
    let a = nodeAdj.get(sp.fromNodeId);
    if (!a) { a = []; nodeAdj.set(sp.fromNodeId, a); }
    a.push(sp);
    let b = nodeAdj.get(sp.toNodeId);
    if (!b) { b = []; nodeAdj.set(sp.toNodeId, b); }
    b.push(sp);
  }

  // Authentic bustling Guwahati traffic mix:
  // yellow-black & yellow-green autos, white city buses, compact hatchbacks, SUVs, sedans, scooters & bikes with riders
  const kindPool: PanBazarTrafficKind[] = [
    'auto',
    'scooty',
    'car',
    'bike',
    'bus',
    'auto',
    'car_suv',
    'toto',
    'bike',
    'car',
    'bus',
    'scooty',
    'car_sedan',
    'auto',
    'car_ambassador',
    'van',
    'bike',
    'car_suv',
    'scooty',
    'auto',
  ];
  const carColors = [0xe8ecf0, 0x9b2d30, 0x2c4b6e, 0xc9882c, 0x3b484f, 0x5d4a66, 0x2e6f5e, 0xd4362c];
  const bikeColors = [0x1e293b, 0x991b1b, 0x1d4ed8, 0x0f766e, 0x334155, 0xb45309];
  const busLiveries = [0xf3f4f6, 0xf3f4f6, 0x1e6f5c, 0xb0302e]; // Heavy representation of crisp white city buses
  const targetVehicles = Math.min(driveSpans.length, lowEnd ? 18 : 42);
  const vehicles: PanBazarTrafficUnit[] = [];

  let autoCount = 0;
  let busCount = 0;
  for (let i = 0; i < targetVehicles; i++) {
    const sp = driveSpans[Math.floor((i * driveSpans.length) / targetVehicles)];
    if (!sp) continue;
    const kind = kindPool[i % kindPool.length];
    const isCar = kind.startsWith('car');
    let customColor: number | undefined;
    if (kind === 'auto') {
      customColor = autoCount % 2 === 0 ? 0x111827 : 0xe2ae26; // alternating yellow-black & yellow-green
      autoCount++;
    } else if (kind === 'bus') {
      customColor = busLiveries[busCount % busLiveries.length];
      busCount++;
    } else if (isCar && kind !== 'car_ambassador') {
      customColor = carColors[i % carColors.length];
    } else if (kind === 'bike' || kind === 'scooty') {
      customColor = bikeColors[i % bikeColors.length];
    }

    const rig = buildVehicleRig(kind, atlas, customColor, true);
    group.add(rig.group);

    const pts = sp.trimmedPoints.length >= 2 ? sp.trimmedPoints : sp.points;
    const startS = pts[0].s;
    const endS = pts[pts.length - 1].s;
    const spanLen = Math.max(8, endS - startS);
    const forward = sp.oneway ? !sp.isReverseOneway : i % 2 === 0;
    const distM = startS + spanLen * (0.18 + rand() * 0.64);
    const laneOffset = sp.oneway ? (rand() - 0.5) * 0.9 : Math.min(2.15, Math.max(1.12, sp.width * 0.23));
    const maxSpeed =
      kind === 'toto'
        ? 6.9
        : kind === 'bus'
          ? 7.8
          : kind === 'auto'
            ? 8.8
            : kind === 'scooty'
              ? 9.6
              : kind === 'bike'
                ? 11.2
                : kind === 'van'
                  ? 8.8
                  : kind === 'car_suv'
                    ? 10.2
                    : 9.8;

    const sample = sampleSpanAtDist(sp, distM);
    const side = forward ? 1 : -1;
    const vx = sample.x + sample.nx * side * laneOffset;
    const vz = sample.z + sample.nz * side * laneOffset;
    const yaw = Math.atan2(sample.tx * side, sample.tz * side);
    rig.group.position.set(vx, sample.y, vz);
    rig.group.rotation.set(0, yaw, 0);

    vehicles.push({
      kind,
      variantLabel: computeVehicleLabel(kind, customColor),
      customColor,
      rig,
      span: sp,
      forward,
      distM,
      speed: maxSpeed * 0.58,
      maxSpeed,
      laneOffset,
      weavePhase: rand() * Math.PI * 2,
      weaveAmp: weaveAmplitudeFor(kind, rand),
      weaveFreq: 0.45 + rand() * 0.45,
      nudgeOffset: 0,
      nudgeTimer: 0,
      x: vx,
      y: sample.y,
      z: vz,
      yaw,
      stopping: false,
      honkCooldown: rand() * 3.0,
    });
  }

  // Dense, varied sidewalk pedestrians: commuters, shopkeepers & small groups of 2-3
  const pedSpans = graph.spans.filter((sp) => {
    if (sp.isBridge) return false;
    const pts = sp.trimmedPoints.length >= 2 ? sp.trimmedPoints : sp.points;
    if (pts.length < 2) return false;
    return pts[pts.length - 1].s - pts[0].s >= 18;
  });
  const targetPeds = Math.min(pedSpans.length * 3, lowEnd ? 28 : 68);
  const peds: PedUnit[] = [];
  const shirtPalette = [0xf5f0e6, 0x2f6f5e, 0xd97706, 0xc24136, 0x2563eb, 0xbe185d, 0x0f766e, 0xeab308, 0x7c3aed, 0xf8fafc];
  const bottomPalette = [0x1f2937, 0x334155, 0x4b5563, 0x7c2d12, 0x1e3a5f, 0x78350f, 0x3f6212];
  const skinPalette = [0xb07d56, 0xc48f65, 0x9b6b46, 0xd29c72];
  const wrapPalette = [0xe11d48, 0xf59e0b, 0x0284c7, 0xfafafa, 0x15803d, 0x9333ea];

  let spawnedPeds = 0;
  let pedIdx = 0;
  while (spawnedPeds < targetPeds && pedSpans.length > 0) {
    const sp = pedSpans[Math.floor((pedIdx * pedSpans.length) / Math.max(1, targetPeds)) % pedSpans.length];
    pedIdx++;
    if (!sp) continue;

    const pts = sp.trimmedPoints.length >= 2 ? sp.trimmedPoints : sp.points;
    const startS = pts[0].s;
    const endS = pts[pts.length - 1].s;
    const baseDist = startS + rand() * Math.max(2, endS - startS);
    const sideSign = pedIdx % 2 === 0 ? 1 : -1;
    const baseOffset = sp.walkOnly ? sideSign * 0.45 : sideSign * (sp.width * 0.5 + 1.1);
    const roll = rand();

    // Small groups of 2-3 walking together, occasional shopkeepers standing near storefronts, and solo commuters
    const role: PedRole = roll < 0.2 ? 'shopkeeper' : roll < 0.55 ? 'group' : 'commuter';
    const clusterSize = role === 'group' ? Math.min(targetPeds - spawnedPeds, 2 + (rand() > 0.5 ? 1 : 0)) : 1;
    const sharedForward = rand() > 0.45;
    const sharedSpeed = role === 'shopkeeper' ? 0 : 1.05 + rand() * 0.55;

    for (let k = 0; k < clusterSize; k++) {
      const mesh = buildPedestrianMesh(
        shirtPalette[(spawnedPeds + k) % shirtPalette.length],
        bottomPalette[(spawnedPeds * 3 + k) % bottomPalette.length],
        skinPalette[(spawnedPeds + k * 2) % skinPalette.length],
        {
          scale: 0.92 + rand() * 0.16,
          hasBag: role !== 'shopkeeper' && rand() < 0.42,
          hasHeadwrap: rand() < 0.28,
          wrapHex: wrapPalette[(spawnedPeds + k) % wrapPalette.length],
          isShopkeeper: role === 'shopkeeper',
        },
      );
      group.add(mesh.group);
      const localOffset = role === 'shopkeeper'
        ? baseOffset + sideSign * 0.55
        : baseOffset + (k - (clusterSize - 1) * 0.5) * 0.52;
      const localDist = Math.max(startS + 0.5, Math.min(endS - 0.5, baseDist + (k - 0.5) * 0.72));
      peds.push({
        ...mesh,
        role,
        span: sp,
        forward: sharedForward,
        distM: localDist,
        speed: sharedSpeed,
        sideOffset: localOffset,
        phase: rand() * Math.PI * 2,
        panicTimer: 0,
        panicMode: 'none',
        lookTimer: 0,
        dodgeDir: sideSign,
        threatX: 0,
        threatZ: 0,
        hp: 100,
        ragdollTimer: 0,
        deadTimer: 0,
        rx: 0,
        rz: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        floorY: 0,
        routineSlot: (spawnedPeds + k) % 10,
      });
      spawnedPeds++;
    }
  }

  const cashPickups: CashPickup[] = [];
  const cashGeo = new THREE.BoxGeometry(0.38, 0.12, 0.22);
  const cashMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: 0x16a34a,
    emissiveIntensity: 1.4,
    roughness: 0.35,
  });

  const dropCash = (x: number, y: number, z: number) => {
    if (cashPickups.length > 24) {
      const old = cashPickups.shift()!;
      group.remove(old.mesh);
    }
    const m = new THREE.Mesh(cashGeo, cashMat);
    m.position.set(x, y + 0.32, z);
    group.add(m);
    cashPickups.push({ mesh: m, x, y, z, amount: 45 + Math.floor(rand() * 110), life: 28 });
  };

  const applyPedImpact = (p: PedUnit, ix: number, iy: number, iz: number, dmg: number, baseY: number): boolean => {
    p.hp -= dmg;
    p.ragdollTimer = Math.max(p.ragdollTimer, p.hp <= 0 ? 4.5 : 1.15);
    p.vx = ix;
    p.vy = iy;
    p.vz = iz;
    p.rx = (rand() - 0.5) * 14;
    p.rz = (rand() - 0.5) * 14;
    p.floorY = baseY;
    p.umbrella.visible = false;
    p.phone.visible = false;
    if (p.hp <= 0 && p.deadTimer <= 0) {
      p.deadTimer = 14.0;
      dropCash(p.group.position.x, baseY, p.group.position.z);
      return true;
    }
    return false;
  };

  const panicAround = (tx: number, tz: number, radius = 26) => {
    for (let i = 0; i < peds.length; i++) {
      const p = peds[i];
      if (p.deadTimer > 0 || p.ragdollTimer > 0) continue;
      const d = Math.hypot(p.group.position.x - tx, p.group.position.z - tz);
      if (d < radius) {
        p.threatX = tx;
        p.threatZ = tz;
        p.panicTimer = 3.2 + rand() * 3.0;
        p.panicMode = rand() < 0.34 ? 'record' : 'flee';
      }
    }
  };

  const relocateVehicleFar = (v: PanBazarTrafficUnit, avoidX: number, avoidZ: number) => {
    let bestSpan = driveSpans[Math.floor(rand() * driveSpans.length)];
    for (let tries = 0; tries < 10; tries++) {
      const cand = driveSpans[Math.floor(rand() * driveSpans.length)];
      if (!cand) continue;
      const s = sampleSpanAtDist(cand, (cand.trimmedPoints[0]?.s ?? cand.points[0].s) + 8);
      if (Math.hypot(s.x - avoidX, s.z - avoidZ) >= 85) {
        bestSpan = cand;
        break;
      }
    }
    if (!bestSpan) return;
    const pts = bestSpan.trimmedPoints.length >= 2 ? bestSpan.trimmedPoints : bestSpan.points;
    v.span = bestSpan;
    v.forward = bestSpan.oneway ? !bestSpan.isReverseOneway : rand() > 0.5;
    v.distM = v.forward ? pts[0].s + 2 : pts[pts.length - 1].s - 2;
    v.speed = v.maxSpeed * 0.5;
    v.nudgeTimer = 0;
    v.nudgeOffset = 0;
    const sample = sampleSpanAtDist(bestSpan, v.distM);
    const side = v.forward ? 1 : -1;
    v.x = sample.x + sample.nx * side * v.laneOffset;
    v.y = sample.y;
    v.z = sample.z + sample.nz * side * v.laneOffset;
    v.yaw = Math.atan2(sample.tx * side, sample.tz * side);
    v.rig.group.position.set(v.x, v.y, v.z);
    v.rig.group.rotation.set(0, v.yaw, 0);
  };

  const hijackNearest = (x: number, y: number, z: number, maxDist = 6.2): HijackResult | null => {
    let bestIdx = -1;
    let bestD = maxDist;
    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i];
      if (Math.abs(v.y - y) > 2.5) continue;
      const d = Math.hypot(v.x - x, v.z - z);
      if (d < bestD) {
        bestD = d;
        bestIdx = i;
      }
    }
    if (bestIdx < 0) return null;
    const target = vehicles[bestIdx];
    const snapshot: HijackResult = {
      kind: target.kind,
      variantLabel: target.variantLabel,
      customColor: target.customColor,
      x: target.x,
      y: target.y,
      z: target.z,
      yaw: target.yaw,
      speed: target.speed,
    };
    relocateVehicleFar(target, x, z);
    return snapshot;
  };

  const triggerCommotion = (x: number, z: number, radius = 24): CommotionResult => {
    let honkedKind: PanBazarTrafficKind | null = null;
    let closestHonkD = radius;
    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i];
      const d = Math.hypot(v.x - x, v.z - z);
      if (d > radius) continue;
      v.nudgeTimer = 2.2;
      v.nudgeOffset = v.laneOffset > 1.7 ? -0.75 : 0.75;
      if (d < closestHonkD && v.honkCooldown <= 0.35) {
        closestHonkD = d;
        honkedKind = v.kind;
        v.honkCooldown = 2.8 + rand() * 1.4;
      }
    }

    let startledPeds = 0;
    for (let i = 0; i < peds.length; i++) {
      const p = peds[i];
      const preSample = sampleSpanAtDist(p.span, p.distM);
      const px = preSample.x + preSample.nx * p.sideOffset;
      const pz = preSample.z + preSample.nz * p.sideOffset;
      const d = Math.hypot(px - x, pz - z);
      if (d <= radius * 0.72) {
        p.threatX = x;
        p.threatZ = z;
        const sideFromThreat = (px - x) * preSample.nx + (pz - z) * preSample.nz;
        p.dodgeDir = sideFromThreat >= 0 ? 1 : -1;
        if (d < radius * 0.42 || p.role !== 'shopkeeper') {
          p.panicTimer = 1.8 + rand() * 1.5;
          p.panicMode = rand() < 0.25 ? 'record' : 'flee';
        } else {
          p.lookTimer = 2.0 + rand() * 1.0;
        }
        startledPeds++;
      }
    }
    return { honkedKind, startledPeds };
  };

  const rayHitPed = (
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    maxDist: number,
    damage: number,
    knockback: number,
  ): PedHitResult | null => {
    let bestT = maxDist;
    let bestPed: PedUnit | null = null;
    for (let i = 0; i < peds.length; i++) {
      const p = peds[i];
      if (!p.group.visible || p.deadTimer > 0) continue;
      const cx = p.group.position.x;
      const cy = p.group.position.y + 0.95;
      const cz = p.group.position.z;
      const ox = cx - origin.x;
      const oy = cy - origin.y;
      const oz = cz - origin.z;
      const proj = ox * dir.x + oy * dir.y + oz * dir.z;
      if (proj < 0 || proj > bestT) continue;
      const px = ox - dir.x * proj;
      const py = oy - dir.y * proj;
      const pz = oz - dir.z * proj;
      if (px * px + py * py + pz * pz <= 0.62 * 0.62) {
        bestT = proj;
        bestPed = p;
      }
    }
    if (!bestPed) return null;
    const fy = bestPed.group.position.y;
    const killed = applyPedImpact(bestPed, dir.x * knockback, 3.6, dir.z * knockback, damage, fy);
    panicAround(bestPed.group.position.x, bestPed.group.position.z, 28);
    return {
      hit: true,
      killed,
      x: bestPed.group.position.x,
      y: bestPed.group.position.y + 1.0,
      z: bestPed.group.position.z,
    };
  };

  const damagePedsAt = (x: number, y: number, z: number, radius: number, damage: number, knockback: number): number => {
    let hits = 0;
    for (let i = 0; i < peds.length; i++) {
      const p = peds[i];
      if (!p.group.visible || p.deadTimer > 0) continue;
      const dx = p.group.position.x - x;
      const dz = p.group.position.z - z;
      const d = Math.hypot(dx, dz);
      if (d <= radius && Math.abs(p.group.position.y - y) < 3.5) {
        const nx = dx / (d || 1);
        const nz = dz / (d || 1);
        const scale = Math.max(0.35, 1 - d / radius);
        applyPedImpact(p, nx * knockback * scale, 5.2 * scale, nz * knockback * scale, damage * scale, p.group.position.y);
        hits++;
      }
    }
    panicAround(x, z, Math.max(24, radius * 2.2));
    return hits;
  };

  const checkVehiclePedHits = (px: number, py: number, pz: number, vx: number, vz: number, radius: number): number => {
    const spd = Math.hypot(vx, vz);
    if (spd < 4.5) return 0;
    let hits = 0;
    for (let i = 0; i < peds.length; i++) {
      const p = peds[i];
      if (!p.group.visible || p.deadTimer > 0 || p.ragdollTimer > 0.35) continue;
      if (Math.abs(p.group.position.y - py) > 2.2) continue;
      const dx = p.group.position.x - px;
      const dz = p.group.position.z - pz;
      const d = Math.hypot(dx, dz);
      if (d < radius + 0.65) {
        const push = Math.min(20, spd * 1.15);
        applyPedImpact(p, (dx / (d || 1)) * push + vx * 0.5, Math.min(9.5, 3.8 + spd * 0.25), (dz / (d || 1)) * push + vz * 0.5, 120, py);
        panicAround(px, pz, 24);
        hits++;
      }
    }
    return hits;
  };

  const collectCash = (px: number, pz: number, radius = 2.6): number => {
    let total = 0;
    for (let i = cashPickups.length - 1; i >= 0; i--) {
      const c = cashPickups[i];
      if (Math.hypot(c.x - px, c.z - pz) <= radius) {
        total += c.amount;
        group.remove(c.mesh);
        cashPickups.splice(i, 1);
      }
    }
    return total;
  };

  let aiFrame = 0;
  const FAR_AI_DIST_SQ = 150 * 150;

  const update = (
    dt: number,
    simTime: number,
    playerX: number,
    playerY: number,
    playerZ: number,
    playerVid: VehicleId,
    headlightsOn: boolean,
    rainIntensity: number,
    signals?: SignalLightQuery[],
    closedCrossings?: Array<{ x: number; z: number }>,
    playerSpeed = 0,
    onHonk?: (kind: PanBazarTrafficKind, dist: number) => void,
    timeOfDay = 12,
  ) => {
    aiFrame = (aiFrame + 1) % 100000;
    const pExt = ENTITY_OBB_EXTENTS[playerVid];
    const blinkPulse = Math.floor(simTime * 2.8) % 2 === 0;
    const absPlayerSpeed = Math.abs(playerSpeed);

    // 1. Update bustling AI traffic (60Hz nearby, throttled every 5th frame beyond 150m)
    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i];
      const dPx = playerX - v.x;
      const dPz = playerZ - v.z;
      const distSqToPlayer = dPx * dPx + dPz * dPz;
      const isFar = distSqToPlayer > FAR_AI_DIST_SQ;
      if (isFar && (aiFrame + i) % 5 !== 0) continue;
      const stepDt = isFar ? dt * 5 : dt;

      if (v.honkCooldown > 0) v.honkCooldown -= stepDt;
      if (v.nudgeTimer > 0) {
        v.nudgeTimer -= stepDt;
        if (v.nudgeTimer <= 0) v.nudgeOffset = 0;
      }
      const vExt = ENTITY_OBB_EXTENTS[v.kind];
      let targetSpeed = v.maxSpeed * (1 - rainIntensity * 0.16);
      v.stopping = false;

      const pts = v.span.trimmedPoints.length >= 2 ? v.span.trimmedPoints : v.span.points;
      const startS = pts[0].s;
      const endS = pts[pts.length - 1].s;

      if (!isFar) {
        const fx = Math.sin(v.yaw);
        const fz = Math.cos(v.yaw);
        const distToPlayer = Math.sqrt(distSqToPlayer);

        // Yield dynamically to player ahead & weave slightly when possible
        const fwdP = dPx * fx + dPz * fz;
        const latP = -dPx * fz + dPz * fx;
      if (
        Math.abs(playerY - v.y) < 2.2 &&
        fwdP > 0 &&
        fwdP < vExt.hl + pExt.hl + 7.5 &&
        Math.abs(latP) < vExt.hw + pExt.hw + 0.85
      ) {
        targetSpeed = 0;
        v.stopping = true;
        if (v.nudgeTimer <= 0 && (v.kind === 'auto' || v.kind === 'bike' || v.kind === 'scooty')) {
          v.nudgeTimer = 1.6;
          v.nudgeOffset = latP >= 0 ? -0.75 : 0.75;
        }
        if (onHonk && v.honkCooldown <= 0 && distToPlayer < 36) {
          v.honkCooldown = 3.2 + rand() * 2.2;
          onHonk(v.kind, distToPlayer);
        }
      }

      // Yield/weave around other AI vehicles ahead
      if (!v.stopping) {
        for (let j = 0; j < vehicles.length; j++) {
          if (i === j) continue;
          const o = vehicles[j];
          const dx = o.x - v.x;
          const dz = o.z - v.z;
          if (dx * dx + dz * dz > 280) continue;
          const fwdO = dx * fx + dz * fz;
          const latO = -dx * fz + dz * fx;
          if (fwdO > 0 && fwdO < vExt.hl + 7.2 && Math.abs(latO) < vExt.hw + 1.45) {
            if (v.kind === 'bike' || v.kind === 'scooty' || v.kind === 'auto') {
              // Agile two-wheelers & autos smoothly squeeze around slower traffic
              v.nudgeTimer = Math.max(v.nudgeTimer, 1.0);
              v.nudgeOffset = latO >= 0 ? -0.82 : 0.82;
            }
            targetSpeed = Math.min(targetSpeed, o.speed * 0.78);
            if (fwdO < vExt.hl + 3.8 && Math.abs(latO) < vExt.hw + 0.95) {
              targetSpeed = 0;
              v.stopping = true;
              if (onHonk && v.honkCooldown <= 0 && distToPlayer < 38 && rand() < 0.35) {
                v.honkCooldown = 4.0 + rand() * 2.8;
                onHonk(v.kind, distToPlayer);
              }
            }
          }
        }
      }

      // Yield cleanly to red/amber Pan Bazar overhead traffic signals ahead
      if (!v.stopping && signals && signals.length > 0) {
        for (let sIdx = 0; sIdx < signals.length; sIdx++) {
          const sig = signals[sIdx];
          const sx = sig.x - v.x;
          const sz = sig.z - v.z;
          const dSq = sx * sx + sz * sz;
          if (dSq > 576 || dSq < 36) continue;
          const d = Math.sqrt(dSq);
          if ((sx * fx + sz * fz) / d < 0.72) continue;
          const axis: 'EW' | 'NS' = Math.abs(fx) >= Math.abs(fz) ? 'EW' : 'NS';
          const state = getPanBazarSignalState(sig, simTime, axis);
          if (state === 'red' || (state === 'amber' && d > 11)) {
            targetSpeed = 0;
            v.stopping = true;
            break;
          }
        }
      }

      // Yield cleanly at closing NFR railway level crossings ahead
      if (!v.stopping && closedCrossings && closedCrossings.length > 0) {
        for (let cIdx = 0; cIdx < closedCrossings.length; cIdx++) {
          const lc = closedCrossings[cIdx];
          const lx = lc.x - v.x;
          const lz = lc.z - v.z;
          const dSq = lx * lx + lz * lz;
          if (dSq > 676 || dSq < 25) continue;
          const d = Math.sqrt(dSq);
          if ((lx * fx + lz * fz) / d < 0.7) continue;
          targetSpeed = 0;
          v.stopping = true;
          break;
        }
      }

        // Cautious slowdown + authentic intersection honking near multi-arm junctions
        const distToEnd = v.forward ? endS - v.distM : v.distM - startS;
        if (!v.stopping && distToEnd > 0 && distToEnd < 11.5) {
          const endNodeId = v.forward ? v.span.toNodeId : v.span.fromNodeId;
          const deg = (nodeAdj.get(endNodeId) || []).length;
          if (deg >= 3) {
            targetSpeed = Math.min(targetSpeed, Math.max(2.9, distToEnd * 0.65));
            if (onHonk && distToEnd < 9.5 && v.honkCooldown <= 0 && distToPlayer < 42 && rand() < 0.45) {
              v.honkCooldown = 4.2 + rand() * 3.0;
              onHonk(v.kind, distToPlayer);
            }
          }
        }
      }

      const accel = targetSpeed < v.speed ? 12.0 : 5.1;
      if (v.speed < targetSpeed) v.speed = Math.min(targetSpeed, v.speed + accel * stepDt);
      else v.speed = Math.max(targetSpeed, v.speed - accel * stepDt);

      v.distM += (v.forward ? 1 : -1) * v.speed * stepDt;

      if ((v.forward && v.distM >= endS) || (!v.forward && v.distM <= startS)) {
        const endNodeId = v.forward ? v.span.toNodeId : v.span.fromNodeId;
        const options = (nodeAdj.get(endNodeId) || []).filter((cand) => cand.id !== v.span.id);
        const usable = options.filter((cand) => !cand.oneway || (cand.fromNodeId === endNodeId ? !cand.isReverseOneway : cand.isReverseOneway));
        const nextSpan = usable.length > 0 ? usable[Math.floor(rand() * usable.length)] : null;
        if (nextSpan) {
          const nPts = nextSpan.trimmedPoints.length >= 2 ? nextSpan.trimmedPoints : nextSpan.points;
          v.span = nextSpan;
          v.forward = nextSpan.fromNodeId === endNodeId;
          v.distM = v.forward ? nPts[0].s + 0.5 : nPts[nPts.length - 1].s - 0.5;
          v.laneOffset = nextSpan.oneway ? (rand() - 0.5) * 0.8 : Math.min(2.15, Math.max(1.12, nextSpan.width * 0.23));
        } else if (!v.span.oneway) {
          v.forward = !v.forward;
          v.distM = v.forward ? startS + 0.5 : endS - 0.5;
        } else {
          relocateVehicleFar(v, playerX, playerZ);
        }
      }

      const sample = sampleSpanAtDist(v.span, v.distM);
      const side = v.forward ? 1 : -1;
      const weaveFlow = v.speed > 1.2 ? Math.sin(simTime * v.weaveFreq + v.weavePhase) * v.weaveAmp : 0;
      const maxLat = Math.max(0.4, sample.w * 0.42);
      const effectiveLane = Math.max(
        v.span.oneway ? -maxLat : 0.45,
        Math.min(maxLat, v.laneOffset + weaveFlow + v.nudgeOffset),
      );
      v.x = sample.x + sample.nx * side * effectiveLane;
      v.y = sample.y;
      v.z = sample.z + sample.nz * side * effectiveLane;

      const targetYaw = Math.atan2(sample.tx * side, sample.tz * side);
      let dYaw = targetYaw - v.yaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      v.yaw += dYaw * Math.min(1, stepDt * 8.5);

      v.rig.group.position.set(v.x, v.y, v.z);
      v.rig.group.rotation.set(0, v.yaw, 0);
      if (!isFar) {
        for (const w of v.rig.wheels) w.rotation.x += v.speed * stepDt * 2.1;

        const brCol = v.stopping ? 0xff2b2b : 0x6e1818;
        for (const b of v.rig.brakeLights) b.color.setHex(brCol);
        const hlCol = headlightsOn ? 0xfff5cc : 0x777368;
        for (const h of v.rig.headlights) h.color.setHex(hlCol);
        if (blinkPulse && (v.stopping || v.nudgeTimer > 0)) {
          for (const lb of v.rig.leftBlinkers) lb.color.setHex(0xffb822);
        } else {
          for (const lb of v.rig.leftBlinkers) lb.color.setHex(0x5a4318);
        }
      }
    }

    // 2. Update spinning glowing cash pickups dropped by downed NPCs
    for (let i = cashPickups.length - 1; i >= 0; i--) {
      const c = cashPickups[i];
      c.life -= dt;
      c.mesh.rotation.y += dt * 3.2;
      c.mesh.position.y = c.y + 0.34 + Math.sin(simTime * 4.5 + i) * 0.08;
      if (c.life <= 0) {
        group.remove(c.mesh);
        cashPickups.splice(i, 1);
      }
    }

    // 3. Time-of-day routine density (Morning busy, Afternoon thinner, Evening packed, Night sparse)
    const activeCrowdCutoff =
      timeOfDay >= 23 || timeOfDay < 4.5
        ? 2
        : timeOfDay >= 17 && timeOfDay < 22.5
          ? 10
          : timeOfDay >= 6 && timeOfDay < 10.5
            ? 8
            : 5;
    const isRaining = rainIntensity > 0.25;

    // 4. Update dense, varied pedestrians (60Hz nearby, throttled every 5th frame beyond 150m)
    for (let i = 0; i < peds.length; i++) {
      const p = peds[i];
      const pedDx = playerX - p.group.position.x;
      const pedDz = playerZ - p.group.position.z;
      const pedFar = p.ragdollTimer <= 0 && pedDx * pedDx + pedDz * pedDz > FAR_AI_DIST_SQ;
      if (pedFar && (aiFrame + i) % 5 !== 0) continue;
      const pedDt = pedFar ? dt * 5 : dt;

      if (p.deadTimer > 0) {
        p.deadTimer -= pedDt;
        if (p.deadTimer <= 0) {
          p.hp = 100;
          p.ragdollTimer = 0;
          p.panicTimer = 0;
          p.panicMode = 'none';
          p.group.rotation.set(0, 0, 0);
        }
      }

      // Momentum-based knockback / ragdoll tumble physics
      if (p.ragdollTimer > 0) {
        p.ragdollTimer = Math.max(0, p.ragdollTimer - dt);
        p.vy -= 17.5 * dt;
        p.group.position.x += p.vx * dt;
        p.group.position.y += p.vy * dt;
        p.group.position.z += p.vz * dt;
        p.group.rotation.x += p.rx * dt;
        p.group.rotation.z += p.rz * dt;
        if (p.group.position.y <= p.floorY + 0.28) {
          p.group.position.y = p.floorY + 0.28;
          p.vy = -p.vy * 0.28;
          p.vx *= 0.68;
          p.vz *= 0.68;
          p.rx *= 0.62;
          p.rz *= 0.62;
          if (Math.hypot(p.vx, p.vz) < 0.35 && p.hp <= 0) {
            p.group.rotation.x = Math.PI / 2;
            p.group.rotation.z = 0;
          }
        }
        p.group.visible = true;
        continue;
      }

      // Time-driven visibility (skip hiding if currently panicking)
      if (p.panicTimer <= 0 && p.routineSlot >= activeCrowdCutoff) {
        p.group.visible = false;
        continue;
      }
      p.group.visible = true;
      p.group.rotation.x = 0;
      p.group.rotation.z = 0;

      if (p.panicTimer > 0) {
        p.panicTimer = Math.max(0, p.panicTimer - pedDt);
        if (p.panicTimer <= 0) p.panicMode = 'none';
      }
      if (p.lookTimer > 0) p.lookTimer = Math.max(0, p.lookTimer - pedDt);

      const pts = p.span.trimmedPoints.length >= 2 ? p.span.trimmedPoints : p.span.points;
      const startS = pts[0].s;
      const endS = pts[pts.length - 1].s;

      // Fast waypoint interpolation for distant pedestrians (> 150m)
      if (pedFar) {
        if (p.role !== 'shopkeeper') {
          p.distM += (p.forward ? 1 : -1) * p.speed * pedDt;
          if (p.distM >= endS) {
            p.distM = endS;
            p.forward = false;
          } else if (p.distM <= startS) {
            p.distM = startS;
            p.forward = true;
          }
          const farSample = sampleSpanAtDist(p.span, p.distM);
          p.group.position.set(
            farSample.x + farSample.nx * p.sideOffset,
            farSample.y,
            farSample.z + farSample.nz * p.sideOffset,
          );
          const side = p.forward ? 1 : -1;
          p.group.rotation.y = Math.atan2(farSample.tx * side, farSample.tz * side);
        }
        continue;
      }

      const preSample = sampleSpanAtDist(p.span, p.distM);
      const basePx = preSample.x + preSample.nx * p.sideOffset;
      const basePz = preSample.z + preSample.nz * p.sideOffset;
      const dPlayer = Math.hypot(playerX - basePx, playerZ - basePz);
      const sameLevel = Math.abs(playerY - preSample.y) < 2.2;

      if (sameLevel && playerVid !== 'foot' && dPlayer < 10.5 && absPlayerSpeed > 6.5) {
        p.threatX = playerX;
        p.threatZ = playerZ;
        const sideFromThreat = (basePx - playerX) * preSample.nx + (basePz - playerZ) * preSample.nz;
        p.dodgeDir = sideFromThreat >= 0 ? 1 : -1;
        if (dPlayer < 7.0) {
          p.panicTimer = Math.max(p.panicTimer, 1.5);
          p.panicMode = 'flee';
        } else {
          p.lookTimer = Math.max(p.lookTimer, 1.2);
        }
      }

      const recording = p.panicTimer > 0 && p.panicMode === 'record';
      const panicking = p.panicTimer > 0 && !recording;
      const calmClose = sameLevel && p.panicTimer <= 0 && dPlayer < 5.5 && absPlayerSpeed < 3.5;

      p.umbrella.visible = isRaining && !panicking && !recording;
      p.phone.visible = recording;

      if (panicking) {
        const moveDir =
          (basePx - p.threatX) * preSample.tx + (basePz - p.threatZ) * preSample.tz >= 0 ? 1 : -1;
        const runSpeed = p.role === 'shopkeeper' ? 1.85 : 3.65;
        p.distM += moveDir * runSpeed * pedDt;
        p.distM = Math.max(startS, Math.min(endS, p.distM));
      } else if (!recording && !calmClose && p.role !== 'shopkeeper') {
        const rainRush = isRaining ? 1.38 : 1.0;
        p.distM += (p.forward ? 1 : -1) * p.speed * rainRush * pedDt;
        if (p.distM >= endS) {
          p.distM = endS;
          p.forward = false;
        } else if (p.distM <= startS) {
          p.distM = startS;
          p.forward = true;
        }
      }

      const sample = sampleSpanAtDist(p.span, p.distM);
      const dodgeOff = panicking
        ? p.dodgeDir * 1.15
        : calmClose && playerVid !== 'foot'
          ? (p.sideOffset >= 0 ? 0.6 : -0.6)
          : 0;
      const px = sample.x + sample.nx * (p.sideOffset + dodgeOff);
      const pz = sample.z + sample.nz * (p.sideOffset + dodgeOff);

      if (recording) {
        p.group.position.set(px, sample.y, pz);
        p.group.rotation.y = Math.atan2(p.threatX - px, p.threatZ - pz);
        p.legL.rotation.x = 0;
        p.legR.rotation.x = 0;
        p.armL.rotation.x = 0.08;
        p.armR.rotation.x = -1.18;
      } else if (panicking) {
        const runFreq = 10.5;
        const swing = Math.sin(simTime * runFreq + p.phase) * 0.78;
        p.group.position.set(px, sample.y + Math.abs(Math.sin(simTime * runFreq + p.phase)) * 0.08, pz);
        p.group.rotation.y = Math.atan2(px - p.threatX, pz - p.threatZ);
        p.legL.rotation.x = swing;
        p.legR.rotation.x = -swing;
        p.armL.rotation.x = -2.2 + swing * 0.25;
        p.armR.rotation.x = -2.2 - swing * 0.25;
      } else if (calmClose || p.lookTimer > 0) {
        p.group.position.set(px, sample.y, pz);
        const lookX = calmClose ? playerX : p.threatX;
        const lookZ = calmClose ? playerZ : p.threatZ;
        p.group.rotation.y = Math.atan2(lookX - px, lookZ - pz);
        p.legL.rotation.x = 0;
        p.legR.rotation.x = 0;
        p.armL.rotation.x = 0;
        p.armR.rotation.x = calmClose && playerVid === 'foot' ? -0.95 + Math.sin(simTime * 7.0 + p.phase) * 0.25 : 0;
      } else if (p.role === 'shopkeeper') {
        p.group.position.set(px, sample.y, pz);
        const roadDirX = -sample.nx * Math.sign(p.sideOffset || 1);
        const roadDirZ = -sample.nz * Math.sign(p.sideOffset || 1);
        p.group.rotation.y = Math.atan2(roadDirX, roadDirZ) + Math.sin(simTime * 0.65 + p.phase) * 0.35;
        p.legL.rotation.x = 0;
        p.legR.rotation.x = 0;
        p.armL.rotation.x = 0.08 * Math.sin(simTime * 1.4 + p.phase);
        p.armR.rotation.x = -0.35 + 0.14 * Math.sin(simTime * 1.8 + p.phase);
      } else {
        const side = p.forward ? 1 : -1;
        const strideFreq = 3.2 + p.speed * (isRaining ? 2.1 : 1.45);
        const walkBounce = Math.abs(Math.sin(simTime * strideFreq + p.phase)) * 0.04;
        p.group.position.set(px, sample.y + walkBounce, pz);
        p.group.rotation.y = Math.atan2(sample.tx * side, sample.tz * side);
        const swing = Math.sin(simTime * strideFreq + p.phase) * 0.42;
        p.legL.rotation.x = swing;
        p.legR.rotation.x = -swing;
        p.armL.rotation.x = -swing * 0.65;
        p.armR.rotation.x = isRaining ? -0.85 : swing * 0.65;
      }
    }
  };

  const getMinimapDots = (): MinimapTrafficDot[] =>
    vehicles.map((v) => ({ x: v.x, z: v.z, kind: toMinimapKind(v.kind) }));

  const dispose = () => {
    group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.geometry?.dispose?.();
      }
    });
  };

  return {
    group,
    vehicles,
    pedestrianCount: peds.length,
    hijackNearest,
    triggerCommotion,
    rayHitPed,
    damagePedsAt,
    checkVehiclePedHits,
    collectCash,
    update,
    getMinimapDots,
    dispose,
  };
}
