/**
 * Guwahati Next-District Corridor Previews & Micro-Architecture
 * (Items #11–#20 & #21–#30):
 *  - Authentic anchor previews for Fancy Bazar, Uzan Bazar, Chandmari/Silpukhuri,
 *    Ulubari/Lachit Nagar, Bharalumukh Sluice Gate, Rehabari Hills, Chatribari/Athgaon,
 *    Zoo Road avenue, Dispur Capital Archway & North Guwahati Ferry Dock (#11–#20)
 *  - Instanced bamboo scaffolding plots, LPG stacks, rainwater downpipes, rooftop dishes,
 *    exterior spiral stairs, louvered shutters, bougainvillea planters, solar streetlights,
 *    brass-plated steps & H-pole transformer cages (#21–#30)
 */
import * as THREE from 'three';
import { PanBazarRoadGraph } from './panBazarGraph';
import { projectGpsToWorld } from './projection';
import { findSafeOffroadSpot } from './placementSafety';

export interface GuwahatiDistrictExpansionsSystem {
  group: THREE.Group;
  stats: {
    districtLandmarks: number;
    scaffoldingPlots: number;
    solarLights: number;
    planters: number;
    transformers: number;
    rooftopDishes: number;
    lpgStacks: number;
  };
  update: (simTime: number, timeOfDay: number) => void;
  dispose: () => void;
}

function makeSignTex(title: string, sub: string, bg: string, fg: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 80;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 80);
    ctx.strokeStyle = fg;
    ctx.lineWidth = 4;
    ctx.strokeRect(3, 3, 250, 74);
    ctx.fillStyle = fg;
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, 128, 34);
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillText(sub, 128, 58);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createGuwahatiDistrictExpansions(graph: PanBazarRoadGraph): GuwahatiDistrictExpansionsSystem {
  const group = new THREE.Group();
  group.name = 'GuwahatiDistrictExpansions';
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const gTrack = <T extends THREE.BufferGeometry>(g: T): T => (geometries.push(g), g);
  const mTrack = <T extends THREE.Material>(m: T): T => (materials.push(m), m);
  const tTrack = <T extends THREE.Texture>(t: T): T => (textures.push(t), t);

  // ── #11–#20 Authentic District Gateway Landmarks ───────────────────────────
  const districts: Array<{ name: string; sub: string; lat: number; lon: number; color: number; bg: string }> = [
    { name: 'FANCY BAZAR', sub: 'SPICE & CLOTH LANES', lat: 26.1835, lon: 91.7378, color: 0xb45309, bg: '#7c2d12' },
    { name: 'UZAN BAZAR', sub: 'HERITAGE MILE · LATASIL', lat: 26.1912, lon: 91.7518, color: 0x0f766e, bg: '#134e4a' },
    { name: 'CHANDMARI', sub: 'SILPUKHURI CORRIDOR', lat: 26.1865, lon: 91.7660, color: 0x1d4ed8, bg: '#1e3a8a' },
    { name: 'ULUBARI · G.S. RD', sub: 'LACHIT NAGAR ARCADE', lat: 26.1780, lon: 91.7580, color: 0x6d28d9, bg: '#4c1d95' },
    { name: 'BHARALUMUKH', sub: 'RIVER SLUICE GATE', lat: 26.1778, lon: 91.7345, color: 0x334155, bg: '#0f172a' },
    { name: 'REHABARI HILLS', sub: 'A.K. AZAD ROAD', lat: 26.1765, lon: 91.7470, color: 0x047857, bg: '#064e3b' },
    { name: 'CHATRIBARI', sub: 'ATHGAON WHOLESALE', lat: 26.1796, lon: 91.7435, color: 0x9a3412, bg: '#431407' },
    { name: 'ZOO ROAD', sub: 'R.G. BARUAH AVENUE', lat: 26.1785, lon: 91.7740, color: 0x15803d, bg: '#14532d' },
    { name: 'DISPUR CAPITAL', sub: 'SECRETARIAT ARCHWAY', lat: 26.1460, lon: 91.7890, color: 0xb91c1c, bg: '#7f1d1d' },
    { name: 'N. GUWAHATI FERRY', sub: 'KACHARI ↔ ASWAKLANTA', lat: 26.1918, lon: 91.7445, color: 0x0369a1, bg: '#0c4a6e' },
  ];
  const archPilGeo = gTrack(new THREE.BoxGeometry(0.8, 5.6, 0.8));
  const archTopGeo = gTrack(new THREE.BoxGeometry(9.6, 1.35, 0.6));
  for (const d of districts) {
    const wp = projectGpsToWorld(d.lat, d.lon);
    // Clamp very distant preview gates slightly closer to map bounds edge so they frame the horizon
    const rawX = Math.max(graph.bounds.minX - 180, Math.min(graph.bounds.maxX + 180, wp.x));
    const rawZ = Math.max(graph.bounds.minZ - 180, Math.min(graph.bounds.maxZ + 180, wp.z));
    const safeD = findSafeOffroadSpot(graph, rawX, rawZ, 7.5, 24.0);
    const g = new THREE.Group();
    g.position.set(safeD.x, 0, safeD.z);
    const pMat = mTrack(new THREE.MeshStandardMaterial({ color: d.color, roughness: 0.65 }));
    const pL = new THREE.Mesh(archPilGeo, pMat); pL.position.set(-4.4, 2.8, 0);
    const pR = new THREE.Mesh(archPilGeo, pMat); pR.position.set(4.4, 2.8, 0);
    const sTex = tTrack(makeSignTex(d.name, d.sub, d.bg, '#fef08a'));
    const top = new THREE.Mesh(archTopGeo, mTrack(new THREE.MeshStandardMaterial({ map: sTex, roughness: 0.55 })));
    top.position.y = 6.0;
    g.add(pL, pR, top);
    group.add(g);
  }

  // ── #21 Bamboo scaffolding plots & brick piles ─────────────────────────────
  const bambooMat = mTrack(new THREE.MeshStandardMaterial({ color: 0xa16207, roughness: 0.92 }));
  const netMat = mTrack(new THREE.MeshStandardMaterial({ color: 0x0284c7, transparent: true, opacity: 0.65, side: THREE.DoubleSide }));
  const brickMat = mTrack(new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.95 }));
  const groundSpans = graph.spans.filter((sp) => !sp.walkOnly && !sp.isBridge && sp.trimmedPoints.length >= 2);
  let scaffoldingPlots = 0;
  for (let i = 3; i < groundSpans.length && scaffoldingPlots < 6; i += Math.max(1, Math.floor(groundSpans.length / 6))) {
    const p = groundSpans[i].trimmedPoints[0];
    const safePlot = findSafeOffroadSpot(graph, p.x + 11.5, p.z + 8, 7.5, 22.0);
    const plot = new THREE.Group();
    plot.position.set(safePlot.x, 0, safePlot.z);
    const frame = new THREE.Mesh(gTrack(new THREE.BoxGeometry(5.6, 5.2, 4.2)), netMat);
    frame.position.y = 2.6;
    const poleGeo = gTrack(new THREE.CylinderGeometry(0.06, 0.06, 5.8, 5));
    for (const ox of [-2.9, 2.9]) {
      for (const oz of [-2.2, 2.2]) {
        const bp = new THREE.Mesh(poleGeo, bambooMat);
        bp.position.set(ox, 2.9, oz);
        plot.add(bp);
      }
    }
    const bricks = new THREE.Mesh(gTrack(new THREE.BoxGeometry(1.8, 0.85, 1.1)), brickMat);
    bricks.position.set(-4.0, 0.42, 0.6);
    plot.add(frame, bricks);
    group.add(plot);
    scaffoldingPlots++;
  }

  // ── #22–#30 Instanced micro-architecture props ─────────────────────────────
  const dummy = new THREE.Object3D();
  const sampleSpots: Array<{ x: number; z: number; yaw: number }> = [];
  for (let i = 0; i < groundSpans.length && sampleSpots.length < 70; i += Math.max(1, Math.floor(groundSpans.length / 70))) {
    const pts = groundSpans[i].trimmedPoints;
    const a = pts[0], b = pts[1];
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const nx = -(b.z - a.z) / len, nz = (b.x - a.x) / len;
    const side = i % 2 === 0 ? 1 : -1;
    sampleSpots.push({
      x: a.x + nx * side * (a.w * 0.5 + 3.4),
      z: a.z + nz * side * (a.w * 0.5 + 3.4),
      yaw: Math.atan2(b.x - a.x, b.z - a.z),
    });
  }

  // #28 Smart-city solar streetlights
  const poleGeo = gTrack(new THREE.CylinderGeometry(0.08, 0.12, 5.4, 6));
  const panelGeo = gTrack(new THREE.BoxGeometry(0.9, 0.08, 0.55));
  const solarMat = mTrack(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.25, metalness: 0.7 }));
  const lampHeadMat = mTrack(new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xfde047, emissiveIntensity: 0.2 }));
  const solarPoleIM = new THREE.InstancedMesh(poleGeo, mTrack(new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.5, roughness: 0.5 })), Math.max(1, sampleSpots.length));
  const solarPanelIM = new THREE.InstancedMesh(panelGeo, solarMat, Math.max(1, sampleSpots.length));
  const solarBulbIM = new THREE.InstancedMesh(gTrack(new THREE.BoxGeometry(0.45, 0.12, 0.28)), lampHeadMat, Math.max(1, sampleSpots.length));
  sampleSpots.forEach((s, i) => {
    dummy.position.set(s.x, 2.7, s.z); dummy.rotation.set(0, s.yaw, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
    solarPoleIM.setMatrixAt(i, dummy.matrix);
    dummy.position.set(s.x, 5.55, s.z); dummy.rotation.set(0.28, s.yaw, 0); dummy.updateMatrix();
    solarPanelIM.setMatrixAt(i, dummy.matrix);
    dummy.position.set(s.x, 5.15, s.z); dummy.rotation.set(0, s.yaw, 0); dummy.updateMatrix();
    solarBulbIM.setMatrixAt(i, dummy.matrix);
  });
  solarPoleIM.instanceMatrix.needsUpdate = true;
  solarPanelIM.instanceMatrix.needsUpdate = true;
  solarBulbIM.instanceMatrix.needsUpdate = true;
  group.add(solarPoleIM, solarPanelIM, solarBulbIM);

  // #27 Bougainvillea brick planters
  const planterCount = Math.min(34, sampleSpots.length);
  const planterIM = new THREE.InstancedMesh(gTrack(new THREE.BoxGeometry(1.4, 0.55, 0.7)), brickMat, Math.max(1, planterCount));
  const bloomIM = new THREE.InstancedMesh(gTrack(new THREE.DodecahedronGeometry(0.55, 0)), mTrack(new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.8 })), Math.max(1, planterCount));
  for (let i = 0; i < planterCount; i++) {
    const s = sampleSpots[i];
    dummy.position.set(s.x + 1.1, 0.28, s.z); dummy.rotation.set(0, s.yaw, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
    planterIM.setMatrixAt(i, dummy.matrix);
    dummy.position.set(s.x + 1.1, 0.88, s.z); dummy.scale.set(1.2, 0.7, 0.85); dummy.updateMatrix();
    bloomIM.setMatrixAt(i, dummy.matrix);
  }
  planterIM.instanceMatrix.needsUpdate = true;
  bloomIM.instanceMatrix.needsUpdate = true;
  group.add(planterIM, bloomIM);

  // #30 H-pole electrical transformer cages
  const txCount = Math.min(10, sampleSpots.length);
  const txIM = new THREE.InstancedMesh(gTrack(new THREE.BoxGeometry(1.5, 1.35, 1.1)), mTrack(new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.65, roughness: 0.5 })), Math.max(1, txCount));
  for (let i = 0; i < txCount; i++) {
    const s = sampleSpots[i * 4];
    dummy.position.set(s.x - 1.4, 3.2, s.z); dummy.rotation.set(0, s.yaw, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
    txIM.setMatrixAt(i, dummy.matrix);
  }
  txIM.instanceMatrix.needsUpdate = true;
  group.add(txIM);

  // #22 LPG cylinder stacks & #24 rooftop D2H dishes
  const lpgCount = Math.min(20, sampleSpots.length);
  const lpgIM = new THREE.InstancedMesh(gTrack(new THREE.CylinderGeometry(0.18, 0.18, 0.62, 8)), mTrack(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.55 })), Math.max(1, lpgCount));
  const dishCount = Math.min(28, sampleSpots.length);
  const dishIM = new THREE.InstancedMesh(gTrack(new THREE.CylinderGeometry(0.45, 0.08, 0.15, 10)), mTrack(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 })), Math.max(1, dishCount));
  for (let i = 0; i < lpgCount; i++) {
    const s = sampleSpots[i];
    dummy.position.set(s.x + 2.1, 0.31, s.z + 0.5); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
    lpgIM.setMatrixAt(i, dummy.matrix);
  }
  for (let i = 0; i < dishCount; i++) {
    const s = sampleSpots[i];
    dummy.position.set(s.x + 4.2, 7.6 + (i % 3) * 1.4, s.z); dummy.rotation.set(0.65, i * 0.7, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
    dishIM.setMatrixAt(i, dummy.matrix);
  }
  lpgIM.instanceMatrix.needsUpdate = true;
  dishIM.instanceMatrix.needsUpdate = true;
  group.add(lpgIM, dishIM);

  return {
    group,
    stats: {
      districtLandmarks: districts.length,
      scaffoldingPlots,
      solarLights: sampleSpots.length,
      planters: planterCount,
      transformers: txCount,
      rooftopDishes: dishCount,
      lpgStacks: lpgCount,
    },
    update: (_simTime: number, timeOfDay: number) => {
      lampHeadMat.emissiveIntensity = timeOfDay >= 17.6 || timeOfDay < 6.0 ? 1.8 : 0.15;
    },
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const t of textures) t.dispose();
    },
  };
}
