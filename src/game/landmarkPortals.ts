/**
 * GTA-style Portal Gates & Self-Contained Interior Landmark Scenes for Guwahati: Lahe Lahe.
 *
 * Instead of squeezing massive landmarks (Nilachal Hill / Kamakhya Temple, Railway Station,
 * Cotton University Heritage Quad, Digholi Pukhuri Ghat) directly onto the Pan Bazar road grid,
 * each landmark is accessed via a roadside Portal Gate marker ring on the real Pan Bazar map.
 * Pressing E near a gate smoothly fades to black and loads the dedicated landmark scene directly.
 */

import * as THREE from 'three';
import { projectGpsToWorld } from './projection';
import type { PanBazarRoadGraph } from './panBazarGraph';
import type { StaticObbCollider } from './physics';
import type { LandmarkId } from './types';

export interface LandmarkPortalDef {
  id: LandmarkId;
  name: string;
  gateLabel: string;
  subtitle: string;
  accentHex: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface ExteriorPortalRig {
  def: LandmarkPortalDef;
  group: THREE.Group;
  ring: THREE.Mesh;
  beam: THREE.Mesh;
}

export interface LandmarkInteriorBuild {
  id: LandmarkId;
  group: THREE.Group;
  groundY: number;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  spawn: { x: number; y: number; z: number; yaw: number };
  exitGate: { x: number; z: number; radius: number };
  exitRing: THREE.Mesh;
  exitBeam: THREE.Mesh;
  colliders: StaticObbCollider[];
  bgHex: number;
  fogHex: number;
  fogDensity: number;
  zones?: Array<{ id: string; label: string; subtitle: string; x: number; z: number; radius: number }>;
  subPortals?: Array<{ id: LandmarkId; label: string; subtitle: string; x: number; z: number; radius: number }>;
  interactiveGates?: Array<{
    id: string;
    labelOpen: string;
    labelClose: string;
    x: number;
    z: number;
    radius: number;
    isOpen: boolean;
    toggle: () => boolean;
    getColliders: () => StaticObbCollider[];
  }>;
  plaques?: Array<{
    id: string;
    title: string;
    year: string;
    body: string;
    x: number;
    z: number;
    radius: number;
  }>;
  tributeSpot?: {
    x: number;
    z: number;
    radius: number;
    onTribute: () => void;
  };
  checkpoints?: Array<{
    id: string;
    label: string;
    x: number;
    z: number;
    radius: number;
    group: THREE.Group;
    ring: THREE.Mesh;
  }>;
  wildlifeSpecies?: Array<{
    id: string;
    label: string;
    x: number;
    z: number;
    radius: number;
  }>;
  update: (simTime: number) => void;
  dispose: () => void;
}

function makeSignTexture(title: string, sub: string, bg: string, border: string, textColor = '#fff7e6'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = border;
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 492, 140);
  ctx.fillStyle = textColor;
  ctx.font = 'bold 42px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 66);
  ctx.fillStyle = border;
  ctx.font = '600 24px system-ui, -apple-system, sans-serif';
  ctx.fillText(sub, 256, 114);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCheckerStoneTexture(a: string, b: string, tile = 64): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  for (let y = 0; y < 256; y += tile) {
    for (let x = 0; x < 256; x += tile) {
      ctx.fillStyle = ((x / tile + y / tile) % 2 === 0) ? a : b;
      ctx.fillRect(x, y, tile, tile);
      ctx.strokeStyle = 'rgba(40,34,26,0.16)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, tile, tile);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makePlaqueTexture(title: string, year: string, summary: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 320;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1f2326';
  ctx.fillRect(0, 0, 512, 320);
  ctx.strokeStyle = '#d4a238';
  ctx.lineWidth = 10;
  ctx.strokeRect(12, 12, 488, 296);
  ctx.strokeStyle = 'rgba(212,162,56,0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, 464, 272);
  ctx.fillStyle = '#f2cf7c';
  ctx.font = 'bold 28px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title.toUpperCase(), 256, 72);
  ctx.fillStyle = '#d4a238';
  ctx.font = '600 20px system-ui, -apple-system, sans-serif';
  ctx.fillText(year, 256, 108);
  ctx.fillStyle = '#f0e6d2';
  ctx.font = '20px system-ui, -apple-system, sans-serif';
  const words = summary.split(' ');
  let line = '';
  let y = 158;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (test.length > 36) {
      ctx.fillText(line, 256, y);
      line = w;
      y += 30;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, 256, y);
  ctx.fillStyle = '#d4a238';
  ctx.font = '600 18px system-ui, -apple-system, sans-serif';
  ctx.fillText('[PRESS E TO READ FULL PLAQUE]', 256, 276);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function polyAreaAbs(pts: Array<{ x: number; z: number }>): number {
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    area += a.x * b.z - b.x * a.z;
  }
  return Math.abs(area) * 0.5;
}

function pointInPoly(x: number, z: number, pts: Array<{ x: number; z: number }>): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i].x;
    const zi = pts[i].z;
    const xj = pts[j].x;
    const zj = pts[j].z;
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-12) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

function snapOffRoad(graph: PanBazarRoadGraph, tx: number, tz: number, nameRe: RegExp | null): { x: number; y: number; z: number; yaw: number } {
  let bestD = Infinity;
  let rx = tx;
  let rz = tz;
  let yaw = 0;
  const inAnyWater = (x: number, z: number) =>
    graph.waterPolys.some((wp) => wp.points.length >= 3 && pointInPoly(x, z, wp.points));
  for (const sp of graph.spans) {
    if (sp.walkOnly || sp.isBridge || sp.highway === 'construction' || sp.trimmedPoints.length < 2) continue;
    if (nameRe && !nameRe.test(sp.name)) continue;
    const pts = sp.trimmedPoints;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const mx = (a.x + b.x) * 0.5;
      const mz = (a.z + b.z) * 0.5;
      const d = Math.hypot(mx - tx, mz - tz);
      if (d >= bestD) continue;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz) || 1;
      const nx = -dz / len;
      const nz = dx / len;
      const hw = (a.w + b.w) * 0.25;
      // Pick whichever road shoulder sits off-road, out of water, AND has open sky (never under an elevated flyover!)
      for (const side of [1, -1]) {
        const cx = mx + nx * side * (hw + 0.9);
        const cz = mz + nz * side * (hw + 0.9);
        if (graph.sampleRideHeight(cx, cz, 0).onRoad) continue;
        if (graph.sampleRideHeight(cx, cz, 7.0).onBridge) continue;
        if (inAnyWater(cx, cz)) continue;
        bestD = d;
        rx = cx;
        rz = cz;
        yaw = Math.atan2(-nx * side, -nz * side);
        break;
      }
    }
  }
  return { x: rx, y: 0.04, z: rz, yaw };
}

/** Resolves the 5 real Pan Bazar roadside portal gates anchored to their true Guwahati GPS coordinates. */
export function getPanBazarPortals(graph: PanBazarRoadGraph): LandmarkPortalDef[] {
  // True largest pond by area is Dighalipukhuri Tank (~43,499 m^2 at x:[290..449], z:[-636..-281])
  // (Sorting by vertex count previously picked Jor Pukhuri 400m east by mistake!)
  const sortedWater = [...graph.waterPolys].sort((a, b) => polyAreaAbs(b.points) - polyAreaAbs(a.points));
  let pondNorthX = 360;
  let pondNorthZ = -636;
  let pondSouthX = 340;
  let pondSouthZ = -285;
  if (sortedWater[0] && sortedWater[0].points.length > 0) {
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const p of sortedWater[0].points) {
      if (p.z < minZ) { minZ = p.z; pondNorthX = p.x; pondNorthZ = p.z; }
      if (p.z > maxZ) { maxZ = p.z; pondSouthX = p.x; pondSouthZ = p.z; }
    }
  }

  // Real Guwahati GPS -> world coordinates via projection.ts
  const cottonGps = projectGpsToWorld(26.1869, 91.7478); // Cotton University Main Gate, Pan Bazar
  const stationGps = projectGpsToWorld(26.1818, 91.7512); // Guwahati Railway Station
  const heritageGps = projectGpsToWorld(26.1882, 91.7456); // Mahabahu River Heritage Centre (Old DC Bungalow)
  const museumGps = projectGpsToWorld(26.18533, 91.75190); // Assam State Museum

  const kamakhyaSpot = snapOffRoad(graph, -681, -389, /mahatma gandhi/i);
  const cottonSpot = snapOffRoad(graph, cottonGps.x, cottonGps.z, null);
  const digholiSpot = snapOffRoad(graph, pondNorthX, pondNorthZ, /tayabulla|lamb|bhuban/i);
  const boatSpot = snapOffRoad(graph, pondSouthX, pondSouthZ, /dighalipukhuri/i);
  const stationSpot = snapOffRoad(graph, stationGps.x, stationGps.z, null);
  const heritageSpot = snapOffRoad(graph, heritageGps.x, heritageGps.z, null);
  const museumSpot = snapOffRoad(graph, museumGps.x, museumGps.z, null);

  return [
    {
      id: 'kamakhya_temple',
      name: 'Kamakhya Temple',
      gateLabel: 'Kamakhya Gate',
      subtitle: 'Nilachal Hill · Shakti Peeth Courtyard',
      accentHex: 0xf59e0b,
      x: kamakhyaSpot.x,
      y: kamakhyaSpot.y,
      z: kamakhyaSpot.z,
      yaw: kamakhyaSpot.yaw,
    },
    {
      id: 'cotton_university',
      name: 'Cotton University',
      gateLabel: 'Cotton Heritage Arch',
      subtitle: 'Historic Red-Brick Campus · Pan Bazar',
      accentHex: 0xef6c47,
      x: cottonSpot.x,
      y: cottonSpot.y,
      z: cottonSpot.z,
      yaw: cottonSpot.yaw,
    },
    {
      id: 'digholi_pukhuri',
      name: 'Digholi Pukhuri Park & War Memorial',
      gateLabel: 'War Memorial & Park Gate',
      subtitle: 'North Bank · Tayabulla Road Entrance',
      accentHex: 0x2dd4bf,
      x: digholiSpot.x,
      y: digholiSpot.y,
      z: digholiSpot.z,
      yaw: digholiSpot.yaw,
    },
    {
      id: 'digholi_boating',
      name: 'Dighalipukhuri Boating World',
      gateLabel: 'Boat Ride Ghat',
      subtitle: 'South Bank · Dighalipukhuri Road · Swan & Duck Pedalos',
      accentHex: 0x06b6d4,
      x: boatSpot.x,
      y: boatSpot.y,
      z: boatSpot.z,
      yaw: boatSpot.yaw,
    },
    {
      id: 'guwahati_station',
      name: 'Guwahati Junction',
      gateLabel: 'Railway Station Gate',
      subtitle: 'Platform 1 Concourse & Express Train',
      accentHex: 0x38bdf8,
      x: stationSpot.x,
      y: stationSpot.y,
      z: stationSpot.z,
      yaw: stationSpot.yaw,
    },
    {
      id: 'brahmaputra_ferry',
      name: 'Brahmaputra Ferry Terminal',
      gateLabel: 'Kachari Ferry Ghat',
      subtitle: 'Ticketing Kiosk & Umananda Riverboat World',
      accentHex: 0x22d3ee,
      x: -181,
      y: 0.04,
      z: -741,
      yaw: Math.PI,
    },
    {
      id: 'river_heritage',
      name: 'River Heritage Centre',
      gateLabel: 'Old DC Bungalow Gate',
      subtitle: 'Barphukanar Tila · Colonial Bungalow & Riverfront Cafe',
      accentHex: 0xf472b6,
      x: heritageSpot.x,
      y: heritageSpot.y,
      z: heritageSpot.z,
      yaw: heritageSpot.yaw,
    },
    {
      id: 'assam_museum',
      name: 'Assam State Museum',
      gateLabel: 'Museum & Culture Plaza',
      subtitle: 'Est. 1940 · Sculptures, Galleries & Folk-Dance Park',
      accentHex: 0xfbbf24,
      x: museumSpot.x,
      y: museumSpot.y,
      z: museumSpot.z,
      yaw: museumSpot.yaw,
    },
  ];
}

/** Builds the visible roadside GTA-style entry marker halos & gate signboards in Pan Bazar. */
export function buildExteriorPortalRigs(portals: LandmarkPortalDef[]): {
  group: THREE.Group;
  rigs: ExteriorPortalRig[];
  dispose: () => void;
} {
  const root = new THREE.Group();
  root.name = 'pan_bazar_portal_gates';
  const rigs: ExteriorPortalRig[] = [];
  const textures: THREE.Texture[] = [];

  for (const def of portals) {
    const g = new THREE.Group();
    g.position.set(def.x, def.y, def.z);
    g.rotation.y = def.yaw;

    // Ground GTA entry halo ring (flat on road/shoulder)
    const ringGeo = new THREE.RingGeometry(2.3, 3.1, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: def.accentHex,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.08;
    g.add(ring);

    // Subtle vertical light cylinder
    const beamGeo = new THREE.CylinderGeometry(2.35, 2.35, 16, 20, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
      color: def.accentHex,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.y = 8;
    g.add(beam);

    // Roadside arched gate sign offset strictly BEHIND the halo (off the driving lane!)
    const signTex = makeSignTexture(def.gateLabel, 'PRESS E TO ENTER', '#171d22', `#${def.accentHex.toString(16).padStart(6, '0')}`);
    textures.push(signTex);
    const postMat = new THREE.MeshStandardMaterial({ color: 0x3b4046, roughness: 0.88, metalness: 0.1 });
    for (const sx of [-2.4, 2.4]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 4.4, 0.24), postMat);
      post.position.set(sx, 2.2, -3.6);
      g.add(post);
    }
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 1.65, 0.22),
      new THREE.MeshBasicMaterial({ map: signTex }),
    );
    board.position.set(0, 4.7, -3.6);
    g.add(board);

    root.add(g);
    rigs.push({ def, group: g, ring, beam });
  }

  return {
    group: root,
    rigs,
    dispose: () => {
      for (const t of textures) t.dispose();
    },
  };
}

function buildExitHalo(x: number, y: number, z: number, label: string, accentHex: number, textures: THREE.Texture[]) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const ringGeo = new THREE.RingGeometry(2.0, 2.7, 32);
  ringGeo.rotateX(-Math.PI / 2);
  const ring = new THREE.Mesh(
    ringGeo,
    new THREE.MeshBasicMaterial({
      color: accentHex,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  ring.position.y = 0.06;
  g.add(ring);

  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(2.05, 2.05, 11, 20, 1, true),
    new THREE.MeshBasicMaterial({
      color: accentHex,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  beam.position.y = 5.5;
  g.add(beam);

  const tex = makeSignTexture(label, 'PRESS E TO EXIT TO PAN BAZAR', '#151b20', `#${accentHex.toString(16).padStart(6, '0')}`);
  textures.push(tex);
  const board = new THREE.Mesh(new THREE.BoxGeometry(5.0, 1.3, 0.16), new THREE.MeshBasicMaterial({ map: tex }));
  board.position.set(0, 3.8, 3.0);
  board.rotation.y = Math.PI;
  g.add(board);

  return { group: g, ring, beam };
}

function addTree(parent: THREE.Group, x: number, z: number, scale: number, crownHex: number): void {
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18 * scale, 0.34 * scale, 3.5 * scale, 6),
    new THREE.MeshStandardMaterial({ color: 0x5c4a38, roughness: 0.96, metalness: 0.0 }),
  );
  trunk.position.set(x, 1.75 * scale, z);
  parent.add(trunk);
  const crown = new THREE.Mesh(
    new THREE.DodecahedronGeometry(2.5 * scale, 1),
    new THREE.MeshStandardMaterial({ color: crownHex, roughness: 0.93, metalness: 0.0 }),
  );
  crown.scale.set(1.18, 0.78, 1.18);
  crown.position.set(x, 4.7 * scale, z);
  parent.add(crown);
}

/** Builds a rich, self-contained 3D interior/landmark courtyard scene for instant GTA-style loading. */
export function buildLandmarkInterior(id: LandmarkId): LandmarkInteriorBuild {
  const root = new THREE.Group();
  root.name = `interior_${id}`;
  const textures: THREE.Texture[] = [];
  const colliders: StaticObbCollider[] = [];
  const groundY = 0.04;
  const animatedObjects: Array<(t: number) => void> = [];

  if (id === 'kamakhya_temple') {
    const bounds = { minX: -68, maxX: 68, minZ: -68, maxZ: 68 };
    const stoneTex = makeCheckerStoneTexture('#d9c7aa', '#cbb696', 64);
    stoneTex.repeat.set(24, 24);
    textures.push(stoneTex);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(148, 148),
      new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.95, metalness: 0.0 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = groundY;
    floor.receiveShadow = true;
    root.add(floor);

    // Distant Nilachal Hill backdrop ring
    const hillMat = new THREE.MeshStandardMaterial({ color: 0x455e44, roughness: 0.97, metalness: 0.0 });
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2;
      const hill = new THREE.Mesh(new THREE.ConeGeometry(34 + (i % 3) * 10, 28 + (i % 4) * 8, 7), hillMat);
      hill.position.set(Math.sin(ang) * 116, 8, Math.cos(ang) * 116);
      root.add(hill);
    }

    // Perimeter sandstone courtyard wall (open wide south exit)
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xc26e52, roughness: 0.94, metalness: 0.0 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xefe3ce, roughness: 0.9, metalness: 0.0 });
    for (const [wx, wz, ww, wd] of [
      [0, -70, 142, 2.4],
      [-40, 70, 62, 2.4],
      [40, 70, 62, 2.4],
      [-70, 0, 2.4, 142],
      [70, 0, 2.4, 142],
    ]) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(ww, 3.6, wd), wallMat);
      w.position.set(wx, 1.8, wz);
      root.add(w);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.35, 0.38, wd + 0.35), trimMat);
      cap.position.set(wx, 3.7, wz);
      root.add(cap);
    }

    // Iconic Kamakhya Temple Garbhagriha (Nilachal terracotta beehive shikhara + brass kalasha)
    const sanctumBase = new THREE.Mesh(new THREE.BoxGeometry(19, 5.2, 19), wallMat);
    sanctumBase.position.set(0, 2.6, -18);
    root.add(sanctumBase);
    const sanctumBand = new THREE.Mesh(new THREE.BoxGeometry(19.8, 0.8, 19.8), trimMat);
    sanctumBand.position.set(0, 5.3, -18);
    root.add(sanctumBand);
    colliders.push({ x: 0, z: -18, yaw: 0, hw: 9.6, hl: 9.6, minY: 0, maxY: 18, kind: 'building' });

    const domeMat = new THREE.MeshStandardMaterial({ color: 0xb85237, roughness: 0.88, metalness: 0.0 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd9a93d, roughness: 0.38, metalness: 0.65 });
    for (let i = 0; i < 6; i++) {
      const rTop = 7.4 - i * 1.08;
      const rBot = 8.1 - i * 1.08;
      const tier = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, 1.9, 16), i % 2 === 0 ? domeMat : trimMat);
      tier.position.set(0, 6.4 + i * 1.75, -18);
      root.add(tier);
    }
    const kalasha = new THREE.Mesh(new THREE.ConeGeometry(1.1, 3.8, 12), brassMat);
    kalasha.position.set(0, 18.6, -18);
    root.add(kalasha);

    // Three front mandapa domes (walkable around all sides!)
    for (let i = 0; i < 3; i++) {
      const mz = -6.5 + i * 7.6;
      const hall = new THREE.Mesh(new THREE.BoxGeometry(12.5 - i * 0.8, 4.2, 6.8), i === 0 ? wallMat : trimMat);
      hall.position.set(0, 2.1, mz);
      root.add(hall);
      const mdome = new THREE.Mesh(new THREE.SphereGeometry(3.8 - i * 0.32, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), domeMat);
      mdome.position.set(0, 4.1, mz);
      root.add(mdome);
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 10), brassMat);
      finial.position.set(0, 7.9 - i * 0.25, mz);
      root.add(finial);
    }

    // Grand Brass Bell Entry Archway framing the main approach
    for (const sx of [-7.5, 7.5]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.5, 7.4, 1.5), wallMat);
      pillar.position.set(sx, 3.7, 26);
      root.add(pillar);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(17.5, 1.2, 1.8), trimMat);
    lintel.position.set(0, 7.6, 26);
    root.add(lintel);
    for (let b = -4.5; b <= 4.5; b += 3.0) {
      const bell = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.72, 10), brassMat);
      bell.position.set(b, 6.6, 26);
      root.add(bell);
    }

    // Marigold & Prasad offering stalls lining the wide approach
    const marigoldMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.88 });
    const redClothMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.9 });
    for (const sx of [-18, 18]) {
      for (const sz of [14, 34]) {
        const stallBase = new THREE.Mesh(new THREE.BoxGeometry(5.8, 1.1, 3.2), trimMat);
        stallBase.position.set(sx, 0.55, sz);
        root.add(stallBase);
        const canopy = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.22, 3.8), sz < 20 ? marigoldMat : redClothMat);
        canopy.position.set(sx, 3.1, sz);
        root.add(canopy);
      }
    }

    // Saubhagya Kunda sacred water pond on east courtyard side (wide clear rim!)
    const pondRim = new THREE.Mesh(
      new THREE.BoxGeometry(24, 0.55, 34),
      new THREE.MeshStandardMaterial({ color: 0xbfae92, roughness: 0.94, metalness: 0.0 }),
    );
    pondRim.position.set(36, 0.28, -8);
    root.add(pondRim);
    const pondWater = new THREE.Mesh(
      new THREE.PlaneGeometry(21, 31),
      new THREE.MeshStandardMaterial({ color: 0x2a696c, roughness: 0.3, metalness: 0.08 }),
    );
    pondWater.rotation.x = -Math.PI / 2;
    pondWater.position.set(36, 0.58, -8);
    root.add(pondWater);

    // Warm flickering diya braziers along the grand pradakshina path
    const diyaMat = new THREE.MeshBasicMaterial({ color: 0xffb347 });
    const flames: THREE.Mesh[] = [];
    for (const sx of [-11.5, 11.5]) {
      for (const sz of [42, 30, 18, 6, -6, -18, -30]) {
        const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.48, 1.15, 8), trimMat);
        ped.position.set(sx, 0.58, sz);
        root.add(ped);
        const flame = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), diyaMat);
        flame.position.set(sx, 1.4, sz);
        root.add(flame);
        flames.push(flame);
      }
    }

    // Strolling devotees circling the sacred pradakshina path
    const devColors = [0xf59e0b, 0xdc2626, 0xfef3c7, 0xea580c, 0x991b1b, 0xfbbf24];
    const devotees: Array<{ grp: THREE.Group; phase: number; radiusX: number; radiusZ: number; speed: number }> = [];
    for (let i = 0; i < 10; i++) {
      const dg = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.34, 1.25, 8),
        new THREE.MeshStandardMaterial({ color: devColors[i % devColors.length], roughness: 0.85 }),
      );
      body.position.y = 0.65;
      dg.add(body);
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 8, 8),
        new THREE.MeshStandardMaterial({ color: 0xb07d56, roughness: 0.78 }),
      );
      head.position.y = 1.44;
      dg.add(head);
      root.add(dg);
      devotees.push({
        grp: dg,
        phase: (i / 10) * Math.PI * 2,
        radiusX: i % 2 === 0 ? 18 : 22,
        radiusZ: i % 2 === 0 ? 22 : 28,
        speed: 0.14 + (i % 3) * 0.03,
      });
    }

    animatedObjects.push((t) => {
      flames.forEach((f, idx) => {
        const s = 0.85 + Math.sin(t * 7.5 + idx * 1.4) * 0.22;
        f.scale.setScalar(s);
      });
      for (const dv of devotees) {
        const a = t * dv.speed + dv.phase;
        const dx = Math.cos(a) * dv.radiusX;
        const dz = -10 + Math.sin(a) * dv.radiusZ;
        dv.grp.position.set(dx, Math.abs(Math.sin(t * 4.2 + dv.phase)) * 0.05, dz);
        dv.grp.rotation.y = Math.atan2(-Math.sin(a) * dv.radiusX, Math.cos(a) * dv.radiusZ);
      }
    });

    // Trees framing the expanded hilltop courtyard
    for (const [tx, tz, c] of [
      [-48, -42, 0x355c32], [-48, -14, 0xc24c28], [-48, 18, 0x456b38], [-48, 46, 0x355c32],
      [54, -44, 0x456b38], [54, 24, 0xc24c28], [52, 48, 0x355c32],
      [-26, -50, 0x355c32], [26, -50, 0xc24c28],
    ] as const) {
      addTree(root, tx, tz, 1.55, c);
    }

    // Two readable historical pedestal plaques (no blocking colliders!)
    const plaques: Array<{ id: string; x: number; z: number; radius: number; title: string; year: string; body: string }> = [
      {
        id: 'kamakhya_origin',
        x: -10.5,
        z: 22,
        radius: 4.5,
        title: 'Nilachal Hill · Shakti Peeth',
        year: 'Ancient Heritage',
        body: 'Perched atop Nilachal Hill overlooking the Brahmaputra, Kamakhya Temple is one of the oldest and most revered Shakti Peeths in India, celebrating the monsoon festival of Ambubachi Mela each June.',
      },
      {
        id: 'kamakhya_ahom',
        x: 10.5,
        z: 22,
        radius: 4.5,
        title: 'Nilachal Dome & Ahom Patronage',
        year: '1565 – 1665 CE',
        body: 'Rebuilt by Koch king Naranarayan in 1565 and expanded under the Ahom rulers, the temple showcases the distinctive beehive terracotta shikhara and vaulted mandapas unique to Assam.',
      },
    ];
    for (const pl of plaques) {
      const pPost = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.15, 0.55), trimMat);
      pPost.position.set(pl.x, 0.58, pl.z);
      root.add(pPost);
      const board = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.72, 0.08), brassMat);
      board.position.set(pl.x, 1.25, pl.z);
      board.rotation.x = -0.35;
      root.add(board);
    }

    const warmSun = new THREE.PointLight(0xffcb80, 1.4, 72);
    warmSun.position.set(0, 18, 6);
    root.add(warmSun);

    const exit = buildExitHalo(0, groundY, 56, 'Exit Kamakhya Temple', 0xf59e0b, textures);
    root.add(exit.group);

    return {
      id,
      group: root,
      groundY,
      bounds,
      spawn: { x: 0, y: groundY, z: 48, yaw: Math.PI },
      exitGate: { x: 0, z: 56, radius: 4.8 },
      exitRing: exit.ring,
      exitBeam: exit.beam,
      colliders,
      plaques,
      zones: [
        { id: 'kamakhya_sanctum', label: 'Garbhagriha Sanctum', subtitle: 'Walk the pradakshina path around the Nilachal dome', x: 0, z: -18, radius: 18 },
        { id: 'saubhagya_kunda', label: 'Saubhagya Kunda', subtitle: 'Sacred lotus tank east of the temple courtyard', x: 36, z: -8, radius: 18 },
      ],
      bgHex: 0xdfb282,
      fogHex: 0xd9a87a,
      fogDensity: 0.0042,
      update: (t) => animatedObjects.forEach((fn) => fn(t)),
      dispose: () => textures.forEach((tx) => tx.dispose()),
    };
  }

  if (id === 'cotton_university') {
    const bounds = { minX: -68, maxX: 68, minZ: -68, maxZ: 68 };
    const grass = new THREE.Mesh(
      new THREE.PlaneGeometry(148, 148),
      new THREE.MeshStandardMaterial({ color: 0x4f7843, roughness: 0.98, metalness: 0.0 }),
    );
    grass.rotation.x = -Math.PI / 2;
    grass.position.y = groundY;
    root.add(grass);

    // Wide brick cross walkways across the expanded campus quad
    const brickTex = makeCheckerStoneTexture('#b97358', '#a8644a', 32);
    brickTex.repeat.set(10, 26);
    textures.push(brickTex);
    const brickMat = new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.94, metalness: 0.0 });
    const mainWalk = new THREE.Mesh(new THREE.PlaneGeometry(10, 124), brickMat);
    mainWalk.rotation.x = -Math.PI / 2;
    mainWalk.position.set(0, groundY + 0.02, 2);
    root.add(mainWalk);
    const crossWalk = new THREE.Mesh(new THREE.PlaneGeometry(124, 8), brickMat);
    crossWalk.rotation.x = -Math.PI / 2;
    crossWalk.position.set(0, groundY + 0.02, 12);
    root.add(crossWalk);

    // Iconic Cotton University Heritage Red-Brick & White Verandah Hall
    const redBrick = new THREE.MeshStandardMaterial({ color: 0xb4533c, roughness: 0.92, metalness: 0.0 });
    const creamMat = new THREE.MeshStandardMaterial({ color: 0xf2eadb, roughness: 0.9, metalness: 0.0 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x873526, roughness: 0.88, metalness: 0.0 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd9a93d, roughness: 0.4, metalness: 0.6 });
    const benchMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.88 });

    const hall = new THREE.Mesh(new THREE.BoxGeometry(58, 11.5, 16), redBrick);
    hall.position.set(0, 5.75, -36);
    root.add(hall);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(37, 6.2, 4), roofMat);
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1.22, 1, 0.54);
    roof.position.set(0, 14.4, -36);
    root.add(roof);
    const portico = new THREE.Mesh(new THREE.BoxGeometry(13, 9.2, 6), creamMat);
    portico.position.set(0, 4.6, -26);
    root.add(portico);
    colliders.push({ x: 0, z: -36, yaw: 0, hw: 29, hl: 8.5, minY: 0, maxY: 16, kind: 'building' });
    // White colonial verandah columns
    for (let x = -26; x <= 26; x += 4.0) {
      if (Math.abs(x) < 2.2) continue;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 8.6, 8), creamMat);
      col.position.set(x, 4.3, -27.5);
      root.add(col);
    }

    // Flanking heritage academic wings framing the open lawn quad
    for (const sx of [-50, 50]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(14, 9.2, 44), redBrick);
      wing.position.set(sx, 4.6, -8);
      root.add(wing);
      const wRoof = new THREE.Mesh(new THREE.BoxGeometry(15.2, 1.1, 45.4), roofMat);
      wRoof.position.set(sx, 9.6, -8);
      root.add(wRoof);
    }

    // Wooden campus benches & vintage lamps along the avenue
    for (const sx of [-9.5, 9.5]) {
      for (const sz of [38, 22, -2, -16]) {
        const bench = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.45, 0.72), benchMat);
        bench.position.set(sx, 0.45, sz);
        root.add(bench);
        const lampPole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 4.2, 6), creamMat);
        lampPole.position.set(sx * 1.18, 2.1, sz);
        root.add(lampPole);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffe49e }));
        bulb.position.set(sx * 1.18, 4.35, sz);
        root.add(bulb);
      }
    }

    // Strolling Cotton University students along the wide quad paths
    const stuColors = [0xf8fafc, 0x1d4ed8, 0xb91c1c, 0x0f766e, 0xd97706, 0x6d28d9];
    const students: Array<{ grp: THREE.Group; phase: number; axis: 'x' | 'z'; offset: number; range: number; speed: number }> = [];
    for (let i = 0; i < 12; i++) {
      const sg = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 1.1, 0.28),
        new THREE.MeshStandardMaterial({ color: stuColors[i % stuColors.length], roughness: 0.85 }),
      );
      body.position.y = 0.78;
      sg.add(body);
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.15, 8, 8),
        new THREE.MeshStandardMaterial({ color: 0xb07d56, roughness: 0.78 }),
      );
      head.position.y = 1.48;
      sg.add(head);
      root.add(sg);
      students.push({
        grp: sg,
        phase: (i / 12) * Math.PI * 2,
        axis: i % 2 === 0 ? 'z' : 'x',
        offset: i % 2 === 0 ? (i % 4 === 0 ? -3.0 : 3.0) : (i % 4 === 1 ? 9.5 : 14.5),
        range: 38,
        speed: 0.14 + (i % 3) * 0.03,
      });
    }
    animatedObjects.push((t) => {
      for (const st of students) {
        const u = Math.sin(t * st.speed + st.phase);
        const dir = Math.cos(t * st.speed + st.phase) >= 0 ? 1 : -1;
        if (st.axis === 'z') {
          st.grp.position.set(st.offset, Math.abs(Math.sin(t * 4.5 + st.phase)) * 0.04, 10 + u * st.range);
          st.grp.rotation.y = dir > 0 ? 0 : Math.PI;
        } else {
          st.grp.position.set(u * st.range, Math.abs(Math.sin(t * 4.5 + st.phase)) * 0.04, st.offset);
          st.grp.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        }
      }
    });

    // Lush Cotton Quad trees including Krishnachura blossoms
    for (const [tx, tz, c] of [
      [-26, 26, 0xc24c28], [26, 26, 0x355c32], [-28, -8, 0x456b38], [28, -8, 0xc24c28],
      [-24, 46, 0x355c32], [24, 46, 0x456b38], [-44, 34, 0xc24c28], [44, 34, 0x355c32],
      [-40, -48, 0x456b38], [40, -48, 0x355c32],
    ] as const) {
      addTree(root, tx, tz, 1.55, c);
    }

    // Central heritage flagstaff
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 12, 8), creamMat);
    pole.position.set(0, 6, 12);
    root.add(pole);
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 2.2, 0.85, 12), creamMat);
    ped.position.set(0, 0.42, 12);
    root.add(ped);

    // Readable historical plaques (zero blocking colliders!)
    const plaques: Array<{ id: string; x: number; z: number; radius: number; title: string; year: string; body: string }> = [
      {
        id: 'cotton_1901',
        x: -7.5,
        z: 24,
        radius: 4.5,
        title: 'Cotton College · Founded 1901',
        year: '27 May 1901',
        body: 'Inaugurated by Sir Henry John Stedman Cotton, this iconic institution in Pan Bazar shaped generations of Assamese poets, scientists, educators, and statesmen across Northeast India.',
      },
      {
        id: 'cotton_heritage_quad',
        x: 7.5,
        z: 24,
        radius: 4.5,
        title: 'Heritage Red-Brick Quad',
        year: 'Centenary Landmark',
        body: 'Surrounded by Krishnachura trees and colonial verandahs beside Dighalipukhuri, the university lawn remains the lively cultural heart of Guwahati campus life.',
      },
    ];
    for (const pl of plaques) {
      const pPost = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.15, 0.55), creamMat);
      pPost.position.set(pl.x, 0.58, pl.z);
      root.add(pPost);
      const board = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.72, 0.08), brassMat);
      board.position.set(pl.x, 1.25, pl.z);
      board.rotation.x = -0.35;
      root.add(board);
    }

    const exit = buildExitHalo(0, groundY, 56, 'Exit Cotton University', 0xef6c47, textures);
    root.add(exit.group);

    return {
      id,
      group: root,
      groundY,
      bounds,
      spawn: { x: 0, y: groundY, z: 48, yaw: Math.PI },
      exitGate: { x: 0, z: 56, radius: 4.8 },
      exitRing: exit.ring,
      exitBeam: exit.beam,
      colliders,
      plaques,
      zones: [
        { id: 'cotton_main_hall', label: 'Cotton Heritage Hall', subtitle: 'Historic 1901 colonial red-brick main building', x: 0, z: -26, radius: 22 },
        { id: 'cotton_quad', label: 'Krishnachura Quad', subtitle: 'Open campus lawn & student promenade', x: 0, z: 12, radius: 20 },
      ],
      bgHex: 0xbfd8ea,
      fogHex: 0xc5dae6,
      fogDensity: 0.0032,
      update: (t) => animatedObjects.forEach((fn) => fn(t)),
      dispose: () => textures.forEach((tx) => tx.dispose()),
    };
  }

  if (id === 'digholi_pukhuri') {
    // 2× Scale Open-Access Dighalipukhuri Park & War Memorial (156m × 160m):
    //   Part 1 (South / z = -22..+78): Huge scenic lake park, central boardwalk island gazebo, open lawn & boat pier
    //   Part 2 (North / z = -82..-22): Grand War Memorial Plaza with wide open iron gate (toggleable [E]), 4 plaques & cannons
    //   Zero invisible walls inside the park or pond — only outer perimeter fencing keeps you inside the world!
    const bounds = { minX: -76, maxX: 76, minZ: -80, maxZ: 76 };

    const stoneTex = makeCheckerStoneTexture('#c9bba6', '#baa992', 48);
    stoneTex.repeat.set(32, 32);
    textures.push(stoneTex);
    const memorialTex = makeCheckerStoneTexture('#b97e68', '#a66d57', 48);
    memorialTex.repeat.set(18, 14);
    textures.push(memorialTex);

    const grassMat = new THREE.MeshStandardMaterial({ color: 0x45703e, roughness: 0.98, metalness: 0.0 });
    const stoneMat = new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.94, metalness: 0.0 });
    const memorialStoneMat = new THREE.MeshStandardMaterial({ map: memorialTex, roughness: 0.92, metalness: 0.0 });
    const graniteMat = new THREE.MeshStandardMaterial({ color: 0x3f4348, roughness: 0.72, metalness: 0.12 });
    const creamMat = new THREE.MeshStandardMaterial({ color: 0xefe7d8, roughness: 0.9, metalness: 0.0 });
    const brickPillarMat = new THREE.MeshStandardMaterial({ color: 0x9f4b38, roughness: 0.92, metalness: 0.0 });
    const ironFenceMat = new THREE.MeshStandardMaterial({ color: 0x2a3136, roughness: 0.65, metalness: 0.45 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6f4e37, roughness: 0.92, metalness: 0.0 });
    const terraMat = new THREE.MeshStandardMaterial({ color: 0xb4533c, roughness: 0.88, metalness: 0.0 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4a238, roughness: 0.35, metalness: 0.78 });

    // Lush outer ground extending smoothly past the perimeter fence
    const outerGrass = new THREE.Mesh(new THREE.PlaneGeometry(230, 236), grassMat);
    outerGrass.rotation.x = -Math.PI / 2;
    outerGrass.position.set(0, groundY, -2);
    root.add(outerGrass);

    // Grand paved promenade surrounding the huge central lake
    const prom = new THREE.Mesh(new THREE.PlaneGeometry(148, 98), stoneMat);
    prom.rotation.x = -Math.PI / 2;
    prom.position.set(0, groundY + 0.015, 22);
    root.add(prom);

    // Helper: wrought-iron fence span with brick piers (collider optional — only used for outer perimeter & side divider)
    const addFenceSpan = (x1: number, z1: number, x2: number, z2: number, solid = true) => {
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      if (len < 0.8) return;
      const mx = (x1 + x2) * 0.5;
      const mz = (z1 + z2) * 0.5;
      const yaw = Math.atan2(dx, dz);
      const railGroup = new THREE.Group();
      railGroup.position.set(mx, groundY, mz);
      railGroup.rotation.y = yaw;
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.55, len), brickPillarMat);
      plinth.position.y = 0.275;
      railGroup.add(plinth);
      for (const ry of [0.85, 1.65]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, len), ironFenceMat);
        rail.position.y = ry;
        railGroup.add(rail);
      }
      const pickets = Math.max(2, Math.floor(len / 2.2));
      for (let i = 0; i <= pickets; i++) {
        const pz = -len * 0.5 + (i / pickets) * len;
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.25, 0.07), ironFenceMat);
        p.position.set(0, 1.15, pz);
        railGroup.add(p);
      }
      for (const ez of [-len * 0.5, len * 0.5]) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(0.76, 2.1, 0.76), brickPillarMat);
        pier.position.set(0, 1.05, ez);
        railGroup.add(pier);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.16, 0.92), creamMat);
        cap.position.set(0, 2.18, ez);
        railGroup.add(cap);
      }
      root.add(railGroup);
      if (solid) {
        colliders.push({ x: mx, z: mz, yaw, hw: 0.35, hl: len * 0.5, minY: 0, maxY: 2.2, kind: 'building' });
      }
    };

    const addArchGate = (gx: number, gz: number, halfSpan: number, title: string, sub: string, bg: string, border: string) => {
      const grp = new THREE.Group();
      grp.position.set(gx, groundY, gz);
      for (const sx of [-halfSpan, halfSpan]) {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.4, 6.2, 1.4), creamMat);
        pillar.position.set(sx, 3.1, 0);
        grp.add(pillar);
        const base = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.95, 1.75), brickPillarMat);
        base.position.set(sx, 0.475, 0);
        grp.add(base);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.34, 1.85), brickPillarMat);
        cap.position.set(sx, 6.32, 0);
        grp.add(cap);
        colliders.push({ x: gx + sx, z: gz, yaw: 0, hw: 0.85, hl: 0.85, minY: 0, maxY: 6.5, kind: 'pillar' });
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(halfSpan * 2 + 2.2, 0.95, 1.45), brickPillarMat);
      beam.position.set(0, 6.65, 0);
      grp.add(beam);
      const tex = makeSignTexture(title, sub, bg, border);
      textures.push(tex);
      const sign = new THREE.Mesh(new THREE.BoxGeometry(8.6, 1.75, 0.22), new THREE.MeshBasicMaterial({ map: tex }));
      sign.position.set(0, 7.55, 0);
      grp.add(sign);
      root.add(grp);
    };

    // ── PART 1: Huge Open Dighalipukhuri Lake (84m × 52m) with Central Island & Full Cross Boardwalk ──
    const pondCenterZ = 16;
    const pondW = 84;
    const pondD = 52;
    const pondMinZ = pondCenterZ - pondD * 0.5; // -10
    const pondMaxZ = pondCenterZ + pondD * 0.5; // 42

    // Low decorative stone pond rim (visual only — zero blocking wall so players roam freely everywhere!)
    const rimH = 0.2;
    for (const [rx, rz, rw, rd] of [
      [0, pondMinZ - 0.35, pondW + 1.4, 0.7],
      [-pondW * 0.5 - 0.35, pondCenterZ, 0.7, pondD],
      [pondW * 0.5 + 0.35, pondCenterZ, 0.7, pondD],
      [-(pondW * 0.5 + 4.5) * 0.5, pondMaxZ + 0.35, pondW * 0.5 - 4.5, 0.7],
      [(pondW * 0.5 + 4.5) * 0.5, pondMaxZ + 0.35, pondW * 0.5 - 4.5, 0.7],
    ] as const) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(rw, rimH, rd), creamMat);
      curb.position.set(rx, groundY + rimH * 0.5, rz);
      root.add(curb);
    }

    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(pondW, pondD),
      new THREE.MeshStandardMaterial({ color: 0x20686e, roughness: 0.22, metalness: 0.14 }),
    );
    water.rotation.x = -Math.PI / 2;
    water.position.set(0, groundY + 0.05, pondCenterZ);
    root.add(water);

    // Wide walkable timber boardwalk spanning straight across the center (south <-> central island <-> north!)
    const fullBoardwalk = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.26, pondD + 4), woodMat);
    fullBoardwalk.position.set(0, groundY + 0.16, pondCenterZ);
    root.add(fullBoardwalk);
    const crossBoardwalk = new THREE.Mesh(new THREE.BoxGeometry(pondW + 2, 0.24, 5.2), woodMat);
    crossBoardwalk.position.set(0, groundY + 0.15, pondCenterZ);
    root.add(crossBoardwalk);

    // Central Island Gazebo right in the middle of Dighalipukhuri Park (100% open & walkable!)
    const islBase = new THREE.Mesh(new THREE.CylinderGeometry(10.5, 11.4, 0.45, 20), creamMat);
    islBase.position.set(0, groundY + 0.18, pondCenterZ);
    root.add(islBase);
    const islLawn = new THREE.Mesh(new THREE.CylinderGeometry(9.6, 10.1, 0.25, 20), grassMat);
    islLawn.position.set(0, groundY + 0.34, pondCenterZ);
    root.add(islLawn);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 4.4, 8), creamMat);
      col.position.set(Math.cos(a) * 4.8, groundY + 2.6, pondCenterZ + Math.sin(a) * 4.8);
      root.add(col);
    }
    const gRoof = new THREE.Mesh(new THREE.ConeGeometry(6.6, 3.2, 8), terraMat);
    gRoof.position.set(0, groundY + 6.2, pondCenterZ);
    root.add(gRoof);
    const gLamp = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffe49e }));
    gLamp.position.set(0, groundY + 4.4, pondCenterZ);
    root.add(gLamp);

    // Grand Boat Ride Ghat sign & glowing cyan halo launching into the huge 2× Boating World!
    const ghatTex = makeSignTexture('BOAT RIDE GHAT', 'SWAN & DUCK PEDALOS', '#164e54', '#2dd4bf');
    textures.push(ghatTex);
    const ghatSign = new THREE.Mesh(new THREE.BoxGeometry(6.8, 1.35, 0.18), new THREE.MeshBasicMaterial({ map: ghatTex }));
    ghatSign.position.set(0, groundY + 4.1, pondMaxZ + 0.35);
    root.add(ghatSign);
    for (const px of [-3.2, 3.2]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 4.2, 8), ironFenceMat);
      p.position.set(px, groundY + 2.1, pondMaxZ + 0.35);
      root.add(p);
    }

    const boardRing = new THREE.Mesh(
      new THREE.RingGeometry(2.2, 2.9, 28).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x06b6d4, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false }),
    );
    boardRing.position.set(0, groundY + 0.34, 34);
    root.add(boardRing);
    const boardBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(2.25, 2.25, 7.5, 18, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x06b6d4, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }),
    );
    boardBeam.position.set(0, groundY + 4.0, 34);
    root.add(boardBeam);
    const boardTex = makeSignTexture('BOARD BOAT [E]', 'ENTER 2× LAKE WORLD', '#0e3c48', '#22d3ee');
    textures.push(boardTex);
    const boardSign = new THREE.Mesh(new THREE.BoxGeometry(5.0, 1.1, 0.14), new THREE.MeshBasicMaterial({ map: boardTex }));
    boardSign.position.set(0, groundY + 3.1, 30.8);
    root.add(boardSign);
    animatedObjects.push((t) => {
      boardRing.scale.setScalar(1 + Math.sin(t * 4.2) * 0.1);
    });

    // Multi-part bobbing swan/duck pedalo boats cruising gently across the 4 quadrants of the park lake!
    const boatGroupList: Array<{ grp: THREE.Group; baseX: number; baseZ: number; orbitR: number; phase: number; speed: number }> = [];
    const buildMiniBoat = (colHex: number, hasCanopy: boolean): THREE.Group => {
      const bg = new THREE.Group();
      const hullMat = new THREE.MeshStandardMaterial({ color: colHex, roughness: 0.6, metalness: 0.06 });
      const hull = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.54, 4.0), hullMat);
      hull.position.y = 0.27;
      bg.add(hull);
      if (hasCanopy) {
        const roof = new THREE.Mesh(
          new THREE.BoxGeometry(1.65, 0.12, 2.05),
          new THREE.MeshStandardMaterial({ color: 0xf4e3b8, roughness: 0.85 }),
        );
        roof.position.set(0, 1.85, 0.0);
        bg.add(roof);
      }
      return bg;
    };
    for (const [bx, bz, col, canopy, orbitR, speed, phase] of [
      [-24, 28, 0xf8fafc, true, 8.0, 0.22, 0.0],
      [24, 28, 0xfacc15, true, 8.5, -0.18, 1.7],
      [-24, 4, 0xc24c28, false, 7.5, 0.16, 3.1],
      [24, 4, 0x2c688b, true, 7.2, -0.22, 4.6],
    ] as const) {
      const b = buildMiniBoat(col, canopy);
      b.position.set(bx, groundY + 0.08, bz);
      root.add(b);
      boatGroupList.push({ grp: b, baseX: bx, baseZ: bz, orbitR, phase, speed });
    }

    // Lakeside benches, warm globe lamps & lush shade trees spread generously across the 2× park
    const addParkBench = (x: number, z: number, yaw: number) => {
      const g = new THREE.Group();
      g.position.set(x, groundY, z);
      g.rotation.y = yaw;
      const seat = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.1, 0.6), woodMat);
      seat.position.y = 0.48;
      g.add(seat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.42, 0.08), woodMat);
      back.position.set(0, 0.78, -0.25);
      g.add(back);
      root.add(g);
    };
    const addParkLamp = (x: number, z: number) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 4.6, 6), ironFenceMat);
      pole.position.set(x, groundY + 2.3, z);
      root.add(pole);
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffe4a8 }));
      globe.position.set(x, groundY + 4.75, z);
      root.add(globe);
    };
    for (const [bx, bz, yaw] of [
      [-28, 48, Math.PI], [28, 48, Math.PI], [-50, 16, Math.PI / 2], [50, 16, -Math.PI / 2],
      [-28, -14, 0], [28, -14, 0], [-42, 58, Math.PI], [42, 58, Math.PI],
    ] as const) {
      addParkBench(bx, bz, yaw);
    }
    for (const [lx, lz] of [
      [-48, 48], [48, 48], [-48, -12], [48, -12], [-18, -22], [18, -22],
      [-22, -68], [22, -68], [-54, -48], [54, -48], [-12, 64], [12, 64],
    ] as const) {
      addParkLamp(lx, lz);
    }
    for (const [tx, tz, sc, col] of [
      [-64, 52, 1.5, 0x355c32], [64, 52, 1.45, 0xc24c28], [-66, 16, 1.55, 0x456b38], [66, 16, 1.4, 0x355c32],
      [-64, -14, 1.5, 0xc24c28], [64, -14, 1.55, 0x456b38], [-62, -68, 1.5, 0x355c32], [62, -68, 1.5, 0xc24c28],
      [-58, -42, 1.35, 0x456b38], [58, -42, 1.4, 0x355c32], [-44, 66, 1.4, 0x355c32], [44, 66, 1.35, 0xc24c28],
      [-6, pondCenterZ - 6.5, 0.9, 0xc24c28], [6, pondCenterZ + 6.5, 0.85, 0x456b38],
    ] as const) {
      addTree(root, tx, tz, sc, col);
    }

    // ── PART 2: Grand 2× Guwahati War Memorial Plaza (North Zone, z = -80..-22) ──
    addArchGate(0, -22, 7.2, 'WAR MEMORIAL', 'DIGHALIPUKHURI · GUWAHATI', '#6e2c26', '#f2cf7c');
    // Divider iron fence separating Park from War Memorial (wide 14m open center archway!)
    addFenceSpan(-76, -22, -7.8, -22);
    addFenceSpan(7.8, -22, 76, -22);

    // Interactive double swinging wrought-iron gates — OPEN by default so you can walk straight in!
    let memGateOpen = true;
    let memGateAngle = Math.PI * 0.48;
    const makeGateLeaf = (side: -1 | 1): THREE.Group => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 6.5, groundY, -22);
      const leafW = 6.2;
      const dir = -side;
      for (const ry of [0.35, 1.55, 2.75]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(leafW, 0.12, 0.12), ironFenceMat);
        bar.position.set(dir * leafW * 0.5, ry, 0);
        pivot.add(bar);
      }
      const pCount = 12;
      for (let i = 0; i <= pCount; i++) {
        const px = dir * (0.2 + (i / pCount) * (leafW - 0.4));
        const picket = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.8, 0.08), ironFenceMat);
        picket.position.set(px, 1.55, 0);
        pivot.add(picket);
        const finial = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.28, 6), brassMat);
        finial.position.set(px, 3.08, 0);
        pivot.add(finial);
      }
      root.add(pivot);
      return pivot;
    };
    const leftGateLeaf = makeGateLeaf(-1);
    const rightGateLeaf = makeGateLeaf(1);
    leftGateLeaf.rotation.y = memGateAngle;
    rightGateLeaf.rotation.y = -memGateAngle;

    const warMemorialGateObj = {
      id: 'war_memorial_main_gate',
      labelOpen: 'Open War Memorial Gate',
      labelClose: 'Close War Memorial Gate',
      x: 0,
      z: -22,
      radius: 7.5,
      get isOpen() { return memGateOpen; },
      toggle: () => {
        memGateOpen = !memGateOpen;
        return memGateOpen;
      },
      getColliders: (): StaticObbCollider[] =>
        memGateOpen
          ? []
          : [{ x: 0, z: -22, yaw: 0, hw: 6.4, hl: 0.35, minY: 0, maxY: 3.1, kind: 'building' }],
    };

    // Grand sandstone ceremonial avenue & raised plaza deck
    const memWalk = new THREE.Mesh(new THREE.PlaneGeometry(16, 36), memorialStoneMat);
    memWalk.rotation.x = -Math.PI / 2;
    memWalk.position.set(0, groundY + 0.02, -32);
    root.add(memWalk);

    const plazaDeck = new THREE.Mesh(new THREE.BoxGeometry(60, 0.28, 34), memorialStoneMat);
    plazaDeck.position.set(0, groundY + 0.14, -55);
    root.add(plazaDeck);

    // 4 Ceremonial Artillery Cannon display pedestals spread cleanly around the wide plaza wings
    const addCeremonialCannon = (cx: number, cz: number, yaw: number) => {
      const cg = new THREE.Group();
      cg.position.set(cx, groundY, cz);
      cg.rotation.y = yaw;
      const ped = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.65, 5.0), graniteMat);
      ped.position.y = 0.325;
      cg.add(ped);
      for (const wx of [-0.95, 0.95]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.14, 14), ironFenceMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(wx, 1.44, 0.1);
        cg.add(wheel);
      }
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.3, 3.8, 12), ironFenceMat);
      barrel.rotation.x = Math.PI / 2 - 0.18;
      barrel.position.set(0, 1.88, 0.5);
      cg.add(barrel);
      root.add(cg);
    };
    addCeremonialCannon(-36, -42, 0.3);
    addCeremonialCannon(36, -42, -0.3);
    addCeremonialCannon(-36, -64, 0.18);
    addCeremonialCannon(36, -64, -0.18);

    // Towering Amar Jawan Obelisk Cenotaph (visual hero centerpiece — compact core collider only!)
    const base1 = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.85, 10.5), graniteMat);
    base1.position.set(0, groundY + 0.68, -56);
    root.add(base1);
    const base2 = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.1, 7.2), creamMat);
    base2.position.set(0, groundY + 1.65, -56);
    root.add(base2);
    const obelisk = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 2.0, 14.5, 4), graniteMat);
    obelisk.rotation.y = Math.PI / 4;
    obelisk.position.set(0, groundY + 9.4, -56);
    root.add(obelisk);
    const crownBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.5, 0.55, 12), brassMat);
    crownBowl.position.set(0, groundY + 2.48, -50.8);
    root.add(crownBowl);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.25, 8), new THREE.MeshBasicMaterial({ color: 0xffa726 }));
    flame.position.set(0, groundY + 3.3, -50.8);
    root.add(flame);
    const flameLight = new THREE.PointLight(0xff9f38, 1.8, 28);
    flameLight.position.set(0, groundY + 3.8, -50.8);
    root.add(flameLight);

    // Marigold floral wreath tribute offering
    const wreathGroup = new THREE.Group();
    wreathGroup.position.set(0, groundY + 0.34, -48.5);
    const wreathRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.85, 0.18, 8, 18),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.85 }),
    );
    wreathRing.rotation.x = Math.PI / 2;
    wreathGroup.add(wreathRing);
    root.add(wreathGroup);

    let tributeFlareTimer = 0;
    const tributeSpot = {
      x: 0,
      z: -47.0,
      radius: 5.5,
      onTribute: () => {
        tributeFlareTimer = 2.8;
      },
    };

    // Flanking stone Honor Walls spaced wide so nothing feels crowded
    const honorTex = makeSignTexture('AMAR JAWAN', 'IN HONOUR OF OUR BRAVE', '#2d3136', '#d4a238', '#f5ead6');
    textures.push(honorTex);
    for (const wx of [-22, 22]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(10.5, 4.0, 0.8), graniteMat);
      wall.position.set(wx, groundY + 2.2, -56);
      root.add(wall);
      const plaque = new THREE.Mesh(new THREE.BoxGeometry(8.8, 2.2, 0.9), new THREE.MeshBasicMaterial({ map: honorTex }));
      plaque.position.set(wx, groundY + 2.4, -56);
      root.add(plaque);
    }

    // 4 Engraved Historical Pedestal Plaques (walk right up, zero blocking colliders!)
    const plaques = [
      {
        id: 'dighalipukhuri_history',
        title: 'Dighalipukhuri Tank',
        year: 'c. 1500s · Ahom & Ancient Lore',
        summary: 'Historic rectangular lake excavated in the heart of Pan Bazar, once linked toward the Brahmaputra.',
        body: 'Dighalipukhuri ("Long Pond") is one of Guwahati\'s most cherished historic tanks. Traditional accounts connect it to King Bhagadatta of Pragjyotisha, while later Ahom chronicles recall it serving as a strategic naval dockyard connected to the Brahmaputra River. Today it anchors the city\'s peaceful lakeside park, boat ghat, and War Memorial promenade.',
        x: 10.5,
        z: 48.0,
        yaw: Math.PI,
        radius: 4.5,
      },
      {
        id: 'war_memorial_history',
        title: 'Guwahati War Memorial',
        year: '2014 · Amar Jawan Jyoti',
        summary: 'Dedicated to brave soldiers of Assam and Northeast India who gave their lives for the nation.',
        body: 'Standing proudly along the northern bank of Dighalipukhuri, the Guwahati War Memorial honors the courage and sacrifice of armed forces personnel from Assam and across India. The eternal flame burns continuously beneath the central granite obelisk, surrounded by honor walls, ceremonial cannons, and tricolor flags.',
        x: -10.0,
        z: -32.0,
        yaw: 0.35,
        radius: 4.5,
      },
      {
        id: 'saraighat_plaque',
        title: 'Battle of Saraighat',
        year: '1671 · Lachit Borphukan',
        summary: 'Historic naval victory on the Brahmaputra River defending Assam under Commander Lachit Borphukan.',
        body: 'In 1671, Ahom General Lachit Borphukan led a decisive riverine defense against a far larger Mughal fleet at Saraighat near Guwahati. Overcoming illness and fierce currents, Ahom boatmen outmaneuvered the invaders with bamboo fortifications and swift warships—forever shaping Assam\'s proud heritage of resilience.',
        x: -14.0,
        z: -46.0,
        yaw: 0.2,
        radius: 4.5,
      },
      {
        id: 'northeast_sentinels',
        title: 'Sentinels of the East',
        year: '1835 – Present',
        summary: 'Celebrating Assam Rifles, Indian Army, Navy & Air Force units guarding India\'s eastern frontiers.',
        body: 'Across towering Himalayan passes, dense rainforests, and monsoon-fed river valleys, generations of soldiers from the Northeast have served with distinction in both wartime defense and peacetime disaster relief. This honor wall preserves their memory for citizens visiting Dighalipukhuri.',
        x: 14.0,
        z: -46.0,
        yaw: -0.2,
        radius: 4.5,
      },
    ];
    for (const pl of plaques) {
      const pg = new THREE.Group();
      pg.position.set(pl.x, groundY, pl.z);
      pg.rotation.y = pl.yaw;
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.28, 0.9), graniteMat);
      base.position.y = 0.14;
      pg.add(base);
      const stand = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.1, 0.35), graniteMat);
      stand.position.y = 0.72;
      pg.add(stand);
      const pTex = makePlaqueTexture(pl.title, pl.year, pl.summary);
      textures.push(pTex);
      const board = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.08, 0.12), [
        brassMat, brassMat, brassMat, brassMat,
        new THREE.MeshBasicMaterial({ map: pTex }),
        graniteMat,
      ]);
      board.position.set(0, 1.44, 0.08);
      board.rotation.x = -0.58;
      pg.add(board);
      const markerRing = new THREE.Mesh(
        new THREE.RingGeometry(1.05, 1.3, 22).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: 0xf2cf7c, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false }),
      );
      markerRing.position.y = 0.06;
      pg.add(markerRing);
      root.add(pg);
    }

    // Two tall ceremonial flagpoles with gently waving banners
    const flagMeshes: THREE.Mesh[] = [];
    for (const fx of [-16, 16]) {
      const fp = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 14.5, 8), creamMat);
      fp.position.set(fx, groundY + 7.25, -66);
      root.add(fp);
      const flag = new THREE.Mesh(
        new THREE.PlaneGeometry(3.8, 2.2),
        new THREE.MeshBasicMaterial({ color: fx < 0 ? 0xe07b2e : 0x2f6f5e, side: THREE.DoubleSide }),
      );
      flag.position.set(fx + 1.9, groundY + 13.0, -66);
      root.add(flag);
      flagMeshes.push(flag);
    }

    // Outer perimeter boundary fence enclosing the grand 2× park (leaving wide south exit open!)
    addFenceSpan(-76, -80, 76, -80);
    addFenceSpan(-76, -80, -76, 76);
    addFenceSpan(76, -80, 76, 76);
    addFenceSpan(-76, 76, -8.5, 76);
    addFenceSpan(8.5, 76, 76, 76);

    let lastT = 0;
    animatedObjects.push((t) => {
      const dt = Math.min(0.1, Math.max(0.001, t - lastT || 0.016));
      lastT = t;
      const targetGate = memGateOpen ? Math.PI * 0.48 : 0;
      memGateAngle += (targetGate - memGateAngle) * Math.min(1, dt * 6.5);
      leftGateLeaf.rotation.y = memGateAngle;
      rightGateLeaf.rotation.y = -memGateAngle;

      for (const b of boatGroupList) {
        const ang = b.phase + t * b.speed;
        const nx = b.baseX + Math.cos(ang) * b.orbitR;
        const nz = b.baseZ + Math.sin(ang) * (b.orbitR * 0.6);
        b.grp.position.x = nx;
        b.grp.position.z = nz;
        b.grp.position.y = groundY + 0.08 + Math.sin(t * 2.2 + b.phase) * 0.05;
        b.grp.rotation.y = Math.atan2(-Math.sin(ang) * b.orbitR * b.speed, Math.cos(ang) * b.orbitR * 0.6 * b.speed) + Math.PI;
        b.grp.rotation.z = Math.sin(t * 1.4 + b.phase) * 0.03;
      }
      if (tributeFlareTimer > 0) tributeFlareTimer = Math.max(0, tributeFlareTimer - dt);
      const flare = 1 + (tributeFlareTimer / 2.8) * 0.75;
      flame.scale.set(
        (0.92 + Math.sin(t * 9.5) * 0.1) * flare,
        (0.9 + Math.sin(t * 12.1) * 0.18) * flare,
        (0.92 + Math.cos(t * 8.2) * 0.1) * flare,
      );
      flameLight.intensity = (1.6 + Math.sin(t * 10.3) * 0.25) * (1 + tributeFlareTimer * 0.5);
      flagMeshes.forEach((f, idx) => {
        f.rotation.y = Math.sin(t * 2.1 + idx * 1.4) * 0.18;
      });
    });

    const exit = buildExitHalo(0, groundY, 70, 'Exit Dighalipukhuri', 0x2dd4bf, textures);
    root.add(exit.group);

    return {
      id,
      group: root,
      groundY,
      bounds,
      spawn: { x: 0, y: groundY, z: 60, yaw: Math.PI },
      exitGate: { x: 0, z: 70, radius: 4.5 },
      exitRing: exit.ring,
      exitBeam: exit.beam,
      colliders,
      bgHex: 0xb6dbe4,
      fogHex: 0xbcdce2,
      fogDensity: 0.0022,
      interactiveGates: [warMemorialGateObj],
      plaques: plaques.map(({ id: pid, title, year, body, x, z, radius }) => ({ id: pid, title, year, body, x, z, radius })),
      tributeSpot,
      zones: [
        { id: 'boat_ghat', label: 'Boat Ride Ghat', subtitle: 'Walk across the boardwalk or press E to board a pedalo', x: 0, z: 34, radius: 7.5 },
        { id: 'central_gazebo', label: 'Lotus Island Gazebo', subtitle: 'Center of Dighalipukhuri Park Lake', x: 0, z: pondCenterZ, radius: 11.0 },
        { id: 'war_memorial_gate', label: 'War Memorial Plaza', subtitle: 'Open entrance · Press E to toggle iron gates', x: 0, z: -22, radius: 8.5 },
        { id: 'war_memorial_flame', label: 'Amar Jawan Cenotaph', subtitle: 'Press E to pay tribute at the eternal flame', x: 0, z: -50.8, radius: 9.0 },
      ],
      subPortals: [
        {
          id: 'digholi_boating',
          label: 'Board Boat · 2× Lake World',
          subtitle: 'Explore the massive open lake with swan & duck pedalo boats',
          x: 0,
          z: 34,
          radius: 5.5,
        },
      ],
      update: (t) => animatedObjects.forEach((fn) => fn(t)),
      dispose: () => textures.forEach((tx) => tx.dispose()),
    };
  }

  if (id === 'digholi_boating') {
    // HUGE 2× Scale Completely Open Dighalipukhuri Lake Boating Water World (448m × 368m!)
    // Zero invisible island/bridge/pier collision walls — boat freely straight through the center,
    // under the arched wooden bridge, across every lotus bed, duck cove, koi sanctuary, and islet!
    const bounds = { minX: -224, maxX: 224, minZ: -184, maxZ: 184 };
    const waterY = groundY;

    const wCanvas = document.createElement('canvas');
    wCanvas.width = 256;
    wCanvas.height = 256;
    const wCtx = wCanvas.getContext('2d')!;
    wCtx.fillStyle = '#186c75';
    wCtx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 420; i++) {
      const rx = (Math.sin(i * 12.9898) * 43758.5453) % 1;
      const ry = (Math.sin(i * 78.233) * 43758.5453) % 1;
      const cx = Math.abs(rx) * 256;
      const cy = Math.abs(ry) * 256;
      wCtx.strokeStyle = i % 2 === 0 ? 'rgba(130, 224, 232, 0.22)' : 'rgba(14, 72, 82, 0.28)';
      wCtx.lineWidth = 1.5 + (i % 3);
      wCtx.beginPath();
      wCtx.ellipse(cx, cy, 10 + (i % 16), 3 + (i % 5), 0, 0, Math.PI * 2);
      wCtx.stroke();
    }
    const waterTex = new THREE.CanvasTexture(wCanvas);
    waterTex.wrapS = THREE.RepeatWrapping;
    waterTex.wrapT = THREE.RepeatWrapping;
    waterTex.repeat.set(30, 26);
    waterTex.colorSpace = THREE.SRGBColorSpace;
    textures.push(waterTex);

    const bed = new THREE.Mesh(
      new THREE.PlaneGeometry(680, 600),
      new THREE.MeshBasicMaterial({ color: 0x0e3b42 }),
    );
    bed.rotation.x = -Math.PI / 2;
    bed.position.y = waterY - 1.6;
    root.add(bed);

    const lake = new THREE.Mesh(
      new THREE.PlaneGeometry(600, 520),
      new THREE.MeshStandardMaterial({
        map: waterTex,
        color: 0x2a8e99,
        roughness: 0.24,
        metalness: 0.14,
        transparent: true,
        opacity: 0.9,
      }),
    );
    lake.rotation.x = -Math.PI / 2;
    lake.position.y = waterY;
    root.add(lake);

    const grassMat = new THREE.MeshStandardMaterial({ color: 0x3e6e38, roughness: 0.96, metalness: 0.0 });
    const bankMat = new THREE.MeshStandardMaterial({ color: 0xb79f7d, roughness: 0.95, metalness: 0.0 });
    const creamMat = new THREE.MeshStandardMaterial({ color: 0xf2eadb, roughness: 0.9, metalness: 0.0 });
    const terraMat = new THREE.MeshStandardMaterial({ color: 0xb4533c, roughness: 0.88, metalness: 0.0 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6f4e37, roughness: 0.92, metalness: 0.0 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd9a93d, roughness: 0.35, metalness: 0.72 });

    // Distant lush embankment walls around the huge 448m × 368m water world
    for (const [bx, bz, bw, bd] of [
      [0, -210, 540, 42],
      [0, 210, 540, 42],
      [-250, 0, 42, 464],
      [250, 0, 42, 464],
    ] as const) {
      const bank = new THREE.Mesh(new THREE.BoxGeometry(bw, 5.2, bd), grassMat);
      bank.position.set(bx, waterY + 2.0, bz);
      root.add(bank);
    }

    // Far Assam hillside silhouettes ringing the 2× horizon
    const hillMat = new THREE.MeshStandardMaterial({ color: 0x3b5f42, roughness: 0.98, metalness: 0.0 });
    for (let i = 0; i < 20; i++) {
      const ang = (i / 20) * Math.PI * 2;
      const hill = new THREE.Mesh(new THREE.ConeGeometry(68 + (i % 3) * 22, 36 + (i % 4) * 14, 7), hillMat);
      hill.position.set(Math.sin(ang) * 335, waterY + 14, Math.cos(ang) * 290);
      root.add(hill);
    }

    // South Boarding Timber Pier & Return Gate (visual only — zero blocking collider!)
    const pier = new THREE.Mesh(new THREE.BoxGeometry(12, 0.55, 22), woodMat);
    pier.position.set(0, waterY + 0.45, 174);
    root.add(pier);
    const pierTex = makeSignTexture('RETURN TO GHAT [E]', 'DIGHALIPUKHURI PARK', '#123e46', '#2dd4bf');
    textures.push(pierTex);
    const pierSign = new THREE.Mesh(new THREE.BoxGeometry(8.5, 1.8, 0.22), new THREE.MeshBasicMaterial({ map: pierTex }));
    pierSign.position.set(0, waterY + 5.2, 180);
    pierSign.rotation.y = Math.PI;
    root.add(pierSign);

    const exit = buildExitHalo(0, waterY + 0.04, 162, 'Exit Boat World', 0x2dd4bf, textures);
    root.add(exit.group);

    // Helper: create scenic lake islets (NO blocking colliders — glide freely around & through channels!)
    const isletTreeSpots: Array<{ x: number; z: number; scale: number; tint: number }> = [];
    const buildIslet = (cx: number, cz: number, r: number, addGazebo = false) => {
      const stoneBase = new THREE.Mesh(new THREE.CylinderGeometry(r + 1.0, r + 2.8, 1.3, 20), bankMat);
      stoneBase.position.set(cx, waterY + 0.15, cz);
      root.add(stoneBase);
      const lawn = new THREE.Mesh(new THREE.CylinderGeometry(r, r + 0.6, 0.6, 20), grassMat);
      lawn.position.set(cx, waterY + 0.85, cz);
      root.add(lawn);
      if (addGazebo) {
        const plinth = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 7.4, 0.65, 8), creamMat);
        plinth.position.set(cx, waterY + 1.45, cz);
        root.add(plinth);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 5.4, 8), creamMat);
          col.position.set(cx + Math.cos(a) * 5.8, waterY + 4.4, cz + Math.sin(a) * 5.8);
          root.add(col);
        }
        const roof = new THREE.Mesh(new THREE.ConeGeometry(8.2, 4.2, 8), terraMat);
        roof.position.set(cx, waterY + 8.9, cz);
        root.add(roof);
        const finial = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 10), brassMat);
        finial.position.set(cx, waterY + 11.2, cz);
        root.add(finial);
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffe49e }));
        lamp.position.set(cx, waterY + 6.1, cz);
        root.add(lamp);
        const gLight = new THREE.PointLight(0xffd27a, 1.5, 42);
        gLight.position.set(cx, waterY + 5.8, cz);
        root.add(gLight);
      }
    };

    // 6 Scenic Islets across the expanded 2× lake
    buildIslet(0, -20, 18.0, true);       // Central Grand Lotus Island Gazebo
    buildIslet(68, -36, 11.0, false);     // Eastern Lily Islet
    buildIslet(-112, 42, 13.5, false);    // Western Duck Cove Islet
    buildIslet(108, -94, 12.5, false);    // North-East Heron Islet
    buildIslet(-104, -88, 12.0, false);   // North-West Koi Atoll
    buildIslet(96, 76, 11.5, false);      // South-East Lotus Bank

    // High, wide arched wooden footbridge you can glide right underneath in your boat!
    const bridgeSegs = 13;
    for (let i = 0; i < bridgeSegs; i++) {
      const t = i / (bridgeSegs - 1);
      const bx = 18 + t * 39;
      const bz = -24 - t * 9.5;
      const archY = waterY + 2.0 + Math.sin(t * Math.PI) * 5.2;
      const plank = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.3, 3.8), woodMat);
      plank.position.set(bx, archY, bz);
      plank.rotation.y = 0.24;
      root.add(plank);
    }

    // Instanced shoreline & islet trees (220 trees!)
    for (let i = 0; i < 200; i++) {
      const side = i % 4;
      const spread = ((i * 37) % 100) / 100;
      let tx = 0;
      let tz = 0;
      if (side === 0) { tx = -224 + spread * 448; tz = -196 - ((i * 19) % 18); }
      else if (side === 1) { tx = -224 + spread * 448; tz = 196 + ((i * 23) % 18); }
      else if (side === 2) { tx = -236 - ((i * 17) % 18); tz = -184 + spread * 368; }
      else { tx = 236 + ((i * 13) % 18); tz = -184 + spread * 368; }
      isletTreeSpots.push({ x: tx, z: tz, scale: 1.5 + (i % 5) * 0.35, tint: i % 6 === 0 ? 2 : i % 2 === 0 ? 0 : 1 });
    }
    for (const [tx, tz, sc, tint] of [
      [-11, -14, 1.35, 2], [10, -28, 1.3, 0], [66, -38, 1.35, 1], [-114, 40, 1.4, 0],
      [-108, 48, 1.1, 2], [110, -90, 1.4, 1], [-102, -86, 1.35, 2], [98, 78, 1.3, 0],
    ] as const) {
      isletTreeSpots.push({ x: tx, z: tz, scale: sc, tint });
    }
    {
      const trunkGeo = new THREE.CylinderGeometry(0.28, 0.5, 5.2, 6);
      trunkGeo.translate(0, 2.6, 0);
      const crownGeo = new THREE.DodecahedronGeometry(4.2, 1);
      crownGeo.scale(1.2, 0.78, 1.2);
      crownGeo.translate(0, 6.8, 0);
      const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshStandardMaterial({ color: 0x5c4b3b, roughness: 0.96 }), isletTreeSpots.length);
      const crowns = new THREE.InstancedMesh(crownGeo, new THREE.MeshStandardMaterial({ roughness: 0.92 }), isletTreeSpots.length);
      const m4 = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const p = new THREE.Vector3();
      const sc = new THREE.Vector3();
      const col = new THREE.Color();
      const palette = [0x355c32, 0x456b38, 0xc24c28];
      isletTreeSpots.forEach((tr, idx) => {
        q.identity();
        p.set(tr.x, waterY + 0.7, tr.z);
        sc.set(tr.scale, tr.scale * (0.9 + (idx % 3) * 0.1), tr.scale);
        m4.compose(p, q, sc);
        trunks.setMatrixAt(idx, m4);
        crowns.setMatrixAt(idx, m4);
        col.setHex(palette[tr.tint] ?? 0x355c32);
        crowns.setColorAt(idx, col);
      });
      trunks.instanceMatrix.needsUpdate = true;
      crowns.instanceMatrix.needsUpdate = true;
      if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
      trunks.computeBoundingSphere();
      crowns.computeBoundingSphere();
      root.add(trunks, crowns);
    }

    // Floating Jade Lily Pads & Blooming Lotus Flowers (340 pads!)
    const padSpots: Array<{ x: number; z: number; r: number; yaw: number }> = [];
    const lotusSpots: Array<{ x: number; z: number; col: number }> = [];
    const clusters = [
      { cx: -42, cz: -24, spread: 24, count: 44 },
      { cx: 36, cz: 10, spread: 22, count: 38 },
      { cx: -92, cz: 22, spread: 26, count: 42 },
      { cx: 92, cz: -72, spread: 24, count: 40 },
      { cx: -62, cz: 96, spread: 28, count: 40 },
      { cx: 98, cz: 62, spread: 26, count: 42 },
      { cx: -124, cz: -98, spread: 26, count: 46 },
      { cx: 0, cz: -104, spread: 28, count: 48 },
    ];
    let seed = 1;
    const nextRand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (const cl of clusters) {
      for (let i = 0; i < cl.count; i++) {
        const ang = nextRand() * Math.PI * 2;
        const dist = Math.sqrt(nextRand()) * cl.spread;
        const px = cl.cx + Math.cos(ang) * dist;
        const pz = cl.cz + Math.sin(ang) * dist;
        padSpots.push({ x: px, z: pz, r: 0.6 + nextRand() * 0.75, yaw: nextRand() * Math.PI * 2 });
        if (nextRand() > 0.56) {
          const cols = [0xf472b6, 0xfbcfe8, 0xfde68a, 0xec4899];
          lotusSpots.push({ x: px, z: pz, col: cols[Math.floor(nextRand() * cols.length)] });
        }
      }
    }
    {
      const padGeo = new THREE.CylinderGeometry(1, 1, 0.04, 10, 1, false, 0, Math.PI * 1.84);
      const pads = new THREE.InstancedMesh(padGeo, new THREE.MeshStandardMaterial({ color: 0x2e7d47, roughness: 0.78 }), padSpots.length);
      const m4 = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const p = new THREE.Vector3();
      const sc = new THREE.Vector3();
      const yAxis = new THREE.Vector3(0, 1, 0);
      padSpots.forEach((ps, idx) => {
        q.setFromAxisAngle(yAxis, ps.yaw);
        p.set(ps.x, waterY + 0.03, ps.z);
        sc.set(ps.r, 1, ps.r);
        m4.compose(p, q, sc);
        pads.setMatrixAt(idx, m4);
      });
      pads.instanceMatrix.needsUpdate = true;
      pads.computeBoundingSphere();
      root.add(pads);
    }
    if (lotusSpots.length > 0) {
      const petalGeo = new THREE.ConeGeometry(0.42, 0.54, 7);
      petalGeo.rotateX(Math.PI);
      const lotuses = new THREE.InstancedMesh(petalGeo, new THREE.MeshStandardMaterial({ roughness: 0.65 }), lotusSpots.length);
      const m4 = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const p = new THREE.Vector3();
      const sc = new THREE.Vector3(1, 1, 1);
      const col = new THREE.Color();
      lotusSpots.forEach((ls, idx) => {
        q.identity();
        p.set(ls.x, waterY + 0.28, ls.z);
        m4.compose(p, q, sc);
        lotuses.setMatrixAt(idx, m4);
        col.setHex(ls.col);
        lotuses.setColorAt(idx, col);
      });
      lotuses.instanceMatrix.needsUpdate = true;
      if (lotuses.instanceColor) lotuses.instanceColor.needsUpdate = true;
      lotuses.computeBoundingSphere();
      root.add(lotuses);
    }

    // Cattail reeds around all 6 islets (200 reeds!)
    {
      const reedCount = 200;
      const reedGeo = new THREE.CylinderGeometry(0.035, 0.06, 2.6, 5);
      reedGeo.translate(0, 1.3, 0);
      const reeds = new THREE.InstancedMesh(reedGeo, new THREE.MeshStandardMaterial({ color: 0x4c7c3e, roughness: 0.9 }), reedCount);
      const m4 = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const p = new THREE.Vector3();
      const sc = new THREE.Vector3();
      const isletList = [
        { x: 0, z: -20, r: 19.5 }, { x: 68, z: -36, r: 12.2 }, { x: -112, z: 42, r: 14.8 },
        { x: 108, z: -94, r: 13.8 }, { x: -104, z: -88, r: 13.2 }, { x: 96, z: 76, r: 12.8 },
      ];
      for (let i = 0; i < reedCount; i++) {
        const isl = isletList[i % isletList.length];
        const a = nextRand() * Math.PI * 2;
        const dist = isl.r + nextRand() * 2.0;
        p.set(isl.x + Math.cos(a) * dist, waterY - 0.15, isl.z + Math.sin(a) * dist);
        q.setFromEuler(new THREE.Euler((nextRand() - 0.5) * 0.22, nextRand() * Math.PI, (nextRand() - 0.5) * 0.22));
        const s = 0.8 + nextRand() * 0.6;
        sc.set(1, s, 1);
        m4.compose(p, q, sc);
        reeds.setMatrixAt(i, m4);
      }
      reeds.instanceMatrix.needsUpdate = true;
      reeds.computeBoundingSphere();
      root.add(reeds);
    }

    // 1. Koi Fish Schools (40 swimming & leaping koi + splash rings!)
    const koiList: Array<{ grp: THREE.Group; tail: THREE.Mesh; splash: THREE.Mesh; cx: number; cz: number; rx: number; rz: number; speed: number; phase: number; jumpPeriod: number; jumpOffset: number }> = [];
    const koiPalette = [0xf97316, 0xfbbf24, 0xef4444, 0xfff7ed, 0xfb923c];
    const splashGeo = new THREE.RingGeometry(0.24, 0.58, 18).rotateX(-Math.PI / 2);
    const koiClusters = [
      { cx: -52, cz: 62 }, { cx: 52, cz: 64 }, { cx: -38, cz: -88 },
      { cx: 82, cz: 14 }, { cx: -110, cz: -28 }, { cx: 24, cz: -102 },
    ];
    for (let i = 0; i < 40; i++) {
      const kc = koiClusters[i % koiClusters.length];
      const fg = new THREE.Group();
      const fCol = koiPalette[i % koiPalette.length];
      const fMat = new THREE.MeshStandardMaterial({ color: fCol, emissive: fCol, emissiveIntensity: 0.14, roughness: 0.4 });
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 6), fMat);
      body.scale.set(0.65, 0.52, 2.0);
      fg.add(body);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.48, 4), fMat);
      tail.rotation.x = Math.PI / 2;
      tail.position.z = -0.68;
      fg.add(tail);
      const splash = new THREE.Mesh(
        splashGeo,
        new THREE.MeshBasicMaterial({ color: 0xe6fbff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }),
      );
      splash.position.y = waterY + 0.05;
      root.add(splash, fg);
      koiList.push({
        grp: fg, tail, splash,
        cx: kc.cx + (nextRand() - 0.5) * 18,
        cz: kc.cz + (nextRand() - 0.5) * 18,
        rx: 8 + nextRand() * 14,
        rz: 7 + nextRand() * 12,
        speed: (0.45 + nextRand() * 0.4) * (i % 2 === 0 ? 1 : -1),
        phase: nextRand() * Math.PI * 2,
        jumpPeriod: 6 + nextRand() * 8,
        jumpOffset: nextRand() * 10,
      });
    }

    // 2. Graceful White Swans (16 in pairs!)
    const swanMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65 });
    const beakMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.5 });
    const buildSwan = (): THREE.Group => {
      const sg = new THREE.Group();
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.75, 10, 8), swanMat);
      body.scale.set(0.85, 0.62, 1.45);
      body.position.y = 0.3;
      sg.add(body);
      for (const wx of [-0.5, 0.5]) {
        const wing = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), swanMat);
        wing.scale.set(0.32, 0.52, 1.15);
        wing.position.set(wx, 0.52, -0.05);
        sg.add(wing);
      }
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.17, 1.25, 7), swanMat);
      neck.position.set(0, 1.0, 0.84);
      neck.rotation.x = 0.24;
      sg.add(neck);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 8, 8), swanMat);
      head.position.set(0, 1.6, 1.04);
      sg.add(head);
      const beak = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.36, 6), beakMat);
      beak.rotation.x = Math.PI / 2;
      beak.position.set(0, 1.56, 1.32);
      sg.add(beak);
      return sg;
    };
    const swanList: Array<{ grp: THREE.Group; cx: number; cz: number; rx: number; rz: number; speed: number; phase: number }> = [];
    for (const [cx, cz, rx, rz, spd] of [
      [-22, 74, 28, 18, 0.14], [44, 48, 26, 20, -0.12], [-58, -54, 32, 20, 0.11],
      [60, -104, 28, 18, -0.15], [0, -104, 40, 22, 0.1], [-128, 10, 26, 22, 0.13],
      [124, -18, 28, 22, -0.14], [0, 112, 34, 18, 0.12],
    ] as const) {
      for (const offset of [0, 0.28]) {
        const s = buildSwan();
        root.add(s);
        swanList.push({ grp: s, cx, cz, rx: rx + offset * 8, rz: rz + offset * 6, speed: spd, phase: offset * 3 });
      }
    }

    // 3. Playful Ducks (24 ducks across the lake!)
    const duckGreen = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.6 });
    const duckBrown = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85 });
    const duckBodyLight = new THREE.MeshStandardMaterial({ color: 0xd6cfc2, roughness: 0.82 });
    const duckBeak = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.5 });
    const buildDuck = (isDrake: boolean): THREE.Group => {
      const dg = new THREE.Group();
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 6), isDrake ? duckBodyLight : duckBrown);
      body.scale.set(0.85, 0.62, 1.32);
      body.position.y = 0.2;
      dg.add(body);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 8, 6), isDrake ? duckGreen : duckBrown);
      head.position.set(0, 0.52, 0.4);
      dg.add(head);
      const beak = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.06, 0.24), duckBeak);
      beak.position.set(0, 0.48, 0.62);
      dg.add(beak);
      return dg;
    };
    const duckList: Array<{ grp: THREE.Group; cx: number; cz: number; rx: number; rz: number; speed: number; phase: number }> = [];
    for (let i = 0; i < 24; i++) {
      const d = buildDuck(i % 2 === 0);
      root.add(d);
      const homes = [{ cx: -104, cz: 76 }, { cx: 96, cz: 50 }, { cx: -120, cz: -78 }, { cx: 112, cz: -66 }];
      const h = homes[i % homes.length];
      duckList.push({
        grp: d,
        cx: h.cx + (nextRand() - 0.5) * 26,
        cz: h.cz + (nextRand() - 0.5) * 26,
        rx: 9 + nextRand() * 14,
        rz: 9 + nextRand() * 14,
        speed: (0.28 + nextRand() * 0.24) * (i % 2 === 0 ? 1 : -1),
        phase: nextRand() * Math.PI * 2,
      });
    }

    // 4. Overhead Soaring White Egrets (12 birds!)
    const birdList: Array<{ grp: THREE.Group; lw: THREE.Mesh; rw: THREE.Mesh; cx: number; cz: number; r: number; h: number; spd: number; phase: number }> = [];
    const birdMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, side: THREE.DoubleSide });
    for (let i = 0; i < 12; i++) {
      const bg = new THREE.Group();
      const torso = new THREE.Mesh(new THREE.ConeGeometry(0.2, 1.0, 5), birdMat);
      torso.rotation.x = Math.PI / 2;
      bg.add(torso);
      const lw = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 0.46), birdMat);
      lw.position.set(-0.9, 0, 0);
      lw.rotation.x = -Math.PI / 2;
      bg.add(lw);
      const rw = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 0.46), birdMat);
      rw.position.set(0.9, 0, 0);
      rw.rotation.x = -Math.PI / 2;
      bg.add(rw);
      root.add(bg);
      birdList.push({
        grp: bg, lw, rw,
        cx: ((i % 4) - 1.5) * 58,
        cz: (Math.floor(i / 4) - 1) * 54 - 12,
        r: 34 + (i % 4) * 16,
        h: 20 + (i % 5) * 3.5,
        spd: 0.2 + (i % 3) * 0.06,
        phase: i * 0.7,
      });
    }

    // 5. Ambient Cruising Swan & Duck Pedalo Boats (10 colorful pedalos sharing the 2× lake!)
    const pedaloList: Array<{ grp: THREE.Group; paddles: THREE.Mesh[]; cx: number; cz: number; rx: number; rz: number; spd: number; phase: number }> = [];
    const buildAmbientPedalo = (kind: 'swan' | 'duck'): { grp: THREE.Group; paddles: THREE.Mesh[] } => {
      const pg = new THREE.Group();
      const bodyHex = kind === 'swan' ? 0xf8fafc : 0xfacc15;
      const billHex = kind === 'swan' ? 0xea580c : 0xf97316;
      const canopyHex = kind === 'swan' ? 0xfbcfe8 : 0x38bdf8;
      const bodyMat = new THREE.MeshStandardMaterial({ color: bodyHex, roughness: 0.5, metalness: 0.05 });
      const billMat = new THREE.MeshStandardMaterial({ color: billHex, roughness: 0.48 });
      const hull = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.6, 3.8), bodyMat);
      hull.position.y = 0.3;
      pg.add(hull);
      for (const wx of [-0.8, 0.8]) {
        const wing = new THREE.Mesh(new THREE.SphereGeometry(0.65, 8, 6), bodyMat);
        wing.scale.set(0.32, 0.58, 1.4);
        wing.position.set(wx, 0.58, -0.1);
        pg.add(wing);
      }
      if (kind === 'swan') {
        const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.22, 1.75, 8), bodyMat);
        neck.position.set(0, 1.2, 1.56);
        neck.rotation.x = 0.18;
        pg.add(neck);
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 8), bodyMat);
        head.position.set(0, 2.08, 1.74);
        pg.add(head);
        const beak = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.45, 6), billMat);
        beak.rotation.x = Math.PI / 2;
        beak.position.set(0, 2.02, 2.1);
        pg.add(beak);
      } else {
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), bodyMat);
        head.position.set(0, 1.1, 1.52);
        pg.add(head);
        const bill = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.15, 0.52), billMat);
        bill.position.set(0, 1.0, 2.08);
        pg.add(bill);
      }
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.1, 1.95), new THREE.MeshStandardMaterial({ color: canopyHex, roughness: 0.8 }));
      canopy.position.set(0, 1.92, -0.35);
      pg.add(canopy);
      const paddles: THREE.Mesh[] = [];
      const paddleMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 });
      for (const px of [-1.0, 1.0]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.15, 8), paddleMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(px, 0.25, -0.2);
        pg.add(wheel);
        paddles.push(wheel);
      }
      return { grp: pg, paddles };
    };
    for (const [kind, cx, cz, rx, rz, spd, phase] of [
      ['swan', -40, 96, 42, 24, 0.16, 0.2], ['duck', 64, 82, 38, 26, -0.18, 1.5],
      ['swan', -132, -26, 30, 42, 0.14, 2.8], ['duck', 128, -22, 34, 38, -0.15, 4.1],
      ['swan', 24, -118, 48, 24, 0.13, 5.2], ['duck', -72, -112, 36, 24, -0.17, 0.9],
      ['swan', -48, 18, 28, 22, 0.15, 2.1], ['duck', 52, 8, 26, 22, -0.16, 3.4],
      ['swan', 132, 92, 28, 24, 0.12, 4.8], ['duck', -142, 86, 30, 22, -0.14, 0.5],
    ] as const) {
      const ped = buildAmbientPedalo(kind);
      root.add(ped.grp);
      pedaloList.push({ grp: ped.grp, paddles: ped.paddles, cx, cz, rx, rz, spd, phase });
    }

    animatedObjects.push((t) => {
      waterTex.offset.x = t * 0.015;
      waterTex.offset.y = Math.sin(t * 0.12) * 0.04;
      for (const k of koiList) {
        const ang = k.phase + t * k.speed;
        const x = k.cx + Math.cos(ang) * k.rx;
        const z = k.cz + Math.sin(ang) * k.rz;
        const dx = -Math.sin(ang) * k.rx * k.speed;
        const dz = Math.cos(ang) * k.rz * k.speed;
        const cycle = (t + k.jumpOffset) % k.jumpPeriod;
        let y = waterY - 0.02 + Math.sin(t * 3 + k.phase) * 0.04;
        let pitch = 0;
        if (cycle < 0.72) {
          const u = cycle / 0.72;
          y = waterY + Math.sin(u * Math.PI) * 1.6;
          pitch = -Math.cos(u * Math.PI) * 0.65;
          const sm = k.splash.material as THREE.MeshBasicMaterial;
          if (u < 0.2 || u > 0.8) {
            k.splash.position.set(x, waterY + 0.06, z);
            k.splash.scale.setScalar(0.9 + (u > 0.8 ? u - 0.8 : u) * 8.0);
            sm.opacity = 0.65;
          } else {
            sm.opacity = 0;
          }
        } else if (cycle < 1.35) {
          const u = (cycle - 0.72) / 0.63;
          k.splash.scale.setScalar(1.3 + u * 3.0);
          (k.splash.material as THREE.MeshBasicMaterial).opacity = (1 - u) * 0.45;
        } else {
          (k.splash.material as THREE.MeshBasicMaterial).opacity = 0;
        }
        k.grp.position.set(x, y, z);
        k.grp.rotation.order = 'YXZ';
        k.grp.rotation.y = Math.atan2(dx, dz);
        k.grp.rotation.x = pitch;
        k.tail.rotation.y = Math.sin(t * 11 + k.phase) * 0.42;
      }
      for (const s of swanList) {
        const ang = s.phase + t * s.speed;
        s.grp.position.set(s.cx + Math.cos(ang) * s.rx, waterY + Math.sin(t * 2.1 + s.phase) * 0.06, s.cz + Math.sin(ang) * s.rz);
        s.grp.rotation.y = Math.atan2(-Math.sin(ang) * s.rx * s.speed, Math.cos(ang) * s.rz * s.speed);
      }
      for (const d of duckList) {
        const ang = d.phase + t * d.speed;
        d.grp.position.set(d.cx + Math.cos(ang) * d.rx, waterY + Math.sin(t * 3.4 + d.phase) * 0.05, d.cz + Math.sin(ang) * d.rz);
        d.grp.rotation.y = Math.atan2(-Math.sin(ang) * d.rx * d.speed, Math.cos(ang) * d.rz * d.speed);
      }
      for (const b of birdList) {
        const ang = b.phase + t * b.spd;
        b.grp.position.set(b.cx + Math.cos(ang) * b.r, b.h + Math.sin(t * 1.2 + b.phase) * 1.5, b.cz + Math.sin(ang) * b.r);
        b.grp.rotation.y = Math.atan2(-Math.sin(ang) * b.r * b.spd, Math.cos(ang) * b.r * b.spd);
        const flap = Math.sin(t * 5.8 + b.phase * 2) * 0.55;
        b.lw.rotation.z = flap;
        b.rw.rotation.z = -flap;
      }
      for (const p of pedaloList) {
        const ang = p.phase + t * p.spd;
        p.grp.position.set(p.cx + Math.cos(ang) * p.rx, waterY + Math.sin(t * 2.0 + p.phase) * 0.05, p.cz + Math.sin(ang) * p.rz);
        p.grp.rotation.y = Math.atan2(-Math.sin(ang) * p.rx * p.spd, Math.cos(ang) * p.rz * p.spd);
        for (const pw of p.paddles) pw.rotation.x = t * 4.2 * Math.sign(p.spd);
      }
    });

    // 6. Floating Checkpoint Buoys spread across the expansive 2× lake
    const buoyDefs = [
      { id: 'buoy_lotus_channel', label: 'Lotus Channel Buoy', x: -34, z: 88 },
      { id: 'buoy_duck_cove', label: 'Duck Cove Loop', x: -94, z: 62 },
      { id: 'buoy_west_garden', label: 'West Lotus Garden', x: -58, z: -32 },
      { id: 'buoy_north_heron', label: 'North Heron Turn', x: 26, z: -102 },
      { id: 'buoy_east_bridge', label: 'Eastern Bridge Gate', x: 96, z: -26 },
      { id: 'buoy_pier_finish', label: 'South Pier Finish', x: 22, z: 102 },
    ];
    const checkpoints = buoyDefs.map((bd) => {
      const cg = new THREE.Group();
      cg.position.set(bd.x, waterY + 0.05, bd.z);
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(5.5, 6.8, 28).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: 0x06b6d4, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false }),
      );
      ring.position.y = 0.06;
      cg.add(ring);
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(5.6, 5.6, 12.0, 20, 1, true),
        new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false }),
      );
      beam.position.y = 6.0;
      cg.add(beam);
      const floatBase = new THREE.Mesh(
        new THREE.CylinderGeometry(0.7, 0.95, 0.9, 10),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.55 }),
      );
      floatBase.position.set(0, 0.45, 0);
      cg.add(floatBase);
      const topBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 8), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
      topBeacon.position.set(0, 1.3, 0);
      cg.add(topBeacon);
      cg.visible = false;
      root.add(cg);
      return { id: bd.id, label: bd.label, x: bd.x, z: bd.z, radius: 8.5, group: cg, ring };
    });

    const wildlifeSpecies = [
      { id: 'koi_fish', label: 'Golden Koi Fish', x: -52, z: 62, radius: 34 },
      { id: 'white_swans', label: 'White Swans', x: -22, z: 74, radius: 34 },
      { id: 'mallard_ducks', label: 'Wild Duck Raft', x: -104, z: 76, radius: 36 },
      { id: 'white_egrets', label: 'Soaring Egrets', x: 108, z: -94, radius: 40 },
    ];

    return {
      id,
      group: root,
      groundY: waterY,
      bounds,
      spawn: { x: 0, y: waterY, z: 140, yaw: Math.PI },
      exitGate: { x: 0, z: 162, radius: 8.5 },
      exitRing: exit.ring,
      exitBeam: exit.beam,
      colliders, // ZERO blocking island/bridge colliders — total boating freedom!
      bgHex: 0xaedcf0,
      fogHex: 0xb7dfea,
      fogDensity: 0.0012,
      checkpoints,
      wildlifeSpecies,
      zones: [
        { id: 'lotus_island', label: 'Grand Lotus Island Gazebo', subtitle: 'Center of the 2× Dighalipukhuri Lake — open everywhere!', x: 0, z: -20, radius: 32 },
        { id: 'koi_sanctuary', label: 'Koi Fish Sanctuary', subtitle: 'Watch golden & calico koi leap across the water', x: -52, z: 62, radius: 28 },
        { id: 'duck_cove', label: 'Duck Cove', subtitle: 'Wild ducks & swans gliding through lotus beds', x: -104, z: 76, radius: 32 },
        { id: 'heron_islet', label: 'Heron Islet', subtitle: 'North-east wetland refuge under soaring egrets', x: 108, z: -94, radius: 32 },
      ],
      update: (t) => animatedObjects.forEach((fn) => fn(t)),
      dispose: () => textures.forEach((tx) => tx.dispose()),
    };
  }

  if (id === 'brahmaputra_ferry') {
    const bounds = { minX: -260, maxX: 260, minZ: -210, maxZ: 210 };
    // Mighty Brahmaputra River expanse — zero blocking walls anywhere!
    const river = new THREE.Mesh(
      new THREE.PlaneGeometry(760, 680),
      new THREE.MeshStandardMaterial({
        color: 0x1a5c6b,
        roughness: 0.24,
        metalness: 0.16,
      }),
    );
    river.rotation.x = -Math.PI / 2;
    river.position.y = groundY - 0.06;
    root.add(river);

    // Distant Nilachal & North Bank Assam Hills framing the mighty river
    const hillMat = new THREE.MeshStandardMaterial({ color: 0x3d5c42, roughness: 0.96 });
    for (let i = 0; i < 18; i++) {
      const ang = (i / 18) * Math.PI * 2;
      const dist = i % 2 === 0 ? 310 : 345;
      const h = new THREE.Mesh(new THREE.ConeGeometry(46 + (i % 4) * 14, 34 + (i % 3) * 12, 7), hillMat);
      h.position.set(Math.sin(ang) * dist, 10, Math.cos(ang) * dist);
      root.add(h);
    }

    // Iconic Umananda (Peacock) Island centered in the Brahmaputra (no blocking collider!)
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x73695e, roughness: 0.95 });
    const islandGrass = new THREE.MeshStandardMaterial({ color: 0x3f6e44, roughness: 0.96 });
    const templeMat = new THREE.MeshStandardMaterial({ color: 0xf4e3b8, roughness: 0.85 });
    const domeMat = new THREE.MeshStandardMaterial({ color: 0xd9a93d, roughness: 0.36, metalness: 0.65 });
    const islBase = new THREE.Mesh(new THREE.CylinderGeometry(24, 34, 6.2, 14), rockMat);
    islBase.position.set(0, 1.4, -24);
    root.add(islBase);
    const islTop = new THREE.Mesh(new THREE.CylinderGeometry(21, 25, 2.2, 14), islandGrass);
    islTop.position.set(0, 5.1, -24);
    root.add(islTop);
    const shrine = new THREE.Mesh(new THREE.BoxGeometry(9.5, 5.2, 9.5), templeMat);
    shrine.position.set(0, 8.6, -24);
    root.add(shrine);
    const shikhara = new THREE.Mesh(new THREE.ConeGeometry(6.2, 9.8, 12), domeMat);
    shikhara.position.set(0, 16.0, -24);
    root.add(shikhara);
    for (const [tx, tz] of [[-12, -16], [13, -18], [-11, -33], [12, -31], [0, -10]]) {
      addTree(root, tx, tz, 1.35, 0x335c36);
    }

    // Passing Assam IWT Ferries & Wooden Country Boats cruising the wide river
    const ferryMat1 = new THREE.MeshStandardMaterial({ color: 0x1e6f5c, roughness: 0.62 });
    const ferryMat2 = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.62 });
    const cabinMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.8 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6f4324, roughness: 0.92 });
    const cruiseBoats: Array<{ grp: THREE.Group; cx: number; cz: number; rx: number; rz: number; speed: number; phase: number }> = [];
    for (let i = 0; i < 6; i++) {
      const bg = new THREE.Group();
      const isFerry = i < 3;
      if (isFerry) {
        const hull = new THREE.Mesh(new THREE.BoxGeometry(4.8, 1.4, 14), i % 2 === 0 ? ferryMat1 : ferryMat2);
        hull.position.y = 0.45;
        bg.add(hull);
        const cab = new THREE.Mesh(new THREE.BoxGeometry(4.0, 2.2, 9.2), cabinMat);
        cab.position.set(0, 2.0, -0.3);
        bg.add(cab);
      } else {
        const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.65, 6.8, 8), woodMat);
        hull.rotation.x = Math.PI / 2;
        hull.scale.set(1.0, 1.0, 0.5);
        hull.position.y = 0.2;
        bg.add(hull);
      }
      root.add(bg);
      cruiseBoats.push({
        grp: bg,
        cx: i % 2 === 0 ? 0 : (i - 3) * 45,
        cz: -24,
        rx: 68 + i * 24,
        rz: 52 + i * 18,
        speed: (isFerry ? 0.14 : 0.11) * (i % 2 === 0 ? 1 : -1),
        phase: (i / 6) * Math.PI * 2,
      });
    }

    // Swimming Brahmaputra Gangetic Dolphins (soft arched pink-slate leaps!)
    const dolphinMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.1 });
    const dolphins: Array<{ grp: THREE.Group; cx: number; cz: number; phase: number; speed: number }> = [];
    for (let i = 0; i < 16; i++) {
      const dg = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 1.6, 4, 8), dolphinMat);
      body.rotation.x = Math.PI / 2;
      dg.add(body);
      root.add(dg);
      const a = (i / 16) * Math.PI * 2;
      dolphins.push({
        grp: dg,
        cx: Math.cos(a) * (95 + (i % 3) * 35),
        cz: -24 + Math.sin(a) * (85 + (i % 3) * 28),
        phase: i * 0.9,
        speed: 0.9 + (i % 3) * 0.25,
      });
    }

    // Soaring River Gulls & Egrets circling Umananda Island
    const birdMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, side: THREE.DoubleSide });
    const birds: Array<{ grp: THREE.Group; wl: THREE.Mesh; wr: THREE.Mesh; phase: number; r: number; h: number }> = [];
    for (let i = 0; i < 20; i++) {
      const bg = new THREE.Group();
      const wl = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.32), birdMat);
      wl.position.x = -0.55;
      const wr = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.32), birdMat);
      wr.position.x = 0.55;
      bg.add(wl, wr);
      root.add(bg);
      birds.push({
        grp: bg,
        wl,
        wr,
        phase: (i / 20) * Math.PI * 2,
        r: 45 + (i % 4) * 34,
        h: 14 + (i % 3) * 6,
      });
    }

    animatedObjects.push((t) => {
      for (const cb of cruiseBoats) {
        const a = t * cb.speed + cb.phase;
        const x = cb.cx + Math.cos(a) * cb.rx;
        const z = cb.cz + Math.sin(a) * cb.rz;
        cb.grp.position.set(x, Math.sin(t * 1.6 + cb.phase) * 0.08, z);
        cb.grp.rotation.y = Math.atan2(-Math.sin(a) * cb.rx * cb.speed, Math.cos(a) * cb.rz * cb.speed);
      }
      for (const dl of dolphins) {
        const u = (t * dl.speed + dl.phase) % 6.0;
        if (u < 1.2) {
          const arc = Math.sin((u / 1.2) * Math.PI);
          dl.grp.visible = true;
          dl.grp.position.set(dl.cx + u * 5.0, -0.3 + arc * 1.7, dl.cz);
          dl.grp.rotation.z = (0.5 - u / 1.2) * 0.9;
        } else {
          dl.grp.visible = false;
        }
      }
      for (const bd of birds) {
        const a = t * 0.24 + bd.phase;
        bd.grp.position.set(Math.cos(a) * bd.r, bd.h + Math.sin(t * 1.2 + bd.phase) * 1.8, -24 + Math.sin(a) * bd.r * 0.78);
        bd.grp.rotation.y = Math.atan2(-Math.sin(a), Math.cos(a) * 0.78);
        const flap = Math.sin(t * 7.2 + bd.phase) * 0.45;
        bd.wl.rotation.z = flap;
        bd.wr.rotation.z = -flap;
      }
    });

    // 6 open-water river checkpoint buoys around Umananda Island
    const buoyDefs = [
      { id: 'river_south_channel', label: 'South Channel Approach', x: -32, z: 108 },
      { id: 'river_east_ferry', label: 'East Ferry Crossing', x: 96, z: 48 },
      { id: 'river_north_bank', label: 'Rajaduar North Bank', x: 48, z: -124 },
      { id: 'river_umananda_west', label: 'Umananda West Turn', x: -92, z: -98 },
      { id: 'river_dolphin_cove', label: 'Dolphin Cove', x: -138, z: 32 },
      { id: 'river_ghat_return', label: 'Kachari Ghat Finish', x: 24, z: 122 },
    ];
    const checkpoints = buoyDefs.map((bd) => {
      const grp = new THREE.Group();
      grp.position.set(bd.x, groundY + 0.08, bd.z);
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(4.2, 5.4, 28),
        new THREE.MeshBasicMaterial({ color: 0x06b6d4, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false }),
      );
      ring.rotation.x = -Math.PI / 2;
      grp.add(ring);
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(1.4, 2.2, 16, 12, 1, true),
        new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false }),
      );
      beam.position.y = 8;
      grp.add(beam);
      grp.visible = false;
      root.add(grp);
      return { id: bd.id, label: bd.label, x: bd.x, z: bd.z, radius: 9.5, group: grp, ring, beam };
    });

    const wildlifeSpecies = [
      { id: 'river_dolphins', label: 'Gangetic River Dolphins', x: -110, z: 18, radius: 42 },
      { id: 'umananda_gulls', label: 'Umananda River Gulls', x: 0, z: -24, radius: 44 },
      { id: 'ferry_fleet', label: 'Assam IWT Ferry Fleet', x: 96, z: -20, radius: 42 },
      { id: 'country_boats', label: 'Traditional Country Boats', x: -72, z: -102, radius: 40 },
    ];

    const exit = buildExitHalo(0, groundY, 178, 'Return to Kachari Ferry Ghat', 0x22d3ee, textures);
    root.add(exit.group);

    return {
      id,
      group: root,
      groundY,
      bounds,
      spawn: { x: 0, y: groundY + 0.04, z: 152, yaw: Math.PI },
      exitGate: { x: 0, z: 178, radius: 10 },
      exitRing: exit.ring,
      exitBeam: exit.beam,
      colliders: [],
      checkpoints,
      wildlifeSpecies,
      bgHex: 0xaed4e8,
      fogHex: 0xb7dbe8,
      fogDensity: 0.00095,
      update: (t) => animatedObjects.forEach((fn) => fn(t)),
      dispose: () => textures.forEach((tx) => tx.dispose()),
    };
  }


  if (id === 'river_heritage') {
    const bounds = { minX: -70, maxX: 70, minZ: -60, maxZ: 60 };
    const stoneTex = makeCheckerStoneTexture('#c8baa2', '#b9aa90', 64);
    stoneTex.repeat.set(28, 24);
    textures.push(stoneTex);
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(156, 136),
      new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.92 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = groundY;
    root.add(ground);

    // Panoramic Brahmaputra River overlook strip along the north edge
    const riverStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(156, 36),
      new THREE.MeshStandardMaterial({ color: 0x1a5f70, roughness: 0.18, metalness: 0.25 }),
    );
    riverStrip.rotation.x = -Math.PI / 2;
    riverStrip.position.set(0, groundY + 0.03, -44);
    root.add(riverStrip);

    const lawn = new THREE.Mesh(
      new THREE.PlaneGeometry(126, 74),
      new THREE.MeshStandardMaterial({ color: 0x366b3a, roughness: 0.95 }),
    );
    lawn.rotation.x = -Math.PI / 2;
    lawn.position.set(0, groundY + 0.02, 12);
    root.add(lawn);

    // Restored 1850 Old DC Bungalow (Scottish-colonial elevated wooden structure)
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c3b23, roughness: 0.85 });
    const creamMat = new THREE.MeshStandardMaterial({ color: 0xf5ecd9, roughness: 0.8 });
    const tealRoof = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.62, metalness: 0.16 });
    const warmWin = new THREE.MeshBasicMaterial({ color: 0xffe4a0 });

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(28, 1.4, 18), woodMat);
    plinth.position.set(0, groundY + 0.7, -4);
    root.add(plinth);
    const hall = new THREE.Mesh(new THREE.BoxGeometry(22, 5.2, 12.5), creamMat);
    hall.position.set(0, groundY + 4.0, -4);
    root.add(hall);
    for (const wx of [-7, -2.4, 2.4, 7]) {
      for (const wz of [-10.3, 2.3]) {
        const w = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.3, 0.16), warmWin);
        w.position.set(wx, groundY + 4.1, wz);
        root.add(w);
      }
    }
    const roof = new THREE.Mesh(new THREE.ConeGeometry(19.5, 4.4, 4), tealRoof);
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1.22, 1, 0.82);
    roof.position.set(0, groundY + 8.8, -4);
    root.add(roof);

    // Riverfront Heritage Cafe Terrace (east side)
    const cafeDeck = new THREE.Mesh(new THREE.BoxGeometry(20, 0.4, 14), woodMat);
    cafeDeck.position.set(34, groundY + 0.2, -16);
    root.add(cafeDeck);
    const cafeTex = makeSignTexture('RIVERFRONT CAFE', 'OLD DC BUNGALOW VERANDAH', '#0c4a3e', '#f59e0b');
    textures.push(cafeTex);
    const cafeSign = new THREE.Mesh(new THREE.BoxGeometry(8.5, 2.0, 0.2), new THREE.MeshBasicMaterial({ map: cafeTex }));
    cafeSign.position.set(34, groundY + 4.2, -10);
    root.add(cafeSign);

    // Open-air Amphitheatre steps (west side)
    for (let s = 0; s < 4; s++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(16, 0.55, 2.2), new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.9 }));
      step.position.set(-34, groundY + 0.28 + s * 0.55, -8 + s * 2.2);
      root.add(step);
    }

    // 10 strolling visitors across the hilltop deck & art garden
    const visitors: Array<{ grp: THREE.Group; phase: number; rx: number; rz: number }> = [];
    const cols = [0xf472b6, 0x38bdf8, 0xfbbf24, 0x4ade80, 0xe879f9];
    for (let i = 0; i < 10; i++) {
      const vg = new THREE.Group();
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.6, 0.24), new THREE.MeshStandardMaterial({ color: cols[i % cols.length], roughness: 0.85 }));
      torso.position.y = 1.0;
      vg.add(torso);
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.7, 0.2), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 }));
      leg.position.y = 0.35;
      vg.add(leg);
      const hd = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), new THREE.MeshStandardMaterial({ color: 0xbc8860, roughness: 0.85 }));
      hd.position.y = 1.48;
      vg.add(hd);
      root.add(vg);
      visitors.push({ grp: vg, phase: (i / 10) * Math.PI * 2, rx: 18 + (i % 3) * 10, rz: 14 + (i % 2) * 8 });
    }
    animatedObjects.push((t) => {
      for (const v of visitors) {
        const a = t * 0.14 + v.phase;
        v.grp.position.set(Math.cos(a) * v.rx, groundY + 0.04 + Math.abs(Math.sin(t * 4.2 + v.phase)) * 0.04, 10 + Math.sin(a) * v.rz);
        v.grp.rotation.y = Math.atan2(-Math.sin(a) * v.rx, Math.cos(a) * v.rz);
      }
    });

    const plaques = [
      {
        id: 'barphukanar_tila',
        x: -10,
        z: 18,
        radius: 5.0,
        title: 'Barphukanar Tila · 1671',
        year: 'Ahom Heritage',
        body: 'From this strategic hillock overlooking the Brahmaputra, legendary Ahom general Lachit Barphukan coordinated the defense of Guwahati leading to the decisive Battle of Saraighat in 1671.',
      },
      {
        id: 'old_dc_bungalow',
        x: 10,
        z: 18,
        radius: 5.0,
        title: 'Old DC Bungalow · 1850',
        year: 'Restored 2021',
        body: 'Constructed as the official residence of the Deputy Commissioner of Kamrup in 1850, this Scottish-style colonial bungalow now welcomes guests with riverfront galleries, a heritage café, and panoramic sunset decks.',
      },
    ];
    for (const pl of plaques) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.1, 0.5), woodMat);
      post.position.set(pl.x, groundY + 0.55, pl.z);
      root.add(post);
      const board = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.72, 0.08), new THREE.MeshStandardMaterial({ color: 0xd4a238, metalness: 0.7, roughness: 0.35 }));
      board.position.set(pl.x, groundY + 1.25, pl.z);
      board.rotation.x = -0.35;
      root.add(board);
    }

    const exit = buildExitHalo(0, groundY, 44, 'Exit River Heritage Centre', 0xf472b6, textures);
    root.add(exit.group);

    return {
      id,
      group: root,
      groundY,
      bounds,
      spawn: { x: 0, y: groundY + 0.05, z: 34, yaw: Math.PI },
      exitGate: { x: 0, z: 44, radius: 5.2 },
      exitRing: exit.ring,
      exitBeam: exit.beam,
      colliders: [],
      plaques,
      zones: [
        { id: 'rh_bungalow', label: 'Old DC Bungalow', subtitle: 'Historic 1850 timber colonial verandah', x: 0, z: -4, radius: 18 },
        { id: 'rh_cafe', label: 'Riverfront Heritage Cafe', subtitle: 'Overlooking the Brahmaputra valley', x: 34, z: -16, radius: 16 },
      ],
      bgHex: 0xc2d8e4,
      fogHex: 0xc7dce8,
      fogDensity: 0.0028,
      update: (t) => animatedObjects.forEach((fn) => fn(t)),
      dispose: () => textures.forEach((tx) => tx.dispose()),
    };
  }

  if (id === 'assam_museum') {
    const bounds = { minX: -70, maxX: 70, minZ: -60, maxZ: 60 };
    const tileTex = makeCheckerStoneTexture('#dfd5c3', '#cfc2ab', 64);
    tileTex.repeat.set(28, 24);
    textures.push(tileTex);
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(156, 136),
      new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.94 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = groundY;
    root.add(ground);

    const lawn = new THREE.Mesh(
      new THREE.PlaneGeometry(122, 60),
      new THREE.MeshStandardMaterial({ color: 0x3b763e, roughness: 0.96 }),
    );
    lawn.rotation.x = -Math.PI / 2;
    lawn.position.set(0, groundY + 0.02, 18);
    root.add(lawn);

    // Grand colonial cream-and-ochre Assam State Museum gallery wing
    const creamMat = new THREE.MeshStandardMaterial({ color: 0xf4ecd8, roughness: 0.8 });
    const ochreMat = new THREE.MeshStandardMaterial({ color: 0xc99652, roughness: 0.82 });
    const terracotta = new THREE.MeshStandardMaterial({ color: 0xb4532a, roughness: 0.82 });
    const hall = new THREE.Mesh(new THREE.BoxGeometry(58, 9.5, 22), creamMat);
    hall.position.set(0, groundY + 4.75, -24);
    root.add(hall);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(44, 5.2, 4), ochreMat);
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1.24, 1, 0.56);
    roof.position.set(0, groundY + 12.1, -24);
    root.add(roof);
    for (let px = -22; px <= 22; px += 7.3) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.58, 8.8, 10), ochreMat);
      col.position.set(px, groundY + 4.4, -12.6);
      root.add(col);
    }
    const mTex = makeSignTexture('ASSAM STATE MUSEUM', 'ESTABLISHED 1940 · GUWAHATI', '#2b1e12', '#f59e0b');
    textures.push(mTex);
    const mSign = new THREE.Mesh(new THREE.BoxGeometry(12, 2.5, 0.25), new THREE.MeshBasicMaterial({ map: mTex }));
    mSign.position.set(0, groundY + 8.0, -12.5);
    root.add(mSign);

    // Sculpture Courtyard & Nehru Park inspired Folk-Dance Terracotta Statues
    for (const [sx, sz, h] of [
      [-24, 10, 3.2], [-14, 18, 2.8], [14, 18, 3.1], [24, 10, 2.9], [0, 8, 3.6],
    ] as const) {
      const ped = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.0, 2.4), new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85 }));
      ped.position.set(sx, groundY + 0.5, sz);
      root.add(ped);
      const fig = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.65, h, 8), terracotta);
      fig.position.set(sx, groundY + 1.0 + h * 0.5, sz);
      root.add(fig);
    }

    // 10 strolling museum visitors
    const visitors: Array<{ grp: THREE.Group; phase: number; ox: number; oz: number }> = [];
    for (let i = 0; i < 10; i++) {
      const vg = new THREE.Group();
      const tMat = new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? 0x2563eb : 0xd97706, roughness: 0.85 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.6, 0.24), tMat);
      body.position.y = 1.0;
      vg.add(body);
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.7, 0.2), new THREE.MeshStandardMaterial({ color: 0x1e293b }));
      leg.position.y = 0.35;
      vg.add(leg);
      const hd = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), new THREE.MeshStandardMaterial({ color: 0xb98258 }));
      hd.position.y = 1.48;
      vg.add(hd);
      root.add(vg);
      visitors.push({ grp: vg, phase: i * 0.7, ox: -30 + (i % 5) * 15, oz: i < 5 ? -2 : 20 });
    }
    animatedObjects.push((t) => {
      for (const v of visitors) {
        v.grp.position.set(v.ox + Math.sin(t * 0.3 + v.phase) * 5.2, groundY + 0.04, v.oz);
        v.grp.rotation.y = Math.cos(t * 0.3 + v.phase) >= 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      }
    });

    const plaques = [
      {
        id: 'assam_museum_1940',
        x: -10,
        z: 2,
        radius: 5.0,
        title: 'Assam State Museum · 1940',
        year: 'Founded by Kamarupa Anusandhan Samiti',
        body: 'Home to stone and bronze sculptures from ancient Kamarupa (7th–12th century CE), Ahom copper-plate inscriptions, ivory crafts, traditional masks of Majuli, and reconstructed tribal dwellings.',
      },
      {
        id: 'nehru_park_dances',
        x: 10,
        z: 2,
        radius: 5.0,
        title: 'Folk Dances of Assam',
        year: 'Living Heritage',
        body: 'Celebrating the cultural spirit depicted across Pan Bazar’s Nehru Park—including energetic Bohag Bihu, graceful Sattriya, Ojapali storytelling, and tea-tribe Jhumair dances.',
      },
    ];
    for (const pl of plaques) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.1, 0.5), ochreMat);
      post.position.set(pl.x, groundY + 0.55, pl.z);
      root.add(post);
      const board = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.72, 0.08), new THREE.MeshStandardMaterial({ color: 0xd4a238, metalness: 0.7, roughness: 0.35 }));
      board.position.set(pl.x, groundY + 1.25, pl.z);
      board.rotation.x = -0.35;
      root.add(board);
    }

    const exit = buildExitHalo(0, groundY, 44, 'Exit Assam State Museum', 0xfbbf24, textures);
    root.add(exit.group);

    return {
      id,
      group: root,
      groundY,
      bounds,
      spawn: { x: 0, y: groundY + 0.05, z: 34, yaw: Math.PI },
      exitGate: { x: 0, z: 44, radius: 5.2 },
      exitRing: exit.ring,
      exitBeam: exit.beam,
      colliders: [],
      plaques,
      zones: [
        { id: 'am_gallery', label: 'Colonial Main Gallery', subtitle: '7th–12th c. sculptures & Ahom royal artifacts', x: 0, z: -20, radius: 22 },
        { id: 'am_courtyard', label: 'Folk-Dance Sculpture Garden', subtitle: 'Celebrating Bihu, Ojapali & Jhumair traditions', x: 0, z: 14, radius: 20 },
      ],
      bgHex: 0xddd4c1,
      fogHex: 0xd9cfc0,
      fogDensity: 0.0028,
      update: (t) => animatedObjects.forEach((fn) => fn(t)),
      dispose: () => textures.forEach((tx) => tx.dispose()),
    };
  }

  // guwahati_station — Expanded 160m × 104m Guwahati Junction (Platforms 1 & 2, foot overbridge,
  // animated Indian Railways Express Train, heritage diesel loco, 14 strolling passengers/porters, 2 plaques)
  const bounds = { minX: -80, maxX: 80, minZ: -52, maxZ: 52 };
  const platTex = makeCheckerStoneTexture('#b9b6af', '#a8a49c', 64);
  platTex.repeat.set(36, 22);
  textures.push(platTex);

  const platMat = new THREE.MeshStandardMaterial({ map: platTex, roughness: 0.94, metalness: 0.0 });
  const ballastMat = new THREE.MeshStandardMaterial({ color: 0x45433f, roughness: 0.98, metalness: 0.0 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0x7b828a, roughness: 0.45, metalness: 0.72 });
  const sleeperMat = new THREE.MeshStandardMaterial({ color: 0x5c5349, roughness: 0.95 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x465460, roughness: 0.72, metalness: 0.38 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xcfd6dc, roughness: 0.84, metalness: 0.14 });
  const coachBlue = new THREE.MeshStandardMaterial({ color: 0x1d4b7a, roughness: 0.58, metalness: 0.18 });
  const coachCream = new THREE.MeshStandardMaterial({ color: 0xebe3d2, roughness: 0.78, metalness: 0.04 });
  const coachSilver = new THREE.MeshStandardMaterial({ color: 0xbac2c8, roughness: 0.52, metalness: 0.32 });
  const locoRed = new THREE.MeshStandardMaterial({ color: 0xa62c22, roughness: 0.52, metalness: 0.22 });
  const locoYellow = new THREE.MeshStandardMaterial({ color: 0xe6b42c, roughness: 0.62, metalness: 0.12 });
  const winDark = new THREE.MeshStandardMaterial({ color: 0x1e2c38, roughness: 0.25, metalness: 0.55 });
  const benchWood = new THREE.MeshStandardMaterial({ color: 0x6f4a2e, roughness: 0.86 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4a238, roughness: 0.36, metalness: 0.72 });
  const yellowMat = new THREE.MeshBasicMaterial({ color: 0xeab308 });

  // Full open station base slab (zero trapped curbs so players roam everywhere freely)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(176, 120), platMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = groundY;
  root.add(floor);

  // Subtle elevated visual platform slabs (flush low profile for smooth walking across platforms)
  const plat1 = new THREE.Mesh(new THREE.BoxGeometry(164, 0.14, 46), platMat);
  plat1.position.set(0, groundY + 0.07, 25);
  root.add(plat1);
  const plat2 = new THREE.Mesh(new THREE.BoxGeometry(164, 0.14, 28), platMat);
  plat2.position.set(0, groundY + 0.07, -36);
  root.add(plat2);

  // Yellow tactile safety stripes along Platform 1 & Platform 2 edges
  for (const sy of [2.9, -22.9]) {
    const stripe = new THREE.Mesh(new THREE.PlaneGeometry(160, 0.78), yellowMat);
    stripe.rotation.x = -Math.PI / 2;
    stripe.position.set(0, groundY + 0.16, sy);
    root.add(stripe);
  }

  // Twin broad-gauge ballast beds + sleepers + iron rails (Track 1 z=-4.5, Track 2 z=-16.5)
  for (const tz of [-4.5, -16.5]) {
    const ballast = new THREE.Mesh(new THREE.BoxGeometry(176, 0.08, 7.6), ballastMat);
    ballast.position.set(0, groundY + 0.02, tz);
    root.add(ballast);
    for (const rz of [tz - 1.25, tz + 1.25]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(176, 0.12, 0.14), railMat);
      rail.position.set(0, groundY + 0.1, rz);
      root.add(rail);
    }
    for (let sx = -76; sx <= 76; sx += 3.2) {
      const sleeper = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.06, 3.3), sleeperMat);
      sleeper.position.set(sx, groundY + 0.05, tz);
      root.add(sleeper);
    }
  }

  // Helper to construct a detailed Indian Railways diesel loco or coach
  const buildCoach = (isLoco: boolean, livery: 'express' | 'heritage') => {
    const g = new THREE.Group();
    const len = isLoco ? 16.4 : 18.2;
    const h = isLoco ? 3.7 : 3.5;
    const w = 3.25;
    const bodyMat = isLoco
      ? (livery === 'express' ? locoRed : new THREE.MeshStandardMaterial({ color: 0x2a5443, roughness: 0.56, metalness: 0.2 }))
      : (livery === 'express' ? coachBlue : new THREE.MeshStandardMaterial({ color: 0x7c2d23, roughness: 0.62, metalness: 0.12 }));

    const body = new THREE.Mesh(new THREE.BoxGeometry(len, h, w), bodyMat);
    body.position.y = 0.72 + h * 0.5;
    g.add(body);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(len - 0.1, 0.34, w - 0.18), coachSilver);
    roof.position.y = 0.72 + h + 0.14;
    g.add(roof);

    // Iconic cream / yellow belt stripe
    const band = new THREE.Mesh(
      new THREE.BoxGeometry(len + 0.06, 0.68, w + 0.06),
      isLoco ? locoYellow : coachCream,
    );
    band.position.y = isLoco ? 1.82 : 2.3;
    g.add(band);

    // Windows along both sides
    const winCount = isLoco ? 2 : 7;
    for (let wi = 0; wi < winCount; wi++) {
      const wx = isLoco ? (wi === 0 ? -len * 0.34 : len * 0.34) : -len * 0.38 + wi * (len * 0.76 / (winCount - 1));
      const ww = isLoco ? 1.8 : 1.35;
      const wh = isLoco ? 0.9 : 0.88;
      for (const side of [-1, 1]) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(ww, wh, 0.08), winDark);
        win.position.set(wx, 2.75, side * (w * 0.5 + 0.02));
        g.add(win);
      }
    }

    // Twin wheel bogies
    const bogieMat = new THREE.MeshStandardMaterial({ color: 0x1d2024, roughness: 0.82 });
    for (const bx of [-len * 0.31, len * 0.31]) {
      const bogie = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.68, 2.4), bogieMat);
      bogie.position.set(bx, 0.42, 0);
      g.add(bogie);
    }

    if (isLoco) {
      // Glowing front headlight cone indicator on +X nose
      const lamp = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.32, 0.14, 12),
        new THREE.MeshBasicMaterial({ color: 0xfff5be }),
      );
      lamp.rotation.z = Math.PI / 2;
      lamp.position.set(len * 0.5 + 0.06, 3.15, 0);
      g.add(lamp);
      const cowcatcher = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.62, 2.8), locoYellow);
      cowcatcher.position.set(len * 0.5 + 0.18, 0.6, 0);
      g.add(cowcatcher);
    }
    return g;
  };

  // Animated Indian Railways Express Train on Track 1 (z = -4.5): glides in, pauses at Platform 1, departs east
  const expressTrain = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const isLoco = i === 4;
    const c = buildCoach(isLoco, 'express');
    c.position.x = -38 + i * 19.1;
    expressTrain.add(c);
  }
  expressTrain.position.set(-140, groundY + 0.06, -4.5);
  root.add(expressTrain);

  // Stationary Heritage Diesel Loco + 3 maroon/cream coaches on Track 2 (z = -16.5, east side)
  for (let i = 0; i < 4; i++) {
    const isLoco = i === 0;
    const c = buildCoach(isLoco, 'heritage');
    if (isLoco) c.rotation.y = Math.PI;
    c.position.set(-10 + i * 19.2, groundY + 0.06, -16.5);
    root.add(c);
  }

  // Twin arched platform canopies + hanging Guwahati Junction signs
  const addPlatformCanopy = (cz: number, label: string, sub: string) => {
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(128, 0.42, 18), roofMat);
    canopy.position.set(0, groundY + 8.6, cz);
    root.add(canopy);
    const truss = new THREE.Mesh(new THREE.BoxGeometry(128, 0.6, 0.8), steelMat);
    truss.position.set(0, groundY + 8.1, cz);
    root.add(truss);
    for (let px = -56; px <= 56; px += 18.6) {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 8.6, 8), steelMat);
      pillar.position.set(px, groundY + 4.3, cz);
      root.add(pillar);
    }
    for (const sx of [-28, 28]) {
      const stnTex = makeSignTexture(label, sub, '#e3b128', '#15191d', '#15191d');
      textures.push(stnTex);
      const stnSign = new THREE.Mesh(new THREE.BoxGeometry(9.8, 2.2, 0.25), new THREE.MeshBasicMaterial({ map: stnTex }));
      stnSign.position.set(sx, groundY + 6.4, cz - (cz > 0 ? 4.2 : -4.2));
      root.add(stnSign);
    }
  };
  addPlatformCanopy(13.5, 'GUWAHATI JUNCTION', 'PLATFORM 1 · ASSAM');
  addPlatformCanopy(-34.5, 'GUWAHATI JUNCTION', 'PLATFORM 2 · NFR');

  // Grand elevated steel Foot Overbridge spanning across both tracks at x = -30
  const fobGrp = new THREE.Group();
  const fobX = -30;
  const deckY = groundY + 6.2;
  const fobDeck = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.38, 42), steelMat);
  fobDeck.position.set(fobX, deckY, -10.5);
  fobGrp.add(fobDeck);
  const fobRoof = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.24, 42.4), roofMat);
  fobRoof.position.set(fobX, deckY + 3.2, -10.5);
  fobGrp.add(fobRoof);
  for (const sx of [-2.3, 2.3]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.35, 42), steelMat);
    rail.position.set(fobX + sx, deckY + 0.85, -10.5);
    fobGrp.add(rail);
  }
  for (const pz of [8.5, -29.5]) {
    for (const px of [-2.2, 2.2]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.45, deckY, 0.45), steelMat);
      col.position.set(fobX + px, deckY * 0.5, pz);
      fobGrp.add(col);
    }
    const stairDir = pz > 0 ? 1 : -1;
    const stair = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.3, 12.2), steelMat);
    stair.position.set(fobX, deckY * 0.5, pz + stairDir * 5.2);
    stair.rotation.x = stairDir * 0.5;
    fobGrp.add(stair);
  }
  root.add(fobGrp);

  // LED Departure Board + Platform Benches on Platform 1 & 2
  const depTex = makeSignTexture('12423 RAJDHANI  ·  PF 1  12:10', '15959 KAMRUP EXP  ·  PF 2  13:05', '#101820', '#2dd4bf', '#fde047');
  textures.push(depTex);
  const depBoard = new THREE.Mesh(new THREE.BoxGeometry(10.5, 2.1, 0.35), new THREE.MeshBasicMaterial({ map: depTex }));
  depBoard.position.set(0, groundY + 6.4, 24);
  root.add(depBoard);
  for (const bx of [-48, -22, 10, 38, 56]) {
    for (const bz of [10.5, -31.5]) {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.16, 0.9), benchWood);
      seat.position.set(bx, groundY + 0.62, bz);
      root.add(seat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.56, 0.12), benchWood);
      back.position.set(bx, groundY + 0.98, bz + (bz > 0 ? 0.38 : -0.38));
      root.add(back);
    }
  }

  // Assam Chai Stall & Ticket Booking Counter on south concourse
  const chaiTex = makeSignTexture('ASSAM CHAI STALL', 'HOT LAL CHAA & SINGARA', '#2f6f5e', '#eab308');
  textures.push(chaiTex);
  const chaiKiosk = new THREE.Mesh(
    new THREE.BoxGeometry(6.8, 3.3, 3.8),
    new THREE.MeshStandardMaterial({ color: 0x2f6f5e, roughness: 0.85 }),
  );
  chaiKiosk.position.set(22, groundY + 1.65, 28);
  root.add(chaiKiosk);
  const chaiSign = new THREE.Mesh(new THREE.BoxGeometry(6.4, 1.35, 0.16), new THREE.MeshBasicMaterial({ map: chaiTex }));
  chaiSign.position.set(22, groundY + 3.65, 29.95);
  root.add(chaiSign);

  const ticketTex = makeSignTexture('TICKET COUNTER', 'UTS · RESERVED BOOKING', '#8a3428', '#f4c44e');
  textures.push(ticketTex);
  const ticketBox = new THREE.Mesh(
    new THREE.BoxGeometry(9.2, 3.6, 4.2),
    new THREE.MeshStandardMaterial({ color: 0x7c2d23, roughness: 0.86 }),
  );
  ticketBox.position.set(-22, groundY + 1.8, 28);
  root.add(ticketBox);
  const ticketSign = new THREE.Mesh(new THREE.BoxGeometry(8.6, 1.35, 0.16), new THREE.MeshBasicMaterial({ map: ticketTex }));
  ticketSign.position.set(-22, groundY + 3.85, 30.15);
  root.add(ticketSign);

  // 14 gently strolling passengers & red-shirt porters along both platforms
  const npcUnits: Array<{ grp: THREE.Group; baseZ: number; minX: number; maxX: number; speed: number; phase: number }> = [];
  const shirtHexes = [0xdc2626, 0x2563eb, 0xf5f0e6, 0xd97706, 0x0f766e, 0x7c3aed, 0xbe185d];
  for (let i = 0; i < 14; i++) {
    const isPorter = i % 4 === 0;
    const g = new THREE.Group();
    const shirtMat = new THREE.MeshStandardMaterial({ color: isPorter ? 0xc82828 : shirtHexes[i % shirtHexes.length], roughness: 0.82 });
    const legMat = new THREE.MeshStandardMaterial({ color: 0x263238, roughness: 0.88 });
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.62, 0.24), shirtMat);
    torso.position.y = 1.04;
    g.add(torso);
    const legs = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.72, 0.2), legMat);
    legs.position.y = 0.36;
    g.add(legs);
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xba845b, roughness: 0.82 }),
    );
    head.position.y = 1.52;
    g.add(head);
    if (isPorter) {
      const trunk = new THREE.Mesh(
        new THREE.BoxGeometry(0.62, 0.34, 0.42),
        new THREE.MeshStandardMaterial({ color: 0x8b4513, roughness: 0.88 }),
      );
      trunk.position.y = 1.84;
      g.add(trunk);
    }
    root.add(g);
    const onPlat2 = i >= 9;
    npcUnits.push({
      grp: g,
      baseZ: onPlat2 ? -28 - (i % 3) * 3.8 : 6.2 + (i % 4) * 3.6,
      minX: -62,
      maxX: 62,
      speed: 0.08 + (i % 5) * 0.024,
      phase: (i / 14) * Math.PI * 2,
    });
  }

  // 2 readable historical plaques
  const plaques: Array<{ id: string; x: number; z: number; radius: number; title: string; year: string; body: string }> = [
    {
      id: 'ghy_station_1897',
      x: -8.5,
      z: 24,
      radius: 4.5,
      title: 'Guwahati Junction · 1897',
      year: 'Est. 1897',
      body: 'Originally opened along the Assam Bengal Railway, Guwahati Junction links the Brahmaputra Valley directly to Kolkata, New Delhi, and Upper Assam. It serves as the primary passenger gateway for all of Northeast India.',
    },
    {
      id: 'nfr_gateway',
      x: 8.5,
      z: 24,
      radius: 4.5,
      title: 'Northeast Frontier Railway Gateway',
      year: '1958 – Present',
      body: 'Part of the historic Northeast Frontier Railway zone, iconic red-cream locomotives and express trains like the Rajdhani and Kamrup Express connect Guwahati across the Saraighat rail-cum-road bridge.',
    },
  ];
  for (const pl of plaques) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.15, 0.55), steelMat);
    post.position.set(pl.x, groundY + 0.58, pl.z);
    root.add(post);
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.72, 0.08), brassMat);
    board.position.set(pl.x, groundY + 1.25, pl.z);
    board.rotation.x = -0.35;
    root.add(board);
  }

  const exit = buildExitHalo(0, groundY, 42, 'Exit Guwahati Junction', 0x38bdf8, textures);
  root.add(exit.group);

  animatedObjects.push((t) => {
    // 44s smooth Express Train cycle: arrive (0..12s), dwell at Platform 1 (12..22s), depart east (22..34s), offstage (34..44s)
    const cycle = t % 44;
    let tx = -155;
    if (cycle < 12) {
      const p = cycle / 12;
      const ease = 1 - Math.pow(1 - p, 2.6);
      tx = -155 + ease * 155;
    } else if (cycle < 22) {
      tx = 0;
    } else if (cycle < 34) {
      const p = (cycle - 22) / 12;
      const ease = p * p * (1.8 - 0.8 * p);
      tx = ease * 165;
    } else {
      tx = 165;
    }
    expressTrain.position.x = tx;
    expressTrain.visible = cycle < 35;

    for (const npc of npcUnits) {
      const s = Math.sin(t * npc.speed + npc.phase);
      const nx = (npc.minX + npc.maxX) * 0.5 + s * ((npc.maxX - npc.minX) * 0.48);
      const dir = Math.cos(t * npc.speed + npc.phase) >= 0 ? 1 : -1;
      npc.grp.position.set(nx, groundY + 0.14 + Math.abs(Math.sin(t * 4.8 + npc.phase)) * 0.04, npc.baseZ);
      npc.grp.rotation.y = dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    }
  });

  return {
    id,
    group: root,
    groundY,
    bounds,
    spawn: { x: 0, y: groundY + 0.14, z: 34, yaw: Math.PI },
    exitGate: { x: 0, z: 42, radius: 5.0 },
    exitRing: exit.ring,
    exitBeam: exit.beam,
    colliders: [],
    plaques,
    zones: [
      { id: 'ghy_pf1', label: 'Platform 1 Concourse', subtitle: 'Watch the Express Train arrive & check the Assam Chai Stall', x: 0, z: 16, radius: 22 },
      { id: 'ghy_pf2', label: 'Platform 2 · NFR', subtitle: 'View the heritage maroon coaches across the foot overbridge', x: 0, z: -34, radius: 20 },
    ],
    bgHex: 0xb7cad8,
    fogHex: 0xb8c8d4,
    fogDensity: 0.0032,
    update: (t) => animatedObjects.forEach((fn) => fn(t)),
    dispose: () => textures.forEach((tx) => tx.dispose()),
  };
}
