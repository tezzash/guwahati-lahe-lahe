/**
 * Grounded-Yet-Stylized Guwahati Pop-Art & Optional Arcade Stunt Module:
 *  - Vibrant neon Assamese/English commercial signs & colorful strung fairy lights (GS Road & Fancy Bazar)
 *  - Optional neon stunt ramps & boost pads on wide shoulders / riverfront promenades (zero lane blocking!)
 *  - Rare Suped-Up Turbo Auto-Rickshaws with underglow & racing stripes
 *  - Rainbow nitro exhaust flames & vibrant drift tire-smoke particle trails
 */
import * as THREE from 'three';
import type { PanBazarRoadGraph } from './panBazarGraph';

export interface BoostPad {
  x: number;
  y: number;
  z: number;
  radius: number;
  dirX: number;
  dirZ: number;
}

export interface StuntRamp {
  x: number;
  y: number;
  z: number;
  yaw: number;
  length: number;
  width: number;
  height: number;
}

export interface TurboAutoSpot {
  x: number;
  y: number;
  z: number;
  yaw: number;
  mesh: THREE.Group;
  claimed: boolean;
}

interface TrailParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale0: number;
}

export interface GuwahatiPopStuntsSystem {
  group: THREE.Group;
  stats: {
    neonSigns: number;
    fairyStrings: number;
    ramps: number;
    boostPads: number;
    turboAutos: number;
  };
  boostPads: BoostPad[];
  ramps: StuntRamp[];
  turboAutos: TurboAutoSpot[];
  spawnNitroFlame: (x: number, y: number, z: number, yaw: number) => void;
  spawnDriftSmoke: (x: number, y: number, z: number, yaw: number, vibrant?: boolean) => void;
  sampleRampHeight: (x: number, z: number) => number | null;
  checkBoostPad: (x: number, z: number) => BoostPad | null;
  claimNearestTurboAuto: (x: number, z: number, maxDist?: number) => TurboAutoSpot | null;
  setSandboxVisible: (visible: boolean) => void;
  update: (dt: number, simTime: number, timeOfDay: number) => void;
  dispose: () => void;
}

function makeNeonAssameseSign(assamese: string, english: string, bg: string, neon: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 144;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = neon;
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, c.width - 16, c.height - 16);
    ctx.fillStyle = neon;
    ctx.font = 'bold 42px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(assamese, c.width / 2, 62);
    ctx.fillStyle = '#fff7ed';
    ctx.font = 'bold 28px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(english, c.width / 2, 112);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createGuwahatiPopStunts(graph: PanBazarRoadGraph): GuwahatiPopStuntsSystem {
  const group = new THREE.Group();
  group.name = 'guwahati_pop_stunts';
  const sandboxGroup = new THREE.Group();
  sandboxGroup.name = 'guwahati_sandbox_stunts';
  sandboxGroup.visible = false;
  group.add(sandboxGroup);

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];
  const gT = <T extends THREE.BufferGeometry>(g: T): T => (geos.push(g), g);
  const mT = <T extends THREE.Material>(m: T): T => (mats.push(m), m);
  const tT = <T extends THREE.Texture>(t: T): T => (texs.push(t), t);

  const neonMats: THREE.MeshStandardMaterial[] = [];
  const fairyBulbs: THREE.MeshBasicMaterial[] = [];
  const boostPads: BoostPad[] = [];
  const ramps: StuntRamp[] = [];
  const turboAutos: TurboAutoSpot[] = [];
  const trails: TrailParticle[] = [];

  const sp = graph.spawn;
  const signConfigs = [
    { dx: -18, dz: -16, yaw: 0.2, as: 'ফেন্সী বজাৰ', en: 'FANCY BAZAR · MARKET', bg: '#1c1917', col: '#e5a93c' },
    { dx: 36, dz: -14, yaw: -0.5, as: 'জি এছ ৰোড', en: 'GS ROAD · GUWAHATI', bg: '#141e26', col: '#d4a238' },
    { dx: 22, dz: 32, yaw: Math.PI, as: 'চাহ আৰু মমো', en: 'CHAI & MOMO CORNER', bg: '#261810', col: '#f5b841' },
    { dx: -34, dz: 34, yaw: 0.9, as: 'পাণবজাৰ', en: 'PAN BAZAR · LAHE LAHE', bg: '#1a201c', col: '#d9a441' },
    { dx: 52, dz: 24, yaw: -1.1, as: 'অসম চাহ', en: 'ASSAM TEA · EST. 1823', bg: '#12241c', col: '#7fd1ae' },
  ];

  // 1. Grounded Assamese/English commercial signs
  const poleMat = mT(new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.65, roughness: 0.35 }));
  signConfigs.forEach((cfg) => {
    const x = sp.x + cfg.dx;
    const z = sp.z + cfg.dz;
    const y = graph.sampleRideHeight(x, z, 1).y;
    const holder = new THREE.Group();
    holder.position.set(x, y, z);
    holder.rotation.y = cfg.yaw;
    const tex = tT(makeNeonAssameseSign(cfg.as, cfg.en, cfg.bg, cfg.col));
    const signMat = mT(
      new THREE.MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: 0xffffff,
        emissiveIntensity: 0.75,
        roughness: 0.38,
        side: THREE.DoubleSide,
      }),
    );
    neonMats.push(signMat);
    const board = new THREE.Mesh(gT(new THREE.PlaneGeometry(7.0, 1.85)), signMat);
    board.position.y = 6.8;
    const p1 = new THREE.Mesh(gT(new THREE.CylinderGeometry(0.11, 0.14, 6.8, 6)), poleMat);
    p1.position.set(-3.0, 3.4, 0);
    const p2 = p1.clone();
    p2.position.x = 3.0;
    holder.add(board, p1, p2);
    group.add(holder);
  });

  // 2. Colorful strung fairy lights (sandbox mode only)
  const bulbColors = [0xf472b6, 0xfbbf24, 0x22d3ee, 0x4ade80, 0xfb7185, 0xa78bfa];
  const bulbGeo = gT(new THREE.SphereGeometry(0.14, 6, 6));
  const fairyPairs: Array<[number, number, number, number]> = [
    [-22, -10, 22, -10],
    [-24, 14, 24, 14],
    [-18, 36, 18, 36],
    [12, -32, 46, -18],
  ];
  fairyPairs.forEach(([x1, z1, x2, z2], sIdx) => {
    const wx1 = sp.x + x1;
    const wz1 = sp.z + z1;
    const wx2 = sp.x + x2;
    const wz2 = sp.z + z2;
    const yBase = Math.max(graph.sampleRideHeight(wx1, wz1, 1).y, graph.sampleRideHeight(wx2, wz2, 1).y) + 7.2;
    const count = 12;
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      const sag = Math.sin(t * Math.PI) * 1.15;
      const col = bulbColors[(i + sIdx * 2) % bulbColors.length];
      const mat = mT(new THREE.MeshBasicMaterial({ color: col }));
      fairyBulbs.push(mat);
      const b = new THREE.Mesh(bulbGeo, mat);
      b.position.set(wx1 + (wx2 - wx1) * t, yBase - sag, wz1 + (wz2 - wz1) * t);
      sandboxGroup.add(b);
    }
  });

  // 3. Optional neon stunt ramps & glowing boost pads (sandbox mode only)
  const rampCoords = [
    { x: sp.x + 28, z: sp.z - 6, yaw: 0 },
    { x: sp.x - 28, z: sp.z + 8, yaw: Math.PI },
    { x: -120, z: -745, yaw: Math.PI / 2 },
  ];
  const rampBodyMat = mT(new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.45, roughness: 0.45 }));
  const rampNeonMat = mT(
    new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 1.9 }),
  );
  neonMats.push(rampNeonMat);
  rampCoords.forEach((rc) => {
    const y = graph.sampleRideHeight(rc.x, rc.z, 1).y;
    const rg = new THREE.Group();
    rg.position.set(rc.x, y, rc.z);
    rg.rotation.y = rc.yaw;
    const w = 4.6;
    const len = 8.4;
    const h = 2.6;
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(len, 0);
    shape.lineTo(len, h);
    shape.closePath();
    const wedgeGeo = gT(new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false }));
    wedgeGeo.rotateY(Math.PI / 2);
    wedgeGeo.translate(-w / 2, 0, -len / 2);
    const wedge = new THREE.Mesh(wedgeGeo, rampBodyMat);
    const trimL = new THREE.Mesh(gT(new THREE.BoxGeometry(0.18, 0.22, len)), rampNeonMat);
    trimL.position.set(-w / 2, h * 0.45, 0);
    trimL.rotation.x = -Math.atan2(h, len);
    const trimR = trimL.clone();
    trimR.position.x = w / 2;
    rg.add(wedge, trimL, trimR);
    sandboxGroup.add(rg);
    ramps.push({ x: rc.x, y, z: rc.z, yaw: rc.yaw, length: len, width: w, height: h });
  });

  const padGeo = gT(new THREE.PlaneGeometry(3.8, 7.2));
  padGeo.rotateX(-Math.PI / 2);
  const padMat = mT(
    new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    }),
  );
  const padCoords = [
    { x: sp.x + 10, z: sp.z - 22, dirX: 0, dirZ: -1 },
    { x: sp.x - 10, z: sp.z + 26, dirX: 0, dirZ: 1 },
    { x: sp.x + 28, z: sp.z + 12, dirX: 0, dirZ: -1 },
  ];
  padCoords.forEach((pc) => {
    const y = graph.sampleRideHeight(pc.x, pc.z, 1).y;
    const m = new THREE.Mesh(padGeo, padMat);
    m.position.set(pc.x, y + 0.08, pc.z);
    sandboxGroup.add(m);
    boostPads.push({ x: pc.x, y, z: pc.z, radius: 3.4, dirX: pc.dirX, dirZ: pc.dirZ });
  });

  // 4. Rare Suped-Up Turbo Auto-Rickshaws (sandbox mode only)
  const turboSpots = [
    { x: sp.x + 18, z: sp.z + 6, yaw: 0.4 },
    { x: sp.x - 24, z: sp.z - 18, yaw: -0.9 },
  ];
  turboSpots.forEach((ts) => {
    const y = graph.sampleRideHeight(ts.x, ts.z, 1).y;
    const auto = new THREE.Group();
    auto.position.set(ts.x, y, ts.z);
    auto.rotation.y = ts.yaw;
    const body = new THREE.Mesh(
      gT(new THREE.BoxGeometry(1.42, 0.95, 2.55)),
      mT(new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.55, roughness: 0.25 })),
    );
    body.position.y = 0.72;
    const canopy = new THREE.Mesh(
      gT(new THREE.BoxGeometry(1.36, 0.65, 1.95)),
      mT(new THREE.MeshStandardMaterial({ color: 0xec4899, metalness: 0.45, roughness: 0.3 })),
    );
    canopy.position.set(0, 1.48, -0.15);
    const spoiler = new THREE.Mesh(
      gT(new THREE.BoxGeometry(1.65, 0.09, 0.36)),
      mT(new THREE.MeshStandardMaterial({ color: 0x06b6d4, emissive: 0x06b6d4, emissiveIntensity: 1.5 })),
    );
    spoiler.position.set(0, 1.95, -1.25);
    const underglow = new THREE.PointLight(0x22d3ee, 2.4, 6.5);
    underglow.position.set(0, 0.35, 0);
    auto.add(body, canopy, spoiler, underglow);
    sandboxGroup.add(auto);
    turboAutos.push({ x: ts.x, y, z: ts.z, yaw: ts.yaw, mesh: auto, claimed: false });
  });

  // Rainbow nitro & drift smoke trail particles
  const pGeo = gT(new THREE.SphereGeometry(0.24, 6, 6));
  const rainbow = [0xf43f5e, 0xf97316, 0xfacc15, 0x4ade80, 0x38bdf8, 0xa855f7];

  const spawnNitroFlame = (x: number, y: number, z: number, yaw: number) => {
    if (trails.length > 85) return;
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const col = rainbow[Math.floor(Math.random() * rainbow.length)];
    const mat = new THREE.MeshBasicMaterial({
      color: col,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    const m = new THREE.Mesh(pGeo, mat);
    m.position.set(x - fx * 2.1 + (Math.random() - 0.5) * 0.4, y + 0.42, z - fz * 2.1 + (Math.random() - 0.5) * 0.4);
    group.add(m);
    trails.push({
      mesh: m,
      vx: -fx * (3 + Math.random() * 2.5),
      vy: 0.4 + Math.random() * 0.7,
      vz: -fz * (3 + Math.random() * 2.5),
      life: 0.32,
      maxLife: 0.32,
      scale0: 0.95 + Math.random() * 0.65,
    });
  };

  const spawnDriftSmoke = (x: number, y: number, z: number, yaw: number, vibrant = false) => {
    if (trails.length > 85) return;
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const col = vibrant ? rainbow[Math.floor(Math.random() * rainbow.length)] : 0xe2e8f0;
    const mat = new THREE.MeshBasicMaterial({
      color: col,
      transparent: true,
      opacity: vibrant ? 0.72 : 0.48,
      depthWrite: false,
    });
    const m = new THREE.Mesh(pGeo, mat);
    m.position.set(x - fx * 1.4 + (Math.random() - 0.5) * 0.95, y + 0.24, z - fz * 1.4 + (Math.random() - 0.5) * 0.95);
    group.add(m);
    trails.push({
      mesh: m,
      vx: (Math.random() - 0.5) * 1.2,
      vy: 0.9 + Math.random() * 0.8,
      vz: (Math.random() - 0.5) * 1.2,
      life: 0.65,
      maxLife: 0.65,
      scale0: 1.15,
    });
  };

  const sampleRampHeight = (x: number, z: number): number | null => {
    if (!sandboxGroup.visible) return null;
    for (const r of ramps) {
      const dx = x - r.x;
      const dz = z - r.z;
      const c = Math.cos(-r.yaw);
      const s = Math.sin(-r.yaw);
      const lx = dx * c - dz * s;
      const lz = dx * s + dz * c;
      if (Math.abs(lx) <= r.width * 0.52 && Math.abs(lz) <= r.length * 0.5) {
        const t = Math.max(0, Math.min(1, (lz + r.length * 0.5) / r.length));
        return r.y + t * r.height;
      }
    }
    return null;
  };

  const checkBoostPad = (x: number, z: number): BoostPad | null => {
    if (!sandboxGroup.visible) return null;
    for (const bp of boostPads) {
      if (Math.hypot(x - bp.x, z - bp.z) <= bp.radius) return bp;
    }
    return null;
  };

  const claimNearestTurboAuto = (x: number, z: number, maxDist = 6.2): TurboAutoSpot | null => {
    if (!sandboxGroup.visible) return null;
    for (const t of turboAutos) {
      if (t.claimed) continue;
      if (Math.hypot(x - t.x, z - t.z) <= maxDist) {
        t.claimed = true;
        t.mesh.visible = false;
        return t;
      }
    }
    return null;
  };

  const setSandboxVisible = (visible: boolean) => {
    sandboxGroup.visible = visible;
  };

  const update = (dt: number, simTime: number, timeOfDay: number) => {
    const duskBoost = timeOfDay >= 17 || timeOfDay < 6.2 ? 1.85 : 0.9;
    for (let i = 0; i < neonMats.length; i++) {
      neonMats[i].emissiveIntensity = duskBoost + Math.sin(simTime * 3.1 + i * 1.4) * 0.25;
    }
    for (let i = 0; i < fairyBulbs.length; i++) {
      const twinkle = 0.72 + Math.sin(simTime * 4.2 + i * 0.9) * 0.28;
      fairyBulbs[i].color.multiplyScalar(1);
      if (twinkle < 0.55) fairyBulbs[i].color.offsetHSL(0, 0, 0);
    }
    padMat.opacity = 0.55 + Math.sin(simTime * 6.0) * 0.25;

    for (let i = trails.length - 1; i >= 0; i--) {
      const p = trails[i];
      p.life -= dt;
      const frac = 1 - Math.max(0, p.life / p.maxLife);
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.scale.setScalar(p.scale0 * (1 + frac * 1.8));
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - frac) * 0.8;
      if (p.life <= 0) {
        group.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        trails.splice(i, 1);
      }
    }
  };

  const dispose = () => {
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
    texs.forEach((t) => t.dispose());
  };

  return {
    group,
    stats: {
      neonSigns: signConfigs.length,
      fairyStrings: fairyPairs.length,
      ramps: ramps.length,
      boostPads: boostPads.length,
      turboAutos: turboAutos.length,
    },
    boostPads,
    ramps,
    turboAutos,
    spawnNitroFlame,
    spawnDriftSmoke,
    sampleRampHeight,
    checkBoostPad,
    claimNearestTurboAuto,
    setSandboxVisible,
    update,
    dispose,
  };
}
