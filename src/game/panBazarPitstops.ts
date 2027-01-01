/**
 * Pan Bazar roadside Pitstops (3 off-road Fuel & Service Stations + 2 Assam Chai-Ghor Repair Stops)
 * and 6 working overhead Traffic Signal Gantries at real 4-arm ground Pan Bazar junctions.
 * Every pole and canopy is mathematically offset off road asphalt so driving stays unobstructed.
 */
import * as THREE from 'three';
import { PanBazarRoadGraph } from './panBazarGraph';
import { PitstopPrompt, VehicleId } from './types';

export interface PanBazarSignal {
  id: string;
  nodeId: number;
  label: string;
  x: number;
  y: number;
  z: number;
  phaseOffset: number;
  cycleSec: number;
  ewReds: THREE.MeshBasicMaterial[];
  ewAmbers: THREE.MeshBasicMaterial[];
  ewGreens: THREE.MeshBasicMaterial[];
  nsReds: THREE.MeshBasicMaterial[];
  nsAmbers: THREE.MeshBasicMaterial[];
  nsGreens: THREE.MeshBasicMaterial[];
}

export interface PanBazarPitstopSite {
  id: string;
  kind: 'gas_station' | 'restaurant';
  name: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface PanBazarPitstopsSystem {
  group: THREE.Group;
  signals: PanBazarSignal[];
  pitstops: PanBazarPitstopSite[];
  update: (simTime: number) => void;
  findNearby: (
    x: number,
    z: number,
    speedTotal: number,
    fuelPct: number,
    damagePct: number,
    activeVehicle: VehicleId,
  ) => PitstopPrompt | null;
  dispose: () => void;
}

export function getPanBazarSignalState(
  sig: Pick<PanBazarSignal, 'phaseOffset' | 'cycleSec'>,
  simTime: number,
  axis: 'EW' | 'NS',
): 'green' | 'amber' | 'red' {
  const t = ((simTime + sig.phaseOffset) % sig.cycleSec + sig.cycleSec) % sig.cycleSec;
  const half = sig.cycleSec * 0.5;
  const greenLen = half - 3.0;
  if (axis === 'EW') {
    if (t < greenLen) return 'green';
    if (t < half) return 'amber';
    return 'red';
  }
  if (t < half) return 'red';
  if (t < half + greenLen) return 'green';
  return 'amber';
}

function makeBannerTex(title: string, sub: string, bg: string, border: string, fg = '#fff8eb'): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = border;
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, c.width - 16, c.height - 16);
  ctx.fillStyle = fg;
  ctx.font = 'bold 38px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, c.width * 0.5, 62);
  ctx.font = '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = '#fde68a';
  ctx.fillText(sub, c.width * 0.5, 98);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function minClearanceToDrivableRoads(graph: PanBazarRoadGraph, x: number, z: number): number {
  let minClear = Infinity;
  for (const sp of graph.spans) {
    if (sp.walkOnly || sp.highway === 'construction') continue;
    if (x < sp.minX - 28 || x > sp.maxX + 28 || z < sp.minZ - 28 || z > sp.maxZ + 28) continue;
    const pts = sp.trimmedPoints.length >= 2 ? sp.trimmedPoints : sp.points;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2));
      const px = a.x + dx * t;
      const pz = a.z + dz * t;
      const w = a.w + (b.w - a.w) * t;
      const clear = Math.hypot(x - px, z - pz) - w * 0.5;
      if (clear < minClear) minClear = clear;
    }
  }
  return minClear;
}

export function createPanBazarPitstops(graph: PanBazarRoadGraph): PanBazarPitstopsSystem {
  const group = new THREE.Group();
  group.name = 'pan_bazar_pitstops_and_signals';
  const textures: THREE.Texture[] = [];

  const steelMat = new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.52, metalness: 0.58 });
  const casingMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.65, metalness: 0.25 });
  const trimWhite = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.65 });
  const saffronMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.48 });
  const fuelBlueMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.52 });
  const chaiMat = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.8 });
  const chaiAwningMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.68 });

  // ── 1. 6 Working Overhead Traffic Signal Gantries at real 4-arm ground Pan Bazar junctions ──
  const preferredNodes: Array<{ nodeId: number; label: string }> = [
    { nodeId: 6876978579, label: 'Pan Bazar East Signal' },
    { nodeId: 653097081, label: 'Cotton University Crossing' },
    { nodeId: 653097078, label: 'Hem Baruah Chowk' },
    { nodeId: 10585728389, label: 'Dighalipukhuri South Signal' },
    { nodeId: 653107305, label: 'Paltan Bazar Junction' },
    { nodeId: 1299581260, label: 'K.C. Sen Road Signal' },
  ];

  const signals: PanBazarSignal[] = [];

  for (let i = 0; i < preferredNodes.length; i++) {
    const spec = preferredNodes[i];
    const junc = graph.junctions.find((j) => j.nodeId === spec.nodeId);
    if (!junc || Math.abs(junc.y) > 0.8) continue;

    // Pick a corner angle safely clear of every connected road arm
    const baseDist = Math.max(8.5, junc.radius + 3.2);
    let poleX = junc.x + baseDist * 0.72;
    let poleZ = junc.z + baseDist * 0.72;
    let bestClear = -999;
    for (let k = 0; k < 12; k++) {
      const ang = (k / 12) * Math.PI * 2 + 0.35;
      const cx = junc.x + Math.cos(ang) * baseDist;
      const cz = junc.z + Math.sin(ang) * baseDist;
      const cl = minClearanceToDrivableRoads(graph, cx, cz);
      if (cl > bestClear) {
        bestClear = cl;
        poleX = cx;
        poleZ = cz;
      }
    }

    const ewReds: THREE.MeshBasicMaterial[] = [];
    const ewAmbers: THREE.MeshBasicMaterial[] = [];
    const ewGreens: THREE.MeshBasicMaterial[] = [];
    const nsReds: THREE.MeshBasicMaterial[] = [];
    const nsAmbers: THREE.MeshBasicMaterial[] = [];
    const nsGreens: THREE.MeshBasicMaterial[] = [];

    const gantry = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 6.8, 8), steelMat);
    pole.position.set(poleX, junc.y + 3.4, poleZ);
    gantry.add(pole);

    // Overhead cantilever arm reaching toward the intersection center (stays 6.2m above road!)
    const dx = junc.x - poleX;
    const dz = junc.z - poleZ;
    const armLen = Math.min(11.5, Math.max(5.5, Math.hypot(dx, dz) * 0.85));
    const armYaw = Math.atan2(dx, dz);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, armLen), steelMat);
    arm.position.set(poleX + (dx / (Math.hypot(dx, dz) || 1)) * armLen * 0.5, junc.y + 6.45, poleZ + (dz / (Math.hypot(dx, dz) || 1)) * armLen * 0.5);
    arm.rotation.y = armYaw;
    gantry.add(arm);

    const headX = poleX + (dx / (Math.hypot(dx, dz) || 1)) * (armLen * 0.82);
    const headZ = poleZ + (dz / (Math.hypot(dx, dz) || 1)) * (armLen * 0.82);

    const addSignalHead = (rotY: number, isEW: boolean) => {
      const hg = new THREE.Group();
      hg.position.set(headX, junc.y + 5.75, headZ);
      hg.rotation.y = rotY;
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.32, 0.36), casingMat);
      hg.add(box);
      const rMat = new THREE.MeshBasicMaterial({ color: 0x451212 });
      const aMat = new THREE.MeshBasicMaterial({ color: 0x4a3408 });
      const gMat = new THREE.MeshBasicMaterial({ color: 0x0e3b24 });
      for (const [ly, mt] of [[0.4, rMat], [0, aMat], [-0.4, gMat]] as const) {
        const bulb = new THREE.Mesh(new THREE.CircleGeometry(0.145, 10), mt);
        bulb.position.set(0, ly, 0.19);
        hg.add(bulb);
      }
      gantry.add(hg);
      if (isEW) {
        ewReds.push(rMat);
        ewAmbers.push(aMat);
        ewGreens.push(gMat);
      } else {
        nsReds.push(rMat);
        nsAmbers.push(aMat);
        nsGreens.push(gMat);
      }
    };

    // Dual-sided EW & NS heads so drivers from all 4 arms read the signal cleanly
    addSignalHead(Math.PI * 0.5, true);
    addSignalHead(-Math.PI * 0.5, true);
    addSignalHead(0, false);
    addSignalHead(Math.PI, false);

    group.add(gantry);
    signals.push({
      id: `pb_sig_${spec.nodeId}`,
      nodeId: spec.nodeId,
      label: spec.label,
      x: junc.x,
      y: junc.y,
      z: junc.z,
      phaseOffset: i * 5.2,
      cycleSec: 30,
      ewReds,
      ewAmbers,
      ewGreens,
      nsReds,
      nsAmbers,
      nsGreens,
    });
  }

  // ── 2. 3 Off-Road Fuel & Service Stations + 2 Assam Chai-Ghor Repair Stops ──
  const targetSites: Array<{
    id: string;
    kind: 'gas_station' | 'restaurant';
    name: string;
    preferSpanId: string;
    fallbackX: number;
    fallbackZ: number;
  }> = [
    { id: 'pb_fuel_1', kind: 'gas_station', name: 'Pan Bazar IndianOil', preferSpanId: '51188447_0', fallbackX: 219, fallbackZ: 301 },
    { id: 'pb_fuel_2', kind: 'gas_station', name: 'B. Baruah Service Station', preferSpanId: '51188920_0', fallbackX: 952, fallbackZ: 672 },
    { id: 'pb_fuel_3', kind: 'gas_station', name: 'Hem Baruah Fuel Hub', preferSpanId: '51188929_0', fallbackX: -614, fallbackZ: -227 },
    { id: 'pb_chai_1', kind: 'restaurant', name: 'Digholi Assam Chai-Ghor', preferSpanId: '51188921_0', fallbackX: 93, fallbackZ: 511 },
    { id: 'pb_chai_2', kind: 'restaurant', name: 'Cotton Corner Chai & Garage', preferSpanId: '51188925_2', fallbackX: -405, fallbackZ: 42 },
  ];

  const pitstops: PanBazarPitstopSite[] = [];
  const usedCoords: Array<{ x: number; z: number }> = [];

  for (const cfg of targetSites) {
    const sp = graph.spans.find((s) => s.id === cfg.preferSpanId) ??
      graph.spans.find((s) => !s.walkOnly && !s.isBridge && s.highway !== 'construction' && s.width >= 7 && s.length >= 60);
    if (!sp || sp.points.length < 2) continue;

    const midIdx = Math.floor(sp.points.length * 0.5);
    const pA = sp.points[Math.max(0, midIdx - 1)];
    const pB = sp.points[Math.min(sp.points.length - 1, midIdx)];
    const tx = pB.x - pA.x;
    const tz = pB.z - pA.z;
    const tlen = Math.hypot(tx, tz) || 1;
    const nx = -tz / tlen;
    const nz = tx / tlen;
    const yaw = Math.atan2(tx, tz);
    const midX = (pA.x + pB.x) * 0.5;
    const midZ = (pA.z + pB.z) * 0.5;
    const midY = (pA.y + pB.y) * 0.5;

    // Pick whichever side has widest clearance strictly off road asphalt
    let bestX = midX + nx * (sp.width * 0.5 + 9.5);
    let bestZ = midZ + nz * (sp.width * 0.5 + 9.5);
    let bestScore = -999;
    for (const side of [1, -1]) {
      for (const offset of [sp.width * 0.5 + 8.5, sp.width * 0.5 + 12.5, sp.width * 0.5 + 16.5]) {
        const cx = midX + nx * side * offset;
        const cz = midZ + nz * side * offset;
        if (usedCoords.some((u) => Math.hypot(u.x - cx, u.z - cz) < 80)) continue;
        const cl = minClearanceToDrivableRoads(graph, cx, cz);
        if (cl >= 4.2 && cl > bestScore) {
          bestScore = cl;
          bestX = cx;
          bestZ = cz;
        }
      }
    }
    usedCoords.push({ x: bestX, z: bestZ });

    const siteGrp = new THREE.Group();
    siteGrp.position.set(bestX, midY, bestZ);
    siteGrp.rotation.y = yaw;

    // Ground service halo ring visible from the road
    const haloColor = cfg.kind === 'gas_station' ? 0xf97316 : 0xeab308;
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(4.2, 5.2, 24),
      new THREE.MeshBasicMaterial({ color: haloColor, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false }),
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.08;
    siteGrp.add(halo);

    if (cfg.kind === 'gas_station') {
      const pad = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.14, 12.5), new THREE.MeshStandardMaterial({ color: 0x3b4046, roughness: 0.9 }));
      pad.position.y = 0.04;
      siteGrp.add(pad);
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.48, 12.0), trimWhite);
      canopy.position.y = 5.2;
      siteGrp.add(canopy);
      const fascia = new THREE.Mesh(new THREE.BoxGeometry(8.36, 0.56, 12.16), saffronMat);
      fascia.position.y = 5.55;
      siteGrp.add(fascia);
      const blueBand = new THREE.Mesh(new THREE.BoxGeometry(8.32, 0.24, 12.12), fuelBlueMat);
      blueBand.position.y = 4.98;
      siteGrp.add(blueBand);
      for (const [px, pz] of [[-3.1, -4.8], [3.1, -4.8], [-3.1, 4.8], [3.1, 4.8]] as const) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 5.2, 8), trimWhite);
        col.position.set(px, 2.6, pz);
        siteGrp.add(col);
      }
      for (const pz of [-2.4, 2.4]) {
        const pump = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.85, 0.65), saffronMat);
        pump.position.set(0, 0.95, pz);
        siteGrp.add(pump);
      }
      const bTex = makeBannerTex(cfg.name.toUpperCase(), 'PETROL · DIESEL · AIR · [B]', '#1e3a8a', '#f97316');
      if (bTex) {
        textures.push(bTex);
        const sign = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.6, 8.6), new THREE.MeshBasicMaterial({ map: bTex }));
        sign.position.set(-4.15, 5.4, 0);
        siteGrp.add(sign);
        const sign2 = sign.clone();
        sign2.position.x = 4.15;
        siteGrp.add(sign2);
      }
    } else {
      const stall = new THREE.Mesh(new THREE.BoxGeometry(6.4, 3.2, 8.8), chaiMat);
      stall.position.y = 1.6;
      siteGrp.add(stall);
      const awning = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.34, 9.8), chaiAwningMat);
      awning.position.set(0, 3.4, 0);
      siteGrp.add(awning);
      const cTex = makeBannerTex(cfg.name.toUpperCase(), 'HOT ASSAM CHAI · QUICK REPAIR · [B]', '#451a03', '#f59e0b');
      if (cTex) {
        textures.push(cTex);
        const sign = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.5, 7.6), new THREE.MeshBasicMaterial({ map: cTex }));
        sign.position.set(-3.3, 4.1, 0);
        siteGrp.add(sign);
        const sign2 = sign.clone();
        sign2.position.x = 3.3;
        siteGrp.add(sign2);
      }
    }

    group.add(siteGrp);
    pitstops.push({
      id: cfg.id,
      kind: cfg.kind,
      name: cfg.name,
      x: bestX,
      y: midY,
      z: bestZ,
      yaw,
    });
  }

  const update = (simTime: number) => {
    for (const sig of signals) {
      const ew = getPanBazarSignalState(sig, simTime, 'EW');
      const ns = getPanBazarSignalState(sig, simTime, 'NS');
      for (const m of sig.ewReds) m.color.setHex(ew === 'red' ? 0xff2b2b : 0x3b1212);
      for (const m of sig.ewAmbers) m.color.setHex(ew === 'amber' ? 0xffc122 : 0x3e2d08);
      for (const m of sig.ewGreens) m.color.setHex(ew === 'green' ? 0x22e56b : 0x0c3420);
      for (const m of sig.nsReds) m.color.setHex(ns === 'red' ? 0xff2b2b : 0x3b1212);
      for (const m of sig.nsAmbers) m.color.setHex(ns === 'amber' ? 0xffc122 : 0x3e2d08);
      for (const m of sig.nsGreens) m.color.setHex(ns === 'green' ? 0x22e56b : 0x0c3420);
    }
  };

  const findNearby = (
    x: number,
    z: number,
    speedTotal: number,
    fuelPct: number,
    damagePct: number,
    activeVehicle: VehicleId,
  ): PitstopPrompt | null => {
    if (speedTotal > 12) return null;
    for (const site of pitstops) {
      const d = Math.hypot(x - site.x, z - site.z);
      if (d > 22) continue;
      if (site.kind === 'gas_station') {
        if (activeVehicle === 'foot') continue;
        if (fuelPct >= 98 && damagePct <= 2) continue;
        return {
          id: site.id,
          kind: 'gas_station',
          name: site.name,
          costInr: 40,
          actionLabel: 'Refuel & Service · ₹40',
        };
      }
      return {
        id: site.id,
        kind: 'restaurant',
        name: site.name,
        costInr: 25,
        actionLabel: 'Assam Chai & Tune-Up · ₹25',
      };
    }
    return null;
  };

  const dispose = () => {
    textures.forEach((tx) => tx.dispose());
    group.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh) m.geometry?.dispose?.();
    });
  };

  return { group, signals, pitstops, update, findNearby, dispose };
}
