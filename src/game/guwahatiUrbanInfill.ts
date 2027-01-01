/**
 * High-Density Guwahati Urban Infill & Ground Continuity System (InstancedMesh):
 *  - Eliminates empty green gaps between buildings across Pan Bazar
 *  - Raised concrete sidewalks with procedural paving-tile texture along every road span
 *  - Paved concrete courtyards & low brick/concrete compound walls around building plots
 *  - Varied multi-story commercial blocks & slanted tin/Assam-type houses with BAKED VERTEX AMBIENT OCCLUSION
 *    (darkening building bases so every structure sits firmly grounded on the pavement!)
 *  - Rooftop Sintex water tanks, AC units & glowing ground-floor storefront awnings
 *  - Dense InstancedMesh tropical street trees, roadside bushes & parked vehicles
 */
import * as THREE from 'three';
import type { PanBazarRoadGraph } from './panBazarGraph';
import { getSharedMaterialLibrary } from './materialLibrary';

export interface GuwahatiUrbanInfillSystem {
  group: THREE.Group;
  stats: {
    courtyards: number;
    compoundWalls: number;
    infillBuildings: number;
    assamRoofs: number;
    waterTanks: number;
    acUnits: number;
    awnings: number;
    trees: number;
    bushes: number;
    parkedCars: number;
    sidewalkTiles: number;
  };
  update: (timeOfDay: number) => void;
  dispose: () => void;
}

function makeAoGroundedBoxGeo(): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(1, 1, 1);
  geo.translate(0, 0.5, 0);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    // Baked vertical ambient occlusion: firmly darkened base (0.48) brightening smoothly toward roofline (1.0)
    const ao = 0.48 + Math.min(1, y) * 0.52;
    colors[i * 3] = ao;
    colors[i * 3 + 1] = ao;
    colors[i * 3 + 2] = ao;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function createGuwahatiUrbanInfill(graph: PanBazarRoadGraph): GuwahatiUrbanInfillSystem {
  const group = new THREE.Group();
  group.name = 'guwahati_urban_infill';

  const rand = seededRand(20270515);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  const lib = getSharedMaterialLibrary();

  // Continuous urban concrete base apron underneath the central Pan Bazar grid so green gaps vanish
  const b = graph.bounds;
  const cityW = Math.max(200, b.maxX - b.minX + 180);
  const cityD = Math.max(200, b.maxZ - b.minZ + 180);
  const baseGeo = new THREE.PlaneGeometry(cityW, cityD);
  baseGeo.rotateX(-Math.PI / 2);
  const urbanApron = new THREE.Mesh(baseGeo, lib.materials.courtyard);
  urbanApron.position.set((b.minX + b.maxX) * 0.5, -0.06, (b.minZ + b.maxZ) * 0.5);
  urbanApron.receiveShadow = true;
  group.add(urbanApron);

  // Collect shoulder placements safely clear of every drivable road span
  const spans = graph.spans.filter((s) => s.length > 16 && !s.isBridge);

  const courtyardMats: THREE.Matrix4[] = [];
  const wallMats: THREE.Matrix4[] = [];
  const bldMats: THREE.Matrix4[] = [];
  const bldCols: THREE.Color[] = [];
  const roofMats: THREE.Matrix4[] = [];
  const tankMats: THREE.Matrix4[] = [];
  const acMats: THREE.Matrix4[] = [];
  const awningMats: THREE.Matrix4[] = [];
  const awningCols: THREE.Color[] = [];
  const trunkMats: THREE.Matrix4[] = [];
  const canopyMats: THREE.Matrix4[] = [];
  const bushMats: THREE.Matrix4[] = [];
  const parkedMats: THREE.Matrix4[] = [];
  const parkedCols: THREE.Color[] = [];
  const sidewalkMats: THREE.Matrix4[] = [];

  const wallPalette = [0xd8c9b4, 0xc8b59e, 0xd9c2a8, 0xbec5c8, 0xe2d2be, 0xc7b2a3, 0xb5bec6];
  const awningPalette = [0xffb703, 0x22d3ee, 0xfb7185, 0x34d399, 0xf97316];
  const carPalette = [0xf8fafc, 0xdc2626, 0x2563eb, 0xfacc15, 0x475569, 0xe2e8f0];

  const isClearOfRoads = (cx: number, cz: number, _minPad: number): boolean => {
    const sample = graph.sampleRideHeight(cx, cz, 0);
    if (sample.onRoad) return false;
    return true;
  };

  for (let i = 0; i < spans.length; i++) {
    const sp = spans[i];
    const pts = sp.trimmedPoints.length >= 2 ? sp.trimmedPoints : sp.points;
    if (pts.length < 2) continue;

    // 1. Raised concrete sidewalk tiles along both sides of every road segment
    const stepIdx = Math.max(1, Math.floor(pts.length / 4));
    for (let k = 0; k < pts.length - 1; k += stepIdx) {
      const a = pts[k];
      const next = pts[Math.min(pts.length - 1, k + 1)];
      const dx = next.x - a.x;
      const dz = next.z - a.z;
      const segLen = Math.hypot(dx, dz);
      if (segLen < 2.2) continue;
      const yaw = Math.atan2(dx, dz);
      const nx = -dz / segLen;
      const nz = dx / segLen;
      const curbOff = sp.width * 0.5 + 1.05;
      for (const side of [-1, 1]) {
        const sx = (a.x + next.x) * 0.5 + nx * side * curbOff;
        const sz = (a.z + next.z) * 0.5 + nz * side * curbOff;
        dummy.position.set(sx, a.y + 0.08, sz);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(2.1, 0.16, Math.min(14, segLen + 0.6));
        dummy.updateMatrix();
        sidewalkMats.push(dummy.matrix.clone());
      }
    }

    // 2. Plot infill between buildings along shoulders (limit total instances for crisp 60fps!)
    if (bldMats.length >= 210) continue;
    const mid = pts[Math.floor(pts.length * 0.5)];
    const prev = pts[Math.max(0, Math.floor(pts.length * 0.5) - 1)];
    const dx = mid.x - prev.x;
    const dz = mid.z - prev.z;
    const len = Math.hypot(dx, dz) || 1;
    const tx = dx / len;
    const tz = dz / len;
    const nx = -tz;
    const nz = tx;
    const roadYaw = Math.atan2(tx, tz);

    for (const side of [-1, 1]) {
      const lotDist = sp.width * 0.5 + 9.5 + rand() * 5.0;
      const lx = mid.x + nx * side * lotDist;
      const lz = mid.z + nz * side * lotDist;
      if (lz < -695) continue; // keep Brahmaputra riverfront open!
      if (!isClearOfRoads(lx, lz, 7.2)) continue;

      // Paved concrete courtyard slab
      const cw = 11 + rand() * 7;
      const cd = 10 + rand() * 7;
      dummy.position.set(lx, mid.y + 0.03, lz);
      dummy.rotation.set(0, roadYaw, 0);
      dummy.scale.set(cw, 0.08, cd);
      dummy.updateMatrix();
      courtyardMats.push(dummy.matrix.clone());

      // Low brick/concrete compound wall fronting the courtyard edge
      const wx = lx - nx * side * (cw * 0.44);
      const wz = lz - nz * side * (cw * 0.44);
      dummy.position.set(wx, mid.y + 0.62, wz);
      dummy.rotation.set(0, roadYaw, 0);
      dummy.scale.set(0.32, 1.24, cd * 0.72);
      dummy.updateMatrix();
      wallMats.push(dummy.matrix.clone());

      // Varied infill building (smaller Assam-type house vs multi-story concrete block)
      const isAssamHouse = rand() < 0.36;
      const bw = 6.2 + rand() * 4.8;
      const bd = 6.2 + rand() * 5.2;
      const bh = isAssamHouse ? 3.8 + rand() * 2.0 : 7.5 + rand() * 14.5;
      dummy.position.set(lx + nx * side * 1.4, mid.y, lz + nz * side * 1.4);
      dummy.rotation.set(0, roadYaw, 0);
      dummy.scale.set(bw, bh, bd);
      dummy.updateMatrix();
      bldMats.push(dummy.matrix.clone());
      color.setHex(wallPalette[Math.floor(rand() * wallPalette.length)]);
      bldCols.push(color.clone());

      if (isAssamHouse) {
        // Slanted tin/Assam-type roof
        dummy.position.set(lx + nx * side * 1.4, mid.y + bh + 1.15, lz + nz * side * 1.4);
        dummy.rotation.set(0, roadYaw + Math.PI * 0.25, 0);
        dummy.scale.set(Math.max(bw, bd) * 0.84, 2.3, Math.max(bw, bd) * 0.84);
        dummy.updateMatrix();
        roofMats.push(dummy.matrix.clone());
      } else {
        // Rooftop Sintex blue water tank & AC units on concrete complexes
        dummy.position.set(lx + nx * side * 1.4 + (rand() - 0.5) * 2, mid.y + bh + 0.85, lz + nz * side * 1.4 + (rand() - 0.5) * 2);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(0.75, 1.65, 0.75);
        dummy.updateMatrix();
        tankMats.push(dummy.matrix.clone());

        dummy.position.set(lx + nx * side * 1.4 + 1.4, mid.y + bh + 0.48, lz + nz * side * 1.4 - 1.2);
        dummy.rotation.set(0, roadYaw, 0);
        dummy.scale.set(1.25, 0.9, 0.85);
        dummy.updateMatrix();
        acMats.push(dummy.matrix.clone());
      }

      // Glowing ground-floor storefront awning facing road
      if (rand() < 0.72) {
        dummy.position.set(
          lx + nx * side * 1.4 - nx * side * (bw * 0.5 + 0.6),
          mid.y + 3.05,
          lz + nz * side * 1.4 - nz * side * (bw * 0.5 + 0.6),
        );
        dummy.rotation.set(0, roadYaw, 0);
        dummy.scale.set(1.25, 0.16, bd * 0.76);
        dummy.updateMatrix();
        awningMats.push(dummy.matrix.clone());
        color.setHex(awningPalette[Math.floor(rand() * awningPalette.length)]);
        awningCols.push(color.clone());
      }

      // Dense tropical street tree + bush cluster flanking plot edge
      if (trunkMats.length < 220 && rand() < 0.78) {
        const txPos = lx - nx * side * (bw * 0.62) + tx * (cd * 0.35);
        const tzPos = lz - nz * side * (bw * 0.62) + tz * (cd * 0.35);
        if (isClearOfRoads(txPos, tzPos, sp.width * 0.5 + 1.8)) {
          const th = 3.2 + rand() * 2.4;
          dummy.position.set(txPos, mid.y + th * 0.5, tzPos);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(0.28, th, 0.28);
          dummy.updateMatrix();
          trunkMats.push(dummy.matrix.clone());

          dummy.position.set(txPos, mid.y + th + 1.0, tzPos);
          dummy.scale.setScalar(1.9 + rand() * 0.95);
          dummy.updateMatrix();
          canopyMats.push(dummy.matrix.clone());

          dummy.position.set(txPos + (rand() - 0.5) * 1.8, mid.y + 0.55, tzPos + (rand() - 0.5) * 1.8);
          dummy.scale.set(1.3, 0.95, 1.3);
          dummy.updateMatrix();
          bushMats.push(dummy.matrix.clone());
        }
      }

      // Parked vehicle neatly tucked inside courtyard/shoulder
      if (parkedMats.length < 75 && rand() < 0.45) {
        const px = wx - nx * side * 1.25;
        const pz = wz - nz * side * 1.25;
        if (isClearOfRoads(px, pz, sp.width * 0.5 + 1.1)) {
          dummy.position.set(px, mid.y + 0.68, pz);
          dummy.rotation.set(0, roadYaw + (rand() - 0.5) * 0.08, 0);
          dummy.scale.set(1.72, 1.3, 3.8);
          dummy.updateMatrix();
          parkedMats.push(dummy.matrix.clone());
          color.setHex(carPalette[Math.floor(rand() * carPalette.length)]);
          parkedCols.push(color.clone());
        }
      }
    }
  }

  const geos: THREE.BufferGeometry[] = [baseGeo];

  const buildIM = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    matrices: THREE.Matrix4[],
    colors?: THREE.Color[],
    castShadow = false,
  ) => {
    if (matrices.length === 0) return;
    geos.push(geo);
    const im = new THREE.InstancedMesh(geo, mat, matrices.length);
    im.castShadow = castShadow;
    im.receiveShadow = true;
    for (let i = 0; i < matrices.length; i++) {
      im.setMatrixAt(i, matrices[i]);
      if (colors && colors[i]) im.setColorAt(i, colors[i]);
    }
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    group.add(im);
  };

  const swGeo = new THREE.BoxGeometry(1, 1, 1);
  buildIM(swGeo, lib.materials.sidewalk, sidewalkMats);

  const cyGeo = new THREE.BoxGeometry(1, 1, 1);
  buildIM(cyGeo, lib.materials.courtyard, courtyardMats);

  const wallGeo = new THREE.BoxGeometry(1, 1, 1);
  buildIM(wallGeo, lib.materials.brickWall, wallMats);

  const aoBldGeo = makeAoGroundedBoxGeo();
  buildIM(aoBldGeo, lib.materials.aoBuilding, bldMats, bldCols, true);

  const roofGeo = new THREE.ConeGeometry(1, 1, 4);
  buildIM(roofGeo, lib.materials.assamRoof, roofMats, undefined, true);

  const tankGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
  buildIM(tankGeo, lib.materials.waterTank, tankMats);

  const acGeo = new THREE.BoxGeometry(1, 1, 1);
  buildIM(acGeo, lib.materials.acUnit, acMats);

  const awningGeo = new THREE.BoxGeometry(1, 1, 1);
  buildIM(awningGeo, lib.materials.awningGlow, awningMats, awningCols);

  const trunkGeo = new THREE.CylinderGeometry(0.35, 0.5, 1, 6);
  buildIM(trunkGeo, lib.materials.treeTrunk, trunkMats);

  const canopyGeo = new THREE.DodecahedronGeometry(1, 0);
  buildIM(canopyGeo, lib.materials.treeCanopy, canopyMats, undefined, true);

  const bushGeo = new THREE.DodecahedronGeometry(0.65, 0);
  buildIM(bushGeo, lib.materials.bush, bushMats);

  const parkedGeo = new THREE.BoxGeometry(1, 1, 1);
  buildIM(parkedGeo, lib.materials.parkedCar, parkedMats, parkedCols, true);

  const update = (timeOfDay: number) => {
    const isEvening = timeOfDay >= 16.5 || timeOfDay < 6.4;
    lib.materials.awningGlow.emissiveIntensity = isEvening ? 1.55 : 0.45;
  };

  const dispose = () => {
    geos.forEach((g) => g.dispose());
    // Shared materials/textures live in MaterialLibrary singleton and are disposed on engine teardown
  };

  return {
    group,
    stats: {
      courtyards: courtyardMats.length,
      compoundWalls: wallMats.length,
      infillBuildings: bldMats.length,
      assamRoofs: roofMats.length,
      waterTanks: tankMats.length,
      acUnits: acMats.length,
      awnings: awningMats.length,
      trees: trunkMats.length,
      bushes: bushMats.length,
      parkedCars: parkedMats.length,
      sidewalkTiles: sidewalkMats.length,
    },
    update,
    dispose,
  };
}
