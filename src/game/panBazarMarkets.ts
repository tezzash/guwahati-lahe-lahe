/**
 * Bustling Pan Bazar, Fancy Bazar, Jaswanta Road Book Lane, Uzan Bazar,
 * M.C. Road, and Silpukhuri street markets, food carts (thelas), vendors,
 * iconic shops, sweet houses, bookshops, and restaurants.
 *
 * Uses strict off-road & out-of-water placement checks so zero stalls/carts
 * ever overlap asphalt lanes or elevated bridges, plus fast InstancedMesh
 * batching for dense visual richness at high FPS.
 */
import * as THREE from 'three';
import { PanBazarRoadGraph } from './panBazarGraph';
import { projectGpsToWorld } from './projection';
import { getRoadAndBridgeClearance } from './placementSafety';
import { isPointOnRailCorridor } from './guwahatiRailNetwork';

export type MarketSpotCategory = 'market' | 'food' | 'shop';

export interface PanBazarMarketSpot {
  id: string;
  name: string;
  category: MarketSpotCategory;
  year: string;
  subtitle: string;
  description: string;
  specialty: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  radius: number;
}

export interface PanBazarMarketsSystem {
  group: THREE.Group;
  spots: PanBazarMarketSpot[];
  stallCount: number;
  cartCount: number;
  vendorCount: number;
  buntingCount: number;
  update: (simTime: number) => void;
  dispose: () => void;
}

function hash2(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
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
    if (x < sp.minX - 28 || x > sp.maxX + 28 || z < sp.minZ - 28 || z > sp.maxZ + 28) continue;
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

function makeSignTex(
  title: string,
  sub: string,
  bg: string,
  border: string,
  fg = '#fff8eb',
): THREE.CanvasTexture | null {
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
  ctx.font = 'bold 31px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, 54);
  ctx.fillStyle = '#fde68a';
  ctx.font = '600 20px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(sub, 256, 94);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeStripedCanopyTex(c1: string, c2: string): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 === 0 ? c1 : c2;
    ctx.fillRect(i * 32, 0, 32, 128);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  ctx.fillRect(0, 108, 256, 20);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface HubDef {
  id: string;
  name: string;
  category: MarketSpotCategory;
  year: string;
  subtitle: string;
  description: string;
  specialty: string;
  anchor: { lat: number; lon: number } | { road: string; offsetFrac?: number; side?: 1 | -1 };
  style: 'bookshop' | 'sweet_house' | 'restaurant' | 'market_pavilion' | 'handloom' | 'music_shop' | 'street_food';
  signBg: string;
  signBorder: string;
  wallHex: number;
  awningHex: string;
}

const HUB_DEFS: HubDef[] = [
  // ── Jaswanta Road "Book Lane" ──
  {
    id: 'mk_book_land',
    name: 'Book Land',
    category: 'shop',
    year: 'Jaswanta Rd · Est. 1980s',
    subtitle: 'Iconic Book Lane Storefront',
    description: 'One of Guwahati’s oldest and best-stocked bookstores on Jaswanta Road, packed wall-to-wall with Assamese classics, fiction, children’s tales, and exam guides.',
    specialty: 'Assamese Fiction & Reference Titles',
    anchor: { road: 'Jaswanta Road', offsetFrac: 0.28, side: 1 },
    style: 'bookshop',
    signBg: '#1d3a5f',
    signBorder: '#facc15',
    wallHex: 0xe6dac5,
    awningHex: '#2563eb',
  },
  {
    id: 'mk_binimoy_books',
    name: 'Binimoy Book Shop',
    category: 'shop',
    year: 'Jaswanta Road · Book Lane',
    subtitle: 'Regional Literature & Student Hub',
    description: 'Right across from Book Land on Jaswanta Road, Binimoy buzzes daily with Cotton University students hunting for novels, regional literature, and rare journals.',
    specialty: 'Northeast Literature & Novels',
    anchor: { road: 'Jaswanta Road', offsetFrac: 0.58, side: -1 },
    style: 'bookshop',
    signBg: '#14532d',
    signBorder: '#fde68a',
    wallHex: 0xded8c8,
    awningHex: '#15803d',
  },
  {
    id: 'mk_books_den',
    name: 'Books Den',
    category: 'shop',
    year: 'Pan Bazar Book Lane',
    subtitle: 'Academic & General Bookstore',
    description: 'Overflowing wooden racks and bright yellow signboard make Books Den a beloved stop along the literary lane connecting Hem Baruah Road and Jaswanta Road.',
    specialty: 'Competitive Guides & Paperbacks',
    anchor: { road: 'Jaswanta Road', offsetFrac: 0.82, side: 1 },
    style: 'bookshop',
    signBg: '#7c2d12',
    signBorder: '#fbbf24',
    wallHex: 0xeae0cf,
    awningHex: '#ea580c',
  },
  {
    id: 'mk_modern_book_depot',
    name: 'Modern Book Depot',
    category: 'shop',
    year: 'Est. 1950s · H.B. Road',
    subtitle: 'Legendary Heritage Bookseller',
    description: 'Serving readers across the Northeast for over five decades on Hem Baruah Road, Modern Book Depot is synonymous with Guwahati’s literary soul.',
    specialty: 'Classic Hardcovers & Assam History',
    anchor: { road: 'Hem Baruah Road', offsetFrac: 0.35, side: 1 },
    style: 'bookshop',
    signBg: '#4c1d3d',
    signBorder: '#f5d07a',
    wallHex: 0xe8dfd0,
    awningHex: '#9d174d',
  },

  // ── Fancy Bazar & Lakhtokia Iconic Sweet Houses ──
  {
    id: 'mk_makhan_bhog',
    name: 'Makhan Bhog',
    category: 'food',
    year: 'Hem Baruah Rd · Lakhtokia',
    subtitle: 'Signature Mithai & Namkeen House',
    description: 'One of Guwahati’s most celebrated sweet shops on Hem Baruah Road, glowing with brass trays of Bengali rosogolla, kaju barfi, and crisp festive namkeens.',
    specialty: 'Warm Rasmalai, Kaju Katli & Singara',
    anchor: { road: 'Hem Baruah Road', offsetFrac: 0.14, side: -1 },
    style: 'sweet_house',
    signBg: '#7f1d1d',
    signBorder: '#fcd34d',
    wallHex: 0xf7e7ce,
    awningHex: '#dc2626',
  },
  {
    id: 'mk_sharma_sweets',
    name: 'Sharma Sweet House',
    category: 'food',
    year: 'H.B. Road · Fancy Bazar',
    subtitle: 'Decades-Old Local Favorite',
    description: 'A bustling neighborhood classic in the Fancy Bazar–Lakhtokia belt where shoppers queue for hot evening samosas, milk sweets, and masala chai.',
    specialty: 'Hot Samosa, Gulab Jamun & Malai Chai',
    anchor: { road: 'Hem Baruah Road', offsetFrac: 0.64, side: -1 },
    style: 'sweet_house',
    signBg: '#9a3412',
    signBorder: '#fde047',
    wallHex: 0xf4e3c1,
    awningHex: '#f59e0b',
  },
  {
    id: 'mk_laxmi_misthan',
    name: 'Laxmi Misthan Bhandar',
    category: 'food',
    year: 'Fancy Bazar Heritage',
    subtitle: 'Milk Sweets & Malpua Corner',
    description: 'A legendary little mithai shop tucked beside Fancy Bazar’s textile arcades, treasured across generations for rich kalakand, rasmalai, and festive malpua.',
    specialty: 'Fresh Kalakand & Syrup-Drenched Malpua',
    anchor: { lat: 26.1825, lon: 91.7414 },
    style: 'sweet_house',
    signBg: '#6b21a8',
    signBorder: '#fcd34d',
    wallHex: 0xf3e5d0,
    awningHex: '#d97706',
  },
  {
    id: 'mk_bharatiya_jalpan',
    name: 'Bharatiya Jalpan',
    category: 'food',
    year: 'Fancy Bazar Core',
    subtitle: 'Pure-Ghee Sweets & Chole Bhature',
    description: 'A household Guwahati breakfast and snack institution known for flaky pyaz kachori, steaming chole bhature, crisp jalebi, and tangy street chaat.',
    specialty: 'Chole Bhature, Pyaz Kachori & Jalebi',
    anchor: { lat: 26.1820, lon: 91.7405 },
    style: 'sweet_house',
    signBg: '#1e3a5f',
    signBorder: '#fb923c',
    wallHex: 0xf7ecd7,
    awningHex: '#ea580c',
  },
  {
    id: 'mk_rookman_sweets',
    name: 'Rookman Sweet House',
    category: 'food',
    year: 'H.B. Rd · Near Sani Mandir',
    subtitle: 'Vegetarian Snacks & Festive Mithai',
    description: 'Bright orange-and-gold storefront along H.B. Road serving crunchy chaat, pani puri, milk pedas, and gift boxes for Bihu and Diwali.',
    specialty: 'Dahi Puri & Assorted Milk Pedas',
    anchor: { road: 'Hem Baruah Road', offsetFrac: 0.86, side: 1 },
    style: 'sweet_house',
    signBg: '#881337',
    signBorder: '#fde68a',
    wallHex: 0xf5e8cf,
    awningHex: '#e11d48',
  },

  // ── Iconic Restaurants & Food Spots ──
  {
    id: 'mk_piccadily',
    name: 'Piccadily Restaurant',
    category: 'food',
    year: 'Pan Bazar Main Rd',
    subtitle: 'Classic Family Diner & Indo-Chinese',
    description: 'A nostalgic Pan Bazar landmark beloved by families and college alumni for timeless chowmein, chilli chicken, and comforting North Indian platters.',
    specialty: 'Classic Hakka Noodles & Butter Chicken',
    anchor: { road: 'Ananda Ram Baruah Road', offsetFrac: 0.42, side: 1 },
    style: 'restaurant',
    signBg: '#1c3d3b',
    signBorder: '#f0b848',
    wallHex: 0xe6ddd0,
    awningHex: '#0f766e',
  },
  {
    id: 'mk_ashoka',
    name: 'Ashoka Restaurant',
    category: 'food',
    year: 'Pan Bazar Core',
    subtitle: 'Multi-Cuisine Town Landmark',
    description: 'Right off Pan Bazar’s buzzing commercial lanes, Ashoka brings together sizzling tandoori plates, Chinese classics, and evening city banter.',
    specialty: 'Tandoori Platter & Crispy Chilli Baby Corn',
    anchor: { road: 'Ananda Ram Baruah Road', offsetFrac: 0.72, side: -1 },
    style: 'restaurant',
    signBg: '#3f2021',
    signBorder: '#e8b94c',
    wallHex: 0xddd4c6,
    awningHex: '#991b1b',
  },
  {
    id: 'mk_paradise',
    name: 'Paradise Restaurant',
    category: 'food',
    year: 'Silpukhuri · Iconic Assamese Thali',
    subtitle: 'Legendary Assamese Heritage Kitchen',
    description: 'Guwahati’s most famous destination for traditional Assamese dining—serving authentic Khar, Masor Tenga, Pitika, duck curry, and brass bell-metal thalis.',
    specialty: 'Parampara Assamese Bell-Metal Thali',
    anchor: { lat: 26.1832, lon: 91.7602 },
    style: 'restaurant',
    signBg: '#5c1d18',
    signBorder: '#f8d27a',
    wallHex: 0xefe3ce,
    awningHex: '#b45309',
  },
  {
    id: 'mk_khorikaa',
    name: 'Khorikaa Kitchen',
    category: 'food',
    year: 'Creative Guwahati Tribute',
    subtitle: 'Smoky Bamboo & Assamese Grill',
    description: 'Inspired by traditional Assamese skewered cooking over glowing embers, filling the lane with aromas of bamboo-shoot curries and roasted bhoot jolokia.',
    specialty: 'Khorika Pork/Paneer & Bamboo-Shoot Curry',
    anchor: { road: 'Dighalipukhuri Road', offsetFrac: 0.52, side: 1 },
    style: 'restaurant',
    signBg: '#2f4532',
    signBorder: '#f5b74d',
    wallHex: 0xe6dac3,
    awningHex: '#15803d',
  },
  {
    id: 'mk_naga_kitchen',
    name: 'Naga Kitchen Terrace',
    category: 'food',
    year: 'B. Baruah / Lamb Rd Vibe',
    subtitle: 'Northeast Tribal Flavors & Tea',
    description: 'Warm bamboo-accented terrace eatery celebrating smoked flavors, Raja Mircha chutneys, herbal stews, and cozy rooftop lanterns.',
    specialty: 'Smoked Bamboo Thali & Galho',
    anchor: { road: 'B. Baruah Road', offsetFrac: 0.48, side: -1 },
    style: 'restaurant',
    signBg: '#27272a',
    signBorder: '#f87171',
    wallHex: 0xd9cbb8,
    awningHex: '#b91c1c',
  },
  {
    id: 'mk_cotton_chaat',
    name: 'Cotton Wall Phuchka & Momo Lane',
    category: 'food',
    year: 'Pan Bazar Student Strip',
    subtitle: 'Famous Evening Street Food Strip',
    description: 'The vibrant pavement corridor beside Cotton University where students gather every dusk for crisp Assam phuchka, spicy ghugni, steaming momos, and rolls.',
    specialty: 'Crispy Phuchka, Steamed Momos & Egg Roll',
    anchor: { road: 'Collegiate School Road', offsetFrac: 0.5, side: 1 },
    style: 'street_food',
    signBg: '#b45309',
    signBorder: '#fef08a',
    wallHex: 0xfde68a,
    awningHex: '#dc2626',
  },

  // ── Major Markets & Cultural Craft Hubs ──
  {
    id: 'mk_fancy_bazar',
    name: 'Fancy Bazar Wholesale Arcade',
    category: 'market',
    year: 'Northeast Trade Hub',
    subtitle: 'Textiles, Spices & Street Stalls',
    description: 'Known as the beating commercial heart of Northeast India—a kaleidoscope of colorful canopies, Mekhela Chador silk houses, spice sacks, bangles, and lively bargaining.',
    specialty: 'Mekhela Chador, Spices & Bangle Lanes',
    anchor: { lat: 26.1822, lon: 91.7408 },
    style: 'market_pavilion',
    signBg: '#991b1b',
    signBorder: '#fde047',
    wallHex: 0xf0dfca,
    awningHex: '#ea580c',
  },
  {
    id: 'mk_uzan_fish_market',
    name: 'Uzan Bazar Fish Market',
    category: 'market',
    year: 'Riverfront · M.G. Road',
    subtitle: 'Morning Brahmaputra Fresh Market',
    description: 'Historic riverside market on M.G. Road beside the Brahmaputra, brimming with fresh catch, woven bamboo baskets, green herbs, lemon, and brisk local chatter.',
    specialty: 'Fresh River Fish, Kaji Nemu & Greens',
    anchor: { lat: 26.1895, lon: 91.7482 },
    style: 'market_pavilion',
    signBg: '#0f4c5c',
    signBorder: '#7dd3fc',
    wallHex: 0xdbe6e9,
    awningHex: '#0284c7',
  },
  {
    id: 'mk_digholi_craft',
    name: 'Dighalipukhuri Craft Market',
    category: 'market',
    year: 'Lakeside Artisans',
    subtitle: 'Handloom, Cane & Art Stalls',
    description: 'Shaded artisanal corridor beside Dighalipukhuri featuring Assamese jaapi hats, woven gamosas, hand-carved masks, terracotta lamps, and weekend book displays.',
    specialty: 'Assamese Jaapi, Gamosa & Cane Crafts',
    anchor: { road: 'Dighalipukhuri Road', offsetFrac: 0.25, side: -1 },
    style: 'handloom',
    signBg: '#365314',
    signBorder: '#fde047',
    wallHex: 0xeadec8,
    awningHex: '#ca8a04',
  },
  {
    id: 'mk_pragjyoti_silk',
    name: 'Pragjyoti Assam Silk Emporium',
    category: 'shop',
    year: 'M.C. Road · Ambari',
    subtitle: 'Muga, Eri & Pat Silk Showcase',
    description: 'Celebrates Assam’s golden Muga silk and crimson-bordered gamosas with glowing display mannequins, carved wooden facade, and weaver stories.',
    specialty: 'Golden Muga Silk & Bridal Mekhela Chador',
    anchor: { road: 'M C Road', offsetFrac: 0.3, side: 1 },
    style: 'handloom',
    signBg: '#713f12',
    signBorder: '#fde047',
    wallHex: 0xf4e8c9,
    awningHex: '#a16207',
  },
  {
    id: 'mk_kamrup_music',
    name: 'Kamrup Music & Guitars',
    category: 'shop',
    year: 'Pan Bazar Classic',
    subtitle: 'Guitars, Tabla & Bihu Dhol',
    description: 'A musical corner of Pan Bazar cherished by Guwahati bands, displaying acoustic guitars, harmoniums, flutes, and handcrafted Assamese Bihu dhols and pepas.',
    specialty: 'Bihu Dhol, Pepa & Acoustic Guitars',
    anchor: { road: 'M C Road', offsetFrac: 0.65, side: -1 },
    style: 'music_shop',
    signBg: '#1e1b4b',
    signBorder: '#f472b6',
    wallHex: 0xe3dfd8,
    awningHex: '#7c3aed',
  },
];

// Roads lined densely with colorful street stalls, vendor carts (thelas) & bunting
const MARKET_ROADS: Array<{ name: string; density: number; hasBunting: boolean; vibe: 'books' | 'bazaar' | 'food' | 'river' }> = [
  { name: 'Ananda Ram Baruah Road', density: 1.0, hasBunting: true, vibe: 'bazaar' },
  { name: 'Jaswanta Road', density: 1.0, hasBunting: true, vibe: 'books' },
  { name: 'Hem Baruah Road', density: 1.0, hasBunting: true, vibe: 'bazaar' },
  { name: 'Collegiate School Road', density: 0.9, hasBunting: true, vibe: 'food' },
  { name: 'Dighalipukhuri Road', density: 0.75, hasBunting: false, vibe: 'bazaar' },
  { name: 'M C Road', density: 0.85, hasBunting: true, vibe: 'bazaar' },
  { name: 'M C ROAD', density: 0.85, hasBunting: true, vibe: 'bazaar' },
  { name: 'F.C. Road', density: 0.75, hasBunting: false, vibe: 'river' },
  { name: 'Mahatma Gandhi Road', density: 0.65, hasBunting: false, vibe: 'river' },
  { name: 'M.G. Road', density: 0.65, hasBunting: false, vibe: 'river' },
  { name: 'G.N.B Road', density: 0.7, hasBunting: false, vibe: 'bazaar' },
  { name: 'Assam Trunk Road', density: 0.75, hasBunting: false, vibe: 'bazaar' },
  { name: 'B. Baruah Road', density: 0.7, hasBunting: false, vibe: 'food' },
  { name: 'Lamb Road', density: 0.6, hasBunting: false, vibe: 'food' },
  { name: 'K.C. SEN ROAD PALTAN BAZAR THANA ROAD', density: 0.85, hasBunting: true, vibe: 'food' },
  { name: 'Motilal Nehru Road', density: 0.65, hasBunting: false, vibe: 'bazaar' },
  { name: 'Bhuban Road', density: 0.6, hasBunting: false, vibe: 'books' },
];

const STALL_PALETTE = [
  0xdc2626, // vermilion
  0xf59e0b, // marigold
  0x15803d, // emerald
  0x2563eb, // royal blue
  0xea580c, // saffron
  0x9d174d, // magenta silk
  0x0f766e, // teal
  0xca8a04, // turmeric gold
];

const VENDOR_CLOTH_PALETTE = [
  0xef4444, 0xfbbf24, 0x10b981, 0x3b82f6, 0xf97316, 0xec4899, 0x14b8a6, 0xf5f5f4,
];

function isSafeSpot(
  graph: PanBazarRoadGraph,
  cx: number,
  cz: number,
  padM: number,
  used: Array<{ x: number; z: number }>,
  minGap: number,
): boolean {
  if (pointInWater(graph, cx, cz)) return false;
  if (isPointOnRailCorridor(cx, cz, 12.5)) return false;
  if (used.some((u) => Math.hypot(u.x - cx, u.z - cz) < minGap)) return false;
  const clearance = getRoadAndBridgeClearance(graph, cx, cz);
  if (clearance.minRoadGap < Math.max(padM, 8.0)) return false;
  if (clearance.minBridgeGap < 24.0) return false;
  if (graph.sampleRideHeight(cx, cz, 0.5).onBridge) return false;
  return true;
}

function findAnchorOnRoad(
  graph: PanBazarRoadGraph,
  roadName: string,
  offsetFrac: number,
  side: 1 | -1,
  padM: number,
  used: Array<{ x: number; z: number }>,
): { x: number; y: number; z: number; yaw: number } {
  const spans = graph.spans.filter((s) => s.name === roadName && !s.walkOnly && !s.isBridge);
  const pool = spans.length > 0 ? spans : graph.spans.filter((s) => !s.walkOnly && !s.isBridge);
  const sp = pool[Math.min(pool.length - 1, Math.floor(offsetFrac * pool.length))];
  const pts = sp.trimmedPoints.length >= 2 ? sp.trimmedPoints : sp.points;
  const idx = Math.min(pts.length - 2, Math.max(0, Math.floor(offsetFrac * (pts.length - 1))));
  const a = pts[idx];
  const b = pts[idx + 1] ?? a;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = Math.hypot(dx, dz) || 1;
  const nx = -dz / len;
  const nz = dx / len;
  const midX = (a.x + b.x) * 0.5;
  const midZ = (a.z + b.z) * 0.5;
  const halfW = (a.w + b.w) * 0.25;

  // Try ideal roadside offset along the normal first
  for (let extra = padM; extra <= padM + 36; extra += 3.5) {
    for (const sgn of [side, -side as 1 | -1]) {
      const cx = midX + nx * sgn * (halfW + extra);
      const cz = midZ + nz * sgn * (halfW + extra);
      if (!isSafeSpot(graph, cx, cz, padM, used, 15)) continue;
      used.push({ x: cx, z: cz });
      return { x: cx, y: 0.04, z: cz, yaw: Math.atan2(midX - cx, midZ - cz) };
    }
  }
  // Full radial fallback around the road midpoint so dense junctions/bridges never cause overlap
  for (let r = 8; r <= 140; r += 6) {
    const steps = 16;
    for (let k = 0; k < steps; k++) {
      const ang = (k / steps) * Math.PI * 2;
      const cx = midX + Math.cos(ang) * r;
      const cz = midZ + Math.sin(ang) * r;
      if (!isSafeSpot(graph, cx, cz, padM, used, 15)) continue;
      used.push({ x: cx, z: cz });
      return { x: cx, y: 0.04, z: cz, yaw: Math.atan2(midX - cx, midZ - cz) };
    }
  }
  const fallbackX = midX + nx * side * (halfW + padM + 12);
  const fallbackZ = midZ + nz * side * (halfW + padM + 12);
  used.push({ x: fallbackX, z: fallbackZ });
  return { x: fallbackX, y: 0.04, z: fallbackZ, yaw: Math.atan2(midX - fallbackX, midZ - fallbackZ) };
}

function findAnchorByGps(
  graph: PanBazarRoadGraph,
  lat: number,
  lon: number,
  padM: number,
  used: Array<{ x: number; z: number }>,
): { x: number; y: number; z: number; yaw: number } {
  const projected = projectGpsToWorld(lat, lon);
  const tx = projected.x;
  const tz = projected.z;
  for (let r = 0; r <= 120; r += 7) {
    const steps = r === 0 ? 1 : 16;
    for (let k = 0; k < steps; k++) {
      const ang = (k / steps) * Math.PI * 2;
      const cx = tx + Math.cos(ang) * r;
      const cz = tz + Math.sin(ang) * r;
      if (!isSafeSpot(graph, cx, cz, padM, used, 17)) continue;
      used.push({ x: cx, z: cz });
      return { x: cx, y: 0.04, z: cz, yaw: Math.atan2(tx - cx, tz - cz) };
    }
  }
  used.push({ x: tx, z: tz });
  return { x: tx, y: 0.04, z: tz, yaw: 0 };
}

function buildHubBuilding(
  def: HubDef,
  textures: THREE.Texture[],
): THREE.Group {
  const g = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({ color: def.wallHex, roughness: 0.88 });
  const darkWood = new THREE.MeshStandardMaterial({ color: 0x4a2f1d, roughness: 0.82 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.35, metalness: 0.72 });
  const glassWarm = new THREE.MeshStandardMaterial({
    color: 0xfde68a,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.55,
    roughness: 0.25,
  });
  const awningTex = makeStripedCanopyTex(def.awningHex, '#fff7e6');
  if (awningTex) textures.push(awningTex);
  const awningMat = awningTex
    ? new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.78, side: THREE.DoubleSide })
    : new THREE.MeshStandardMaterial({ color: def.awningHex, roughness: 0.78, side: THREE.DoubleSide });

  const w = def.style === 'market_pavilion' ? 14 : def.style === 'street_food' ? 11 : 9.4;
  const d = def.style === 'market_pavilion' ? 8.5 : def.style === 'street_food' ? 5.2 : 6.8;
  const h = def.style === 'street_food' ? 3.2 : def.style === 'market_pavilion' ? 5.2 : def.style === 'restaurant' ? 7.2 : 5.8;

  // Plinth base
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(w + 1.4, 0.36, d + 1.6),
    new THREE.MeshStandardMaterial({ color: 0x6b635a, roughness: 0.92 }),
  );
  plinth.position.y = 0.18;
  g.add(plinth);

  if (def.style === 'street_food') {
    // Open bustling row of 3 colorful food stalls with steam counter & string lights
    for (let i = -1; i <= 1; i++) {
      const sub = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.05, 1.5), darkWood);
      sub.position.set(i * 3.5, 0.85, 0.4);
      g.add(sub);
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.14, 2.8), awningMat);
      canopy.position.set(i * 3.5, 2.85, 0.2);
      canopy.rotation.x = 0.14;
      g.add(canopy);
      for (const px of [-1.4, 1.4]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.6, 6), brassMat);
        post.position.set(i * 3.5 + px, 1.55, 1.3);
        g.add(post);
      }
      // Glowing food bulb
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), glassWarm);
      bulb.position.set(i * 3.5, 2.55, 0.9);
      g.add(bulb);
    }
  } else if (def.style === 'market_pavilion') {
    // Open arched Assamese market hall with sloped corrugated roof + bright stalls inside
    const roofMat = new THREE.MeshStandardMaterial({ color: def.awningHex, roughness: 0.65, metalness: 0.15 });
    for (const px of [-w * 0.46, 0, w * 0.46]) {
      for (const pz of [-d * 0.42, d * 0.42]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.45, h - 0.8, 0.45), wallMat);
        col.position.set(px, (h - 0.8) * 0.5 + 0.36, pz);
        g.add(col);
      }
    }
    const roofL = new THREE.Mesh(new THREE.BoxGeometry(w + 1.8, 0.22, d * 0.64), roofMat);
    roofL.position.set(0, h + 0.35, -d * 0.25);
    roofL.rotation.x = 0.26;
    g.add(roofL);
    const roofR = new THREE.Mesh(new THREE.BoxGeometry(w + 1.8, 0.22, d * 0.64), roofMat);
    roofR.position.set(0, h + 0.35, d * 0.25);
    roofR.rotation.x = -0.26;
    g.add(roofR);
    // Inner glowing merchant counters & colorful fabric/produce tables
    for (let i = -2; i <= 2; i++) {
      const tbl = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.9, 1.4), darkWood);
      tbl.position.set(i * 2.5, 0.82, 0.8);
      g.add(tbl);
      const pile = new THREE.Mesh(
        new THREE.BoxGeometry(1.5, 0.42, 1.0),
        new THREE.MeshStandardMaterial({ color: STALL_PALETTE[(i + 5) % STALL_PALETTE.length], roughness: 0.8 }),
      );
      pile.position.set(i * 2.5, 1.46, 0.8);
      g.add(pile);
    }
    // Hang warm lanterns inside pavilion
    for (let lx = -4.5; lx <= 4.5; lx += 3.0) {
      const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), glassWarm);
      lantern.position.set(lx, h - 0.8, 0);
      g.add(lantern);
    }
  } else {
    // Classic Pan Bazar 1–2 story shophouse / bookstore / mithai house / restaurant
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    body.position.y = h * 0.5 + 0.36;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    // Roof parapet trim
    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.55, 0.42, d + 0.55),
      new THREE.MeshStandardMaterial({ color: 0x3b2f26, roughness: 0.85 }),
    );
    trim.position.y = h + 0.5;
    g.add(trim);

    // Front striped awning projecting toward road (+Z)
    const awning = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.12, 2.3), awningMat);
    awning.position.set(0, 3.15, d * 0.5 + 1.05);
    awning.rotation.x = 0.24;
    g.add(awning);

    // Warm lit ground storefront glass
    for (const wx of [-w * 0.28, w * 0.28]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.85, 0.14), glassWarm);
      win.position.set(wx, 1.8, d * 0.5 + 0.04);
      g.add(win);
    }
    // Upper floor windows on taller restaurants / bookshops
    if (h >= 5.5) {
      for (const wx of [-w * 0.28, 0, w * 0.28]) {
        const uw = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.25, 0.14), glassWarm);
        uw.position.set(wx, 4.75, d * 0.5 + 0.04);
        g.add(uw);
      }
    }

    // Center dark doorway
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.25, 0.16), darkWood);
    door.position.set(0, 1.5, d * 0.5 + 0.05);
    g.add(door);

    // Book racks outside bookshops
    if (def.style === 'bookshop') {
      for (const sx of [-w * 0.36, w * 0.36]) {
        const rack = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.15, 0.75), darkWood);
        rack.position.set(sx, 0.94, d * 0.5 + 0.82);
        g.add(rack);
        for (let b = 0; b < 4; b++) {
          const stack = new THREE.Mesh(
            new THREE.BoxGeometry(0.32, 0.28 + (b % 2) * 0.1, 0.45),
            new THREE.MeshStandardMaterial({ color: STALL_PALETTE[(b * 2) % STALL_PALETTE.length], roughness: 0.7 }),
          );
          stack.position.set(sx - 0.58 + b * 0.38, 1.68, d * 0.5 + 0.82);
          g.add(stack);
        }
      }
    } else if (def.style === 'sweet_house') {
      // Glowing mithai display counter out front
      const counter = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.05, 0.9), glassWarm);
      counter.position.set(0, 0.88, d * 0.5 + 0.85);
      g.add(counter);
      const base = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.45, 0.95), brassMat);
      base.position.set(0, 0.55, d * 0.5 + 0.85);
      g.add(base);
    } else if (def.style === 'restaurant') {
      // Outdoor patio tables with warm brass lanterns
      for (const tx of [-2.4, 2.4]) {
        const tbl = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.08, 10), darkWood);
        tbl.position.set(tx, 1.08, d * 0.5 + 1.45);
        g.add(tbl);
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.74, 8), brassMat);
        leg.position.set(tx, 0.71, d * 0.5 + 1.45);
        g.add(leg);
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), glassWarm);
        lamp.position.set(tx, 1.24, d * 0.5 + 1.45);
        g.add(lamp);
      }
    } else if (def.style === 'music_shop') {
      // Giant decorative guitar sign silhouette perched over awning
      const neck = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.4, 0.14), brassMat);
      neck.position.set(w * 0.34, h + 1.2, d * 0.5 - 0.1);
      neck.rotation.z = -0.35;
      g.add(neck);
      const gBody = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.68, 0.16, 12), awningMat);
      gBody.rotation.x = Math.PI / 2;
      gBody.position.set(w * 0.28, h + 0.4, d * 0.5 - 0.1);
      g.add(gBody);
    }
  }

  // Painted signboard facing the road (+Z) and slightly visible from behind
  const signTex = makeSignTex(def.name, def.subtitle, def.signBg, def.signBorder);
  if (signTex) {
    textures.push(signTex);
    const signMat = new THREE.MeshBasicMaterial({ map: signTex });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(7.8, w * 0.88), 1.85), signMat);
    sign.position.set(0, def.style === 'street_food' ? 4.05 : h - 0.65, d * 0.5 + 0.28);
    g.add(sign);
  }

  // Subtle glowing interaction ground ring right in front of shop
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(1.9, 2.25, 24),
    new THREE.MeshBasicMaterial({
      color: def.category === 'market' ? 0xfb923c : def.category === 'food' ? 0xfbbf24 : 0x60a5fa,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(0, 0.1, d * 0.5 + 2.6);
  ring.name = 'pulse_ring';
  g.add(ring);

  return g;
}

export function createPanBazarMarkets(graph: PanBazarRoadGraph): PanBazarMarketsSystem {
  const group = new THREE.Group();
  group.name = 'pan_bazar_markets';

  const textures: THREE.Texture[] = [];
  const spots: PanBazarMarketSpot[] = [];
  const pulseRings: THREE.Mesh[] = [];
  const animatedVendors: Array<{ dummyIdx: number; x: number; y: number; z: number; yaw: number; phase: number; color: number }> = [];
  const usedHubPos: Array<{ x: number; z: number }> = [];

  // ── 1. Place 20 Real & Creative Named Hubs (Book Lane, Sweet Houses, Restaurants, Markets) ──
  for (const def of HUB_DEFS) {
    const pos =
      'lat' in def.anchor
        ? findAnchorByGps(graph, def.anchor.lat, def.anchor.lon, 6.2, usedHubPos)
        : findAnchorOnRoad(graph, def.anchor.road, def.anchor.offsetFrac ?? 0.5, def.anchor.side ?? 1, 6.0, usedHubPos);

    const mesh = buildHubBuilding(def, textures);
    mesh.position.set(pos.x, pos.y, pos.z);
    mesh.rotation.y = pos.yaw;
    group.add(mesh);

    const ring = mesh.getObjectByName('pulse_ring') as THREE.Mesh | undefined;
    if (ring) pulseRings.push(ring);

    spots.push({
      id: def.id,
      name: def.name,
      category: def.category,
      year: def.year,
      subtitle: def.subtitle,
      description: def.description,
      specialty: def.specialty,
      x: pos.x,
      y: pos.y,
      z: pos.z,
      yaw: pos.yaw,
      radius: 11.5,
    });
  }

  // ── 2. Gather Safe Roadside Locations for Bustling Street Stalls, Push-Carts & Overhead Bunting ──
  interface StallItem { x: number; z: number; yaw: number; color: number; vibe: string }
  interface CartItem { x: number; z: number; yaw: number; color: number; umbColor: number }
  interface BuntingItem { x1: number; z1: number; x2: number; z2: number; y: number }

  const stalls: StallItem[] = [];
  const carts: CartItem[] = [];
  const buntings: BuntingItem[] = [];
  const occupied: Array<{ x: number; z: number }> = [...usedHubPos];

  const isFree = (x: number, z: number, minGap: number): boolean => {
    for (const o of occupied) {
      if (Math.abs(o.x - x) < minGap && Math.abs(o.z - z) < minGap) {
        if (Math.hypot(o.x - x, o.z - z) < minGap) return false;
      }
    }
    return true;
  };

  for (const mr of MARKET_ROADS) {
    const spans = graph.spans.filter((s) => s.name === mr.name && !s.walkOnly && !s.isBridge);
    for (const sp of spans) {
      const pts = sp.trimmedPoints.length >= 2 ? sp.trimmedPoints : sp.points;
      if (pts.length < 2) continue;

      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const segLen = Math.hypot(dx, dz);
        if (segLen < 12) continue;
        const nx = -dz / segLen;
        const nz = dx / segLen;
        const stepM = 16 / mr.density;

        for (let d = 8; d < segLen - 6; d += stepM) {
          const u = d / segLen;
          const bx = a.x + dx * u;
          const bz = a.z + dz * u;
          const halfW = (a.w + (b.w - a.w) * u) * 0.5;
          const roadYaw = Math.atan2(dx, dz);

          // Place festive overhead bunting across ground-level market roads at 7.4m clearance
          if (mr.hasBunting && d % 38 < stepM && halfW <= 8.5) {
            const p1x = bx + nx * (halfW + 2.2);
            const p1z = bz + nz * (halfW + 2.2);
            const p2x = bx - nx * (halfW + 2.2);
            const p2z = bz - nz * (halfW + 2.2);
            if (!pointInWater(graph, p1x, p1z) && !pointInWater(graph, p2x, p2z) && buntings.length < 44) {
              buntings.push({ x1: p1x, z1: p1z, x2: p2x, z2: p2z, y: 7.4 });
            }
          }

          for (const side of [1, -1] as const) {
            if (stalls.length >= 190 && carts.length >= 95) break;
            const rnd = hash2(bx * 0.13 + side * 7.1, bz * 0.17);
            if (rnd > 0.78) continue;

            const offset = halfW + 3.2 + (rnd * 1.4);
            const sx = bx + nx * side * offset;
            const sz = bz + nz * side * offset;
            if (pointInWater(graph, sx, sz)) continue;
            if (minRoadClearance(graph, sx, sz) < 1.85) continue;
            if (!isFree(sx, sz, 7.2)) continue;

            const faceYaw = roadYaw + (side === 1 ? -Math.PI / 2 : Math.PI / 2);
            if (rnd < 0.48 && stalls.length < 190) {
              const color = STALL_PALETTE[Math.floor(hash2(sx, sz) * STALL_PALETTE.length)];
              stalls.push({ x: sx, z: sz, yaw: faceYaw, color, vibe: mr.vibe });
              occupied.push({ x: sx, z: sz });
              // Add vendor standing behind counter
              if (animatedVendors.length < 160) {
                animatedVendors.push({
                  dummyIdx: animatedVendors.length,
                  x: sx - nx * side * 0.85,
                  y: 0.04,
                  z: sz - nz * side * 0.85,
                  yaw: faceYaw,
                  phase: rnd * Math.PI * 2,
                  color: VENDOR_CLOTH_PALETTE[animatedVendors.length % VENDOR_CLOTH_PALETTE.length],
                });
              }
            } else if (carts.length < 95) {
              const color = STALL_PALETTE[Math.floor(hash2(sx + 9, sz) * STALL_PALETTE.length)];
              const umbColor = STALL_PALETTE[Math.floor(hash2(sx, sz + 11) * STALL_PALETTE.length)];
              carts.push({ x: sx, z: sz, yaw: faceYaw, color, umbColor });
              occupied.push({ x: sx, z: sz });
              if (animatedVendors.length < 160) {
                animatedVendors.push({
                  dummyIdx: animatedVendors.length,
                  x: sx - nx * side * 0.72,
                  y: 0.04,
                  z: sz - nz * side * 0.72,
                  yaw: faceYaw,
                  phase: rnd * 11.0,
                  color: VENDOR_CLOTH_PALETTE[(animatedVendors.length + 3) % VENDOR_CLOTH_PALETTE.length],
                });
              }
            }
          }
        }
      }
    }
  }

  // ── 3. Build Fast InstancedMeshes for Stalls, Produce/Books, Thela Carts, Vendors & Bunting ──
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const posV = new THREE.Vector3();
  const sclV = new THREE.Vector3();
  const colC = new THREE.Color();
  const yAxis = new THREE.Vector3(0, 1, 0);

  if (stalls.length > 0) {
    // Stall striped canopies
    const canopyGeo = new THREE.BoxGeometry(3.2, 0.16, 2.3);
    const canopyMat = new THREE.MeshStandardMaterial({ roughness: 0.76, metalness: 0.04 });
    const canopyInst = new THREE.InstancedMesh(canopyGeo, canopyMat, stalls.length);

    // Timber counter tables
    const tableGeo = new THREE.BoxGeometry(2.7, 0.92, 1.15);
    const tableMat = new THREE.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 0.9 });
    const tableInst = new THREE.InstancedMesh(tableGeo, tableMat, stalls.length);

    // Colorful goods/produce/books piled on counters
    const goodsGeo = new THREE.BoxGeometry(2.2, 0.42, 0.8);
    const goodsMat = new THREE.MeshStandardMaterial({ roughness: 0.82 });
    const goodsInst = new THREE.InstancedMesh(goodsGeo, goodsMat, stalls.length);

    // Warm hanging bulbs under stall canopy
    const bulbGeo = new THREE.SphereGeometry(0.11, 6, 5);
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const bulbInst = new THREE.InstancedMesh(bulbGeo, bulbMat, stalls.length);

    // 4 Corner poles per stall (4x instanced)
    const poleGeo = new THREE.CylinderGeometry(0.05, 0.055, 2.45, 5);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x4b3621, roughness: 0.9 });
    const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, stalls.length * 4);

    stalls.forEach((s, i) => {
      q.setFromAxisAngle(yAxis, s.yaw);
      const tiltQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.16, 0, 0));
      const canopyQ = q.clone().multiply(tiltQ);

      posV.set(s.x, 2.48, s.z);
      sclV.set(1, 1, 1);
      m4.compose(posV, canopyQ, sclV);
      canopyInst.setMatrixAt(i, m4);
      colC.setHex(s.color);
      canopyInst.setColorAt(i, colC);

      posV.set(s.x, 0.48, s.z);
      m4.compose(posV, q, sclV);
      tableInst.setMatrixAt(i, m4);

      posV.set(s.x, 1.15, s.z);
      m4.compose(posV, q, sclV);
      goodsInst.setMatrixAt(i, m4);
      colC.setHex(s.vibe === 'books' ? 0xfef3c7 : s.vibe === 'food' ? 0xf97316 : STALL_PALETTE[(i + 2) % STALL_PALETTE.length]);
      goodsInst.setColorAt(i, colC);

      posV.set(s.x, 2.24, s.z);
      m4.compose(posV, q, sclV);
      bulbInst.setMatrixAt(i, m4);

      let pIdx = 0;
      for (const lx of [-1.42, 1.42]) {
        for (const lz of [-0.95, 0.95]) {
          const v = new THREE.Vector3(lx, 1.24, lz).applyQuaternion(q);
          posV.set(s.x + v.x, v.y, s.z + v.z);
          m4.compose(posV, q, sclV);
          poleInst.setMatrixAt(i * 4 + pIdx, m4);
          pIdx++;
        }
      }
    });
    for (const im of [canopyInst, tableInst, goodsInst, bulbInst, poleInst]) {
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingSphere();
      group.add(im);
    }
  }

  if (carts.length > 0) {
    // Wooden street-food Thela push-cart bed
    const bedGeo = new THREE.BoxGeometry(1.9, 0.48, 1.1);
    const bedMat = new THREE.MeshStandardMaterial({ roughness: 0.85 });
    const bedInst = new THREE.InstancedMesh(bedGeo, bedMat, carts.length);

    // Colorful wide umbrella over each cart
    const umbGeo = new THREE.ConeGeometry(1.45, 0.55, 8);
    const umbMat = new THREE.MeshStandardMaterial({ roughness: 0.72 });
    const umbInst = new THREE.InstancedMesh(umbGeo, umbMat, carts.length);

    const mastGeo = new THREE.CylinderGeometry(0.04, 0.04, 1.65, 5);
    const mastMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7, metalness: 0.4 });
    const mastInst = new THREE.InstancedMesh(mastGeo, mastMat, carts.length);

    // 4 small spoked wheels per cart
    const whGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.1, 8);
    whGeo.rotateX(Math.PI / 2);
    const whMat = new THREE.MeshStandardMaterial({ color: 0x262626, roughness: 0.9 });
    const whInst = new THREE.InstancedMesh(whGeo, whMat, carts.length * 4);

    carts.forEach((c, i) => {
      q.setFromAxisAngle(yAxis, c.yaw);
      sclV.set(1, 1, 1);

      posV.set(c.x, 0.78, c.z);
      m4.compose(posV, q, sclV);
      bedInst.setMatrixAt(i, m4);
      colC.setHex(c.color);
      bedInst.setColorAt(i, colC);

      posV.set(c.x, 1.82, c.z);
      m4.compose(posV, q, sclV);
      mastInst.setMatrixAt(i, m4);

      posV.set(c.x, 2.52, c.z);
      m4.compose(posV, q, sclV);
      umbInst.setMatrixAt(i, m4);
      colC.setHex(c.umbColor);
      umbInst.setColorAt(i, colC);

      let wi = 0;
      for (const lx of [-0.75, 0.75]) {
        for (const lz of [-0.56, 0.56]) {
          const off = new THREE.Vector3(lx, 0.32, lz).applyQuaternion(q);
          posV.set(c.x + off.x, off.y, c.z + off.z);
          m4.compose(posV, q, sclV);
          whInst.setMatrixAt(i * 4 + wi, m4);
          wi++;
        }
      }
    });
    for (const im of [bedInst, umbInst, mastInst, whInst]) {
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingSphere();
      group.add(im);
    }
  }

  // Animated street vendors standing behind stalls & carts
  let vendorBodyInst: THREE.InstancedMesh | null = null;
  let vendorHeadInst: THREE.InstancedMesh | null = null;
  if (animatedVendors.length > 0) {
    vendorBodyInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.24, 0.3, 1.05, 7),
      new THREE.MeshStandardMaterial({ roughness: 0.85 }),
      animatedVendors.length,
    );
    vendorHeadInst = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.2, 8, 6),
      new THREE.MeshStandardMaterial({ color: 0xb07c56, roughness: 0.82 }),
      animatedVendors.length,
    );
    animatedVendors.forEach((v, i) => {
      q.setFromAxisAngle(yAxis, v.yaw);
      sclV.set(1, 1, 1);
      posV.set(v.x, 0.92, v.z);
      m4.compose(posV, q, sclV);
      vendorBodyInst!.setMatrixAt(i, m4);
      colC.setHex(v.color);
      vendorBodyInst!.setColorAt(i, colC);

      posV.set(v.x, 1.62, v.z);
      m4.compose(posV, q, sclV);
      vendorHeadInst!.setMatrixAt(i, m4);
    });
    for (const im of [vendorBodyInst, vendorHeadInst]) {
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingSphere();
      group.add(im);
    }
  }

  // Overhead festive market bunting & fairy bulbs spanning safe ground-level lanes
  if (buntings.length > 0) {
    const postMat = new THREE.MeshStandardMaterial({ color: 0x3b2f26, roughness: 0.9 });
    const postGeo = new THREE.CylinderGeometry(0.08, 0.1, 7.6, 6);
    const postInst = new THREE.InstancedMesh(postGeo, postMat, buntings.length * 2);

    const flagGeo = new THREE.ConeGeometry(0.22, 0.42, 3);
    flagGeo.rotateX(Math.PI);
    const flagMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    const flagInst = new THREE.InstancedMesh(flagGeo, flagMat, buntings.length * 8);

    const fairyGeo = new THREE.SphereGeometry(0.11, 6, 5);
    const fairyMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
    const fairyInst = new THREE.InstancedMesh(fairyGeo, fairyMat, buntings.length * 6);

    buntings.forEach((b, i) => {
      q.identity();
      sclV.set(1, 1, 1);

      posV.set(b.x1, 3.8, b.z1);
      m4.compose(posV, q, sclV);
      postInst.setMatrixAt(i * 2, m4);

      posV.set(b.x2, 3.8, b.z2);
      m4.compose(posV, q, sclV);
      postInst.setMatrixAt(i * 2 + 1, m4);

      for (let f = 0; f < 8; f++) {
        const t = (f + 0.5) / 8;
        const sag = Math.sin(t * Math.PI) * 0.65;
        posV.set(b.x1 + (b.x2 - b.x1) * t, b.y - sag - 0.15, b.z1 + (b.z2 - b.z1) * t);
        m4.compose(posV, q, sclV);
        flagInst.setMatrixAt(i * 8 + f, m4);
        colC.setHex(STALL_PALETTE[(i + f) % STALL_PALETTE.length]);
        flagInst.setColorAt(i * 8 + f, colC);
      }
      for (let bl = 0; bl < 6; bl++) {
        const t = (bl + 0.5) / 6;
        const sag = Math.sin(t * Math.PI) * 0.55;
        posV.set(b.x1 + (b.x2 - b.x1) * t, b.y - sag + 0.08, b.z1 + (b.z2 - b.z1) * t);
        m4.compose(posV, q, sclV);
        fairyInst.setMatrixAt(i * 6 + bl, m4);
      }
    });
    for (const im of [postInst, flagInst, fairyInst]) {
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingSphere();
      group.add(im);
    }
  }

  let lastAnimT = -10;
  const update = (simTime: number) => {
    // Gentle pulse on interactive shop/market ground rings
    const pulse = 0.5 + 0.25 * Math.sin(simTime * 3.0);
    for (const ring of pulseRings) {
      const m = ring.material as THREE.MeshBasicMaterial;
      m.opacity = pulse;
      const sc = 0.96 + 0.08 * Math.sin(simTime * 2.4);
      ring.scale.setScalar(sc);
    }

    // Throttle gentle swaying motion of vendors (~12 Hz) to stay feather-light on CPU
    if (vendorBodyInst && vendorHeadInst && Math.abs(simTime - lastAnimT) > 0.08) {
      lastAnimT = simTime;
      for (let i = 0; i < animatedVendors.length; i++) {
        const v = animatedVendors[i];
        const sway = Math.sin(simTime * 2.2 + v.phase) * 0.09;
        const bob = Math.abs(Math.sin(simTime * 1.8 + v.phase)) * 0.03;
        q.setFromAxisAngle(yAxis, v.yaw + sway * 1.4);
        sclV.set(1, 1, 1);
        posV.set(v.x, 0.92 + bob, v.z);
        m4.compose(posV, q, sclV);
        vendorBodyInst.setMatrixAt(i, m4);
        posV.set(v.x, 1.62 + bob, v.z);
        m4.compose(posV, q, sclV);
        vendorHeadInst.setMatrixAt(i, m4);
      }
      vendorBodyInst.instanceMatrix.needsUpdate = true;
      vendorHeadInst.instanceMatrix.needsUpdate = true;
    }
  };

  const dispose = () => {
    for (const t of textures) t.dispose();
  };

  return {
    group,
    spots,
    stallCount: stalls.length,
    cartCount: carts.length,
    vendorCount: animatedVendors.length,
    buntingCount: buntings.length,
    update,
    dispose,
  };
}
