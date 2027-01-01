import * as THREE from 'three';

export interface FerryKioskSpot {
  id: string;
  ghatName: string;
  x: number;
  z: number;
  radius: number;
  routeLabel: string;
  fareInr: number;
  schedule: string;
}

export interface FerryDockSpot {
  id: string;
  ghatName: string;
  x: number;
  z: number;
  radius: number;
}

export interface BrahmaputraRiverfrontBuild {
  group: THREE.Group;
  kiosks: FerryKioskSpot[];
  docks: FerryDockSpot[];
  update: (simTime: number) => void;
  dispose: () => void;
}

function makeSignTexture(title: string, subtitle: string, bgHex: string, accentHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, c.width - 16, c.height - 16);
    ctx.fillStyle = accentHex;
    ctx.font = 'bold 34px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, c.width / 2, 76);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(subtitle, c.width / 2, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildIwtFerryMesh(hullColor: number, trimColor: number): THREE.Group {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: hullColor, roughness: 0.65, metalness: 0.2 });
  const deckMat = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.78 });
  const trimMat = new THREE.MeshStandardMaterial({ color: trimColor, roughness: 0.55 });
  const winMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.25, metalness: 0.45 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.7 });

  // Steel hull
  const hull = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.5, 16.5), hullMat);
  hull.position.y = 0.45;
  g.add(hull);
  const bow = new THREE.Mesh(new THREE.ConeGeometry(2.9, 4.2, 4), hullMat);
  bow.rotation.x = Math.PI / 2;
  bow.rotation.y = Math.PI / 4;
  bow.scale.set(1.36, 0.36, 1.0);
  bow.position.set(0, 0.45, 10.2);
  g.add(bow);

  // Lower passenger cabin
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.3, 10.8), deckMat);
  cabin.position.set(0, 2.15, -0.4);
  g.add(cabin);
  const winBand = new THREE.Mesh(new THREE.BoxGeometry(4.7, 0.75, 9.6), winMat);
  winBand.position.set(0, 2.35, -0.4);
  g.add(winBand);

  // Upper deck & wheelhouse
  const upperRoof = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.22, 11.4), roofMat);
  upperRoof.position.set(0, 3.38, -0.4);
  g.add(upperRoof);
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.65, 3.6), trimMat);
  bridge.position.set(0, 4.25, 2.2);
  g.add(bridge);
  const bridgeWin = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.65, 1.8), winMat);
  bridgeWin.position.set(0, 4.45, 2.8);
  g.add(bridgeWin);

  // Lifebuoys on rails
  const buoyMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.6 });
  for (const sx of [-2.4, 2.4]) {
    for (const sz of [-3.2, 2.8]) {
      const buoy = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.09, 6, 12), buoyMat);
      buoy.rotation.y = Math.PI / 2;
      buoy.position.set(sx, 1.85, sz);
      g.add(buoy);
    }
  }
  return g;
}

function buildCountryBoatMesh(): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6f4324, roughness: 0.92 });
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0xd6a65c, roughness: 0.94 });
  const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.62, 6.2, 8), woodMat);
  hull.rotation.x = Math.PI / 2;
  hull.scale.set(1.0, 1.0, 0.48);
  hull.position.y = 0.2;
  g.add(hull);
  const bamboo = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.88, 3.2, 8, 1, false, 0, Math.PI), canopyMat);
  bamboo.rotation.z = Math.PI / 2;
  bamboo.rotation.y = Math.PI / 2;
  bamboo.position.set(0, 0.45, 0);
  g.add(bamboo);
  return g;
}

/**
 * Builds two authentic, open-access Brahmaputra Riverfront Ferry Ghats north of Mahatma Gandhi Road:
 * - Kachari Ferry Ghat (central Pan Bazar riverfront)
 * - Fancy Bazar Ferry Ghat (west Pan Bazar riverfront)
 * Zero road overlap — every promenade, ticketing kiosk, and boarding dock extends north toward the river!
 */
export function createBrahmaputraRiverfront(
  sharedRiverWaterMat?: THREE.Material,
): BrahmaputraRiverfrontBuild {
  const root = new THREE.Group();
  root.name = 'brahmaputra_riverfront_ghats';
  const textures: THREE.Texture[] = [];
  const boats: Array<{ mesh: THREE.Object3D; baseY: number; phase: number }> = [];
  const rings: THREE.Mesh[] = [];
  const kiosks: FerryKioskSpot[] = [];
  const docks: FerryDockSpot[] = [];

  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xd5c4a8, roughness: 0.92 });
  const timberMat = new THREE.MeshStandardMaterial({ color: 0x7c5333, roughness: 0.9 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.55, metalness: 0.5 });
  const kioskWallMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.82 });
  const kioskRoofMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.72 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.65 });
  const waterMat =
    sharedRiverWaterMat ??
    new THREE.MeshStandardMaterial({
      color: 0x7b7a6c,
      roughness: 0.24,
      metalness: 0.34,
      side: THREE.DoubleSide,
    });
  const lampGlowMat = new THREE.MeshBasicMaterial({ color: 0xffe49e });
  const ghatWarmGlowMat = new THREE.MeshBasicMaterial({
    color: 0xffc86b,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const haloMatBase = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const ghatSpecs = [
    {
      id: 'kachari_ghat',
      name: 'Kachari Ferry Ghat',
      x: -181,
      z: -741,
      routeLabel: 'Kachari Ghat ↔ Umananda & North Guwahati',
      fareInr: 25,
      schedule: 'Boats every 15 mins · 06:30 AM – 06:30 PM',
      ferryColor: 0x1e6f5c,
    },
    {
      id: 'fancy_bazar_ghat',
      name: 'Fancy Bazar Ferry Ghat',
      x: -750,
      z: -352,
      routeLabel: 'Fancy Bazar Ghat ↔ Rajaduar & Umananda Island',
      fareInr: 25,
      schedule: 'Boats every 20 mins · 07:00 AM – 06:00 PM',
      ferryColor: 0x2563eb,
    },
  ];

  ghatSpecs.forEach((spec, idx) => {
    const g = new THREE.Group();
    g.position.set(spec.x, 0, spec.z);
    root.add(g);

    // Local Brahmaputra river basin stretching north beyond the dock
    const riverPlane = new THREE.Mesh(new THREE.PlaneGeometry(130, 88), waterMat);
    riverPlane.rotation.x = -Math.PI / 2;
    riverPlane.position.set(0, 0.03, -64);
    g.add(riverPlane);

    // Wide sandstone riverfront promenade flush to road bank
    const prom = new THREE.Mesh(new THREE.BoxGeometry(58, 0.24, 24), stoneMat);
    prom.position.set(0, 0.04, 2);
    g.add(prom);

    // Low riverside retaining curb with wide open boarding staircase gap in the middle
    for (const sx of [-20, 20]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(18, 0.65, 0.7), stoneMat);
      curb.position.set(sx, 0.36, -9.8);
      g.add(curb);
    }

    // Overhead welcome arch framing the riverboat ghat
    for (const sx of [-8.5, 8.5]) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.95, 5.8, 0.95), kioskRoofMat);
      pil.position.set(sx, 2.9, -8.5);
      g.add(pil);
    }
    const archBeam = new THREE.Mesh(new THREE.BoxGeometry(18.5, 1.35, 1.1), kioskRoofMat);
    archBeam.position.set(0, 6.0, -8.5);
    g.add(archBeam);
    const signTex = makeSignTexture(spec.name.toUpperCase(), 'ASSAM IWT · FERRY TERMINAL', '#0c2d34', '#fde047');
    textures.push(signTex);
    const signBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(15.5, 2.2),
      new THREE.MeshBasicMaterial({ map: signTex, side: THREE.DoubleSide }),
    );
    signBoard.position.set(0, 6.0, -7.85);
    g.add(signBoard);
    const signBack = signBoard.clone();
    signBack.position.z = -9.15;
    signBack.rotation.y = Math.PI;
    g.add(signBack);

    // Ticketing Kiosk Booth on the promenade west of the dock
    const kx = -14.5;
    const kz = -2.0;
    const booth = new THREE.Mesh(new THREE.BoxGeometry(6.4, 3.2, 4.6), kioskWallMat);
    booth.position.set(kx, 1.68, kz);
    g.add(booth);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.45, 5.8), kioskRoofMat);
    roof.position.set(kx, 3.45, kz);
    g.add(roof);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(7.7, 0.16, 5.9), accentMat);
    trim.position.set(kx, 3.22, kz);
    g.add(trim);
    const counter = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.18, 0.85), timberMat);
    counter.position.set(kx, 1.35, kz + 2.55);
    g.add(counter);
    const ticketTex = makeSignTexture('TICKET COUNTER', `FERRY PASS ₹${spec.fareInr}`, '#0f766e', '#fef08a');
    textures.push(ticketTex);
    const tSign = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 1.2),
      new THREE.MeshBasicMaterial({ map: ticketTex, side: THREE.DoubleSide }),
    );
    tSign.position.set(kx, 4.2, kz + 2.5);
    g.add(tSign);

    kiosks.push({
      id: `${spec.id}_kiosk`,
      ghatName: spec.name,
      x: spec.x + kx,
      z: spec.z + kz + 3.2,
      radius: 6.5,
      routeLabel: spec.routeLabel,
      fareInr: spec.fareInr,
      schedule: spec.schedule,
    });

    // Waiting benches & warm glowing riverside lamp posts + reflection sheen along the promenade
    for (const bx of [11.5, 18.5]) {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.46, 0.85), timberMat);
      bench.position.set(bx, 0.46, -2.5);
      g.add(bench);
    }
    for (const lx of [-24, -10, 10, 24]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 5.2, 6), steelMat);
      pole.position.set(lx, 2.6, -8.8);
      g.add(pole);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), lampGlowMat);
      bulb.position.set(lx, 5.35, -8.8);
      g.add(bulb);
      // Warm golden light reflection pool shimmering on the Brahmaputra water edge
      const refl = new THREE.Mesh(new THREE.CircleGeometry(4.2, 12), ghatWarmGlowMat);
      refl.rotation.x = -Math.PI / 2;
      refl.position.set(lx, 0.08, -16.5);
      g.add(refl);
    }
    // Glowing riverside ghat steps descending gently to the muddy-silver water
    for (let st = 0; st < 4; st++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(22, 0.2, 1.35), stoneMat);
      step.position.set(0, 0.24 - st * 0.06, -10.5 - st * 1.15);
      g.add(step);
    }
    // Festive hanging ghat arch bulbs (warm diya/festoon glow!)
    for (let bi = -3; bi <= 3; bi++) {
      const archBulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 6, 6), lampGlowMat);
      archBulb.position.set(bi * 2.4, 5.18, -7.85);
      g.add(archBulb);
    }

    // Wooden Boarding Gangplank & Floating Jetty extending north into the Brahmaputra
    const gangplank = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.28, 22), timberMat);
    gangplank.position.set(0, 0.28, -20.5);
    g.add(gangplank);
    const floatingDock = new THREE.Mesh(new THREE.BoxGeometry(28, 0.45, 9.5), timberMat);
    floatingDock.position.set(0, 0.32, -34);
    g.add(floatingDock);

    // Timber pilings & iron mooring bollards along the floating dock
    for (const px of [-12.5, -5.5, 5.5, 12.5]) {
      const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 3.4, 8), timberMat);
      piling.position.set(px, 0.8, -38.2);
      g.add(piling);
      const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.65, 8), steelMat);
      bollard.position.set(px, 0.82, -30.5);
      g.add(bollard);
    }

    // Moored Assam IWT Steel Ferry gently bobbing at the dock
    const ferry = buildIwtFerryMesh(spec.ferryColor, 0xfef3c7);
    ferry.position.set(9.5, 0.0, -43.5);
    ferry.rotation.y = Math.PI * 0.5;
    g.add(ferry);
    boats.push({ mesh: ferry, baseY: 0.0, phase: idx * 1.9 });

    // Traditional wooden Assamese country boat moored on the west slip
    const country = buildCountryBoatMesh();
    country.position.set(-10.5, 0.08, -42.5);
    country.rotation.y = Math.PI * 0.42;
    g.add(country);
    boats.push({ mesh: country, baseY: 0.08, phase: idx * 1.9 + 1.2 });

    // Glowing Boarding Halo on the jetty (press E to launch Brahmaputra River World!)
    const ring = new THREE.Mesh(new THREE.RingGeometry(3.2, 4.1, 28), haloMatBase.clone());
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0.6, -34);
    g.add(ring);
    rings.push(ring);

    docks.push({
      id: `${spec.id}_dock`,
      ghatName: spec.name,
      x: spec.x,
      z: spec.z - 34,
      radius: 8.5,
    });
  });

  const update = (simTime: number) => {
    for (const b of boats) {
      b.mesh.position.y = b.baseY + Math.sin(simTime * 1.6 + b.phase) * 0.09;
      b.mesh.rotation.z = Math.sin(simTime * 1.15 + b.phase) * 0.025;
      b.mesh.rotation.x = Math.cos(simTime * 0.9 + b.phase) * 0.015;
    }
    const pulse = 1 + Math.sin(simTime * 3.8) * 0.09;
    for (const r of rings) r.scale.setScalar(pulse);
  };

  const dispose = () => {
    for (const t of textures) t.dispose();
  };

  return { group: root, kiosks, docks, update, dispose };
}
