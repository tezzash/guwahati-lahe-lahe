/**
 * Explorable Guwahati Landmark Zones & Illuminated City Icons:
 *  - Riverfront Ghat Promenade: stepped sandstone embankments, extra moored ferry boats & glowing heritage lamps
 *  - Saraighat-Inspired Suspension Bridge: monumental twin H-towers, parabolic cables, truss deck & amber night lights
 *  - Western Hilltop Temple Complex (Nilachal Hill): grand stepped pathway, red-and-gold architecture, torana arches & lookout terrace
 *  - Multi-Lane Commercial Highway Flyover & Glowing Under-Flyover Markets (GS Road corridor)
 *  - Busy Railway Junction Hub: second illuminated overhead footbridge, lit platform canopies, signal gantry & parked wagons
 *  - Accurate Pan Bazar Zone Classifier driving sleek GTA-style neighborhood popup banners
 */
import * as THREE from 'three';
import type { PanBazarRoadGraph } from './panBazarGraph';
import type { GuwahatiRailNetworkSystem } from './guwahatiRailNetwork';
import { projectGpsToWorld } from './projection';

export interface PanBazarZoneInfo {
  id: string;
  tagline: string;
}

export interface PanBazarPassportZone {
  id: string;
  tagline: string;
  bonusInr: number;
}

export const PAN_BAZAR_PASSPORT_ZONES: PanBazarPassportZone[] = [
  { id: 'Pan Bazar', tagline: 'Cotton University, Dighalipukhuri & bookshop heartland', bonusInr: 100 },
  { id: 'Brahmaputra Riverfront', tagline: 'Ghat promenade, moored ferries & river views', bonusInr: 120 },
  { id: 'Uzan Bazar', tagline: 'Heritage Assam-type lanes overlooking the Brahmaputra', bonusInr: 120 },
  { id: 'Fancy Bazar', tagline: 'Wholesale spice lanes, cloth markets & river ghats', bonusInr: 120 },
  { id: 'Railway Junction', tagline: 'Guwahati Jn tracks, platforms & overhead footbridges', bonusInr: 120 },
  { id: 'GS Road', tagline: 'Commercial flyovers & bustling evening markets', bonusInr: 130 },
  { id: 'Nilachal Foothills', tagline: 'Stepped approach to the western hilltop temple complex', bonusInr: 150 },
];

export function getPanBazarZoneAt(
  x: number,
  z: number,
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number },
): PanBazarZoneInfo {
  const rx = (x - bounds.minX) / Math.max(1, bounds.maxX - bounds.minX);
  const rz = (z - bounds.minZ) / Math.max(1, bounds.maxZ - bounds.minZ);

  if (z < -690 || (rx < 0.25 && z < -310)) {
    return {
      id: 'Brahmaputra Riverfront',
      tagline: 'Ghat promenade · Moored ferries & Saraighat Bridge views',
    };
  }
  if (x < bounds.minX + 180 && z > -260 && z < 480) {
    return {
      id: 'Nilachal Foothills',
      tagline: 'Stepped approach to the western hilltop temple complex',
    };
  }
  if (rx < 0.36 && rz < 0.56) {
    return {
      id: 'Fancy Bazar',
      tagline: 'Wholesale spice lanes, bustling cloth markets & river ghats',
    };
  }
  if (rz > 0.72 && rx >= 0.26 && rx <= 0.72) {
    return {
      id: 'Railway Junction',
      tagline: 'Guwahati Jn tracks, platforms & overhead footbridges',
    };
  }
  if (rx > 0.66 && rz > 0.44) {
    return {
      id: 'GS Road',
      tagline: 'Commercial flyovers & glowing under-flyover markets',
    };
  }
  if (rx > 0.66 && rz <= 0.44) {
    return {
      id: 'Uzan Bazar',
      tagline: 'Heritage Assam-type lanes overlooking the Brahmaputra',
    };
  }
  return {
    id: 'Pan Bazar',
    tagline: 'Cotton University, Dighalipukhuri & bookshop heartland',
  };
}

export interface GuwahatiLandmarksPlusSystem {
  group: THREE.Group;
  stats: {
    promenadeLamps: number;
    mooredBoats: number;
    bridgeSpanM: number;
    templeSteps: number;
    flyoverStalls: number;
    junctionFootbridges: number;
  };
  update: (simTime: number, timeOfDay: number, rainIntensity: number) => void;
  dispose: () => void;
}

function makeSignTexture(title: string, sub: string, bg: string, fg: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = fg;
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, c.width - 12, c.height - 12);
    ctx.fillStyle = fg;
    ctx.font = 'bold 34px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, c.width / 2, 56);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '600 20px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(sub, c.width / 2, 96);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createGuwahatiLandmarksPlus(
  graph: PanBazarRoadGraph,
  rail?: GuwahatiRailNetworkSystem | null,
): GuwahatiLandmarksPlusSystem {
  const group = new THREE.Group();
  group.name = 'guwahati_landmarks_plus';

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];
  const gT = <T extends THREE.BufferGeometry>(g: T): T => (geos.push(g), g);
  const mT = <T extends THREE.Material>(m: T): T => (mats.push(m), m);
  const tT = <T extends THREE.Texture>(t: T): T => (texs.push(t), t);

  const warmGlowMat = mT(new THREE.MeshBasicMaterial({ color: 0xffe296 }));
  const amberGlowMat = mT(new THREE.MeshBasicMaterial({ color: 0xffb830 }));
  const beaconRedMat = mT(new THREE.MeshBasicMaterial({ color: 0xff2b2b }));
  const neonMarketMat = mT(new THREE.MeshStandardMaterial({ color: 0xffedd5, emissive: 0xffa834, emissiveIntensity: 1.0 }));
  const steelTowerMat = mT(new THREE.MeshStandardMaterial({ color: 0x4b5c6e, roughness: 0.48, metalness: 0.58 }));
  const steelDeckMat = mT(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.62, metalness: 0.45 }));
  const asphaltMat = mT(new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.85, metalness: 0.06 }));
  const concreteMat = mT(new THREE.MeshStandardMaterial({ color: 0x9b968e, roughness: 0.92 }));
  const sandstoneMat = mT(new THREE.MeshStandardMaterial({ color: 0xd4c2a3, roughness: 0.9 }));
  const crimsonMat = mT(new THREE.MeshStandardMaterial({ color: 0x9e2a2b, roughness: 0.78 }));
  const goldMat = mT(new THREE.MeshStandardMaterial({ color: 0xf5c542, roughness: 0.24, metalness: 0.88 }));
  const woodMat = mT(new THREE.MeshStandardMaterial({ color: 0x734a28, roughness: 0.9 }));

  const bobbingBoats: Array<{ obj: THREE.Object3D; baseY: number; phase: number }> = [];
  let promenadeLamps = 0;
  let mooredBoats = 0;

  // ── 1. BRAHMAPUTRA RIVERFRONT GHAT PROMENADE (steps, decorative lamps & moored boats) ──
  const promGroup = new THREE.Group();
  promGroup.name = 'brahmaputra_ghat_promenade';
  const promSegments = [
    { x: -465, z: -760, w: 220, yaw: -0.2 },
    { x: -12, z: -762, w: 240, yaw: 0.04 },
    { x: 240, z: -775, w: 190, yaw: -0.06 },
  ];
  const lampPoleGeo = gT(new THREE.CylinderGeometry(0.11, 0.16, 5.8, 7));
  const lampGlobeGeo = gT(new THREE.SphereGeometry(0.42, 8, 8));
  const reflPoolGeo = gT(new THREE.CircleGeometry(5.5, 12));
  reflPoolGeo.rotateX(-Math.PI / 2);
  const waterReflMat = mT(
    new THREE.MeshBasicMaterial({
      color: 0xffcf70,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );

  for (const seg of promSegments) {
    const sg = new THREE.Group();
    sg.position.set(seg.x, 0, seg.z);
    sg.rotation.y = seg.yaw;

    // Wide sandstone deck
    const deck = new THREE.Mesh(gT(new THREE.BoxGeometry(seg.w, 0.35, 18)), sandstoneMat);
    deck.position.set(0, 0.08, 0);
    sg.add(deck);

    // Tiered ghat stone steps descending toward river
    for (let st = 0; st < 5; st++) {
      const step = new THREE.Mesh(gT(new THREE.BoxGeometry(seg.w - 4, 0.22, 1.5)), sandstoneMat);
      step.position.set(0, 0.18 - st * 0.07, -9.6 - st * 1.25);
      sg.add(step);
    }

    // Glowing heritage lamp posts & warm river reflections
    const lampStep = 28;
    for (let lx = -seg.w * 0.44; lx <= seg.w * 0.44; lx += lampStep) {
      const pole = new THREE.Mesh(lampPoleGeo, steelTowerMat);
      pole.position.set(lx, 3.0, -7.8);
      const cap = new THREE.Mesh(gT(new THREE.ConeGeometry(0.55, 0.45, 6)), goldMat);
      cap.position.set(lx, 6.25, -7.8);
      const globe = new THREE.Mesh(lampGlobeGeo, warmGlowMat);
      globe.position.set(lx, 5.8, -7.8);
      const pool = new THREE.Mesh(reflPoolGeo, waterReflMat);
      pool.position.set(lx, 0.1, -18.5);
      sg.add(pole, cap, globe, pool);
      promenadeLamps++;
    }

    // Extra moored colorful ferry boats & country boats gently bobbing off the ghat
    const boatOffsets = [-seg.w * 0.3, seg.w * 0.24];
    boatOffsets.forEach((bx, bi) => {
      const boat = new THREE.Group();
      const hullColor = bi % 2 === 0 ? 0x1d4ed8 : 0x0f766e;
      const hull = new THREE.Mesh(
        gT(new THREE.BoxGeometry(4.4, 1.35, 13.5)),
        mT(new THREE.MeshStandardMaterial({ color: hullColor, roughness: 0.65 })),
      );
      hull.position.y = 0.42;
      const cabin = new THREE.Mesh(
        gT(new THREE.BoxGeometry(3.6, 1.9, 8.2)),
        mT(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.78 })),
      );
      cabin.position.y = 1.9;
      const cabinGlow = new THREE.Mesh(gT(new THREE.BoxGeometry(3.7, 0.62, 7.2)), warmGlowMat);
      cabinGlow.position.y = 2.05;
      const roof = new THREE.Mesh(gT(new THREE.BoxGeometry(4.0, 0.22, 8.8)), crimsonMat);
      roof.position.y = 2.95;
      boat.add(hull, cabin, cabinGlow, roof);
      boat.position.set(bx, 0.08, -24.5);
      boat.rotation.y = Math.PI * 0.5 + (bi === 0 ? 0.08 : -0.06);
      sg.add(boat);
      bobbingBoats.push({ obj: boat, baseY: 0.08, phase: bx * 0.03 + bi });
      mooredBoats++;
    });

    promGroup.add(sg);
  }
  group.add(promGroup);

  // ── 2. DRAMATIC ILLUMINATED SUSPENSION BRIDGE (INSPIRED BY SARAIGHAT BRIDGE) ──
  const bridgeGroup = new THREE.Group();
  bridgeGroup.name = 'saraighat_suspension_bridge';
  const bx = -880;
  const bzStart = -1260;
  const bzEnd = -2980;
  const spanLen = Math.abs(bzEnd - bzStart);
  const deckY = 26;
  const bridgeMidZ = (bzStart + bzEnd) * 0.5;
  const towerZ1 = -1680;
  const towerZ2 = -2560;
  const towerH = 118;

  // Double-deck steel truss + 4-lane asphalt highway deck
  const deckGeo = gT(new THREE.BoxGeometry(24, 2.2, spanLen));
  const roadDeck = new THREE.Mesh(deckGeo, asphaltMat);
  roadDeck.position.set(bx, deckY, bridgeMidZ);
  bridgeGroup.add(roadDeck);

  const trussLower = new THREE.Mesh(gT(new THREE.BoxGeometry(22.5, 5.2, spanLen)), steelDeckMat);
  trussLower.position.set(bx, deckY - 3.6, bridgeMidZ);
  bridgeGroup.add(trussLower);

  // Glowing golden deck parapet strips visible across the Brahmaputra valley
  for (const side of [-11.4, 11.4]) {
    const railStrip = new THREE.Mesh(gT(new THREE.BoxGeometry(0.45, 0.85, spanLen)), amberGlowMat);
    railStrip.position.set(bx + side, deckY + 1.85, bridgeMidZ);
    bridgeGroup.add(railStrip);
  }

  // Twin monumental H-Frame suspension towers + red aviation beacons
  const beaconMeshes: THREE.Mesh[] = [];
  for (const tz of [towerZ1, towerZ2]) {
    for (const sx of [-13.5, 13.5]) {
      const leg = new THREE.Mesh(gT(new THREE.BoxGeometry(5.8, towerH, 6.2)), steelTowerMat);
      leg.position.set(bx + sx, towerH * 0.5 - 2, tz);
      bridgeGroup.add(leg);
      const beacon = new THREE.Mesh(gT(new THREE.SphereGeometry(2.1, 8, 8)), beaconRedMat);
      beacon.position.set(bx + sx, towerH + 1.5, tz);
      bridgeGroup.add(beacon);
      beaconMeshes.push(beacon);
    }
    for (const cy of [48, 84, towerH - 6]) {
      const beam = new THREE.Mesh(gT(new THREE.BoxGeometry(31, 4.2, 5.2)), steelTowerMat);
      beam.position.set(bx, cy, tz);
      bridgeGroup.add(beam);
    }
    // Warm golden architectural crown flood strip on each tower
    const crownGlow = new THREE.Mesh(gT(new THREE.BoxGeometry(28, 1.4, 5.8)), warmGlowMat);
    crownGlow.position.set(bx, towerH - 1.5, tz);
    bridgeGroup.add(crownGlow);
  }

  // Parabolic main catenary cables & vertical suspender cables
  const suspGeo = gT(new THREE.CylinderGeometry(0.24, 0.24, 1, 5));
  for (const sx of [-12.6, 12.6]) {
    const cablePts = [
      new THREE.Vector3(bx + sx, deckY + 1.5, bzStart),
      new THREE.Vector3(bx + sx, 68, (bzStart + towerZ1) * 0.5),
      new THREE.Vector3(bx + sx, towerH - 4, towerZ1),
      new THREE.Vector3(bx + sx, 46, (towerZ1 + towerZ2) * 0.5),
      new THREE.Vector3(bx + sx, towerH - 4, towerZ2),
      new THREE.Vector3(bx + sx, 68, (towerZ2 + bzEnd) * 0.5),
      new THREE.Vector3(bx + sx, deckY + 1.5, bzEnd),
    ];
    const curve = new THREE.CatmullRomCurve3(cablePts);
    const cableGeo = gT(new THREE.TubeGeometry(curve, 48, 0.85, 6, false));
    bridgeGroup.add(new THREE.Mesh(cableGeo, steelTowerMat));

    // Vertical suspender cables sampled along catenary curve
    for (let i = 1; i < 24; i++) {
      const pt = curve.getPoint(i / 24);
      const dropH = pt.y - (deckY + 1.0);
      if (dropH <= 2) continue;
      const rod = new THREE.Mesh(suspGeo, steelTowerMat);
      rod.scale.set(1, dropH, 1);
      rod.position.set(pt.x, deckY + 1.0 + dropH * 0.5, pt.z);
      bridgeGroup.add(rod);
    }
  }

  // Glowing golden highway lights marching down the full suspension bridge
  for (let lz = bzStart - 60; lz >= bzEnd + 60; lz -= 85) {
    const lg = new THREE.Mesh(gT(new THREE.SphereGeometry(1.1, 6, 6)), warmGlowMat);
    lg.position.set(bx, deckY + 9.5, lz);
    bridgeGroup.add(lg);
  }
  group.add(bridgeGroup);

  // ── 3. GRAND WESTERN HILLTOP TEMPLE COMPLEX (NILACHAL / KAMAKHYA-INSPIRED) ──
  const templeGroup = new THREE.Group();
  templeGroup.name = 'nilachal_hilltop_temple_complex';
  const hillCX = -2680;
  const hillCZ = 260;

  // Monumental red-and-gold courtyard plinth & panoramic city-view terrace
  const terrace = new THREE.Mesh(gT(new THREE.BoxGeometry(118, 8, 96)), sandstoneMat);
  terrace.position.set(hillCX + 18, 178, hillCZ);
  templeGroup.add(terrace);

  // Red-and-gold perimeter parapet facing the city east
  const eastRail = new THREE.Mesh(gT(new THREE.BoxGeometry(3.2, 4.5, 96)), crimsonMat);
  eastRail.position.set(hillCX + 75.5, 184, hillCZ);
  const eastGoldTrim = new THREE.Mesh(gT(new THREE.BoxGeometry(3.6, 1.0, 96)), goldMat);
  eastGoldTrim.position.set(hillCX + 75.5, 186.6, hillCZ);
  templeGroup.add(eastRail, eastGoldTrim);

  // Iconic twin Red-and-Gold Torana Entrance Archways on the panoramic terrace
  for (const [ax, az] of [[hillCX + 68, hillCZ - 26], [hillCX + 68, hillCZ + 26]] as const) {
    for (const pz of [-8.5, 8.5]) {
      const col = new THREE.Mesh(gT(new THREE.BoxGeometry(4.2, 24, 4.2)), crimsonMat);
      col.position.set(ax, 194, az + pz);
      const cap = new THREE.Mesh(gT(new THREE.BoxGeometry(5.2, 2.2, 5.2)), goldMat);
      cap.position.set(ax, 206.5, az + pz);
      templeGroup.add(col, cap);
    }
    const lintel = new THREE.Mesh(gT(new THREE.BoxGeometry(4.8, 5.2, 23)), crimsonMat);
    lintel.position.set(ax, 209, az);
    const crest = new THREE.Mesh(gT(new THREE.ConeGeometry(4.2, 8.5, 4)), goldMat);
    crest.rotation.y = Math.PI / 4;
    crest.position.set(ax, 215.5, az);
    const sanctumLamp = new THREE.Mesh(gT(new THREE.SphereGeometry(1.8, 8, 8)), warmGlowMat);
    sanctumLamp.position.set(ax + 3.2, 206, az);
    templeGroup.add(lintel, crest, sanctumLamp);
  }

  // Grand stepped stone pathway descending east from Nilachal hilltop toward the city rim
  const templeSteps = 26;
  for (let i = 0; i < templeSteps; i++) {
    const t = i / (templeSteps - 1);
    const sx = hillCX + 82 + t * 480;
    const sy = 176 * Math.pow(1 - t, 1.32) + 2.0;
    const stepSlab = new THREE.Mesh(gT(new THREE.BoxGeometry(22, 4.5, 20)), sandstoneMat);
    stepSlab.position.set(sx, sy, hillCZ);
    templeGroup.add(stepSlab);
    if (i % 3 === 0) {
      for (const lz of [-11.5, 11.5]) {
        const pillar = new THREE.Mesh(gT(new THREE.CylinderGeometry(0.9, 1.2, 6.2, 6)), crimsonMat);
        pillar.position.set(sx, sy + 5.2, hillCZ + lz);
        const diya = new THREE.Mesh(gT(new THREE.SphereGeometry(1.05, 8, 8)), amberGlowMat);
        diya.position.set(sx, sy + 8.8, hillCZ + lz);
        templeGroup.add(pillar, diya);
      }
    }
  }
  // Base welcome gateway facing Pan Bazar / Fancy Bazar from the west
  const gateX = Math.max(graph.bounds.minX - 65, hillCX + 620);
  const gateTex = tT(makeSignTexture('MAA KAMAKHYA · NILACHAL', 'HILLTOP TEMPLE & PANORAMIC VIEW', '#7f1d1d', '#fde047'));
  const gateSign = new THREE.Mesh(
    gT(new THREE.PlaneGeometry(24, 5.5)),
    mT(new THREE.MeshBasicMaterial({ map: gateTex, side: THREE.DoubleSide })),
  );
  gateSign.position.set(gateX, 11.5, hillCZ);
  gateSign.rotation.y = Math.PI * 0.5;
  templeGroup.add(gateSign);
  for (const lz of [-12, 12]) {
    const gp = new THREE.Mesh(gT(new THREE.BoxGeometry(2.2, 12, 2.2)), crimsonMat);
    gp.position.set(gateX, 6, hillCZ + lz);
    const gg = new THREE.Mesh(gT(new THREE.ConeGeometry(1.9, 3.2, 4)), goldMat);
    gg.rotation.y = Math.PI / 4;
    gg.position.set(gateX, 13.6, hillCZ + lz);
    templeGroup.add(gp, gg);
  }
  group.add(templeGroup);

  // ── 4. MULTI-LANE COMMERCIAL HIGHWAY FLYOVER & GLOWING UNDER-FLYOVER MARKETS ──
  const flyGroup = new THREE.Group();
  flyGroup.name = 'gs_road_flyover_and_markets';
  const flyX = graph.bounds.maxX + 46; // Safe corridor right alongside GS Road eastern skyline
  const flyZCenter = (graph.bounds.minZ + graph.bounds.maxZ) * 0.5 + 180;
  const flyLen = 280;
  const flyY = 9.5;

  // Elevated 4-lane viaduct deck & concrete parapets
  const flyDeck = new THREE.Mesh(gT(new THREE.BoxGeometry(16.8, 1.45, flyLen)), asphaltMat);
  flyDeck.position.set(flyX, flyY, flyZCenter);
  flyGroup.add(flyDeck);
  for (const sx of [-8.1, 8.1]) {
    const parapet = new THREE.Mesh(gT(new THREE.BoxGeometry(0.65, 1.35, flyLen)), concreteMat);
    parapet.position.set(flyX + sx, flyY + 1.25, flyZCenter);
    flyGroup.add(parapet);
  }
  // White highway lane divider dashes
  const dashMat = mT(new THREE.MeshBasicMaterial({ color: 0xf1f5f9 }));
  for (let dz = -flyLen * 0.46; dz <= flyLen * 0.46; dz += 16) {
    const dash = new THREE.Mesh(gT(new THREE.BoxGeometry(0.28, 0.08, 6.5)), dashMat);
    dash.position.set(flyX, flyY + 0.78, flyZCenter + dz);
    flyGroup.add(dash);
  }
  // Elevated ramp tapers at both ends
  for (const dir of [-1, 1]) {
    const ramp = new THREE.Mesh(gT(new THREE.BoxGeometry(16.2, 1.2, 62)), asphaltMat);
    ramp.position.set(flyX, flyY * 0.5, flyZCenter + dir * (flyLen * 0.5 + 29));
    ramp.rotation.x = dir * Math.atan2(flyY, 58);
    flyGroup.add(ramp);
  }

  // Flared T-pillars & glowing streetlamps along elevated deck
  const hazardBandMat = mT(new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.7 }));
  for (let dz = -flyLen * 0.42; dz <= flyLen * 0.42; dz += 32) {
    const pz = flyZCenter + dz;
    const col = new THREE.Mesh(gT(new THREE.CylinderGeometry(1.15, 1.35, flyY - 0.6, 10)), concreteMat);
    col.position.set(flyX, (flyY - 0.6) * 0.5, pz);
    const haz = new THREE.Mesh(gT(new THREE.CylinderGeometry(1.4, 1.4, 1.2, 10)), hazardBandMat);
    haz.position.set(flyX, 0.6, pz);
    const cap = new THREE.Mesh(gT(new THREE.BoxGeometry(13.8, 1.35, 2.2)), concreteMat);
    cap.position.set(flyX, flyY - 1.2, pz);
    const fLamp = new THREE.Mesh(gT(new THREE.SphereGeometry(0.55, 6, 6)), warmGlowMat);
    fLamp.position.set(flyX, flyY + 6.4, pz);
    const fPole = new THREE.Mesh(gT(new THREE.CylinderGeometry(0.12, 0.16, 6.2, 6)), steelTowerMat);
    fPole.position.set(flyX, flyY + 3.2, pz);
    flyGroup.add(col, haz, cap, fPole, fLamp);
  }

  // Glowing Under-Flyover Night Market Bays tucked right beneath the viaduct!
  const awningColors = [0xd97706, 0x0f766e, 0xc24136, 0x1d4ed8, 0xeab308];
  const mktSignTex = tT(makeSignTexture('GS ROAD FLYOVER MARKET', 'STREET FOOD · SILK · CHAI', '#1e1b4b', '#fde047'));
  const mktSign = new THREE.Mesh(
    gT(new THREE.PlaneGeometry(14.5, 2.6)),
    mT(new THREE.MeshBasicMaterial({ map: mktSignTex, side: THREE.DoubleSide })),
  );
  mktSign.position.set(flyX, flyY - 0.6, flyZCenter + flyLen * 0.5 + 0.8);
  flyGroup.add(mktSign);

  let flyoverStalls = 0;
  for (let dz = -flyLen * 0.36; dz <= flyLen * 0.36; dz += 18) {
    if (Math.abs(dz % 32) < 5) continue;
    for (const sx of [-4.4, 4.4]) {
      const st = new THREE.Group();
      st.position.set(flyX + sx, 0, flyZCenter + dz);
      const counter = new THREE.Mesh(gT(new THREE.BoxGeometry(3.4, 1.05, 5.2)), woodMat);
      counter.position.y = 0.52;
      const awning = new THREE.Mesh(
        gT(new THREE.BoxGeometry(4.2, 0.25, 6.2)),
        mT(new THREE.MeshStandardMaterial({ color: awningColors[flyoverStalls % awningColors.length], roughness: 0.82 })),
      );
      awning.position.y = 2.85;
      awning.rotation.z = sx < 0 ? 0.14 : -0.14;
      const bulbStrip = new THREE.Mesh(gT(new THREE.BoxGeometry(0.28, 0.22, 4.6)), neonMarketMat);
      bulbStrip.position.y = 2.55;
      st.add(counter, awning, bulbStrip);
      flyGroup.add(st);
      flyoverStalls++;
    }
  }
  group.add(flyGroup);

  // ── 5. BUSY RAILWAY JUNCTION EXPANSION (SECOND ILLUMINATED OVERHEAD FOOTBRIDGE & CANOPIES) ──
  let junctionFootbridges = 0;
  if (rail && rail.polyline.length >= 2) {
    const ghy = projectGpsToWorld(26.1821, 91.7509);
    let bestIdx = 0;
    let bestD = Infinity;
    for (let i = 0; i < rail.polyline.length; i++) {
      const p = rail.polyline[i];
      const d = Math.hypot(p.x - ghy.x, p.z - ghy.z);
      if (d < bestD) { bestD = d; bestIdx = i; }
    }
    const idx2 = Math.min(rail.polyline.length - 1, bestIdx + 6);
    const p2 = rail.polyline[idx2];
    const p2Next = rail.polyline[Math.min(rail.polyline.length - 1, idx2 + 1)];
    const yaw2 = Math.atan2(p2Next.x - p2.x, p2Next.z - p2.z);

    const juncGrp = new THREE.Group();
    juncGrp.position.set(p2.x, 0, p2.z);
    juncGrp.rotation.y = yaw2;

    const blueRoofMat = mT(new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.55 }));
    const deck = new THREE.Mesh(gT(new THREE.BoxGeometry(30, 0.55, 4.2)), steelDeckMat);
    deck.position.set(0, 6.6, 0);
    const canopy = new THREE.Mesh(gT(new THREE.BoxGeometry(31, 0.35, 4.8)), blueRoofMat);
    canopy.position.set(0, 9.5, 0);
    const fobGlow = new THREE.Mesh(gT(new THREE.BoxGeometry(27, 0.2, 0.55)), warmGlowMat);
    fobGlow.position.set(0, 9.1, 0);
    juncGrp.add(deck, canopy, fobGlow);

    for (const sx of [-13, 13]) {
      const tower = new THREE.Mesh(gT(new THREE.BoxGeometry(1.1, 6.8, 4.0)), steelTowerMat);
      tower.position.set(sx, 3.4, 0);
      const stair = new THREE.Mesh(gT(new THREE.BoxGeometry(2.8, 0.4, 12)), steelDeckMat);
      stair.position.set(sx, 3.1, -7.2);
      stair.rotation.x = -0.54;
      juncGrp.add(tower, stair);
    }

    // Illuminated junction signboard & glowing platform canopies
    const jSignTex = tT(makeSignTexture('GUWAHATI JUNCTION (GHY)', 'NORTH-EAST FRONTIER RAILWAY', '#0f172a', '#facc15'));
    const jSign = new THREE.Mesh(
      gT(new THREE.PlaneGeometry(11.5, 2.8)),
      mT(new THREE.MeshBasicMaterial({ map: jSignTex, side: THREE.DoubleSide })),
    );
    jSign.position.set(0, 11.2, 2.5);
    juncGrp.add(jSign);

    for (const sx of [-9.2, 9.2]) {
      const platRoof = new THREE.Mesh(gT(new THREE.BoxGeometry(5.6, 0.28, 36)), blueRoofMat);
      platRoof.position.set(sx, 4.5, -22);
      const platLight = new THREE.Mesh(gT(new THREE.BoxGeometry(0.4, 0.16, 30)), warmGlowMat);
      platLight.position.set(sx, 4.28, -22);
      juncGrp.add(platRoof, platLight);
    }

    group.add(juncGrp);
    junctionFootbridges = 1;
  }

  const update = (simTime: number, timeOfDay: number, rainIntensity: number) => {
    const isDuskOrNight = timeOfDay >= 17.0 || timeOfDay < 6.0 || rainIntensity > 0.35;
    neonMarketMat.emissiveIntensity = isDuskOrNight ? 2.2 : 0.45;
    waterReflMat.opacity = isDuskOrNight ? 0.32 : 0.12;
    beaconRedMat.color.setHex(Math.floor(simTime * 2.0) % 2 === 0 ? 0xff2b2b : 0x551212);

    for (const b of bobbingBoats) {
      b.obj.position.y = b.baseY + Math.sin(simTime * 1.45 + b.phase) * 0.11;
      b.obj.rotation.z = Math.sin(simTime * 1.0 + b.phase) * 0.025;
    }
  };

  const dispose = () => {
    for (const g of geos) g.dispose();
    for (const m of mats) m.dispose();
    for (const t of texs) t.dispose();
  };

  return {
    group,
    stats: {
      promenadeLamps,
      mooredBoats,
      bridgeSpanM: spanLen,
      templeSteps,
      flyoverStalls,
      junctionFootbridges,
    },
    update,
    dispose,
  };
}
