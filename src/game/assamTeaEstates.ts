/**
 * Lush green Assam Tea Garden Estates along the outskirts of Pan Bazar / Guwahati.
 * Uses instanced terraced tea bushes, tall Albizia shade trees, elevated heritage colonial
 * planter's bungalows (chang bungalows), animated local workers with bamboo tokari baskets,
 * and interactive tea-plucking pitstops ([B] to pluck fresh leaves for +₹65 & tune-up).
 */
import * as THREE from 'three';
import { PanBazarRoadGraph } from './panBazarGraph';
import { PitstopPrompt } from './types';

export interface TeaEstateSite {
  id: string;
  name: string;
  subtitle: string;
  x: number;
  y: number;
  z: number;
  pitstopX: number;
  pitstopZ: number;
  radius: number;
  lastPluckedAt: number;
}

export interface AssamTeaEstatesSystem {
  group: THREE.Group;
  estates: TeaEstateSite[];
  update: (simTime: number) => void;
  findNearbyPitstop: (x: number, z: number, simTime: number, speedTotal: number) => PitstopPrompt | null;
  markPlucked: (id: string, simTime: number) => void;
  dispose: () => void;
}

function makeTeaSignTex(title: string, sub: string): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#143322';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#86efac';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 112);
  ctx.fillStyle = '#f0fdf4';
  ctx.font = 'bold 34px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, 56);
  ctx.fillStyle = '#fde68a';
  ctx.font = '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(sub, 256, 94);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function minRoadClearance(graph: PanBazarRoadGraph, x: number, z: number): number {
  let minC = Infinity;
  for (const sp of graph.spans) {
    if (sp.walkOnly || sp.highway === 'construction') continue;
    if (x < sp.minX - 60 || x > sp.maxX + 60 || z < sp.minZ - 60 || z > sp.maxZ + 60) continue;
    const pts = sp.trimmedPoints.length >= 2 ? sp.trimmedPoints : sp.points;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2));
      const c = Math.hypot(x - (a.x + dx * t), z - (a.z + dz * t)) - (a.w + (b.w - a.w) * t) * 0.5;
      if (c < minC) minC = c;
    }
  }
  return minC;
}

function snapPitstopShoulder(graph: PanBazarRoadGraph, tx: number, tz: number): { x: number; z: number; y: number; yaw: number } {
  let bestD = Infinity;
  let rx = tx;
  let rz = tz;
  let ry = 0.04;
  let yaw = 0;
  for (const sp of graph.spans) {
    if (sp.walkOnly || sp.isBridge || sp.highway === 'construction' || sp.trimmedPoints.length < 2) continue;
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
      for (const side of [1, -1]) {
        const cx = mx + nx * side * (hw + 7.5);
        const cz = mz + nz * side * (hw + 7.5);
        if (minRoadClearance(graph, cx, cz) < 4.5) continue;
        bestD = d;
        rx = cx;
        rz = cz;
        ry = (a.y + b.y) * 0.5;
        yaw = Math.atan2(dx, dz);
        break;
      }
    }
  }
  return { x: rx, z: rz, y: ry, yaw };
}

export function createAssamTeaEstates(graph: PanBazarRoadGraph): AssamTeaEstatesSystem {
  const group = new THREE.Group();
  group.name = 'assam_tea_garden_estates';
  const textures: THREE.Texture[] = [];

  const bushMatDark = new THREE.MeshStandardMaterial({ color: 0x1e5c2b, roughness: 0.92 });
  const bushMatBright = new THREE.MeshStandardMaterial({ color: 0x2f7c37, roughness: 0.88 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4028, roughness: 0.94 });
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0x2c6b34, roughness: 0.9 });
  const creamMat = new THREE.MeshStandardMaterial({ color: 0xf4ecd9, roughness: 0.82 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x5e3b24, roughness: 0.86 });
  const roofRedMat = new THREE.MeshStandardMaterial({ color: 0x992b24, roughness: 0.72, metalness: 0.14 });
  const winGlowMat = new THREE.MeshBasicMaterial({ color: 0xffe4a0 });
  const basketMat = new THREE.MeshStandardMaterial({ color: 0xc2934e, roughness: 0.92 });

  const estateConfigs = [
    { id: 'tea_nilachal_west', name: 'Nilachal Heritage Tea Estate', subtitle: 'West Outskirts · First-Flush Orthodox', x: -1060, z: -150, rows: 10, cols: 12 },
    { id: 'tea_kamrup_south', name: 'Kamrup Valley Tea Garden', subtitle: 'South Outskirts · CTC & Leaf Weighing Shed', x: -120, z: 860, rows: 10, cols: 14 },
    { id: 'tea_bbaruah_east', name: 'Sonitpur East Tea Estate', subtitle: 'East Outskirts · Planter Bungalow & Shade Grove', x: 1220, z: 160, rows: 10, cols: 12 },
    { id: 'tea_brahmaputra_ne', name: 'Upper Assam Vista Tea Slope', subtitle: 'North-East Outskirts · Riverside Terrace', x: 1040, z: -1040, rows: 9, cols: 12 },
  ];

  const estates: TeaEstateSite[] = [];
  const animatedWorkers: Array<{ grp: THREE.Group; baseX: number; baseZ: number; phase: number; axis: 'x' | 'z' }> = [];
  const animatedHalos: THREE.Mesh[] = [];

  const bushMatricesDark: THREE.Matrix4[] = [];
  const bushMatricesBright: THREE.Matrix4[] = [];
  const trunkMatrices: THREE.Matrix4[] = [];
  const canopyMatrices: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();

  const sareeColors = [0xdc2626, 0x2563eb, 0xd97706, 0xbe185d, 0x0d9488, 0xeab308, 0x7c3aed];

  for (const cfg of estateConfigs) {
    // Lush emerald ground lawn pad for the estate
    const estateW = cfg.cols * 8.5 + 28;
    const estateD = cfg.rows * 6.8 + 28;
    const lawn = new THREE.Mesh(
      new THREE.PlaneGeometry(estateW, estateD),
      new THREE.MeshStandardMaterial({ color: 0x2d5e31, roughness: 0.96 }),
    );
    lawn.rotation.x = -Math.PI / 2;
    lawn.position.set(cfg.x, 0.03, cfg.z);
    group.add(lawn);

    // Uniform lush terraced tea bush rows (skip any spot near a road!)
    for (let r = 0; r < cfg.rows; r++) {
      for (let c = 0; c < cfg.cols; c++) {
        const bx = cfg.x - (cfg.cols - 1) * 4.25 + c * 8.5;
        const bz = cfg.z - (cfg.rows - 1) * 3.4 + r * 6.8;
        if (minRoadClearance(graph, bx, bz) < 5.5) continue;
        // Skip small pocket around bungalow center
        if (Math.hypot(bx - cfg.x, bz - (cfg.z - estateD * 0.28)) < 16) continue;
        dummy.position.set(bx, 0.78, bz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 0.9 + ((r + c) % 3) * 0.1, 1);
        dummy.updateMatrix();
        if ((r + c) % 2 === 0) bushMatricesDark.push(dummy.matrix.clone());
        else bushMatricesBright.push(dummy.matrix.clone());

        // Tall airy Albizia shade trees scattered cleanly through the rows
        if (r % 3 === 1 && c % 4 === 1) {
          dummy.position.set(bx + 2.2, 4.8, bz + 1.8);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          trunkMatrices.push(dummy.matrix.clone());

          dummy.position.set(bx + 2.2, 9.8, bz + 1.8);
          dummy.scale.set(1.4, 0.55, 1.4);
          dummy.updateMatrix();
          canopyMatrices.push(dummy.matrix.clone());
        }
      }
    }

    // Elevated Colonial Planter's Bungalow (chang bungalow) overlooking the rows
    const bx = cfg.x;
    const bz = cfg.z - estateD * 0.28;
    if (minRoadClearance(graph, bx, bz) >= 5.0) {
      const bGrp = new THREE.Group();
      bGrp.position.set(bx, 0.04, bz);
      // Timber stilts / plinth
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(16, 1.2, 10.5), woodMat);
      plinth.position.y = 0.6;
      bGrp.add(plinth);
      // Wrap-around verandah deck & posts
      const deck = new THREE.Mesh(new THREE.BoxGeometry(17.5, 0.22, 12.2), woodMat);
      deck.position.y = 1.25;
      bGrp.add(deck);
      const walls = new THREE.Mesh(new THREE.BoxGeometry(12.2, 4.0, 7.6), creamMat);
      walls.position.y = 3.35;
      bGrp.add(walls);
      for (const px of [-8.0, -4.0, 0, 4.0, 8.0]) {
        for (const pz of [-5.6, 5.6]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.8, 0.24), woodMat);
          post.position.set(px, 3.25, pz);
          bGrp.add(post);
        }
      }
      // Sloped corrugated red colonial roof
      const roof = new THREE.Mesh(new THREE.ConeGeometry(12.6, 3.4, 4), roofRedMat);
      roof.rotation.y = Math.PI / 4;
      roof.scale.set(1.16, 1, 0.86);
      roof.position.y = 6.95;
      bGrp.add(roof);
      // Warm lit verandah windows
      for (const wx of [-3.4, 0, 3.4]) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.6, 0.14), winGlowMat);
        win.position.set(wx, 3.5, 3.84);
        bGrp.add(win);
      }
      group.add(bGrp);
    }

    // 6 local tea-plucking workers with traditional conical bamboo tokari baskets per estate
    for (let wi = 0; wi < 6; wi++) {
      const wx = cfg.x - 24 + wi * 9.5;
      const wz = cfg.z + (wi % 2 === 0 ? 4.5 : -6.5);
      if (minRoadClearance(graph, wx, wz) < 4.0) continue;
      const wg = new THREE.Group();
      const sMat = new THREE.MeshStandardMaterial({ color: sareeColors[(wi + estateConfigs.indexOf(cfg)) % sareeColors.length], roughness: 0.82 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.92, 0.28), sMat);
      body.position.y = 0.85;
      wg.add(body);
      const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 0.65, 8), sMat);
      skirt.position.y = 0.33;
      wg.add(skirt);
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.17, 8, 8),
        new THREE.MeshStandardMaterial({ color: 0xb98258, roughness: 0.82 }),
      );
      head.position.y = 1.48;
      wg.add(head);
      // Iconic bamboo conical basket (tokari) strapped to the back
      const tokari = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.18, 0.72, 8), basketMat);
      tokari.position.set(0, 1.05, -0.28);
      tokari.rotation.x = 0.2;
      wg.add(tokari);
      // Fresh green tea leaves peeking over the top of the basket
      const leaves = new THREE.Mesh(new THREE.SphereGeometry(0.26, 7, 6), bushMatBright);
      leaves.scale.set(1, 0.55, 1);
      leaves.position.set(0, 1.42, -0.34);
      wg.add(leaves);
      wg.position.set(wx, 0.04, wz);
      group.add(wg);
      animatedWorkers.push({ grp: wg, baseX: wx, baseZ: wz, phase: wi * 1.15, axis: wi % 2 === 0 ? 'x' : 'z' });
    }

    // Interactive roadside Tea-Plucking Pitstop / Weighing Shed snapped safely off the nearest road shoulder
    const shoulder = snapPitstopShoulder(graph, cfg.x, cfg.z);
    const shedGrp = new THREE.Group();
    shedGrp.position.set(shoulder.x, shoulder.y, shoulder.z);
    shedGrp.rotation.y = shoulder.yaw;

    const halo = new THREE.Mesh(
      new THREE.RingGeometry(4.4, 5.5, 24),
      new THREE.MeshBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false }),
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.08;
    shedGrp.add(halo);
    animatedHalos.push(halo);

    const shedRoof = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.34, 5.2), roofRedMat);
    shedRoof.position.y = 3.5;
    shedGrp.add(shedRoof);
    for (const [px, pz] of [[-2.9, -2.1], [2.9, -2.1], [-2.9, 2.1], [2.9, 2.1]] as const) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.5, 0.24), woodMat);
      post.position.set(px, 1.75, pz);
      shedGrp.add(post);
    }
    const crate = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.0, 1.4), basketMat);
    crate.position.set(0, 0.5, 0);
    shedGrp.add(crate);

    const sTex = makeTeaSignTex(cfg.name.toUpperCase(), 'FRESH TEA PLUCKING PITSTOP · [B] +₹65');
    if (sTex) {
      textures.push(sTex);
      const sign = new THREE.Mesh(new THREE.BoxGeometry(6.4, 1.45, 0.16), new THREE.MeshBasicMaterial({ map: sTex }));
      sign.position.set(0, 4.35, 0);
      shedGrp.add(sign);
    }
    group.add(shedGrp);

    estates.push({
      id: cfg.id,
      name: cfg.name,
      subtitle: cfg.subtitle,
      x: cfg.x,
      y: shoulder.y,
      z: cfg.z,
      pitstopX: shoulder.x,
      pitstopZ: shoulder.z,
      radius: 22,
      lastPluckedAt: -999,
    });
  }

  // Build fast InstancedMeshes for all tea bushes & Albizia shade trees
  const bushGeo = new THREE.BoxGeometry(6.8, 1.56, 2.6);
  const darkInst = new THREE.InstancedMesh(bushGeo, bushMatDark, Math.max(1, bushMatricesDark.length));
  bushMatricesDark.forEach((m, i) => darkInst.setMatrixAt(i, m));
  darkInst.count = bushMatricesDark.length;
  darkInst.instanceMatrix.needsUpdate = true;
  group.add(darkInst);

  const brightInst = new THREE.InstancedMesh(bushGeo, bushMatBright, Math.max(1, bushMatricesBright.length));
  bushMatricesBright.forEach((m, i) => brightInst.setMatrixAt(i, m));
  brightInst.count = bushMatricesBright.length;
  brightInst.instanceMatrix.needsUpdate = true;
  group.add(brightInst);

  const trunkGeo = new THREE.CylinderGeometry(0.28, 0.42, 9.6, 6);
  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, Math.max(1, trunkMatrices.length));
  trunkMatrices.forEach((m, i) => trunkInst.setMatrixAt(i, m));
  trunkInst.count = trunkMatrices.length;
  trunkInst.instanceMatrix.needsUpdate = true;
  group.add(trunkInst);

  const canopyGeo = new THREE.SphereGeometry(5.2, 8, 6);
  const canopyInst = new THREE.InstancedMesh(canopyGeo, canopyMat, Math.max(1, canopyMatrices.length));
  canopyMatrices.forEach((m, i) => canopyInst.setMatrixAt(i, m));
  canopyInst.count = canopyMatrices.length;
  canopyInst.instanceMatrix.needsUpdate = true;
  group.add(canopyInst);

  const update = (simTime: number) => {
    for (const w of animatedWorkers) {
      const sway = Math.sin(simTime * 0.45 + w.phase) * 3.8;
      const bob = Math.abs(Math.sin(simTime * 2.8 + w.phase)) * 0.08;
      w.grp.position.set(
        w.baseX + (w.axis === 'x' ? sway : 0),
        0.04 + bob,
        w.baseZ + (w.axis === 'z' ? sway : 0),
      );
      w.grp.rotation.z = Math.sin(simTime * 2.2 + w.phase) * 0.06;
    }
    const pulse = 1 + Math.sin(simTime * 3.2) * 0.08;
    for (const h of animatedHalos) h.scale.setScalar(pulse);
  };

  const findNearbyPitstop = (x: number, z: number, simTime: number, speedTotal: number): PitstopPrompt | null => {
    if (speedTotal > 14) return null;
    for (const est of estates) {
      if (Math.hypot(x - est.pitstopX, z - est.pitstopZ) <= est.radius) {
        const rem = Math.ceil(35 - (simTime - est.lastPluckedAt));
        if (rem > 0) continue;
        return {
          id: est.id,
          kind: 'tea_garden',
          name: est.name,
          costInr: 0,
          actionLabel: 'Pluck Fresh Assam Tea · +₹65',
        };
      }
    }
    return null;
  };

  const markPlucked = (id: string, simTime: number) => {
    const e = estates.find((st) => st.id === id);
    if (e) e.lastPluckedAt = simTime;
  };

  const dispose = () => {
    textures.forEach((tx) => tx.dispose());
    group.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh) m.geometry?.dispose?.();
    });
  };

  return { group, estates, update, findNearbyPitstop, markPlucked, dispose };
}
