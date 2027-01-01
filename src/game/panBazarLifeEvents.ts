/**
 * Pan Bazar Living Events, Gamusa Collectibles & Greeting Reactions
 * (Items #11–#20, #41, #45):
 *  - Morning newspaper delivery cyclists (#11)
 *  - Pushcart kulfi & ice-cream carts near Dighalipukhuri (#12)
 *  - Street cobblers & key-makers under tarpaulin shades (#13)
 *  - Afternoon school-dismissal crowd surges (#14)
 *  - Flower-garland vendors beside Sukreswar Ghat steps (#15)
 *  - Wandering Brahmaputra cows along quieter Uzan Bazar verges (#16)
 *  - Waving E-rickshaw (Toto) passengers for spontaneous mini-fares (#17)
 *  - Animated flapping cloth awnings & monsoon tarpaulins (#18)
 *  - Evening sandhya aarti warm glow at Sukreswar & roadside shrines (#19)
 *  - Bihu dhol & pepa street-performer gathering at Dighalipukhuri at dusk (#20)
 *  - 10 Hidden golden Gamusa Collectible Ribbons (#41)
 *  - Horn-to-Greet wave reaction trigger (#45)
 */
import * as THREE from 'three';
import { PanBazarRoadGraph } from './panBazarGraph';
import { projectGpsToWorld } from './projection';
import { findSafeOffroadSpot } from './placementSafety';

export interface GamusaSpot {
  id: string;
  label: string;
  x: number;
  z: number;
}

export interface TotoFareSpot {
  id: string;
  x: number;
  z: number;
  destLabel: string;
  destX: number;
  destZ: number;
}

export interface PanBazarLifeEventsSystem {
  group: THREE.Group;
  gamusaSpots: GamusaSpot[];
  totoFares: TotoFareSpot[];
  stats: {
    cyclists: number;
    kulfiCarts: number;
    cobblers: number;
    schoolKids: number;
    flowerVendors: number;
    cows: number;
    totoPassengers: number;
    flappingAwnings: number;
    aartiShrines: number;
    bihuPerformers: number;
    gamusas: number;
  };
  update: (simTime: number, timeOfDay: number, rainIntensity: number, collectedGamusa: string[]) => void;
  triggerGreet: (x: number, z: number, simTime: number) => boolean;
  dispose: () => void;
}

export function createPanBazarLifeEvents(graph: PanBazarRoadGraph): PanBazarLifeEventsSystem {
  const group = new THREE.Group();
  group.name = 'PanBazarLifeEvents';
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const greetPoints: Array<{ x: number; z: number; obj: THREE.Object3D; waveUntil: number }> = [];

  // Shared micro-geometries
  const headGeo = trackGeo(new THREE.SphereGeometry(0.18, 7, 6));
  const torsoGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.62, 0.24));
  const skinMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc89068, roughness: 0.8 }));

  const makePerson = (shirtHex: number, x: number, z: number, scale = 1): THREE.Group => {
    const p = new THREE.Group();
    const body = new THREE.Mesh(torsoGeo, trackMat(new THREE.MeshStandardMaterial({ color: shirtHex, roughness: 0.82 })));
    body.position.y = 1.02;
    const head = new THREE.Mesh(headGeo, skinMat);
    head.position.y = 1.48;
    p.add(body, head);
    p.position.set(x, 0, z);
    p.scale.setScalar(scale);
    return p;
  };

  const groundSpans = graph.spans.filter((sp) => !sp.walkOnly && !sp.isBridge && sp.trimmedPoints.length >= 2);
  const dighali = projectGpsToWorld(26.1880, 91.7510);
  const sukreswar = projectGpsToWorld(26.1886, 91.7376);
  const highCourt = projectGpsToWorld(26.1897, 91.7495);
  const uzanBazar = projectGpsToWorld(26.1914, 91.7525);
  const cotton = projectGpsToWorld(26.1869, 91.7478);

  // ── #11 Morning newspaper delivery cyclists ─────────────────────────────────
  const cyclists: Array<{ grp: THREE.Group; spanPts: Array<{ x: number; z: number }>; speed: number; offset: number }> = [];
  const wheelGeo = trackGeo(new THREE.TorusGeometry(0.32, 0.05, 6, 12));
  const wheelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.85 }));
  const paperMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.9 }));
  for (let i = 0; i < 6; i++) {
    const sp = groundSpans[(i * 11) % groundSpans.length];
    const grp = new THREE.Group();
    const w1 = new THREE.Mesh(wheelGeo, wheelMat); w1.position.set(0, 0.34, 0.48); w1.rotation.y = Math.PI / 2;
    const w2 = new THREE.Mesh(wheelGeo, wheelMat); w2.position.set(0, 0.34, -0.48); w2.rotation.y = Math.PI / 2;
    const rider = makePerson(0x0284c7, 0, -0.05, 0.92);
    const papers = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.45, 0.25, 0.35)), paperMat);
    papers.position.set(0, 0.82, -0.46);
    grp.add(w1, w2, rider, papers);
    group.add(grp);
    cyclists.push({ grp, spanPts: sp.trimmedPoints, speed: 0.06 + (i % 3) * 0.02, offset: i * 0.17 });
  }

  // ── #12 Kulfi & ice-cream pushcarts with pastel umbrellas at Dighalipukhuri ─
  const kulfiColors = [0xfda4af, 0xfde68a, 0x93c5fd, 0xa7f3d0];
  let kulfiCarts = 0;
  for (let i = 0; i < 4; i++) {
    const cg = new THREE.Group();
    const box = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.5, 0.95, 0.95)),
      trackMat(new THREE.MeshStandardMaterial({ color: kulfiColors[i], roughness: 0.55 })),
    );
    box.position.y = 0.72;
    const umb = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(1.15, 0.48, 8)),
      trackMat(new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? 0xf43f5e : 0x0ea5e9, roughness: 0.65 })),
    );
    umb.position.y = 2.1;
    const pole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.04, 0.04, 1.4, 6)), wheelMat);
    pole.position.y = 1.4;
    const vendor = makePerson(0xffffff, 0.95, 0, 0.95);
    cg.add(box, umb, pole, vendor);
    const kSafe = findSafeOffroadSpot(graph, dighali.x - 18 + i * 11.5, dighali.z + 18 + (i % 2) * 3, 5.5, 20.0);
    cg.position.set(kSafe.x, 0, kSafe.z);
    group.add(cg);
    greetPoints.push({ x: cg.position.x, z: cg.position.z, obj: vendor, waveUntil: 0 });
    kulfiCarts++;
  }

  // ── #13 Street cobblers & key-makers under tarpaulin shades near High Court ─
  const tarpMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.86 }));
  let cobblers = 0;
  for (let i = 0; i < 3; i++) {
    const g = new THREE.Group();
    const tarp = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.2, 0.08, 1.8)), tarpMat);
    tarp.position.y = 1.65;
    tarp.rotation.x = 0.14;
    const artisan = makePerson(0x78350f, 0, 0, 0.72);
    g.add(tarp, artisan);
    const cSafe = findSafeOffroadSpot(graph, highCourt.x - 8 + i * 7.5, highCourt.z + 6, 5.5, 20.0);
    g.position.set(cSafe.x, 0, cSafe.z);
    group.add(g);
    greetPoints.push({ x: g.position.x, z: g.position.z, obj: artisan, waveUntil: 0 });
    cobblers++;
  }

  // ── #14 Afternoon school-dismissal crowd surges ─────────────────────────────
  const schoolKidsGrp = new THREE.Group();
  let schoolKids = 0;
  for (let i = 0; i < 16; i++) {
    const kid = makePerson(i % 2 === 0 ? 0xfef9c3 : 0xe0f2fe, cotton.x - 12 + (i % 8) * 3.1, cotton.z + 8 + Math.floor(i / 8) * 2.4, 0.82);
    schoolKidsGrp.add(kid);
    schoolKids++;
  }
  group.add(schoolKidsGrp);

  // ── #15 Flower-garland vendors with marigold chains at Sukreswar Ghat ───────
  const marigoldMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0x9a3412, emissiveIntensity: 0.25, roughness: 0.8 }));
  let flowerVendors = 0;
  for (let i = 0; i < 4; i++) {
    const fSafe = findSafeOffroadSpot(graph, sukreswar.x - 7 + i * 4.5, sukreswar.z + 5, 5.5, 20.0);
    const fx = fSafe.x, fz = fSafe.z;
    const stall = new THREE.Group();
    stall.position.set(fx, 0, fz);
    const garland = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.32, 0.08, 6, 12)), marigoldMat);
    garland.position.set(0, 0.9, 0.5);
    const v = makePerson(0xdbeafe, 0, 0, 0.95);
    stall.add(garland, v);
    group.add(stall);
    greetPoints.push({ x: fx, z: fz, obj: v, waveUntil: 0 });
    flowerVendors++;
  }

  // ── #16 Wandering Brahmaputra cows along quieter Uzan Bazar verges ──────────
  const cows: Array<{ grp: THREE.Group; baseX: number; baseZ: number; phase: number }> = [];
  const cowBodyGeo = trackGeo(new THREE.BoxGeometry(1.45, 0.82, 0.62));
  const cowHeadGeo = trackGeo(new THREE.BoxGeometry(0.45, 0.38, 0.36));
  const cowMatA = trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.9 }));
  const cowMatB = trackMat(new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.9 }));
  for (let i = 0; i < 5; i++) {
    const cg = new THREE.Group();
    const mat = i % 2 === 0 ? cowMatA : cowMatB;
    const b = new THREE.Mesh(cowBodyGeo, mat); b.position.y = 0.82;
    const h = new THREE.Mesh(cowHeadGeo, mat); h.position.set(0.88, 1.05, 0);
    cg.add(b, h);
    const cwSafe = findSafeOffroadSpot(graph, uzanBazar.x - 28 + i * 14, uzanBazar.z + 9 + (i % 2) * 3.5, 6.0, 20.0);
    const bx = cwSafe.x, bz = cwSafe.z;
    cg.position.set(bx, 0, bz);
    group.add(cg);
    cows.push({ grp: cg, baseX: bx, baseZ: bz, phase: i * 1.4 });
  }

  // ── #17 Waving E-rickshaw (Toto) passengers for spontaneous mini-fares ──────
  const tp1 = findSafeOffroadSpot(graph, dighali.x + 8, dighali.z + 12, 5.0, 20.0);
  const tp2 = findSafeOffroadSpot(graph, sukreswar.x + 6, sukreswar.z + 12, 5.0, 20.0);
  const tp3 = findSafeOffroadSpot(graph, uzanBazar.x - 10, uzanBazar.z + 12, 5.0, 20.0);
  const totoFares: TotoFareSpot[] = [
    { id: 'toto_1', x: tp1.x, z: tp1.z, destLabel: 'Cotton University Gate', destX: cotton.x, destZ: cotton.z },
    { id: 'toto_2', x: tp2.x, z: tp2.z, destLabel: 'High Court Corner', destX: highCourt.x, destZ: highCourt.z },
    { id: 'toto_3', x: tp3.x, z: tp3.z, destLabel: 'Dighalipukhuri Park', destX: dighali.x, destZ: dighali.z },
  ];
  const totoRingGeo = trackGeo(new THREE.RingGeometry(1.1, 1.45, 20));
  totoRingGeo.rotateX(-Math.PI / 2);
  const totoRingMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.72, side: THREE.DoubleSide }));
  const totoPaxMeshes: THREE.Object3D[] = [];
  for (const tf of totoFares) {
    const pax = makePerson(0x16a34a, tf.x, tf.z, 1.0);
    const ring = new THREE.Mesh(totoRingGeo, totoRingMat);
    ring.position.set(tf.x, 0.11, tf.z);
    group.add(pax, ring);
    totoPaxMeshes.push(pax);
    greetPoints.push({ x: tf.x, z: tf.z, obj: pax, waveUntil: 0 });
  }

  // ── #18 Animated flapping cloth awnings & monsoon tarpaulins ────────────────
  const awnings: THREE.Mesh[] = [];
  const awnGeo = trackGeo(new THREE.PlaneGeometry(3.2, 1.5));
  const awnMatA = trackMat(new THREE.MeshStandardMaterial({ color: 0x2563eb, side: THREE.DoubleSide, roughness: 0.85 }));
  const awnMatB = trackMat(new THREE.MeshStandardMaterial({ color: 0xe11d48, side: THREE.DoubleSide, roughness: 0.85 }));
  for (let i = 0; i < 16; i++) {
    const sp = groundSpans[(i * 7) % groundSpans.length];
    const p = sp.trimmedPoints[0];
    const am = new THREE.Mesh(awnGeo, i % 2 === 0 ? awnMatA : awnMatB);
    am.position.set(p.x + (i % 2 === 0 ? 5.2 : -5.2), 3.35, p.z);
    am.rotation.x = -Math.PI * 0.36;
    group.add(am);
    awnings.push(am);
  }

  // ── #19 Evening sandhya aarti warm glow at Sukreswar & shrines ──────────────
  const aartiGlows: THREE.Mesh[] = [];
  const aartiGeo = trackGeo(new THREE.SphereGeometry(2.6, 12, 10));
  const aartiMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.0, depthWrite: false }));
  const shrineCoords = [sukreswar, highCourt, dighali];
  for (const sc of shrineCoords) {
    const gl = new THREE.Mesh(aartiGeo, aartiMat);
    gl.position.set(sc.x, 2.5, sc.z);
    group.add(gl);
    aartiGlows.push(gl);
  }

  // ── #20 Periodic Bihu dhol & pepa street-performers at Dighalipukhuri dusk ──
  const bihuSafe = findSafeOffroadSpot(graph, dighali.x + 2, dighali.z + 24, 6.5, 22.0);
  const bihuGroup = new THREE.Group();
  bihuGroup.position.set(bihuSafe.x, 0, bihuSafe.z);
  const bihuOffsets = [-2.2, -0.7, 0.8, 2.3];
  const dholGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.18, 0.65, 8));
  dholGeo.rotateZ(Math.PI / 2);
  const dholMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.6 }));
  const bihuDancers: THREE.Object3D[] = [];
  bihuOffsets.forEach((ox, idx) => {
    const dancer = makePerson(idx % 2 === 0 ? 0xfef3c7 : 0xb91c1c, ox, idx % 2 === 0 ? 0 : 0.9, 1.0);
    if (idx === 1 || idx === 2) {
      const dhol = new THREE.Mesh(dholGeo, dholMat);
      dhol.position.set(0, 1.0, 0.32);
      dancer.add(dhol);
    }
    bihuGroup.add(dancer);
    bihuDancers.push(dancer);
    greetPoints.push({ x: dighali.x + 2 + ox, z: dighali.z + 24, obj: dancer, waveUntil: 0 });
  });
  group.add(bihuGroup);

  // ── #41 10 Hidden golden Gamusa Collectible Ribbons ─────────────────────────
  const gamusaGps: Array<{ id: string; label: string; lat: number; lon: number }> = [
    { id: 'gam_1', label: 'Kachari Ghat Overlook', lat: 26.1895, lon: 91.7440 },
    { id: 'gam_2', label: 'Sukreswar Temple Terrace', lat: 26.1886, lon: 91.7376 },
    { id: 'gam_3', label: 'Uzan Bazar River Bend', lat: 26.1916, lon: 91.7530 },
    { id: 'gam_4', label: 'Dighalipukhuri East Corner', lat: 26.1882, lon: 91.7524 },
    { id: 'gam_5', label: 'Cotton University Courtyard', lat: 26.1869, lon: 91.7478 },
    { id: 'gam_6', label: 'Book Lane Arch', lat: 26.1852, lon: 91.7458 },
    { id: 'gam_7', label: 'High Court Avenue', lat: 26.1896, lon: 91.7495 },
    { id: 'gam_8', label: 'Fancy Bazar Spice Alley', lat: 26.1835, lon: 91.7378 },
    { id: 'gam_9', label: 'Paltan Bazar Station Plaza', lat: 26.1823, lon: 91.7503 },
    { id: 'gam_10', label: 'Pan Bazar Water Tower Hill', lat: 26.1860, lon: 91.7420 },
  ];
  const gamusaSpots: GamusaSpot[] = [];
  const gamusaMeshes: THREE.Mesh[] = [];
  const gamGeo = trackGeo(new THREE.BoxGeometry(0.95, 0.42, 0.08));
  const gamMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xdc2626,
    emissiveIntensity: 0.72,
    roughness: 0.3,
  }));
  const gamHaloGeo = trackGeo(new THREE.TorusGeometry(0.75, 0.05, 6, 16));
  const gamHaloMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.75 }));
  for (const gp of gamusaGps) {
    const rawWp = projectGpsToWorld(gp.lat, gp.lon);
    const wp = findSafeOffroadSpot(graph, rawWp.x, rawWp.z, 3.0, 16.0);
    gamusaSpots.push({ id: gp.id, label: gp.label, x: wp.x, z: wp.z });
    const mesh = new THREE.Mesh(gamGeo, gamMat);
    mesh.position.set(wp.x, 1.55, wp.z);
    const halo = new THREE.Mesh(gamHaloGeo, gamHaloMat);
    mesh.add(halo);
    group.add(mesh);
    gamusaMeshes.push(mesh);
  }

  return {
    group,
    gamusaSpots,
    totoFares,
    stats: {
      cyclists: cyclists.length,
      kulfiCarts,
      cobblers,
      schoolKids,
      flowerVendors,
      cows: cows.length,
      totoPassengers: totoFares.length,
      flappingAwnings: awnings.length,
      aartiShrines: aartiGlows.length,
      bihuPerformers: bihuDancers.length,
      gamusas: gamusaSpots.length,
    },
    update: (simTime: number, timeOfDay: number, rainIntensity: number, collectedGamusa: string[]) => {
      // Cyclists active especially in morning (5:00–11:00) & mild daytime
      const showCyclists = timeOfDay >= 5 && timeOfDay < 19;
      for (const c of cyclists) {
        c.grp.visible = showCyclists;
        if (!showCyclists) continue;
        const pts = c.spanPts;
        const u = ((simTime * c.speed + c.offset) % 1 + 1) % 1;
        const idx = Math.min(pts.length - 2, Math.floor(u * (pts.length - 1)));
        const frac = u * (pts.length - 1) - idx;
        const a = pts[idx], b = pts[idx + 1];
        c.grp.position.set(a.x + (b.x - a.x) * frac, 0.05, a.z + (b.z - a.z) * frac);
        c.grp.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
      }

      // Afternoon school crowd (13:30–16:30)
      schoolKidsGrp.visible = timeOfDay >= 13.0 && timeOfDay <= 17.0;

      // Gentle cow grazing sway
      for (const cow of cows) {
        cow.grp.position.x = cow.baseX + Math.sin(simTime * 0.22 + cow.phase) * 1.8;
        cow.grp.rotation.y = Math.cos(simTime * 0.22 + cow.phase) > 0 ? 0 : Math.PI;
      }

      // Toto passenger friendly idle wave
      for (let i = 0; i < totoPaxMeshes.length; i++) {
        totoPaxMeshes[i].position.y = Math.abs(Math.sin(simTime * 3.1 + i)) * 0.09;
      }

      // Rain/wind-reactive flapping awnings
      const flapAmp = 0.06 + rainIntensity * 0.24;
      for (let i = 0; i < awnings.length; i++) {
        awnings[i].rotation.x = -Math.PI * 0.36 + Math.sin(simTime * (3.5 + rainIntensity * 4) + i) * flapAmp;
      }

      // Sandhya aarti dusk glow (17:45–20:30)
      const aartiOn = timeOfDay >= 17.75 && timeOfDay <= 20.5;
      aartiMat.opacity = aartiOn ? 0.14 + Math.sin(simTime * 4.2) * 0.05 : 0;

      // Bihu dhol dancers active around dusk (17:00–21:30)
      const bihuOn = timeOfDay >= 17.0 && timeOfDay <= 21.5;
      bihuGroup.visible = bihuOn;
      if (bihuOn) {
        bihuDancers.forEach((d, i) => {
          d.position.y = Math.abs(Math.sin(simTime * 5.2 + i * 0.9)) * 0.22;
          d.rotation.y = Math.sin(simTime * 2.1 + i) * 0.35;
        });
      }

      // Golden Gamusa spin & collected visibility
      for (let i = 0; i < gamusaMeshes.length; i++) {
        const collected = collectedGamusa.includes(gamusaSpots[i].id);
        gamusaMeshes[i].visible = !collected;
        if (!collected) {
          gamusaMeshes[i].rotation.y = simTime * 1.6 + i;
          gamusaMeshes[i].position.y = 1.55 + Math.sin(simTime * 2.8 + i) * 0.18;
        }
      }

      // Friendly wave bounce after Horn-to-Greet
      for (const g of greetPoints) {
        if (simTime < g.waveUntil) {
          g.obj.position.y = Math.abs(Math.sin(simTime * 12)) * 0.35;
        }
      }
    },
    triggerGreet: (x: number, z: number, simTime: number): boolean => {
      let greeted = false;
      for (const g of greetPoints) {
        if (Math.hypot(g.x - x, g.z - z) < 24) {
          g.waveUntil = simTime + 1.4;
          greeted = true;
        }
      }
      return greeted;
    },
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
