/**
 * GTA-style Combat, Ballistics, FX & Throwable Grenade System:
 *  - Weapon meshes attached to player character rig (Unarmed / Pistol / Assault Rifle / Frag Grenade)
 *  - Dynamic muzzle flashes, ejecting brass shell casings with bounce, high-speed bullet tracers
 *  - Surface-specific impact sparks (metal/vehicle/prop) & dust puffs (ground/wall)
 *  - Throwable frag grenades with arc physics, bouncing, fuse glow, explosion shockwave & scorch decals
 */
import * as THREE from 'three';

export type WeaponId = 'unarmed' | 'pistol' | 'rifle' | 'grenade';

export interface WeaponSpec {
  id: WeaponId;
  label: string;
  fireRateSec: number;
  damage: number;
  range: number;
  spreadRad: number;
  knockback: number;
  automatic: boolean;
}

export const WEAPON_CATALOG: Record<WeaponId, WeaponSpec> = {
  unarmed: {
    id: 'unarmed',
    label: 'Fists · Combo',
    fireRateSec: 0.34,
    damage: 34,
    range: 2.9,
    spreadRad: 0,
    knockback: 7.5,
    automatic: false,
  },
  pistol: {
    id: 'pistol',
    label: '9mm Pistol',
    fireRateSec: 0.24,
    damage: 42,
    range: 88,
    spreadRad: 0.018,
    knockback: 6.5,
    automatic: false,
  },
  rifle: {
    id: 'rifle',
    label: 'Assault Rifle',
    fireRateSec: 0.1,
    damage: 30,
    range: 135,
    spreadRad: 0.032,
    knockback: 8.2,
    automatic: true,
  },
  grenade: {
    id: 'grenade',
    label: 'Frag Grenade',
    fireRateSec: 0.85,
    damage: 140,
    range: 34,
    spreadRad: 0,
    knockback: 18,
    automatic: false,
  },
};

interface TracerFx {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

interface ShellCasingFx {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  rz: number;
  life: number;
  floorY: number;
  clinked: boolean;
}

interface ImpactParticleFx {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  life: number;
  maxLife: number;
  scale0: number;
  grow: number;
}

interface GrenadeFx {
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  fuse: number;
  floorY: number;
}

interface ShockwaveFx {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxScale: number;
}

export interface CombatFxSystem {
  group: THREE.Group;
  spawnMuzzleFlash: (origin: THREE.Vector3, dir: THREE.Vector3) => void;
  spawnTracer: (from: THREE.Vector3, to: THREE.Vector3, color?: number) => void;
  spawnShellCasing: (origin: THREE.Vector3, right: THREE.Vector3, floorY: number) => void;
  spawnImpact: (pos: THREE.Vector3, kind: 'spark' | 'dust' | 'blood') => void;
  spawnScorchDecal: (x: number, y: number, z: number, radius?: number) => void;
  throwGrenade: (origin: THREE.Vector3, dir: THREE.Vector3, speed: number, floorY: number) => void;
  spawnExplosionFx: (x: number, y: number, z: number, radius?: number) => void;
  update: (
    dt: number,
    onGrenadeDetonate: (x: number, y: number, z: number, radius: number) => void,
    onShellClink?: () => void,
    sampleFloorY?: (x: number, z: number, hintY: number) => number,
  ) => void;
  dispose: () => void;
}

export function buildHeldWeaponMesh(weapon: WeaponId): THREE.Group {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0x1e242b, metalness: 0.72, roughness: 0.3 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x6d3b1e, roughness: 0.75 });
  const olive = new THREE.MeshStandardMaterial({ color: 0x3f5732, roughness: 0.6, metalness: 0.25 });

  if (weapon === 'pistol') {
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.068, 0.24), metal);
    slide.position.set(0, 0.02, 0.11);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.12, 0.065), metal);
    grip.position.set(0, -0.055, 0.02);
    grip.rotation.x = 0.22;
    g.add(slide, grip);
  } else if (weapon === 'rifle') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.095, 0.56), metal);
    body.position.set(0, 0.02, 0.16);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.34, 6), metal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.032, 0.54);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.095, 0.24), wood);
    stock.position.set(0, 0.005, -0.18);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.18, 0.068), metal);
    mag.position.set(0, -0.09, 0.21);
    mag.rotation.x = 0.26;
    const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.075, 0.22), wood);
    handguard.position.set(0, 0.012, 0.34);
    g.add(body, barrel, stock, mag, handguard);
  } else if (weapon === 'grenade') {
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), olive);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.04, 8), metal);
    cap.position.y = 0.08;
    g.add(sphere, cap);
  }
  return g;
}

export function createCombatFxSystem(): CombatFxSystem {
  const group = new THREE.Group();
  group.name = 'guwahati_combat_fx';

  const muzzleLight = new THREE.PointLight(0xffbe55, 0, 14, 1.8);
  group.add(muzzleLight);
  const muzzleMat = new THREE.MeshBasicMaterial({
    color: 0xffe488,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });
  const muzzleMesh = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), muzzleMat);
  muzzleMesh.visible = false;
  group.add(muzzleMesh);
  let muzzleTimer = 0;

  const tracerGeo = new THREE.CylinderGeometry(0.022, 0.022, 1, 5);
  tracerGeo.rotateX(Math.PI / 2);
  const shellGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.055, 5);
  shellGeo.rotateZ(Math.PI / 2);
  const shellMat = new THREE.MeshStandardMaterial({ color: 0xe2b74a, metalness: 0.85, roughness: 0.25 });
  const sparkGeo = new THREE.BoxGeometry(0.07, 0.07, 0.07);
  const puffGeo = new THREE.SphereGeometry(0.16, 6, 6);
  const scorchGeo = new THREE.CircleGeometry(1, 14);
  scorchGeo.rotateX(-Math.PI / 2);
  const scorchMat = new THREE.MeshBasicMaterial({
    color: 0x0b0b0c,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const ringGeo = new THREE.RingGeometry(0.75, 1.0, 20);
  ringGeo.rotateX(-Math.PI / 2);

  const tracers: TracerFx[] = [];
  const shells: ShellCasingFx[] = [];
  const particles: ImpactParticleFx[] = [];
  const grenades: GrenadeFx[] = [];
  const shockwaves: ShockwaveFx[] = [];
  const scorches: THREE.Mesh[] = [];

  const spawnMuzzleFlash = (origin: THREE.Vector3, dir: THREE.Vector3) => {
    muzzleMesh.position.copy(origin).addScaledVector(dir, 0.22);
    muzzleMesh.scale.set(0.9 + Math.random() * 0.5, 0.9 + Math.random() * 0.5, 1.35 + Math.random() * 0.6);
    muzzleMesh.visible = true;
    muzzleLight.position.copy(origin).addScaledVector(dir, 0.4);
    muzzleLight.intensity = 6.5;
    muzzleTimer = 0.055;
  };

  const spawnTracer = (from: THREE.Vector3, to: THREE.Vector3, color = 0xffe08a) => {
    const dist = from.distanceTo(to);
    if (dist < 0.2) return;
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(tracerGeo, mat);
    const mid = from.clone().lerp(to, 0.5);
    mesh.position.copy(mid);
    mesh.lookAt(to);
    mesh.scale.set(1, 1, Math.min(dist, 46));
    group.add(mesh);
    tracers.push({ mesh, life: 0.065, maxLife: 0.065 });
  };

  const spawnShellCasing = (origin: THREE.Vector3, right: THREE.Vector3, floorY: number) => {
    if (shells.length > 36) {
      const old = shells.shift()!;
      group.remove(old.mesh);
    }
    const mesh = new THREE.Mesh(shellGeo, shellMat);
    mesh.position.copy(origin);
    group.add(mesh);
    const speed = 2.4 + Math.random() * 1.4;
    shells.push({
      mesh,
      vx: right.x * speed + (Math.random() - 0.5) * 0.6,
      vy: 2.3 + Math.random() * 1.1,
      vz: right.z * speed + (Math.random() - 0.5) * 0.6,
      rx: 12 + Math.random() * 10,
      rz: 8 + Math.random() * 10,
      life: 3.2,
      floorY,
      clinked: false,
    });
  };

  const spawnImpact = (pos: THREE.Vector3, kind: 'spark' | 'dust' | 'blood') => {
    const count = kind === 'spark' ? 7 : 5;
    for (let i = 0; i < count; i++) {
      const isSpark = kind === 'spark';
      const isBlood = kind === 'blood';
      const col = isSpark ? (i % 2 === 0 ? 0xffd166 : 0xff7b00) : isBlood ? 0xb91c1c : 0xc7bba6;
      const mat = new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: isSpark ? 0.95 : 0.72,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(isSpark ? sparkGeo : puffGeo, mat);
      mesh.position.copy(pos);
      const scale0 = isSpark ? 0.65 + Math.random() * 0.5 : isBlood ? 0.55 : 0.8 + Math.random() * 0.55;
      mesh.scale.setScalar(scale0);
      group.add(mesh);
      const ang = Math.random() * Math.PI * 2;
      const spd = isSpark ? 4.5 + Math.random() * 5.0 : 1.4 + Math.random() * 2.4;
      particles.push({
        mesh,
        vx: Math.cos(ang) * spd,
        vy: isSpark ? 2.5 + Math.random() * 4.2 : 1.2 + Math.random() * 2.0,
        vz: Math.sin(ang) * spd,
        gravity: isSpark ? 14 : 3.2,
        life: isSpark ? 0.28 + Math.random() * 0.14 : 0.48 + Math.random() * 0.25,
        maxLife: isSpark ? 0.4 : 0.7,
        scale0,
        grow: isSpark ? -0.4 : 1.8,
      });
    }
  };

  const spawnScorchDecal = (x: number, y: number, z: number, radius = 3.2) => {
    if (scorches.length >= 16) {
      const old = scorches.shift()!;
      group.remove(old);
    }
    const mesh = new THREE.Mesh(scorchGeo, scorchMat);
    mesh.position.set(x, y + 0.045, z);
    mesh.scale.setScalar(radius);
    group.add(mesh);
    scorches.push(mesh);
  };

  const throwGrenade = (origin: THREE.Vector3, dir: THREE.Vector3, speed: number, floorY: number) => {
    const g = buildHeldWeaponMesh('grenade');
    g.scale.setScalar(1.45);
    g.position.copy(origin);
    group.add(g);
    grenades.push({
      mesh: g,
      x: origin.x,
      y: origin.y,
      z: origin.z,
      vx: dir.x * speed,
      vy: Math.max(5.5, dir.y * speed + 5.8),
      vz: dir.z * speed,
      fuse: 1.85,
      floorY,
    });
  };

  const spawnExplosionFx = (x: number, y: number, z: number, radius = 9.5) => {
    spawnScorchDecal(x, y, z, radius * 0.42);
    // Shockwave ring
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffb347,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.set(x, y + 0.22, z);
    group.add(ring);
    shockwaves.push({ mesh: ring, life: 0.42, maxLife: 0.42, maxScale: radius * 1.15 });

    // Fireball + thick black smoke plumes
    for (let i = 0; i < 18; i++) {
      const isFire = i < 10;
      const mat = new THREE.MeshBasicMaterial({
        color: isFire ? (i % 2 === 0 ? 0xff7b00 : 0xffd166) : 0x222226,
        transparent: true,
        opacity: isFire ? 0.92 : 0.78,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(puffGeo, mat);
      mesh.position.set(x + (Math.random() - 0.5) * 1.4, y + 0.6 + Math.random() * 0.8, z + (Math.random() - 0.5) * 1.4);
      const scale0 = isFire ? 2.4 + Math.random() * 2.2 : 3.2 + Math.random() * 2.5;
      mesh.scale.setScalar(scale0);
      group.add(mesh);
      const ang = Math.random() * Math.PI * 2;
      const spd = isFire ? 3.5 + Math.random() * 6.5 : 1.5 + Math.random() * 3.8;
      particles.push({
        mesh,
        vx: Math.cos(ang) * spd,
        vy: isFire ? 4.5 + Math.random() * 6.5 : 5.5 + Math.random() * 5.2,
        vz: Math.sin(ang) * spd,
        gravity: isFire ? 2.0 : -1.2,
        life: isFire ? 0.55 + Math.random() * 0.28 : 1.65 + Math.random() * 0.9,
        maxLife: isFire ? 0.83 : 2.5,
        scale0,
        grow: isFire ? 1.9 : 2.8,
      });
    }
  };

  const update = (
    dt: number,
    onGrenadeDetonate: (x: number, y: number, z: number, radius: number) => void,
    onShellClink?: () => void,
    sampleFloorY?: (x: number, z: number, hintY: number) => number,
  ) => {
    if (muzzleTimer > 0) {
      muzzleTimer -= dt;
      if (muzzleTimer <= 0) {
        muzzleMesh.visible = false;
        muzzleLight.intensity = 0;
      }
    }

    for (let i = tracers.length - 1; i >= 0; i--) {
      const tr = tracers[i];
      tr.life -= dt;
      (tr.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, tr.life / tr.maxLife);
      if (tr.life <= 0) {
        group.remove(tr.mesh);
        (tr.mesh.material as THREE.Material).dispose();
        tracers.splice(i, 1);
      }
    }

    for (let i = shells.length - 1; i >= 0; i--) {
      const s = shells[i];
      s.life -= dt;
      s.vy -= 14.5 * dt;
      s.mesh.position.x += s.vx * dt;
      s.mesh.position.y += s.vy * dt;
      s.mesh.position.z += s.vz * dt;
      s.mesh.rotation.x += s.rx * dt;
      s.mesh.rotation.z += s.rz * dt;
      if (s.mesh.position.y <= s.floorY + 0.03) {
        s.mesh.position.y = s.floorY + 0.03;
        s.vy = -s.vy * 0.42;
        s.vx *= 0.65;
        s.vz *= 0.65;
        s.rx *= 0.6;
        s.rz *= 0.6;
        if (!s.clinked) {
          s.clinked = true;
          onShellClink?.();
        }
      }
      if (s.life <= 0) {
        group.remove(s.mesh);
        shells.splice(i, 1);
      }
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      const frac = 1 - Math.max(0, p.life / p.maxLife);
      p.mesh.scale.setScalar(Math.max(0.05, p.scale0 * (1 + p.grow * frac)));
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - frac) * 0.85);
      if (p.life <= 0) {
        group.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        particles.splice(i, 1);
      }
    }

    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const sw = shockwaves[i];
      sw.life -= dt;
      const frac = 1 - Math.max(0, sw.life / sw.maxLife);
      sw.mesh.scale.setScalar(0.5 + frac * sw.maxScale);
      (sw.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - frac) * 0.85);
      if (sw.life <= 0) {
        group.remove(sw.mesh);
        (sw.mesh.material as THREE.Material).dispose();
        shockwaves.splice(i, 1);
      }
    }

    for (let i = grenades.length - 1; i >= 0; i--) {
      const gr = grenades[i];
      gr.fuse -= dt;
      gr.vy -= 17.5 * dt;
      gr.x += gr.vx * dt;
      gr.y += gr.vy * dt;
      gr.z += gr.vz * dt;
      const fy = sampleFloorY ? sampleFloorY(gr.x, gr.z, gr.y) : gr.floorY;
      if (gr.y <= fy + 0.14) {
        gr.y = fy + 0.14;
        gr.vy = -gr.vy * 0.44;
        gr.vx *= 0.72;
        gr.vz *= 0.72;
      }
      gr.mesh.position.set(gr.x, gr.y, gr.z);
      gr.mesh.rotation.x += dt * 7.5;
      gr.mesh.rotation.z += dt * 5.2;
      if (gr.fuse <= 0) {
        group.remove(gr.mesh);
        grenades.splice(i, 1);
        spawnExplosionFx(gr.x, fy, gr.z, 10.5);
        onGrenadeDetonate(gr.x, fy, gr.z, 10.5);
      }
    }
  };

  const dispose = () => {
    tracerGeo.dispose();
    shellGeo.dispose();
    shellMat.dispose();
    sparkGeo.dispose();
    puffGeo.dispose();
    scorchGeo.dispose();
    scorchMat.dispose();
    ringGeo.dispose();
    muzzleMat.dispose();
  };

  return {
    group,
    spawnMuzzleFlash,
    spawnTracer,
    spawnShellCasing,
    spawnImpact,
    spawnScorchDecal,
    throwGrenade,
    spawnExplosionFx,
    update,
    dispose,
  };
}
