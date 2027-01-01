import * as THREE from 'three';
import { EDGE_SAMPLES, evaluateEdgeAt, groundHeightAt } from './cityGraph';
import { ParapetSegment, StaticObbCollider } from './physics';
import { TextureAtlas } from './textures';

export interface ContinuousFlyoverOptions {
  edgeId: string;
  halfWidth?: number; // outer barrier edge from centerline
  soffitDepth?: number; // box-girder belly depth below road surface
  crossPoint?: { x: number; z: number; clearRadius: number };
  title: string;
  subtitle: string;
  gantryNorthText?: string;
  gantrySouthText?: string;
  gantrySubText?: string;
}

export interface FlyoverBuildResult {
  lampMats: THREE.MeshBasicMaterial[];
  pierObbs: StaticObbCollider[];
  parapetSegments: ParapetSegment[];
}

function buildSweptProfileMesh(
  pts: Array<{ x: number; y: number; z: number; nx: number; nz: number; s: number; bankRad?: number }>,
  profile: Array<[number, number]>,
  material: THREE.Material,
  uvRepeatLen = 8,
  filterFn?: (p: { y: number }) => boolean,
): THREE.Mesh | null {
  const runs: Array<typeof pts> = [];
  let cur: typeof pts = [];
  for (const p of pts) {
    if (!filterFn || filterFn(p)) {
      cur.push(p);
    } else {
      if (cur.length >= 2) runs.push(cur);
      cur = [];
    }
  }
  if (cur.length >= 2) runs.push(cur);
  if (runs.length === 0) return null;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const pLen = profile.length;
  let vertOffset = 0;

  for (const run of runs) {
    for (let i = 0; i < run.length; i++) {
      const p = run[i];
      const vCoord = p.s / uvRepeatLen;
      const sinB = p.bankRad ? Math.sin(p.bankRad) : 0;
      const cosB = p.bankRad ? Math.cos(p.bankRad) : 1;
      for (let j = 0; j < pLen; j++) {
        const [lx, ly] = profile[j];
        const lat = lx * cosB;
        const vert = lx * sinB + ly * cosB;
        positions.push(p.x + p.nx * lat, p.y + vert, p.z + p.nz * lat);
        uvs.push(j / Math.max(1, pLen - 1), vCoord);
      }
      if (i < run.length - 1) {
        for (let j = 0; j < pLen - 1; j++) {
          const a = vertOffset + i * pLen + j;
          const b = a + 1;
          const c = a + pLen;
          const d = c + 1;
          indices.push(a, c, b);
          indices.push(b, c, d);
        }
      }
    }
    vertOffset += run.length * pLen;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function buildSweptTube(
  pts: Array<{ x: number; y: number; z: number; nx: number; nz: number; bankRad?: number }>,
  lateralOffset: number,
  heightOffset: number,
  radius: number,
  material: THREE.Material,
): THREE.Mesh {
  const curvePts = pts.map((p) => {
    const sinB = p.bankRad ? Math.sin(p.bankRad) : 0;
    const cosB = p.bankRad ? Math.cos(p.bankRad) : 1;
    const lat = lateralOffset * cosB;
    const vert = lateralOffset * sinB + heightOffset * cosB;
    return new THREE.Vector3(p.x + p.nx * lat, p.y + vert, p.z + p.nz * lat);
  });
  const curve = new THREE.CatmullRomCurve3(curvePts);
  const segs = Math.max(16, Math.round(pts.length * 1.5));
  const geo = new THREE.TubeGeometry(curve, segs, radius, 6, false);
  return new THREE.Mesh(geo, material);
}

/** Smooth tapered curved gooseneck streetlamp fixture for flyovers & urban roads */
export function buildGooseneckLamp(
  armLength: number,
  poleHeight: number,
  steelMat: THREE.Material,
  bulbMat: THREE.Material,
  twin = false,
): THREE.Group {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.11, poleHeight, 10), steelMat);
  pole.position.y = poleHeight * 0.5;
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.28, 10), steelMat);
  collar.position.y = 0.14;
  g.add(pole, collar);

  const sides = twin ? [-1, 1] : [1];
  for (const s of sides) {
    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, poleHeight - 0.18, 0),
      new THREE.Vector3(s * armLength * 0.42, poleHeight + 0.38, 0),
      new THREE.Vector3(s * armLength * 0.85, poleHeight + 0.52, 0),
      new THREE.Vector3(s * armLength, poleHeight + 0.36, 0),
    ]);
    const arm = new THREE.Mesh(new THREE.TubeGeometry(armCurve, 12, 0.045, 7, false), steelMat);
    const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 0.12, 10), steelMat);
    housing.scale.set(1.6, 1, 0.9);
    housing.position.set(s * (armLength + 0.08), poleHeight + 0.32, 0);
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.04, 0.2), bulbMat);
    lens.position.set(s * (armLength + 0.08), poleHeight + 0.25, 0);
    g.add(arm, housing, lens);
  }
  return g;
}

/** Disabled in Step 1: no invisible parapet or guardrail collision walls. */
export function buildParapetSegments(
  _pts: Array<{ x: number; y: number; z: number; nx: number; nz: number; bankRad?: number }>,
  _lateralOffset: number,
  _minElevationY = 0.25,
  _halfThickness = 0.26,
): ParapetSegment[] {
  return [];
}

/**
 * Builds an authentic, seamless, curve-swept Indian Highway precast concrete box-girder flyover
 * with tight Y-pier OBB colliders and continuous jersey-barrier parapet collision segments.
 */
export function buildContinuousFlyover(
  scene: THREE.Scene,
  atlas: TextureAtlas,
  opts: ContinuousFlyoverOptions,
): FlyoverBuildResult {
  const lampMats: THREE.MeshBasicMaterial[] = [];
  const pierObbs: StaticObbCollider[] = [];
  const rawPts = EDGE_SAMPLES.get(opts.edgeId);
  if (!rawPts || rawPts.length < 3) return { lampMats, pierObbs, parapetSegments: [] };

  const curveVecs = rawPts.map((p) => new THREE.Vector3(p.x, p.y, p.z));
  const spline = new THREE.CatmullRomCurve3(curveVecs, false, 'centripetal', 0.5);
  const denseCount = Math.max(56, rawPts.length * 2);
  const densePts: Array<{
    x: number;
    y: number;
    z: number;
    tx: number;
    tz: number;
    nx: number;
    nz: number;
    s: number;
    bankRad: number;
  }> = [];
  let cumS = 0;
  for (let i = 0; i <= denseCount; i++) {
    const t = i / denseCount;
    const pt = spline.getPoint(t);
    const tan = spline.getTangent(t);
    const hLen = Math.hypot(tan.x, tan.z) || 1;
    const tx = tan.x / hLen;
    const tz = tan.z / hLen;
    const nx = -tz;
    const nz = tx;
    const rawF = t * (rawPts.length - 1);
    const rawI = Math.min(rawPts.length - 2, Math.floor(rawF));
    const rawU = rawF - rawI;
    const bankRad = rawPts[rawI].bankRad + (rawPts[rawI + 1].bankRad - rawPts[rawI].bankRad) * rawU;
    if (i > 0) {
      const prev = densePts[i - 1];
      cumS += Math.hypot(pt.x - prev.x, pt.z - prev.z);
    }
    densePts.push({ x: pt.x, y: pt.y, z: pt.z, tx, tz, nx, nz, s: cumS, bankRad });
  }

  const hw = opts.halfWidth ?? 5.95;
  const depth = opts.soffitDepth ?? 1.5;

  const concreteMat = new THREE.MeshStandardMaterial({ color: 0xbcb7aa, roughness: 0.92, metalness: 0.0, side: THREE.DoubleSide });
  const concreteDarkMat = new THREE.MeshStandardMaterial({ color: 0x858176, roughness: 0.94, metalness: 0.0, side: THREE.DoubleSide });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x454c54, roughness: 0.68, metalness: 0.25 });
  const yellowSafeMat = new THREE.MeshStandardMaterial({ color: 0xd4a626, roughness: 0.78, metalness: 0.0 });
  const blackSafeMat = new THREE.MeshStandardMaterial({ color: 0x222528, roughness: 0.88, metalness: 0.0 });
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe6b3 });
  lampMats.push(bulbMat);

  // 1. Box-girder soffit (for towering 15m elevated spans)
  const boxProfile: Array<[number, number]> = [
    [-hw - 0.18, -0.05],
    [-hw - 0.18, -0.34],
    [-hw + 0.55, -0.48],
    [-hw * 0.64, -depth + 0.08],
    [-hw * 0.60, -depth],
    [hw * 0.60, -depth],
    [hw * 0.64, -depth + 0.08],
    [hw - 0.55, -0.48],
    [hw + 0.18, -0.34],
    [hw + 0.18, -0.05],
  ];
  const boxMesh = buildSweptProfileMesh(densePts, boxProfile, concreteMat, 12, (p) => p.y > 3.6);
  if (boxMesh) scene.add(boxMesh);

  for (const ribSide of [-1, 1]) {
    const rx = ribSide * (hw * 0.42);
    const ribProfile: Array<[number, number]> = [
      [rx - 0.36, -depth + 0.04],
      [rx - 0.28, -depth - 0.34],
      [rx + 0.28, -depth - 0.34],
      [rx + 0.36, -depth + 0.04],
    ];
    const ribMesh = buildSweptProfileMesh(densePts, ribProfile, concreteDarkMat, 12, (p) => p.y > 4.2);
    if (ribMesh) scene.add(ribMesh);
  }

  // 2. Retaining-wall approach abutments grounded cleanly into terrain up to y <= 4.1m
  const rampWallProfile: Array<[number, number]> = [
    [-hw - 0.12, -0.05],
    [-hw - 0.12, -4.4],
    [hw + 0.12, -4.4],
    [hw + 0.12, -0.05],
  ];
  const rampMesh = buildSweptProfileMesh(densePts, rampWallProfile, concreteDarkMat, 8, (p) => p.y > 0.08 && p.y <= 4.1);
  if (rampMesh) scene.add(rampMesh);

  // Step 1: No guardrails, jersey barriers, fascia parapets, tubular rails, or parapet collision walls.
  const parapetSegments: ParapetSegment[] = [];

  let nextLampS = 14;
  let nextPierS = 20;
  const expMat = new THREE.MeshStandardMaterial({ color: 0x26292e, metalness: 0.78, roughness: 0.4 });
  const washMat = new THREE.MeshBasicMaterial({ color: 0xffe4ad });
  lampMats.push(washMat);

  const capShape = new THREE.Shape();
  capShape.moveTo(-1.15, -1.35);
  capShape.lineTo(1.15, -1.35);
  capShape.lineTo(4.35, -0.25);
  capShape.lineTo(4.35, 0.32);
  capShape.lineTo(-4.35, 0.32);
  capShape.lineTo(-4.35, -0.25);
  capShape.closePath();
  const capGeo = new THREE.ExtrudeGeometry(capShape, {
    depth: 1.55,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.12,
    bevelSegments: 2,
  });
  capGeo.translate(0, 0, -0.775);

  for (const p of densePts) {
    const yaw = Math.atan2(p.tx, p.tz);

    if (p.y > 0.8 && p.s >= nextLampS) {
      nextLampS = p.s + 26;
      const sinB = Math.sin(p.bankRad || 0);
      for (const s of [-1, 1]) {
        const lat = s * (hw + 0.08);
        const lx = p.x + p.nx * lat;
        const lz = p.z + p.nz * lat;
        const ly = p.y + 0.92 + lat * sinB;
        const lamp = buildGooseneckLamp(1.35, 4.9, steelMat, bulbMat, false);
        lamp.position.set(lx, ly, lz);
        lamp.rotation.y = Math.atan2(p.nz * s, -p.nx * s);
        scene.add(lamp);

        // Elevation-scoped solid pole collider strictly at outer parapet boundary
        pierObbs.push({
          x: lx,
          z: lz,
          yaw,
          hw: 0.22,
          hl: 0.22,
          minY: p.y + lat * sinB - 0.15,
          maxY: ly + 5.1,
          kind: 'pole',
        });
      }
    }

    if (opts.crossPoint && p.y > 3.2) {
      const distCross = Math.hypot(p.x - opts.crossPoint.x, p.z - opts.crossPoint.z);
      if (distCross < 22 && Math.round(p.s) % 8 === 0) {
        for (const s of [-1, 1]) {
          const strip = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.06, 0.32), washMat);
          strip.position.set(p.x + p.nx * s * 2.5, p.y - depth - 0.03, p.z + p.nz * s * 2.5);
          strip.rotation.y = yaw;
          scene.add(strip);
        }
      }
    }

    // Grounded 15m Y-piers with seismic collar rings
    if (p.y > 4.0 && p.s >= nextPierS) {
      const distCross = opts.crossPoint ? Math.hypot(p.x - opts.crossPoint.x, p.z - opts.crossPoint.z) : 999;
      if (!opts.crossPoint || distCross > opts.crossPoint.clearRadius) {
        nextPierS = p.s + 24;
        const gY = groundHeightAt(p.x, p.z);
        const pierG = new THREE.Group();
        pierG.position.set(p.x, gY, p.z);
        pierG.rotation.y = yaw;

        const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.62, 1.82, 0.9, 8), yellowSafeMat);
        plinth.position.y = 0.28;
        const hazard = new THREE.Mesh(new THREE.CylinderGeometry(1.68, 1.74, 0.24, 8), blackSafeMat);
        hazard.position.y = 0.36;

        const relTop = p.y - gY;
        const colH = Math.max(1.2, relTop - depth - 1.32);
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.22, 1.0, colH, 10), concreteMat);
        shaft.position.y = 0.64 + colH * 0.5;
        shaft.castShadow = true;
        shaft.receiveShadow = true;

        if (colH > 7.5) {
          const seismicRing = new THREE.Mesh(new THREE.CylinderGeometry(1.36, 1.36, 0.55, 10), concreteDarkMat);
          seismicRing.position.y = 0.64 + colH * 0.52;
          pierG.add(seismicRing);
        }

        const cap = new THREE.Mesh(capGeo, concreteMat);
        cap.position.y = relTop - depth - 0.56;
        cap.castShadow = true;

        for (const bx of [-2.85, 2.85]) {
          const pad = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.24, 1.15), blackSafeMat);
          pad.position.set(bx, relTop - depth - 0.14, 0);
          pierG.add(pad);
        }
        for (const sx of [-3.9, 3.9]) {
          const stopper = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 0.85), concreteDarkMat);
          stopper.position.set(sx, relTop - depth - 0.12, 0);
          pierG.add(stopper);
        }

        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, colH + 0.6, 8), steelMat);
        pipe.position.set(1.12, 0.64 + colH * 0.5, 0);

        const expJoint = new THREE.Mesh(new THREE.BoxGeometry(hw * 1.88, 0.03, 0.22), expMat);
        expJoint.position.set(0, relTop + 0.025, 0);

        pierG.add(plinth, hazard, shaft, cap, pipe, expJoint);
        scene.add(pierG);

        // Tight OBB collider strictly below the flyover soffit
        pierObbs.push({
          x: p.x,
          z: p.z,
          yaw,
          hw: 1.55,
          hl: 1.55,
          minY: gY - 1.0,
          maxY: p.y - depth - 0.1,
          kind: 'pier',
        });
      } else {
        nextPierS = p.s + 6;
      }
    }
  }

  // Clearance fascia boards beside cross-road
  if (opts.crossPoint) {
    const clearTex = atlas.makeSignTexture('CLEARANCE 13.5M', opts.subtitle, '#e8b623', '#1c1e21', '#1c1e21');
    const clearMat = new THREE.MeshStandardMaterial({ map: clearTex, roughness: 0.45 });
    const crossPt = densePts.reduce(
      (best, p) =>
        Math.hypot(p.x - opts.crossPoint!.x, p.z - opts.crossPoint!.z) <
        Math.hypot(best.x - opts.crossPoint!.x, best.z - opts.crossPoint!.z)
          ? p
          : best,
      densePts[0],
    );
    const crossAng = Math.atan2(crossPt.tx, crossPt.tz);
    for (const side of [-1, 1]) {
      const cBoard = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.9, 0.14), clearMat);
      cBoard.position.set(crossPt.x + crossPt.nx * side * (hw + 0.34), crossPt.y - 0.58, crossPt.z + crossPt.nz * side * (hw + 0.34));
      cBoard.rotation.y = crossAng + (side === 1 ? Math.PI / 2 : -Math.PI / 2);
      scene.add(cBoard);
    }
  }

  // Overhead highway directional gantries
  for (const [tVal, text, faceSign] of [
    [0.2, opts.gantryNorthText || `↑ ${opts.title}`, 1],
    [0.8, opts.gantrySouthText || `↑ ${opts.title}`, -1],
  ] as const) {
    const gp = evaluateEdgeAt(opts.edgeId, tVal);
    const yaw = Math.atan2(gp.tx, gp.tz);
    const gg = new THREE.Group();
    gg.position.set(gp.x, gp.y, gp.z);
    gg.rotation.y = yaw;
    for (const s of [-1, 1]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 6.2, 8), steelMat);
      col.position.set(s * (hw + 0.05), 3.1, 0);
      gg.add(col);
    }
    const trussH = new THREE.Mesh(new THREE.BoxGeometry(hw * 2 + 0.6, 0.22, 0.34), steelMat);
    trussH.position.set(0, 6.1, 0);
    const trussLow = trussH.clone();
    trussLow.position.y = 5.45;
    gg.add(trussH, trussLow);

    const gTex = atlas.makeSignTexture(text, opts.gantrySubText || opts.subtitle, '#1b5a40', '#f5f2ea', '#e2dfd7');
    const board = new THREE.Mesh(new THREE.PlaneGeometry(7.8, 1.35), new THREE.MeshBasicMaterial({ map: gTex, side: THREE.DoubleSide }));
    board.position.set(0, 5.75, faceSign * 0.22);
    if (faceSign < 0) board.rotation.y = Math.PI;
    gg.add(board);
    scene.add(gg);
  }

  return { lampMats, pierObbs, parapetSegments };
}
