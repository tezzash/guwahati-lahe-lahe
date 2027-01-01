/**
 * Pan Bazar Weather, Water & Ambient Particle FX System
 * (Items #21–#30 & #50 — complete lightweight pooled FX):
 *  - Animated Brahmaputra country boats (bhut-bhuti) along real riverfront (#21)
 *  - Soft golden morning river mist ribbons (#22)
 *  - Wet-road specular sheen & dynamic tire water-spray plumes (#23, #50)
 *  - Falling pink/orange Krishnachura petals (#24, #50)
 *  - Flashing red aviation beacons atop water tower & telecom masts (#25)
 *  - Soft sodium-vapor headlight bounce cones on damp asphalt at night (#26)
 *  - Monsoon lightning flash light + distant thunder callback (#27, #50)
 *  - Drifting warm cooking-smoke plumes in Fancy Bazar momo alleys (#28, #50)
 *  - Blinking dusk fireflies around Dighalipukhuri & tea hedges (#29, #50)
 *  - Sunlit golden dust motes under Cotton University archways (#30, #50)
 *  - Extra full weather particle FX (#50): swirling wind-blown dry leaves,
 *    wind-slanted rain streaks, player rain-splash ripples, dry road dust puffs,
 *    and golden morning pollen motes — all batched with Points / InstancedMesh!
 */
import * as THREE from 'three';
import { PanBazarRoadGraph } from './panBazarGraph';
import { projectGpsToWorld } from './projection';
import { getSoftParticleTexture } from './materialLibrary';

export interface PanBazarFxAndBoatsSystem {
  group: THREE.Group;
  stats: {
    boats: number;
    mistRibbons: number;
    beacons: number;
    petalParticles: number;
    smokeParticles: number;
    fireflies: number;
    dustMotes: number;
    rainStreaks: number;
    sprayParticles: number;
    windLeaves: number;
    splashRipples: number;
  };
  update: (
    dt: number,
    simTime: number,
    timeOfDay: number,
    rainIntensity: number,
    playerX: number,
    playerY: number,
    playerZ: number,
    playerYaw: number,
    playerSpeed: number,
    onRoad: boolean,
    onThunder?: () => void,
  ) => void;
  dispose: () => void;
}

export function createPanBazarFxAndBoats(graph: PanBazarRoadGraph): PanBazarFxAndBoatsSystem {
  const group = new THREE.Group();
  group.name = 'PanBazarFxAndBoats';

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

  const kachari = projectGpsToWorld(26.1905, 91.7448);
  const uzan = projectGpsToWorld(26.1922, 91.7525);
  const fancy = projectGpsToWorld(26.1835, 91.7378);
  const dighali = projectGpsToWorld(26.1880, 91.7510);
  const cotton = projectGpsToWorld(26.1869, 91.7478);
  const waterTower = projectGpsToWorld(26.1860, 91.7420);

  // ── #21 Animated Brahmaputra country boats (bhut-bhuti) ─────────────────────
  const boats: Array<{ grp: THREE.Group; baseX: number; baseZ: number; dir: number; speed: number; phase: number }> = [];
  const hullGeo = trackGeo(new THREE.BoxGeometry(2.1, 0.72, 7.2));
  const cabinGeo = trackGeo(new THREE.BoxGeometry(1.75, 1.15, 3.2));
  const hullMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x5c3419, roughness: 0.9 }));
  const cabinMatA = trackMat(new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.72 }));
  const cabinMatB = trackMat(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.72 }));
  for (let i = 0; i < 6; i++) {
    const bg = new THREE.Group();
    const hull = new THREE.Mesh(hullGeo, hullMat); hull.position.y = 0.25;
    const cabin = new THREE.Mesh(cabinGeo, i % 2 === 0 ? cabinMatA : cabinMatB); cabin.position.y = 1.08;
    bg.add(hull, cabin);
    const bx = kachari.x - 160 + i * 70;
    const bz = kachari.z - 88 - (i % 3) * 32;
    bg.position.set(bx, 0, bz);
    group.add(bg);
    boats.push({ grp: bg, baseX: bx, baseZ: bz, dir: i % 2 === 0 ? 1 : -1, speed: 3.4 + (i % 3) * 1.1, phase: i * 1.2 });
  }

  // ── #22 Soft golden morning river mist ribbons ──────────────────────────────
  const mistMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xfef3c7, transparent: true, opacity: 0.0, depthWrite: false, side: THREE.DoubleSide }));
  const mistGeo = trackGeo(new THREE.PlaneGeometry(90, 26));
  mistGeo.rotateX(-Math.PI / 2);
  const mistRibbons: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const mm = new THREE.Mesh(mistGeo, mistMat);
    mm.position.set(kachari.x - 150 + i * 75, 2.8 + (i % 2) * 1.4, uzan.z - 56 - (i % 2) * 28);
    group.add(mm);
    mistRibbons.push(mm);
  }

  // ── #25 Distant flashing red beacons atop water tower & telecom masts ───────
  const beaconMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xef4444 }));
  const beaconGeo = trackGeo(new THREE.SphereGeometry(0.55, 8, 8));
  const beacons: THREE.Mesh[] = [];
  const mastCoords = [
    { x: waterTower.x, y: 27, z: waterTower.z },
    { x: fancy.x + 28, y: 31, z: fancy.z - 14 },
    { x: dighali.x - 36, y: 29, z: dighali.z + 20 },
  ];
  for (const mc of mastCoords) {
    const b = new THREE.Mesh(beaconGeo, beaconMat);
    b.position.set(mc.x, mc.y, mc.z);
    group.add(b);
    beacons.push(b);
  }

  // ── #26 Sodium-vapor headlight bounce sheen under/ahead of player at dusk ───
  const bounceGeo = trackGeo(new THREE.CircleGeometry(10.5, 18));
  bounceGeo.rotateX(-Math.PI / 2);
  const bounceMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.0, depthWrite: false }));
  const headBounce = new THREE.Mesh(bounceGeo, bounceMat);
  headBounce.position.y = 0.08;
  group.add(headBounce);

  // ── #27 Subtle monsoon lightning flash light ────────────────────────────────
  const lightningLight = new THREE.PointLight(0xdbeafe, 0, 1200, 1);
  lightningLight.position.set(graph.bounds.minX * 0.3, 180, graph.bounds.minZ * 0.3);
  group.add(lightningLight);
  let nextLightningAt = 9.0;
  let flashStrength = 0;

  const softSprite = getSoftParticleTexture();
  // Helper to build lightweight pooled Points cloud
  const makeCloud = (count: number, color: number, size: number, opacity: number) => {
    const pos = new Float32Array(count * 3);
    const vel = new Float32Array(count * 3);
    const geo = trackGeo(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = trackMat(
      new THREE.PointsMaterial({
        color,
        size,
        map: softSprite,
        transparent: true,
        opacity,
        depthWrite: false,
      }),
    );
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    group.add(pts);
    return { pts, geo, mat, pos, vel, count };
  };

  // ── #24 Falling pink/orange Krishnachura petals ─────────────────────────────
  const petalCount = 110;
  const petals = makeCloud(petalCount, 0xfb7185, 0.42, 0.85);
  for (let i = 0; i < petalCount; i++) {
    petals.pos[i * 3] = dighali.x + (Math.random() - 0.5) * 140;
    petals.pos[i * 3 + 1] = Math.random() * 14 + 1;
    petals.pos[i * 3 + 2] = dighali.z + (Math.random() - 0.5) * 140;
    petals.vel[i * 3] = 0.9 + Math.random() * 0.8;
    petals.vel[i * 3 + 1] = -(0.6 + Math.random() * 0.5);
    petals.vel[i * 3 + 2] = (Math.random() - 0.5) * 0.6;
  }

  // ── #28 Fancy Bazar warm cooking-smoke plumes ───────────────────────────────
  const smokeCount = 55;
  const smoke = makeCloud(smokeCount, 0xe2e8f0, 1.35, 0.34);
  for (let i = 0; i < smokeCount; i++) {
    smoke.pos[i * 3] = fancy.x + (Math.random() - 0.5) * 32;
    smoke.pos[i * 3 + 1] = Math.random() * 10 + 1.2;
    smoke.pos[i * 3 + 2] = fancy.z + (Math.random() - 0.5) * 26;
    smoke.vel[i * 3 + 1] = 0.9 + Math.random() * 0.9;
  }

  // ── #29 Blinking dusk fireflies around Dighalipukhuri ───────────────────────
  const fireflyCount = 85;
  const fireflies = makeCloud(fireflyCount, 0xd9f99d, 0.38, 0.0);
  for (let i = 0; i < fireflyCount; i++) {
    fireflies.pos[i * 3] = dighali.x + (Math.random() - 0.5) * 110;
    fireflies.pos[i * 3 + 1] = 0.8 + Math.random() * 5.2;
    fireflies.pos[i * 3 + 2] = dighali.z + (Math.random() - 0.5) * 110;
    fireflies.vel[i * 3] = Math.random() * Math.PI * 2;
  }

  // ── #30 Sunlit dust motes / golden morning pollen at Cotton University ──────
  const dustCount = 90;
  const dust = makeCloud(dustCount, 0xfef08a, 0.28, 0.45);
  for (let i = 0; i < dustCount; i++) {
    dust.pos[i * 3] = cotton.x + (Math.random() - 0.5) * 70;
    dust.pos[i * 3 + 1] = 0.8 + Math.random() * 7;
    dust.pos[i * 3 + 2] = cotton.z + (Math.random() - 0.5) * 70;
  }

  // ── #50 Local Wind-Driven Rain Streaks around player ────────────────────────
  const rainCount = 260;
  const rain = makeCloud(rainCount, 0xcbd5e1, 0.35, 0.0);
  for (let i = 0; i < rainCount; i++) {
    rain.pos[i * 3] = (Math.random() - 0.5) * 65;
    rain.pos[i * 3 + 1] = Math.random() * 24;
    rain.pos[i * 3 + 2] = (Math.random() - 0.5) * 65;
  }

  // ── #23 & #50 Dynamic Tire Water-Spray / Unpaved Road Dust Plume ────────────
  const sprayCount = 70;
  const spray = makeCloud(sprayCount, 0xe2e8f0, 0.72, 0.0);
  for (let i = 0; i < sprayCount; i++) {
    spray.pos[i * 3 + 1] = -999;
  }
  let sprayCursor = 0;

  // ── #50 Swirling dry leaves in wind gusts ───────────────────────────────────
  const leafCount = 65;
  const leaves = makeCloud(leafCount, 0xb45309, 0.34, 0.58);
  for (let i = 0; i < leafCount; i++) {
    leaves.pos[i * 3] = (Math.random() - 0.5) * 75;
    leaves.pos[i * 3 + 1] = 0.25 + Math.random() * 4.5;
    leaves.pos[i * 3 + 2] = (Math.random() - 0.5) * 75;
  }

  // ── #50 Monsoon ground splash ripples around player ─────────────────────────
  const rippleGeo = trackGeo(new THREE.RingGeometry(0.24, 0.275, 20));
  rippleGeo.rotateX(-Math.PI / 2);
  const rippleMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.0, depthWrite: false }));
  const rippleCount = 24;
  const rippleIM = new THREE.InstancedMesh(rippleGeo, rippleMat, rippleCount);
  const rippleData: Array<{ ox: number; oz: number; life: number }> = [];
  for (let i = 0; i < rippleCount; i++) {
    rippleData.push({ ox: (Math.random() - 0.5) * 28, oz: (Math.random() - 0.5) * 28, life: Math.random() });
  }
  const dummy = new THREE.Object3D();
  group.add(rippleIM);

  return {
    group,
    stats: {
      boats: boats.length,
      mistRibbons: mistRibbons.length,
      beacons: beacons.length,
      petalParticles: petalCount,
      smokeParticles: smokeCount,
      fireflies: fireflyCount,
      dustMotes: dustCount,
      rainStreaks: rainCount,
      sprayParticles: sprayCount,
      windLeaves: leafCount,
      splashRipples: rippleCount,
    },
    update: (dt, simTime, timeOfDay, rainIntensity, playerX, playerY, playerZ, playerYaw, playerSpeed, onRoad, onThunder) => {
      // River boats drifting smoothly along Brahmaputra channel
      for (const b of boats) {
        const travel = ((simTime * b.speed * b.dir) % 360 + 360) % 360 - 180;
        b.grp.position.x = b.baseX + travel;
        b.grp.position.y = Math.sin(simTime * 1.4 + b.phase) * 0.14;
        b.grp.rotation.y = b.dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      }

      // Golden morning river mist (5:00–9:30) or light rain haze
      const isMorning = timeOfDay >= 4.8 && timeOfDay <= 9.5;
      mistMat.opacity = isMorning ? 0.16 : rainIntensity > 0.35 ? rainIntensity * 0.1 : 0.0;

      // Aviation beacons pulse brightly at dusk/night
      const isNight = timeOfDay >= 17.8 || timeOfDay < 6.0;
      beaconMat.color.setHex(Math.sin(simTime * 5.2) > 0.2 ? 0xff2222 : isNight ? 0x450a0a : 0x7f1d1d);

      // Headlight bounce cone on damp roads at night
      headBounce.position.set(playerX + Math.sin(playerYaw) * 9, playerY + 0.08, playerZ + Math.cos(playerYaw) * 9);
      bounceMat.opacity = isNight ? 0.08 + rainIntensity * 0.11 : 0.0;

      // Monsoon lightning flash & thunder trigger
      if (rainIntensity > 0.55) {
        if (simTime >= nextLightningAt) {
          nextLightningAt = simTime + 7.5 + Math.random() * 11.0;
          flashStrength = 5.5;
          onThunder?.();
        }
      }
      flashStrength = Math.max(0, flashStrength - dt * 16.0);
      lightningLight.intensity = flashStrength;

      // Krishnachura petals drifting
      for (let i = 0; i < petalCount; i++) {
        petals.pos[i * 3] += petals.vel[i * 3] * dt * (1 + rainIntensity * 0.6);
        petals.pos[i * 3 + 1] += petals.vel[i * 3 + 1] * dt;
        petals.pos[i * 3 + 2] += Math.sin(simTime + i) * 0.35 * dt;
        if (petals.pos[i * 3 + 1] < 0.2) {
          petals.pos[i * 3] = playerX + (Math.random() - 0.5) * 85;
          petals.pos[i * 3 + 1] = 11 + Math.random() * 6;
          petals.pos[i * 3 + 2] = playerZ + (Math.random() - 0.5) * 85;
        }
      }
      petals.geo.attributes.position.needsUpdate = true;

      // Cooking smoke plumes
      for (let i = 0; i < smokeCount; i++) {
        smoke.pos[i * 3 + 1] += smoke.vel[i * 3 + 1] * dt;
        smoke.pos[i * 3] += Math.sin(simTime * 0.8 + i) * 0.3 * dt;
        if (smoke.pos[i * 3 + 1] > 12) {
          smoke.pos[i * 3] = fancy.x + (Math.random() - 0.5) * 26;
          smoke.pos[i * 3 + 1] = 1.2;
          smoke.pos[i * 3 + 2] = fancy.z + (Math.random() - 0.5) * 22;
        }
      }
      smoke.geo.attributes.position.needsUpdate = true;
      smoke.mat.opacity = isNight ? 0.42 : 0.24;

      // Fireflies at dusk/night
      fireflies.mat.opacity = isNight ? 0.68 + Math.sin(simTime * 3.8) * 0.2 : 0.0;
      if (isNight) {
        for (let i = 0; i < fireflyCount; i++) {
          const ph = fireflies.vel[i * 3];
          fireflies.pos[i * 3] += Math.sin(simTime * 1.1 + ph) * 0.35 * dt;
          fireflies.pos[i * 3 + 1] += Math.cos(simTime * 1.4 + ph) * 0.25 * dt;
        }
        fireflies.geo.attributes.position.needsUpdate = true;
      }

      // Sunlit dust motes (daytime only)
      dust.mat.opacity = !isNight && rainIntensity < 0.35 ? 0.44 : 0.0;

      // Wind-slanted rain streaks centered on player
      rain.mat.opacity = rainIntensity > 0.08 ? Math.min(0.65, rainIntensity * 0.62) : 0.0;
      if (rainIntensity > 0.08) {
        for (let i = 0; i < rainCount; i++) {
          rain.pos[i * 3 + 1] -= (18 + rainIntensity * 14) * dt;
          rain.pos[i * 3] += 2.8 * dt;
          if (rain.pos[i * 3 + 1] < 0) {
            rain.pos[i * 3] = playerX + (Math.random() - 0.5) * 62;
            rain.pos[i * 3 + 1] = 16 + Math.random() * 10;
            rain.pos[i * 3 + 2] = playerZ + (Math.random() - 0.5) * 62;
          }
        }
        rain.geo.attributes.position.needsUpdate = true;
      }

      // Tire water-spray (in rain) or unpaved road dust (off-road dry)
      const emitSpray = playerSpeed > 3.5 && (rainIntensity > 0.2 || !onRoad);
      spray.mat.color.setHex(rainIntensity > 0.2 ? 0xe0f2fe : 0xd6b88c);
      spray.mat.opacity = emitSpray ? (rainIntensity > 0.2 ? 0.34 : 0.22) : 0.0;
      if (emitSpray) {
        const backX = playerX - Math.sin(playerYaw) * 2.2;
        const backZ = playerZ - Math.cos(playerYaw) * 2.2;
        for (let k = 0; k < 2; k++) {
          const idx = sprayCursor % sprayCount;
          spray.pos[idx * 3] = backX + (Math.random() - 0.5) * 1.4;
          spray.pos[idx * 3 + 1] = playerY + 0.3 + Math.random() * 0.4;
          spray.pos[idx * 3 + 2] = backZ + (Math.random() - 0.5) * 1.4;
          spray.vel[idx * 3 + 1] = 1.6 + Math.random() * 1.2;
          sprayCursor++;
        }
      }
      for (let i = 0; i < sprayCount; i++) {
        if (spray.pos[i * 3 + 1] < -10) continue;
        spray.pos[i * 3 + 1] += (spray.vel[i * 3 + 1] - 0.8) * dt;
        if (spray.pos[i * 3 + 1] > 3.8 || spray.pos[i * 3 + 1] < -1) {
          spray.pos[i * 3 + 1] = -999;
        }
      }
      spray.geo.attributes.position.needsUpdate = true;

      // Swirling wind-blown leaves around player
      for (let i = 0; i < leafCount; i++) {
        leaves.pos[i * 3] += (1.6 + rainIntensity * 2.5) * dt;
        leaves.pos[i * 3 + 1] = 0.6 + Math.abs(Math.sin(simTime * 1.7 + i)) * 2.4;
        leaves.pos[i * 3 + 2] += Math.cos(simTime * 1.2 + i) * 1.1 * dt;
        if (Math.abs(leaves.pos[i * 3] - playerX) > 45 || Math.abs(leaves.pos[i * 3 + 2] - playerZ) > 45) {
          leaves.pos[i * 3] = playerX - 38 + Math.random() * 15;
          leaves.pos[i * 3 + 2] = playerZ + (Math.random() - 0.5) * 65;
        }
      }
      leaves.geo.attributes.position.needsUpdate = true;

      // Rain splash ripples expanding on ground around player
      rippleMat.opacity = rainIntensity > 0.25 ? rainIntensity * 0.22 : 0.0;
      if (rainIntensity > 0.25) {
        for (let i = 0; i < rippleCount; i++) {
          const rd = rippleData[i];
          rd.life += dt * 1.8;
          if (rd.life >= 1) {
            rd.life = 0;
            rd.ox = (Math.random() - 0.5) * 28;
            rd.oz = (Math.random() - 0.5) * 28;
          }
          const sc = 0.45 + rd.life * 1.9;
          dummy.position.set(playerX + rd.ox, playerY + 0.06, playerZ + rd.oz);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(sc, 1, sc);
          dummy.updateMatrix();
          rippleIM.setMatrixAt(i, dummy.matrix);
        }
        rippleIM.instanceMatrix.needsUpdate = true;
      }
    },
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
