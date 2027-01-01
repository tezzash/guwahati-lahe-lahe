import * as THREE from 'three';
import {
  EDGE_SAMPLES,
  KAMAKHYA_SUMMIT,
  ROAD_EDGES,
  RoadEdge,
  UMANANDA_CENTER,
  WATER_Y,
  getRiverBoundsAt,
  groundHeightAt,
} from './cityGraph';
import { CharacterAttire, CharacterRig, buildCharacterRig, buildCow } from './models';
import { TextureAtlas } from './textures';

interface SidewalkPedestrian {
  rig: CharacterRig;
  edge: RoadEdge;
  side: 1 | -1;
  sIdx: number;
  dir: 1 | -1;
  speed: number;
  phase: number;
  startleTimer: number;
  umbrellaOpen: number;
}

interface StreetCow {
  group: THREE.Group;
  x: number;
  z: number;
  yaw: number;
  phase: number;
  perkTimer: number;
}

interface RiverFerry {
  group: THREE.Group;
  x: number;
  minX: number;
  maxX: number;
  dir: 1 | -1;
  speed: number;
  laneFrac: number;
  phase: number;
  cabinGlowMat: THREE.MeshBasicMaterial;
}

interface FireflySeed {
  baseX: number;
  baseY: number;
  baseZ: number;
  phase: number;
  speed: number;
  amp: number;
}

export interface CityLivingSystem {
  update: (
    dt: number,
    simTime: number,
    rainIntensity: number,
    nightFactor: number,
    playerX: number,
    playerZ: number,
  ) => void;
  reactToHorn: (playerX: number, playerZ: number) => boolean;
  dispose: () => void;
}

const _dummy = new THREE.Object3D();

function buildRiverFerry(variant: number): { group: THREE.Group; cabinGlowMat: THREE.MeshBasicMaterial } {
  const group = new THREE.Group();
  const hullColors = [0x24465e, 0x6b2f2a, 0x2d5446];
  const hullMat = new THREE.MeshStandardMaterial({
    color: hullColors[variant % hullColors.length],
    roughness: 0.72,
    metalness: 0.15,
  });
  const deckMat = new THREE.MeshStandardMaterial({ color: 0xcabaa0, roughness: 0.85 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x3b6588, roughness: 0.65 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xe8e0cf, roughness: 0.6 });
  const cabinGlowMat = new THREE.MeshBasicMaterial({ color: 0xffd17a });

  const hull = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.8, 19.5), hullMat);
  hull.position.y = 0.7;
  hull.castShadow = true;

  const bow = new THREE.Mesh(new THREE.ConeGeometry(2.8, 4.4, 4), hullMat);
  bow.rotation.x = Math.PI / 2;
  bow.rotation.y = Math.PI / 4;
  bow.scale.set(1, 1, 0.45);
  bow.position.set(0, 0.75, 11.4);

  const deck = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.25, 17.8), deckMat);
  deck.position.y = 1.65;

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.3, 12.6), trimMat);
  cabin.position.set(0, 2.9, -0.5);
  cabin.castShadow = true;

  const roof = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.28, 13.6), roofMat);
  roof.position.set(0, 4.18, -0.5);

  const windowStripL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.72, 10.2), cabinGlowMat);
  windowStripL.position.set(-2.12, 3.05, -0.5);
  const windowStripR = windowStripL.clone();
  windowStripR.position.x = 2.12;

  const wheelhouse = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.4, 2.6), trimMat);
  wheelhouse.position.set(0, 4.95, 3.8);
  const mastLamp = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), cabinGlowMat);
  mastLamp.position.set(0, 6.2, 3.8);

  group.add(hull, bow, deck, cabin, roof, windowStripL, windowStripR, wheelhouse, mastLamp);
  return { group, cabinGlowMat };
}

export function createCityLivingSystem(scene: THREE.Scene, atlas: TextureAtlas): CityLivingSystem {
  const root = new THREE.Group();
  root.name = 'city_living_root';
  scene.add(root);

  const groundEdges = ROAD_EDGES.filter(
    (e) => !e.elevated && e.sidewalkWidth >= 1.1 && (EDGE_SAMPLES.get(e.id)?.length ?? 0) >= 4,
  );

  // 1. 28 Assamese Sidewalk Pedestrians
  const pedestrians: SidewalkPedestrian[] = [];
  const attirePool: CharacterAttire[] = [
    'mekhela_chador',
    'kurta_pajama',
    'dhoti_kurta',
    'modern',
    'modern',
    'mekhela_chador',
  ];
  const shirtPalette = [0x3b6e8c, 0xc84b31, 0x2f6f5e, 0xe8d9b8, 0x9b3648, 0xd8a836, 0x455a64];
  const pantsPalette = [0x242b33, 0x3a2e25, 0x6b2c2c, 0xf2e9d8, 0x2d4838];
  const umbrellaPalette = [0x1c4e80, 0x9e2a2b, 0x2a6f4e, 0x5c3c6e, 0x26292e];

  const pedCount = Math.min(28, groundEdges.length);
  const stride = Math.max(1, Math.floor(groundEdges.length / pedCount));
  for (let i = 0; i < pedCount; i++) {
    const edge = groundEdges[(i * stride) % groundEdges.length];
    const pts = EDGE_SAMPLES.get(edge.id)!;
    const attire = attirePool[i % attirePool.length];
    const rig = buildCharacterRig(
      {
        shirt: shirtPalette[i % shirtPalette.length],
        pants: pantsPalette[i % pantsPalette.length],
        attire,
        chadorColor: attire === 'mekhela_chador' ? 0xf5ebd6 : undefined,
        gamosa: i % 3 === 0,
        jaapi: i % 7 === 0,
        jhola: i % 4 === 1,
        bindi: attire === 'mekhela_chador',
        hairBun: attire === 'mekhela_chador',
        umbrellaColor: umbrellaPalette[i % umbrellaPalette.length],
        scale: 0.96 + (i % 3) * 0.03,
      },
      atlas,
    );
    if (rig.umbrella) {
      rig.umbrella.visible = false;
    }
    root.add(rig.group);
    pedestrians.push({
      rig,
      edge,
      side: i % 2 === 0 ? 1 : -1,
      sIdx: Math.floor(((i * 3) % Math.max(2, pts.length - 1))),
      dir: i % 3 === 0 ? -1 : 1,
      speed: 1.35 + (i % 4) * 0.16,
      phase: i * 1.37,
      startleTimer: 0,
      umbrellaOpen: 0,
    });
  }

  // 2. 12 Guwahati Street Cows along outer roadside verges
  const cows: StreetCow[] = [];
  const cowDesired = 12;
  const cowStride = Math.max(1, Math.floor(groundEdges.length / cowDesired));
  for (let i = 0; i < cowDesired && groundEdges.length > 0; i++) {
    const edge = groundEdges[(i * cowStride + 2) % groundEdges.length];
    const pts = EDGE_SAMPLES.get(edge.id);
    if (!pts || pts.length < 2) continue;
    const pt = pts[Math.floor(pts.length * 0.5)];
    const side = i % 2 === 0 ? 1 : -1;
    const offset = edge.width * 0.5 + edge.sidewalkWidth + 1.5;
    const cx = pt.x + pt.nx * offset * side;
    const cz = pt.z + pt.nz * offset * side;
    const seated = i % 3 !== 0;
    const cowGroup = buildCow(atlas, seated);
    const cy = groundHeightAt(cx, cz);
    const yaw = Math.atan2(pt.tx, pt.tz) + (side > 0 ? -0.45 : 0.45);
    cowGroup.position.set(cx, cy, cz);
    cowGroup.rotation.y = yaw;
    root.add(cowGroup);
    cows.push({
      group: cowGroup,
      x: cx,
      z: cz,
      yaw,
      phase: i * 0.91,
      perkTimer: 0,
    });
  }

  // 3. 3 Illuminated Brahmaputra River Ferries gliding east-west
  const ferries: RiverFerry[] = [];
  const ferryConfigs = [
    { x: -320, minX: -660, maxX: 160, dir: 1 as const, speed: 6.2, laneFrac: 0.36 },
    { x: 240, minX: -180, maxX: 640, dir: -1 as const, speed: 5.4, laneFrac: 0.62 },
    { x: -780, minX: -1120, maxX: -480, dir: 1 as const, speed: 6.8, laneFrac: 0.48 },
  ];
  ferryConfigs.forEach((cfg, idx) => {
    const built = buildRiverFerry(idx);
    const rb = getRiverBoundsAt(cfg.x);
    const z = rb.northZ + (rb.southZ - rb.northZ) * cfg.laneFrac;
    built.group.position.set(cfg.x, WATER_Y, z);
    built.group.rotation.y = cfg.dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    root.add(built.group);
    ferries.push({
      group: built.group,
      x: cfg.x,
      minX: cfg.minX,
      maxX: cfg.maxX,
      dir: cfg.dir,
      speed: cfg.speed,
      laneFrac: cfg.laneFrac,
      phase: idx * 2.1,
      cabinGlowMat: built.cabinGlowMat,
    });
  });

  // 4. Pooled Night Fireflies near Umananda, Kamakhya foothill, and riverbanks
  const FIREFLY_COUNT = 72;
  const fireflySeeds: FireflySeed[] = [];
  const ffGeo = new THREE.SphereGeometry(0.11, 5, 5);
  const ffMat = new THREE.MeshBasicMaterial({
    color: 0xf6df6b,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const fireflyMesh = new THREE.InstancedMesh(ffGeo, ffMat, FIREFLY_COUNT);
  fireflyMesh.frustumCulled = false;

  for (let i = 0; i < FIREFLY_COUNT; i++) {
    const zone = i % 3;
    let bx = 0;
    let bz = 0;
    if (zone === 0) {
      const ang = (i / FIREFLY_COUNT) * Math.PI * 2;
      bx = UMANANDA_CENTER.x + Math.cos(ang) * (20 + (i % 7) * 5);
      bz = UMANANDA_CENTER.z + Math.sin(ang) * (14 + (i % 5) * 4);
    } else if (zone === 1) {
      const ang = i * 0.7;
      bx = KAMAKHYA_SUMMIT.x + Math.cos(ang) * (45 + (i % 8) * 7);
      bz = KAMAKHYA_SUMMIT.z + Math.sin(ang) * (45 + (i % 6) * 7);
    } else {
      bx = -350 + (i % 24) * 44;
      const rb = getRiverBoundsAt(bx);
      bz = rb.southZ + 12 + (i % 4) * 4;
    }
    const by = groundHeightAt(bx, bz) + 1.2 + (i % 5) * 0.45;
    fireflySeeds.push({
      baseX: bx,
      baseY: by,
      baseZ: bz,
      phase: i * 0.85,
      speed: 1.1 + (i % 4) * 0.35,
      amp: 0.75 + (i % 3) * 0.35,
    });
    _dummy.position.set(bx, by, bz);
    _dummy.scale.setScalar(1);
    _dummy.updateMatrix();
    fireflyMesh.setMatrixAt(i, _dummy.matrix);
  }
  fireflyMesh.instanceMatrix.needsUpdate = true;
  fireflyMesh.computeBoundingSphere();
  root.add(fireflyMesh);

  return {
    update(dt, simTime, rainIntensity, nightFactor, playerX, playerZ) {
      // Pedestrians
      const wantUmbrella = rainIntensity > 0.35;
      for (const ped of pedestrians) {
        const pts = EDGE_SAMPLES.get(ped.edge.id)!;
        ped.sIdx += ped.dir * dt * ped.speed * 0.24;
        if (ped.sIdx >= pts.length - 1.1) {
          ped.sIdx = pts.length - 1.15;
          ped.dir = -1;
        } else if (ped.sIdx <= 0.1) {
          ped.sIdx = 0.15;
          ped.dir = 1;
        }

        const idx = Math.max(0, Math.min(pts.length - 2, Math.floor(ped.sIdx)));
        const frac = ped.sIdx - idx;
        const a = pts[idx];
        const b = pts[idx + 1];
        const cx = a.x + (b.x - a.x) * frac;
        const cz = a.z + (b.z - a.z) * frac;
        const nx = a.nx + (b.nx - a.nx) * frac;
        const nz = a.nz + (b.nz - a.nz) * frac;
        const tx = a.tx + (b.tx - a.tx) * frac;
        const tz = a.tz + (b.tz - a.tz) * frac;

        const lat = (ped.edge.width * 0.5 + Math.min(1.5, ped.edge.sidewalkWidth * 0.55)) * ped.side;
        const px = cx + nx * lat;
        const pz = cz + nz * lat;
        const distToPlayer = Math.hypot(px - playerX, pz - playerZ);

        ped.rig.group.visible = distToPlayer < 210;
        if (!ped.rig.group.visible) continue;

        const py = groundHeightAt(px, pz) + 0.08;
        const startleHop = ped.startleTimer > 0 ? Math.abs(Math.sin(ped.startleTimer * 18)) * 0.24 : 0;
        ped.startleTimer = Math.max(0, ped.startleTimer - dt);

        ped.rig.group.position.set(px, py + startleHop, pz);
        ped.rig.group.rotation.y = Math.atan2(tx * ped.dir, tz * ped.dir);

        if (distToPlayer < 120) {
          const pace = ped.startleTimer > 0 ? 11 : 5.4;
          ped.phase += dt * pace;
          const swing = Math.sin(ped.phase) * 0.48;
          ped.rig.leftLeg.rotation.x = swing;
          ped.rig.rightLeg.rotation.x = -swing;
          ped.rig.leftArm.rotation.x = -swing * 0.72;
          ped.rig.rightArm.rotation.x = wantUmbrella ? -1.15 : swing * 0.72;
          ped.rig.torsoGroup.position.y = 0.8 + Math.abs(Math.cos(ped.phase)) * 0.025;
          if (ped.rig.umbrella) {
            ped.rig.umbrella.visible = wantUmbrella;
          }
        }
      }

      // Street Cows
      for (const cow of cows) {
        const dist = Math.hypot(cow.x - playerX, cow.z - playerZ);
        cow.group.visible = dist < 210;
        if (!cow.group.visible) continue;
        if (cow.perkTimer > 0) {
          cow.perkTimer = Math.max(0, cow.perkTimer - dt);
          cow.group.rotation.y = cow.yaw + Math.sin(simTime * 11) * 0.14;
        } else {
          cow.group.rotation.y = cow.yaw + Math.sin(simTime * 0.65 + cow.phase) * 0.04;
        }
      }

      // Brahmaputra River Ferries
      const ferryGlowBright = 0.4 + nightFactor * 0.6;
      for (const f of ferries) {
        f.x += f.dir * f.speed * dt;
        if (f.x > f.maxX) {
          f.x = f.maxX;
          f.dir = -1;
          f.group.rotation.y = -Math.PI * 0.5;
        } else if (f.x < f.minX) {
          f.x = f.minX;
          f.dir = 1;
          f.group.rotation.y = Math.PI * 0.5;
        }
        const rb = getRiverBoundsAt(f.x);
        const fz = rb.northZ + (rb.southZ - rb.northZ) * f.laneFrac;
        const bob = Math.sin(simTime * 1.3 + f.phase) * 0.14;
        const roll = Math.sin(simTime * 0.9 + f.phase) * 0.025;
        f.group.position.set(f.x, WATER_Y + bob, fz);
        f.group.rotation.z = roll;
        f.cabinGlowMat.color.setRGB(1 * ferryGlowBright, 0.82 * ferryGlowBright, 0.48 * ferryGlowBright);
      }

      // Evening & Night Fireflies
      const showFireflies = nightFactor > 0.22;
      fireflyMesh.visible = showFireflies;
      if (showFireflies) {
        ffMat.opacity = Math.min(0.92, (nightFactor - 0.22) * 1.35);
        for (let i = 0; i < FIREFLY_COUNT; i++) {
          const s = fireflySeeds[i];
          const fx = s.baseX + Math.sin(simTime * s.speed + s.phase) * s.amp;
          const fy = s.baseY + Math.cos(simTime * (s.speed * 1.25) + s.phase) * 0.45;
          const fz = s.baseZ + Math.cos(simTime * (s.speed * 0.85) + s.phase * 1.4) * s.amp;
          const pulse = 0.55 + 0.65 * Math.max(0, Math.sin(simTime * 3.1 + s.phase * 2));
          _dummy.position.set(fx, fy, fz);
          _dummy.scale.setScalar(pulse);
          _dummy.updateMatrix();
          fireflyMesh.setMatrixAt(i, _dummy.matrix);
        }
        fireflyMesh.instanceMatrix.needsUpdate = true;
      }
    },

    reactToHorn(playerX, playerZ) {
      for (const ped of pedestrians) {
        if (Math.hypot(ped.rig.group.position.x - playerX, ped.rig.group.position.z - playerZ) < 16) {
          ped.startleTimer = 1.1;
        }
      }
      let cowReacted = false;
      for (const cow of cows) {
        if (Math.hypot(cow.x - playerX, cow.z - playerZ) < 20) {
          cow.perkTimer = 1.4;
          cowReacted = true;
        }
      }
      return cowReacted;
    },

    dispose() {
      scene.remove(root);
      root.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        if (m.material) {
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          mats.forEach((mt) => mt.dispose());
        }
      });
    },
  };
}
