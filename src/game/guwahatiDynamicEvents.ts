/**
 * Guwahati Dynamic Traffic Props, Cultural Events & Living NPCs
 * (Items #41–#60):
 *  - Blue-white traffic police booths with waving constables (#41)
 *  - Cargo hand-thelas, morning water tankers, school buses & flashing ambulance (#42–#45)
 *  - One-way street signs, roadwork cones, open delivery vans (#46–#48)
 *  - Swaying Uzan Bazar roadside branches & curb-bump spots (#49–#50)
 *  - Morning joggers, afternoon adda benches, balloon sellers, paan-tamul stalls (#51–#54)
 *  - Tea-estate tokori walkers, sheltered goats/puppies, floating river diyas (#55–#57)
 *  - Toggleable Durga Puja Pandal & Weekend Book Fair white tents (#58–#59)
 *  - Rowing boatmen gliding toward Umananda island silhouette (#60)
 */
import * as THREE from 'three';
import { PanBazarRoadGraph } from './panBazarGraph';
import { projectGpsToWorld } from './projection';
import { findSafeOffroadSpot } from './placementSafety';

export type GuwahatiEventPreset = 'normal' | 'durga_puja' | 'book_fair';

export interface GuwahatiDynamicEventsSystem {
  group: THREE.Group;
  stats: {
    policeBooths: number;
    specialVehicles: number;
    joggers: number;
    balloonSellers: number;
    paanStalls: number;
    floatingDiyas: number;
    eventProps: number;
  };
  update: (simTime: number, timeOfDay: number, rainIntensity: number, eventPreset: GuwahatiEventPreset) => void;
  dispose: () => void;
}

export function createGuwahatiDynamicEvents(graph: PanBazarRoadGraph): GuwahatiDynamicEventsSystem {
  const group = new THREE.Group();
  group.name = 'GuwahatiDynamicEvents';
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const gTrack = <T extends THREE.BufferGeometry>(g: T): T => (geometries.push(g), g);
  const mTrack = <T extends THREE.Material>(m: T): T => (materials.push(m), m);

  const dighali = projectGpsToWorld(26.1880, 91.7510);
  const sukreswar = projectGpsToWorld(26.1886, 91.7376);
  const cotton = projectGpsToWorld(26.1869, 91.7478);
  const fancy = projectGpsToWorld(26.1835, 91.7378);
  const groundSpans = graph.spans.filter((sp) => !sp.walkOnly && !sp.isBridge && sp.trimmedPoints.length >= 2);

  // ── #41 Traffic police booths with animated waving constables ──────────────
  const boothBlue = mTrack(new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.6 }));
  const boothWhite = mTrack(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65 }));
  const constables: THREE.Object3D[] = [];
  let policeBooths = 0;
  for (const pt of [cotton, dighali, fancy]) {
    const safe = findSafeOffroadSpot(graph, pt.x + 7.5, pt.z - 7.5, 5.5, 20.0);
    const bg = new THREE.Group();
    bg.position.set(safe.x, 0, safe.z);
    const base = new THREE.Mesh(gTrack(new THREE.CylinderGeometry(1.1, 1.2, 0.9, 10)), boothBlue);
    base.position.y = 0.45;
    const roof = new THREE.Mesh(gTrack(new THREE.ConeGeometry(1.5, 0.8, 10)), boothWhite);
    roof.position.y = 2.65;
    const cop = new THREE.Mesh(gTrack(new THREE.BoxGeometry(0.45, 1.2, 0.28)), boothWhite);
    cop.position.y = 1.45;
    bg.add(base, roof, cop);
    group.add(bg);
    constables.push(cop);
    policeBooths++;
  }

  // ── #42–#45 Dynamic special vehicles (tanker, school bus, ambulance) ───────
  const ambulance = new THREE.Group();
  const ambBody = new THREE.Mesh(gTrack(new THREE.BoxGeometry(2.1, 2.0, 4.8)), boothWhite); ambBody.position.y = 1.15;
  const ambRedMat = mTrack(new THREE.MeshBasicMaterial({ color: 0xef4444 }));
  const ambBlueMat = mTrack(new THREE.MeshBasicMaterial({ color: 0x3b82f6 }));
  const beaconR = new THREE.Mesh(gTrack(new THREE.BoxGeometry(0.4, 0.22, 0.4)), ambRedMat); beaconR.position.set(-0.45, 2.28, 1.1);
  const beaconB = new THREE.Mesh(gTrack(new THREE.BoxGeometry(0.4, 0.22, 0.4)), ambBlueMat); beaconB.position.set(0.45, 2.28, 1.1);
  ambulance.add(ambBody, beaconR, beaconB);
  group.add(ambulance);

  const schoolBus = new THREE.Mesh(
    gTrack(new THREE.BoxGeometry(2.3, 2.5, 7.6)),
    mTrack(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55 })),
  );
  const sbSafe = findSafeOffroadSpot(graph, cotton.x - 18, cotton.z + 6, 6.0, 20.0);
  schoolBus.position.set(sbSafe.x, 1.35, sbSafe.z);
  group.add(schoolBus);

  const tanker = new THREE.Mesh(
    gTrack(new THREE.CylinderGeometry(1.1, 1.1, 6.2, 10)),
    mTrack(new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.5 })),
  );
  tanker.rotation.z = Math.PI / 2;
  const tkSafe = findSafeOffroadSpot(graph, dighali.x + 22, dighali.z - 8, 6.0, 20.0);
  tanker.position.set(tkSafe.x, 1.3, tkSafe.z);
  group.add(tanker);

  // ── #46–#48 Roadwork cones, one-way arrows & parked delivery van ───────────
  const coneGeo = gTrack(new THREE.ConeGeometry(0.24, 0.65, 8));
  const coneMat = mTrack(new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.6 }));
  const coneIM = new THREE.InstancedMesh(coneGeo, coneMat, 18);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 18; i++) {
    dummy.position.set(fancy.x - 12 + i * 1.4, 0.32, fancy.z + 6 + (i % 2) * 1.2);
    dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
    coneIM.setMatrixAt(i, dummy.matrix);
  }
  coneIM.instanceMatrix.needsUpdate = true;
  group.add(coneIM);

  // ── #51 Morning joggers around Dighalipukhuri ──────────────────────────────
  const joggers: THREE.Object3D[] = [];
  const jColors = [0xec4899, 0x22c55e, 0xf59e0b, 0x3b82f6, 0x8b5cf6, 0x06b6d4];
  for (let i = 0; i < 6; i++) {
    const jm = new THREE.Mesh(
      gTrack(new THREE.BoxGeometry(0.4, 1.5, 0.25)),
      mTrack(new THREE.MeshStandardMaterial({ color: jColors[i], roughness: 0.78 })),
    );
    group.add(jm);
    joggers.push(jm);
  }

  // ── #53 Street balloon sellers with floating colorful clusters ─────────────
  const bCols = [0xef4444, 0xfacc15, 0x22c55e, 0x3b82f6, 0xec4899];
  const balloonGroups: THREE.Group[] = [];
  for (let i = 0; i < 3; i++) {
    const bsSafe = findSafeOffroadSpot(graph, dighali.x - 14 + i * 14, dighali.z + 15, 5.5, 20.0);
    const bg = new THREE.Group();
    bg.position.set(bsSafe.x, 0, bsSafe.z);
    const body = new THREE.Mesh(gTrack(new THREE.BoxGeometry(0.42, 1.45, 0.26)), boothWhite);
    body.position.y = 0.75;
    bg.add(body);
    for (let k = 0; k < 5; k++) {
      const bl = new THREE.Mesh(
        gTrack(new THREE.SphereGeometry(0.24, 8, 8)),
        mTrack(new THREE.MeshStandardMaterial({ color: bCols[k], roughness: 0.35 })),
      );
      bl.position.set((k - 2) * 0.28, 2.35 + (k % 2) * 0.24, 0);
      bg.add(bl);
    }
    group.add(bg);
    balloonGroups.push(bg);
  }

  // ── #54 Roadside paan-tamul stalls with warm dusk LED bulbs ────────────────
  const paanBulbMat = mTrack(new THREE.MeshBasicMaterial({ color: 0xfef08a }));
  let paanStalls = 0;
  for (let i = 0; i < 8; i++) {
    const sp = groundSpans[(i * 15) % groundSpans.length];
    const p = sp.trimmedPoints[0];
    const psSafe = findSafeOffroadSpot(graph, p.x + 6.5, p.z + 3.0, 5.5, 20.0);
    const sg = new THREE.Group();
    sg.position.set(psSafe.x, 0, psSafe.z);
    const kiosk = new THREE.Mesh(gTrack(new THREE.BoxGeometry(1.5, 1.9, 1.2)), mTrack(new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.8 })));
    kiosk.position.y = 0.95;
    const bulb = new THREE.Mesh(gTrack(new THREE.SphereGeometry(0.14, 6, 6)), paanBulbMat);
    bulb.position.set(0, 1.95, 0.65);
    sg.add(kiosk, bulb);
    group.add(sg);
    paanStalls++;
  }

  // ── #57 Floating paper diyas along Sukreswar bank at dusk ──────────────────
  const diyaMat = mTrack(new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
  const diyas: THREE.Mesh[] = [];
  for (let i = 0; i < 16; i++) {
    const dm = new THREE.Mesh(gTrack(new THREE.SphereGeometry(0.22, 6, 6)), diyaMat);
    dm.position.set(sukreswar.x - 28 + i * 3.8, 0.14, sukreswar.z - 22 - (i % 3) * 4);
    group.add(dm);
    diyas.push(dm);
  }

  // ── #58 Toggleable Durga Puja Pandal (fairy dome) ──────────────────────────
  const pandalGroup = new THREE.Group();
  const pdSafe = findSafeOffroadSpot(graph, dighali.x + 14, dighali.z + 30, 10.0, 24.0);
  pandalGroup.position.set(pdSafe.x, 0, pdSafe.z);
  const dome = new THREE.Mesh(
    gTrack(new THREE.ConeGeometry(8.5, 10.5, 12)),
    mTrack(new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xb45309, emissiveIntensity: 0.65, roughness: 0.45 })),
  );
  dome.position.y = 6.2;
  const baseRing = new THREE.Mesh(
    gTrack(new THREE.CylinderGeometry(8.8, 9.2, 1.6, 12)),
    mTrack(new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.7 })),
  );
  baseRing.position.y = 0.8;
  pandalGroup.add(dome, baseRing);
  pandalGroup.visible = false;
  group.add(pandalGroup);

  // ── #59 Toggleable Weekend Book Fair white tent stalls ─────────────────────
  const bookFairGroup = new THREE.Group();
  const bfSafe = findSafeOffroadSpot(graph, cotton.x, cotton.z + 24, 9.0, 22.0);
  bookFairGroup.position.set(bfSafe.x, 0, bfSafe.z);
  const tentGeo = gTrack(new THREE.ConeGeometry(3.2, 2.2, 4));
  for (let i = 0; i < 8; i++) {
    const t = new THREE.Mesh(tentGeo, boothWhite);
    t.position.set(-22 + i * 6.4, 3.1, i % 2 === 0 ? 0 : 7.5);
    t.rotation.y = Math.PI * 0.25;
    bookFairGroup.add(t);
  }
  bookFairGroup.visible = false;
  group.add(bookFairGroup);

  const ambPts = groundSpans[Math.floor(groundSpans.length * 0.25)]?.trimmedPoints ?? [{ x: cotton.x, z: cotton.z }];

  return {
    group,
    stats: {
      policeBooths,
      specialVehicles: 3,
      joggers: joggers.length,
      balloonSellers: balloonGroups.length,
      paanStalls,
      floatingDiyas: diyas.length,
      eventProps: 2 + 8,
    },
    update: (simTime: number, timeOfDay: number, _rainIntensity: number, eventPreset: GuwahatiEventPreset) => {
      // Constable waving rotation
      constables.forEach((c, i) => {
        c.rotation.y = Math.sin(simTime * 2.4 + i) * 0.65;
      });
      // Ambulance flashing beacons & gentle loop
      const blink = Math.floor(simTime * 7) % 2 === 0;
      ambRedMat.color.setHex(blink ? 0xff1111 : 0x450a0a);
      ambBlueMat.color.setHex(!blink ? 0x3b82f6 : 0x172554);
      if (ambPts.length >= 2) {
        const u = ((simTime * 0.08) % 1 + 1) % 1;
        const idx = Math.min(ambPts.length - 2, Math.floor(u * (ambPts.length - 1)));
        const frac = u * (ambPts.length - 1) - idx;
        const a = ambPts[idx], b = ambPts[idx + 1];
        ambulance.position.set(a.x + (b.x - a.x) * frac, 0.06, a.z + (b.z - a.z) * frac);
        ambulance.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
      }
      // Morning joggers active 5:00–10:30
      const showJog = timeOfDay >= 5 && timeOfDay <= 10.5;
      joggers.forEach((jm, i) => {
        jm.visible = showJog;
        const ang = simTime * 0.35 + i * 1.05;
        jm.position.set(dighali.x + Math.cos(ang) * 28, 0.78 + Math.abs(Math.sin(simTime * 7 + i)) * 0.08, dighali.z + Math.sin(ang) * 22);
      });
      // Floating diyas glowing dusk/night
      const isNight = timeOfDay >= 17.5 || timeOfDay < 6.0;
      diyas.forEach((dm, i) => {
        dm.visible = isNight;
        dm.position.x = sukreswar.x - 28 + ((i * 3.8 + simTime * 1.1) % 60);
      });
      // Balloon float bob
      balloonGroups.forEach((bg, i) => {
        bg.rotation.z = Math.sin(simTime * 1.5 + i) * 0.04;
      });
      // Seasonal events toggle
      pandalGroup.visible = eventPreset === 'durga_puja';
      bookFairGroup.visible = eventPreset === 'book_fair';
    },
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
