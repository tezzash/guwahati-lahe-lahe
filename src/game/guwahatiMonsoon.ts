/**
 * Dynamic Assam Monsoon Street Flooding, Reflective Puddles & Hydroplaning Physics:
 *  - Smooth glossy reflective flood zones & puddles that expand during Monsoon Downpour
 *  - Ground rain splash rings and dual wheel-spray water plumes when driving through floodwater
 *  - Physics query returning flood depth (0..1) for drag & hydroplaning grip loss
 */
import * as THREE from 'three';
import type { PanBazarRoadGraph } from './panBazarGraph';

interface FloodZone {
  x: number;
  y: number;
  z: number;
  radius: number;
  mesh: THREE.Mesh;
}

interface WaterParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  isRing: boolean;
}

export interface GuwahatiMonsoonSystem {
  group: THREE.Group;
  stats: { floodZones: number };
  sampleFloodDepth: (x: number, z: number, rainIntensity: number) => number;
  spawnWheelSpray: (x: number, y: number, z: number, yaw: number, speed: number) => void;
  update: (dt: number, simTime: number, rainIntensity: number, playerX: number, playerZ: number, playerY: number) => void;
  dispose: () => void;
}

export function createGuwahatiMonsoon(graph: PanBazarRoadGraph): GuwahatiMonsoonSystem {
  const group = new THREE.Group();
  group.name = 'guwahati_monsoon_flooding';

  const puddleGeo = new THREE.CircleGeometry(1, 20);
  puddleGeo.rotateX(-Math.PI / 2);
  const puddleMat = new THREE.MeshStandardMaterial({
    color: 0x3b5368,
    metalness: 0.78,
    roughness: 0.08,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
  });

  const ringGeo = new THREE.RingGeometry(0.46, 0.50, 20);
  ringGeo.rotateX(-Math.PI / 2);
  const sprayGeo = new THREE.SphereGeometry(0.11, 6, 6);

  const zones: FloodZone[] = [];
  const waterFx: WaterParticle[] = [];

  // Place localized low-lying reflective puddles along Pan Bazar road spans
  const spans = graph.spans.filter((s) => s.length > 32 && !s.isBridge);
  for (let i = 0; i < spans.length && zones.length < 18; i += 2) {
    const sp = spans[i];
    const pts = sp.trimmedPoints.length >= 2 ? sp.trimmedPoints : sp.points;
    const mid = pts[Math.floor(pts.length * 0.5)];
    const radius = Math.min(8.5, Math.max(4.2, sp.width * 0.62));
    const mesh = new THREE.Mesh(puddleGeo, puddleMat);
    mesh.position.set(mid.x, mid.y + 0.055, mid.z);
    mesh.scale.set(0.01, 1, 0.01);
    group.add(mesh);
    zones.push({ x: mid.x, y: mid.y, z: mid.z, radius, mesh });
  }

  let puddleLevel = 0;

  const sampleFloodDepth = (x: number, z: number, rainIntensity: number): number => {
    const eff = Math.max(puddleLevel, rainIntensity * 0.85);
    if (eff < 0.15) return 0;
    for (let i = 0; i < zones.length; i++) {
      const zn = zones[i];
      const d = Math.hypot(x - zn.x, z - zn.z);
      const r = zn.radius * (0.45 + eff * 0.65);
      if (d < r) {
        return eff * Math.max(0, 1 - d / r);
      }
    }
    return 0;
  };

  const spawnWheelSpray = (x: number, y: number, z: number, yaw: number, speed: number) => {
    if (waterFx.length > 72 || Math.abs(speed) < 3.5) return;
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    for (const side of [-0.75, 0.75]) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xdbeafe,
        transparent: true,
        opacity: 0.68,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(sprayGeo, mat);
      mesh.position.set(x + rx * side - fx * 1.1, y + 0.25, z + rz * side - fz * 1.1);
      group.add(mesh);
      waterFx.push({
        mesh,
        vx: rx * side * (1.8 + Math.random() * 1.2) - fx * 1.6,
        vy: 1.6 + Math.min(3.5, Math.abs(speed) * 0.14) + Math.random() * 0.9,
        vz: rz * side * (1.8 + Math.random() * 1.2) - fz * 1.6,
        life: 0.45,
        maxLife: 0.45,
        isRing: false,
      });
    }
  };

  const update = (
    dt: number,
    _simTime: number,
    rainIntensity: number,
    playerX: number,
    playerZ: number,
    playerY: number,
  ) => {
    const targetLevel = Math.max(0, Math.min(1, rainIntensity));
    const rate = targetLevel > puddleLevel ? 0.18 : 0.08;
    puddleLevel += (targetLevel - puddleLevel) * Math.min(1, dt * rate * 3.5);
    puddleMat.opacity = puddleLevel * 0.62;
    puddleMat.roughness = 0.06 + (1 - puddleLevel) * 0.16;

    const scaleMul = 0.28 + puddleLevel * 0.82;
    for (let i = 0; i < zones.length; i++) {
      const zn = zones[i];
      zn.mesh.visible = puddleLevel > 0.04;
      zn.mesh.scale.set(zn.radius * scaleMul, 1, zn.radius * scaleMul * 0.85);
    }

    // Spawn rain splash rings around player during downpour
    if (rainIntensity > 0.35 && waterFx.length < 75 && Math.random() < rainIntensity * 0.85) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(ringGeo, mat);
      const ang = Math.random() * Math.PI * 2;
      const dist = 2 + Math.random() * 18;
      ring.position.set(playerX + Math.cos(ang) * dist, playerY + 0.055, playerZ + Math.sin(ang) * dist);
      group.add(ring);
      waterFx.push({ mesh: ring, vx: 0, vy: 0, vz: 0, life: 0.38, maxLife: 0.38, isRing: true });
    }

    for (let i = waterFx.length - 1; i >= 0; i--) {
      const w = waterFx[i];
      w.life -= dt;
      const frac = 1 - Math.max(0, w.life / w.maxLife);
      if (w.isRing) {
        w.mesh.scale.setScalar(0.28 + frac * 1.1);
        (w.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - frac) * 0.22;
      } else {
        w.vy -= 11.5 * dt;
        w.mesh.position.x += w.vx * dt;
        w.mesh.position.y += w.vy * dt;
        w.mesh.position.z += w.vz * dt;
        w.mesh.scale.setScalar(0.8 + frac * 1.4);
        (w.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - frac) * 0.65;
      }
      if (w.life <= 0) {
        group.remove(w.mesh);
        (w.mesh.material as THREE.Material).dispose();
        waterFx.splice(i, 1);
      }
    }
  };

  const dispose = () => {
    puddleGeo.dispose();
    puddleMat.dispose();
    ringGeo.dispose();
    sprayGeo.dispose();
  };

  return {
    group,
    stats: { floodZones: zones.length },
    sampleFloodDepth,
    spawnWheelSpray,
    update,
    dispose,
  };
}
