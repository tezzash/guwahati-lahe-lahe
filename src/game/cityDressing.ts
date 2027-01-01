import * as THREE from 'three';
import {
  EDGE_SAMPLES,
  groundHeightAt,
  isInsideRiver,
  LOCKED_EXIT_PINS,
  ROAD_EDGES,
  TERMINAL_CAPS,
  UMANANDA_CENTER,
} from './cityGraph';
import { createShopSignTexture } from './models';
import { OSM_LANDMARKS } from './osmGuwahatiData';
import { StaticObbCollider } from './physics';
import { TextureAtlas } from './textures';

export interface CityDressingResult {
  obbs: StaticObbCollider[];
  lampMats: THREE.MeshBasicMaterial[];
}

interface EdgeFastBox {
  id: string;
  halfW: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  pts: Array<{ x: number; y: number; z: number }>;
}

function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Populates Guwahati with road-cleared Assam-type houses, GS Road commercial blocks,
 * 3 iconic landmarks (Kamakhya Temple, Assam Secretariat, Umananda Shrine),
 * and instanced lush tropical trees (banyan, palm, krishnachura).
 */
export function buildGuwahatiCityDressing(
  scene: THREE.Scene,
  atlas: TextureAtlas,
): CityDressingResult {
  const obbs: StaticObbCollider[] = [];
  const lampMats: THREE.MeshBasicMaterial[] = [];
  const rng = createSeededRng(781001);

  // Precompute bounding boxes for every road edge for fast OBB/tree clearance tests
  const edgeBoxes: EdgeFastBox[] = [];
  for (const edge of ROAD_EDGES) {
    const pts = EDGE_SAMPLES.get(edge.id);
    if (!pts || pts.length === 0) continue;
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const p of pts) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }
    edgeBoxes.push({
      id: edge.id,
      halfW: edge.width * 0.5,
      minX,
      maxX,
      minZ,
      maxZ,
      pts,
    });
  }

  const placedFootprints: Array<{ x: number; z: number; r: number }> = [];

  const isClearOfAllRoads = (x: number, z: number, radius: number, extraPad = 3.2): boolean => {
    if (Math.abs(x) > 1860 || Math.abs(z) > 1650) return false;
    if (isInsideRiver(x, z)) return false;

    const rPad = radius + extraPad;
    for (const eb of edgeBoxes) {
      if (
        x < eb.minX - eb.halfW - rPad ||
        x > eb.maxX + eb.halfW + rPad ||
        z < eb.minZ - eb.halfW - rPad ||
        z > eb.maxZ + eb.halfW + rPad
      ) {
        continue;
      }
      const minClearSq = (eb.halfW + rPad) * (eb.halfW + rPad);
      for (let i = 0; i < eb.pts.length; i++) {
        const pt = eb.pts[i];
        const dx = x - pt.x;
        const dz = z - pt.z;
        if (dx * dx + dz * dz < minClearSq) return false;
      }
    }

    for (const cap of TERMINAL_CAPS) {
      if (Math.hypot(x - cap.x, z - cap.z) < radius + 13) return false;
    }
    for (const gate of LOCKED_EXIT_PINS) {
      if (Math.hypot(x - gate.x, z - gate.z) < radius + 13) return false;
    }
    for (const fp of placedFootprints) {
      if (Math.hypot(x - fp.x, z - fp.z) < radius + fp.r + 1.8) return false;
    }
    return true;
  };

  // Shared materials for urban Guwahati architecture
  const wallMats = [
    new THREE.MeshStandardMaterial({ map: atlas.plasterCream, roughness: 0.86 }),
    new THREE.MeshStandardMaterial({ map: atlas.plasterOchre, roughness: 0.85 }),
    new THREE.MeshStandardMaterial({ map: atlas.plasterTerracotta, roughness: 0.84 }),
    new THREE.MeshStandardMaterial({ map: atlas.plasterSage, roughness: 0.86 }),
    new THREE.MeshStandardMaterial({ map: atlas.brickHeritage, roughness: 0.88 }),
  ];
  const glassFacadeMat = new THREE.MeshStandardMaterial({
    map: atlas.glassOffice,
    roughness: 0.24,
    metalness: 0.55,
  });
  const tinRoofRed = new THREE.MeshStandardMaterial({ color: 0x8e3328, roughness: 0.68, metalness: 0.22 });
  const tinRoofGreen = new THREE.MeshStandardMaterial({ color: 0x2b5d4c, roughness: 0.68, metalness: 0.22 });
  const tinRoofBlue = new THREE.MeshStandardMaterial({ color: 0x2c4b68, roughness: 0.68, metalness: 0.22 });
  const concreteRoofMat = new THREE.MeshStandardMaterial({ color: 0x5c5b57, roughness: 0.9 });
  const trimWoodMat = new THREE.MeshStandardMaterial({ color: 0x4b3324, roughness: 0.82 });
  const shutterMat = new THREE.MeshStandardMaterial({ map: atlas.shutterMetal, roughness: 0.58, metalness: 0.4 });
  const awningMats = [
    new THREE.MeshStandardMaterial({ map: atlas.awningRed, roughness: 0.78 }),
    new THREE.MeshStandardMaterial({ map: atlas.awningBlue, roughness: 0.78 }),
    new THREE.MeshStandardMaterial({ map: atlas.awningGreen, roughness: 0.78 }),
  ];
  const windowNightGlowMat = new THREE.MeshBasicMaterial({ color: 0xffe0a0 });
  lampMats.push(windowNightGlowMat);

  const signMaterials = [
    new THREE.MeshBasicMaterial({ map: createShopSignTexture('ASSAM TEA HOUSE', 'PAN BAZAAR · EST. 1968', '#1d3c34', '#f4d378') }),
    new THREE.MeshBasicMaterial({ map: createShopSignTexture('BRAHMAPUTRA SILKS', 'MUGA & PAT HANDLOOM', '#4c1e24', '#f7df9c') }),
    new THREE.MeshBasicMaterial({ map: createShopSignTexture('GUWAHATI BOOKS', 'STATIONERY & PRESS', '#202e3e', '#f8f2e4') }),
    new THREE.MeshBasicMaterial({ map: createShopSignTexture('GS ROAD EMPORIUM', 'APPLIANCES & ELECTRONICS', '#252930', '#6fd7f0') }),
    new THREE.MeshBasicMaterial({ map: createShopSignTexture('KAMRUP SWEETS', 'PITHA · LADDU · CHAI', '#492d19', '#ffcf6b') }),
    new THREE.MeshBasicMaterial({ map: createShopSignTexture('DISPUR PHARMA', '24x7 MEDICAL STORE', '#17424a', '#a8f0da') }),
  ];

  const roofMats = [tinRoofRed, tinRoofGreen, tinRoofBlue];

  // ── 1. Procedural Assam-Type Houses & Urban Guwahati Shophouses along Ground Roads ──
  const candidateEdges = ROAD_EDGES.filter((e) => !e.elevated && e.surface !== 'bridge');
  let buildingCount = 0;

  for (let ei = 0; ei < candidateEdges.length && buildingCount < 138; ei++) {
    const edge = candidateEdges[ei];
    const pts = EDGE_SAMPLES.get(edge.id);
    if (!pts || pts.length < 4) continue;

    // Sample 2-4 building slots along each ground road corridor
    const step = Math.max(3, Math.floor(pts.length / 4));
    for (let pi = 2; pi < pts.length - 2 && buildingCount < 138; pi += step) {
      const p = pts[pi];
      if (p.y > 4.0 || p.y < 0.1) continue;

      for (const side of [-1, 1] as const) {
        if (rng() > 0.62) continue;
        const isCommercial =
          edge.surface === 'divided' || edge.width >= 10.5 || rng() < 0.45;
        const bw = isCommercial ? 8.5 + rng() * 6.5 : 7.0 + rng() * 4.5;
        const bd = isCommercial ? 7.2 + rng() * 4.5 : 5.8 + rng() * 3.4;
        const bh = isCommercial
          ? (rng() < 0.35 ? 11.5 + rng() * 8.0 : 6.4 + rng() * 4.2)
          : 3.4 + rng() * 1.4;
        const boundR = Math.hypot(bw * 0.5, bd * 0.5);

        const setback = edge.width * 0.5 + 4.4 + bd * 0.5 + rng() * 3.5;
        const bx = p.x + p.nx * side * setback;
        const bz = p.z + p.nz * side * setback;
        const gy = groundHeightAt(bx, bz);
        if (gy < 0.35 || gy > 6.5) continue;
        if (!isClearOfAllRoads(bx, bz, boundR, 2.8)) continue;

        placedFootprints.push({ x: bx, z: bz, r: boundR });
        // Face toward the road
        const faceYaw = Math.atan2(-p.nx * side, -p.nz * side);

        const bGrp = new THREE.Group();
        bGrp.position.set(bx, gy, bz);
        bGrp.rotation.y = faceYaw;

        const wallMat = isCommercial && bh > 10 && rng() < 0.45
          ? glassFacadeMat
          : wallMats[Math.floor(rng() * wallMats.length)];
        const body = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), wallMat);
        body.position.y = bh * 0.5 - 0.15;
        body.castShadow = true;
        body.receiveShadow = true;
        bGrp.add(body);

        if (!isCommercial || bh < 6.0) {
          // Traditional Assam-type sloped gable tin roof + ikra wooden band + verandah awning
          const roofH = 1.65 + rng() * 0.7;
          const roofMat = roofMats[Math.floor(rng() * roofMats.length)];
          const roof = new THREE.Mesh(
            new THREE.ConeGeometry(Math.max(bw, bd) * 0.72, roofH, 4),
            roofMat,
          );
          roof.rotation.y = Math.PI / 4;
          roof.scale.set(bw / Math.max(bw, bd) * 1.12, 1, bd / Math.max(bw, bd) * 1.12);
          roof.position.y = bh + roofH * 0.5 - 0.16;
          roof.castShadow = true;
          bGrp.add(roof);

          const beam = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.25, 0.22, bd + 0.25), trimWoodMat);
          beam.position.y = bh * 0.52;
          bGrp.add(beam);
        } else {
          // Urban flat parapet roof with rooftop water tank + warm window bands
          const parapet = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.3, 0.55, bd + 0.3), concreteRoofMat);
          parapet.position.y = bh + 0.12;
          bGrp.add(parapet);

          const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 1.35, 10), trimWoodMat);
          tank.position.set(bw * 0.22, bh + 0.95, -bd * 0.2);
          bGrp.add(tank);
        }

        // Ground-floor shop shutter + colorful awning + bilingual shop signboard
        if (isCommercial) {
          const shutter = new THREE.Mesh(new THREE.PlaneGeometry(bw * 0.68, 2.35), shutterMat);
          shutter.position.set(0, 1.25, bd * 0.5 + 0.03);
          const awning = new THREE.Mesh(
            new THREE.BoxGeometry(bw * 0.78, 0.16, 1.35),
            awningMats[Math.floor(rng() * awningMats.length)],
          );
          awning.position.set(0, 2.65, bd * 0.5 + 0.58);
          awning.rotation.x = 0.24;
          const sign = new THREE.Mesh(
            new THREE.PlaneGeometry(Math.min(5.2, bw * 0.65), 1.05),
            signMaterials[Math.floor(rng() * signMaterials.length)],
          );
          sign.position.set(0, 3.32, bd * 0.5 + 0.05);
          bGrp.add(shutter, awning, sign);
        } else {
          // Warm glowing window pane strip for Assam bungalows
          const win = new THREE.Mesh(new THREE.PlaneGeometry(bw * 0.45, 0.85), windowNightGlowMat);
          win.position.set(0, bh * 0.54, bd * 0.5 + 0.03);
          bGrp.add(win);
        }

        // Upper floor lit window accents on multi-story buildings
        if (bh > 6.5) {
          const floors = Math.floor((bh - 3.2) / 3.0);
          for (let f = 0; f < floors; f++) {
            const winBand = new THREE.Mesh(
              new THREE.PlaneGeometry(bw * 0.7, 0.75),
              windowNightGlowMat,
            );
            winBand.position.set(0, 4.6 + f * 3.0, bd * 0.5 + 0.04);
            bGrp.add(winBand);
          }
        }

        scene.add(bGrp);
        obbs.push({
          x: bx,
          z: bz,
          yaw: faceYaw,
          hw: bw * 0.5,
          hl: bd * 0.5,
          minY: gy - 1.5,
          maxY: gy + bh + 1.5,
          kind: 'building',
        });
        buildingCount++;
      }
    }
  }

  // ── 2. Three Iconic Guwahati Landmarks ──

  // A. Kamakhya Temple (Nilachala Shikhara) atop Nilachal Hill
  const kmBase = OSM_LANDMARKS.kamakhya;
  const buildTempleShrine = (
    tx: number,
    tz: number,
    scale: number,
    nameText: string,
  ) => {
    const ty = groundHeightAt(tx, tz);
    const tGrp = new THREE.Group();
    tGrp.position.set(tx, ty, tz);

    const stoneMat = new THREE.MeshStandardMaterial({ map: atlas.templeStone, roughness: 0.82 });
    const domeMat = new THREE.MeshStandardMaterial({ color: 0xcd5b3c, roughness: 0.55 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xe8b93c, metalness: 0.88, roughness: 0.22 });
    const diyaMat = new THREE.MeshBasicMaterial({ color: 0xffd274 });
    lampMats.push(diyaMat);

    // Stepped stone courtyard plinth
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(15 * scale, 2.2 * scale, 15 * scale), stoneMat);
    plinth.position.y = 1.0 * scale;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    tGrp.add(plinth);

    // Sanctum base cube
    const sanctum = new THREE.Mesh(new THREE.BoxGeometry(8.8 * scale, 6.2 * scale, 8.8 * scale), stoneMat);
    sanctum.position.y = 5.1 * scale;
    sanctum.castShadow = true;
    tGrp.add(sanctum);

    // Nilachala ribbed bee-hive Shikhara dome (stacked sculptural tiers)
    for (let ring = 0; ring < 5; ring++) {
      const rTop = (3.8 - ring * 0.65) * scale;
      const rBot = (4.3 - ring * 0.62) * scale;
      const tier = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, 1.45 * scale, 12), domeMat);
      tier.position.y = (8.7 + ring * 1.35) * scale;
      tier.castShadow = true;
      tGrp.add(tier);
    }

    // Golden Amalaka + Kalasha pinnacle
    const kalasha = new THREE.Mesh(new THREE.ConeGeometry(0.65 * scale, 2.4 * scale, 10), goldMat);
    kalasha.position.y = 16.0 * scale;
    tGrp.add(kalasha);

    // Corner diya flame torches
    for (const [dx, dz] of [[-5.6, 5.6], [5.6, 5.6], [-5.6, -5.6], [5.6, -5.6]]) {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.28 * scale, 0.35 * scale, 2.2 * scale, 8), stoneMat);
      pillar.position.set(dx * scale, 3.0 * scale, dz * scale);
      const flame = new THREE.Mesh(new THREE.SphereGeometry(0.32 * scale, 8, 8), diyaMat);
      flame.position.set(dx * scale, 4.3 * scale, dz * scale);
      tGrp.add(pillar, flame);
    }

    const banner = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6 * scale, 1.15 * scale),
      new THREE.MeshBasicMaterial({ map: createShopSignTexture(nameText, 'SACRED NILACHALA HERITAGE', '#5e1d19', '#f7df9c') }),
    );
    banner.position.set(0, 4.2 * scale, 4.46 * scale);
    tGrp.add(banner);

    scene.add(tGrp);
    placedFootprints.push({ x: tx, z: tz, r: 10 * scale });
    obbs.push({
      x: tx,
      z: tz,
      yaw: 0,
      hw: 7.5 * scale,
      hl: 7.5 * scale,
      minY: ty - 2,
      maxY: ty + 14 * scale,
      kind: 'building',
    });
  };

  if (kmBase) {
    // Nudge slightly up-hill clear of Kamakhya road loop
    const candX = kmBase.x - 18;
    const candZ = kmBase.z - 22;
    const tx = isClearOfAllRoads(candX, candZ, 9.5, 2) ? candX : kmBase.x + 24;
    const tz = isClearOfAllRoads(candX, candZ, 9.5, 2) ? candZ : kmBase.z - 28;
    buildTempleShrine(tx, tz, 1.15, 'MAA KAMAKHYA MANDIR');
  }

  // B. Umananda Island River Shrine
  buildTempleShrine(UMANANDA_CENTER.x + 6, UMANANDA_CENTER.z - 4, 0.72, 'UMANANDA PEACOCK ISLAND');

  // C. Assam Secretariat (Janata Bhawan) Complex near Dispur
  const disp = OSM_LANDMARKS.dispur;
  if (disp) {
    // Pick a wide clear spot flanking Dispur Secretariat node
    const offsets: Array<[number, number, number]> = [
      [34, 24, -Math.PI * 0.25],
      [-36, 26, Math.PI * 0.25],
      [38, -28, -Math.PI * 0.75],
      [-38, -26, Math.PI * 0.75],
    ];
    for (const [ox, oz, yaw] of offsets) {
      const sx = disp.x + ox;
      const sz = disp.z + oz;
      if (isClearOfAllRoads(sx, sz, 18, 2)) {
        const sy = groundHeightAt(sx, sz);
        const sGrp = new THREE.Group();
        sGrp.position.set(sx, sy, sz);
        sGrp.rotation.y = yaw;

        const wing = new THREE.Mesh(new THREE.BoxGeometry(28, 12.5, 13), wallMats[0]);
        wing.position.y = 6.1;
        wing.castShadow = true;
        wing.receiveShadow = true;

        const glassBand = new THREE.Mesh(new THREE.BoxGeometry(26, 7.6, 13.18), glassFacadeMat);
        glassBand.position.y = 6.6;

        const roof = new THREE.Mesh(new THREE.ConeGeometry(20, 3.2, 4), tinRoofRed);
        roof.rotation.y = Math.PI / 4;
        roof.scale.set(1.35, 1, 0.72);
        roof.position.y = 14.0;
        roof.castShadow = true;

        const board = new THREE.Mesh(
          new THREE.PlaneGeometry(11, 1.8),
          new THREE.MeshBasicMaterial({
            map: createShopSignTexture('JANATA BHAWAN', 'ASSAM SECRETARIAT · DISPUR', '#192a38', '#f5d98a'),
          }),
        );
        board.position.set(0, 10.6, 6.68);
        sGrp.add(wing, glassBand, roof, board);
        scene.add(sGrp);

        placedFootprints.push({ x: sx, z: sz, r: 17 });
        obbs.push({
          x: sx,
          z: sz,
          yaw,
          hw: 14,
          hl: 6.5,
          minY: sy - 2,
          maxY: sy + 16,
          kind: 'building',
        });
        break;
      }
    }
  }

  // ── 2b. Guwahati Cha-Ghor Tea Stalls, Masonry Compound Walls & Parked Roadside Scooters ──
  const chaSignMat = new THREE.MeshBasicMaterial({
    map: createShopSignTexture('LAHE CHA-GHOR', 'MASALA CHAI · PITHA', '#3b2416', '#f7cf73'),
  });
  const wallFenceMat = new THREE.MeshStandardMaterial({ color: 0x998e7e, roughness: 0.9 });
  const stallCounterMat = new THREE.MeshStandardMaterial({ color: 0x6b4628, roughness: 0.84 });
  const stallBulbMat = new THREE.MeshBasicMaterial({ color: 0xffd078 });
  lampMats.push(stallBulbMat);

  let stallCount = 0;
  for (let ei = 0; ei < candidateEdges.length && stallCount < 28; ei += 2) {
    const edge = candidateEdges[ei];
    const pts = EDGE_SAMPLES.get(edge.id);
    if (!pts || pts.length < 4) continue;
    const p = pts[Math.floor(pts.length * 0.5)];
    if (p.y > 3.5 || p.y < 0.1) continue;
    const side = ei % 4 === 0 ? 1 : -1;
    const distOut = edge.width * 0.5 + 3.4;
    const sx = p.x + p.nx * side * distOut;
    const sz = p.z + p.nz * side * distOut;
    const sy = groundHeightAt(sx, sz);
    if (sy < 0.3 || sy > 5.0 || !isClearOfAllRoads(sx, sz, 2.2, 1.4)) continue;

    const faceYaw = Math.atan2(-p.nx * side, -p.nz * side);
    if (stallCount % 2 === 0) {
      // Roadside Cha-Ghor stall with warm bulb & bamboo awning
      const stGrp = new THREE.Group();
      stGrp.position.set(sx, sy, sz);
      stGrp.rotation.y = faceYaw;
      const counter = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.05, 1.25), stallCounterMat);
      counter.position.y = 0.52;
      counter.castShadow = true;
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.12, 1.85), awningMats[stallCount % awningMats.length]);
      canopy.position.set(0, 2.35, 0.12);
      canopy.rotation.x = 0.16;
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.52), chaSignMat);
      sign.position.set(0, 2.02, 0.96);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), stallBulbMat);
      bulb.position.set(0, 2.18, 0.45);
      for (const px of [-1.25, 1.25]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.3, 6), trimWoodMat);
        post.position.set(px, 1.15, 0.65);
        stGrp.add(post);
      }
      stGrp.add(counter, canopy, sign, bulb);
      scene.add(stGrp);
      obbs.push({
        x: sx,
        z: sz,
        yaw: faceYaw,
        hw: 1.45,
        hl: 0.9,
        minY: sy - 0.5,
        maxY: sy + 2.6,
        kind: 'building',
      });
    } else {
      // Low Assam roadside brick/plaster compound wall
      const wall = new THREE.Mesh(new THREE.BoxGeometry(6.8, 1.25, 0.34), wallFenceMat);
      wall.position.set(sx, sy + 0.6, sz);
      wall.rotation.y = faceYaw;
      wall.castShadow = true;
      scene.add(wall);
      obbs.push({
        x: sx,
        z: sz,
        yaw: faceYaw,
        hw: 3.4,
        hl: 0.28,
        minY: sy - 0.5,
        maxY: sy + 1.4,
        kind: 'building',
      });
    }
    placedFootprints.push({ x: sx, z: sz, r: 2.2 });
    stallCount++;
  }

  // Instanced parked roadside two-wheelers along bazaar curbs
  const maxParked = 36;
  const scootBodyGeo = new THREE.BoxGeometry(0.46, 0.62, 1.38);
  scootBodyGeo.translate(0, 0.48, 0);
  const scootMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42, metalness: 0.3 });
  const parkedScootInst = new THREE.InstancedMesh(scootBodyGeo, scootMat, maxParked);
  const parkedPalette = [
    new THREE.Color(0x3a6e9c),
    new THREE.Color(0xb83b32),
    new THREE.Color(0xd2d6dc),
    new THREE.Color(0x2a2e33),
    new THREE.Color(0xd8a234),
  ];
  const pDummy = new THREE.Object3D();
  let parkedCount = 0;
  for (let ei = 0; ei < candidateEdges.length && parkedCount < maxParked; ei++) {
    const edge = candidateEdges[ei];
    if (edge.width < 8.5) continue;
    const pts = EDGE_SAMPLES.get(edge.id);
    if (!pts || pts.length < 4) continue;
    const p = pts[Math.floor(pts.length * 0.35)];
    if (p.y > 3.0 || p.y < 0.1) continue;
    const side = ei % 2 === 0 ? 1 : -1;
    const off = edge.width * 0.5 + 1.15;
    const px = p.x + p.nx * side * off;
    const pz = p.z + p.nz * side * off;
    const py = groundHeightAt(px, pz);
    if (py < 0.2 || !isClearOfAllRoads(px, pz, 0.5, 0.35)) continue;
    pDummy.position.set(px, py, pz);
    pDummy.rotation.set(0, Math.atan2(p.tx, p.tz) + (rng() - 0.5) * 0.35, 0);
    pDummy.scale.set(1, 1, 1);
    pDummy.updateMatrix();
    parkedScootInst.setMatrixAt(parkedCount, pDummy.matrix);
    parkedScootInst.setColorAt(parkedCount, parkedPalette[parkedCount % parkedPalette.length]);
    parkedCount++;
  }
  parkedScootInst.count = parkedCount;
  parkedScootInst.instanceMatrix.needsUpdate = true;
  if (parkedScootInst.instanceColor) parkedScootInst.instanceColor.needsUpdate = true;
  parkedScootInst.computeBoundingSphere();
  scene.add(parkedScootInst);

  // ── 3. Instanced Lush Assam Tropical Trees (Banyan, Neem & Krishnachura) ──
  const maxTrees = 420;
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.34, 3.4, 7);
  trunkGeo.translate(0, 1.7, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4f3827, roughness: 0.92 });
  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, maxTrees);
  trunkInst.castShadow = true;

  const crownGeo = new THREE.IcosahedronGeometry(2.35, 1);
  crownGeo.translate(0, 4.4, 0);
  const crownMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, // tinted per-instance!
    roughness: 0.88,
  });
  const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, maxTrees);
  crownInst.castShadow = true;
  crownInst.receiveShadow = true;

  const leafColors = [
    new THREE.Color(0x2f5f2e), // banyan deep green
    new THREE.Color(0x3f7036), // neem leaf green
    new THREE.Color(0x4c7a38), // sunlit canopy
    new THREE.Color(0xc8462c), // Assam Krishnachura flame-of-the-forest blossoms!
  ];

  const dummy = new THREE.Object3D();
  let treeCount = 0;

  // Roadside trees along avenues
  for (let ei = 0; ei < candidateEdges.length && treeCount < maxTrees - 40; ei++) {
    const edge = candidateEdges[ei];
    const pts = EDGE_SAMPLES.get(edge.id);
    if (!pts || pts.length < 3) continue;
    const step = Math.max(2, Math.floor(pts.length / 5));
    for (let pi = 1; pi < pts.length - 1 && treeCount < maxTrees - 40; pi += step) {
      const p = pts[pi];
      if (p.y > 4.0) continue;
      const side = (ei + pi) % 2 === 0 ? 1 : -1;
      const distOut = edge.width * 0.5 + 2.6 + rng() * 2.2;
      const tx = p.x + p.nx * side * distOut;
      const tz = p.z + p.nz * side * distOut;
      const ty = groundHeightAt(tx, tz);
      if (ty < 0.25) continue;
      if (!isClearOfAllRoads(tx, tz, 1.5, 1.4)) continue;

      const sc = 0.78 + rng() * 0.58;
      dummy.position.set(tx, ty - 0.15, tz);
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
      dummy.scale.set(sc, sc * (0.9 + rng() * 0.35), sc);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(treeCount, dummy.matrix);

      // Slightly wider dome for leafy Assam banyans
      dummy.scale.set(sc * (1.0 + rng() * 0.35), sc * (0.85 + rng() * 0.28), sc * (1.0 + rng() * 0.35));
      dummy.updateMatrix();
      crownInst.setMatrixAt(treeCount, dummy.matrix);
      const col = rng() < 0.14 ? leafColors[3] : leafColors[Math.floor(rng() * 3)];
      crownInst.setColorAt(treeCount, col);

      placedFootprints.push({ x: tx, z: tz, r: 1.6 });
      treeCount++;
    }
  }

  // Umananda Peacock Island & Nilachal Hill groves
  for (let i = 0; i < 60 && treeCount < maxTrees; i++) {
    const isIsland = i < 24;
    const angle = rng() * Math.PI * 2;
    const rad = isIsland ? 14 + rng() * 44 : 28 + rng() * 75;
    const base = isIsland ? UMANANDA_CENTER : OSM_LANDMARKS.kamakhya;
    if (!base) continue;
    const tx = base.x + Math.cos(angle) * rad;
    const tz = base.z + Math.sin(angle) * rad;
    const ty = groundHeightAt(tx, tz);
    if (ty < 0.6) continue;
    if (!isClearOfAllRoads(tx, tz, 1.6, 1.5)) continue;

    const sc = 0.85 + rng() * 0.65;
    dummy.position.set(tx, ty - 0.15, tz);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(treeCount, dummy.matrix);
    crownInst.setMatrixAt(treeCount, dummy.matrix);
    crownInst.setColorAt(treeCount, rng() < 0.18 ? leafColors[3] : leafColors[Math.floor(rng() * 3)]);
    treeCount++;
  }

  trunkInst.count = treeCount;
  crownInst.count = treeCount;
  trunkInst.instanceMatrix.needsUpdate = true;
  crownInst.instanceMatrix.needsUpdate = true;
  if (crownInst.instanceColor) crownInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  crownInst.computeBoundingSphere();
  scene.add(trunkInst, crownInst);

  return { obbs, lampMats };
}
