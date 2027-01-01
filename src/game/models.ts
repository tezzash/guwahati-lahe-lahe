import * as THREE from 'three';
import { TextureAtlas } from './textures';
import { VehicleId } from './types';

export interface VehicleRig {
  group: THREE.Group;
  wheels: THREE.Object3D[];
  frontSteerPivots: THREE.Object3D[];
  wheelMounts: THREE.Object3D[];
  wheelRestY: number[];
  headlights: THREE.MeshBasicMaterial[];
  brakeLights: THREE.MeshBasicMaterial[];
  leftBlinkers: THREE.MeshBasicMaterial[];
  rightBlinkers: THREE.MeshBasicMaterial[];
  riderGroup?: THREE.Group;
  steerWheel?: THREE.Object3D;
  passengerGroup?: THREE.Group;
  pullerRig?: CharacterRig;
  wipers?: THREE.Object3D[];
  leftDoorPivot?: THREE.Object3D;
  rightDoorPivot?: THREE.Object3D;
  trunkPivot?: THREE.Object3D;
}

export interface CharacterRig {
  group: THREE.Group;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  leftKnee: THREE.Object3D;
  rightKnee: THREE.Object3D;
  leftElbow: THREE.Object3D;
  rightElbow: THREE.Object3D;
  torsoGroup: THREE.Group;
  headGroup: THREE.Group;
  umbrella?: THREE.Group;
}

export type CharacterAttire = 'modern' | 'mekhela_chador' | 'kurta_pajama' | 'dhoti_kurta' | 'uniform';

export function addContactShadow(parent: THREE.Group, atlas: TextureAtlas, w: number, d: number): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(w, d);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: atlas.contactShadow,
    transparent: true,
    depthWrite: false,
    opacity: 0.55,
  });
  const m = new THREE.Mesh(geo, mat);
  m.position.y = 0.04;
  parent.add(m);
  return m;
}

function makeWheel(radius: number, width: number, tireColor = 0x1a1c1f, rimColor = 0xbac0c7): THREE.Group {
  const g = new THREE.Group();
  const tire = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, width, 14),
    new THREE.MeshStandardMaterial({ color: tireColor, roughness: 0.88, metalness: 0.08 }),
  );
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  g.add(tire);
  const rim = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.58, radius * 0.58, width + 0.02, 10),
    new THREE.MeshStandardMaterial({ color: rimColor, roughness: 0.28, metalness: 0.85 }),
  );
  rim.rotation.z = Math.PI / 2;
  g.add(rim);
  return g;
}

function makeLampMat(color: number): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ color });
}

/** Build polished, expressive multi-joint human character with authentic Assamese attire */
export function buildCharacterRig(
  opts: {
    shirt: number;
    pants: number;
    skin?: number;
    attire?: CharacterAttire;
    chadorColor?: number;
    borderColor?: number;
    gamosa?: boolean;
    cap?: boolean;
    jaapi?: boolean;
    backpack?: boolean;
    jhola?: boolean;
    spectacles?: boolean;
    bindi?: boolean;
    hairBun?: boolean;
    umbrellaColor?: number;
    scale?: number;
  },
  atlas: TextureAtlas,
): CharacterRig {
  const group = new THREE.Group();
  const s = opts.scale ?? 1;
  const attire: CharacterAttire = opts.attire ?? 'modern';
  const isMekhela = attire === 'mekhela_chador';
  const isKurta = attire === 'kurta_pajama' || attire === 'dhoti_kurta';
  const isDhoti = attire === 'dhoti_kurta';
  const isUniform = attire === 'uniform';

  const skinMat = new THREE.MeshStandardMaterial({ color: opts.skin ?? 0xc78d62, roughness: 0.62 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: opts.shirt, roughness: 0.72 });
  const shirtDarkMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(opts.shirt).multiplyScalar(0.8),
    roughness: 0.76,
  });
  const pantsMat = new THREE.MeshStandardMaterial({ color: opts.pants, roughness: 0.84 });
  const chadorMat = new THREE.MeshStandardMaterial({
    color: opts.chadorColor ?? opts.pants,
    roughness: 0.56,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });
  const phoolamMat = new THREE.MeshStandardMaterial({
    map: atlas.phoolamBorder,
    color: opts.borderColor ?? 0xf0d998,
    roughness: 0.54,
    metalness: 0.14,
  });
  const shoeUpperMat = new THREE.MeshStandardMaterial({ color: isMekhela ? 0x5c3424 : 0x242322, roughness: 0.56 });
  const shoeSoleMat = new THREE.MeshStandardMaterial({ color: 0xe6e1d7, roughness: 0.78 });
  const beltMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 0.52 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xd9a834, metalness: 0.88, roughness: 0.24 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1b1715, roughness: 0.72 });
  const eyeWhiteMat = new THREE.MeshBasicMaterial({ color: 0xf6f3ee });
  const eyePupilMat = new THREE.MeshBasicMaterial({ color: 0x1b1816 });

  // Upper body group (allows smooth vertical bounce, breathing & hip/shoulder counter-twist)
  const torsoGroup = new THREE.Group();
  torsoGroup.position.y = 0.8;
  group.add(torsoGroup);

  // Pelvis / Waist foundation
  const pelvis = new THREE.Mesh(
    new THREE.CylinderGeometry(isMekhela ? 0.19 : 0.185, isMekhela ? 0.205 : 0.175, 0.17, 14),
    isMekhela ? pantsMat : isDhoti ? new THREE.MeshStandardMaterial({ color: 0xf5efe2, roughness: 0.8 }) : pantsMat,
  );
  pelvis.scale.set(1.16, 1, 0.78);
  pelvis.position.y = 0.03;
  pelvis.castShadow = true;
  torsoGroup.add(pelvis);

  // Leather belt & brass buckle (modern / uniform)
  if (!isMekhela && !isDhoti) {
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.188, 0.188, 0.045, 14), beltMat);
    belt.scale.set(1.19, 1, 0.79);
    belt.position.y = 0.105;
    torsoGroup.add(belt);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.052, 0.03), goldMat);
    buckle.position.set(0, 0.105, 0.146);
    torsoGroup.add(buckle);
  }

  // Tapered contoured torso (broader shoulders for men, graceful fitted waist for blouse/mekhela)
  const torsoTopR = isMekhela ? 0.195 : 0.228;
  const torsoBotR = isMekhela ? 0.155 : 0.182;
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(torsoTopR, torsoBotR, 0.48, 14), shirtMat);
  torso.scale.set(isMekhela ? 1.04 : 1.12, 1, isMekhela ? 0.68 : 0.68);
  torso.position.y = 0.345;
  torso.castShadow = true;
  torsoGroup.add(torso);

  // Rounded shoulder yoke & collar
  const yoke = new THREE.Mesh(new THREE.SphereGeometry(isMekhela ? 0.19 : 0.22, 14, 10), shirtMat);
  yoke.scale.set(isMekhela ? 1.15 : 1.22, 0.45, 0.72);
  yoke.position.y = 0.55;
  torsoGroup.add(yoke);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.085, isKurta ? 0.028 : 0.024, 8, 14), isKurta ? shirtDarkMat : shirtDarkMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.605;
  torsoGroup.add(collar);

  const placket = new THREE.Mesh(new THREE.BoxGeometry(0.036, isKurta ? 0.28 : 0.22, 0.02), shirtDarkMat);
  placket.position.set(0, isKurta ? 0.44 : 0.44, 0.146);
  torsoGroup.add(placket);

  // Traditional Kurta long flared hem dropping smoothly over trousers / dhoti
  if (isKurta) {
    const hemPts = [
      new THREE.Vector2(0.18, 0.0),
      new THREE.Vector2(0.215, -0.14),
      new THREE.Vector2(0.235, -0.28),
    ];
    const kurtaHem = new THREE.Mesh(new THREE.LatheGeometry(hemPts, 16), shirtMat);
    kurtaHem.scale.set(1.06, 1, 0.74);
    kurtaHem.position.y = 0.16;
    kurtaHem.castShadow = true;
    torsoGroup.add(kurtaHem);
    for (let b = 0; b < 3; b++) {
      const btn = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 6), goldMat);
      btn.position.set(0, 0.5 - b * 0.075, 0.158);
      torsoGroup.add(btn);
    }
  }

  // Authentic Assamese Traffic Constable Uniform details (epaulettes, pockets, cross-belt, whistle cord)
  if (isUniform) {
    const whistleMat = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.6 });
    const crossBelt = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.56, 0.025), beltMat);
    crossBelt.position.set(0.0, 0.35, 0.142);
    crossBelt.rotation.z = 0.56;
    torsoGroup.add(crossBelt);
    for (const side of [-1, 1]) {
      const ep = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.024, 0.05), shirtDarkMat);
      ep.position.set(side * 0.19, 0.59, 0);
      ep.rotation.z = side * -0.14;
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.11, 0.022), shirtDarkMat);
      pocket.position.set(side * 0.105, 0.42, 0.146);
      const pBtn = new THREE.Mesh(new THREE.SphereGeometry(0.01, 6, 6), goldMat);
      pBtn.position.set(side * 0.105, 0.45, 0.158);
      torsoGroup.add(ep, pocket, pBtn);
    }
    const cord = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.008, 6, 12, Math.PI), whistleMat);
    cord.position.set(-0.085, 0.5, 0.142);
    cord.rotation.z = -0.3;
    torsoGroup.add(cord);
  }

  // Authentic Assamese Mekhela Chador (pleated lower wrap-skirt + phoolam woven border + diagonal Chador sash + joonbiri gold necklace)
  if (isMekhela) {
    // Graceful flared Mekhela wrap skirt attached to pelvis/group so legs tuck cleanly inside while animating
    const skirtPts = [
      new THREE.Vector2(0.165, 0.78),
      new THREE.Vector2(0.215, 0.62),
      new THREE.Vector2(0.245, 0.36),
      new THREE.Vector2(0.268, 0.12),
    ];
    const mekhelaMat = new THREE.MeshStandardMaterial({ color: opts.pants, roughness: 0.58, metalness: 0.08, side: THREE.DoubleSide });
    const mekhela = new THREE.Mesh(new THREE.LatheGeometry(skirtPts, 20), mekhelaMat);
    mekhela.scale.set(1.06, 1, 0.8);
    mekhela.castShadow = true;
    group.add(mekhela);

    // Woven Assamese Mirijim/Phoolam lower border band around hem of Mekhela
    const hemBand = new THREE.Mesh(new THREE.CylinderGeometry(0.264, 0.273, 0.11, 20, 1, true), phoolamMat);
    hemBand.scale.set(1.06, 1, 0.8);
    hemBand.position.y = 0.175;
    group.add(hemBand);

    // Vertical front pleat folds (*kuchis*) giving genuine handloom depth
    for (let p = -1; p <= 1; p++) {
      const pleat = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.58, 0.02), phoolamMat);
      pleat.position.set(p * 0.042, 0.44, 0.195);
      pleat.rotation.x = -0.09;
      group.add(pleat);
    }

    // Draped diagonal Chador sash sweeping across torso from right hip over left shoulder & down the back
    const sashFront = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.68, 0.032), chadorMat);
    sashFront.position.set(-0.02, 0.33, 0.145);
    sashFront.rotation.z = -0.44;
    sashFront.rotation.x = -0.06;
    const sashBorderF = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.685, 0.036), phoolamMat);
    sashBorderF.position.set(0.055, 0.36, 0.148);
    sashBorderF.rotation.z = -0.44;
    const shoulderFold = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), chadorMat);
    shoulderFold.scale.set(1.15, 0.42, 1.3);
    shoulderFold.position.set(-0.145, 0.59, 0.0);
    // Cascading back pallu drape of Chador with woven border
    const sashBack = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.56, 0.028), chadorMat);
    sashBack.position.set(-0.1, 0.32, -0.142);
    sashBack.rotation.z = 0.08;
    const sashBackBorder = new THREE.Mesh(new THREE.BoxGeometry(0.245, 0.08, 0.034), phoolamMat);
    sashBackBorder.position.set(-0.08, 0.08, -0.144);
    sashBackBorder.rotation.z = 0.08;
    torsoGroup.add(sashFront, sashBorderF, shoulderFold, sashBack, sashBackBorder);

    // Traditional Assamese gold Joonbiri crescent necklace
    const joonbiri = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.011, 6, 14, Math.PI), goldMat);
    joonbiri.position.set(0, 0.565, 0.105);
    joonbiri.rotation.z = Math.PI;
    joonbiri.rotation.x = 0.5;
    torsoGroup.add(joonbiri);
  }

  // Authentic Assamese Dhoti lower wrap (for pujaris, elders, ferrymen)
  if (isDhoti) {
    const dhotiMat = new THREE.MeshStandardMaterial({ color: 0xf5efe2, roughness: 0.8, side: THREE.DoubleSide });
    const dhotiPts = [
      new THREE.Vector2(0.185, 0.78),
      new THREE.Vector2(0.215, 0.56),
      new THREE.Vector2(0.225, 0.22),
    ];
    const dhoti = new THREE.Mesh(new THREE.LatheGeometry(dhotiPts, 16), dhotiMat);
    dhoti.scale.set(1.06, 1, 0.78);
    dhoti.castShadow = true;
    const dBorder = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.226, 0.055, 16, 1, true), new THREE.MeshStandardMaterial({ color: 0xb62e2a, roughness: 0.7 }));
    dBorder.scale.set(1.06, 1, 0.78);
    dBorder.position.y = 0.255;
    const centerFold = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.54, 0.04), dhotiMat);
    centerFold.position.set(0, 0.49, 0.165);
    group.add(dhoti, dBorder, centerFold);
  }

  // Handwoven Assamese Gamosa with red phoolam CanvasTexture & fringed ends
  if (opts.gamosa) {
    const gTexMat = new THREE.MeshStandardMaterial({ map: atlas.gamosaWeave, roughness: 0.74, side: THREE.DoubleSide });
    const gWhite = new THREE.MeshStandardMaterial({ color: 0xf8f2e6, roughness: 0.76 });
    const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.148, 0.032, 8, 14), gWhite);
    wrap.rotation.x = Math.PI / 2 - 0.12;
    wrap.position.set(0, 0.59, 0);
    wrap.scale.set(1.15, 0.86, 1.0);
    torsoGroup.add(wrap);

    const drapeF = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.38, 0.024), gTexMat);
    drapeF.position.set(0.12, 0.4, 0.148);
    drapeF.rotation.z = -0.05;
    const drapeB = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.28, 0.022), gTexMat);
    drapeB.position.set(0.115, 0.45, -0.144);
    // Fine dangling cotton fringe edge on front end
    const fringe = new THREE.Mesh(new THREE.BoxGeometry(0.122, 0.03, 0.012), gWhite);
    fringe.position.set(0.128, 0.195, 0.148);
    torsoGroup.add(drapeF, drapeB, fringe);
  }

  // Woven cotton crossbody Jhola bag (students, shoppers, bazaar regulars)
  if (opts.jhola) {
    const jMat = new THREE.MeshStandardMaterial({ color: 0xa64b3b, roughness: 0.86 });
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.58, 0.02), jMat);
    strap.position.set(0.0, 0.33, 0.142);
    strap.rotation.z = -0.52;
    const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.09), jMat);
    pouch.position.set(0.23, 0.08, 0.02);
    pouch.rotation.z = -0.1;
    const jTrim = new THREE.Mesh(new THREE.BoxGeometry(0.246, 0.05, 0.094), phoolamMat);
    jTrim.position.set(0.23, 0.17, 0.02);
    jTrim.rotation.z = -0.1;
    torsoGroup.add(strap, pouch, jTrim);
  }

  // Contoured travel backpack with padded shoulder straps
  if (opts.backpack) {
    const packMat = new THREE.MeshStandardMaterial({ color: 0x3f5848, roughness: 0.82 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x2c3c32, roughness: 0.85 });
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.38, 0.15), packMat);
    pack.position.set(0, 0.36, -0.195);
    pack.castShadow = true;
    const flap = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.155, 10), trimMat);
    flap.rotation.z = Math.PI / 2;
    flap.scale.set(0.55, 1, 0.98);
    flap.position.set(0, 0.54, -0.195);
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.05), trimMat);
    pocket.position.set(0, 0.27, -0.28);
    torsoGroup.add(pack, flap, pocket);
    for (const side of [-1, 1]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.34, 0.03), trimMat);
      strap.position.set(side * 0.125, 0.42, 0.13);
      strap.rotation.z = side * 0.08;
      torsoGroup.add(strap);
    }
  }

  // Neck connecting shoulders to head cleanly
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.066, 0.11, 10), skinMat);
  neck.position.y = 0.645;
  torsoGroup.add(neck);

  // Sculpted oval head with ears, nose, expressive eyes, brows, smile, bindi, spectacles & khopa bun
  const headGroup = new THREE.Group();
  headGroup.position.y = 0.8;
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.142, 16, 14), skinMat);
  cranium.scale.set(0.92, 1.08, 0.96);
  cranium.castShadow = true;
  headGroup.add(cranium);

  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), skinMat);
    ear.scale.set(0.55, 1.15, 0.8);
    ear.position.set(side * 0.13, -0.005, -0.01);
    headGroup.add(ear);
    if (isMekhela) {
      // Small delicate gold jhumka earring drop
      const jhumka = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.03, 6), goldMat);
      jhumka.position.set(side * 0.135, -0.038, -0.005);
      headGroup.add(jhumka);
    }
  }

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.021, 8, 8), skinMat);
  nose.scale.set(0.85, 1.05, 1.35);
  nose.position.set(0, -0.018, 0.135);
  headGroup.add(nose);

  for (const side of [-1, 1]) {
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.021, 8, 8), eyeWhiteMat);
    sclera.scale.set(1.05, 0.85, 0.6);
    sclera.position.set(side * 0.048, 0.024, 0.122);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 8), eyePupilMat);
    pupil.position.set(side * 0.048, 0.024, 0.133);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.01, 0.012), hairMat);
    brow.position.set(side * 0.048, 0.055, 0.124);
    brow.rotation.z = side * -0.08;
    headGroup.add(sclera, pupil, brow);
  }

  if (opts.bindi || isMekhela) {
    const bindi = new THREE.Mesh(new THREE.SphereGeometry(0.01, 8, 8), new THREE.MeshBasicMaterial({ color: 0xc22226 }));
    bindi.scale.set(1, 1, 0.4);
    bindi.position.set(0, 0.068, 0.136);
    headGroup.add(bindi);
  }

  if (opts.spectacles) {
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x3b3530, metalness: 0.72, roughness: 0.3 });
    for (const side of [-1, 1]) {
      const frame = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.004, 6, 12), rimMat);
      frame.position.set(side * 0.048, 0.024, 0.136);
      headGroup.add(frame);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.005, 0.006), rimMat);
    bridge.position.set(0, 0.026, 0.138);
    headGroup.add(bridge);
  }

  const smile = new THREE.Mesh(
    new THREE.TorusGeometry(0.028, 0.0055, 6, 10, Math.PI),
    new THREE.MeshBasicMaterial({ color: 0x7a3d2e }),
  );
  smile.position.set(0, -0.055, 0.12);
  smile.rotation.z = Math.PI;
  headGroup.add(smile);

  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.149, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
  hairCap.scale.set(0.95, 1.04, 1.0);
  hairCap.position.set(0, 0.022, -0.012);
  const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.135, 12, 10), hairMat);
  hairBack.scale.set(0.94, 0.72, 0.68);
  hairBack.position.set(0, 0.01, -0.075);
  headGroup.add(hairCap, hairBack);

  // Traditional sculpted khopa hair bun adorned with white Kopou Phool orchid blossoms
  if (opts.hairBun || isMekhela) {
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 8), hairMat);
    bun.position.set(0, -0.01, -0.155);
    const flowerMat = new THREE.MeshStandardMaterial({ color: 0xf9f6f0, roughness: 0.6 });
    const fCenterMat = new THREE.MeshStandardMaterial({ color: 0xc25b88, roughness: 0.55 });
    for (let i = 0; i < 4; i++) {
      const a = (i - 1.5) * 0.45;
      const petal = new THREE.Mesh(new THREE.SphereGeometry(0.019, 6, 6), flowerMat);
      petal.position.set(Math.sin(a) * 0.068, 0.026 + Math.cos(a) * 0.025, -0.155 + Math.cos(a) * 0.03);
      headGroup.add(petal);
    }
    const accent = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 6), fCenterMat);
    accent.position.set(0.045, 0.035, -0.145);
    headGroup.add(bun, accent);
  }

  // Authentic Woven Bamboo Jaapi conical sun hat (ferrymen, vendors, farmers)
  if (opts.jaapi) {
    const bambooMat = new THREE.MeshStandardMaterial({ color: 0xd9b366, roughness: 0.78, side: THREE.DoubleSide });
    const jaapiRed = new THREE.MeshStandardMaterial({ color: 0xb62e2a, roughness: 0.68 });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.19, 16, 1, false), bambooMat);
    cone.position.set(0, 0.155, -0.01);
    cone.castShadow = true;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.018, 6, 18), jaapiRed);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(0, 0.065, -0.01);
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), jaapiRed);
    finial.position.set(0, 0.255, -0.01);
    headGroup.add(cone, rim, finial);
  }

  if (opts.cap && !opts.jaapi) {
    const capMat = new THREE.MeshStandardMaterial({ color: 0xefeae0, roughness: 0.52 });
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.156, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), capMat);
    crown.scale.set(0.96, 0.85, 1.02);
    crown.position.set(0, 0.055, 0);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.152, 0.156, 0.036, 14), new THREE.MeshStandardMaterial({ color: 0x262a2e, roughness: 0.6 }));
    band.position.set(0, 0.065, 0);
    const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.145, 0.018, 12, 1, false, -Math.PI * 0.45, Math.PI * 0.9), new THREE.MeshStandardMaterial({ color: 0x232629, roughness: 0.55 }));
    visor.position.set(0, 0.052, 0.085);
    const badge = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), goldMat);
    badge.position.set(0, 0.11, 0.138);
    headGroup.add(crown, band, visor, badge);
  }
  torsoGroup.add(headGroup);

  // Multi-joint Articulated Legs with working Knee pivots (feet rest cleanly at y = 0)
  const makeLeg = (x: number) => {
    const hipPivot = new THREE.Group();
    hipPivot.position.set(x, 0.8, 0);
    const legMat = isMekhela || isDhoti ? skinMat : pantsMat;
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.086, 0.072, 0.36, 12), legMat);
    thigh.position.y = -0.18;
    thigh.castShadow = !isMekhela;
    hipPivot.add(thigh);

    const kneePivot = new THREE.Group();
    kneePivot.position.y = -0.37;
    const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.066, 10, 8), legMat);
    const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.054, 0.33, 12), legMat);
    calf.position.y = -0.17;
    calf.castShadow = !isMekhela;
    const shoeUpper = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.072, 0.22), shoeUpperMat);
    shoeUpper.position.set(0, -0.365, 0.032);
    const shoeToe = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), shoeUpperMat);
    shoeToe.scale.set(1.0, 0.6, 1.05);
    shoeToe.position.set(0, -0.372, 0.122);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.132, 0.03, 0.242), shoeSoleMat);
    sole.position.set(0, -0.414, 0.038);
    kneePivot.add(kneeCap, calf, shoeUpper, shoeToe, sole);
    hipPivot.add(kneePivot);
    group.add(hipPivot);
    return { hipPivot, kneePivot };
  };
  const lLeg = makeLeg(-0.105);
  const rLeg = makeLeg(0.105);

  // Multi-joint Articulated Arms attached to torsoGroup with working Elbow pivots
  const makeArm = (x: number) => {
    const shPivot = new THREE.Group();
    shPivot.position.set(x, 0.53, 0);
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), shirtMat);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.052, 0.25, 10), shirtMat);
    upper.position.y = -0.125;
    upper.castShadow = true;
    shPivot.add(shoulder, upper);

    const elbowPivot = new THREE.Group();
    elbowPivot.position.y = -0.255;
    const elbowCap = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), isMekhela ? skinMat : shirtDarkMat);
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.04, 0.23, 10), skinMat);
    forearm.position.y = -0.12;
    forearm.castShadow = true;
    if (isMekhela) {
      // Gold Assamese gamkharu / bangle wrist accent
      const bangle = new THREE.Mesh(new THREE.TorusGeometry(0.043, 0.008, 6, 10), goldMat);
      bangle.rotation.x = Math.PI / 2;
      bangle.position.y = -0.22;
      elbowPivot.add(bangle);
    }
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.046, 10, 8), skinMat);
    hand.scale.set(0.85, 1.15, 0.72);
    hand.position.y = -0.26;
    elbowPivot.add(elbowCap, forearm, hand);
    shPivot.add(elbowPivot);
    torsoGroup.add(shPivot);
    return { shPivot, elbowPivot };
  };
  const lArm = makeArm(isMekhela ? -0.24 : -0.265);
  const rArm = makeArm(isMekhela ? 0.24 : 0.265);

  // Detailed Monsoon Umbrella with curved handle, shaft & faceted dome
  let umbrella: THREE.Group | undefined;
  if (opts.umbrellaColor !== undefined) {
    umbrella = new THREE.Group();
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x2d3033, metalness: 0.78, roughness: 0.3 });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.12, 6), poleMat);
    pole.position.set(0.27, 1.72, 0.08);
    const ferrule = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.1, 6), poleMat);
    ferrule.position.set(0.27, 2.38, 0.08);
    const dome = new THREE.Mesh(
      new THREE.ConeGeometry(0.72, 0.28, 12, 1, true),
      new THREE.MeshStandardMaterial({ color: opts.umbrellaColor, roughness: 0.52, side: THREE.DoubleSide }),
    );
    dome.position.set(0.27, 2.22, 0.08);
    umbrella.add(pole, ferrule, dome);
    umbrella.visible = false;
    group.add(umbrella);
  }

  addContactShadow(group, atlas, 0.72, 0.72);
  group.scale.setScalar(s);
  return {
    group,
    leftLeg: lLeg.hipPivot,
    rightLeg: rLeg.hipPivot,
    leftArm: lArm.shPivot,
    rightArm: rArm.shPivot,
    leftKnee: lLeg.kneePivot,
    rightKnee: rLeg.kneePivot,
    leftElbow: lArm.elbowPivot,
    rightElbow: rArm.elbowPivot,
    torsoGroup,
    headGroup,
    umbrella,
  };
}

/** Lightweight seated driver figure for AI vehicles (open-cabin bikes, autos, scooties & buses) */
export function makeSeatedDriver(shirt: number, gamosa: boolean, helmetColor?: number, scale = 0.88): THREE.Group {
  const g = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc78d62, roughness: 0.64 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirt, roughness: 0.72 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x262d36, roughness: 0.84 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1b1715, roughness: 0.74 });

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.165, 0.48, 10), shirtMat);
  torso.scale.set(1.1, 1, 0.72);
  torso.position.y = 0.46;
  torso.castShadow = true;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.132, 12, 10), skinMat);
  head.scale.set(0.92, 1.05, 0.96);
  head.position.y = 0.88;
  g.add(torso, head);

  if (helmetColor !== undefined) {
    const helm = new THREE.Mesh(
      new THREE.SphereGeometry(0.148, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.65),
      new THREE.MeshStandardMaterial({ color: helmetColor, roughness: 0.28, metalness: 0.35 }),
    );
    helm.position.set(0, 0.9, 0);
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.08, 0.06),
      new THREE.MeshStandardMaterial({ color: 0x1b242c, roughness: 0.12, metalness: 0.7 }),
    );
    visor.position.set(0, 0.89, 0.125);
    g.add(helm, visor);
  } else {
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.138, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
    hair.position.set(0, 0.9, -0.01);
    g.add(hair);
  }

  if (gamosa) {
    const gm = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.026, 6, 12), new THREE.MeshStandardMaterial({ color: 0xf6f0e3, roughness: 0.74 }));
    gm.rotation.x = Math.PI / 2 - 0.15;
    gm.position.y = 0.7;
    const redEnd = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.24, 0.022), new THREE.MeshStandardMaterial({ color: 0xb92b27, roughness: 0.7 }));
    redEnd.position.set(0.1, 0.54, 0.135);
    g.add(gm, redEnd);
  }

  // Arms reaching forward to steering wheel / handlebars
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.042, 0.42, 8), shirtMat);
    arm.position.set(side * 0.22, 0.58, 0.18);
    arm.rotation.x = Math.PI * 0.42;
    arm.rotation.z = side * -0.14;
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.06, 0.36, 8), pantsMat);
    thigh.position.set(side * 0.1, 0.2, 0.16);
    thigh.rotation.x = Math.PI * 0.48;
    g.add(arm, thigh);
  }
  g.scale.setScalar(scale);
  return g;
}

/** Build detailed composite VehicleRig for player OR AI traffic */
export function buildVehicleRig(
  kind: VehicleId | 'bus' | 'van',
  atlas: TextureAtlas,
  customColor?: number,
  withDriver = false,
): VehicleRig {
  const group = new THREE.Group();
  const wheels: THREE.Object3D[] = [];
  const frontSteerPivots: THREE.Object3D[] = [];
  const wheelMounts: THREE.Object3D[] = [];
  const wheelRestY: number[] = [];
  const headlights: THREE.MeshBasicMaterial[] = [];
  const brakeLights: THREE.MeshBasicMaterial[] = [];
  const leftBlinkers: THREE.MeshBasicMaterial[] = [];
  const rightBlinkers: THREE.MeshBasicMaterial[] = [];

  const mountWheel = (
    radius: number,
    width: number,
    wx: number,
    wy: number,
    wz: number,
    isSteerable: boolean,
    tireColor = 0x1a1c1f,
    rimColor = 0xbac0c7,
  ) => {
    const w = makeWheel(radius, width, tireColor, rimColor);
    if (isSteerable) {
      const pivot = new THREE.Group();
      pivot.position.set(wx, wy, wz);
      pivot.add(w);
      group.add(pivot);
      frontSteerPivots.push(pivot);
      wheelMounts.push(pivot);
      wheelRestY.push(wy);
      wheels.push(w);
    } else {
      w.position.set(wx, wy, wz);
      group.add(w);
      wheelMounts.push(w);
      wheelRestY.push(wy);
      wheels.push(w);
    }
    return w;
  };

  const addLights = (x: number, y: number, zFront: number, zBack: number) => {
    const hlMat = makeLampMat(0xfff5cc);
    headlights.push(hlMat);
    const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.15, 0.08), hlMat);
    hlL.position.set(-x, y, zFront);
    const hlR = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.15, 0.08), hlMat);
    hlR.position.set(x, y, zFront);
    group.add(hlL, hlR);

    const blMat = makeLampMat(0x6e1818);
    brakeLights.push(blMat);
    const blL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.08), blMat);
    blL.position.set(-x, y, zBack);
    const blR = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.08), blMat);
    blR.position.set(x, y, zBack);
    group.add(blL, blR);

    const lbMat = makeLampMat(0x5a4318);
    const rbMat = makeLampMat(0x5a4318);
    leftBlinkers.push(lbMat);
    rightBlinkers.push(rbMat);
    const li = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.09), lbMat);
    li.position.set(-(x + 0.12), y - 0.12, zFront);
    const ri = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.09), rbMat);
    ri.position.set(x + 0.12, y - 0.12, zFront);
    const liB = li.clone();
    liB.position.z = zBack;
    const riB = ri.clone();
    riB.position.z = zBack;
    group.add(li, ri, liB, riB);
  };

  if (kind === 'foot') {
    return { group, wheels, frontSteerPivots, wheelMounts, wheelRestY, headlights, brakeLights, leftBlinkers, rightBlinkers };
  }

  if (kind === 'cycle') {
    const frameMat = new THREE.MeshPhysicalMaterial({
      color: customColor ?? 0x266353,
      roughness: 0.32,
      metalness: 0.72,
      clearcoat: 0.7,
      clearcoatRoughness: 0.2,
    });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xd0d4d9, roughness: 0.22, metalness: 0.92 });
    mountWheel(0.36, 0.06, 0, 0.36, 0.56, true, 0x1a1c1f, 0xcfd4d9);
    mountWheel(0.36, 0.06, 0, 0.36, -0.56, false, 0x1a1c1f, 0xcfd4d9);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 1.05), frameMat);
    bar.position.set(0, 0.72, 0);
    bar.castShadow = true;
    const seatPost = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.52, 8), frameMat);
    seatPost.position.set(0, 0.62, -0.25);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.26), new THREE.MeshStandardMaterial({ color: 0x3b281c, roughness: 0.8 }));
    seat.position.set(0, 0.9, -0.26);
    const steerGroup = new THREE.Group();
    steerGroup.position.set(0, 0, 0.5);
    const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.72, 8), chromeMat);
    fork.position.set(0, 0.7, 0);
    fork.rotation.x = -0.18;
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.62, 8), chromeMat);
    handle.rotation.z = Math.PI / 2;
    handle.position.set(0, 1.02, -0.08);
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), new THREE.MeshStandardMaterial({ color: 0xe0b238, metalness: 0.9, roughness: 0.2 }));
    bell.position.set(0.18, 1.06, -0.08);
    const basket = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, 0.22), new THREE.MeshStandardMaterial({ color: 0x3c4043, roughness: 0.6, metalness: 0.4 }));
    basket.position.set(0, 0.86, 0.12);
    steerGroup.add(fork, handle, bell, basket);
    frontSteerPivots.push(steerGroup);
    group.add(bar, seatPost, seat, steerGroup);
    let riderGroup: THREE.Group | undefined;
    if (withDriver) {
      riderGroup = makeSeatedDriver(0x2f6f5e, true, undefined, 0.86);
      riderGroup.position.set(0, 0.62, -0.18);
      group.add(riderGroup);
    }
    addContactShadow(group, atlas, 0.9, 1.65);
    return { group, wheels, frontSteerPivots, wheelMounts, wheelRestY, headlights, brakeLights, leftBlinkers, rightBlinkers, riderGroup, steerWheel: steerGroup };
  }

  if (kind === 'scooty') {
    const bodyColor = customColor ?? 0x3f76a8;
    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: bodyColor,
      roughness: 0.24,
      metalness: 0.35,
      clearcoat: 0.92,
      clearcoatRoughness: 0.14,
    });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x22262b, roughness: 0.75 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xc8ced4, roughness: 0.22, metalness: 0.9 });
    mountWheel(0.27, 0.12, 0, 0.27, 0.66, true);
    mountWheel(0.27, 0.14, 0, 0.27, -0.58, false);

    const floor = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.12, 0.86), darkMat);
    floor.position.set(0, 0.32, 0.05);
    const rearBody = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.48, 0.88), bodyMat);
    rearBody.position.set(0, 0.56, -0.35);
    rearBody.castShadow = true;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.78), new THREE.MeshStandardMaterial({ color: 0x1b1a18, roughness: 0.85 }));
    seat.position.set(0, 0.84, -0.28);
    const grabRail = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.025, 6, 12, Math.PI), chromeMat);
    grabRail.rotation.x = Math.PI / 2;
    grabRail.position.set(0, 0.86, -0.68);
    const apron = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.76, 0.26), bodyMat);
    apron.position.set(0, 0.68, 0.52);
    apron.rotation.x = -0.18;
    apron.castShadow = true;
    const steerGroup = new THREE.Group();
    steerGroup.position.set(0, 1.12, 0.46);
    const cowl = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.22, 0.24), bodyMat);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.72, 8), darkMat);
    handle.rotation.z = Math.PI / 2;
    handle.position.set(0, 0, -0.02);
    const meter = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.08, 0.12), darkMat);
    meter.position.set(0, 0.12, -0.02);
    steerGroup.add(cowl, handle, meter);
    frontSteerPivots.push(steerGroup);
    group.add(floor, rearBody, seat, grabRail, apron, steerGroup);
    let riderGroup: THREE.Group | undefined;
    if (withDriver) {
      riderGroup = makeSeatedDriver(0x3b6e8c, true, 0x263238, 0.88);
      riderGroup.position.set(0, 0.66, -0.18);
      group.add(riderGroup);
    }
    addLights(0.16, 1.12, 0.58, -0.79);
    addContactShadow(group, atlas, 1.1, 1.9);
    return { group, wheels, frontSteerPivots, wheelMounts, wheelRestY, headlights, brakeLights, leftBlinkers, rightBlinkers, riderGroup, steerWheel: steerGroup };
  }

  if (kind === 'bike' || kind === 'bullet_350' || kind === 'streetfighter' || kind === 'adv_tourer') {
    const defaultPaint =
      kind === 'bullet_350'
        ? 0x1f2326
        : kind === 'streetfighter'
          ? 0xe35c1e
          : kind === 'adv_tourer'
            ? 0xd2b46e
            : 0xb93732;
    const tankColor = customColor ?? defaultPaint;
    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: tankColor,
      roughness: 0.22,
      metalness: kind === 'bullet_350' ? 0.62 : 0.48,
      clearcoat: 0.94,
      clearcoatRoughness: 0.12,
    });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xcfd4d9, roughness: 0.18, metalness: 0.92 });
    const forkMat =
      kind === 'streetfighter'
        ? new THREE.MeshStandardMaterial({ color: 0xd9a738, roughness: 0.26, metalness: 0.86 })
        : chromeMat;
    const engMat = new THREE.MeshStandardMaterial({
      color: kind === 'bullet_350' ? 0xa3a9af : 0x262a2f,
      roughness: kind === 'bullet_350' ? 0.34 : 0.56,
      metalness: 0.78,
    });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1b1e22, roughness: 0.84 });

    const frontR = kind === 'adv_tourer' ? 0.38 : 0.34;
    const rearR = kind === 'adv_tourer' ? 0.35 : 0.34;
    const frontZ = kind === 'adv_tourer' ? 0.8 : kind === 'bullet_350' ? 0.76 : 0.72;
    const rearZ = kind === 'adv_tourer' ? -0.72 : -0.68;
    const rimTint = kind === 'adv_tourer' ? 0xc8a346 : 0xc0c6cc;
    mountWheel(frontR, kind === 'streetfighter' ? 0.13 : 0.11, 0, frontR, frontZ, true, 0x181a1d, rimTint);
    mountWheel(rearR, kind === 'streetfighter' ? 0.18 : 0.15, 0, rearR, rearZ, false, 0x181a1d, rimTint);

    const engine = new THREE.Mesh(
      new THREE.BoxGeometry(kind === 'bullet_350' ? 0.38 : 0.34, 0.44, 0.54),
      engMat,
    );
    engine.position.set(0, 0.5, 0.02);
    engine.castShadow = true;

    const swingarm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.62), darkMat);
    swingarm.position.set(0, 0.36, -0.38);

    // Sculpted tank + chassis differentiation
    if (kind === 'bullet_350') {
      const tank = new THREE.Mesh(new THREE.SphereGeometry(0.25, 14, 12), bodyMat);
      tank.scale.set(0.92, 0.68, 1.48);
      tank.position.set(0, 0.88, 0.18);
      tank.castShadow = true;
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.03, 0.46), new THREE.MeshStandardMaterial({ color: 0xd9a834, metalness: 0.8, roughness: 0.28 }));
      stripe.position.set(0, 0.88, 0.18);
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.8), new THREE.MeshStandardMaterial({ color: 0x4b2a19, roughness: 0.82 }));
      seat.position.set(0, 0.8, -0.42);
      const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.068, 1.08, 10), chromeMat);
      exhaust.rotation.x = Math.PI / 2;
      exhaust.position.set(0.24, 0.32, -0.42);
      const rearFender = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.18, 12, 1, true, -0.4, 1.4), bodyMat);
      rearFender.rotation.z = Math.PI / 2;
      rearFender.position.set(0, 0.48, -0.68);
      group.add(tank, stripe, seat, exhaust, rearFender);
    } else if (kind === 'streetfighter') {
      const tank = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.34, 0.66), bodyMat);
      tank.position.set(0, 0.9, 0.18);
      tank.castShadow = true;
      for (const sx of [-0.22, 0.22]) {
        const shroud = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.28, 0.38), bodyMat);
        shroud.position.set(sx, 0.84, 0.42);
        shroud.rotation.x = 0.25;
        group.add(shroud);
      }
      const bellyPan = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.54), bodyMat);
      bellyPan.position.set(0, 0.26, 0.08);
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.78), darkMat);
      seat.position.set(0, 0.84, -0.44);
      seat.rotation.x = 0.09;
      const tailCowl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.46), bodyMat);
      tailCowl.position.set(0, 0.92, -0.68);
      tailCowl.rotation.x = 0.18;
      const muffler = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.048, 0.52, 8), darkMat);
      muffler.rotation.x = Math.PI / 2 - 0.28;
      muffler.position.set(0.24, 0.46, -0.48);
      group.add(tank, bellyPan, seat, tailCowl, muffler);
    } else if (kind === 'adv_tourer') {
      const tank = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.36, 0.72), bodyMat);
      tank.position.set(0, 0.96, 0.18);
      tank.castShadow = true;
      const bashPlate = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.52), chromeMat);
      bashPlate.position.set(0, 0.3, 0.12);
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.86), darkMat);
      seat.position.set(0, 0.88, -0.44);
      // Twin aluminum expedition panniers
      for (const px of [-0.34, 0.34]) {
        const pannier = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.34, 0.48), new THREE.MeshStandardMaterial({ color: 0xa5adb4, roughness: 0.38, metalness: 0.75 }));
        pannier.position.set(px, 0.76, -0.66);
        pannier.castShadow = true;
        group.add(pannier);
      }
      const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.052, 0.68, 8), chromeMat);
      exhaust.rotation.x = Math.PI / 2 - 0.22;
      exhaust.position.set(0.24, 0.52, -0.52);
      group.add(tank, bashPlate, seat, exhaust);
    } else {
      const tank = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.32, 0.68), bodyMat);
      tank.position.set(0, 0.86, 0.16);
      tank.castShadow = true;
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.13, 0.82), darkMat);
      seat.position.set(0, 0.8, -0.45);
      const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.95, 8), chromeMat);
      exhaust.rotation.x = Math.PI / 2;
      exhaust.position.set(0.24, 0.34, -0.44);
      group.add(tank, seat, exhaust);
    }

    const steerGroup = new THREE.Group();
    steerGroup.position.set(0, 0, frontZ - 0.12);
    const fork = new THREE.Mesh(new THREE.BoxGeometry(0.28, kind === 'adv_tourer' ? 0.78 : 0.68, 0.08), forkMat);
    fork.position.set(0, kind === 'adv_tourer' ? 0.8 : 0.74, 0);
    fork.rotation.x = -0.22;
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, kind === 'adv_tourer' ? 0.84 : 0.76, 8), chromeMat);
    handle.rotation.z = Math.PI / 2;
    handle.position.set(0, kind === 'adv_tourer' ? 1.16 : 1.08, -0.1);
    steerGroup.add(fork, handle);

    if (kind === 'adv_tourer') {
      const beak = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.34), bodyMat);
      beak.position.set(0, 0.86, 0.16);
      beak.rotation.x = 0.2;
      const screen = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.34, 0.04),
        new THREE.MeshStandardMaterial({ color: 0xaad2e6, transparent: true, opacity: 0.48, roughness: 0.1 }),
      );
      screen.position.set(0, 1.24, 0.04);
      screen.rotation.x = -0.35;
      steerGroup.add(beak, screen);
    } else if (kind === 'bullet_350') {
      const lampHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.16, 12), chromeMat);
      lampHousing.rotation.x = Math.PI / 2;
      lampHousing.position.set(0, 0.96, 0.08);
      steerGroup.add(lampHousing);
    } else if (kind === 'streetfighter') {
      const mask = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.22, 0.16), bodyMat);
      mask.position.set(0, 0.94, 0.08);
      mask.rotation.x = 0.25;
      steerGroup.add(mask);
    }

    frontSteerPivots.push(steerGroup);
    group.add(engine, swingarm, steerGroup);

    let riderGroup: THREE.Group | undefined;
    if (withDriver) {
      const jacket =
        kind === 'bullet_350' ? 0x3b2a1e : kind === 'streetfighter' ? 0x262d36 : kind === 'adv_tourer' ? 0x8f6b32 : 0xc96f32;
      const helm = kind === 'bullet_350' ? 0x2d2a26 : kind === 'streetfighter' ? 0x1e2226 : 0x2b3c4a;
      riderGroup = makeSeatedDriver(jacket, true, helm, 0.9);
      riderGroup.position.set(0, kind === 'adv_tourer' ? 0.76 : 0.68, -0.2);
      group.add(riderGroup);
    }
    addLights(kind === 'bullet_350' ? 0.01 : 0.14, kind === 'adv_tourer' ? 1.02 : 0.94, frontZ + 0.02, rearZ - 0.2);
    addContactShadow(group, atlas, 1.15, 2.2);
    return { group, wheels, frontSteerPivots, wheelMounts, wheelRestY, headlights, brakeLights, leftBlinkers, rightBlinkers, riderGroup, steerWheel: steerGroup };
  }

  if (kind === 'hand_rickshaw') {
    const hoodColor = customColor ?? 0x7d2a24;
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6e4322, roughness: 0.74 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xdfae38, roughness: 0.24, metalness: 0.88 });
    const hoodMat = new THREE.MeshStandardMaterial({ color: hoodColor, roughness: 0.82 });
    const cushionMat = new THREE.MeshStandardMaterial({ color: 0x3d1916, roughness: 0.78 });
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x22262b, roughness: 0.55, metalness: 0.72 });

    // Classic tall twin spoked wheels
    mountWheel(0.54, 0.06, 0.54, 0.54, -0.34, false, 0x1a1c1f, 0x9b7042);
    mountWheel(0.54, 0.06, -0.54, 0.54, -0.34, false, 0x1a1c1f, 0x9b7042);

    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.12, 8), ironMat);
    axle.rotation.z = Math.PI / 2;
    axle.position.set(0, 0.54, -0.34);

    const floor = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.08, 0.96), woodMat);
    floor.position.set(0, 0.58, -0.22);
    floor.castShadow = true;

    const footBoard = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.06, 0.34), woodMat);
    footBoard.position.set(0, 0.42, 0.22);
    footBoard.rotation.x = 0.22;

    const seatBase = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.22, 0.52), cushionMat);
    seatBase.position.set(0, 0.72, -0.42);
    const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.62, 0.14), cushionMat);
    seatBack.position.set(0, 1.04, -0.66);
    seatBack.rotation.x = -0.14;

    for (const sx of [-0.41, 0.41]) {
      const armSide = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.36, 0.62), woodMat);
      armSide.position.set(sx, 0.84, -0.36);
      group.add(armSide);
    }

    // Folding accordion rickshaw hood canopy
    const hoodShape = new THREE.Shape();
    hoodShape.moveTo(-0.74, 0.96);
    hoodShape.lineTo(-0.78, 1.48);
    hoodShape.quadraticCurveTo(-0.35, 1.72, 0.16, 1.56);
    hoodShape.lineTo(0.04, 1.24);
    hoodShape.quadraticCurveTo(-0.32, 1.32, -0.68, 0.98);
    hoodShape.closePath();
    const hoodGeo = new THREE.ExtrudeGeometry(hoodShape, { depth: 0.88, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.02, bevelSegments: 2 });
    hoodGeo.rotateY(-Math.PI / 2);
    hoodGeo.translate(0.44, 0, 0);
    const hood = new THREE.Mesh(hoodGeo, hoodMat);
    hood.castShadow = true;

    // Twin hardwood pulling shafts extending forward around the puller
    const shaftGroup = new THREE.Group();
    for (const sx of [-0.34, 0.34]) {
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.036, 1.38, 8), woodMat);
      shaft.rotation.x = Math.PI / 2 - 0.14;
      shaft.position.set(sx, 0.72, 0.56);
      shaftGroup.add(shaft);
    }
    const crossBar = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.72, 8), brassMat);
    crossBar.rotation.z = Math.PI / 2;
    crossBar.position.set(0, 0.82, 1.22);
    const brassBell = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), brassMat);
    brassBell.position.set(0.28, 0.87, 1.18);
    shaftGroup.add(crossBar, brassBell);

    // Classic brass oil-lantern headlamp on right side
    const lanternMat = makeLampMat(0xffe08a);
    headlights.push(lanternMat);
    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.14, 8), lanternMat);
    lantern.position.set(0.44, 0.98, -0.02);
    const tailMat = makeLampMat(0x881b1b);
    brakeLights.push(tailMat);
    const tailLamp = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.06), tailMat);
    tailLamp.position.set(0, 0.62, -0.74);

    // Seated heritage passenger in rear
    let passengerGroup: THREE.Group | undefined;
    const passenger = makeSeatedDriver(0xa63a33, false, undefined, 0.78);
    passenger.position.set(0, 0.68, -0.44);
    passengerGroup = passenger;

    // Animated running puller holding the twin shaft handles!
    const pullerRig = buildCharacterRig({
      shirt: 0xeae4d6,
      pants: 0x3b4856,
      attire: 'kurta_pajama',
      gamosa: true,
      scale: 0.92,
    }, atlas);
    pullerRig.group.position.set(0, 0.02, 0.96);
    pullerRig.leftArm.rotation.x = 0.65;
    pullerRig.rightArm.rotation.x = 0.65;

    group.add(axle, floor, footBoard, seatBase, seatBack, hood, shaftGroup, lantern, tailLamp, passenger, pullerRig.group);
    addContactShadow(group, atlas, 1.45, 2.7);
    return {
      group,
      wheels,
      frontSteerPivots,
      wheelMounts,
      wheelRestY,
      headlights,
      brakeLights,
      leftBlinkers,
      rightBlinkers,
      passengerGroup,
      pullerRig,
    };
  }

  if (kind === 'toto') {
    // Festive Guwahati Electric Toto E-Rickshaw!
    const bodyColor = customColor ?? 0x18a8c9;
    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: bodyColor,
      roughness: 0.24,
      metalness: 0.32,
      clearcoat: 0.9,
      clearcoatRoughness: 0.14,
    });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xd5dce2, roughness: 0.2, metalness: 0.9 });
    const trimYellowMat = new THREE.MeshStandardMaterial({ color: 0xf4c52c, roughness: 0.4 });
    const roofStripeMat = new THREE.MeshStandardMaterial({ map: atlas.gamosaWeave, roughness: 0.6 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x9ed1eb, transparent: true, opacity: 0.46, roughness: 0.08 });
    const seatMat = new THREE.MeshStandardMaterial({ color: 0x24282e, roughness: 0.85 });

    mountWheel(0.24, 0.13, 0, 0.24, 1.06, true);
    mountWheel(0.24, 0.15, -0.56, 0.24, -0.82, false);
    mountWheel(0.24, 0.15, 0.56, 0.24, -0.82, false);

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.14, 2.42), new THREE.MeshStandardMaterial({ color: 0x1c2024, roughness: 0.78 }));
    chassis.position.set(0, 0.3, 0.06);

    // Chrome tubular front bull-bar bumper
    const bullBar = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.036, 8, 16, Math.PI), chromeMat);
    bullBar.rotation.x = Math.PI / 2;
    bullBar.position.set(0, 0.42, 1.18);

    // Sculpted colorful nose apron + rear step
    const noseApron = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.64, 0.44), bodyMat);
    noseApron.position.set(0, 0.68, 1.06);
    noseApron.rotation.x = -0.14;
    noseApron.castShadow = true;

    const rearTub = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.42, 1.48), bodyMat);
    rearTub.position.set(0, 0.56, -0.44);
    rearTub.castShadow = true;

    // Facing passenger bench cushions
    const benchL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 1.14), seatMat);
    benchL.position.set(0.38, 0.78, -0.44);
    const benchR = benchL.clone();
    benchR.position.x = -0.38;
    const riderSeat = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.14, 0.42), seatMat);
    riderSeat.position.set(0, 0.78, 0.42);

    // Chrome canopy posts & festive roof + loudspeaker + jhalar fringe!
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.12, 2.18), bodyMat);
    roof.position.set(0, 1.78, -0.02);
    roof.castShadow = true;
    const canopyCap = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.08, 2.22), roofStripeMat);
    canopyCap.position.set(0, 1.86, -0.02);

    // Decorative yellow festive fringe along roof edge
    for (const sx of [-0.66, 0.66]) {
      const fringe = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.11, 2.16), trimYellowMat);
      fringe.position.set(sx, 1.7, -0.02);
      group.add(fringe);
    }

    // Iconic roof-mounted music speaker megaphone
    const speakerPod = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.28, 10), chromeMat);
    speakerPod.rotation.x = Math.PI / 2;
    speakerPod.position.set(0.28, 1.98, 0.72);
    const speakerBox = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.22), seatMat);
    speakerBox.position.set(-0.22, 1.94, 0.72);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.64, 0.05), glassMat);
    windshield.position.set(0, 1.32, 0.9);
    windshield.rotation.x = -0.18;

    for (const [px, pz] of [[-0.56, 0.86], [0.56, 0.86], [-0.56, -1.04], [0.56, -1.04]]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.03, 1.04, 8), chromeMat);
      post.position.set(px, 1.24, pz);
      group.add(post);
    }

    // Steerable handlebars inside cabin
    const handlebarGroup = new THREE.Group();
    handlebarGroup.position.set(0, 1.04, 0.82);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.42, 8), chromeMat);
    stem.position.y = -0.14;
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.62, 8), chromeMat);
    bar.rotation.z = Math.PI / 2;
    handlebarGroup.add(stem, bar);

    const plateTex = atlas.makeSignTexture('E-TOTO', 'GUWAHATI CLEAN EV', '#114a5c', '#f8f2e4', '#18a8c9');
    const board = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.18), new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.4 }));
    board.position.set(0, 1.72, 1.1);

    // Fun passenger group inside Toto rear cabin that sways in turns
    const passengerGroup = new THREE.Group();
    const p1 = makeSeatedDriver(0xd9663c, false, undefined, 0.76);
    p1.position.set(0.36, 0.7, -0.34);
    p1.rotation.y = -Math.PI / 2;
    const p2 = makeSeatedDriver(0x45805b, true, undefined, 0.76);
    p2.position.set(-0.36, 0.7, -0.58);
    p2.rotation.y = Math.PI / 2;
    passengerGroup.add(p1, p2);

    let riderGroup: THREE.Group | undefined;
    if (withDriver) {
      riderGroup = makeSeatedDriver(0x285b7a, true, undefined, 0.82);
      riderGroup.position.set(0, 0.68, 0.36);
      group.add(riderGroup);
    }

    group.add(
      chassis, bullBar, noseApron, rearTub, benchL, benchR, riderSeat,
      roof, canopyCap, speakerPod, speakerBox, windshield, handlebarGroup, board, passengerGroup,
    );
    addLights(0.36, 0.66, 1.29, -1.18);
    addContactShadow(group, atlas, 1.65, 2.75);
    return {
      group,
      wheels,
      frontSteerPivots,
      wheelMounts,
      wheelRestY,
      headlights,
      brakeLights,
      leftBlinkers,
      rightBlinkers,
      riderGroup,
      steerWheel: handlebarGroup,
      passengerGroup,
    };
  }

  if (kind === 'auto') {
    // Upgraded Guwahati Yellow-Green & Yellow-Black Auto-Rickshaw with articulated steerable front cowl & handlebar
    const isYellowBlack = customColor === 0x111827;
    const lowerColor = isYellowBlack
      ? 0x1a1e22
      : customColor
        ? new THREE.Color(customColor).multiplyScalar(0.36).getHex()
        : 0x1a683b;
    const upperColor = isYellowBlack ? 0xf2b91e : (customColor ?? 0xe2ae26);
    const greenMat = new THREE.MeshPhysicalMaterial({
      color: lowerColor,
      roughness: 0.34,
      metalness: 0.25,
      clearcoat: 0.75,
      clearcoatRoughness: 0.18,
    });
    const yellowMat = new THREE.MeshPhysicalMaterial({
      color: upperColor,
      roughness: 0.34,
      metalness: 0.18,
      clearcoat: 0.75,
      clearcoatRoughness: 0.2,
    });
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0x222624, roughness: 0.88 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0xaad0e6, transparent: true, opacity: 0.45, roughness: 0.08, metalness: 0.15 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xc8ced4, roughness: 0.22, metalness: 0.88 });

    mountWheel(0.26, 0.14, 0, 0.26, 0.98, true);
    mountWheel(0.26, 0.16, -0.62, 0.26, -0.78, false);
    mountWheel(0.26, 0.16, 0.62, 0.26, -0.78, false);

    // Front mudguard fender attached to front steer pivot
    if (frontSteerPivots[0]) {
      const fender = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.18, 10, 1, true, -0.8, 1.8), yellowMat);
      fender.rotation.z = Math.PI / 2;
      fender.position.set(0, 0.08, 0);
      frontSteerPivots[0].add(fender);
    }

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.16, 2.34), new THREE.MeshStandardMaterial({ color: 0x1e2224, roughness: 0.75 }));
    chassis.position.set(0, 0.34, -0.04);

    const autoShape = new THREE.Shape();
    autoShape.moveTo(-1.12, 0.38);
    autoShape.lineTo(0.86, 0.38);
    autoShape.quadraticCurveTo(1.22, 0.42, 1.24, 0.72);
    autoShape.quadraticCurveTo(1.18, 0.98, 0.72, 1.02);
    autoShape.lineTo(0.56, 0.84);
    autoShape.lineTo(-0.34, 0.84);
    autoShape.lineTo(-0.44, 1.24);
    autoShape.lineTo(-1.08, 1.24);
    autoShape.quadraticCurveTo(-1.16, 0.95, -1.12, 0.38);
    const bodyGeo = new THREE.ExtrudeGeometry(autoShape, {
      depth: 1.22,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.04,
      bevelSegments: 2,
    });
    bodyGeo.rotateY(-Math.PI / 2);
    bodyGeo.translate(0.61, 0, 0);
    const lowerGreen = new THREE.Mesh(bodyGeo, greenMat);
    lowerGreen.castShadow = true;

    const frontYellow = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.62, 0.56, 12, 1, false, 0, Math.PI), yellowMat);
    frontYellow.rotation.y = -Math.PI / 2;
    frontYellow.position.set(0, 0.7, 0.68);
    frontYellow.castShadow = true;
    const upperYellow = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.28, 1.38), yellowMat);
    upperYellow.position.set(0, 1.12, -0.45);

    const hoodShape = new THREE.Shape();
    hoodShape.moveTo(-1.14, 0);
    hoodShape.lineTo(-1.06, 0.2);
    hoodShape.quadraticCurveTo(-0.1, 0.36, 0.94, 0.16);
    hoodShape.lineTo(0.92, -0.02);
    hoodShape.quadraticCurveTo(-0.1, 0.14, -1.14, 0);
    const hoodGeo = new THREE.ExtrudeGeometry(hoodShape, { depth: 1.34, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.03, bevelSegments: 2 });
    hoodGeo.rotateY(-Math.PI / 2);
    hoodGeo.translate(0.67, 1.66, 0);
    const hood = new THREE.Mesh(hoodGeo, canopyMat);
    hood.castShadow = true;

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.62, 0.07), glassMat);
    windshield.position.set(0, 1.34, 0.74);
    windshield.rotation.x = -0.2;
    for (const [px, py, pz] of [[-0.62, 1.35, 0.66], [0.62, 1.35, 0.66], [-0.62, 1.35, -1.04], [0.62, 1.35, -1.04]]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.78, 8), yellowMat);
      p.position.set(px, py, pz);
      group.add(p);
    }
    const bench = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.16, 0.5), new THREE.MeshStandardMaterial({ color: 0x3b2a22, roughness: 0.85 }));
    bench.position.set(0, 0.74, -0.78);
    // Fare meter + articulated handlebars
    const meter = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.12), new THREE.MeshStandardMaterial({ color: 0x2a2f33, roughness: 0.6 }));
    meter.position.set(0.32, 0.96, 0.62);
    const handlebarGroup = new THREE.Group();
    handlebarGroup.position.set(0, 1.0, 0.66);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.58, 8), chromeMat);
    bar.rotation.z = Math.PI / 2;
    handlebarGroup.add(bar);

    const signTex = atlas.makeSignTexture(
      'AUTO',
      'GHY-AS01',
      isYellowBlack ? '#1a1e22' : '#1a683b',
      '#ffe066',
      isYellowBlack ? '#f2b91e' : '#e2ae26',
    );
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.16), new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.45 }));
    plate.position.set(0, 0.46, 1.24);
    group.add(chassis, lowerGreen, frontYellow, upperYellow, hood, windshield, bench, meter, handlebarGroup, plate);

    let riderGroup: THREE.Group | undefined;
    if (withDriver) {
      riderGroup = makeSeatedDriver(0x2f6f5e, true, undefined, 0.82);
      riderGroup.position.set(0, 0.64, 0.32);
      group.add(riderGroup);
    }

    addLights(0.42, 0.68, 1.22, -1.19);
    addContactShadow(group, atlas, 1.8, 2.8);
    return { group, wheels, frontSteerPivots, wheelMounts, wheelRestY, headlights, brakeLights, leftBlinkers, rightBlinkers, riderGroup, steerWheel: handlebarGroup };
  }

  if (kind === 'van') {
    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: customColor ?? 0xf0ede6,
      roughness: 0.3,
      metalness: 0.18,
      clearcoat: 0.82,
      clearcoatRoughness: 0.18,
    });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xe0a92b, roughness: 0.4 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x263847, transparent: true, opacity: 0.56, roughness: 0.12, metalness: 0.45 });
    mountWheel(0.34, 0.2, -0.86, 0.34, 1.2, true);
    mountWheel(0.34, 0.2, 0.86, 0.34, 1.2, true);
    mountWheel(0.34, 0.2, -0.86, 0.34, -1.2, false);
    mountWheel(0.34, 0.2, 0.86, 0.34, -1.2, false);
    const lower = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.88, 3.8), bodyMat);
    lower.position.y = 0.82;
    lower.castShadow = true;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.18, 3.82), stripeMat);
    stripe.position.y = 0.92;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.86, 3.45), bodyMat);
    cabin.position.set(0, 1.66, -0.08);
    cabin.castShadow = true;
    const winBand = new THREE.Mesh(new THREE.BoxGeometry(1.79, 0.48, 3.12), glassMat);
    winBand.position.set(0, 1.66, -0.05);
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.24, 0.36), new THREE.MeshStandardMaterial({ color: 0x1c1f22, roughness: 0.8 }));
    dash.position.set(0, 1.26, 1.38);
    const roofRack = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 2.2), new THREE.MeshStandardMaterial({ color: 0x3b3f44, metalness: 0.7 }));
    roofRack.position.set(0, 2.13, -0.2);
    group.add(lower, stripe, cabin, winBand, dash, roofRack);
    let riderGroup: THREE.Group | undefined;
    if (withDriver) {
      riderGroup = makeSeatedDriver(0x4a6670, true, undefined, 0.84);
      riderGroup.position.set(-0.42, 1.04, 0.85);
      group.add(riderGroup);
    }
    addLights(0.62, 0.72, 1.91, -1.91);
    addContactShadow(group, atlas, 2.3, 4.3);
    return { group, wheels, frontSteerPivots, wheelMounts, wheelRestY, headlights, brakeLights, leftBlinkers, rightBlinkers, riderGroup };
  }

  if (kind === 'bus') {
    const isRed = (customColor ?? 0x1e6f5c) === 0xb0302e;
    const isWhite = (customColor ?? 0x1e6f5c) === 0xf3f4f6;
    const lowerMat = new THREE.MeshPhysicalMaterial({
      color: isRed ? 0xb0302e : isWhite ? 0xf1f5f9 : 0x1d6c58,
      roughness: isWhite ? 0.32 : 0.36,
      metalness: isWhite ? 0.12 : 0.18,
      clearcoat: 0.78,
      clearcoatRoughness: 0.2,
    });
    const upperMat = new THREE.MeshPhysicalMaterial({
      color: isWhite ? 0xfafbfc : 0xeee9dd,
      roughness: 0.38,
      metalness: 0.1,
      clearcoat: 0.65,
      clearcoatRoughness: 0.24,
    });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x1e2e3a, roughness: 0.12, metalness: 0.7 });

    mountWheel(0.5, 0.28, -1.2, 0.5, 2.55, true);
    mountWheel(0.5, 0.28, 1.2, 0.5, 2.55, true);
    mountWheel(0.5, 0.28, -1.2, 0.5, -2.45, false);
    mountWheel(0.5, 0.28, 1.2, 0.5, -2.45, false);

    const busProfile = new THREE.Shape();
    busProfile.moveTo(-4.02, 0.52);
    busProfile.lineTo(3.96, 0.52);
    busProfile.quadraticCurveTo(4.16, 0.56, 4.18, 1.05);
    busProfile.lineTo(4.12, 2.75);
    busProfile.quadraticCurveTo(4.06, 3.16, 3.55, 3.18);
    busProfile.lineTo(-3.65, 3.18);
    busProfile.quadraticCurveTo(-4.05, 3.12, -4.08, 2.68);
    busProfile.lineTo(-4.08, 0.85);
    busProfile.closePath();
    const busGeo = new THREE.ExtrudeGeometry(busProfile, {
      depth: 2.34,
      bevelEnabled: true,
      bevelThickness: 0.12,
      bevelSize: 0.08,
      bevelSegments: 2,
    });
    busGeo.rotateY(-Math.PI / 2);
    busGeo.translate(1.17, 0, 0);
    const upper = new THREE.Mesh(busGeo, upperMat);
    upper.castShadow = true;

    const lower = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.05, 8.22), lowerMat);
    lower.position.set(0, 1.06, 0);
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(2.62, 0.2, 8.26),
      new THREE.MeshStandardMaterial({ color: isWhite ? 0x1d4ed8 : 0xe2ae26, roughness: 0.42 }),
    );
    stripe.position.y = 1.66;
    const winSide = new THREE.Mesh(new THREE.BoxGeometry(2.61, 0.88, 7.15), glassMat);
    winSide.position.set(0, 2.38, -0.1);
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.26, 1.06, 0.1), glassMat);
    windshield.position.set(0, 2.28, 4.16);
    windshield.rotation.x = -0.06;
    const acPod = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.3, 2.25), new THREE.MeshStandardMaterial({ color: 0xadb4ba, roughness: 0.45 }));
    acPod.position.set(0, 3.38, 0.15);

    const routeTex = atlas.makeSignTexture(
      isRed ? 'ASTC · PALTAN - DISPUR' : isWhite ? 'CITY BUS · PAN BAZAR - GS RD' : 'CITY BUS · JALUKBARI - GS RD',
      'GUWAHATI TRANSIT',
      isWhite ? '#0f172a' : '#152229',
      isWhite ? '#bae6fd' : '#f7cf57',
      isWhite ? '#1d4ed8' : '#e2ae26',
    );
    const routeBoard = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.34), new THREE.MeshStandardMaterial({ map: routeTex, emissive: 0x2a2410, emissiveIntensity: 0.5 }));
    routeBoard.position.set(0, 2.94, 4.21);
    group.add(lower, upper, stripe, winSide, windshield, acPod, routeBoard);

    let riderGroup: THREE.Group | undefined;
    if (withDriver) {
      riderGroup = makeSeatedDriver(0x3a5d7c, true, undefined, 0.92);
      riderGroup.position.set(-0.62, 1.54, 3.22);
      group.add(riderGroup);
    }

    addLights(0.88, 0.85, 4.11, -4.11);
    addContactShadow(group, atlas, 3.2, 8.9);
    return { group, wheels, frontSteerPivots, wheelMounts, wheelRestY, headlights, brakeLights, leftBlinkers, rightBlinkers, riderGroup };
  }

  // ── 10 DISTINCT CARS (car, car_sedan, car_ambassador, car_crossover, car_mpv, car_suv, car_jeep, car_pickup, car_ev, car_coupe) ──
  const defaultCarColors: Record<string, number> = {
    car: 0xdce2e8,
    car_sedan: 0x33485c,
    car_ambassador: 0xefe2c4,
    car_crossover: 0xc85b2c,
    car_mpv: 0x6c7a88,
    car_suv: 0x232930,
    car_jeep: 0x8d2a24,
    car_pickup: 0x2e5942,
    car_ev: 0x35a9c9,
    car_coupe: 0xd4362c,
  };
  const paintColor = customColor ?? defaultCarColors[kind] ?? 0xdce2e8;
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: paintColor,
    roughness: kind === 'car_jeep' ? 0.34 : 0.18,
    metalness: 0.56,
    clearcoat: 0.95,
    clearcoatRoughness: 0.1,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e2226, roughness: 0.65 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xd8dde2, roughness: 0.18, metalness: 0.92 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1d3140, transparent: true, opacity: 0.56, roughness: 0.08, metalness: 0.65 });

  // Wheel & track geometry per model
  const wR = kind === 'car_suv' ? 0.42 : kind === 'car_jeep' ? 0.41 : kind === 'car_pickup' ? 0.4 : kind === 'car_crossover' ? 0.37 : kind === 'car_ev' ? 0.31 : 0.35;
  const wW = kind === 'car_coupe' || kind === 'car_suv' ? 0.25 : 0.22;
  const trackX = kind === 'car_ev' ? 0.78 : kind === 'car_suv' || kind === 'car_coupe' ? 0.95 : 0.91;
  const frontAxleZ = kind === 'car_pickup' ? 1.52 : kind === 'car_mpv' || kind === 'car_suv' ? 1.44 : kind === 'car_sedan' ? 1.38 : kind === 'car_ev' ? 1.02 : 1.28;
  const rearAxleZ = kind === 'car_pickup' ? -1.46 : kind === 'car_mpv' || kind === 'car_suv' ? -1.42 : kind === 'car_sedan' ? -1.36 : kind === 'car_ev' ? -1.02 : -1.24;

  // Order: [FL (+X/+Z), FR (-X/+Z), RL (+X/-Z), RR (-X/-Z)] aligned to physics wheelCompress
  const rimCol = kind === 'car_coupe' ? 0x2a2d32 : kind === 'car_ambassador' ? 0xd9dce0 : 0xbac0c7;
  mountWheel(wR, wW, trackX, wR, frontAxleZ, true, 0x191b1e, rimCol);
  mountWheel(wR, wW, -trackX, wR, frontAxleZ, true, 0x191b1e, rimCol);
  mountWheel(wR, wW, trackX, wR, rearAxleZ, false, 0x191b1e, rimCol);
  mountWheel(wR, wW, -trackX, wR, rearAxleZ, false, 0x191b1e, rimCol);

  const carShape = new THREE.Shape();
  let bodyDepth = 1.66;
  let frontBumperZ = 2.0;
  let rearBumperZ = -1.99;
  let lampY = 0.72;
  let lampX = 0.66;
  let dashZ = 0.56;
  let dashY = 0.96;
  let beltY = 0.98;
  let roofY = 1.5;
  let roofFrontZ = 0.44;
  let roofRearZ = -1.1;
  let pillarFrontZ = 1.04;
  let pillarRearZ = -1.66;

  if (kind === 'car_sedan') {
    beltY = 0.96;
    roofY = 1.46;
    roofFrontZ = 0.44;
    roofRearZ = -0.84;
    pillarFrontZ = 1.12;
    pillarRearZ = -1.42;
    carShape.moveTo(-2.14, 0.36);
    carShape.lineTo(2.14, 0.36);
    carShape.quadraticCurveTo(2.24, 0.52, 2.12, 0.78);
    carShape.lineTo(1.12, beltY);
    carShape.lineTo(-1.42, beltY);
    carShape.lineTo(-2.14, 0.9);
    carShape.quadraticCurveTo(-2.22, 0.68, -2.14, 0.36);
    frontBumperZ = 2.22;
    rearBumperZ = -2.2;
    dashZ = 0.62;
  } else if (kind === 'car_ambassador') {
    beltY = 1.04;
    roofY = 1.6;
    roofFrontZ = 0.5;
    roofRearZ = -0.92;
    pillarFrontZ = 1.02;
    pillarRearZ = -1.42;
    carShape.moveTo(-2.06, 0.38);
    carShape.lineTo(2.04, 0.38);
    carShape.quadraticCurveTo(2.18, 0.62, 2.02, 0.92);
    carShape.quadraticCurveTo(1.52, 1.06, 1.02, beltY);
    carShape.lineTo(-1.42, beltY);
    carShape.quadraticCurveTo(-2.1, 1.02, -2.06, 0.38);
    frontBumperZ = 2.12;
    rearBumperZ = -2.12;
    lampY = 0.78;
    dashZ = 0.54;
    dashY = 1.02;
  } else if (kind === 'car_crossover') {
    beltY = 1.06;
    roofY = 1.6;
    roofFrontZ = 0.48;
    roofRearZ = -1.24;
    pillarFrontZ = 1.12;
    pillarRearZ = -1.92;
    carShape.moveTo(-2.02, 0.44);
    carShape.lineTo(2.02, 0.44);
    carShape.quadraticCurveTo(2.14, 0.64, 2.02, 0.92);
    carShape.lineTo(1.12, beltY);
    carShape.lineTo(-1.92, beltY);
    carShape.quadraticCurveTo(-2.1, 0.8, -2.02, 0.44);
    frontBumperZ = 2.1;
    rearBumperZ = -2.08;
    lampY = 0.82;
    dashZ = 0.58;
    dashY = 1.04;
  } else if (kind === 'car_mpv') {
    beltY = 1.1;
    roofY = 1.75;
    roofFrontZ = 0.68;
    roofRearZ = -1.96;
    pillarFrontZ = 1.38;
    pillarRearZ = -2.26;
    carShape.moveTo(-2.28, 0.42);
    carShape.lineTo(2.26, 0.42);
    carShape.quadraticCurveTo(2.38, 0.64, 2.24, 0.96);
    carShape.lineTo(1.38, beltY);
    carShape.lineTo(-2.26, beltY);
    carShape.lineTo(-2.28, 1.04);
    carShape.closePath();
    bodyDepth = 1.72;
    frontBumperZ = 2.32;
    rearBumperZ = -2.32;
    lampY = 0.84;
    dashZ = 0.84;
    dashY = 1.12;
  } else if (kind === 'car_suv') {
    beltY = 1.22;
    roofY = 1.88;
    roofFrontZ = 0.68;
    roofRearZ = -2.06;
    pillarFrontZ = 1.24;
    pillarRearZ = -2.3;
    carShape.moveTo(-2.32, 0.48);
    carShape.lineTo(2.32, 0.48);
    carShape.lineTo(2.36, 1.12);
    carShape.lineTo(1.24, beltY);
    carShape.lineTo(-2.3, beltY);
    carShape.lineTo(-2.32, 1.14);
    carShape.closePath();
    bodyDepth = 1.8;
    frontBumperZ = 2.38;
    rearBumperZ = -2.36;
    lampY = 0.96;
    lampX = 0.72;
    dashZ = 0.78;
    dashY = 1.22;
  } else if (kind === 'car_jeep') {
    // Lower boxy tub only (open top roll-cage!)
    carShape.moveTo(-1.94, 0.48);
    carShape.lineTo(1.94, 0.48);
    carShape.lineTo(1.96, 1.06);
    carShape.lineTo(0.68, 1.12);
    carShape.lineTo(0.56, 1.0);
    carShape.lineTo(-1.86, 1.02);
    carShape.lineTo(-1.94, 0.48);
    carShape.closePath();
    bodyDepth = 1.66;
    frontBumperZ = 2.02;
    rearBumperZ = -1.98;
    lampY = 0.88;
    lampX = 0.54;
    dashZ = 0.5;
    dashY = 1.12;
  } else if (kind === 'car_pickup') {
    beltY = 1.14;
    roofY = 1.78;
    roofFrontZ = 0.68;
    roofRearZ = -0.34;
    pillarFrontZ = 1.26;
    pillarRearZ = -0.44;
    carShape.moveTo(-2.44, 0.46);
    carShape.lineTo(2.42, 0.46);
    carShape.lineTo(2.44, 1.08);
    carShape.lineTo(1.26, beltY);
    carShape.lineTo(-2.44, 1.12);
    carShape.closePath();
    bodyDepth = 1.76;
    frontBumperZ = 2.48;
    rearBumperZ = -2.48;
    lampY = 0.9;
    lampX = 0.7;
    dashZ = 0.82;
    dashY = 1.16;
  } else if (kind === 'car_ev') {
    beltY = 0.98;
    roofY = 1.56;
    roofFrontZ = 0.44;
    roofRearZ = -1.12;
    pillarFrontZ = 0.92;
    pillarRearZ = -1.42;
    carShape.moveTo(-1.44, 0.34);
    carShape.lineTo(1.44, 0.34);
    carShape.quadraticCurveTo(1.56, 0.56, 1.46, 0.88);
    carShape.lineTo(0.92, beltY);
    carShape.lineTo(-1.42, beltY);
    carShape.lineTo(-1.44, 0.94);
    carShape.closePath();
    bodyDepth = 1.44;
    frontBumperZ = 1.52;
    rearBumperZ = -1.5;
    lampY = 0.72;
    lampX = 0.54;
    dashZ = 0.52;
    dashY = 0.98;
  } else if (kind === 'car_coupe') {
    beltY = 0.86;
    roofY = 1.32;
    roofFrontZ = 0.32;
    roofRearZ = -1.04;
    pillarFrontZ = 1.02;
    pillarRearZ = -1.86;
    carShape.moveTo(-2.14, 0.3);
    carShape.lineTo(2.16, 0.3);
    carShape.quadraticCurveTo(2.28, 0.44, 2.12, 0.68);
    carShape.lineTo(1.02, beltY);
    carShape.lineTo(-1.86, 0.88);
    carShape.lineTo(-2.16, 0.74);
    carShape.closePath();
    bodyDepth = 1.74;
    frontBumperZ = 2.22;
    rearBumperZ = -2.2;
    lampY = 0.62;
    lampX = 0.7;
    dashZ = 0.46;
    dashY = 0.84;
  } else {
    // Default hatchback (`car`)
    beltY = 0.98;
    roofY = 1.5;
    roofFrontZ = 0.45;
    roofRearZ = -1.04;
    pillarFrontZ = 1.04;
    pillarRearZ = -1.66;
    carShape.moveTo(-1.92, 0.38);
    carShape.lineTo(1.92, 0.38);
    carShape.quadraticCurveTo(2.04, 0.48, 1.96, 0.8);
    carShape.quadraticCurveTo(1.6, 0.94, 1.04, beltY);
    carShape.lineTo(-1.66, 1.02);
    carShape.quadraticCurveTo(-2.02, 0.92, -1.98, 0.58);
    carShape.closePath();
  }

  const carGeo = new THREE.ExtrudeGeometry(carShape, {
    depth: bodyDepth,
    bevelEnabled: true,
    bevelThickness: 0.1,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  carGeo.rotateY(-Math.PI / 2);
  carGeo.translate(bodyDepth * 0.5, 0, 0);
  const bodyMesh = new THREE.Mesh(carGeo, paintMat);
  bodyMesh.castShadow = true;
  group.add(bodyMesh);

  // Shared bumpers, interior seats, dashboard, glowing instrument cluster & animated steering wheel
  const bumpW = bodyDepth + 0.18;
  const bumperMat = kind === 'car_ambassador' ? chromeMat : darkMat;
  const bumperF = new THREE.Mesh(new THREE.BoxGeometry(bumpW, 0.18, 0.2), bumperMat);
  bumperF.position.set(0, 0.44, frontBumperZ);
  const bumperB = bumperF.clone();
  bumperB.position.z = rearBumperZ;

  const interiorDeck = new THREE.Mesh(new THREE.BoxGeometry(bodyDepth - 0.14, 0.08, 1.45), darkMat);
  interiorDeck.position.set(0, beltY - 0.14, dashZ - 0.6);
  const dash = new THREE.Mesh(new THREE.BoxGeometry(bodyDepth - 0.1, 0.22, 0.42), darkMat);
  dash.position.set(0, dashY + 0.06, dashZ);

  // Raised speedometer binnacle + detailed cluster gauges + center navigation display
  const binnacle = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.22), darkMat);
  binnacle.position.set(-0.36, dashY + 0.18, dashZ - 0.02);
  const clusterCanvas = document.createElement('canvas');
  clusterCanvas.width = 256;
  clusterCanvas.height = 80;
  const cCtx = clusterCanvas.getContext('2d');
  if (cCtx) {
    cCtx.fillStyle = '#090f14';
    cCtx.fillRect(0, 0, 256, 80);
    const accent = kind === 'car_ev' ? '#38bdf8' : '#34d399';
    for (const cx of [58, 198]) {
      cCtx.strokeStyle = '#334155';
      cCtx.lineWidth = 4;
      cCtx.beginPath();
      cCtx.arc(cx, 44, 24, Math.PI * 0.8, Math.PI * 2.2);
      cCtx.stroke();
      cCtx.strokeStyle = accent;
      cCtx.beginPath();
      cCtx.arc(cx, 44, 24, Math.PI * 0.8, Math.PI * 1.65);
      cCtx.stroke();
      cCtx.strokeStyle = '#f59e0b';
      cCtx.lineWidth = 2.5;
      cCtx.beginPath();
      cCtx.moveTo(cx, 44);
      cCtx.lineTo(cx + 12, 30);
      cCtx.stroke();
    }
    cCtx.fillStyle = '#f8fafc';
    cCtx.font = 'bold 20px monospace';
    cCtx.textAlign = 'center';
    cCtx.fillText(kind === 'car_ev' ? 'EV' : 'GHY', 128, 38);
    cCtx.fillStyle = accent;
    cCtx.font = '12px sans-serif';
    cCtx.fillText('LAHE LAHE', 128, 56);
  }
  const clusterTex = new THREE.CanvasTexture(clusterCanvas);
  clusterTex.colorSpace = THREE.SRGBColorSpace;
  const clusterMat = new THREE.MeshBasicMaterial({ map: clusterTex });
  const clusterScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.095), clusterMat);
  clusterScreen.position.set(-0.36, dashY + 0.21, dashZ - 0.145);
  clusterScreen.rotation.y = Math.PI;

  const navCanvas = document.createElement('canvas');
  navCanvas.width = 160;
  navCanvas.height = 96;
  const nCtx = navCanvas.getContext('2d');
  if (nCtx) {
    nCtx.fillStyle = '#0c1b22';
    nCtx.fillRect(0, 0, 160, 96);
    nCtx.fillStyle = '#183a47';
    nCtx.fillRect(0, 0, 160, 22);
    nCtx.strokeStyle = '#475569';
    nCtx.lineWidth = 4;
    nCtx.beginPath();
    nCtx.moveTo(10, 82);
    nCtx.lineTo(75, 48);
    nCtx.lineTo(150, 28);
    nCtx.stroke();
    nCtx.strokeStyle = '#f0c24b';
    nCtx.lineWidth = 3;
    nCtx.beginPath();
    nCtx.moveTo(80, 90);
    nCtx.lineTo(78, 48);
    nCtx.lineTo(132, 34);
    nCtx.stroke();
    nCtx.fillStyle = '#f8fafc';
    nCtx.font = 'bold 10px sans-serif';
    nCtx.fillText('PAN BAZAR GPS', 10, 15);
  }
  const navTex = new THREE.CanvasTexture(navCanvas);
  navTex.colorSpace = THREE.SRGBColorSpace;
  const infoScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.24, 0.14),
    new THREE.MeshBasicMaterial({ map: navTex }),
  );
  infoScreen.position.set(0.02, dashY + 0.195, dashZ - 0.145);
  infoScreen.rotation.y = Math.PI;

  // Clamp seat backs & headrests cleanly underneath roof slab (fixes black marks poking through hatchback roof)
  const seatTopMax = roofY - 0.14;
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.85 });
  const backH = Math.min(0.52, Math.max(0.32, seatTopMax - (beltY - 0.12) - 0.16));
  const backY = beltY - 0.12 + backH * 0.5;
  const headY = Math.min(seatTopMax - 0.06, backY + backH * 0.5 + 0.06);
  for (const sx of [-0.36, 0.36]) {
    const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.42, backH, 0.11), seatMat);
    seatBack.position.set(sx, backY, dashZ - 0.72);
    seatBack.rotation.x = -0.15;
    const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.11, 0.09), seatMat);
    headrest.position.set(sx, headY, dashZ - 0.76);
    group.add(seatBack, headrest);
  }

  const steerGroup = new THREE.Group();
  steerGroup.position.set(-0.36, dashY + 0.175, dashZ - 0.24);
  steerGroup.rotation.x = 0.36;
  const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.024, 6, 16), darkMat);
  const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.03, 0.02), chromeMat);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.03, 10), darkMat);
  hub.rotation.x = Math.PI / 2;
  steerGroup.add(wheelRim, spoke, hub);
  group.add(bumperF, bumperB, interiorDeck, dash, binnacle, clusterScreen, infoScreen, steerGroup);

  // Dual animated windshield wipers
  const wipers: THREE.Object3D[] = [];
  for (const wx of [-0.36, 0.24]) {
    const pivot = new THREE.Group();
    pivot.position.set(wx, beltY + 0.06, pillarFrontZ - 0.04);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.022, 0.022), darkMat);
    blade.position.set(0.2, 0.02, 0);
    pivot.add(blade);
    group.add(pivot);
    wipers.push(pivot);
  }

  // Hollow upper greenhouse cabin (roof slab, A/B/C pillars, rear-view mirror & clear glass)
  if (kind !== 'car_jeep') {
    const clearGlassMat = new THREE.MeshStandardMaterial({
      color: 0x203546,
      transparent: true,
      opacity: 0.32,
      roughness: 0.08,
      metalness: 0.65,
      depthWrite: false,
    });
    const roofLen = Math.max(0.75, roofFrontZ - roofRearZ);
    const roofCenterZ = (roofFrontZ + roofRearZ) * 0.5;
    const roofSlab = new THREE.Mesh(
      new THREE.BoxGeometry(bodyDepth + 0.06, 0.075, roofLen),
      kind === 'car_ev' ? darkMat : paintMat,
    );
    roofSlab.position.set(0, roofY, roofCenterZ);
    roofSlab.castShadow = true;
    group.add(roofSlab);

    // Overhead interior rear-view mirror
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.065, 0.04), darkMat);
    mirror.position.set(0, roofY - 0.11, roofFrontZ - 0.08);
    group.add(mirror);

    // Angled A-pillars, mid B-pillars & rear C-pillars
    const buildPillar = (x: number, y1: number, z1: number, y2: number, z2: number, thick: number, mat: THREE.Material) => {
      const len = Math.hypot(y2 - y1, z2 - z1);
      const p = new THREE.Mesh(new THREE.BoxGeometry(thick, len, thick * 1.1), mat);
      p.position.set(x, (y1 + y2) * 0.5, (z1 + z2) * 0.5);
      p.rotation.x = Math.atan2(z2 - z1, y2 - y1);
      p.castShadow = true;
      group.add(p);
    };

    const halfCabW = bodyDepth * 0.5 + 0.01;
    const midB = (roofFrontZ + roofRearZ) * 0.45;
    for (const sideX of [-halfCabW, halfCabW]) {
      buildPillar(sideX, beltY, pillarFrontZ, roofY, roofFrontZ, 0.072, paintMat);
      buildPillar(sideX, beltY, midB, roofY, midB, 0.068, darkMat);
      buildPillar(sideX, beltY, pillarRearZ, roofY, roofRearZ, 0.085, paintMat);

      const sidePane = new THREE.Mesh(
        new THREE.PlaneGeometry(Math.max(0.6, roofFrontZ - roofRearZ + 0.25), Math.max(0.25, roofY - beltY - 0.06)),
        clearGlassMat,
      );
      sidePane.rotation.y = sideX > 0 ? Math.PI / 2 : -Math.PI / 2;
      sidePane.position.set(sideX, (beltY + roofY) * 0.5, roofCenterZ);
      group.add(sidePane);
    }

    // Sloped front windshield & rear glass
    const wsLen = Math.hypot(roofY - beltY, pillarFrontZ - roofFrontZ);
    const windshield = new THREE.Mesh(new THREE.PlaneGeometry(bodyDepth - 0.06, wsLen), clearGlassMat);
    windshield.position.set(0, (beltY + roofY) * 0.5, (pillarFrontZ + roofFrontZ) * 0.5);
    windshield.rotation.x = -Math.atan2(pillarFrontZ - roofFrontZ, roofY - beltY);

    const rwLen = Math.hypot(roofY - beltY, roofRearZ - pillarRearZ);
    const rearGlass = new THREE.Mesh(new THREE.PlaneGeometry(bodyDepth - 0.08, rwLen), clearGlassMat);
    rearGlass.position.set(0, (beltY + roofY) * 0.5, (roofRearZ + pillarRearZ) * 0.5);
    rearGlass.rotation.x = Math.atan2(roofRearZ - pillarRearZ, roofY - beltY);
    rearGlass.rotation.y = Math.PI;
    group.add(windshield, rearGlass);
  }

  // Model-specific bespoke hero details
  if (kind === 'car') {
    const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.045, 0.14), paintMat);
    spoiler.position.set(0, roofY - 0.015, roofRearZ - 0.04);
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.22, 0.06), darkMat);
    grille.position.set(0, 0.64, frontBumperZ + 0.04);
    group.add(spoiler, grille);
  } else if (kind === 'car_sedan') {
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.24, 0.06), chromeMat);
    grille.position.set(0, 0.68, frontBumperZ + 0.04);
    const bootLip = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.05, 0.14), paintMat);
    bootLip.position.set(0, 0.96, -2.06);
    group.add(grille, bootLip);
  } else if (kind === 'car_ambassador') {
    const roundGrille = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.08, 12), chromeMat);
    roundGrille.rotation.x = Math.PI / 2;
    roundGrille.position.set(0, 0.72, frontBumperZ + 0.04);
    // Iconic chrome round bezels around headlights
    for (const sx of [-lampX, lampX]) {
      const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.022, 6, 12), chromeMat);
      bezel.position.set(sx, lampY + 0.06, frontBumperZ + 0.04);
      group.add(bezel);
    }
    group.add(roundGrille);
  } else if (kind === 'car_crossover') {
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.08, 1.72), darkMat);
    roof.position.set(0, 1.66, -0.34);
    const skidF = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.14, 0.14), chromeMat);
    skidF.position.set(0, 0.38, frontBumperZ + 0.04);
    for (const rx of [-0.66, 0.66]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 1.56), chromeMat);
      rail.position.set(rx, 1.72, -0.36);
      group.add(rail);
    }
    group.add(roof, skidF);
  } else if (kind === 'car_mpv') {
    for (const rx of [-0.7, 0.7]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.08, 2.2), chromeMat);
      rail.position.set(rx, 1.84, -0.58);
      group.add(rail);
    }
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.32, 0.06), chromeMat);
    grille.position.set(0, 0.84, frontBumperZ + 0.04);
    group.add(grille);
  } else if (kind === 'car_suv') {
    const bullBar = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.34, 0.16), chromeMat);
    bullBar.position.set(0, 0.64, frontBumperZ + 0.12);
    const spareTire = makeWheel(0.38, 0.22, 0x181a1d, rimCol);
    spareTire.rotation.y = Math.PI / 2;
    spareTire.position.set(0, 1.06, rearBumperZ - 0.14);
    for (const rx of [-0.72, 0.72]) {
      const board = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 1.92), darkMat);
      board.position.set(rx + (rx > 0 ? 0.26 : -0.26), 0.44, 0);
      group.add(board);
    }
    group.add(bullBar, spareTire);
  } else if (kind === 'car_jeep') {
    // Open-top roll cage, upright windshield frame, tailgate spare & jerrycan
    const wsFrame = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.56, 0.07), paintMat);
    wsFrame.position.set(0, 1.34, 0.72);
    wsFrame.rotation.x = -0.18;
    const wsGlass = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.44, 0.08), glassMat);
    wsGlass.position.set(0, 1.34, 0.72);
    wsGlass.rotation.x = -0.18;
    for (const rx of [-0.72, 0.72]) {
      const barTop = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 2.34, 8), darkMat);
      barTop.rotation.x = Math.PI / 2;
      barTop.position.set(rx, 1.66, -0.48);
      const postRear = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.74, 8), darkMat);
      postRear.position.set(rx, 1.32, -1.62);
      group.add(barTop, postRear);
    }
    const crossBar = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 1.46, 8), darkMat);
    crossBar.rotation.z = Math.PI / 2;
    crossBar.position.set(0, 1.66, -0.35);
    const grilleSlots = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.34, 0.07), darkMat);
    grilleSlots.position.set(0, 0.86, frontBumperZ + 0.02);
    const spareTire = makeWheel(0.37, 0.22, 0x181a1d, 0x3b4045);
    spareTire.rotation.y = Math.PI / 2;
    spareTire.position.set(0.18, 0.96, rearBumperZ - 0.14);
    const jerry = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.38, 0.16), new THREE.MeshStandardMaterial({ color: 0xb83529, roughness: 0.55 }));
    jerry.position.set(-0.46, 0.92, rearBumperZ - 0.12);
    group.add(wsFrame, wsGlass, crossBar, grilleSlots, spareTire, jerry);
  } else if (kind === 'car_pickup') {
    // Open rear cargo bed with Assam tea crates & chrome sports bar
    const bedDeck = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.1, 1.88), darkMat);
    bedDeck.position.set(0, 1.12, -1.42);
    const sportsBar = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.048, 8, 16, Math.PI), chromeMat);
    sportsBar.position.set(0, 1.14, -0.48);
    const teaCrateMat = new THREE.MeshStandardMaterial({ color: 0xa47442, roughness: 0.86 });
    const crate1 = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.44, 0.68), teaCrateMat);
    crate1.position.set(-0.34, 1.38, -1.16);
    const crate2 = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.38, 0.62), teaCrateMat);
    crate2.position.set(0.36, 1.35, -1.58);
    group.add(bedDeck, sportsBar, crate1, crate2);
  } else if (kind === 'car_ev') {
    const cyanBar = makeLampMat(0x6ef4ff);
    headlights.push(cyanBar);
    const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.06, 0.07), cyanBar);
    ledStrip.position.set(0, 0.84, frontBumperZ + 0.04);
    const contrastRoof = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.08, 1.54), darkMat);
    contrastRoof.position.set(0, 1.62, -0.34);
    group.add(ledStrip, contrastRoof);
  } else if (kind === 'car_coupe') {
    const splitter = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.08, 0.32), darkMat);
    splitter.position.set(0, 0.28, frontBumperZ + 0.06);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.06, 0.3), darkMat);
    wing.position.set(0, 1.18, -2.04);
    for (const sx of [-0.52, 0.52]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.28, 0.16), darkMat);
      strut.position.set(sx, 1.02, -2.0);
      const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.24, 10), chromeMat);
      exhaust.rotation.x = Math.PI / 2;
      exhaust.position.set(sx, 0.34, rearBumperZ - 0.08);
      group.add(strut, exhaust);
    }
    group.add(splitter, wing);
  }

  let riderGroup: THREE.Group | undefined;
  if (withDriver) {
    riderGroup = makeSeatedDriver(0x2f4858, kind === 'car_jeep', undefined, 0.8);
    riderGroup.position.set(-0.36, dashY - 0.24, dashZ - 0.54);
    group.add(riderGroup);
  }

  // Hinged doors & trunk lid for smooth enter/exit and garage animations
  const doorLen = 1.08;
  const doorH = 0.62;
  const doorY = Math.max(0.72, dashY - 0.14);
  const doorZ = dashZ - 0.12;
  const doorX = bumpW * 0.5 + 0.025;

  const leftDoorPivot = new THREE.Group();
  leftDoorPivot.position.set(doorX, doorY, doorZ);
  const lPanel = new THREE.Mesh(new THREE.BoxGeometry(0.055, doorH, doorLen), paintMat);
  lPanel.position.set(0, 0, -doorLen * 0.5);
  const lHandle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.045, 0.18), chromeMat);
  lHandle.position.set(0.035, 0.14, -doorLen * 0.78);
  leftDoorPivot.add(lPanel, lHandle);
  group.add(leftDoorPivot);

  const rightDoorPivot = new THREE.Group();
  rightDoorPivot.position.set(-doorX, doorY, doorZ);
  const rPanel = new THREE.Mesh(new THREE.BoxGeometry(0.055, doorH, doorLen), paintMat);
  rPanel.position.set(0, 0, -doorLen * 0.5);
  const rHandle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.045, 0.18), chromeMat);
  rHandle.position.set(-0.035, 0.14, -doorLen * 0.78);
  rightDoorPivot.add(rPanel, rHandle);
  group.add(rightDoorPivot);

  const trunkPivot = new THREE.Group();
  trunkPivot.position.set(0, Math.max(0.92, dashY + 0.08), rearBumperZ + 0.62);
  const trunkLid = new THREE.Mesh(new THREE.BoxGeometry(bumpW * 0.78, 0.08, 0.64), paintMat);
  trunkLid.position.set(0, 0.02, -0.32);
  const trunkTrim = new THREE.Mesh(new THREE.BoxGeometry(bumpW * 0.62, 0.04, 0.04), chromeMat);
  trunkTrim.position.set(0, 0.05, -0.62);
  trunkPivot.add(trunkLid, trunkTrim);
  group.add(trunkPivot);

  addLights(lampX, lampY, frontBumperZ + 0.04, rearBumperZ - 0.04);
  addContactShadow(group, atlas, bumpW + 0.32, frontBumperZ - rearBumperZ + 0.5);
  return {
    group,
    wheels,
    frontSteerPivots,
    wheelMounts,
    wheelRestY,
    headlights,
    brakeLights,
    leftBlinkers,
    rightBlinkers,
    riderGroup,
    steerWheel: steerGroup,
    wipers,
    leftDoorPivot,
    rightDoorPivot,
    trunkPivot,
  };
}

/** Calm Guwahati street cow with gentle head/tail sway */
export function buildCow(atlas: TextureAtlas, seated = true): THREE.Group {
  const g = new THREE.Group();
  const hideMat = new THREE.MeshStandardMaterial({ color: seated ? 0xe8dfd1 : 0xd0baa0, roughness: 0.9 });
  const humpMat = new THREE.MeshStandardMaterial({ color: 0xb79f83, roughness: 0.9 });
  const hornMat = new THREE.MeshStandardMaterial({ color: 0x3b332a, roughness: 0.55 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.78, 1.75), hideMat);
  body.position.y = seated ? 0.42 : 0.92;
  body.castShadow = true;
  const hump = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), humpMat);
  hump.position.set(0, seated ? 0.88 : 1.38, 0.42);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 0.56), hideMat);
  head.position.set(0, seated ? 0.78 : 1.18, 1.05);
  head.castShadow = true;
  const hornL = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.28, 6), hornMat);
  hornL.position.set(-0.18, seated ? 1.08 : 1.48, 0.96);
  hornL.rotation.z = 0.4;
  const hornR = hornL.clone();
  hornR.position.x = 0.18;
  hornR.rotation.z = -0.4;
  g.add(body, hump, head, hornL, hornR);
  if (!seated) {
    for (const [lx, lz] of [[-0.28, 0.62], [0.28, 0.62], [-0.28, -0.62], [0.28, -0.62]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.65, 0.18), hideMat);
      leg.position.set(lx, 0.32, lz);
      g.add(leg);
    }
  }
  addContactShadow(g, atlas, 1.5, 2.3);
  return g;
}

/** Cheeky temple monkey (Kamakhya / Umananda) */
export function buildMonkey(): THREE.Group {
  const g = new THREE.Group();
  const fur = new THREE.MeshStandardMaterial({ color: 0x9b6e44, roughness: 0.92 });
  const face = new THREE.MeshStandardMaterial({ color: 0xd9a882, roughness: 0.82 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.44, 0.28), fur);
  body.position.y = 0.32;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), fur);
  head.position.set(0, 0.62, 0.08);
  const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.14), face);
  muzzle.position.set(0, 0.58, 0.2);
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.025, 0.56, 6), fur);
  tail.position.set(0, 0.45, -0.26);
  tail.rotation.x = -0.5;
  g.add(body, head, muzzle, tail);
  return g;
}

/** Realistic branching Guwahati rain tree with flared root trunk, angled limbs & layered canopy */
export function buildTreeGroup(variant: 0 | 1 | 2 = 0): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4d3a2c, roughness: 0.95 });
  const paletteDark = [0x214a29, 0x28542f, 0x1b3e24];
  const paletteMid = [0x2f6333, 0x3b723b, 0x2a5630];
  const paletteLight = [0x447c3e, 0x518b42, 0x396e38];
  const fDark = new THREE.MeshStandardMaterial({ color: paletteDark[variant], roughness: 0.88 });
  const fMid = new THREE.MeshStandardMaterial({ color: paletteMid[variant], roughness: 0.84 });
  const fLight = new THREE.MeshStandardMaterial({ color: paletteLight[variant], roughness: 0.82 });

  const h = 4.2 + variant * 0.95;
  // Flared root trunk curving softly upward
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.44, h, 8), trunkMat);
  trunk.position.y = h / 2;
  trunk.castShadow = true;
  g.add(trunk);

  // 4 organic spreading main branches supporting layered umbrella leaf clusters
  const branchAngles = [0.2, 1.75, 3.2, 4.85];
  const crownGeo = new THREE.DodecahedronGeometry(1.55, 1);
  for (let i = 0; i < branchAngles.length; i++) {
    const ang = branchAngles[i] + variant * 0.35;
    const reach = 1.9 + (i % 2) * 0.45;
    const bLen = 2.6 + (i % 2) * 0.5;
    const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.16, bLen, 6), trunkMat);
    const bx = Math.cos(ang) * (reach * 0.45);
    const bz = Math.sin(ang) * (reach * 0.45);
    limb.position.set(bx, h - 0.15 + bLen * 0.25, bz);
    limb.rotation.z = -Math.cos(ang) * 0.62;
    limb.rotation.x = Math.sin(ang) * 0.62;
    g.add(limb);

    const cx = Math.cos(ang) * reach;
    const cz = Math.sin(ang) * reach;
    const cy = h + 0.95 + (i % 2) * 0.45;
    const mat = i % 3 === 0 ? fDark : i % 3 === 1 ? fMid : fLight;
    const tuft = new THREE.Mesh(crownGeo, mat);
    tuft.scale.set(1.25, 0.55, 1.15);
    tuft.position.set(cx, cy, cz);
    tuft.castShadow = true;
    g.add(tuft);
  }

  // Central high canopy crown layers (flat-topped rain tree silhouette)
  const topA = new THREE.Mesh(crownGeo, fMid);
  topA.scale.set(1.7, 0.62, 1.65);
  topA.position.set(0, h + 1.9, 0);
  topA.castShadow = true;
  const topB = new THREE.Mesh(crownGeo, fLight);
  topB.scale.set(1.15, 0.5, 1.15);
  topB.position.set(0.35, h + 2.45, -0.2);
  g.add(topA, topB);
  return g;
}

/** Friendly Guwahati indie street dog (curled sleeping or trotting) */
export function buildStrayDog(sleeping = true): THREE.Group {
  const g = new THREE.Group();
  const coatColors = [0xb68a5c, 0x7c5a3c, 0xcab18e, 0x4b4238];
  const fur = new THREE.MeshStandardMaterial({
    color: coatColors[Math.floor(Math.random() * coatColors.length)],
    roughness: 0.92,
  });
  const nose = new THREE.MeshStandardMaterial({ color: 0x1a1715, roughness: 0.6 });

  if (sleeping) {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.24, 0.48), fur);
    body.position.y = 0.12;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.2, 0.22), fur);
    head.position.set(0.28, 0.18, 0.14);
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.12), nose);
    snout.position.set(0.42, 0.15, 0.14);
    g.add(body, head, snout);
    return g;
  }

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.3, 0.78), fur);
  body.position.y = 0.42;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.26), fur);
  head.position.set(0, 0.6, 0.4);
  const earGeo = new THREE.ConeGeometry(0.055, 0.12, 4);
  const earL = new THREE.Mesh(earGeo, fur);
  earL.position.set(-0.08, 0.74, 0.36);
  const earR = earL.clone();
  earR.position.x = 0.08;
  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.1, 0.15), nose);
  snout.position.set(0, 0.56, 0.56);
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.34, 5), fur);
  tail.position.set(0, 0.56, -0.46);
  tail.rotation.x = 0.75;
  const legGeo = new THREE.BoxGeometry(0.08, 0.32, 0.08);
  [
    [-0.12, -0.26],
    [0.12, -0.26],
    [-0.12, 0.26],
    [0.12, 0.26],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(legGeo, fur);
    leg.position.set(lx, 0.16, lz);
    g.add(leg);
  });
  g.add(body, head, earL, earR, snout, tail);
  return g;
}

/** Classic Pan Bazaar / Dighalipukhuri pedal cycle-rickshaw with hood & puller */
export function buildCycleRickshaw(atlas: TextureAtlas): THREE.Group {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0x263238, roughness: 0.55, metalness: 0.5 });
  const hoodMat = new THREE.MeshStandardMaterial({ color: 0x9b2d30, roughness: 0.8 });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x2f6b56, roughness: 0.78 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xbfc6cc, metalness: 0.7, roughness: 0.35 });

  // Wheels
  const wheelGeo = new THREE.TorusGeometry(0.36, 0.04, 6, 14);
  const frontW = new THREE.Mesh(wheelGeo, metal);
  frontW.rotation.y = Math.PI / 2;
  frontW.position.set(0, 0.36, 0.96);
  const rearL = frontW.clone();
  rearL.position.set(-0.62, 0.36, -0.45);
  const rearR = frontW.clone();
  rearR.position.set(0.62, 0.36, -0.45);
  const hubL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.32, 8), rimMat);
  hubL.rotation.z = Math.PI / 2;
  hubL.position.set(0, 0.36, -0.45);

  // Rear passenger carriage & folding canopy
  const floor = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.12, 1.05), metal);
  floor.position.set(0, 0.5, -0.35);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.18, 0.52), seatMat);
  seat.position.set(0, 0.65, -0.58);
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.68, 0.14), seatMat);
  back.position.set(0, 0.96, -0.82);
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.58, 0.92), hoodMat);
  canopy.position.set(0, 1.48, -0.52);

  // Puller frame + handlebars
  const frameBar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 1.3), metal);
  frameBar.position.set(0, 0.58, 0.38);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.64, 6), rimMat);
  handle.rotation.z = Math.PI / 2;
  handle.position.set(0, 1.08, 0.88);
  const fork = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.72, 0.08), metal);
  fork.position.set(0, 0.74, 0.92);

  // Puller rider silhouette
  const puller = buildCharacterRig({ shirt: 0x3b6e8c, pants: 0x263238, gamosa: true }, atlas);
  puller.group.position.set(0, 0.36, 0.44);
  puller.group.scale.setScalar(0.88);

  g.add(frontW, rearL, rearR, hubL, floor, seat, back, canopy, frameBar, handle, fork, puller.group);
  return g;
}

/** Procedural bilingual Assamese + English commercial shop signboard texture */
export function createShopSignTexture(title: string, subtitle: string, bgHex = '#233038', fgHex = '#f5d98a'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = fgHex;
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 496, 112);
    ctx.fillStyle = fgHex;
    ctx.font = 'bold 42px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, 256, 62);
    ctx.fillStyle = '#f8f2e4';
    ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(subtitle, 256, 100);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
