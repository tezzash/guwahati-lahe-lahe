import * as THREE from 'three';
import {
  ADJACENCY,
  closestGroundRoad,
  EDGE_MAP,
  EDGE_SAMPLES,
  ELEVATED_EDGES,
  evaluateEdgeAt,
  EXPANSION_JOINTS,
  groundHeightAt,
  HIGHWAY_GANTRIES,
  isInsideRiver,
  isUnderElevatedDeck,
  NODE_MAP,
  OSM_KEY_FLYOVERS,
  ROAD_EDGES,
  ROAD_NODES,
  SPEED_BREAKERS,
  TERMINAL_CAPS,
} from './cityGraph';
import {
  buildContinuousFlyover,
  buildGooseneckLamp,
  FlyoverBuildResult,
} from './flyoverBuilder';
import { ParapetSegment, StaticObbCollider } from './physics';
import { TextureAtlas } from './textures';

/**
 * Builds a swept, bank-aware prestressed concrete box-girder deck + LED parapet lamps along any OSM bridge edge.
 */
function buildBoxGirderDeckForEdge(
  scene: THREE.Scene,
  edgeId: string,
  hw: number,
  topH: number,
  soffitDepth: number,
  concreteMat: THREE.MeshStandardMaterial,
  steelMat: THREE.MeshStandardMaterial,
  bulbMat: THREE.MeshBasicMaterial,
  pierObbs?: StaticObbCollider[],
): ParapetSegment[] {
  const pts = EDGE_SAMPLES.get(edgeId);
  if (!pts || pts.length < 2) return [];
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const prof: Array<[number, number]> = [
    [-hw, 0],
    [-hw - 0.18, 0],
    [-hw - 0.18, -0.45],
    [-hw * 0.62, -soffitDepth],
    [hw * 0.62, -soffitDepth],
    [hw + 0.18, -0.45],
    [hw + 0.18, 0],
    [hw, 0],
  ];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const sinB = Math.sin(p.bankRad || 0);
    const cosB = Math.cos(p.bankRad || 0);
    for (let j = 0; j < prof.length; j++) {
      const lx = prof[j][0];
      const ly = prof[j][1];
      const lat = lx * cosB;
      const vert = lx * sinB + ly * cosB;
      positions.push(p.x + p.nx * lat, p.y + vert, p.z + p.nz * lat);
      uvs.push(j / (prof.length - 1), p.s / 14);
    }
    if (i < pts.length - 1) {
      for (let j = 0; j < prof.length - 1; j++) {
        const a = i * prof.length + j;
        indices.push(a, a + 1, a + prof.length, a + 1, a + prof.length + 1, a + prof.length);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, concreteMat);
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  scene.add(mesh);

  // Always mount gooseneck streetlamps strictly on outer parapet walls (never mid-road) with solid pole OBBs
  for (let i = 2; i < pts.length - 1; i += 6) {
    const p = pts[i];
    if (p.y < 1.8) continue;
    const sinB = Math.sin(p.bankRad || 0);
    const yaw = Math.atan2(p.tx, p.tz);
    for (const s of [-1, 1]) {
      const lat = s * (hw + 0.08);
      const lx = p.x + p.nx * lat;
      const lz = p.z + p.nz * lat;
      const ly = p.y + topH + lat * sinB;
      const l = buildGooseneckLamp(1.35, 4.8, steelMat, bulbMat, false);
      l.position.set(lx, ly, lz);
      l.rotation.y = Math.atan2(p.nz * s, -p.nx * s);
      scene.add(l);

      if (pierObbs) {
        pierObbs.push({
          x: lx,
          z: lz,
          yaw,
          hw: 0.22,
          hl: 0.22,
          minY: p.y + lat * sinB - 0.15,
          maxY: ly + 5.0,
          kind: 'pole',
        });
      }
    }
  }

  // Step 1: no bridge parapet collision walls.
  return [];
}

/**
 * Builds Old Saraighat Bridge (1962) elevated to 30m over the Brahmaputra:
 * Monumental cantilevered double-deck steel truss, deep caisson piers, and curved-approach alignment.
 */
export function buildSaraighatBridge(scene: THREE.Scene, atlas: TextureAtlas): FlyoverBuildResult {
  const lampMats: THREE.MeshBasicMaterial[] = [];
  const pierObbs: StaticObbCollider[] = [];
  const steelDarkMat = new THREE.MeshStandardMaterial({ color: 0x3b4147, roughness: 0.44, metalness: 0.76 });
  const steelTrimMat = new THREE.MeshStandardMaterial({ color: 0x4d555c, roughness: 0.48, metalness: 0.68 });
  const rustAccentMat = new THREE.MeshStandardMaterial({
    map: atlas.steelRedOxide,
    color: 0x764238,
    roughness: 0.78,
    metalness: 0.2,
  });
  const pierMat = new THREE.MeshStandardMaterial({ color: 0x89857c, roughness: 0.94, metalness: 0.0 });
  const pierDarkMat = new THREE.MeshStandardMaterial({ color: 0x58554f, roughness: 0.96, metalness: 0.0 });
  const railSteelMat = new THREE.MeshStandardMaterial({ color: 0x7a8086, roughness: 0.68, metalness: 0.28 });
  const sleeperMat = new THREE.MeshStandardMaterial({ color: 0x50463c, roughness: 0.94, metalness: 0.0 });
  const curbMat = new THREE.MeshStandardMaterial({ color: 0xb2ada3, roughness: 0.92, metalness: 0.0 });
  const beaconRedMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
  const beaconGreenMat = new THREE.MeshBasicMaterial({ color: 0x24d665 });
  lampMats.push(beaconRedMat, beaconGreenMat);

  const pts = EDGE_SAMPLES.get('saraighat_span');
  if (!pts || pts.length < 2) return { lampMats, pierObbs, parapetSegments: [] };

  const halfW = 7.7;
  const railDeckDrop = 5.4;

  const midBridge = evaluateEdgeAt('saraighat_span', 0.5);
  const pierSamples = [0.22, 0.36, 0.5, 0.64, 0.78].map((t) => evaluateEdgeAt('saraighat_span', t));

  const trussHeightAt = (px: number, pz: number) => {
    let h = 8.6;
    for (const ps of pierSamples) {
      const dist = Math.hypot(px - ps.x, pz - ps.z);
      if (dist < 20) {
        h = Math.max(h, 8.6 + (1 - dist / 20) * 5.0);
      }
    }
    return h;
  };

  const gaugeTex = atlas.makeSignTexture('25M', '20M · 15M · 10M', '#ece7da', '#1e2830', '#b62e2a');
  const gaugeMat = new THREE.MeshStandardMaterial({ map: gaugeTex, roughness: 0.82 });

  for (const ps of pierSamples) {
    const yaw = Math.atan2(ps.tx, ps.tz);
    const gY = groundHeightAt(ps.x, ps.z);
    const pierTopY = ps.y - railDeckDrop - 0.55;
    const pierH = Math.max(10, pierTopY - gY + 4.5);

    const pierG = new THREE.Group();
    pierG.position.set(ps.x, 0, ps.z);
    pierG.rotation.y = yaw;

    const skirt = new THREE.Mesh(new THREE.BoxGeometry(19.4, 5.2, 6.0), pierDarkMat);
    skirt.position.set(0, Math.min(-2.2, gY + 0.5), 0);
    pierG.add(skirt);

    const shaft = new THREE.Mesh(new THREE.BoxGeometry(17.4, pierH, 4.4), pierMat);
    shaft.position.set(0, pierTopY - pierH / 2, 0);
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    pierG.add(shaft);

    for (const side of [-1, 1]) {
      const nose = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.5, pierH, 6), pierMat);
      nose.position.set(side * 9.0, pierTopY - pierH / 2, 0);
      pierG.add(nose);
    }

    const gauge = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 5.5), gaugeMat);
    gauge.position.set(10.85, 2.2, 0);
    gauge.rotation.y = Math.PI / 2;
    pierG.add(gauge);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(18.8, 1.25, 5.6), curbMat);
    cap.position.set(0, pierTopY + 0.5, 0);
    pierG.add(cap);

    // Mid-height seismic tie collar for 30m height
    const collar = new THREE.Mesh(new THREE.BoxGeometry(18.4, 1.1, 5.1), pierDarkMat);
    collar.position.set(0, gY + pierH * 0.48, 0);
    pierG.add(collar);

    const transGirder = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2 + 1.4, 1.05, 1.7), steelDarkMat);
    transGirder.position.set(0, pierTopY + 1.65, 0);
    pierG.add(transGirder);

    for (const brx of [-halfW + 0.25, -2.5, 2.5, halfW - 0.25]) {
      const bearing = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.9, 2.0), steelDarkMat);
      bearing.position.set(brx, pierTopY + 1.18, 0);
      pierG.add(bearing);
    }

    scene.add(pierG);

    if (pierTopY - gY > 4.0) {
      pierObbs.push({
        x: ps.x,
        z: ps.z,
        yaw,
        hw: 9.2,
        hl: 2.5,
        minY: gY - 2,
        maxY: pierTopY + 0.8,
        kind: 'pier',
      });
    }
  }

  for (let i = 0; i < pts.length - 1; i += 2) {
    const a = pts[i];
    const b = pts[Math.min(pts.length - 1, i + 2)];
    const segLen = Math.hypot(b.x - a.x, b.z - a.z);
    if (segLen < 0.5) continue;
    const mx = (a.x + b.x) / 2;
    const mz = (a.z + b.z) / 2;
    const my = (a.y + b.y) / 2;
    const segYaw = Math.atan2(b.x - a.x, b.z - a.z);
    const hA = trussHeightAt(a.x, a.z);
    const hB = trussHeightAt(b.x, b.z);
    const hM = (hA + hB) / 2;

    const segG = new THREE.Group();
    segG.position.set(mx, my, mz);
    segG.rotation.y = segYaw;

    for (const side of [-1, 1]) {
      const sx = side * halfW;
      const curbX = side * (halfW - 0.65);

      const deckCurb = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.55, segLen + 0.3), curbMat);
      deckCurb.position.set(curbX, 0.22, 0);
      deckCurb.receiveShadow = true;
      segG.add(deckCurb);

      const railTop = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, segLen + 0.3), steelTrimMat);
      railTop.position.set(side * (halfW - 1.05), 1.15, 0);
      const railMid = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, segLen + 0.3), steelTrimMat);
      railMid.position.set(side * (halfW - 1.05), 0.75, 0);
      segG.add(railTop, railMid);

      // Show overhead truss structure prominently along central elevated river crossing (y > 4.2m)
      if (my > 4.2) {
        const topLen = Math.hypot(segLen, hB - hA);
        const topChord = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.76, topLen + 0.35), steelDarkMat);
        topChord.position.set(sx, hM, 0);
        topChord.rotation.x = -Math.atan2(hB - hA, segLen);
        topChord.castShadow = true;
        segG.add(topChord);

        const midChord = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.82, segLen + 0.3), steelDarkMat);
        midChord.position.set(sx, -0.35, 0);
        const lowChord = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.88, segLen + 0.3), steelDarkMat);
        lowChord.position.set(sx, -railDeckDrop, 0);
        segG.add(midChord, lowChord);

        const postH = hM + railDeckDrop;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.54, postH, 0.54), steelTrimMat);
        post.position.set(sx, -railDeckDrop + postH / 2, -segLen * 0.45);
        post.castShadow = true;
        segG.add(post);

        const gussetTop = new THREE.Mesh(new THREE.BoxGeometry(0.82, 1.15, 1.35), rustAccentMat);
        gussetTop.position.set(sx, hM - 0.25, -segLen * 0.45);
        const gussetBot = new THREE.Mesh(new THREE.BoxGeometry(0.86, 1.1, 1.35), rustAccentMat);
        gussetBot.position.set(sx, -railDeckDrop + 0.38, -segLen * 0.45);
        segG.add(gussetTop, gussetBot);

        const diagLen = Math.hypot(segLen, hM);
        const diag = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, diagLen), steelDarkMat);
        diag.position.set(sx, hM / 2, 0);
        diag.rotation.x = (i % 4 === 0 ? 1 : -1) * Math.atan2(hM, segLen);
        segG.add(diag);

        const subDiagLen = Math.hypot(segLen, railDeckDrop);
        const subDiag = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, subDiagLen), steelDarkMat);
        subDiag.position.set(sx, -railDeckDrop / 2, 0);
        subDiag.rotation.x = (i % 4 === 0 ? -1 : 1) * Math.atan2(railDeckDrop, segLen);
        segG.add(subDiag);
      }
    }

    if (my > 4.2) {
      const railCross = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2, 0.56, 0.62), steelDarkMat);
      railCross.position.set(0, -railDeckDrop, 0);
      const roadCross = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2, 0.64, 0.62), steelDarkMat);
      roadCross.position.set(0, -0.55, 0);
      segG.add(railCross, roadCross);

      const railDeck = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.28, segLen + 0.25), steelTrimMat);
      railDeck.position.set(0, -railDeckDrop + 0.26, 0);
      segG.add(railDeck);

      for (const rx of [-0.84, 0.84]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, segLen + 0.25), railSteelMat);
        rail.position.set(rx, -railDeckDrop + 0.48, 0);
        segG.add(rail);
      }
      const sleeperCount = Math.max(2, Math.round(segLen / 1.6));
      for (let s = 0; s < sleeperCount; s++) {
        const sz = -segLen * 0.5 + ((s + 0.5) * segLen) / sleeperCount;
        const sl = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.1, 0.24), sleeperMat);
        sl.position.set(0, -railDeckDrop + 0.39, sz);
        segG.add(sl);
      }

      if (i % 4 === 0) {
        const portal = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2 + 0.7, 0.64, 0.64), steelDarkMat);
        portal.position.set(0, hM, 0);
        segG.add(portal);
        const kneeBraceL = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.26, 0.26), steelTrimMat);
        kneeBraceL.position.set(-halfW + 1.2, hM - 1.05, 0);
        kneeBraceL.rotation.z = 0.72;
        const kneeBraceR = kneeBraceL.clone();
        kneeBraceR.position.x = halfW - 1.2;
        kneeBraceR.rotation.z = -0.72;
        segG.add(kneeBraceL, kneeBraceR);

        const xLen = Math.hypot(halfW * 1.9, 1.4);
        const x1 = new THREE.Mesh(new THREE.BoxGeometry(xLen, 0.15, 0.15), steelTrimMat);
        x1.position.set(0, hM - 0.68, 0);
        x1.rotation.z = Math.atan2(1.4, halfW * 1.9);
        const x2 = x1.clone();
        x2.rotation.z = -x1.rotation.z;
        segG.add(x1, x2);

        const expJoint = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.72, 0.04, 0.28), railSteelMat);
        expJoint.position.set(0, 0.07, 0);
        segG.add(expJoint);

        for (const side of [-1, 1]) {
          const arm = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.1, 0.1), steelTrimMat);
          arm.position.set(side * (halfW - 0.7), 5.6, 0);
          const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffdfa0 });
          lampMats.push(bulbMat);
          const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.24), bulbMat);
          lamp.position.set(side * (halfW - 1.38), 5.52, 0);
          segG.add(arm, lamp);
        }
      }
    } else if (my > 0.25) {
      // Approach ramp concrete abutment apron
      const rampAbut = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2 - 0.3, Math.max(1.5, my + 2.5), segLen + 0.35), pierDarkMat);
      rampAbut.position.set(0, -Math.max(1.5, my + 2.5) * 0.5 - 0.15, 0);
      segG.add(rampAbut);
    }

    scene.add(segG);
  }

  // Maritime navigation beacons under main river span
  const navY = midBridge.y - railDeckDrop - 0.75;
  for (const [tOff, mat] of [
    [0.36, beaconRedMat] as const,
    [0.64, beaconGreenMat] as const,
  ]) {
    const bp = evaluateEdgeAt('saraighat_span', tOff);
    for (const side of [-1, 1]) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.7, 0.62), steelDarkMat);
      box.position.set(bp.x + bp.nx * side * (halfW - 0.2), navY, bp.z + bp.nz * side * (halfW - 0.2));
      const lens = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 8), mat);
      lens.position.set(bp.x + bp.nx * side * (halfW - 0.2), navY - 0.38, bp.z + bp.nz * side * (halfW - 0.2));
      scene.add(box, lens);
    }
  }

  // Twin monumental stone gateway portals guarding the 30m crossing deck
  const signTexS = atlas.makeSignTexture('SARAIGHAT BRIDGE', 'শৰাইঘাট দলং · 30M DECK · EST. 1962', '#333b42', '#f8f2e4', '#e0a92b');
  const signTexN = atlas.makeSignTexture('GUWAHATI CITY', 'শৰাইঘাট দলং · BRAHMAPUTRA', '#333b42', '#f8f2e4', '#e0a92b');
  for (const [tGate, tex, flipFace] of [
    [0.24, signTexS, 0] as const,
    [0.76, signTexN, Math.PI] as const,
  ]) {
    const endPt = evaluateEdgeAt('saraighat_span', tGate);
    const gateYaw = Math.atan2(endPt.tx, endPt.tz) + flipFace;
    const portalG = new THREE.Group();
    portalG.position.set(endPt.x, endPt.y, endPt.z);
    portalG.rotation.y = gateYaw;
    for (const side of [-1, 1]) {
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(1.75, 11.4, 2.5), pierMat);
      pylon.position.set(side * (halfW + 0.2), 5.0, 0);
      pylon.castShadow = true;
      portalG.add(pylon);
      pierObbs.push({
        x: endPt.x + Math.cos(gateYaw) * side * (halfW + 0.2),
        z: endPt.z - Math.sin(gateYaw) * side * (halfW + 0.2),
        yaw: gateYaw,
        hw: 0.9,
        hl: 1.3,
        minY: endPt.y - 1.0,
        maxY: endPt.y + 11.5,
        kind: 'pillar',
      });
    }
    const header = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2 + 2.2, 2.4, 1.6), steelDarkMat);
    header.position.set(0, 9.8, 0);
    const board = new THREE.Mesh(new THREE.PlaneGeometry(12.6, 2.0), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.48 }));
    board.position.set(0, 9.8, 0.84);
    portalG.add(header, board);
    scene.add(portalG);
  }

  return { lampMats, pierObbs, parapetSegments: [] };
}

/**
 * Builds parallel 3-lane New Saraighat Road Bridge elevated to 32m across the Brahmaputra.
 */
export function buildNewSaraighatBridge(
  scene: THREE.Scene,
  atlas: TextureAtlas,
): FlyoverBuildResult {
  const lampMats: THREE.MeshBasicMaterial[] = [];
  const pierObbs: StaticObbCollider[] = [];
  const pierMat = new THREE.MeshStandardMaterial({ color: 0xa29d93, roughness: 0.92, metalness: 0.0 });
  const pierDarkMat = new THREE.MeshStandardMaterial({ color: 0x646058, roughness: 0.95, metalness: 0.0 });
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0xc0bcb0, roughness: 0.9, metalness: 0.0, side: THREE.DoubleSide });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x454d55, roughness: 0.68, metalness: 0.25 });
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe4ad });
  lampMats.push(bulbMat);

  if (!EDGE_MAP.has('new_saraighat_span')) return { lampMats, pierObbs, parapetSegments: [] };
  const parapetSegments = buildBoxGirderDeckForEdge(
    scene,
    'new_saraighat_span',
    6.35,
    0.85,
    1.75,
    concreteMat,
    steelMat,
    bulbMat,
    pierObbs,
  );

  for (const t of [0.2, 0.35, 0.5, 0.65, 0.8]) {
    const p = evaluateEdgeAt('new_saraighat_span', t);
    const capY = p.y - 1.75;
    const gY = groundHeightAt(p.x, p.z);
    const pierH = Math.max(8, capY - gY + 4.5);
    const yaw = Math.atan2(p.tx, p.tz);
    const pier = new THREE.Group();
    pier.position.set(p.x, 0, p.z);
    pier.rotation.y = yaw;

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(12.2, 4.2, 4.6), pierDarkMat);
    plinth.position.y = Math.min(-1.2, gY);
    pier.add(plinth);
    for (const sx of [-3.5, 3.5]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(1.22, 1.52, pierH, 12), pierMat);
      col.position.set(sx, capY - pierH / 2, 0);
      col.castShadow = true;
      pier.add(col);
    }
    // Mid-height cross-beam bracing for 32m pier stability
    if (pierH > 14) {
      const tieBeam = new THREE.Mesh(new THREE.BoxGeometry(9.6, 1.15, 2.2), concreteMat);
      tieBeam.position.y = capY - pierH * 0.5;
      pier.add(tieBeam);
    }
    const cap = new THREE.Mesh(new THREE.BoxGeometry(12.6, 1.25, 3.8), concreteMat);
    cap.position.y = capY - 0.58;
    pier.add(cap);
    scene.add(pier);

    if (capY - gY > 4.0) {
      pierObbs.push({
        x: p.x,
        z: p.z,
        yaw,
        hw: 5.8,
        hl: 2.0,
        minY: gY - 2,
        maxY: capY,
        kind: 'pier',
      });
    }
  }

  const gp = evaluateEdgeAt('new_saraighat_span', 0.16);
  const signTex = atlas.makeSignTexture('NEW SARAIGHAT BRIDGE', '32M EXPRESSWAY · ↑ NORTH BANK', '#1b5a40', '#f5f2ea', '#e2b749');
  const board = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 1.45), new THREE.MeshBasicMaterial({ map: signTex, side: THREE.DoubleSide }));
  board.position.set(gp.x, gp.y + 6.2, gp.z);
  board.rotation.y = Math.atan2(gp.tx, gp.tz);
  scene.add(board);

  return { lampMats, pierObbs, parapetSegments };
}

/**
 * Builds the 6-lane extradosed cable-stayed Kumar Bhaskar Varma Setu at 35m deck height with ~69m towers.
 */
export function buildKumarBhaskarVarmaSetu(
  scene: THREE.Scene,
  atlas: TextureAtlas,
): FlyoverBuildResult {
  const lampMats: THREE.MeshBasicMaterial[] = [];
  const pierObbs: StaticObbCollider[] = [];
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0xc8c4b9, roughness: 0.88, metalness: 0.0, side: THREE.DoubleSide });
  const concreteDarkMat = new THREE.MeshStandardMaterial({ color: 0x6e6c64, roughness: 0.94, metalness: 0.0 });
  const cableMat = new THREE.MeshStandardMaterial({ color: 0xd8dce0, roughness: 0.62, metalness: 0.18 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0xd1a942, roughness: 0.72, metalness: 0.0 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x3e454e, roughness: 0.66, metalness: 0.25 });
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfff0c8 });
  const redBeacon = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
  lampMats.push(bulbMat, redBeacon);

  if (!EDGE_MAP.has('kbv_setu_span')) return { lampMats, pierObbs, parapetSegments: [] };
  const parapetSegments = buildBoxGirderDeckForEdge(
    scene,
    'kbv_setu_span',
    8.15,
    1.05,
    2.1,
    concreteMat,
    steelMat,
    bulbMat,
    pierObbs,
  );

  const hwDeck = 8.0;
  for (const t of [0.34, 0.66]) {
    const p = evaluateEdgeAt('kbv_setu_span', t);
    const yaw = Math.atan2(p.tx, p.tz);
    const gY = groundHeightAt(p.x, p.z);
    const pylonH = 34.0;
    const pierH = Math.max(14, p.y - 2.1 - gY + 6.0);

    const grp = new THREE.Group();
    grp.position.set(p.x, 0, p.z);
    grp.rotation.y = yaw;

    const base = new THREE.Mesh(new THREE.BoxGeometry(20.2, pierH, 5.6), concreteDarkMat);
    base.position.y = p.y - 2.1 - pierH / 2;
    base.castShadow = true;
    grp.add(base);

    const cutwater = new THREE.Mesh(new THREE.BoxGeometry(22.4, 4.8, 6.4), concreteDarkMat);
    cutwater.position.y = Math.min(-1.5, gY + 0.4);
    grp.add(cutwater);

    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(1.65, pylonH, 2.5), concreteMat);
      leg.position.set(s * (hwDeck + 0.15 - 0.85), p.y + pylonH * 0.48, 0);
      leg.rotation.z = s * 0.05;
      leg.castShadow = true;
      grp.add(leg);

      const band = new THREE.Mesh(new THREE.BoxGeometry(1.78, 1.5, 2.64), accentMat);
      band.position.set(s * (hwDeck + 0.15 - 1.2), p.y + pylonH - 4.4, 0);
      grp.add(band);

      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.52, 8, 8), redBeacon);
      beacon.position.set(s * (hwDeck + 0.15 - 1.45), p.y + pylonH + 0.6, 0);
      grp.add(beacon);

      for (let k = 1; k <= 10; k++) {
        const anchorZ = k * 7.6;
        const backZ = -k * 7.6;
        const topY = p.y + pylonH - 2.0 - (k - 1) * 1.45;
        const anchorX = s * (hwDeck - 0.1);
        const topX = s * (hwDeck + 0.15 - 1.15);
        for (const tz of [anchorZ, backZ]) {
          const pA = new THREE.Vector3(topX, topY, 0);
          const pB = new THREE.Vector3(anchorX, p.y + 0.55, tz);
          const dir = new THREE.Vector3().subVectors(pB, pA);
          const len = dir.length();
          const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, len, 6), cableMat);
          cable.position.copy(pA).addScaledVector(dir, 0.5);
          cable.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
          grp.add(cable);
        }
      }
    }

    const midTie = new THREE.Mesh(new THREE.BoxGeometry(hwDeck * 2 - 0.4, 1.8, 2.1), concreteMat);
    midTie.position.y = p.y + pylonH * 0.55;
    const portal = new THREE.Mesh(new THREE.BoxGeometry(hwDeck * 2 - 0.8, 2.4, 2.2), concreteMat);
    portal.position.y = p.y + pylonH - 2.4;
    portal.castShadow = true;
    grp.add(midTie, portal);
    scene.add(grp);

    pierObbs.push({
      x: p.x,
      z: p.z,
      yaw,
      hw: 9.8,
      hl: 2.7,
      minY: gY - 2,
      maxY: p.y - 2.1,
      kind: 'pier',
    });
  }

  // Approach viaduct piers beneath northern & southern ramps above ground
  for (const t of [0.14, 0.24, 0.76, 0.86]) {
    const ap = evaluateEdgeAt('kbv_setu_span', t);
    const gY = groundHeightAt(ap.x, ap.z);
    if (ap.y - gY < 4.5) continue;
    const yaw = Math.atan2(ap.tx, ap.tz);
    const pH = ap.y - 2.1 - gY + 1.5;
    const pG = new THREE.Group();
    pG.position.set(ap.x, gY, ap.z);
    pG.rotation.y = yaw;
    for (const sx of [-4.2, 4.2]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.35, pH, 10), concreteDarkMat);
      col.position.set(sx, pH * 0.5 - 0.5, 0);
      pG.add(col);
    }
    const cap = new THREE.Mesh(new THREE.BoxGeometry(14.5, 1.2, 2.8), concreteMat);
    cap.position.y = pH - 0.8;
    pG.add(cap);
    scene.add(pG);
    pierObbs.push({
      x: ap.x,
      z: ap.z,
      yaw,
      hw: 5.5,
      hl: 1.5,
      minY: gY - 1,
      maxY: ap.y - 2.1,
      kind: 'pier',
    });
  }

  const sp = evaluateEdgeAt('kbv_setu_span', 0.14);
  const nameTex = atlas.makeSignTexture(
    'KUMAR BHASKAR VARMA SETU',
    '6-LANE CABLE SETU · 35M SPAN · ↑ NORTH GUWAHATI',
    '#163e5c',
    '#fff4d2',
    '#e2b749',
  );
  const board = new THREE.Mesh(new THREE.PlaneGeometry(12.2, 1.9), new THREE.MeshBasicMaterial({ map: nameTex, side: THREE.DoubleSide }));
  board.position.set(sp.x, sp.y + 6.8, sp.z);
  board.rotation.y = Math.atan2(sp.tx, sp.tz);
  scene.add(board);

  return { lampMats, pierObbs, parapetSegments };
}

/**
 * Builds all 15.0m elevated Guwahati flyovers seamlessly without duplicates!
 */
export function buildAllGuwahatiFlyovers(
  scene: THREE.Scene,
  atlas: TextureAtlas,
): FlyoverBuildResult {
  const lampMats: THREE.MeshBasicMaterial[] = [];
  const pierObbs: StaticObbCollider[] = [];
  const parapetSegments: ParapetSegment[] = [];

  const namedSpecs = new Map<string, { title: string; subtitle: string; north: string; south: string; radius: number }>([
    [
      OSM_KEY_FLYOVERS.ganeshguri,
      {
        title: 'GANESHGURI FLYOVER',
        subtitle: 'G.S. RD · DISPUR',
        north: '↑ DISPUR · GS RD',
        south: '↑ PALTAN · PAN BAZAAR',
        radius: 15.0,
      },
    ],
    [
      OSM_KEY_FLYOVERS.maligaon,
      {
        title: 'NILACHAL FLYOVER',
        subtitle: 'MALIGAON · KAMAKHYA GATE',
        north: '↑ SANTIPUR · FANCY BAZAAR',
        south: '↑ JALUKBARI · G.U.',
        radius: 11.5,
      },
    ],
    [
      OSM_KEY_FLYOVERS.zoo,
      {
        title: 'ZOO ROAD FLYOVER',
        subtitle: 'R.G. BARUAH RD · CHANDMARI',
        north: '↑ CHANDMARI',
        south: '↑ GANESHGURI · G.S. RD',
        radius: 11.5,
      },
    ],
    [
      OSM_KEY_FLYOVERS.basistha,
      {
        title: 'BASISTHA CHARIALI FLYOVER',
        subtitle: 'NH-27 · BASISTHA',
        north: '↑ KHANAPARA',
        south: '↑ ISBT · LOKHRA',
        radius: 11.5,
      },
    ],
    [
      OSM_KEY_FLYOVERS.dispur,
      {
        title: 'DISPUR · SUPERMARKET FLYOVER',
        subtitle: 'G.S. ROAD · SECRETARIAT',
        north: '↑ SIX MILE · KHANAPARA',
        south: '↑ GANESHGURI · ULUBARI',
        radius: 11.5,
      },
    ],
    [
      OSM_KEY_FLYOVERS.bhangagarh,
      {
        title: 'BHANGAGARH FLYOVER',
        subtitle: 'G.S. ROAD · BHANGAGARH',
        north: '↑ GANESHGURI',
        south: '↑ ULUBARI · PALTAN',
        radius: 11.5,
      },
    ],
    [
      OSM_KEY_FLYOVERS.khanapara,
      {
        title: 'KHANAPARA FLYOVER',
        subtitle: 'NH-27 · SHILLONG HWY',
        north: '↑ JORABAT · EXIT',
        south: '↑ SIX MILE · DISPUR',
        radius: 11.5,
      },
    ],
  ]);

  for (const edge of ELEVATED_EDGES) {
    if (edge.surface !== 'flyover') continue;
    const mid = evaluateEdgeAt(edge.id, 0.5);
    const meta = namedSpecs.get(edge.id);
    const res = buildContinuousFlyover(scene, atlas, {
      edgeId: edge.id,
      halfWidth: edge.width * 0.5 + 0.35,
      soffitDepth: 1.5,
      title: meta?.title || edge.name.toUpperCase(),
      subtitle: meta?.subtitle || 'GUWAHATI 15M ELEVATED CORRIDOR',
      gantryNorthText: meta?.north || `↑ ${edge.name.toUpperCase()}`,
      gantrySouthText: meta?.south || `↑ ${edge.name.toUpperCase()}`,
      crossPoint: { x: mid.x, z: mid.z, clearRadius: meta?.radius ?? 11.5 },
    });
    lampMats.push(...res.lampMats);
    pierObbs.push(...res.pierObbs);
    parapetSegments.push(...res.parapetSegments);
  }

  return { lampMats, pierObbs, parapetSegments };
}

/**
 * Builds rounded intersection corner-fillet asphalt aprons, zebra stop-bar markings,
 * and sculpted landscaped rotary islands at multi-way Guwahati junctions.
 */
export function buildJunctionFilletsAndRotaries(
  scene: THREE.Scene,
  atlas: TextureAtlas,
): { lampMats: THREE.MeshBasicMaterial[]; pierObbs: StaticObbCollider[] } {
  const lampMats: THREE.MeshBasicMaterial[] = [];
  const pierObbs: StaticObbCollider[] = [];

  const apronMat = new THREE.MeshStandardMaterial({
    map: atlas.asphalt,
    color: 0x2e3237,
    roughness: 0.94,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const whitePaintMat = new THREE.MeshBasicMaterial({
    color: 0xe3decf,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const yellowPaintMat = new THREE.MeshBasicMaterial({
    color: 0xdcb038,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const curbMat = new THREE.MeshStandardMaterial({ color: 0xbcb6a9, roughness: 0.92, metalness: 0.0 });
  const grassMat = new THREE.MeshStandardMaterial({ map: atlas.grass, color: 0x456e3a, roughness: 0.96, metalness: 0.0 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x918470, roughness: 0.9, metalness: 0.0 });
  const gamosaMat = new THREE.MeshStandardMaterial({ map: atlas.gamosaWeave, roughness: 0.85, metalness: 0.0 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x434b54, roughness: 0.68, metalness: 0.25 });
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe4a8 });
  lampMats.push(bulbMat);

  const zebraStripeGeo = new THREE.PlaneGeometry(0.45, 1.85);
  zebraStripeGeo.rotateX(-Math.PI / 2);
  const zebraTransforms: Array<{ x: number; y: number; z: number; yaw: number }> = [];

  for (const node of ROAD_NODES) {
    if (node.y > 0.4) continue;
    const edgeIds = ADJACENCY.get(node.id) || [];
    const connected = edgeIds
      .map((id) => EDGE_MAP.get(id))
      .filter((e): e is NonNullable<typeof e> => !!e);
    const groundEdges = connected.filter((e) => !e.elevated);
    const elevEdges = connected.filter((e) => !!e.elevated);
    const isElevLanding = elevEdges.length > 0 && groundEdges.length > 0;
    if (!isElevLanding && (node.type === 'approach' || groundEdges.length < 3)) continue;

    const maxW = Math.max(...connected.map((e) => e.width));
    const gY = groundHeightAt(node.x, node.z);
    const filletR = node.type === 'rotary'
      ? Math.max(12.2, maxW * 0.92)
      : isElevLanding
        ? Math.max(7.2, maxW * 0.64)
        : maxW * 0.72 + 2.0;

    // Unified rounded asphalt junction apron with outer bevel shoulder so incoming curved ribbons & elevated ramps blend cleanly
    const apron = new THREE.Mesh(new THREE.CylinderGeometry(filletR, filletR + 0.6, 0.09, 28), apronMat);
    apron.position.set(node.x, gY - 0.005, node.z);
    apron.receiveShadow = true;
    scene.add(apron);

    if (isElevLanding) {
      for (const ee of elevEdges) {
        const pts = EDGE_SAMPLES.get(ee.id);
        if (!pts || pts.length < 2) continue;
        const fromStart = ee.from === node.id;
        const p = fromStart ? pts[Math.min(2, pts.length - 1)] : pts[Math.max(0, pts.length - 3)];
        const dx = p.x - node.x;
        const dz = p.z - node.z;
        const len = Math.hypot(dx, dz) || 1;
        const ux = dx / len;
        const uz = dz / len;
        const armYaw = Math.atan2(ux, uz);
        const arrowShaft = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 2.2), whitePaintMat);
        arrowShaft.rotation.order = 'YXZ';
        arrowShaft.rotation.set(-Math.PI / 2, armYaw, 0);
        arrowShaft.position.set(node.x + ux * 2.8, gY + 0.06, node.z + uz * 2.8);
        const arrowHead = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.1, 3), whitePaintMat);
        arrowHead.rotation.order = 'YXZ';
        arrowHead.rotation.set(Math.PI / 2, armYaw, 0);
        arrowHead.scale.set(1, 1, 0.05);
        arrowHead.position.set(node.x + ux * 4.35, gY + 0.065, node.z + uz * 4.35);
        scene.add(arrowShaft, arrowHead);
      }
      if (groundEdges.length < 3) continue;
    }

    // Stop bars, zebra crosswalk stripes & tapered gore markings along each ground arm
    for (const ge of groundEdges) {
      const pts = EDGE_SAMPLES.get(ge.id);
      if (!pts || pts.length < 2) continue;
      const fromStart = ge.from === node.id;
      const p = fromStart ? pts[Math.min(2, pts.length - 1)] : pts[Math.max(0, pts.length - 3)];
      const dirX = p.x - node.x;
      const dirZ = p.z - node.z;
      const len = Math.hypot(dirX, dirZ) || 1;
      const ux = dirX / len;
      const uz = dirZ / len;
      const rx = -uz;
      const rz = ux;
      const armYaw = Math.atan2(ux, uz);
      const distOut = filletR + 0.85;

      const stopBar = new THREE.Mesh(new THREE.PlaneGeometry(ge.width * 0.84, 0.44), whitePaintMat);
      stopBar.rotation.order = 'YXZ';
      stopBar.rotation.set(-Math.PI / 2, armYaw, 0);
      stopBar.position.set(node.x + ux * (distOut + 1.4), gY + 0.055, node.z + uz * (distOut + 1.4));
      scene.add(stopBar);

      // Zebra crosswalk bars batched into a single InstancedMesh
      const stripeCount = Math.max(4, Math.floor((ge.width * 0.82) / 0.95));
      for (let sIdx = 0; sIdx < stripeCount; sIdx++) {
        const lat = (sIdx - (stripeCount - 1) * 0.5) * 0.92;
        zebraTransforms.push({
          x: node.x + ux * distOut + rx * lat,
          y: gY + 0.055,
          z: node.z + uz * distOut + rz * lat,
          yaw: armYaw,
        });
      }

      // Tapered gore slip-lane chevrons on wide divided highway approaches
      if (ge.surface === 'divided') {
        const gore = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2.8), yellowPaintMat);
        gore.rotation.order = 'YXZ';
        gore.rotation.set(-Math.PI / 2, armYaw + 0.28, 0);
        gore.position.set(
          node.x + ux * (distOut + 3.2) + rx * (ge.width * 0.48),
          gY + 0.052,
          node.z + uz * (distOut + 3.2) + rz * (ge.width * 0.48),
        );
        scene.add(gore);
      }
    }

    // Curbed landscaped rotary island (only when not directly beneath a flyover pier lane)
    if (node.type === 'rotary' && !isUnderElevatedDeck(node.x, node.z, 2.0).under) {
      const islandR = 4.2;
      const rotG = new THREE.Group();
      rotG.position.set(node.x, gY, node.z);

      const curbRing = new THREE.Mesh(new THREE.CylinderGeometry(islandR, islandR + 0.25, 0.32, 24), curbMat);
      curbRing.position.y = 0.14;
      curbRing.receiveShadow = true;
      const lawn = new THREE.Mesh(new THREE.CylinderGeometry(islandR - 0.32, islandR - 0.25, 0.36, 20), grassMat);
      lawn.position.y = 0.18;
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.85, 1.25, 8), stoneMat);
      plinth.position.y = 0.85;
      plinth.castShadow = true;
      const trim = new THREE.Mesh(new THREE.CylinderGeometry(1.52, 1.52, 0.36, 8), gamosaMat);
      trim.position.y = 1.25;
      const obelisk = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.72, 2.6, 8), stoneMat);
      obelisk.position.y = 2.65;
      const pole = buildGooseneckLamp(1.1, 4.8, steelMat, bulbMat, true);
      pole.position.y = 0.2;

      rotG.add(curbRing, lawn, plinth, trim, obelisk, pole);
      scene.add(rotG);

      pierObbs.push({
        x: node.x,
        z: node.z,
        yaw: 0,
        hw: islandR - 0.45,
        hl: islandR - 0.45,
        minY: gY - 1,
        maxY: gY + 6,
        kind: 'pier',
      });
    }
  }

  if (zebraTransforms.length > 0) {
    const zInst = new THREE.InstancedMesh(zebraStripeGeo, whitePaintMat, zebraTransforms.length);
    const zDummy = new THREE.Object3D();
    for (let i = 0; i < zebraTransforms.length; i++) {
      const zt = zebraTransforms[i];
      zDummy.position.set(zt.x, zt.y, zt.z);
      zDummy.rotation.set(0, zt.yaw, 0);
      zDummy.scale.set(1, 1, 1);
      zDummy.updateMatrix();
      zInst.setMatrixAt(i, zDummy.matrix);
    }
    zInst.instanceMatrix.needsUpdate = true;
    zInst.computeBoundingSphere();
    scene.add(zInst);
  }

  return { lampMats, pierObbs };
}

/**
 * Builds composite Barricades, Highway Gas Stations, and Assamese Roadside Dhabas at dead-end termini,
 * complete with turnaround aprons and tight SAT OBB colliders.
 */
export function buildDeadEndTerminals(
  scene: THREE.Scene,
  atlas: TextureAtlas,
): { lampMats: THREE.MeshBasicMaterial[]; pierObbs: StaticObbCollider[] } {
  const lampMats: THREE.MeshBasicMaterial[] = [];
  const pierObbs: StaticObbCollider[] = [];

  const apronMat = new THREE.MeshStandardMaterial({ map: atlas.asphalt, color: 0x34383d, roughness: 0.8 });
  const concMat = new THREE.MeshStandardMaterial({ color: 0xbcb7ac, roughness: 0.84 });
  const darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x2f353b, roughness: 0.4, metalness: 0.72 });
  const hazardMat = new THREE.MeshStandardMaterial({ color: 0xd93a2b, roughness: 0.5 });
  const amberBulb = new THREE.MeshBasicMaterial({ color: 0xffb326 });
  const warmBulb = new THREE.MeshBasicMaterial({ color: 0xffe5ae });
  lampMats.push(amberBulb, warmBulb);

  // Fuel station materials
  const fuelCanopyMat = new THREE.MeshStandardMaterial({ color: 0xe66a1f, roughness: 0.34, metalness: 0.18 });
  const fuelFasciaMat = new THREE.MeshStandardMaterial({ color: 0x164173, roughness: 0.36 });
  const pumpBodyMat = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.42 });

  // Restaurant / Dhaba materials
  const dhabaWallMat = new THREE.MeshStandardMaterial({ color: 0xe7dac2, roughness: 0.82 });
  const dhabaRoofMat = new THREE.MeshStandardMaterial({ color: 0x9e3f2d, roughness: 0.68 });
  const timberMat = new THREE.MeshStandardMaterial({ color: 0x5c3c24, roughness: 0.82 });

  for (const term of TERMINAL_CAPS) {
    const gY = groundHeightAt(term.x, term.z);
    const grp = new THREE.Group();
    grp.position.set(term.x, gY, term.z);
    grp.rotation.y = term.yaw;

    const addLocalObb = (lx: number, lz: number, hw: number, hl: number, h: number) => {
      const cos = Math.cos(term.yaw);
      const sin = Math.sin(term.yaw);
      const wx = term.x + cos * lx + sin * lz;
      const wz = term.z - sin * lx + cos * lz;
      pierObbs.push({
        x: wx,
        z: wz,
        yaw: term.yaw,
        hw,
        hl,
        minY: gY - 1.0,
        maxY: gY + h,
        kind: term.kind === 'barricade' ? 'barrier' : 'pillar',
      });
    };

    if (term.kind === 'barricade') {
      const padW = Math.max(10, term.roadWidth + 2.4);
      const pad = new THREE.Mesh(new THREE.BoxGeometry(padW, 0.12, 9.5), apronMat);
      pad.position.set(0, -0.02, 0.5);
      pad.receiveShadow = true;
      grp.add(pad);

      // Concrete jersey barricade blocks across the dead end
      const blockCount = 3;
      const spacing = Math.min(3.4, (term.roadWidth - 1.0) / blockCount);
      for (let i = 0; i < blockCount; i++) {
        const bx = (i - (blockCount - 1) * 0.5) * spacing;
        const jersey = new THREE.Mesh(new THREE.BoxGeometry(spacing - 0.18, 1.15, 0.72), concMat);
        jersey.position.set(bx, 0.58, -1.2);
        jersey.castShadow = true;
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(spacing - 0.16, 0.28, 0.76), hazardMat);
        stripe.position.set(bx, 0.88, -1.2);
        grp.add(jersey, stripe);
      }

      // Overhead "ROAD CLOSED" gantry sign
      for (const sx of [-padW * 0.36, padW * 0.36]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 3.8, 8), darkSteelMat);
        post.position.set(sx, 1.9, -1.35);
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), amberBulb);
        beacon.position.set(sx, 3.9, -1.35);
        grp.add(post, beacon);
      }
      const signTex = atlas.makeSignTexture('ROAD CLOSED', term.name.toUpperCase(), '#b92e24', '#fff7e8', '#f2b824');
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(Math.min(6.4, padW * 0.76), 1.25, 0.18),
        new THREE.MeshBasicMaterial({ map: signTex }),
      );
      board.position.set(0, 3.15, -1.35);
      grp.add(board);

      addLocalObb(0, -1.2, padW * 0.45, 0.65, 3.8);
    } else if (term.kind === 'gas_station') {
      const forecourt = new THREE.Mesh(new THREE.BoxGeometry(16.5, 0.14, 15.0), concMat);
      forecourt.position.set(0, -0.02, -3.5);
      forecourt.receiveShadow = true;
      grp.add(forecourt);

      // Bold illuminated fuel canopy
      const canopyDeck = new THREE.Mesh(new THREE.BoxGeometry(13.8, 0.85, 8.8), fuelFasciaMat);
      canopyDeck.position.set(0, 4.9, -2.8);
      canopyDeck.castShadow = true;
      const canopyTrim = new THREE.Mesh(new THREE.BoxGeometry(14.0, 0.35, 9.0), fuelCanopyMat);
      canopyTrim.position.set(0, 5.38, -2.8);
      const canopyGlow = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.08, 7.2), warmBulb);
      canopyGlow.position.set(0, 4.44, -2.8);
      grp.add(canopyDeck, canopyTrim, canopyGlow);

      for (const cx of [-5.2, 5.2]) {
        for (const cz of [-5.8, 0.2]) {
          const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 4.6, 10), darkSteelMat);
          col.position.set(cx, 2.3, cz);
          col.castShadow = true;
          grp.add(col);
        }
      }

      // Twin multi-nozzle dispenser islands
      for (const px of [-2.4, 2.4]) {
        const island = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.24, 4.2), concMat);
        island.position.set(px, 0.12, -2.8);
        const pump = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.85, 1.2), pumpBodyMat);
        pump.position.set(px, 1.05, -2.8);
        pump.castShadow = true;
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.24, 1.26), fuelCanopyMat);
        cap.position.set(px, 2.02, -2.8);
        grp.add(island, pump, cap);
        addLocalObb(px, -2.8, 0.62, 1.9, 4.5);
      }

      // Rear station office kiosk + illuminated brand fascia
      const kiosk = new THREE.Mesh(new THREE.BoxGeometry(9.6, 3.3, 4.2), pumpBodyMat);
      kiosk.position.set(0, 1.65, -9.2);
      kiosk.castShadow = true;
      const kioskRoof = new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.45, 4.8), fuelFasciaMat);
      kioskRoof.position.set(0, 3.45, -9.2);
      const stationTex = atlas.makeSignTexture(term.name.toUpperCase(), 'PETROL · DIESEL · AIR · 24H', '#164173', '#fff7e8', '#e66a1f');
      const fasciaSign = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 1.25), new THREE.MeshBasicMaterial({ map: stationTex }));
      fasciaSign.position.set(0, 4.95, 1.64);
      grp.add(kiosk, kioskRoof, fasciaSign);

      // Tall illuminated highway fuel price pylon
      const pylonPole = new THREE.Mesh(new THREE.BoxGeometry(1.6, 6.2, 0.45), fuelFasciaMat);
      pylonPole.position.set(6.8, 3.1, 2.4);
      const pylonFace = new THREE.Mesh(
        new THREE.PlaneGeometry(1.4, 2.2),
        new THREE.MeshBasicMaterial({ map: atlas.makeSignTexture('FUEL 24H', 'XP95 · CNG', '#e66a1f', '#ffffff', '#164173') }),
      );
      pylonFace.position.set(6.8, 4.6, 2.65);
      grp.add(pylonPole, pylonFace);

      addLocalObb(0, -9.2, 4.9, 2.2, 3.8);
      addLocalObb(6.8, 2.4, 0.85, 0.3, 6.2);
    } else {
      // Assamese Roadside Dhaba / Highway Restaurant pavilion
      const patio = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.14, 13.5), apronMat);
      patio.position.set(0, -0.02, -3.5);
      patio.receiveShadow = true;
      grp.add(patio);

      const deck = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.32, 7.6), concMat);
      deck.position.set(0, 0.16, -6.2);
      grp.add(deck);

      // Main dining hall + pitched terracotta roof
      const hall = new THREE.Mesh(new THREE.BoxGeometry(10.6, 3.2, 5.2), dhabaWallMat);
      hall.position.set(0, 1.75, -7.2);
      hall.castShadow = true;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(7.8, 2.2, 4), dhabaRoofMat);
      roof.rotation.y = Math.PI / 4;
      roof.scale.set(1.25, 1, 0.82);
      roof.position.set(0, 4.45, -6.5);
      roof.castShadow = true;
      grp.add(hall, roof);

      // Timber veranda canopy & warm lanterns
      const awning = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.22, 3.4), dhabaRoofMat);
      awning.position.set(0, 2.95, -3.6);
      awning.rotation.x = 0.14;
      grp.add(awning);

      for (const px of [-4.8, -1.6, 1.6, 4.8]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 2.8, 8), timberMat);
        post.position.set(px, 1.5, -2.2);
        const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), warmBulb);
        lantern.position.set(px, 2.55, -2.05);
        grp.add(post, lantern);
      }

      // Outdoor wooden picnic tables
      for (const tx of [-3.2, 0, 3.2]) {
        const tbl = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.72, 0.9), timberMat);
        tbl.position.set(tx, 0.56, -3.6);
        grp.add(tbl);
      }

      const dhabaTex = atlas.makeSignTexture(term.name.toUpperCase(), 'ASSAMESE THALI · CHAI · PITHA', '#5c261b', '#fff5dc', '#e2b749');
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 1.25), new THREE.MeshBasicMaterial({ map: dhabaTex }));
      sign.position.set(0, 3.35, -1.85);
      grp.add(sign);

      addLocalObb(0, -6.0, 5.6, 4.0, 5.2);
    }

    scene.add(grp);
  }

  return { lampMats, pierObbs };
}

export interface KnockableProp {
  mesh: THREE.Object3D;
  x: number;
  y: number;
  z: number;
  baseX: number;
  baseY: number;
  baseZ: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  rz: number;
  vrx: number;
  vrz: number;
  knocked: boolean;
  radius: number;
}

/**
 * Builds instanced speed breakers, bridge/flyover steel expansion joints, W-beam guardrails,
 * retroreflective cat-eye studs, readable overhead highway gantries, and knockable cones/bollards.
 */
export function buildRoadHardwareAndDressing(
  scene: THREE.Scene,
  atlas: TextureAtlas,
): {
  lampMats: THREE.MeshBasicMaterial[];
  pierObbs: StaticObbCollider[];
  retroMats: THREE.MeshStandardMaterial[];
  knockables: KnockableProp[];
} {
  const lampMats: THREE.MeshBasicMaterial[] = [];
  const pierObbs: StaticObbCollider[] = [];
  const retroMats: THREE.MeshStandardMaterial[] = [];
  const knockables: KnockableProp[] = [];
  const dummy = new THREE.Object3D();

  // 1. Instanced Painted Speed Breakers before rotaries, signals & toll gates
  if (SPEED_BREAKERS.length > 0) {
    const sbGeo = new THREE.BoxGeometry(1, 0.085, 1.35);
    const sbMat = new THREE.MeshStandardMaterial({ color: 0xe2b32b, roughness: 0.62 });
    const sbStripeGeo = new THREE.BoxGeometry(1, 0.09, 0.44);
    const sbStripeMat = new THREE.MeshStandardMaterial({ color: 0x1e2124, roughness: 0.72 });

    const sbInst = new THREE.InstancedMesh(sbGeo, sbMat, SPEED_BREAKERS.length);
    const sbStripeInst = new THREE.InstancedMesh(sbStripeGeo, sbStripeMat, SPEED_BREAKERS.length);
    sbInst.receiveShadow = true;

    for (let i = 0; i < SPEED_BREAKERS.length; i++) {
      const sb = SPEED_BREAKERS[i];
      const gy = groundHeightAt(sb.x, sb.z);
      dummy.position.set(sb.x, gy + 0.025, sb.z);
      dummy.rotation.set(0, sb.yaw, sb.bankRad, 'YXZ');
      dummy.scale.set(sb.width, 1, 1);
      dummy.updateMatrix();
      sbInst.setMatrixAt(i, dummy.matrix);
      sbStripeInst.setMatrixAt(i, dummy.matrix);
    }
    sbInst.instanceMatrix.needsUpdate = true;
    sbStripeInst.instanceMatrix.needsUpdate = true;
    sbInst.computeBoundingSphere();
    sbStripeInst.computeBoundingSphere();
    scene.add(sbInst, sbStripeInst);
  }

  // 2. Instanced Bridge & Flyover Steel Expansion Joints every 28m
  if (EXPANSION_JOINTS.length > 0) {
    const ejGeo = new THREE.BoxGeometry(1, 0.032, 0.56);
    const ejMat = new THREE.MeshStandardMaterial({
      color: 0x5c646d,
      metalness: 0.78,
      roughness: 0.34,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const ejSealGeo = new THREE.BoxGeometry(1, 0.038, 0.14);
    const ejSealMat = new THREE.MeshStandardMaterial({ color: 0x1b1e22, roughness: 0.85 });

    const ejInst = new THREE.InstancedMesh(ejGeo, ejMat, EXPANSION_JOINTS.length);
    const ejSealInst = new THREE.InstancedMesh(ejSealGeo, ejSealMat, EXPANSION_JOINTS.length);
    for (let i = 0; i < EXPANSION_JOINTS.length; i++) {
      const ej = EXPANSION_JOINTS[i];
      dummy.position.set(ej.x, ej.y + 0.045, ej.z);
      dummy.rotation.set(0, ej.yaw, ej.bankRad, 'YXZ');
      dummy.scale.set(ej.width - 0.15, 1, 1);
      dummy.updateMatrix();
      ejInst.setMatrixAt(i, dummy.matrix);
      ejSealInst.setMatrixAt(i, dummy.matrix);
    }
    ejInst.instanceMatrix.needsUpdate = true;
    ejSealInst.instanceMatrix.needsUpdate = true;
    ejInst.computeBoundingSphere();
    ejSealInst.computeBoundingSphere();
    scene.add(ejInst, ejSealInst);
  }

  // 3. Instanced W-Beam Steel Highway Guardrails (divided highway outer shoulders only) + Cat's-Eye Studs
  const studPoints: Array<{ x: number; y: number; z: number; yaw: number }> = [];

  for (const edge of ROAD_EDGES) {
    if (edge.elevated) continue;
    const pts = EDGE_SAMPLES.get(edge.id);
    if (!pts || pts.length < 4) continue;
    const totalS = pts[pts.length - 1].s;
    const isDivided = edge.surface === 'divided';
    const fromNode = NODE_MAP.get(edge.from);
    const toNode = NODE_MAP.get(edge.to);
    const fromDeg = (ADJACENCY.get(edge.from) || []).length;
    const toDeg = (ADJACENCY.get(edge.to) || []).length;
    const trimStart = fromDeg >= 3 || fromNode?.type === 'rotary' || fromNode?.type === 'signal' ? 24 : 14;
    const trimEnd = toDeg >= 3 || toNode?.type === 'rotary' || toNode?.type === 'signal' ? 24 : 14;

    // Cat's-eye studs along divided highway & major arterial centers/edges
    if (isDivided || edge.width >= 9.5) {
      let nextStudS = 14;
      for (const p of pts) {
        if (p.s < nextStudS || p.s > totalS - 14) continue;
        nextStudS = p.s + 14;
        if (isInsideRiver(p.x, p.z)) continue;
        const yaw = Math.atan2(p.tx, p.tz);
        if (isDivided) {
          for (const side of [-1, 1]) {
            studPoints.push({ x: p.x + p.nx * side * 0.55, y: p.y + 0.055, z: p.z + p.nz * side * 0.55, yaw });
          }
        } else {
          studPoints.push({ x: p.x, y: p.y + 0.055, z: p.z, yaw });
        }
      }
    }

    // Step 1: All highway W-beam guardrails, posts, and barrier OBBs removed.
  }

  if (studPoints.length > 0) {
    const studGeo = new THREE.BoxGeometry(0.16, 0.036, 0.16);
    const studMat = new THREE.MeshStandardMaterial({
      color: 0xd9a932,
      emissive: 0xcc9010,
      emissiveIntensity: 0.18,
      roughness: 0.65,
      metalness: 0.05,
    });
    retroMats.push(studMat);
    const studInst = new THREE.InstancedMesh(studGeo, studMat, studPoints.length);
    for (let i = 0; i < studPoints.length; i++) {
      const sp = studPoints[i];
      dummy.position.set(sp.x, sp.y, sp.z);
      dummy.rotation.set(0, sp.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      studInst.setMatrixAt(i, dummy.matrix);
    }
    studInst.instanceMatrix.needsUpdate = true;
    studInst.computeBoundingSphere();
    scene.add(studInst);
  }

  // 4. Readable Overhead Directional Highway Gantries
  const gantrySteel = new THREE.MeshStandardMaterial({ color: 0x3b4248, metalness: 0.28, roughness: 0.72 });
  for (const g of HIGHWAY_GANTRIES) {
    const gy = groundHeightAt(g.x, g.z);
    const grp = new THREE.Group();
    grp.position.set(g.x, gy, g.z);
    grp.rotation.y = g.yaw;

    const hwSpan = g.spanWidth * 0.5;
    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 6.4, 8), gantrySteel);
      leg.position.set(s * hwSpan, 3.2, 0);
      leg.castShadow = false;
      grp.add(leg);

      // Tight pier OBB strictly at the outer shoulder post
      const cosY = Math.cos(g.yaw);
      const sinY = Math.sin(g.yaw);
      pierObbs.push({
        x: g.x + s * hwSpan * cosY,
        z: g.z - s * hwSpan * sinY,
        yaw: g.yaw,
        hw: 0.32,
        hl: 0.32,
        minY: gy - 1,
        maxY: gy + 6.4,
        kind: 'pier',
      });
    }

    // Truss top & bottom chords
    for (const by of [6.1, 6.75]) {
      const chord = new THREE.Mesh(new THREE.BoxGeometry(g.spanWidth + 0.6, 0.18, 0.28), gantrySteel);
      chord.position.y = by;
      grp.add(chord);
    }

    const signTex = atlas.makeSignTexture(
      g.primaryText,
      g.secondaryText,
      '#0e5438',
      '#f7f5ee',
      '#e5eef2',
    );
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex,
      roughness: 0.45,
      emissive: 0x0a2e1f,
      emissiveIntensity: 0.32,
    });
    const signF = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(10.5, g.spanWidth - 1.6), 1.95), signMat);
    signF.position.set(0, 6.3, 0.2);
    const signB = signF.clone();
    signB.position.z = -0.2;
    signB.rotation.y = Math.PI;
    grp.add(signF, signB);
    scene.add(grp);
  }

  // 5. Knockable Roadside Cones & Flexible Highway Bollards near Gantries, Toll Splits & Terminals
  const coneGeo = new THREE.ConeGeometry(0.24, 0.68, 10);
  coneGeo.translate(0, 0.34, 0);
  const coneBaseGeo = new THREE.BoxGeometry(0.46, 0.06, 0.46);
  coneBaseGeo.translate(0, 0.03, 0);
  const coneMat = new THREE.MeshStandardMaterial({ color: 0xf46224, roughness: 0.42 });
  const coneStripeGeo = new THREE.CylinderGeometry(0.145, 0.185, 0.16, 10);
  coneStripeGeo.translate(0, 0.36, 0);
  const coneWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xf7f5ef,
    emissive: 0x555555,
    emissiveIntensity: 0.25,
    roughness: 0.35,
  });

  const spawnConeAt = (cx: number, cz: number) => {
    const cy = groundHeightAt(cx, cz);
    const cg = new THREE.Group();
    cg.position.set(cx, cy, cz);
    cg.add(new THREE.Mesh(coneGeo, coneMat), new THREE.Mesh(coneBaseGeo, coneMat), new THREE.Mesh(coneStripeGeo, coneWhiteMat));
    scene.add(cg);
    knockables.push({
      mesh: cg,
      x: cx,
      y: cy,
      z: cz,
      baseX: cx,
      baseY: cy,
      baseZ: cz,
      vx: 0,
      vy: 0,
      vz: 0,
      rx: 0,
      rz: 0,
      vrx: 0,
      vrz: 0,
      knocked: false,
      radius: 0.42,
    });
  };

  for (const term of TERMINAL_CAPS) {
    const rx = Math.cos(term.yaw);
    const rz = -Math.sin(term.yaw);
    const fx = Math.sin(term.yaw);
    const fz = Math.cos(term.yaw);
    for (const side of [-1, 1]) {
      spawnConeAt(term.x + rx * side * (term.roadWidth * 0.42) + fx * 3.8, term.z + rz * side * (term.roadWidth * 0.42) + fz * 3.8);
    }
  }
  for (const sb of SPEED_BREAKERS) {
    const rx = Math.cos(sb.yaw);
    const rz = -Math.sin(sb.yaw);
    spawnConeAt(sb.x + rx * (sb.width * 0.5 + 0.35), sb.z + rz * (sb.width * 0.5 + 0.35));
    spawnConeAt(sb.x - rx * (sb.width * 0.5 + 0.35), sb.z - rz * (sb.width * 0.5 + 0.35));
  }

  return { lampMats, pierObbs, retroMats, knockables };
}

/**
 * Multi-ring outer Meghalaya plateau & North Guwahati foothill silhouette framing 35m bridge horizons.
 */
export function buildDistantHillsHorizon(scene: THREE.Scene): void {
  const ringGeo = new THREE.RingGeometry(1950, 5400, 96, 10);
  ringGeo.rotateX(-Math.PI / 2);
  const pos = ringGeo.attributes.position as THREE.BufferAttribute;
  const cols = new Float32Array(pos.count * 3);
  const cNear = new THREE.Color(0x3a5236);
  const cFar = new THREE.Color(0x475c5d);
  const cWork = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    const t = Math.max(0, Math.min(1, (r - 1950) / 3450));
    const ridge =
      (Math.sin(x * 0.0019) * Math.cos(z * 0.0017) * 0.5 + 0.5) * 145 +
      (Math.sin(x * 0.0048 + z * 0.0041) * 0.5 + 0.5) * 58;
    // Lower the elevation along the west/east Brahmaputra river channel corridor
    const inRiverChannel = Math.abs(z + 490) < 420 && Math.abs(x) > 1700 ? 0.14 : 1.0;
    const h = (-2.0 + ridge * t * 1.15) * inRiverChannel;
    pos.setY(i, h);
    cWork.copy(cNear).lerp(cFar, t);
    cols[i * 3] = cWork.r;
    cols[i * 3 + 1] = cWork.g;
    cols[i * 3 + 2] = cWork.b;
  }
  ringGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  ringGeo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.96,
    metalness: 0.0,
  });
  const mesh = new THREE.Mesh(ringGeo, mat);
  mesh.receiveShadow = false;
  scene.add(mesh);
}

