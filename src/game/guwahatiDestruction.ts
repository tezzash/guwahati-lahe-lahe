/**
 * Destructible Street Props & High-Impact Vehicle Damage Debris System:
 *  - Wooden market stalls, knock-down streetlamp poles, flying traffic cones & fire hydrants
 *  - Smashing a fire hydrant spawns a continuous gushing pressurized water fountain particle jet!
 *  - Spawns tumbling detached car bumpers / doors, dark engine smoke plumes, and fire flames
 */
import * as THREE from 'three';
import type { PanBazarRoadGraph } from './panBazarGraph';

export type DestructibleKind = 'stall' | 'pole' | 'cone' | 'hydrant';

interface DestructibleProp {
  kind: DestructibleKind;
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  rz: number;
  radius: number;
  floorY: number;
  hit: boolean;
  waterTimer: number;
}

interface DynamicFxPart {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  life: number;
  maxLife: number;
  grow: number;
  scale0: number;
  floorY?: number;
}

export interface GuwahatiDestructionSystem {
  group: THREE.Group;
  stats: {
    stalls: number;
    poles: number;
    cones: number;
    hydrants: number;
  };
  checkVehicleCollisions: (
    px: number,
    py: number,
    pz: number,
    vx: number,
    vz: number,
    radius: number,
    onHit: (kind: DestructibleKind) => void,
  ) => number;
  spawnCarDebris: (x: number, y: number, z: number, color: number, kind: 'bumper' | 'door') => void;
  spawnEngineSmoke: (x: number, y: number, z: number, isFire: boolean) => void;
  explodeAt: (x: number, z: number, radius: number, onHit: (kind: DestructibleKind) => void) => void;
  update: (dt: number) => void;
  dispose: () => void;
}

export function createGuwahatiDestruction(graph: PanBazarRoadGraph): GuwahatiDestructionSystem {
  const group = new THREE.Group();
  group.name = 'guwahati_destruction';

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const gT = <T extends THREE.BufferGeometry>(g: T): T => (geos.push(g), g);
  const mT = <T extends THREE.Material>(m: T): T => (mats.push(m), m);

  const props: DestructibleProp[] = [];
  const fxParts: DynamicFxPart[] = [];

  const coneMat = mT(new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45 }));
  const whiteMat = mT(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 }));
  const hydrantMat = mT(new THREE.MeshStandardMaterial({ color: 0xdc2626, metalness: 0.45, roughness: 0.35 }));
  const woodMat = mT(new THREE.MeshStandardMaterial({ color: 0x92623a, roughness: 0.85 }));
  const tarpMat = mT(new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.82 }));
  const poleMat = mT(new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.72, roughness: 0.34 }));
  const lampGlowMat = mT(
    new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 1.8 }),
  );
  const dropGeo = gT(new THREE.SphereGeometry(0.14, 5, 5));
  const smokeGeo = gT(new THREE.SphereGeometry(0.24, 6, 6));
  const carPartGeo = gT(new THREE.BoxGeometry(1.45, 0.28, 0.34));
  const doorPartGeo = gT(new THREE.BoxGeometry(0.14, 0.72, 1.05));

  // Spawn destructible props neatly along Pan Bazar road shoulders (never blocking lane center!)
  const spans = graph.spans.filter((s) => s.length > 28 && !s.isBridge);
  let stalls = 0;
  let poles = 0;
  let cones = 0;
  let hydrants = 0;

  for (let i = 0; i < spans.length && i < 28; i++) {
    const sp = spans[i];
    const pts = sp.trimmedPoints.length >= 2 ? sp.trimmedPoints : sp.points;
    const mid = pts[Math.floor(pts.length / 2)];
    const prev = pts[Math.max(0, Math.floor(pts.length / 2) - 1)];
    const dx = mid.x - prev.x;
    const dz = mid.z - prev.z;
    const len = Math.hypot(dx, dz) || 1;
    const nx = -dz / len;
    const nz = dx / len;
    const side = i % 2 === 0 ? 1 : -1;
    const shoulderDist = Math.max(3.6, sp.width * 0.56);
    const x = mid.x + nx * side * shoulderDist;
    const z = mid.z + nz * side * shoulderDist;
    const y = mid.y;

    const kindIdx = i % 4;
    const g = new THREE.Group();
    g.position.set(x, y, z);

    if (kindIdx === 0) {
      // Traffic Cone
      const base = new THREE.Mesh(gT(new THREE.BoxGeometry(0.42, 0.08, 0.42)), coneMat);
      base.position.y = 0.04;
      const body = new THREE.Mesh(gT(new THREE.ConeGeometry(0.18, 0.68, 8)), coneMat);
      body.position.y = 0.4;
      const stripe = new THREE.Mesh(gT(new THREE.CylinderGeometry(0.085, 0.12, 0.12, 8)), whiteMat);
      stripe.position.y = 0.42;
      g.add(base, body, stripe);
      props.push({ kind: 'cone', mesh: g, x, y, z, vx: 0, vy: 0, vz: 0, rx: 0, rz: 0, radius: 0.55, floorY: y, hit: false, waterTimer: 0 });
      cones++;
    } else if (kindIdx === 1) {
      // Red Fire Hydrant
      const cyl = new THREE.Mesh(gT(new THREE.CylinderGeometry(0.16, 0.2, 0.72, 8)), hydrantMat);
      cyl.position.y = 0.36;
      const cap = new THREE.Mesh(gT(new THREE.SphereGeometry(0.17, 8, 6)), hydrantMat);
      cap.position.y = 0.74;
      const nozzle = new THREE.Mesh(gT(new THREE.CylinderGeometry(0.06, 0.06, 0.42, 6)), poleMat);
      nozzle.rotation.z = Math.PI / 2;
      nozzle.position.y = 0.48;
      g.add(cyl, cap, nozzle);
      props.push({ kind: 'hydrant', mesh: g, x, y, z, vx: 0, vy: 0, vz: 0, rx: 0, rz: 0, radius: 0.65, floorY: y, hit: false, waterTimer: 0 });
      hydrants++;
    } else if (kindIdx === 2) {
      // Streetlamp Pole
      const post = new THREE.Mesh(gT(new THREE.CylinderGeometry(0.09, 0.13, 5.2, 7)), poleMat);
      post.position.y = 2.6;
      const arm = new THREE.Mesh(gT(new THREE.BoxGeometry(1.1, 0.09, 0.09)), poleMat);
      arm.position.set(0.45, 5.1, 0);
      const lamp = new THREE.Mesh(gT(new THREE.BoxGeometry(0.36, 0.12, 0.2)), lampGlowMat);
      lamp.position.set(0.95, 5.02, 0);
      g.add(post, arm, lamp);
      props.push({ kind: 'pole', mesh: g, x, y, z, vx: 0, vy: 0, vz: 0, rx: 0, rz: 0, radius: 0.75, floorY: y, hit: false, waterTimer: 0 });
      poles++;
    } else {
      // Wooden Market Stall
      const table = new THREE.Mesh(gT(new THREE.BoxGeometry(2.1, 0.85, 1.1)), woodMat);
      table.position.y = 0.42;
      const canopy = new THREE.Mesh(gT(new THREE.BoxGeometry(2.3, 0.1, 1.35)), tarpMat);
      canopy.position.y = 2.05;
      for (const lx of [-0.95, 0.95]) {
        const leg = new THREE.Mesh(gT(new THREE.BoxGeometry(0.08, 2.05, 0.08)), woodMat);
        leg.position.set(lx, 1.02, -0.5);
        g.add(leg);
      }
      g.add(table, canopy);
      props.push({ kind: 'stall', mesh: g, x, y, z, vx: 0, vy: 0, vz: 0, rx: 0, rz: 0, radius: 1.35, floorY: y, hit: false, waterTimer: 0 });
      stalls++;
    }

    group.add(g);
  }

  const triggerPropHit = (p: DestructibleProp, ivx: number, ivz: number, onHit: (k: DestructibleKind) => void) => {
    p.hit = true;
    const spd = Math.max(6, Math.hypot(ivx, ivz));
    const nx = ivx / (Math.hypot(ivx, ivz) || 1);
    const nz = ivz / (Math.hypot(ivx, ivz) || 1);
    const mul = p.kind === 'cone' ? 1.15 : p.kind === 'stall' ? 0.55 : 0.75;
    p.vx = nx * spd * mul + (Math.random() - 0.5) * 2.5;
    p.vy = p.kind === 'cone' ? 5.2 + Math.random() * 2.4 : p.kind === 'hydrant' ? 3.5 : 2.6;
    p.vz = nz * spd * mul + (Math.random() - 0.5) * 2.5;
    p.rx = (Math.random() - 0.5) * 10;
    p.rz = (Math.random() - 0.5) * 10;
    if (p.kind === 'hydrant') p.waterTimer = 14.0;
    onHit(p.kind);
  };

  const checkVehicleCollisions = (
    px: number,
    py: number,
    pz: number,
    vx: number,
    vz: number,
    radius: number,
    onHit: (kind: DestructibleKind) => void,
  ): number => {
    let hits = 0;
    for (const p of props) {
      if (p.hit) continue;
      if (Math.abs(py - p.y) > 2.2) continue;
      if (Math.hypot(px - p.x, pz - p.z) < radius + p.radius) {
        triggerPropHit(p, vx, vz, onHit);
        hits++;
      }
    }
    return hits;
  };

  const explodeAt = (x: number, z: number, radius: number, onHit: (k: DestructibleKind) => void) => {
    for (const p of props) {
      if (p.hit) continue;
      const dx = p.x - x;
      const dz = p.z - z;
      const d = Math.hypot(dx, dz);
      if (d < radius) {
        triggerPropHit(p, (dx / (d || 1)) * 18, (dz / (d || 1)) * 18, onHit);
      }
    }
  };

  const spawnCarDebris = (x: number, y: number, z: number, color: number, kind: 'bumper' | 'door') => {
    const mat = new THREE.MeshStandardMaterial({ color, metalness: 0.45, roughness: 0.42 });
    const mesh = new THREE.Mesh(kind === 'bumper' ? carPartGeo : doorPartGeo, mat);
    mesh.position.set(x, y + 0.65, z);
    group.add(mesh);
    const ang = Math.random() * Math.PI * 2;
    fxParts.push({
      mesh,
      vx: Math.cos(ang) * (4.5 + Math.random() * 4.5),
      vy: 4.5 + Math.random() * 3.8,
      vz: Math.sin(ang) * (4.5 + Math.random() * 4.5),
      gravity: 16,
      life: 9.0,
      maxLife: 9.0,
      grow: 0,
      scale0: 1,
      floorY: y + 0.14,
    });
  };

  const spawnEngineSmoke = (x: number, y: number, z: number, isFire: boolean) => {
    if (fxParts.length > 90) return;
    const mat = new THREE.MeshBasicMaterial({
      color: isFire ? (Math.random() > 0.4 ? 0xff6b00 : 0xffd166) : 0x26262a,
      transparent: true,
      opacity: isFire ? 0.85 : 0.56,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(smokeGeo, mat);
    mesh.position.set(x + (Math.random() - 0.5) * 0.4, y + 0.85, z + (Math.random() - 0.5) * 0.4);
    const scale0 = isFire ? 0.85 + Math.random() * 0.45 : 0.9 + Math.random() * 0.65;
    mesh.scale.setScalar(scale0);
    group.add(mesh);
    fxParts.push({
      mesh,
      vx: (Math.random() - 0.5) * 0.8,
      vy: isFire ? 2.4 + Math.random() * 1.4 : 1.9 + Math.random() * 1.1,
      vz: (Math.random() - 0.5) * 0.8,
      gravity: -0.6,
      life: isFire ? 0.55 : 1.45,
      maxLife: isFire ? 0.55 : 1.45,
      grow: isFire ? 0.6 : 1.75,
      scale0,
    });
  };

  const update = (dt: number) => {
    for (const p of props) {
      if (p.waterTimer > 0) {
        p.waterTimer -= dt;
        // Gushing pressurized hydrant water fountain!
        if (Math.random() < 0.88 && fxParts.length < 110) {
          const mat = new THREE.MeshBasicMaterial({
            color: Math.random() > 0.3 ? 0xbae6fd : 0xf0f9ff,
            transparent: true,
            opacity: 0.78,
            depthWrite: false,
          });
          const mesh = new THREE.Mesh(dropGeo, mat);
          mesh.position.set(p.x, p.floorY + 0.25, p.z);
          group.add(mesh);
          const ang = Math.random() * Math.PI * 2;
          fxParts.push({
            mesh,
            vx: Math.cos(ang) * (0.9 + Math.random() * 1.4),
            vy: 8.5 + Math.random() * 3.8,
            vz: Math.sin(ang) * (0.9 + Math.random() * 1.4),
            gravity: 16.5,
            life: 1.05,
            maxLife: 1.05,
            grow: 0.55,
            scale0: 0.9,
          });
        }
      }

      if (!p.hit) continue;
      if (p.mesh.position.y > p.floorY + 0.08 || p.vy > 0.1 || Math.hypot(p.vx, p.vz) > 0.15) {
        p.vy -= 16 * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        p.mesh.rotation.x += p.rx * dt;
        p.mesh.rotation.z += p.rz * dt;
        if (p.mesh.position.y <= p.floorY + 0.08) {
          p.mesh.position.y = p.floorY + 0.08;
          p.vy = -p.vy * 0.32;
          p.vx *= 0.68;
          p.vz *= 0.68;
          p.rx *= 0.62;
          p.rz *= 0.62;
        }
      }
    }

    for (let i = fxParts.length - 1; i >= 0; i--) {
      const f = fxParts[i];
      f.life -= dt;
      f.vy -= f.gravity * dt;
      f.mesh.position.x += f.vx * dt;
      f.mesh.position.y += f.vy * dt;
      f.mesh.position.z += f.vz * dt;
      if (f.floorY !== undefined && f.mesh.position.y <= f.floorY) {
        f.mesh.position.y = f.floorY;
        f.vy = -f.vy * 0.3;
        f.vx *= 0.65;
        f.vz *= 0.65;
      }
      if (f.grow > 0) {
        const frac = 1 - Math.max(0, f.life / f.maxLife);
        f.mesh.scale.setScalar(f.scale0 * (1 + f.grow * frac));
        (f.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - frac) * 0.8);
      }
      if (f.life <= 0) {
        group.remove(f.mesh);
        (f.mesh.material as THREE.Material).dispose();
        fxParts.splice(i, 1);
      }
    }
  };

  const dispose = () => {
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
  };

  return {
    group,
    stats: { stalls, poles, cones, hydrants },
    checkVehicleCollisions,
    spawnCarDebris,
    spawnEngineSmoke,
    explodeAt,
    update,
    dispose,
  };
}
