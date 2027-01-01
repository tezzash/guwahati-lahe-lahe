/**
 * Seamless No-Loading-Screen Enterable Interiors & Interactive Street Spots across Guwahati:
 *  - 4 open-door walk-in interiors (no fade/reload):
 *      1. Neon-lit 24x7 Convenience Store (Kachari Mart) — snacks (+HP) & light armor
 *      2. Street-Side Tea & Momo Cafe (Lahe Chai & Momo) — hot momos & chai (+HP)
 *      3. Police Station Lobby (Pan Bazar Thana) — tactical armor vest / clear wanted stars
 *      4. Custom Car Garage (Brahmaputra Customs) — full repair, refuel & paint
 *  - Warm localized point lights, open glass entryways, interactive counters & breakable glass bottles / wooden crates
 *  - Street interactive spots: ATMs, benches (sit & pass time +2h), and climbable rooftop ladders / fire escapes
 */
import * as THREE from 'three';
import type { PanBazarRoadGraph } from './panBazarGraph';

export type SeamlessActionKind =
  | 'buy_snack'
  | 'buy_momo'
  | 'buy_armor'
  | 'clear_wanted'
  | 'garage_repair'
  | 'atm_withdraw'
  | 'bench_rest'
  | 'ladder_up'
  | 'ladder_down';

export interface SeamlessPromptInfo {
  id: string;
  kind: SeamlessActionKind;
  label: string;
  sub: string;
  costInr?: number;
  targetX?: number;
  targetY?: number;
  targetZ?: number;
}

interface BreakableInteriorProp {
  mesh: THREE.Mesh;
  kind: 'bottle' | 'crate';
  x: number;
  y: number;
  z: number;
  alive: boolean;
}

interface DebrisChunk {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  floorY: number;
}

interface InteractivePoint {
  id: string;
  kind: SeamlessActionKind;
  x: number;
  y: number;
  z: number;
  radius: number;
  label: string;
  sub: string;
  costInr?: number;
  targetX?: number;
  targetY?: number;
  targetZ?: number;
}

export interface SeamlessInteriorsSystem {
  group: THREE.Group;
  stats: {
    interiors: number;
    breakables: number;
    atms: number;
    benches: number;
    ladders: number;
  };
  rooftopZones: Array<{ x: number; z: number; halfW: number; halfD: number; y: number }>;
  getNearestPrompt: (x: number, y: number, z: number) => SeamlessPromptInfo | null;
  damageBreakablesAt: (x: number, y: number, z: number, radius: number, onShatter: (kind: 'bottle' | 'crate') => void) => number;
  rayHitBreakable: (origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number, onShatter: (kind: 'bottle' | 'crate') => void) => THREE.Vector3 | null;
  update: (dt: number, simTime: number) => void;
  dispose: () => void;
}

function makeNeonSign(text: string, sub: string, bg: string, border: string, fg: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = border;
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, c.width - 12, c.height - 12);
    ctx.fillStyle = fg;
    ctx.font = 'bold 38px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(text, c.width / 2, 58);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(sub, c.width / 2, 98);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSeamlessInteriors(graph: PanBazarRoadGraph): SeamlessInteriorsSystem {
  const group = new THREE.Group();
  group.name = 'guwahati_seamless_interiors';

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];
  const gT = <T extends THREE.BufferGeometry>(g: T): T => (geos.push(g), g);
  const mT = <T extends THREE.Material>(m: T): T => (mats.push(m), m);
  const tT = <T extends THREE.Texture>(t: T): T => (texs.push(t), t);

  const breakables: BreakableInteriorProp[] = [];
  const debris: DebrisChunk[] = [];
  const interactives: InteractivePoint[] = [];
  const rooftopZones: Array<{ x: number; z: number; halfW: number; halfD: number; y: number }> = [];
  const pulseLights: THREE.PointLight[] = [];

  const glassMat = mT(
    new THREE.MeshStandardMaterial({
      color: 0xa7f3d0,
      transparent: true,
      opacity: 0.24,
      metalness: 0.65,
      roughness: 0.12,
      side: THREE.DoubleSide,
    }),
  );
  const bottleMat = mT(
    new THREE.MeshStandardMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.78,
      metalness: 0.35,
      roughness: 0.15,
    }),
  );
  const crateMat = mT(new THREE.MeshStandardMaterial({ color: 0x92623a, roughness: 0.88 }));
  const shardGeo = gT(new THREE.BoxGeometry(0.14, 0.14, 0.08));
  const woodShardGeo = gT(new THREE.BoxGeometry(0.26, 0.1, 0.12));
  const bottleGeo = gT(new THREE.CylinderGeometry(0.06, 0.08, 0.38, 7));
  const crateGeo = gT(new THREE.BoxGeometry(0.75, 0.72, 0.75));
  const steelMat = mT(new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.65, roughness: 0.38 }));

  // Helper: pick an open shoulder point near the road network
  const sp = graph.spawn;
  const pickSite = (dx: number, dz: number): { x: number; y: number; z: number } => {
    const x = sp.x + dx;
    const z = sp.z + dz;
    const s = graph.sampleRideHeight(x, z, 1);
    return { x, y: s.onRoad ? s.y : 0, z };
  };

  const addBreakableBottle = (x: number, y: number, z: number) => {
    const m = new THREE.Mesh(bottleGeo, bottleMat);
    m.position.set(x, y + 0.19, z);
    group.add(m);
    breakables.push({ mesh: m, kind: 'bottle', x, y: y + 0.19, z, alive: true });
  };
  const addBreakableCrate = (x: number, y: number, z: number) => {
    const m = new THREE.Mesh(crateGeo, crateMat);
    m.position.set(x, y + 0.36, z);
    group.add(m);
    breakables.push({ mesh: m, kind: 'crate', x, y: y + 0.36, z, alive: true });
  };

  // Build open-door walk-in building shell with localized warm point light & breakables
  const buildOpenInterior = (opts: {
    id: string;
    x: number;
    y: number;
    z: number;
    yaw: number;
    w: number;
    d: number;
    h: number;
    wallHex: number;
    floorHex: number;
    signTitle: string;
    signSub: string;
    signBg: string;
    signAccent: string;
    lightHex: number;
    action: SeamlessActionKind;
    promptLabel: string;
    promptSub: string;
    costInr: number;
    isGarage?: boolean;
  }) => {
    const room = new THREE.Group();
    room.position.set(opts.x, opts.y, opts.z);
    room.rotation.y = opts.yaw;
    group.add(room);

    const wallMat = mT(new THREE.MeshStandardMaterial({ color: opts.wallHex, roughness: 0.72 }));
    const floorMat = mT(new THREE.MeshStandardMaterial({ color: opts.floorHex, roughness: 0.45, metalness: 0.12 }));

    // Floor slab + ceiling slab
    const floor = new THREE.Mesh(gT(new THREE.BoxGeometry(opts.w, 0.16, opts.d)), floorMat);
    floor.position.set(0, 0.04, 0);
    room.add(floor);
    const roof = new THREE.Mesh(gT(new THREE.BoxGeometry(opts.w + 0.8, 0.32, opts.d + 0.8)), wallMat);
    roof.position.set(0, opts.h, 0);
    room.add(roof);

    // Back, left, right walls
    const back = new THREE.Mesh(gT(new THREE.BoxGeometry(opts.w, opts.h, 0.24)), wallMat);
    back.position.set(0, opts.h / 2, -opts.d / 2);
    room.add(back);
    const left = new THREE.Mesh(gT(new THREE.BoxGeometry(0.24, opts.h, opts.d)), wallMat);
    left.position.set(-opts.w / 2, opts.h / 2, 0);
    room.add(left);
    const right = new THREE.Mesh(gT(new THREE.BoxGeometry(0.24, opts.h, opts.d)), wallMat);
    right.position.set(opts.w / 2, opts.h / 2, 0);
    room.add(right);

    // Open glass front sides leaving wide center door gap (no loading screen!)
    const doorGap = opts.isGarage ? 5.6 : 3.2;
    const panelW = Math.max(1.2, (opts.w - doorGap) / 2);
    for (const side of [-1, 1]) {
      const panel = new THREE.Mesh(gT(new THREE.BoxGeometry(panelW, opts.h - 0.5, 0.1)), glassMat);
      panel.position.set(side * (doorGap / 2 + panelW / 2), (opts.h - 0.5) / 2, opts.d / 2);
      room.add(panel);
      // Side doorway neon trim bar
      const frameMat = mT(
        new THREE.MeshStandardMaterial({
          color: opts.signAccent,
          emissive: opts.signAccent,
          emissiveIntensity: 1.8,
        }),
      );
      const post = new THREE.Mesh(gT(new THREE.BoxGeometry(0.14, opts.h - 0.4, 0.14)), frameMat);
      post.position.set(side * (doorGap / 2), (opts.h - 0.4) / 2, opts.d / 2);
      room.add(post);
    }

    // Illuminated storefront signboard
    const signTex = tT(makeNeonSign(opts.signTitle, opts.signSub, opts.signBg, opts.signAccent, opts.signAccent));
    const sign = new THREE.Mesh(
      gT(new THREE.PlaneGeometry(Math.min(opts.w - 0.6, 8.6), 1.9)),
      mT(
        new THREE.MeshStandardMaterial({
          map: signTex,
          emissiveMap: signTex,
          emissive: 0xffffff,
          emissiveIntensity: 1.25,
          roughness: 0.35,
        }),
      ),
    );
    sign.position.set(0, opts.h + 1.05, opts.d / 2 + 0.42);
    room.add(sign);

    // Localized warm interior point light
    const pl = new THREE.PointLight(opts.lightHex, 5.2, opts.w * 2.2, 1.45);
    pl.position.set(0, opts.h - 0.65, 0.2);
    room.add(pl);
    pulseLights.push(pl);

    // Interactive counter / desk inside
    const counter = new THREE.Mesh(
      gT(new THREE.BoxGeometry(opts.w * 0.48, 1.05, 0.9)),
      mT(new THREE.MeshStandardMaterial({ color: opts.isGarage ? 0x3f3f46 : 0x451a03, roughness: 0.55 })),
    );
    counter.position.set(0, 0.55, -opts.d / 2 + 1.9);
    room.add(counter);

    const glowStrip = new THREE.Mesh(
      gT(new THREE.BoxGeometry(opts.w * 0.46, 0.08, 0.95)),
      mT(
        new THREE.MeshStandardMaterial({
          color: opts.signAccent,
          emissive: opts.signAccent,
          emissiveIntensity: 1.6,
        }),
      ),
    );
    glowStrip.position.set(0, 1.08, -opts.d / 2 + 1.9);
    room.add(glowStrip);

    // Register world-space interactive counter coordinate
    const cWorld = new THREE.Vector3(0, 0.4, -opts.d / 2 + 3.0).applyAxisAngle(new THREE.Vector3(0, 1, 0), opts.yaw);
    interactives.push({
      id: `${opts.id}_counter`,
      kind: opts.action,
      x: opts.x + cWorld.x,
      y: opts.y,
      z: opts.z + cWorld.z,
      radius: opts.isGarage ? 4.4 : 2.8,
      label: opts.promptLabel,
      sub: opts.promptSub,
      costInr: opts.costInr,
    });

    // Place breakable glass bottles on counter & wooden crates in corner
    const cosY = Math.cos(opts.yaw);
    const sinY = Math.sin(opts.yaw);
    const toWorld = (lx: number, ly: number, lz: number) => ({
      x: opts.x + lx * cosY + lz * sinY,
      y: opts.y + ly,
      z: opts.z - lx * sinY + lz * cosY,
    });
    for (let b = -2; b <= 2; b++) {
      const bw = toWorld(b * 0.48, 1.08, -opts.d / 2 + 1.9);
      addBreakableBottle(bw.x, bw.y, bw.z);
    }
    const cr1 = toWorld(-opts.w / 2 + 1.15, 0.08, -opts.d / 2 + 1.2);
    const cr2 = toWorld(-opts.w / 2 + 1.15, 0.82, -opts.d / 2 + 1.2);
    const cr3 = toWorld(opts.w / 2 - 1.15, 0.08, -opts.d / 2 + 1.2);
    addBreakableCrate(cr1.x, cr1.y, cr1.z);
    addBreakableCrate(cr2.x, cr2.y, cr2.z);
    addBreakableCrate(cr3.x, cr3.y, cr3.z);

    // Rooftop ladder & sniper vantage terrace bolted to every interior!
    const roofY = opts.y + opts.h + 0.16;
    const ladX = opts.w / 2 + 0.25;
    const ladZ = -0.8;
    const ladderMat = mT(new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.72, roughness: 0.35 }));
    for (const s of [-0.28, 0.28]) {
      const rail = new THREE.Mesh(gT(new THREE.BoxGeometry(0.06, opts.h + 1.1, 0.06)), ladderMat);
      rail.position.set(ladX, (opts.h + 1.1) / 2, ladZ + s);
      room.add(rail);
    }
    for (let ry = 0.45; ry <= opts.h + 0.5; ry += 0.45) {
      const rung = new THREE.Mesh(gT(new THREE.BoxGeometry(0.05, 0.05, 0.56)), ladderMat);
      rung.position.set(ladX, ry, ladZ);
      room.add(rung);
    }
    // Parapet cover on rooftop vantage
    const parapet = new THREE.Mesh(gT(new THREE.BoxGeometry(opts.w, 0.75, 0.24)), wallMat);
    parapet.position.set(0, opts.h + 0.52, opts.d / 2 - 0.12);
    room.add(parapet);

    rooftopZones.push({
      x: opts.x,
      z: opts.z,
      halfW: opts.w / 2 + 0.3,
      halfD: opts.d / 2 + 0.3,
      y: roofY,
    });
    const baseLadder = toWorld(ladX + 0.8, 0, ladZ);
    const topLadder = toWorld(opts.w / 2 - 1.1, 0, ladZ);
    interactives.push({
      id: `${opts.id}_ladder_up`,
      kind: 'ladder_up',
      x: baseLadder.x,
      y: opts.y,
      z: baseLadder.z,
      radius: 2.3,
      label: 'Climb Fire Escape',
      sub: 'Sniper rooftop vantage',
      targetX: topLadder.x,
      targetY: roofY,
      targetZ: topLadder.z,
    });
    interactives.push({
      id: `${opts.id}_ladder_down`,
      kind: 'ladder_down',
      x: topLadder.x,
      y: roofY,
      z: topLadder.z,
      radius: 2.3,
      label: 'Climb Down Ladder',
      sub: 'Return to street level',
      targetX: baseLadder.x,
      targetY: opts.y,
      targetZ: baseLadder.z,
    });
  };

  // 1. Neon-lit 24x7 Convenience Store
  const s1 = pickSite(42, 18);
  buildOpenInterior({
    id: 'kachari_mart',
    x: s1.x,
    y: s1.y,
    z: s1.z,
    yaw: -Math.PI / 2,
    w: 9.2,
    d: 8.0,
    h: 4.1,
    wallHex: 0x1e293b,
    floorHex: 0x334155,
    signTitle: 'KACHARI MART 24x7',
    signSub: 'Snacks · Drinks · Medkits',
    signBg: '#0b1220',
    signAccent: '#22d3ee',
    lightHex: 0xfff3d4,
    action: 'buy_snack',
    promptLabel: 'Buy Health Snack Pack',
    promptSub: 'Restore +55 HP at counter',
    costInr: 40,
  });

  // 2. Street-Side Tea & Momo Cafe
  const s2 = pickSite(-42, 24);
  buildOpenInterior({
    id: 'momo_cafe',
    x: s2.x,
    y: s2.y,
    z: s2.z,
    yaw: Math.PI / 2,
    w: 8.6,
    d: 7.4,
    h: 3.9,
    wallHex: 0x432818,
    floorHex: 0x5c3d2e,
    signTitle: 'LAHE CHAI & MOMO',
    signSub: 'Hot Momos · Assam Tea',
    signBg: '#2b1206',
    signAccent: '#f59e0b',
    lightHex: 0xffd180,
    action: 'buy_momo',
    promptLabel: 'Order Hot Momo & Chai',
    promptSub: 'Restore +75 HP instantly',
    costInr: 35,
  });

  // 3. Guwahati Police Station Lobby (Panbazar Thana)
  const s3 = pickSite(28, -54);
  buildOpenInterior({
    id: 'panbazar_thana',
    x: s3.x,
    y: s3.y,
    z: s3.z,
    yaw: 0,
    w: 10.2,
    d: 8.4,
    h: 4.4,
    wallHex: 0x1e3a5f,
    floorHex: 0x475569,
    signTitle: 'PANBAZAR THANA',
    signSub: 'Assam Police Lobby · Tactical Desk',
    signBg: '#0f172a',
    signAccent: '#38bdf8',
    lightHex: 0xe0f2fe,
    action: 'buy_armor',
    promptLabel: 'Buy Tactical Armor / Clear Heat',
    promptSub: 'Full +100 Armor & drop Wanted Level',
    costInr: 120,
  });

  // 4. Custom Car Garage (Brahmaputra Customs)
  const s4 = pickSite(-44, -44);
  buildOpenInterior({
    id: 'custom_garage',
    x: s4.x,
    y: s4.y,
    z: s4.z,
    yaw: Math.PI / 4,
    w: 11.4,
    d: 9.8,
    h: 4.9,
    wallHex: 0x27272a,
    floorHex: 0x3f3f46,
    signTitle: 'BRAHMAPUTRA CUSTOMS',
    signSub: 'Repair · Refuel · Bodywork',
    signBg: '#18181b',
    signAccent: '#f97316',
    lightHex: 0xffedd5,
    action: 'garage_repair',
    promptLabel: 'Full Repair & Refuel',
    promptSub: 'Fix dents, glass & top up tank',
    costInr: 80,
    isGarage: true,
  });

  // Interactive Street ATMs
  const atmOffsets = [
    [16, 12],
    [-20, 14],
    [18, -28],
    [-16, -26],
  ];
  const atmBodyMat = mT(new THREE.MeshStandardMaterial({ color: 0x1d4ed8, metalness: 0.4, roughness: 0.4 }));
  const atmScreenMat = mT(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.8,
    }),
  );
  atmOffsets.forEach(([dx, dz], idx) => {
    const p = pickSite(dx, dz);
    const atm = new THREE.Group();
    atm.position.set(p.x, p.y, p.z);
    const body = new THREE.Mesh(gT(new THREE.BoxGeometry(0.95, 1.9, 0.72)), atmBodyMat);
    body.position.y = 0.95;
    const screen = new THREE.Mesh(gT(new THREE.BoxGeometry(0.68, 0.5, 0.06)), atmScreenMat);
    screen.position.set(0, 1.32, 0.36);
    atm.add(body, screen);
    group.add(atm);
    interactives.push({
      id: `atm_${idx}`,
      kind: 'atm_withdraw',
      x: p.x,
      y: p.y,
      z: p.z,
      radius: 2.5,
      label: 'Use ATM Kiosk',
      sub: 'Withdraw ₹250 instant cash',
    });
  });

  // Interactive Street Benches (sit & pass time +2h!)
  const benchOffsets = [
    [12, 22],
    [-14, 28],
    [24, -18],
    [-22, -14],
  ];
  const benchWood = mT(new THREE.MeshStandardMaterial({ color: 0x7c4a24, roughness: 0.82 }));
  benchOffsets.forEach(([dx, dz], idx) => {
    const p = pickSite(dx, dz);
    const bench = new THREE.Group();
    bench.position.set(p.x, p.y, p.z);
    const seat = new THREE.Mesh(gT(new THREE.BoxGeometry(1.9, 0.1, 0.58)), benchWood);
    seat.position.y = 0.48;
    const back = new THREE.Mesh(gT(new THREE.BoxGeometry(1.9, 0.46, 0.1)), benchWood);
    back.position.set(0, 0.74, -0.26);
    for (const sx of [-0.75, 0.75]) {
      const leg = new THREE.Mesh(gT(new THREE.BoxGeometry(0.1, 0.48, 0.5)), steelMat);
      leg.position.set(sx, 0.24, 0);
      bench.add(leg);
    }
    bench.add(seat, back);
    group.add(bench);
    interactives.push({
      id: `bench_${idx}`,
      kind: 'bench_rest',
      x: p.x,
      y: p.y,
      z: p.z,
      radius: 2.4,
      label: 'Sit & Pass Time',
      sub: 'Advance Guwahati clock +2 hrs',
    });
  });

  const shatterProp = (bp: BreakableInteriorProp, onShatter: (kind: 'bottle' | 'crate') => void) => {
    bp.alive = false;
    bp.mesh.visible = false;
    onShatter(bp.kind);
    const count = bp.kind === 'bottle' ? 6 : 8;
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(
        bp.kind === 'bottle' ? shardGeo : woodShardGeo,
        bp.kind === 'bottle' ? bottleMat : crateMat,
      );
      m.position.set(bp.x, bp.y + 0.1, bp.z);
      group.add(m);
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.0 + Math.random() * 3.2;
      debris.push({
        mesh: m,
        vx: Math.cos(ang) * spd,
        vy: 2.4 + Math.random() * 2.8,
        vz: Math.sin(ang) * spd,
        life: 2.4,
        floorY: bp.kind === 'bottle' ? bp.y - 0.15 : bp.y - 0.34,
      });
    }
  };

  const damageBreakablesAt = (
    x: number,
    y: number,
    z: number,
    radius: number,
    onShatter: (kind: 'bottle' | 'crate') => void,
  ): number => {
    let broken = 0;
    for (const bp of breakables) {
      if (!bp.alive) continue;
      if (Math.hypot(bp.x - x, bp.z - z) <= radius && Math.abs(bp.y - y) <= 2.4) {
        shatterProp(bp, onShatter);
        broken++;
      }
    }
    return broken;
  };

  const rayHitBreakable = (
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    maxDist: number,
    onShatter: (kind: 'bottle' | 'crate') => void,
  ): THREE.Vector3 | null => {
    let bestT = maxDist;
    let hitProp: BreakableInteriorProp | null = null;
    for (const bp of breakables) {
      if (!bp.alive) continue;
      const ox = bp.x - origin.x;
      const oy = bp.y - origin.y;
      const oz = bp.z - origin.z;
      const proj = ox * dir.x + oy * dir.y + oz * dir.z;
      if (proj < 0 || proj > bestT) continue;
      const px = ox - dir.x * proj;
      const py = oy - dir.y * proj;
      const pz = oz - dir.z * proj;
      const rad = bp.kind === 'bottle' ? 0.32 : 0.62;
      if (px * px + py * py + pz * pz <= rad * rad) {
        bestT = proj;
        hitProp = bp;
      }
    }
    if (!hitProp) return null;
    shatterProp(hitProp, onShatter);
    return new THREE.Vector3(hitProp.x, hitProp.y, hitProp.z);
  };

  const getNearestPrompt = (x: number, y: number, z: number): SeamlessPromptInfo | null => {
    let best: InteractivePoint | null = null;
    let bestD = Infinity;
    for (const it of interactives) {
      const d = Math.hypot(it.x - x, it.z - z);
      if (d <= it.radius && Math.abs(it.y - y) < 2.2 && d < bestD) {
        best = it;
        bestD = d;
      }
    }
    if (!best) return null;
    return {
      id: best.id,
      kind: best.kind,
      label: best.label,
      sub: best.sub,
      costInr: best.costInr,
      targetX: best.targetX,
      targetY: best.targetY,
      targetZ: best.targetZ,
    };
  };

  const update = (dt: number, simTime: number) => {
    for (let i = 0; i < pulseLights.length; i++) {
      pulseLights[i].intensity = 4.9 + Math.sin(simTime * 2.2 + i * 1.4) * 0.45;
    }
    for (let i = debris.length - 1; i >= 0; i--) {
      const d = debris[i];
      d.life -= dt;
      d.vy -= 14.5 * dt;
      d.mesh.position.x += d.vx * dt;
      d.mesh.position.y += d.vy * dt;
      d.mesh.position.z += d.vz * dt;
      d.mesh.rotation.x += dt * 7;
      d.mesh.rotation.z += dt * 5;
      if (d.mesh.position.y <= d.floorY + 0.05) {
        d.mesh.position.y = d.floorY + 0.05;
        d.vy = -d.vy * 0.35;
        d.vx *= 0.65;
        d.vz *= 0.65;
      }
      if (d.life <= 0) {
        group.remove(d.mesh);
        debris.splice(i, 1);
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
      interiors: 4,
      breakables: breakables.length,
      atms: atmOffsets.length,
      benches: benchOffsets.length,
      ladders: 4,
    },
    rooftopZones,
    getNearestPrompt,
    damageBreakablesAt,
    rayHitBreakable,
    update,
    dispose,
  };
}
