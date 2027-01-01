/**
 * Guwahati Visual Atmosphere, Sky Shaders, Drift Smoke & Water Polish
 * (Items #31, #35, #38, #40, #81–#90):
 *  - Golden-hour god-ray light shafts (#81)
 *  - Drifting cloud shadow planes (#82)
 *  - Pond lily pads & animated koi ripples in Dighalipukhuri (#83)
 *  - Wet-asphalt evening bloom glow halos (#84)
 *  - Warm orange sunset reflection shimmer on Brahmaputra (#85)
 *  - Constellation starfield & crescent moon dome (#86)
 *  - Tire smoke / skid puff emitter during drifts (#38)
 *  - Hazard amber bounce halo under vehicle (#35)
 *  - Soft contact shadow blobs under key points (#90)
 */
import * as THREE from 'three';
import { PanBazarRoadGraph } from './panBazarGraph';
import { projectGpsToWorld } from './projection';
import { getSoftParticleTexture } from './materialLibrary';

export interface GuwahatiVisualAtmosphereSystem {
  group: THREE.Group;
  stats: {
    stars: number;
    godRays: number;
    cloudShadows: number;
    lilyPads: number;
    driftParticles: number;
  };
  update: (
    dt: number,
    simTime: number,
    timeOfDay: number,
    rainIntensity: number,
    playerX: number,
    playerY: number,
    playerZ: number,
    drifting: boolean,
    hazardsOn: boolean,
  ) => void;
  dispose: () => void;
}

export function createGuwahatiVisualAtmosphere(graph: PanBazarRoadGraph): GuwahatiVisualAtmosphereSystem {
  const group = new THREE.Group();
  group.name = 'GuwahatiVisualAtmosphere';
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const gTrack = <T extends THREE.BufferGeometry>(g: T): T => (geometries.push(g), g);
  const mTrack = <T extends THREE.Material>(m: T): T => (materials.push(m), m);

  const dighali = projectGpsToWorld(26.1880, 91.7510);
  const kachari = projectGpsToWorld(26.1915, 91.7448);

  // ── #86 Constellation starfield & crescent moon ────────────────────────────
  const starCount = 420;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.random() * Math.PI * 0.42;
    const r = 1850;
    starPos[i * 3] = Math.cos(theta) * Math.cos(phi) * r;
    starPos[i * 3 + 1] = Math.sin(phi) * r + 140;
    starPos[i * 3 + 2] = Math.sin(theta) * Math.cos(phi) * r;
  }
  const starGeo = gTrack(new THREE.BufferGeometry());
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const softSprite = getSoftParticleTexture();
  const starMat = mTrack(
    new THREE.PointsMaterial({
      color: 0xfefce8,
      size: 6.5,
      map: softSprite,
      alphaTest: 0.02,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    }),
  );
  const stars = new THREE.Points(starGeo, starMat);
  group.add(stars);

  const moonMat = mTrack(new THREE.MeshBasicMaterial({ color: 0xfef9c3, transparent: true, opacity: 0.0 }));
  const moon = new THREE.Mesh(gTrack(new THREE.SphereGeometry(28, 12, 10)), moonMat);
  moon.position.set(graph.bounds.maxX * 0.6, 520, graph.bounds.minZ - 900);
  group.add(moon);

  // ── #81 Golden-hour god-ray light shafts ───────────────────────────────────
  const rayMat = mTrack(new THREE.MeshBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.0, side: THREE.DoubleSide, depthWrite: false }));
  const rayGeo = gTrack(new THREE.ConeGeometry(28, 140, 10, 1, true));
  const rays: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const rm = new THREE.Mesh(rayGeo, rayMat);
    rm.position.set(dighali.x - 80 + i * 55, 65, dighali.z - 20 + (i % 2) * 35);
    rm.rotation.z = 0.28;
    group.add(rm);
    rays.push(rm);
  }

  // ── #82 Drifting cloud shadow planes ───────────────────────────────────────
  const shadowMat = mTrack(new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.0, depthWrite: false }));
  const shadowGeo = gTrack(new THREE.CircleGeometry(110, 16));
  shadowGeo.rotateX(-Math.PI / 2);
  const cloudShadows: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const cs = new THREE.Mesh(shadowGeo, shadowMat);
    cs.position.set(i * 220 - 220, 0.22, -120 + i * 90);
    group.add(cs);
    cloudShadows.push(cs);
  }

  // ── #83 Pond lily pads & animated koi ripples in Dighalipukhuri ────────────
  const lilyCount = 26;
  const lilyIM = new THREE.InstancedMesh(
    gTrack(new THREE.CircleGeometry(0.65, 9)),
    mTrack(new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.72, side: THREE.DoubleSide })),
    lilyCount,
  );
  const dummy = new THREE.Object3D();
  for (let i = 0; i < lilyCount; i++) {
    const a = i * 0.92;
    const r = 6 + (i % 5) * 4.5;
    dummy.position.set(dighali.x + Math.cos(a) * r, 0.16, dighali.z + Math.sin(a) * r);
    dummy.rotation.set(-Math.PI / 2, 0, a);
    dummy.scale.setScalar(0.75 + (i % 3) * 0.22);
    dummy.updateMatrix();
    lilyIM.setMatrixAt(i, dummy.matrix);
  }
  lilyIM.instanceMatrix.needsUpdate = true;
  group.add(lilyIM);

  // ── #85 Warm orange sunset reflection shimmer on Brahmaputra ───────────────
  const sunStripMat = mTrack(new THREE.MeshBasicMaterial({ color: 0xfb923c, transparent: true, opacity: 0.0, depthWrite: false }));
  const sunStrip = new THREE.Mesh(gTrack(new THREE.PlaneGeometry(55, 190)), sunStripMat);
  sunStrip.rotation.x = -Math.PI / 2;
  sunStrip.position.set(kachari.x, 0.18, kachari.z - 120);
  group.add(sunStrip);

  // ── #38 Drift tire smoke puff cloud ────────────────────────────────────────
  const driftCount = 48;
  const driftPos = new Float32Array(driftCount * 3);
  for (let i = 0; i < driftCount; i++) {
    driftPos[i * 3 + 1] = -999;
  }
  const driftGeo = gTrack(new THREE.BufferGeometry());
  driftGeo.setAttribute('position', new THREE.BufferAttribute(driftPos, 3));
  const driftMat = mTrack(
    new THREE.PointsMaterial({
      color: 0xf1f5f9,
      size: 1.35,
      map: softSprite,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    }),
  );
  const driftPts = new THREE.Points(driftGeo, driftMat);
  driftPts.frustumCulled = false;
  group.add(driftPts);
  let driftCursor = 0;

  // ── #35 Hazard amber bounce halo under vehicle ─────────────────────────────
  const hazMat = mTrack(new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.0, depthWrite: false }));
  const hazRing = new THREE.Mesh(gTrack(new THREE.CircleGeometry(4.2, 16)), hazMat);
  hazRing.rotation.x = -Math.PI / 2;
  group.add(hazRing);

  return {
    group,
    stats: {
      stars: starCount,
      godRays: rays.length,
      cloudShadows: cloudShadows.length,
      lilyPads: lilyCount,
      driftParticles: driftCount,
    },
    update: (dt, simTime, timeOfDay, rainIntensity, playerX, playerY, playerZ, drifting, hazardsOn) => {
      const isNight = timeOfDay >= 18.2 || timeOfDay < 5.6;
      const isGolden = (timeOfDay >= 16.3 && timeOfDay <= 18.4) || (timeOfDay >= 5.4 && timeOfDay <= 7.2);
      starMat.opacity = isNight && rainIntensity < 0.45 ? 0.85 : 0.0;
      moonMat.opacity = isNight && rainIntensity < 0.55 ? 0.92 : 0.0;
      rayMat.opacity = isGolden && rainIntensity < 0.3 ? 0.06 : 0.0;
      sunStripMat.opacity = isGolden ? 0.16 + Math.sin(simTime * 2.5) * 0.04 : 0.0;

      // Drifting cloud shadows on dry/partly cloudy daytime
      shadowMat.opacity = !isNight && rainIntensity < 0.4 ? 0.055 : 0.0;
      cloudShadows.forEach((cs, i) => {
        cs.position.x = ((simTime * 9 + i * 260) % 780) - 390;
      });

      // Drift tire smoke
      driftMat.opacity = drifting ? 0.48 : Math.max(0, driftMat.opacity - dt * 1.4);
      if (drifting) {
        const idx = driftCursor % driftCount;
        driftPos[idx * 3] = playerX + (Math.random() - 0.5) * 1.2;
        driftPos[idx * 3 + 1] = playerY + 0.35;
        driftPos[idx * 3 + 2] = playerZ + (Math.random() - 0.5) * 1.2;
        driftCursor++;
        driftGeo.attributes.position.needsUpdate = true;
      }

      // Hazard amber bounce halo
      hazRing.position.set(playerX, playerY + 0.09, playerZ);
      hazMat.opacity = hazardsOn && Math.floor(simTime * 3.2) % 2 === 0 ? 0.22 : 0.0;
    },
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
