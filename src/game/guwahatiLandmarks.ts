/**
 * Real-world Pan Bazar Guwahati Cafes, Bakeries, Heritage Buildings & Civic Landmarks
 * anchored to their real GPS coordinates via projection.ts, offset cleanly off road asphalt
 * and out of water polygons. Each site features distinctive architectural styling matching
 * real Guwahati landmarks plus interactive [E] inspection cards or cafe stops.
 */
import * as THREE from 'three';
import { PanBazarRoadGraph } from './panBazarGraph';
import { projectGpsToWorld } from './projection';

export type LandmarkCategory = 'heritage' | 'cafe' | 'park' | 'tea_estate';

export interface GuwahatiLandmarkSpot {
  id: string;
  name: string;
  category: LandmarkCategory;
  year: string;
  subtitle: string;
  description: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  radius: number;
  cafeDrink?: string;
}

export interface GuwahatiLandmarksSystem {
  group: THREE.Group;
  spots: GuwahatiLandmarkSpot[];
  update: (simTime: number) => void;
  dispose: () => void;
}

function makeLandmarkSignTex(title: string, sub: string, bg: string, border: string, fg = '#fff7e6'): THREE.CanvasTexture | null {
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
  ctx.font = 'bold 32px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, 56);
  ctx.fillStyle = '#fde68a';
  ctx.font = '600 20px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(sub, 256, 94);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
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
    if (x < sp.minX - 36 || x > sp.maxX + 36 || z < sp.minZ - 36 || z > sp.maxZ + 36) continue;
    const pts = sp.trimmedPoints.length >= 2 ? sp.trimmedPoints : sp.points;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2));
      const c = Math.hypot(x - (a.x + dx * t), z - (a.z + dz * t)) - (a.w + (b.w - a.w) * t) * 0.5;
      if (c < minC) minC = c;
    }
  }
  return minC;
}

function placeSafelyOffRoad(
  graph: PanBazarRoadGraph,
  tx: number,
  tz: number,
  padM: number,
  used: Array<{ x: number; z: number }>,
): { x: number; y: number; z: number; yaw: number } {
  let bestScore = Infinity;
  let rx = tx;
  let rz = tz;
  let yaw = 0;
  for (let r = 0; r <= 75; r += 8) {
    const steps = r === 0 ? 1 : 12;
    for (let k = 0; k < steps; k++) {
      const ang = (k / steps) * Math.PI * 2;
      const cx = tx + Math.cos(ang) * r;
      const cz = tz + Math.sin(ang) * r;
      if (pointInWater(graph, cx, cz)) continue;
      if (used.some((u) => Math.hypot(u.x - cx, u.z - cz) < 28)) continue;
      const cl = minRoadClearance(graph, cx, cz);
      if (cl < padM) continue;
      if (r < bestScore) {
        bestScore = r;
        rx = cx;
        rz = cz;
        yaw = Math.atan2(tx - cx, tz - cz);
      }
    }
    if (bestScore < Infinity) break;
  }
  used.push({ x: rx, z: rz });
  return { x: rx, y: 0.04, z: rz, yaw };
}

interface LandmarkDef {
  id: string;
  name: string;
  category: LandmarkCategory;
  year: string;
  subtitle: string;
  description: string;
  lat: number;
  lon: number;
  style:
    | 'river_heritage'
    | 'planetarium'
    | 'high_court'
    | 'museum'
    | 'library'
    | 'ambari'
    | 'nehru_park'
    | 'bakery_heritage'
    | 'cafe_starbucks'
    | 'cafe_book'
    | 'cafe_modern'
    | 'bakery_repose'
    | 'cafe_deck';
  cafeDrink?: string;
}

const LANDMARK_DEFS: LandmarkDef[] = [
  {
    id: 'lm_river_heritage',
    name: 'Brahmaputra River Heritage Centre',
    category: 'heritage',
    year: 'c. 1850 · Restored 2021',
    subtitle: 'Old DC Bungalow · Barphukanar Tila',
    description: 'Perched on Barphukanar Tila overlooking the Brahmaputra, this Scottish-style timber colonial bungalow was built for the Deputy Commissioner in 1850 and restored into a museum, art garden, and riverfront deck.',
    lat: 26.1882, lon: 91.7456, style: 'river_heritage',
  },
  {
    id: 'lm_planetarium',
    name: 'Guwahati Planetarium',
    category: 'heritage',
    year: 'Est. 1994',
    subtitle: 'Iconic Astronomy Dome · M.G. Road',
    description: 'A standout hemispherical dome resting on sloping concrete walls along M.G. Road near Dighalipukhuri, hosting sky-watching sessions and astronomical dome shows for Northeast India.',
    lat: 26.19148, lon: 91.75198, style: 'planetarium',
  },
  {
    id: 'lm_high_court',
    name: 'Gauhati High Court',
    category: 'heritage',
    year: 'Est. 1948',
    subtitle: 'Principal Judicial Seat · Riverfront',
    description: 'Grand off-white and sandstone institutional complex featuring pillared porticos, courtrooms, and the historic bar library serving multiple Northeastern states.',
    lat: 26.19139, lon: 91.75139, style: 'high_court',
  },
  {
    id: 'lm_assam_museum',
    name: 'Assam State Museum',
    category: 'heritage',
    year: 'Est. 1940',
    subtitle: 'G.N.B. Road · South Dighalipukhuri',
    description: 'Cream-and-ochre colonial multipurpose museum housing ancient 7th–12th century sculptures, Ahom royal relics, traditional Assamese textiles, and tribal heritage galleries.',
    lat: 26.18533, lon: 91.75190, style: 'museum',
  },
  {
    id: 'lm_district_library',
    name: 'District Library Guwahati',
    category: 'heritage',
    year: 'Ambari Cultural Hub',
    subtitle: 'G.N.B. Road · Near Dighalipukhuri',
    description: 'A beloved civic reading hall and auditorium beside Assam State Museum hosting literary festivals, Assam drama, and academic archives.',
    lat: 26.18522, lon: 91.75206, style: 'library',
  },
  {
    id: 'lm_ambari_site',
    name: 'Ambari Archaeological Site',
    category: 'heritage',
    year: '2nd c. BCE – 17th c. CE',
    subtitle: 'ASI Excavated Heritage Ruins',
    description: 'Multi-layered red-brick structural remains and sculptures discovered in 1969, revealing ancient Pragjyotishpura-Kamarupa trade and temple craftsmanship.',
    lat: 26.1856, lon: 91.7558, style: 'ambari',
  },
  {
    id: 'lm_nehru_park',
    name: 'Nehru Park',
    category: 'park',
    year: 'Pan Bazar Core',
    subtitle: 'Folk-Dance Sculptures & Green Lawn',
    description: 'Lush public park near Cotton University celebrated for its life-sized concrete sculptures depicting Bihu, Ojapali, Jhumair, and classic dance traditions of Assam.',
    lat: 26.18861, lon: 91.74730, style: 'nehru_park',
  },
  {
    id: 'lm_shaikh_brothers',
    name: 'Shaikh Brothers Bakery',
    category: 'cafe',
    year: 'Est. 1885',
    subtitle: 'Oldest Heritage Bakery · H.B. Road',
    description: 'Guwahati’s iconic 1885 colonial-era bakery on Hem Baruah Road, famous for cheese straws, fresh loaves, butter biscuits, and nostalgic green-and-cream wooden storefront.',
    lat: 26.1887, lon: 91.7435, style: 'bakery_heritage', cafeDrink: 'Warm Cheese Straws & Milk Tea',
  },
  {
    id: 'lm_starbucks_heritage',
    name: 'Starbucks Riverfront Heritage',
    category: 'cafe',
    year: 'M.G. Road',
    subtitle: 'Brahmaputra Heritage Complex Cafe',
    description: 'Restored British-era verandah cafe overlooking the mighty Brahmaputra, pairing sloping colonial roofs and tall glass windows with riverfront terrace seating.',
    lat: 26.1865, lon: 91.7450, style: 'cafe_starbucks', cafeDrink: 'Assam Single-Origin Pour-Over',
  },
  {
    id: 'lm_bibliophilia',
    name: 'The Bibliophilia Café',
    category: 'cafe',
    year: 'Pan Bazar Book Lane',
    subtitle: 'Indie Book-Cafe near Cotton Univ',
    description: 'Cozy wooden-shelved book cafe glowing with warm amber lamps—a favorite hangout for Cotton University students, readers, and poets.',
    lat: 26.1842, lon: 91.7460, style: 'cafe_book', cafeDrink: 'Spiced Cold Brew & Classic Novel',
  },
  {
    id: 'lm_aprilea',
    name: 'Aprilea Cafe',
    category: 'cafe',
    year: 'Haren Barua Road',
    subtitle: 'Alfresco Modern Urban Cafe',
    description: 'Contemporary white-and-sage neighborhood cafe with potted greenery, glass facade, and relaxed semi-outdoor seating.',
    lat: 26.1850, lon: 91.7480, style: 'cafe_modern', cafeDrink: 'Iced Caramel Latte',
  },
  {
    id: 'lm_zakh',
    name: 'Zakh Cafe',
    category: 'cafe',
    year: 'G.N.B. Road',
    subtitle: 'Trendy Youth Hangout',
    description: 'Compact street-facing cafe illuminated with warm string lights, lively music, and quick artisan snacks along G.N.B. Road.',
    lat: 26.1858, lon: 91.7470, style: 'cafe_modern', cafeDrink: 'Hazelnut Cappuccino',
  },
  {
    id: 'lm_repose_bakery',
    name: 'Repose Bakery',
    category: 'cafe',
    year: 'M.C. Road · Ambari',
    subtitle: 'Beloved Local Pastry Shop',
    description: 'Classic Guwahati bakery known for fresh cream pastries, savory puffs, and warm evening bread.',
    lat: 26.1848, lon: 91.7495, style: 'bakery_repose', cafeDrink: 'Fresh Cream Puff & Espresso',
  },
  {
    id: 'lm_deck_cafe',
    name: 'The Deck & Salt Cafe',
    category: 'cafe',
    year: 'South Pan Bazar Edge',
    subtitle: 'Open-Air Timber Terrace Bistro',
    description: 'Relaxed elevated wood-deck cafe lit with warm hanging Edison bulbs and shaded umbrellas.',
    lat: 26.1815, lon: 91.7505, style: 'cafe_deck', cafeDrink: 'Lemon Ginger Iced Tea',
  },
];

export function createGuwahatiLandmarks(graph: PanBazarRoadGraph): GuwahatiLandmarksSystem {
  const group = new THREE.Group();
  group.name = 'guwahati_real_landmarks_and_cafes';
  const textures: THREE.Texture[] = [];
  const halos: THREE.Mesh[] = [];
  const spots: GuwahatiLandmarkSpot[] = [];
  const usedCoords: Array<{ x: number; z: number }> = [];

  const creamMat = new THREE.MeshStandardMaterial({ color: 0xf4ecd8, roughness: 0.8 });
  const ochreMat = new THREE.MeshStandardMaterial({ color: 0xd9b37c, roughness: 0.82 });
  const roofRed = new THREE.MeshStandardMaterial({ color: 0x9b2c2c, roughness: 0.72, metalness: 0.12 });
  const roofTeal = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.6, metalness: 0.18 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.88 });
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0xcbd2d9, roughness: 0.78 });
  const brickMat = new THREE.MeshStandardMaterial({ color: 0xa24432, roughness: 0.9 });
  const glassWarm = new THREE.MeshBasicMaterial({ color: 0xffdf9a });
  const greenTrim = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.7 });
  const sageMat = new THREE.MeshStandardMaterial({ color: 0x6b9080, roughness: 0.76 });
  const grassMat = new THREE.MeshStandardMaterial({ color: 0x3b7a3e, roughness: 0.96 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85 });

  for (const def of LANDMARK_DEFS) {
    const raw = projectGpsToWorld(def.lat, def.lon);
    const pad = def.category === 'cafe' ? 6.8 : 9.0;
    const placed = placeSafelyOffRoad(graph, raw.x, raw.z, pad, usedCoords);

    const g = new THREE.Group();
    g.position.set(placed.x, placed.y, placed.z);
    g.rotation.y = placed.yaw;

    // Ground discovery ring (color-coded by category)
    const ringHex = def.category === 'cafe' ? 0xf472b6 : def.category === 'park' ? 0x4ade80 : 0xfbbf24;
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(4.6, 5.5, 24),
      new THREE.MeshBasicMaterial({ color: ringHex, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false }),
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.08;
    g.add(halo);
    halos.push(halo);

    let signY = 5.6;
    if (def.style === 'planetarium') {
      // Iconic hemispherical concrete sky dome over sloping walls
      const base = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 8.6, 4.4, 20), concreteMat);
      base.position.y = 2.2;
      g.add(base);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(6.8, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.55), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45, metalness: 0.15 }));
      dome.position.y = 4.2;
      g.add(dome);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(6.9, 0.25, 8, 28), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 4.35;
      g.add(ring);
      signY = 12.2;
    } else if (def.style === 'river_heritage') {
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(14.5, 1.1, 10.5), woodMat);
      plinth.position.y = 0.55;
      g.add(plinth);
      const body = new THREE.Mesh(new THREE.BoxGeometry(12.2, 4.2, 8.2), creamMat);
      body.position.y = 3.2;
      wallsWithWindows(body, woodMat, glassWarm);
      g.add(body);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(11.4, 3.2, 4), roofTeal);
      roof.rotation.y = Math.PI / 4;
      roof.scale.set(1.18, 1, 0.85);
      roof.position.y = 6.9;
      g.add(roof);
      signY = 9.4;
    } else if (def.style === 'high_court') {
      const main = new THREE.Mesh(new THREE.BoxGeometry(18, 9.2, 11), creamMat);
      main.position.y = 4.6;
      g.add(main);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(18.4, 0.8, 11.4), ochreMat);
      trim.position.y = 9.2;
      g.add(trim);
      for (const px of [-6.0, -3.0, 0, 3.0, 6.0]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 8.4, 8), creamMat);
        col.position.set(px, 4.2, 5.9);
        g.add(col);
      }
      const ped = new THREE.Mesh(new THREE.ConeGeometry(5.6, 2.2, 3), ochreMat);
      ped.position.set(0, 10.4, 4.8);
      ped.scale.set(1.4, 1, 0.45);
      g.add(ped);
      signY = 12.2;
    } else if (def.style === 'museum' || def.style === 'library') {
      const baseColor = def.style === 'museum' ? ochreMat : brickMat;
      const body = new THREE.Mesh(new THREE.BoxGeometry(15.5, 6.6, 10.5), creamMat);
      body.position.y = 3.3;
      g.add(body);
      const hip = new THREE.Mesh(new THREE.ConeGeometry(12.2, 2.6, 4), baseColor);
      hip.rotation.y = Math.PI / 4;
      hip.scale.set(1.18, 1, 0.82);
      hip.position.y = 7.9;
      g.add(hip);
      for (const px of [-5.2, -2.6, 0, 2.6, 5.2]) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.55, 6.2, 0.55), baseColor);
        p.position.set(px, 3.1, 5.4);
        g.add(p);
      }
      signY = 9.8;
    } else if (def.style === 'ambari') {
      // Open-air excavated red-brick ruins
      const pit = new THREE.Mesh(new THREE.BoxGeometry(15, 0.3, 12), new THREE.MeshStandardMaterial({ color: 0x6b5847, roughness: 0.96 }));
      pit.position.y = 0.15;
      g.add(pit);
      for (const [rx, rz, rw, rh, rd] of [
        [-4, -2.5, 3.6, 1.4, 2.2],
        [2.5, -1.8, 4.2, 1.9, 1.8],
        [-1.2, 2.4, 5.2, 1.1, 2.0],
        [4.8, 2.2, 2.6, 1.6, 2.6],
      ] as const) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(rw, rh, rd), brickMat);
        wall.position.set(rx, 0.3 + rh * 0.5, rz);
        g.add(wall);
      }
      signY = 4.6;
    } else if (def.style === 'nehru_park') {
      const lawn = new THREE.Mesh(new THREE.BoxGeometry(18, 0.16, 14), grassMat);
      lawn.position.y = 0.08;
      g.add(lawn);
      // Terracotta folk-dance sculptures on stone plinths
      for (const [sx, sz, h] of [[-4.2, -2.5, 2.4], [0, -1.8, 2.9], [4.2, -2.2, 2.3], [-2.0, 2.8, 2.1]] as const) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.7, 1.6), stoneMat);
        p.position.set(sx, 0.43, sz);
        g.add(p);
        const fig = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.46, h, 8), new THREE.MeshStandardMaterial({ color: 0xd97742, roughness: 0.78 }));
        fig.position.set(sx, 0.78 + h * 0.5, sz);
        g.add(fig);
      }
      for (const [tx, tz] of [[-7.2, -4.5], [7.2, -4.5], [-7.2, 4.5], [7.2, 4.5]] as const) {
        const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 3.6, 6), woodMat);
        tr.position.set(tx, 1.8, tz);
        g.add(tr);
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(2.2, 8, 6), grassMat);
        leaf.position.set(tx, 4.4, tz);
        g.add(leaf);
      }
      signY = 6.2;
    } else {
      // Distinctive Boutique Cafes & Bakeries (1885 Heritage Bakery, Starbucks Heritage, Book Cafe, Alfresco, Deck)
      const isHeritage = def.style === 'bakery_heritage' || def.style === 'cafe_starbucks';
      const isBook = def.style === 'cafe_book';
      const isRepose = def.style === 'bakery_repose';
      const isDeck = def.style === 'cafe_deck';
      const wallM = isHeritage ? creamMat : isBook ? woodMat : isRepose ? creamMat : sageMat;
      const roofM = def.style === 'bakery_heritage' ? greenTrim : def.style === 'cafe_starbucks' ? roofTeal : isRepose ? roofRed : woodMat;

      const body = new THREE.Mesh(new THREE.BoxGeometry(9.2, 4.2, 7.0), wallM);
      body.position.y = 2.1;
      g.add(body);
      const awning = new THREE.Mesh(new THREE.BoxGeometry(9.8, 0.36, 2.4), roofM);
      awning.position.set(0, 3.25, 4.3);
      awning.rotation.x = 0.22;
      g.add(awning);
      const win = new THREE.Mesh(new THREE.BoxGeometry(6.8, 2.0, 0.14), glassWarm);
      win.position.set(0, 1.65, 3.55);
      g.add(win);
      if (isDeck) {
        const deck = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.28, 3.6), woodMat);
        deck.position.set(0, 0.14, 5.2);
        g.add(deck);
      }
      signY = 5.2;
    }

    // Readable overhead nameplate banner
    const bgHex = def.category === 'cafe' ? '#4a1d31' : def.category === 'park' ? '#143322' : '#1e293b';
    const borderHex = def.category === 'cafe' ? '#f472b6' : def.category === 'park' ? '#4ade80' : '#f59e0b';
    const tex = makeLandmarkSignTex(
      def.name.toUpperCase(),
      def.category === 'cafe' ? `CAFE · ${def.subtitle.toUpperCase()} · [E]` : `${def.year.toUpperCase()} · [E]`,
      bgHex,
      borderHex,
    );
    if (tex) {
      textures.push(tex);
      const sign = new THREE.Mesh(new THREE.BoxGeometry(7.6, 1.65, 0.2), new THREE.MeshBasicMaterial({ map: tex }));
      sign.position.set(0, signY, 0);
      g.add(sign);
    }

    group.add(g);
    spots.push({
      id: def.id,
      name: def.name,
      category: def.category,
      year: def.year,
      subtitle: def.subtitle,
      description: def.description,
      x: placed.x,
      y: placed.y,
      z: placed.z,
      yaw: placed.yaw,
      radius: 11.5,
      cafeDrink: def.cafeDrink,
    });
  }

  const update = (simTime: number) => {
    const p = 1 + Math.sin(simTime * 2.8) * 0.08;
    for (const h of halos) h.scale.setScalar(p);
  };

  const dispose = () => {
    textures.forEach((tx) => tx.dispose());
    group.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh) m.geometry?.dispose?.();
    });
  };

  return { group, spots, update, dispose };
}

function wallsWithWindows(body: THREE.Mesh, _wood: THREE.Material, win: THREE.Material): THREE.Object3D {
  const g = new THREE.Group();
  for (const wx of [-3.6, 0, 3.6]) {
    const pane = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.6, 0.14), win);
    pane.position.set(wx, 0.1, 4.15);
    g.add(pane);
  }
  body.add(g);
  return g;
}
