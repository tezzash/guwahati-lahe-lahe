/**
 * Master Pan Bazar Finishing & Living Atmosphere Layer (items #1–#34 & #49–#50):
 *  - Overhead utility poles + sagging cables, yellow-black curbstones, drain slabs
 *  - Blossoming Krishnachura / banyan trees, Victorian lampposts, High Court bollards
 *  - Book Lane stacked crates, rain puddles, blue bins, benches, parked bikes/autos
 *  - Iconic micro-landmarks: Cotton Univ. red-brick gate, Dighalipukhuri bamboo arch,
 *    Sukreswar ghat steps, Kamrup Court gate, Municipal Water Tank tower, India Post box,
 *    roadside Sani Mandir / Namghar shrines, glowing ATM/pharmacy kiosks, river promenade railings
 *  - Living fauna (roaming dogs, circling crows/pigeons), kettle/flower sellers, student clusters,
 *    animated momo/chai steam puffs, dusk-reactive fairy lights & uplights, monsoon umbrellas
 *  - Directional border exit checkpoints ("Next District Coming Soon") at Pan Bazar edge barricades
 */
import * as THREE from 'three';
import { PanBazarRoadGraph } from './panBazarGraph';
import { projectGpsToWorld } from './projection';

export interface PanBazarAtmosphereSystem {
  group: THREE.Group;
  stats: {
    poles: number;
    curbs: number;
    trees: number;
    victorianLamps: number;
    parkedVehicles: number;
    microLandmarks: number;
    dogs: number;
    birds: number;
    steamPuffs: number;
    exitSigns: number;
  };
  update: (simTime: number, timeOfDay: number, rainIntensity: number) => void;
  dispose: () => void;
}

function hash2(x: number, z: number): number {
  const s = Math.sin(x * 91.7 + z * 213.3) * 43758.5453123;
  return s - Math.floor(s);
}

function pointInWater(graph: PanBazarRoadGraph, x: number, z: number): boolean {
  for (const wp of graph.waterPolys) {
    const pts = wp.points;
    if (pts.length < 3) continue;
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i].x, zi = pts[i].z;
      const xj = pts[j].x, zj = pts[j].z;
      if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-12) + xi) inside = !inside;
    }
    if (inside) return true;
  }
  return false;
}

function minRoadClearance(graph: PanBazarRoadGraph, x: number, z: number): number {
  let minC = Infinity;
  for (const sp of graph.spans) {
    if (sp.walkOnly || sp.highway === 'construction') continue;
    if (x < sp.minX - 24 || x > sp.maxX + 24 || z < sp.minZ - 24 || z > sp.maxZ + 24) continue;
    const pts = sp.trimmedPoints.length >= 2 ? sp.trimmedPoints : sp.points;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const dx = b.x - a.x, dz = b.z - a.z;
      const l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2));
      const c = Math.hypot(x - (a.x + dx * t), z - (a.z + dz * t)) - (a.w + (b.w - a.w) * t) * 0.5;
      if (c < minC) minC = c;
    }
  }
  return minC;
}

function safePlace(
  graph: PanBazarRoadGraph,
  tx: number,
  tz: number,
  padM: number,
): { x: number; z: number } {
  for (let r = 0; r <= 120; r += 6) {
    const steps = r === 0 ? 1 : 14;
    for (let k = 0; k < steps; k++) {
      const ang = (k / steps) * Math.PI * 2;
      const cx = tx + Math.cos(ang) * r;
      const cz = tz + Math.sin(ang) * r;
      if (pointInWater(graph, cx, cz)) continue;
      if (minRoadClearance(graph, cx, cz) < padM) continue;
      if (graph.sampleRideHeight(cx, cz, 0.5).onBridge) continue;
      return { x: cx, z: cz };
    }
  }
  return { x: tx, z: tz };
}

function makeBoardTex(title: string, sub: string, bg: string, border: string, fg = '#fff8eb'): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = border;
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 112);
  ctx.fillStyle = fg;
  ctx.font = 'bold 30px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, 54);
  ctx.fillStyle = '#fde68a';
  ctx.font = '600 19px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(sub, 256, 94);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createPanBazarAtmosphere(graph: PanBazarRoadGraph): PanBazarAtmosphereSystem {
  const group = new THREE.Group();
  group.name = 'pan_bazar_finishing_atmosphere';
  const textures: THREE.Texture[] = [];
  const duskMats: Array<{ mat: THREE.MeshBasicMaterial | THREE.MeshStandardMaterial; base: number; night: number }> = [];

  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const col = new THREE.Color();
  const yAxis = new THREE.Vector3(0, 1, 0);

  // ── 1. Gather Off-Road Street Dressing Points (#1–#12) ──
  const poleSpots: Array<{ x: number; z: number; yaw: number }> = [];
  const curbSpots: Array<{ x: number; z: number; yaw: number; yellow: boolean }> = [];
  const drainSpots: Array<{ x: number; z: number; yaw: number }> = [];
  const lampSpots: Array<{ x: number; z: number }> = [];
  const binSpots: Array<{ x: number; z: number }> = [];
  const benchSpots: Array<{ x: number; z: number; yaw: number }> = [];
  const parkedSpots: Array<{ x: number; z: number; yaw: number; kind: 'bike' | 'auto' }> = [];
  const puddleSpots: Array<{ x: number; z: number; r: number }> = [];
  const bookCrateSpots: Array<{ x: number; z: number }> = [];

  const wireLines: Array<{ x1: number; z1: number; x2: number; z2: number }> = [];
  let prevPole: { x: number; z: number; spanId: string } | null = null;

  for (const sp of graph.spans) {
    if (sp.walkOnly || sp.isBridge || sp.highway === 'construction') continue;
    const pts = sp.trimmedPoints.length >= 2 ? sp.trimmedPoints : sp.points;
    if (pts.length < 2) continue;
    const isHeritageRd = sp.name === 'Mahatma Gandhi Road' || sp.name === 'M.G. Road' || sp.name === 'Collegiate School Road' || sp.name === 'Dighalipukhuri Road';
    const isBookLane = sp.name === 'Jaswanta Road';
    const isArterial = sp.highway === 'primary' || sp.highway === 'secondary' || sp.highway === 'tertiary' || Boolean(sp.name);

    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      if (a.y > 0.6 || b.y > 0.6) continue;
      const dx = b.x - a.x, dz = b.z - a.z;
      const segLen = Math.hypot(dx, dz);
      if (segLen < 9) continue;
      const nx = -dz / segLen, nz = dx / segLen;
      const yaw = Math.atan2(dx, dz);

      for (let d = 5; d < segLen - 4; d += 12) {
        const u = d / segLen;
        const bx = a.x + dx * u, bz = a.z + dz * u;
        const hw = (a.w + (b.w - a.w) * u) * 0.5;
        const r = hash2(bx, bz);

        // Curbstones (#2) & Drain slabs (#3) right on edge shoulder
        if (isArterial && curbSpots.length < 480) {
          for (const side of [1, -1] as const) {
            const cx = bx + nx * side * (hw + 0.42);
            const cz = bz + nz * side * (hw + 0.42);
            if (!pointInWater(graph, cx, cz)) {
              curbSpots.push({ x: cx, z: cz, yaw, yellow: (curbSpots.length % 2) === 0 });
            }
          }
        }
        if (isArterial && r > 0.62 && drainSpots.length < 180) {
          const sx = bx + nx * (hw + 0.95);
          const sz = bz + nz * (hw + 0.95);
          if (!pointInWater(graph, sx, sz) && minRoadClearance(graph, sx, sz) >= 0.45) {
            drainSpots.push({ x: sx, z: sz, yaw });
          }
        }
        // Rain puddles (#10) tucked softly along road edges (visible only in monsoon)
        if (r < 0.2 && puddleSpots.length < 110) {
          const px = bx + nx * (hw * 0.55) * (r > 0.1 ? 1 : -1);
          const pz = bz + nz * (hw * 0.55) * (r > 0.1 ? 1 : -1);
          if (!pointInWater(graph, px, pz)) puddleSpots.push({ x: px, z: pz, r: 1.4 + r * 4.5 });
        }
        // Utility poles + sagging power lines (#1)
        if (isArterial && d % 24 < 12 && poleSpots.length < 160) {
          const px = bx + nx * (hw + 2.3);
          const pz = bz + nz * (hw + 2.3);
          if (!pointInWater(graph, px, pz) && minRoadClearance(graph, px, pz) >= 1.45) {
            poleSpots.push({ x: px, z: pz, yaw });
            if (prevPole && prevPole.spanId === sp.id && Math.hypot(prevPole.x - px, prevPole.z - pz) < 38) {
              wireLines.push({ x1: prevPole.x, z1: prevPole.z, x2: px, z2: pz });
            }
            prevPole = { x: px, z: pz, spanId: sp.id };
          }
        }
        // Cast-iron Victorian heritage lampposts (#7)
        if (isHeritageRd && r > 0.35 && lampSpots.length < 75) {
          const lx = bx - nx * (hw + 2.0);
          const lz = bz - nz * (hw + 2.0);
          if (!pointInWater(graph, lx, lz) && minRoadClearance(graph, lx, lz) >= 1.35) {
            lampSpots.push({ x: lx, z: lz });
          }
        }
        // Blue municipal bins & benches (#11)
        if (isArterial && r > 0.72 && binSpots.length < 90) {
          const gx = bx - nx * (hw + 1.8);
          const gz = bz - nz * (hw + 1.8);
          if (!pointInWater(graph, gx, gz) && minRoadClearance(graph, gx, gz) >= 1.2) binSpots.push({ x: gx, z: gz });
        }
        if (isHeritageRd && r < 0.28 && benchSpots.length < 55) {
          const gx = bx + nx * (hw + 2.15);
          const gz = bz + nz * (hw + 2.15);
          if (!pointInWater(graph, gx, gz) && minRoadClearance(graph, gx, gz) >= 1.45) benchSpots.push({ x: gx, z: gz, yaw });
        }
        // Stacked wooden book crates along Book Lane (#9)
        if (isBookLane && bookCrateSpots.length < 40) {
          const kx = bx + nx * (hw + 2.1) * (r > 0.5 ? 1 : -1);
          const kz = bz + nz * (hw + 2.1) * (r > 0.5 ? 1 : -1);
          if (!pointInWater(graph, kx, kz) && minRoadClearance(graph, kx, kz) >= 1.3) bookCrateSpots.push({ x: kx, z: kz });
        }
        // Parked scooters/bikes/autos neatly off asphalt (#12)
        if (isArterial && r > 0.52 && r < 0.72 && parkedSpots.length < 110) {
          const vx = bx - nx * (hw + 2.45);
          const vz = bz - nz * (hw + 2.45);
          if (!pointInWater(graph, vx, vz) && minRoadClearance(graph, vx, vz) >= 1.65) {
            parkedSpots.push({ x: vx, z: vz, yaw: yaw + (r > 0.62 ? 0.12 : -0.1), kind: r > 0.66 ? 'auto' : 'bike' });
          }
        }
      }
    }
  }

  // Instanced Utility Poles + Sagging Cables (#1)
  if (poleSpots.length > 0) {
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x56595e, roughness: 0.85, metalness: 0.2 });
    const poleInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.11, 0.15, 7.2, 6), poleMat, poleSpots.length);
    const armInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1.7, 0.1, 0.1), poleMat, poleSpots.length);
    poleSpots.forEach((ps, i) => {
      q.setFromAxisAngle(yAxis, ps.yaw);
      sc.set(1, 1, 1);
      p.set(ps.x, 3.6, ps.z);
      m4.compose(p, q, sc);
      poleInst.setMatrixAt(i, m4);
      p.set(ps.x, 6.8, ps.z);
      m4.compose(p, q, sc);
      armInst.setMatrixAt(i, m4);
    });
    for (const im of [poleInst, armInst]) { im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); group.add(im); }
  }
  if (wireLines.length > 0) {
    // Authentic tangled Indian overhead utility cables: 5 sagging strands + uneven droop + cross-over drops
    const wireVerts: number[] = [];
    for (let wi = 0; wi < wireLines.length; wi++) {
      const wl = wireLines[wi];
      const ddx = wl.x2 - wl.x1;
      const ddz = wl.z2 - wl.z1;
      const wLen = Math.hypot(ddx, ddz) || 1;
      const wnx = -ddz / wLen;
      const wnz = ddx / wLen;
      const strands = [
        { off: -0.68, h0: 6.82, h1: 6.76, sag: 0.72 },
        { off: -0.28, h0: 6.76, h1: 6.8, sag: 1.08 },
        { off: 0.08, h0: 6.62, h1: 6.56, sag: 1.38 },
        { off: 0.42, h0: 6.78, h1: 6.72, sag: 0.94 },
        { off: 0.66, h0: 6.52, h1: 6.6, sag: 1.62 },
      ];
      const segs = 6;
      for (const st of strands) {
        const wobble = (hash2(wl.x1 + st.off * 10, wl.z1) - 0.5) * 0.28;
        for (let s = 0; s < segs; s++) {
          const t0 = s / segs, t1 = (s + 1) / segs;
          const sag0 = Math.sin(t0 * Math.PI) * st.sag;
          const sag1 = Math.sin(t1 * Math.PI) * st.sag;
          const lat0 = st.off + Math.sin(t0 * Math.PI) * wobble;
          const lat1 = st.off + Math.sin(t1 * Math.PI) * wobble;
          wireVerts.push(
            wl.x1 + ddx * t0 + wnx * lat0, st.h0 + (st.h1 - st.h0) * t0 - sag0, wl.z1 + ddz * t0 + wnz * lat0,
            wl.x1 + ddx * t1 + wnx * lat1, st.h0 + (st.h1 - st.h0) * t1 - sag1, wl.z1 + ddz * t1 + wnz * lat1,
          );
        }
      }
      // Occasional diagonal telecom service-drop wire dipping toward nearby shopfronts
      if (wi % 2 === 0) {
        const mx = (wl.x1 + wl.x2) * 0.5 + wnx * 3.8;
        const mz = (wl.z1 + wl.z2) * 0.5 + wnz * 3.8;
        wireVerts.push(wl.x1, 6.45, wl.z1, mx, 4.35, mz);
      }
    }
    const wireGeo = new THREE.BufferGeometry();
    wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(wireVerts, 3));
    group.add(new THREE.LineSegments(wireGeo, new THREE.LineBasicMaterial({ color: 0x16181c, transparent: true, opacity: 0.78 })));
  }

  // Concrete Jersey Road Dividers (yellow-black medians) along wide straight arterial stretches
  const dividerSpots: Array<{ x: number; z: number; yaw: number; yellow: boolean }> = [];
  for (const sp of graph.spans) {
    if (sp.walkOnly || sp.isBridge || sp.highway === 'construction' || sp.width < 10.6 || sp.length < 44) continue;
    const pts = sp.trimmedPoints.length >= 2 ? sp.trimmedPoints : sp.points;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      if (a.y > 0.5 || b.y > 0.5) continue;
      const dx = b.x - a.x, dz = b.z - a.z;
      const segLen = Math.hypot(dx, dz);
      if (segLen < 24) continue;
      const yaw = Math.atan2(dx, dz);
      // Trim 11m back from both ends so intersections & crosswalks stay wide open
      for (let d = 11; d < segLen - 11; d += 3.2) {
        if (dividerSpots.length >= 340) break;
        const u = d / segLen;
        dividerSpots.push({
          x: a.x + dx * u,
          z: a.z + dz * u,
          yaw,
          yellow: dividerSpots.length % 2 === 0,
        });
      }
    }
  }
  if (dividerSpots.length > 0) {
    const divGeo = new THREE.BoxGeometry(0.46, 0.72, 2.85);
    divGeo.translate(0, 0.36, 0);
    const divTopGeo = new THREE.BoxGeometry(0.28, 0.16, 2.85);
    divTopGeo.translate(0, 0.8, 0);
    const divBaseMat = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0.0 });
    const divTopMat = new THREE.MeshStandardMaterial({ color: 0xa3a09a, roughness: 0.94, metalness: 0.0 });
    const divBase = new THREE.InstancedMesh(divGeo, divBaseMat, dividerSpots.length);
    const divTop = new THREE.InstancedMesh(divTopGeo, divTopMat, dividerSpots.length);
    dividerSpots.forEach((ds, i) => {
      q.setFromAxisAngle(yAxis, ds.yaw);
      p.set(ds.x, 0.02, ds.z);
      sc.set(1, 1, 1);
      m4.compose(p, q, sc);
      divBase.setMatrixAt(i, m4);
      divTop.setMatrixAt(i, m4);
      col.setHex(ds.yellow ? 0xdba81c : 0x26292e);
      divBase.setColorAt(i, col);
    });
    divBase.instanceMatrix.needsUpdate = true;
    divTop.instanceMatrix.needsUpdate = true;
    if (divBase.instanceColor) divBase.instanceColor.needsUpdate = true;
    divBase.computeBoundingSphere();
    divTop.computeBoundingSphere();
    group.add(divBase, divTop);
  }

  // Yellow-black curbstones (#2) & Drain slabs (#3)
  if (curbSpots.length > 0) {
    const cInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.28, 0.18, 2.2), new THREE.MeshStandardMaterial({ roughness: 0.9 }), curbSpots.length);
    curbSpots.forEach((c, i) => {
      q.setFromAxisAngle(yAxis, c.yaw); p.set(c.x, 0.09, c.z); sc.set(1, 1, 1); m4.compose(p, q, sc);
      cInst.setMatrixAt(i, m4); col.setHex(c.yellow ? 0xeab308 : 0x1f2937); cInst.setColorAt(i, col);
    });
    cInst.instanceMatrix.needsUpdate = true; if (cInst.instanceColor) cInst.instanceColor.needsUpdate = true; cInst.computeBoundingSphere(); group.add(cInst);
  }
  if (drainSpots.length > 0) {
    const dInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.9, 0.09, 2.4), new THREE.MeshStandardMaterial({ color: 0x7b7872, roughness: 0.95 }), drainSpots.length);
    drainSpots.forEach((d, i) => {
      q.setFromAxisAngle(yAxis, d.yaw); p.set(d.x, 0.045, d.z); sc.set(1, 1, 1); m4.compose(p, q, sc); dInst.setMatrixAt(i, m4);
    });
    dInst.instanceMatrix.needsUpdate = true; dInst.computeBoundingSphere(); group.add(dInst);
  }

  // Monsoon Rain Puddles (#10)
  const puddleMat = new THREE.MeshStandardMaterial({ color: 0x5f7c8c, roughness: 0.08, metalness: 0.75, transparent: true, opacity: 0 });
  if (puddleSpots.length > 0) {
    const pGeo = new THREE.CircleGeometry(1, 12); pGeo.rotateX(-Math.PI / 2);
    const pInst = new THREE.InstancedMesh(pGeo, puddleMat, puddleSpots.length);
    puddleSpots.forEach((ps, i) => {
      q.identity(); p.set(ps.x, 0.088, ps.z); sc.set(ps.r, 1, ps.r * 0.75); m4.compose(p, q, sc); pInst.setMatrixAt(i, m4);
    });
    pInst.instanceMatrix.needsUpdate = true; pInst.computeBoundingSphere(); group.add(pInst);
  }

  // Blossoming Krishnachura, Neem & Banyan Trees (#6)
  const treeSpots: Array<{ x: number; z: number; scale: number; tint: number }> = [];
  for (let i = 0; i < 120; i++) {
    const ang = (i / 120) * Math.PI * 2;
    const rad = 110 + (i % 7) * 85;
    const tx = Math.cos(ang) * rad + 120;
    const tz = Math.sin(ang) * rad - 260;
    if (pointInWater(graph, tx, tz) || minRoadClearance(graph, tx, tz) < 4.5 || graph.sampleRideHeight(tx, tz, 0.5).onBridge) continue;
    const r = hash2(tx, tz);
    treeSpots.push({ x: tx, z: tz, scale: 0.85 + r * 0.65, tint: r > 0.72 ? 0xea580c : r > 0.45 ? 0xf59e0b : r > 0.2 ? 0x166534 : 0x2f6b3e });
  }
  if (treeSpots.length > 0) {
    const trInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.34, 4.4, 6), new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.94 }), treeSpots.length);
    const crInst = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(2.8, 1), new THREE.MeshStandardMaterial({ roughness: 0.88 }), treeSpots.length);
    treeSpots.forEach((t, i) => {
      q.identity(); sc.set(t.scale, t.scale, t.scale);
      p.set(t.x, 2.2 * t.scale, t.z); m4.compose(p, q, sc); trInst.setMatrixAt(i, m4);
      p.set(t.x, 5.2 * t.scale, t.z); m4.compose(p, q, sc); crInst.setMatrixAt(i, m4); col.setHex(t.tint); crInst.setColorAt(i, col);
    });
    for (const im of [trInst, crInst]) { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.computeBoundingSphere(); group.add(im); }
  }

  // Victorian Heritage Lampposts (#7, #23)
  if (lampSpots.length > 0) {
    const lMat = new THREE.MeshStandardMaterial({ color: 0x1b2621, roughness: 0.6, metalness: 0.55 });
    const lBulbMat = new THREE.MeshBasicMaterial({ color: 0x78716c });
    duskMats.push({ mat: lBulbMat, base: 0x78716c, night: 0xfde68a });
    const postInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.08, 0.16, 5.2, 8), lMat, lampSpots.length);
    const globeInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.32, 8, 6), lBulbMat, lampSpots.length);
    lampSpots.forEach((ls, i) => {
      q.identity(); sc.set(1, 1, 1);
      p.set(ls.x, 2.6, ls.z); m4.compose(p, q, sc); postInst.setMatrixAt(i, m4);
      p.set(ls.x, 5.45, ls.z); m4.compose(p, q, sc); globeInst.setMatrixAt(i, m4);
    });
    postInst.instanceMatrix.needsUpdate = true; globeInst.instanceMatrix.needsUpdate = true;
    postInst.computeBoundingSphere(); globeInst.computeBoundingSphere();
    group.add(postInst, globeInst);
  }

  // Blue Bins & Benches (#11) & Book Lane Crates (#9)
  if (binSpots.length > 0) {
    const bInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.28, 0.24, 0.85, 8), new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.55 }), binSpots.length);
    binSpots.forEach((b, i) => { q.identity(); p.set(b.x, 0.43, b.z); sc.set(1, 1, 1); m4.compose(p, q, sc); bInst.setMatrixAt(i, m4); });
    bInst.instanceMatrix.needsUpdate = true; bInst.computeBoundingSphere(); group.add(bInst);
  }
  if (benchSpots.length > 0) {
    const bnInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1.75, 0.45, 0.58), new THREE.MeshStandardMaterial({ color: 0x6b4226, roughness: 0.86 }), benchSpots.length);
    benchSpots.forEach((b, i) => { q.setFromAxisAngle(yAxis, b.yaw); p.set(b.x, 0.45, b.z); sc.set(1, 1, 1); m4.compose(p, q, sc); bnInst.setMatrixAt(i, m4); });
    bnInst.instanceMatrix.needsUpdate = true; bnInst.computeBoundingSphere(); group.add(bnInst);
  }
  if (bookCrateSpots.length > 0) {
    const kInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1.1, 0.72, 0.85), new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.9 }), bookCrateSpots.length);
    const sInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.88, 0.28, 0.65), new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.82 }), bookCrateSpots.length);
    bookCrateSpots.forEach((k, i) => {
      q.setFromAxisAngle(yAxis, i * 0.6); sc.set(1, 1, 1);
      p.set(k.x, 0.36, k.z); m4.compose(p, q, sc); kInst.setMatrixAt(i, m4);
      p.set(k.x, 0.86, k.z); m4.compose(p, q, sc); sInst.setMatrixAt(i, m4);
    });
    kInst.instanceMatrix.needsUpdate = true; sInst.instanceMatrix.needsUpdate = true;
    kInst.computeBoundingSphere(); sInst.computeBoundingSphere(); group.add(kInst, sInst);
  }

  // Parked Scooters, Bikes & Yellow-Green Autos (#12)
  if (parkedSpots.length > 0) {
    const autos = parkedSpots.filter((v) => v.kind === 'auto');
    const bikes = parkedSpots.filter((v) => v.kind === 'bike');
    if (autos.length > 0) {
      const aBody = new THREE.InstancedMesh(new THREE.BoxGeometry(1.25, 1.15, 2.35), new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.6 }), autos.length);
      const aTop = new THREE.InstancedMesh(new THREE.BoxGeometry(1.22, 0.45, 2.1), new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55 }), autos.length);
      autos.forEach((a, i) => {
        q.setFromAxisAngle(yAxis, a.yaw); sc.set(1, 1, 1);
        p.set(a.x, 0.68, a.z); m4.compose(p, q, sc); aBody.setMatrixAt(i, m4);
        p.set(a.x, 1.48, a.z); m4.compose(p, q, sc); aTop.setMatrixAt(i, m4);
      });
      aBody.instanceMatrix.needsUpdate = true; aTop.instanceMatrix.needsUpdate = true; group.add(aBody, aTop);
    }
    if (bikes.length > 0) {
      const bBody = new THREE.InstancedMesh(new THREE.BoxGeometry(0.52, 0.85, 1.85), new THREE.MeshStandardMaterial({ roughness: 0.52, metalness: 0.25 }), bikes.length);
      bikes.forEach((b, i) => {
        q.setFromAxisAngle(yAxis, b.yaw); sc.set(1, 1, 1); p.set(b.x, 0.6, b.z); m4.compose(p, q, sc);
        bBody.setMatrixAt(i, m4); col.setHex([0x1f2937, 0xb91c1c, 0x1d4ed8, 0xf8fafc][i % 4]); bBody.setColorAt(i, col);
      });
      bBody.instanceMatrix.needsUpdate = true; if (bBody.instanceColor) bBody.instanceColor.needsUpdate = true; group.add(bBody);
    }
  }

  // ── 2. Iconic Pan Bazar Micro-Landmarks (#13–#24) ──
  let microLandmarks = 0;
  const addSign = (parent: THREE.Group, title: string, sub: string, bg: string, border: string, w: number, h: number, y: number, z: number) => {
    const tex = makeBoardTex(title, sub, bg, border);
    if (!tex) return;
    textures.push(tex);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
    mesh.position.set(0, y, z);
    parent.add(mesh);
  };

  // #13 Cotton University Red-Brick Arched Gate
  {
    const raw = projectGpsToWorld(26.1869, 91.7478);
    const pos = safePlace(graph, raw.x, raw.z, 5.5);
    const g = new THREE.Group(); g.position.set(pos.x, 0, pos.z);
    const brick = new THREE.MeshStandardMaterial({ color: 0x993a2b, roughness: 0.88 });
    const cream = new THREE.MeshStandardMaterial({ color: 0xf5ebd6, roughness: 0.82 });
    for (const sx of [-4.2, 4.2]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(1.5, 5.6, 1.5), brick); pier.position.set(sx, 2.8, 0); g.add(pier);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.45, 1.9), cream); cap.position.set(sx, 5.8, 0); g.add(cap);
    }
    const arch = new THREE.Mesh(new THREE.BoxGeometry(10.2, 1.4, 1.25), brick); arch.position.set(0, 5.1, 0); g.add(arch);
    addSign(g, 'COTTON UNIVERSITY', 'EST. 1901 · PAN BAZAR', '#6b1d14', '#f8d27a', 7.4, 1.7, 5.1, 0.68);
    group.add(g); microLandmarks++;
  }

  // #14 Dighalipukhuri Bamboo & Handloom Archway
  {
    const raw = projectGpsToWorld(26.1880, 91.7503);
    const pos = safePlace(graph, raw.x, raw.z, 5.0);
    const g = new THREE.Group(); g.position.set(pos.x, 0, pos.z);
    const bamboo = new THREE.MeshStandardMaterial({ color: 0xb0894a, roughness: 0.86 });
    const roof = new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.8 });
    for (const sx of [-3.6, 3.6]) {
      const pMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 4.8, 8), bamboo); pMesh.position.set(sx, 2.4, 0); g.add(pMesh);
    }
    const top = new THREE.Mesh(new THREE.ConeGeometry(5.6, 1.8, 4), roof); top.scale.set(1.1, 1, 0.42); top.position.set(0, 5.4, 0); g.add(top);
    addSign(g, 'DIGHALIPUKHURI', 'HANDLOOM & CRAFT BAZAAR', '#365314', '#fde047', 6.4, 1.4, 4.2, 0.6);
    group.add(g); microLandmarks++;
  }

  // #15 Sukreswar Temple Ghat Steps & #19 Roadside Mandir Shrines
  {
    const raw = projectGpsToWorld(26.1883, 91.7418);
    const pos = safePlace(graph, raw.x, raw.z, 4.5);
    const g = new THREE.Group(); g.position.set(pos.x, 0, pos.z);
    const stone = new THREE.MeshStandardMaterial({ color: 0xc2b29f, roughness: 0.9 });
    for (let st = 0; st < 5; st++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(10, 0.35, 1.4), stone);
      step.position.set(0, 0.18 + st * 0.32, st * -1.2);
      g.add(step);
    }
    const spire = new THREE.Mesh(new THREE.ConeGeometry(2.2, 5.2, 6), new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.7 }));
    spire.position.set(0, 3.9, 2.8); g.add(spire);
    addSign(g, 'SUKRESWAR GHAT', 'BRAHMAPUTRA STEPS', '#7c2d12', '#fde68a', 5.2, 1.2, 2.6, 4.9);
    group.add(g); microLandmarks++;
  }

  // #16 Kamrup Court Gate & #8 Bollards
  {
    const raw = projectGpsToWorld(26.1905, 91.7495);
    const pos = safePlace(graph, raw.x, raw.z, 5.0);
    const g = new THREE.Group(); g.position.set(pos.x, 0, pos.z);
    const cream = new THREE.MeshStandardMaterial({ color: 0xf4ecd8, roughness: 0.85 });
    const terracotta = new THREE.MeshStandardMaterial({ color: 0xa1412f, roughness: 0.86 });
    for (const sx of [-4.0, 4.0]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.3, 4.6, 1.3), cream); pillar.position.set(sx, 2.3, 0); g.add(pillar);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.9, 1.1), terracotta); beam.position.set(0, 4.5, 0); g.add(beam);
    for (let bx = -5.5; bx <= 5.5; bx += 2.2) {
      if (Math.abs(bx) < 3.0) continue;
      const bol = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.95, 8), new THREE.MeshStandardMaterial({ color: 0x334155 }));
      bol.position.set(bx, 0.48, 2.2); g.add(bol);
    }
    addSign(g, 'KAMRUP COURT', 'PAN BAZAR HERITAGE', '#7f1d1d', '#f5d07a', 6.4, 1.3, 4.5, 0.6);
    group.add(g); microLandmarks++;
  }

  // #17 Pan Bazar Municipal Overhead Water Tank Tower
  {
    const raw = projectGpsToWorld(26.1858, 91.7440);
    const pos = safePlace(graph, raw.x, raw.z, 8.5);
    const g = new THREE.Group(); g.position.set(pos.x, 0, pos.z);
    const conc = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.9 });
    for (const lx of [-2.4, 2.4]) for (const lz of [-2.4, 2.4]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.4, 16, 8), conc); leg.position.set(lx, 8, lz); g.add(leg);
    }
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.2, 6.2, 16), new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.65 }));
    drum.position.y = 18.6; g.add(drum);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(4.9, 2.4, 16), conc); cap.position.y = 22.9; g.add(cap);
    group.add(g); microLandmarks++;
  }

  // #18 Bright Red India Post Pillar Box + #20 Glowing ATM & Pharmacy Kiosks + #19 Roadside Shrines
  const microDefs: Array<{ lat: number; lon: number; kind: 'postbox' | 'atm' | 'pharmacy' | 'shrine' }> = [
    { lat: 26.1862, lon: 91.7465, kind: 'postbox' },
    { lat: 26.1846, lon: 91.7471, kind: 'atm' },
    { lat: 26.1853, lon: 91.7492, kind: 'pharmacy' },
    { lat: 26.1872, lon: 91.7446, kind: 'shrine' },
    { lat: 26.1835, lon: 91.7442, kind: 'shrine' },
    { lat: 26.1840, lon: 91.7505, kind: 'atm' },
    { lat: 26.1868, lon: 91.7490, kind: 'pharmacy' },
  ];
  const neonMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  duskMats.push({ mat: neonMat, base: 0x0284c7, night: 0x7dd3fc });
  const pharmMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
  duskMats.push({ mat: pharmMat, base: 0x15803d, night: 0x4ade80 });
  for (const md of microDefs) {
    const raw = projectGpsToWorld(md.lat, md.lon);
    const pos = safePlace(graph, raw.x, raw.z, 2.6);
    const g = new THREE.Group(); g.position.set(pos.x, 0, pos.z);
    if (md.kind === 'postbox') {
      const box = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 1.45, 10), new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 }));
      box.position.y = 0.72; g.add(box);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.35, 10, 6), new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.5 }));
      dome.position.y = 1.48; g.add(dome);
    } else if (md.kind === 'atm' || md.kind === 'pharmacy') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.8, 2.2), new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.7 }));
      body.position.y = 1.4; g.add(body);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.55, 2.3), md.kind === 'atm' ? neonMat : pharmMat);
      strip.position.y = 2.6; g.add(strip);
    } else {
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.35, 2.6), new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.85 }));
      plinth.position.y = 0.18; g.add(plinth);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(1.7, 1.8, 4), new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.7 }));
      roof.position.y = 2.3; g.add(roof);
      const bell = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.8, roughness: 0.25 }));
      bell.position.y = 1.25; g.add(bell);
    }
    group.add(g); microLandmarks++;
  }

  // ── 3. Living Fauna, Sellers, Students, Steam & Umbrellas (#25–#34) ──
  // #25 Animated stray dogs & circling crows/pigeons
  const dogActors: Array<{ mesh: THREE.Mesh; bx: number; bz: number; r: number; spd: number; ph: number }> = [];
  const dogMat = new THREE.MeshStandardMaterial({ color: 0xa16207, roughness: 0.9 });
  for (let i = 0; i < 12; i++) {
    const pos = safePlace(graph, -140 + (i % 4) * 140, -180 + Math.floor(i / 4) * 140, 2.5);
    const dg = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.78), dogMat);
    dg.position.set(pos.x, 0.24, pos.z);
    group.add(dg);
    dogActors.push({ mesh: dg, bx: pos.x, bz: pos.z, r: 4 + (i % 3) * 2.5, spd: 0.35 + (i % 3) * 0.12, ph: i * 1.1 });
  }
  const birdActors: Array<{ mesh: THREE.Group; lw: THREE.Mesh; rw: THREE.Mesh; cx: number; cz: number; r: number; h: number; spd: number; ph: number }> = [];
  const birdMat = new THREE.MeshBasicMaterial({ color: 0x1e293b, side: THREE.DoubleSide });
  for (let i = 0; i < 18; i++) {
    const bg = new THREE.Group();
    const lw = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.24), birdMat); lw.position.x = -0.38; lw.rotation.x = -Math.PI / 2; bg.add(lw);
    const rw = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.24), birdMat); rw.position.x = 0.38; rw.rotation.x = -Math.PI / 2; bg.add(rw);
    group.add(bg);
    birdActors.push({ mesh: bg, lw, rw, cx: -60 + (i % 5) * 110, cz: -320 + Math.floor(i / 5) * 140, r: 18 + (i % 4) * 12, h: 12 + (i % 4) * 4, spd: 0.38 + (i % 3) * 0.1, ph: i * 0.9 });
  }

  // #26 Kettle/flower sellers + #27 Student clusters + #33 Rain umbrellas
  const sellerUmbrellas: THREE.Mesh[] = [];
  const umbGeo = new THREE.ConeGeometry(1.15, 0.45, 8);
  const umbCols = [0xef4444, 0x3b82f6, 0x10b981, 0xf59e0b, 0xec4899];
  const clusterLocs: Array<[number, number, string]> = [
    [26.1867, 91.7475, 'students'],
    [26.1844, 91.7462, 'students'],
    [26.1879, 91.7495, 'flower'],
    [26.1881, 91.7422, 'tea'],
    [26.1852, 91.7484, 'students'],
  ];
  const steamPuffs: Array<{ mesh: THREE.Mesh; bx: number; bz: number; ph: number }> = [];
  const steamMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.36 });
  for (let i = 0; i < clusterLocs.length; i++) {
    const [lat, lon, kind] = clusterLocs[i];
    const raw = projectGpsToWorld(lat, lon);
    const pos = safePlace(graph, raw.x, raw.z, 2.8);
    for (let k = 0; k < 3; k++) {
      const ang = (k / 3) * Math.PI * 2;
      const fig = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.28, 1.5, 6),
        new THREE.MeshStandardMaterial({ color: kind === 'flower' ? 0xf43f5e : kind === 'tea' ? 0x15803d : 0x2563eb, roughness: 0.85 }),
      );
      fig.position.set(pos.x + Math.cos(ang) * 1.4, 0.75, pos.z + Math.sin(ang) * 1.4);
      group.add(fig);
      const umb = new THREE.Mesh(umbGeo, new THREE.MeshStandardMaterial({ color: umbCols[(i + k) % umbCols.length], roughness: 0.65 }));
      umb.position.set(fig.position.x, 1.95, fig.position.z);
      umb.visible = false;
      group.add(umb);
      sellerUmbrellas.push(umb);
    }
    if (kind === 'tea' || kind === 'students') {
      for (let spIdx = 0; spIdx < 4; spIdx++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(0.26 + spIdx * 0.08, 6, 5), steamMat);
        puff.position.set(pos.x, 1.4, pos.z);
        group.add(puff);
        steamPuffs.push({ mesh: puff, bx: pos.x, bz: pos.z, ph: spIdx * 0.75 + i });
      }
    }
  }

  // #30 Sunset-reactive warm fairy-light garlands along Ananda Ram Baruah Rd
  const fairyMat = new THREE.MeshBasicMaterial({ color: 0x78716c });
  duskMats.push({ mat: fairyMat, base: 0x78716c, night: 0xfde047 });
  const fairyGeo = new THREE.SphereGeometry(0.14, 6, 5);
  const fairyInst = new THREE.InstancedMesh(fairyGeo, fairyMat, Math.min(60, Math.max(1, poleSpots.length)));
  for (let i = 0; i < fairyInst.count; i++) {
    const ps = poleSpots[i % poleSpots.length] ?? { x: -68, z: -112 };
    q.identity(); sc.set(1, 1, 1); p.set(ps.x, 5.2, ps.z); m4.compose(p, q, sc); fairyInst.setMatrixAt(i, m4);
  }
  fairyInst.instanceMatrix.needsUpdate = true; fairyInst.computeBoundingSphere(); group.add(fairyInst);

  // ── 4. Border Exit Checkpoints & "Next District Coming Soon" Signs (#49–#50) ──
  let exitSigns = 0;
  for (const bar of graph.edgeBarricades) {
    const label = bar.x < -300 ? 'KAMAKHYA / JALUKBARI' : bar.z > 200 ? 'DISPUR / G.S. ROAD' : 'NOONMATI / CHANDMARI';
    const g = new THREE.Group();
    g.position.set(bar.x, 0, bar.z);
    g.rotation.y = bar.yaw;
    addSign(g, label, 'NEXT DISTRICT COMING SOON', '#7f1d1d', '#fde047', 6.2, 1.5, 2.9, 0.2);
    for (const px of [-2.4, 2.4]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.8, 6), new THREE.MeshStandardMaterial({ color: 0x334155 }));
      leg.position.set(px, 1.4, 0.15);
      g.add(leg);
    }
    group.add(g);
    exitSigns++;
  }

  let prevUpdateT = -10;
  const update = (simTime: number, timeOfDay: number, rainIntensity: number) => {
    const isNight = timeOfDay >= 17.5 || timeOfDay <= 6.2;
    for (const dm of duskMats) dm.mat.color.setHex(isNight ? dm.night : dm.base);
    puddleMat.opacity = Math.max(0, Math.min(0.68, (rainIntensity - 0.08) * 0.9));
    const showUmbrellas = rainIntensity > 0.18;
    for (const u of sellerUmbrellas) u.visible = showUmbrellas;

    // Gentle rising steam puffs over chai / street-food spots
    for (const st of steamPuffs) {
      const cycle = ((simTime * 0.75 + st.ph) % 1);
      st.mesh.position.set(
        st.bx + Math.sin(simTime * 1.4 + st.ph) * 0.35,
        1.2 + cycle * 2.8,
        st.bz + Math.cos(simTime * 1.1 + st.ph) * 0.35,
      );
      st.mesh.scale.setScalar(0.55 + cycle * 1.25);
    }

    // Throttle roaming dogs & birds slightly for crisp FPS
    if (Math.abs(simTime - prevUpdateT) > 0.04) {
      prevUpdateT = simTime;
      for (const dg of dogActors) {
        const a = simTime * dg.spd + dg.ph;
        dg.mesh.position.set(dg.bx + Math.cos(a) * dg.r, 0.24, dg.bz + Math.sin(a) * dg.r);
        dg.mesh.rotation.y = Math.atan2(-Math.sin(a) * dg.r, Math.cos(a) * dg.r);
      }
      for (const b of birdActors) {
        const a = simTime * b.spd + b.ph;
        b.mesh.position.set(b.cx + Math.cos(a) * b.r, b.h + Math.sin(simTime * 1.5 + b.ph) * 1.2, b.cz + Math.sin(a) * b.r);
        b.mesh.rotation.y = Math.atan2(-Math.sin(a) * b.r, Math.cos(a) * b.r);
        const flap = Math.sin(simTime * 6.5 + b.ph) * 0.55;
        b.lw.rotation.z = flap;
        b.rw.rotation.z = -flap;
      }
    }
  };

  const dispose = () => {
    for (const t of textures) t.dispose();
  };

  return {
    group,
    stats: {
      poles: poleSpots.length,
      curbs: curbSpots.length,
      trees: treeSpots.length,
      victorianLamps: lampSpots.length,
      parkedVehicles: parkedSpots.length,
      microLandmarks,
      dogs: dogActors.length,
      birds: birdActors.length,
      steamPuffs: steamPuffs.length,
      exitSigns,
    },
    update,
    dispose,
  };
}
