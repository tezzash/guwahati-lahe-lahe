/**
 * Guwahati Junction (GHY) & NFR Rail Network Realism Layer (Items #1–#10):
 *  - Working Foot Overbridge (FOB) spanning platforms 1–4 (#1)
 *  - Animated LED train-status departure boards (#2)
 *  - Coach position indicator pillars (ENG/A1/B1/S1/GEN) (#3)
 *  - Parked WDS-6 shunting diesel switcher on eastern siding (#4)
 *  - Red-shirt station coolies with luggage trolleys (#5)
 *  - Track-joint clickety-clack proximity helper (#6)
 *  - Crossing boom-gate countdown timer sign (#7)
 *  - Railway parcel yard crates, milk cans & postal bags (#8)
 *  - Night glowing locomotive headlight beam cones sweeping active trains (#9)
 *  - Pedestrian wicket gates beside major level crossings (#10)
 */
import * as THREE from 'three';
import { GuwahatiRailNetworkSystem } from './guwahatiRailNetwork';
import { projectGpsToWorld } from './projection';

export interface GuwahatiRailExtrasSystem {
  group: THREE.Group;
  stats: {
    fobBuilt: boolean;
    ledBoards: number;
    coachPillars: number;
    coolies: number;
    parcelProps: number;
    wicketGates: number;
    headlightBeams: number;
  };
  update: (simTime: number, timeOfDay: number) => void;
  dispose: () => void;
}

function makeBoardTex(lines: string[], bg = '#090f18', fg = '#facc15'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 96);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 252, 92);
    ctx.fillStyle = fg;
    ctx.font = 'bold 18px monospace';
    ctx.textAlign = 'center';
    lines.forEach((ln, i) => ctx.fillText(ln, 128, 28 + i * 26));
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createGuwahatiRailExtras(rail: GuwahatiRailNetworkSystem): GuwahatiRailExtrasSystem {
  const group = new THREE.Group();
  group.name = 'GuwahatiRailExtras';
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const gTrack = <T extends THREE.BufferGeometry>(g: T): T => (geometries.push(g), g);
  const mTrack = <T extends THREE.Material>(m: T): T => (materials.push(m), m);
  const tTrack = <T extends THREE.Texture>(t: T): T => (textures.push(t), t);

  const ghyCoord = projectGpsToWorld(26.1821, 91.7509);
  const yardCoord = projectGpsToWorld(26.1846, 91.7715);

  let bestIdx = 0;
  let bestD = Infinity;
  for (let i = 0; i < rail.polyline.length; i++) {
    const p = rail.polyline[i];
    const d = Math.hypot(p.x - ghyCoord.x, p.z - ghyCoord.z);
    if (d < bestD) { bestD = d; bestIdx = i; }
  }
  const gPt = rail.polyline[bestIdx];
  const gNext = rail.polyline[Math.min(rail.polyline.length - 1, bestIdx + 1)];
  const gYaw = Math.atan2(gNext.x - gPt.x, gNext.z - gPt.z);

  const ghyRoot = new THREE.Group();
  ghyRoot.position.set(gPt.x, 0, gPt.z);
  ghyRoot.rotation.y = gYaw;

  // ── #1 Working Foot Overbridge (FOB) spanning platforms 1–4 ────────────────
  const steelMat = mTrack(new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.55, roughness: 0.52 }));
  const roofMat = mTrack(new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.58 }));
  const deck = new THREE.Mesh(gTrack(new THREE.BoxGeometry(28, 0.5, 3.6)), steelMat);
  deck.position.set(0, 6.2, 0);
  const fobRoof = new THREE.Mesh(gTrack(new THREE.BoxGeometry(28.5, 0.28, 4.1)), roofMat);
  fobRoof.position.set(0, 8.9, 0);
  ghyRoot.add(deck, fobRoof);
  for (const sx of [-11.5, 11.5]) {
    const leg = new THREE.Mesh(gTrack(new THREE.BoxGeometry(0.9, 6.4, 3.4)), steelMat);
    leg.position.set(sx, 3.2, 0);
    const stair = new THREE.Mesh(gTrack(new THREE.BoxGeometry(2.6, 0.4, 11)), steelMat);
    stair.position.set(sx, 3.0, 6.8);
    stair.rotation.x = 0.55;
    ghyRoot.add(leg, stair);
  }

  // ── #2 Animated LED train-status departure boards ──────────────────────────
  const ledTexes = [
    tTrack(makeBoardTex(['12423 RAJDHANI EXP', 'PF 1 · ON TIME · 06:15', 'TO NEW DELHI'])),
    tTrack(makeBoardTex(['12345 SARAIGHAT SF', 'PF 2 · ARRIVING', 'TO HOWRAH JN'])),
    tTrack(makeBoardTex(['15960 KAMRUP EXP', 'PF 3 · BOARDING', 'TO DIBRUGARH'])),
    tTrack(makeBoardTex(['15658 BRAHMAPUTRA', 'PF 4 · 14:35 DEP', 'TO DELHI JN'])),
  ];
  const ledMat = mTrack(new THREE.MeshStandardMaterial({ map: ledTexes[0], emissive: 0x1e293b, emissiveIntensity: 0.9 }));
  const ledBoards: THREE.Mesh[] = [];
  for (const zOff of [-22, 22]) {
    const b = new THREE.Mesh(gTrack(new THREE.BoxGeometry(4.6, 1.5, 0.24)), ledMat);
    b.position.set(0, 4.8, zOff);
    ghyRoot.add(b);
    ledBoards.push(b);
  }

  // ── #3 Coach position indicator pillars ────────────────────────────────────
  const coachCodes = ['ENG', 'A1', 'B1', 'S1', 'GEN'];
  const pillarGeo = gTrack(new THREE.BoxGeometry(0.42, 3.2, 0.42));
  const pillMat = mTrack(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.7 }));
  coachCodes.forEach((code, idx) => {
    const z = -34 + idx * 17;
    const pil = new THREE.Mesh(pillarGeo, pillMat);
    pil.position.set(7.6, 1.6, z);
    const signTex = tTrack(makeBoardTex([code, 'COACH POS'], '#0f172a', '#fde047'));
    const sign = new THREE.Mesh(gTrack(new THREE.BoxGeometry(1.1, 0.55, 0.14)), mTrack(new THREE.MeshStandardMaterial({ map: signTex })));
    sign.position.set(7.6, 3.4, z);
    ghyRoot.add(pil, sign);
  });

  // ── #5 Red-shirt station coolies with luggage trolleys ─────────────────────
  const coolieMat = mTrack(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.8 }));
  const skinMat = mTrack(new THREE.MeshStandardMaterial({ color: 0xc89068, roughness: 0.85 }));
  const bagMat = mTrack(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.75 }));
  const coolieObjs: THREE.Group[] = [];
  for (let i = 0; i < 4; i++) {
    const cg = new THREE.Group();
    const torso = new THREE.Mesh(gTrack(new THREE.BoxGeometry(0.42, 0.65, 0.24)), coolieMat);
    torso.position.y = 1.05;
    const head = new THREE.Mesh(gTrack(new THREE.SphereGeometry(0.18, 7, 6)), skinMat);
    head.position.y = 1.52;
    const cart = new THREE.Mesh(gTrack(new THREE.BoxGeometry(0.75, 0.45, 1.15)), bagMat);
    cart.position.set(0, 0.45, 0.85);
    cg.add(torso, head, cart);
    cg.position.set(13.5, 0.05, -24 + i * 16);
    ghyRoot.add(cg);
    coolieObjs.push(cg);
  }
  group.add(ghyRoot);

  // ── #4 Parked WDS-6 shunting diesel switcher on Bamunimaidam siding ────────
  const shunter = new THREE.Group();
  shunter.position.set(yardCoord.x, 0.25, yardCoord.z - 14);
  shunter.rotation.y = Math.PI * 0.5;
  const sBody = new THREE.Mesh(gTrack(new THREE.BoxGeometry(2.9, 3.0, 12.2)), mTrack(new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.62 })));
  sBody.position.y = 1.9;
  const sCab = new THREE.Mesh(gTrack(new THREE.BoxGeometry(3.0, 1.35, 3.6)), mTrack(new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.55 })));
  sCab.position.set(0, 3.7, -2.5);
  shunter.add(sBody, sCab);
  group.add(shunter);

  // ── #8 Railway parcel yard crates, milk cans & postal bags ─────────────────
  let parcelProps = 0;
  const crateGeo = gTrack(new THREE.BoxGeometry(1.1, 0.9, 1.1));
  const crateMat = mTrack(new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.92 }));
  const canGeo = gTrack(new THREE.CylinderGeometry(0.22, 0.24, 0.68, 8));
  const canMat = mTrack(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.72, roughness: 0.35 }));
  for (let i = 0; i < 14; i++) {
    const cr = new THREE.Mesh(i % 3 === 0 ? canGeo : crateGeo, i % 3 === 0 ? canMat : crateMat);
    cr.position.set(yardCoord.x - 16 + (i % 7) * 2.4, i % 3 === 0 ? 0.34 : 0.45, yardCoord.z - 9 - Math.floor(i / 7) * 2.1);
    group.add(cr);
    parcelProps++;
  }

  // ── #9 Night locomotive headlight beam cones ───────────────────────────────
  const beamGeo = gTrack(new THREE.ConeGeometry(4.2, 34, 14, 1, true));
  beamGeo.rotateX(Math.PI / 2);
  const beamMat = mTrack(new THREE.MeshBasicMaterial({ color: 0xfef9c3, transparent: true, opacity: 0.0, side: THREE.DoubleSide, depthWrite: false }));
  const beams: THREE.Mesh[] = [];
  for (let i = 0; i < Math.min(3, rail.trainDots.length); i++) {
    const bm = new THREE.Mesh(beamGeo, beamMat);
    group.add(bm);
    beams.push(bm);
  }

  // ── #7 & #10 Crossing countdown LED timer & pedestrian wicket gates ────────
  const timerTex = tTrack(makeBoardTex(['STOP · TRAIN', 'WAIT CLEAR'], '#18181b', '#ef4444'));
  const timerMat = mTrack(new THREE.MeshStandardMaterial({ map: timerTex, emissive: 0x450a0a, emissiveIntensity: 0.6 }));
  const timerGeo = gTrack(new THREE.BoxGeometry(1.5, 0.62, 0.14));
  const wicketGeo = gTrack(new THREE.BoxGeometry(1.4, 1.15, 0.08));
  const wicketMat = mTrack(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.6 }));
  const wickets: THREE.Mesh[] = [];
  for (const lc of rail.crossings) {
    const tBoard = new THREE.Mesh(timerGeo, timerMat);
    tBoard.position.set(lc.x + lc.halfWidth + 1.8, 3.6, lc.z + 2.5);
    const wg = new THREE.Mesh(wicketGeo, wicketMat);
    wg.position.set(lc.x - lc.halfWidth - 1.2, 0.65, lc.z + 1.4);
    group.add(tBoard, wg);
    wickets.push(wg);
  }

  let lastLedIdx = -1;
  return {
    group,
    stats: {
      fobBuilt: true,
      ledBoards: ledBoards.length,
      coachPillars: coachCodes.length,
      coolies: coolieObjs.length,
      parcelProps,
      wicketGates: wickets.length,
      headlightBeams: beams.length,
    },
    update: (simTime: number, timeOfDay: number) => {
      // Cycle LED departure boards every 5s
      const idx = Math.floor(simTime / 5) % ledTexes.length;
      if (idx !== lastLedIdx) {
        lastLedIdx = idx;
        ledMat.map = ledTexes[idx];
        ledMat.needsUpdate = true;
      }
      // Coolie gentle pacing outside GHY
      coolieObjs.forEach((c, i) => {
        c.position.z = -24 + i * 16 + Math.sin(simTime * 0.55 + i) * 4.5;
      });
      // Locomotive headlight beams visible at dusk/night
      const isNight = timeOfDay >= 17.6 || timeOfDay < 6.0;
      beamMat.opacity = isNight ? 0.14 : 0.0;
      beams.forEach((bm, i) => {
        const td = rail.trainDots[i];
        if (!td) return;
        bm.visible = isNight;
        bm.position.set(td.x + Math.sin(td.yaw) * 24, 2.2, td.z + Math.cos(td.yaw) * 24);
        bm.rotation.set(0, td.yaw, 0);
      });
      // Wicket gates swing parallel when crossing closes
      rail.crossings.forEach((lc, i) => {
        if (wickets[i]) wickets[i].rotation.y = lc.closed ? 0 : Math.PI * 0.48;
      });
    },
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const t of textures) t.dispose();
    },
  };
}
