import * as THREE from 'three';
import { PAN_BAZAR_BUILDINGS } from './panBazarBuildingsData';
import { isPointOnRailCorridor } from './guwahatiRailNetwork';
import { getRoadAndBridgeClearance } from './placementSafety';
import type { PanBazarRoadGraph } from './panBazarGraph';
import type { StaticObbCollider } from './physics';

const CHUNK_SIZE_M = 250;

interface MeshBucket {
  pos: number[];
  norm: number[];
  uv: number[];
  col: number[];
  idx: number[];
}

function emptyBucket(): MeshBucket {
  return { pos: [], norm: [], uv: [], col: [], idx: [] };
}

function pointInPoly2D(x: number, z: number, poly: Array<{ x: number; z: number }>): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const zi = poly[i].z;
    const xj = poly[j].x;
    const zj = poly[j].z;
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-12) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

function pointInFlatPoly(x: number, z: number, flat: number[]): boolean {
  const n = flat.length / 2;
  let inside = false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = flat[i * 2];
    const zi = flat[i * 2 + 1];
    const xj = flat[j * 2];
    const zj = flat[j * 2 + 1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-12) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

/** Deterministic PRNG so every building/tree/lamp placement is reproducible across reloads. */
function hash2(x: number, z: number): number {
  const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return s - Math.floor(s);
}

interface FacadePbrSet {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

/** Generates a procedural PBR facade set: weathered plaster albedo, randomized interior emissive window grid, and linear glass-vs-plaster roughness map. */
function makeFacadeTexture(kind: 'residential' | 'commercial' | 'heritage' | 'apartment'): FacadePbrSet {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  const emCanvas = document.createElement('canvas');
  emCanvas.width = 256;
  emCanvas.height = 256;
  const emCtx = emCanvas.getContext('2d')!;
  emCtx.fillStyle = '#000000';
  emCtx.fillRect(0, 0, 256, 256);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 256;
  roughCanvas.height = 256;
  const roughCtx = roughCanvas.getContext('2d')!;
  // Plaster/concrete walls: matte ~0.92 roughness (235/255)
  roughCtx.fillStyle = 'rgb(235,235,235)';
  roughCtx.fillRect(0, 0, 256, 256);

  // Base weathered plaster
  if (kind === 'heritage') {
    ctx.fillStyle = '#c46a4f';
  } else if (kind === 'commercial') {
    ctx.fillStyle = '#d9d1c2';
  } else if (kind === 'apartment') {
    ctx.fillStyle = '#d6d2c9';
  } else {
    ctx.fillStyle = '#e0d9cc';
  }
  ctx.fillRect(0, 0, 256, 256);

  // Subtle vertical monsoon weathering streaks
  for (let i = 0; i < 60; i++) {
    const x = (i * 41) % 256;
    const w = 3 + (i % 7);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(65,58,48,0.06)' : 'rgba(255,250,240,0.05)';
    ctx.fillRect(x, 0, w, 256);
  }

  // Floor ledges
  const floors = kind === 'apartment' ? 5 : 4;
  const fh = 256 / floors;
  for (let f = 0; f < floors; f++) {
    const y = Math.round(f * fh);
    ctx.fillStyle = 'rgba(70,64,55,0.22)';
    ctx.fillRect(0, y, 256, 4);
    ctx.fillStyle = 'rgba(255,252,244,0.18)';
    ctx.fillRect(0, y + 4, 256, 2);
  }

  // Windows / shutters per floor
  const cols = kind === 'commercial' ? 4 : kind === 'heritage' ? 5 : 4;
  const cw = 256 / cols;
  const shopColors = ['#1f4b6e', '#8b2f28', '#225941', '#a3641b', '#4d3a68', '#1e5262'];
  const shopGlowColors = ['#4db8ff', '#ff8c69', '#5eead4', '#ffd166', '#c4b5fd', '#7dd3fc'];
  const shopLabels: Array<[string, string]> = [
    ['বুক ষ্টল', 'BOOKS'],
    ['চাহ ঘৰ', 'CHAI'],
    ['সিল্ক', 'SILK'],
    ['মেডিকেল', 'PHARMACY'],
    ['বেকাৰী', 'BAKERY'],
    ['বস্ত্ৰ', 'TEXTILES'],
  ];
  for (let f = 0; f < floors; f++) {
    const isGround = f === floors - 1;
    const wyBase = Math.round(f * fh);
    for (let col = 0; col < cols; col++) {
      const wx = Math.round(col * cw + cw * 0.2);
      const ww = Math.round(cw * 0.58);
      if (kind === 'commercial' && isGround) {
        const sIdx = (col + Math.floor(fh)) % shopColors.length;
        const sColor = shopColors[sIdx];
        const gColor = shopGlowColors[sIdx];
        const [asText, enText] = shopLabels[(col + f) % shopLabels.length];
        // Brightly painted bilingual Assamese & English signboard strip right above steel shutter
        ctx.fillStyle = sColor;
        ctx.fillRect(wx - 7, wyBase + 2, ww + 14, 15);
        ctx.strokeStyle = '#fde68a';
        ctx.lineWidth = 1;
        ctx.strokeRect(wx - 7, wyBase + 2, ww + 14, 15);
        ctx.fillStyle = '#fff9e6';
        ctx.font = 'bold 7px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(asText, wx + ww * 0.5, wyBase + 6.5);
        ctx.font = 'bold 5.5px sans-serif';
        ctx.fillStyle = '#fde68a';
        ctx.fillText(enText, wx + ww * 0.5, wyBase + 13);

        // Brightly illuminated commercial signboard in emissive map for vivid dusk glow!
        emCtx.fillStyle = gColor;
        emCtx.globalAlpha = 0.78;
        emCtx.fillRect(wx - 6, wyBase + 3, ww + 12, 13);
        emCtx.globalAlpha = 1.0;

        // Rolled steel shop shutter + dark interior shadow
        ctx.fillStyle = col % 2 === 0 ? '#525b61' : '#3d454a';
        ctx.fillRect(wx - 4, wyBase + 18, ww + 8, Math.round(fh - 18));
        ctx.fillStyle = 'rgba(255,255,255,0.09)';
        for (let sy = wyBase + 21; sy < wyBase + fh - 2; sy += 5) {
          ctx.fillRect(wx - 4, sy, ww + 8, 1);
        }
        // Subtle open storefront warm interior glow on every other stall
        if (col % 2 === 1) {
          ctx.fillStyle = 'rgba(244,199,112,0.34)';
          ctx.fillRect(wx - 1, wyBase + 22, ww + 2, Math.round(fh - 24));
          emCtx.fillStyle = '#ffbc68';
          emCtx.fillRect(wx, wyBase + 24, ww, Math.round(fh - 27));
        }
        continue;
      }

      const wy = wyBase + Math.round(fh * 0.22);
      const wh = Math.round(fh * 0.48);
      // Recessed dark window glass (matte — zero harsh specular!)
      ctx.fillStyle = (f + col) % 3 === 0 ? '#3f4b52' : '#2d373f';
      ctx.fillRect(wx, wy, ww, wh);
      // Cream or colonial green/brown window frame & mullions
      ctx.strokeStyle = kind === 'heritage' ? '#ede4d3' : '#635c50';
      ctx.lineWidth = 3;
      ctx.strokeRect(wx, wy, ww, wh);
      ctx.beginPath();
      ctx.moveTo(wx + ww * 0.5, wy);
      ctx.lineTo(wx + ww * 0.5, wy + wh);
      ctx.stroke();

      // Subtle interior glow in emissive map for ~45% of residential/commercial windows
      const winHash = ((f * 37 + col * 91 + (kind === 'commercial' ? 11 : kind === 'heritage' ? 23 : kind === 'apartment' ? 7 : 3)) * 2654435761) >>> 0;
      const isLit = (winHash % 100) < (kind === 'commercial' ? 52 : kind === 'apartment' ? 46 : 36);
      if (isLit) {
        const tone = winHash % 3;
        emCtx.fillStyle = tone === 0 ? '#ffbc68' : tone === 1 ? '#ffe3a8' : '#a8d1ff';
        emCtx.fillRect(wx + 2, wy + 2, Math.max(2, ww - 4), Math.max(2, wh - 4));
        // Subtle blind/curtain horizontal slat shadow
        if ((winHash % 5) === 0) {
          emCtx.fillStyle = 'rgba(0,0,0,0.42)';
          emCtx.fillRect(wx + 2, wy + 2, Math.max(2, ww - 4), Math.round(wh * 0.36));
        }
      }
      // Window glass pane is smooth (~0.16 roughness = 42/255) for crisp sky reflections
      roughCtx.fillStyle = 'rgb(42,42,42)';
      roughCtx.fillRect(wx + 1, wy + 1, Math.max(2, ww - 2), Math.max(2, wh - 2));

      // Sunshade / chhajja ledge above window (iconic Indian concrete detail!)
      ctx.fillStyle = 'rgba(72,66,58,0.38)';
      ctx.fillRect(wx - 6, wy - 4, ww + 12, 4);
      // Window AC compressor unit on commercial/apartment upper floors
      if ((kind === 'commercial' || kind === 'apartment') && !isGround && (f + col) % 4 === 1) {
        ctx.fillStyle = '#d6d4cd';
        ctx.fillRect(wx + ww - 2, wy + wh - 11, 10, 8);
        ctx.fillStyle = '#484d52';
        ctx.fillRect(wx + ww + 1, wy + wh - 9, 4, 4);
      }
      // Balcony rail line on apartments & upper commercial floors
      if ((kind === 'apartment' || (kind === 'commercial' && f % 2 === 1)) && col % 2 === 0) {
        ctx.fillStyle = 'rgba(220,214,202,0.58)';
        ctx.fillRect(wx - 5, wy + wh - 6, ww + 10, 8);
        ctx.fillStyle = '#485054';
        ctx.fillRect(wx - 5, wy + wh - 7, ww + 10, 2);
      }
    }
  }

  // Ground-floor dark plinth dampness band (slightly damper roughness ~0.72)
  ctx.fillStyle = 'rgba(52,50,42,0.22)';
  ctx.fillRect(0, 240, 256, 16);
  roughCtx.fillStyle = 'rgb(184,184,184)';
  roughCtx.fillRect(0, 240, 256, 16);

  const map = new THREE.CanvasTexture(c);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.anisotropy = 2;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = 2;

  return { map, emissiveMap, roughnessMap };
}

function pushQuad(
  b: MeshBucket,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  cx: number,
  cy: number,
  cz: number,
  dx: number,
  dy: number,
  dz: number,
  nx: number,
  ny: number,
  nz: number,
  u0: number,
  v0: number,
  u1: number,
  v1: number,
  r: number,
  g: number,
  bl: number,
): void {
  const base = b.pos.length / 3;
  b.pos.push(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz);
  b.norm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz, nx, ny, nz);
  b.uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
  b.col.push(r, g, bl, r, g, bl, r, g, bl, r, g, bl);
  b.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
}

function pushBox(
  b: MeshBucket,
  cx: number,
  cy: number,
  cz: number,
  sx: number,
  sy: number,
  sz: number,
  r: number,
  g: number,
  bl: number,
): void {
  const hx = sx * 0.5;
  const hy = sy * 0.5;
  const hz = sz * 0.5;
  const x0 = cx - hx;
  const x1 = cx + hx;
  const y0 = cy - hy;
  const y1 = cy + hy;
  const z0 = cz - hz;
  const z1 = cz + hz;
  pushQuad(b, x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1, 0, 0, 1, 0, 0, 1, 1, r, g, bl);
  pushQuad(b, x1, y0, z0, x0, y0, z0, x0, y1, z0, x1, y1, z0, 0, 0, -1, 0, 0, 1, 1, r, g, bl);
  pushQuad(b, x0, y0, z0, x0, y0, z1, x0, y1, z1, x0, y1, z0, -1, 0, 0, 0, 0, 1, 1, r, g, bl);
  pushQuad(b, x1, y0, z1, x1, y0, z0, x1, y1, z0, x1, y1, z1, 1, 0, 0, 0, 0, 1, 1, r, g, bl);
  pushQuad(b, x0, y1, z1, x1, y1, z1, x1, y1, z0, x0, y1, z0, 0, 1, 0, 0, 0, 1, 1, r, g, bl);
}

/** Adds an authentic hipped sloped corrugated-iron Assam-type roof with overhanging eaves */
function pushAssamSlopedRoof(
  b: MeshBucket,
  cx: number,
  baseY: number,
  cz: number,
  w: number,
  d: number,
  peakH: number,
  r: number,
  g: number,
  bl: number,
): void {
  const hw = w * 0.5 + 0.55; // overhanging Assam rain eaves
  const hd = d * 0.5 + 0.55;
  const rx0 = w >= d ? cx - hw * 0.42 : cx;
  const rx1 = w >= d ? cx + hw * 0.42 : cx;
  const rz0 = w >= d ? cz : cz - hd * 0.42;
  const rz1 = w >= d ? cz : cz + hd * 0.42;
  const py = baseY + peakH;
  const eaveY = baseY - 0.12;

  const pushTri = (
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    dx: number, dy: number, dz: number,
    shade: number,
  ) => {
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = dx - ax, vy = dy - ay, vz = dz - az;
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
    const base = b.pos.length / 3;
    b.pos.push(ax, ay, az, bx, by, bz, dx, dy, dz);
    b.norm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    b.uv.push(0, 0, 1, 0, 0.5, 1);
    b.col.push(r * shade, g * shade, bl * shade, r * shade, g * shade, bl * shade, r * shade, g * shade, bl * shade);
    b.idx.push(base, base + 1, base + 2);
  };

  if (w >= d) {
    // Ridge along X axis
    pushQuad(b, cx - hw, eaveY, cz + hd, cx + hw, eaveY, cz + hd, rx1, py, cz, rx0, py, cz, 0, 0.72, 0.69, 0, 0, 1, 1, r, g, bl);
    pushQuad(b, cx + hw, eaveY, cz - hd, cx - hw, eaveY, cz - hd, rx0, py, cz, rx1, py, cz, 0, 0.72, -0.69, 0, 0, 1, 1, r * 0.9, g * 0.9, bl * 0.9);
    pushTri(cx - hw, eaveY, cz - hd, cx - hw, eaveY, cz + hd, rx0, py, cz, 0.86);
    pushTri(cx + hw, eaveY, cz + hd, cx + hw, eaveY, cz - hd, rx1, py, cz, 0.95);
    pushBox(b, cx, py + 0.08, cz, rx1 - rx0 + 0.4, 0.18, 0.24, 0.86, 0.84, 0.78);
  } else {
    // Ridge along Z axis
    pushQuad(b, cx + hw, eaveY, cz + hd, cx + hw, eaveY, cz - hd, cx, py, rz0, cx, py, rz1, 0.69, 0.72, 0, 0, 0, 1, 1, r, g, bl);
    pushQuad(b, cx - hw, eaveY, cz - hd, cx - hw, eaveY, cz + hd, cx, py, rz1, cx, py, rz0, -0.69, 0.72, 0, 0, 0, 1, 1, r * 0.9, g * 0.9, bl * 0.9);
    pushTri(cx - hw, eaveY, cz + hd, cx + hw, eaveY, cz + hd, cx, py, rz1, 0.95);
    pushTri(cx + hw, eaveY, cz - hd, cx - hw, eaveY, cz - hd, cx, py, rz0, 0.86);
    pushBox(b, cx, py + 0.08, cz, 0.24, 0.18, rz1 - rz0 + 0.4, 0.86, 0.84, 0.78);
  }
}

/** Adds an octagonal cylindrical rooftop Sintex water tank with lid */
function pushWaterTank(
  b: MeshBucket,
  cx: number,
  baseY: number,
  cz: number,
  radius: number,
  h: number,
  r: number,
  g: number,
  bl: number,
): void {
  const segs = 8;
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const x0 = cx + Math.cos(a0) * radius;
    const z0 = cz + Math.sin(a0) * radius;
    const x1 = cx + Math.cos(a1) * radius;
    const z1 = cz + Math.sin(a1) * radius;
    const nx = Math.cos((a0 + a1) * 0.5);
    const nz = Math.sin((a0 + a1) * 0.5);
    pushQuad(b, x0, baseY, z0, x1, baseY, z1, x1, baseY + h, z1, x0, baseY + h, z0, nx, 0, nz, 0, 0, 1, 1, r, g, bl);
    // Top cap fan triangle via degenerate quad
    pushQuad(b, x0, baseY + h, z0, x1, baseY + h, z1, cx, baseY + h + 0.08, cz, cx, baseY + h + 0.08, cz, 0, 1, 0, 0, 0, 1, 1, r * 1.12, g * 1.12, bl * 1.12);
  }
}

function pushExtrudedBuilding(
  wallBucket: MeshBucket,
  roofBucket: MeshBucket,
  detailBucket: MeshBucket,
  flat: number[],
  height: number,
  style: number,
  cx: number,
  cz: number,
): void {
  const n = flat.length / 2;
  if (n < 3) return;

  // Ensure CCW winding in XZ plane for outward normals
  let signed = 0;
  for (let i = 0; i < n; i++) {
    const x0 = flat[i * 2];
    const z0 = flat[i * 2 + 1];
    const j = (i + 1) % n;
    signed += x0 * flat[j * 2 + 1] - flat[j * 2] * z0;
  }
  const reverse = signed > 0; // In Three.js Y-up, XZ positive signed area points inward for (a,b,topB,topA)

  const hSeed = hash2(cx, cz);
  // Real-world Guwahati / Pan Bazar muted facade tint palettes
  let wallHex = 0xe8dfd0;
  let roofHex = 0x737068;
  if (style === 0) {
    const pals = [0xeee4d2, 0xe3dac6, 0xded3b8, 0xd8dfd4, 0xe4cbc0, 0xd4dee3, 0xe8d9be];
    wallHex = pals[Math.floor(hSeed * pals.length) % pals.length];
    roofHex = hSeed > 0.68 ? 0x8b4a3a : hSeed > 0.35 ? 0x6f6c66 : 0x5d676d;
  } else if (style === 1) {
    const pals = [0xe8decb, 0xdfd6c7, 0xe6d4be, 0xd9d8d0, 0xe3ceba];
    wallHex = pals[Math.floor(hSeed * pals.length) % pals.length];
    roofHex = 0x6c6963;
  } else if (style === 2) {
    // Cotton University / heritage brick & cream
    wallHex = hSeed > 0.4 ? 0xd89378 : 0xf0e4cd;
    roofHex = 0x8c3c2d;
  } else if (style === 3) {
    wallHex = 0xdbe5e8;
    roofHex = 0x697278;
  } else if (style === 4) {
    const pals = [0xe2ded6, 0xd8d6cf, 0xe5d8c8, 0xd5dde0];
    wallHex = pals[Math.floor(hSeed * pals.length) % pals.length];
    roofHex = 0x74726d;
  } else {
    wallHex = 0xc9c6be;
    roofHex = 0x5c6266;
  }

  const wc = new THREE.Color(wallHex);
  const rc = new THREE.Color(roofHex);
  const vRepeat = Math.max(1, Math.round(height / 12.5));

  const awningColors = [0x2c5678, 0x8f332c, 0x2e6447, 0xb87b28, 0x4b5563];
  const awCol = new THREE.Color(awningColors[Math.floor(hSeed * awningColors.length) % awningColors.length]);

  // Walls
  let roofMinX = Infinity;
  let roofMaxX = -Infinity;
  let roofMinZ = Infinity;
  let roofMaxZ = -Infinity;
  for (let i = 0; i < n; i++) {
    const i0 = reverse ? n - 1 - i : i;
    const i1 = reverse ? n - 1 - ((i + 1) % n) : (i + 1) % n;
    const ax = flat[i0 * 2];
    const az = flat[i0 * 2 + 1];
    const bx = flat[i1 * 2];
    const bz = flat[i1 * 2 + 1];
    if (ax < roofMinX) roofMinX = ax;
    if (ax > roofMaxX) roofMaxX = ax;
    if (az < roofMinZ) roofMinZ = az;
    if (az > roofMaxZ) roofMaxZ = az;

    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.1) continue;
    const nx = -dz / len;
    const nz = dx / len;
    const uRepeat = Math.max(0.5, len / 11);

    pushQuad(
      wallBucket,
      ax,
      0,
      az,
      bx,
      0,
      bz,
      bx,
      height,
      bz,
      ax,
      height,
      az,
      nx,
      0,
      nz,
      0,
      0,
      uRepeat,
      vRepeat,
      wc.r,
      wc.g,
      wc.b,
    );

    // Vibrant shopfront awning + overhanging concrete cornice + upper balcony on Pan Bazar commercial buildings
    if (style === 1 && len >= 3.8) {
      const awY = 3.35;
      const out = 1.05;
      pushQuad(
        detailBucket,
        ax + nx * out,
        awY - 0.38,
        az + nz * out,
        bx + nx * out,
        awY - 0.38,
        bz + nz * out,
        bx,
        awY,
        bz,
        ax,
        awY,
        az,
        nx * 0.4,
        0.9,
        nz * 0.4,
        0,
        0,
        1,
        1,
        awCol.r,
        awCol.g,
        awCol.b,
      );
      // Colored signboard fascia bar right above awning
      if (len >= 5.2 && height >= 6.5) {
        const signCol = awCol.clone().multiplyScalar(0.88);
        pushQuad(
          detailBucket,
          ax + nx * 0.16,
          awY + 0.12,
          az + nz * 0.16,
          bx + nx * 0.16,
          awY + 0.12,
          bz + nz * 0.16,
          bx + nx * 0.16,
          awY + 0.92,
          bz + nz * 0.16,
          ax + nx * 0.16,
          awY + 0.92,
          az + nz * 0.16,
          nx,
          0,
          nz,
          0,
          0,
          1,
          1,
          signCol.r,
          signCol.g,
          signCol.b,
        );
      }
    }
    // Roof cornice parapet lip around upper floor buildings
    if (height >= 6.0 && len >= 4.0) {
      const pCol = wc.clone().multiplyScalar(0.82);
      pushQuad(
        detailBucket,
        ax + nx * 0.14,
        height,
        az + nz * 0.14,
        bx + nx * 0.14,
        height,
        bz + nz * 0.14,
        bx + nx * 0.14,
        height + 0.58,
        bz + nz * 0.14,
        ax + nx * 0.14,
        height + 0.58,
        az + nz * 0.14,
        nx,
        0,
        nz,
        0,
        0,
        1,
        1,
        pCol.r,
        pCol.g,
        pCol.b,
      );
    }
  }

  // Flat concrete roof slab using fan from centroid (fast & robust for all convex/star footprints)
  const rBase = roofBucket.pos.length / 3;
  roofBucket.pos.push(cx, height, cz);
  roofBucket.norm.push(0, 1, 0);
  roofBucket.uv.push(0.5, 0.5);
  roofBucket.col.push(rc.r, rc.g, rc.b);
  for (let i = 0; i < n; i++) {
    const idxP = reverse ? n - 1 - i : i;
    const px = flat[idxP * 2];
    const pz = flat[idxP * 2 + 1];
    roofBucket.pos.push(px, height, pz);
    roofBucket.norm.push(0, 1, 0);
    roofBucket.uv.push(0.5 + (px - cx) / 14, 0.5 + (pz - cz) / 14);
    roofBucket.col.push(rc.r, rc.g, rc.b);
  }
  for (let i = 0; i < n; i++) {
    const a = rBase + 1 + i;
    const b = rBase + 1 + ((i + 1) % n);
    roofBucket.idx.push(rBase, b, a);
  }

  const footW = roofMaxX - roofMinX;
  const footD = roofMaxZ - roofMinZ;

  // Zone-authentic Guwahati rooftop & vernacular architectural detailing
  const isUzanBazar = cz < -300 && cx > 60;
  const isFancyBazar = cx < -280;
  const isModernCorridor = cz > 100 || cx > 550;
  const isAssamTypeHouse = (isUzanBazar && height <= 16.5) || (style === 0 && height <= 9.2 && hSeed < 0.72);

  if (isAssamTypeHouse && footW > 4.2 && footD > 4.2) {
    // Classic Assam-Type sloped corrugated iron (CI) hipped roof (forest green / terracotta / weathered tin)
    const ciHex = hSeed > 0.64 ? 0x2a5640 : hSeed > 0.32 ? 0x913f2e : 0x5d6e76;
    const rcTop = new THREE.Color(ciHex);
    const peakH = Math.min(2.85, Math.max(1.35, Math.min(footW, footD) * 0.28));
    pushAssamSlopedRoof(detailBucket, cx, height, cz, footW * 0.94, footD * 0.94, peakH, rcTop.r, rcTop.g, rcTop.b);
  } else if (isModernCorridor && footW > 7.0 && footD > 7.0 && hSeed > 0.3) {
    // Paltan Bazar / G.S. Road modern rooftop: solar panel array + AC chiller + cylindrical Sintex water tanks
    const pv = new THREE.Color(0x163859);
    const panelCount = footW > 14 ? 3 : 2;
    for (let pi = 0; pi < panelCount; pi++) {
      const px = cx + (pi - (panelCount - 1) * 0.5) * 3.1;
      pushBox(detailBucket, px, height + 0.55, cz - footD * 0.15, 2.5, 0.16, 1.8, pv.r, pv.g, pv.b);
    }
    const tankCol = new THREE.Color(hSeed > 0.65 ? 0x163a63 : 0x1b2026);
    pushWaterTank(detailBucket, cx + footW * 0.22, height, cz + footD * 0.2, 0.66, 1.55, tankCol.r, tankCol.g, tankCol.b);
    if (hSeed > 0.55) {
      pushBox(detailBucket, cx - footW * 0.22, height + 0.65, cz + footD * 0.18, 2.1, 1.3, 1.4, 0.72, 0.74, 0.76);
    }
  } else if ((style === 1 || style === 4 || isFancyBazar) && hSeed > 0.16) {
    // Apartment blocks & commercial complexes: stair mumty + ribbed cylindrical Sintex water tanks!
    const tankHex = hSeed > 0.6 ? 0x183d6b : hSeed > 0.36 ? 0x1b2128 : 0x22624a;
    const tc = new THREE.Color(tankHex);
    const tx = cx + (hSeed - 0.5) * Math.min(3.4, footW * 0.28);
    const tz = cz + (hash2(cz, cx) - 0.5) * Math.min(3.4, footD * 0.28);
    pushWaterTank(detailBucket, tx, height, tz, 0.64, 1.52, tc.r, tc.g, tc.b);
    if (footW > 9 && footD > 8) {
      pushWaterTank(detailBucket, tx + 1.55, height, tz + 0.18, 0.58, 1.38, 0.14, 0.18, 0.22);
    }
    if (footW > 8 && footD > 8 && hSeed > 0.42) {
      const mCol = new THREE.Color(0xd8cfc0);
      pushBox(detailBucket, cx - footW * 0.16, height + 1.25, cz - footD * 0.14, 2.8, 2.5, 2.4, mCol.r, mCol.g, mCol.b);
      pushBox(detailBucket, cx - footW * 0.16, height + 2.56, cz - footD * 0.14, 3.15, 0.2, 2.75, 0.42, 0.4, 0.38);
    }
  } else if ((style === 2 || (style === 0 && hSeed > 0.72)) && footW > 5.0 && footD > 5.0) {
    // Pan Bazar heritage colonial terracotta / moss-green sloped hip roof
    const capH = style === 2 ? 2.5 : 1.75;
    const capHex = style === 2 ? 0x944030 : hSeed > 0.85 ? 0x8b4432 : 0x2f5a42;
    const midCol = new THREE.Color(capHex);
    pushAssamSlopedRoof(detailBucket, cx, height, cz, footW * 0.9, footD * 0.9, capH, midCol.r, midCol.g, midCol.b);
  }
}

function bucketToMesh(b: MeshBucket, mat: THREE.Material, receiveShadow = true): THREE.Mesh | null {
  if (b.idx.length === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.norm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
  geo.setIndex(b.idx);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = receiveShadow;
  mesh.castShadow = false;
  return mesh;
}

export interface PanBazarDressingBuild {
  group: THREE.Group;
  chunkGroups: Map<string, THREE.Group>;
  lodDetailMeshes: Array<{ centerX: number; centerZ: number; mesh: THREE.Object3D }>;
  colliders: StaticObbCollider[];
  lampBulbMat: THREE.MeshStandardMaterial;
  facadeMats: THREE.MeshStandardMaterial[];
  dispose: () => void;
}

export function buildPanBazarDressing(graph: PanBazarRoadGraph): PanBazarDressingBuild {
  const root = new THREE.Group();
  root.name = 'pan_bazar_real_dressing';
  const chunkGroups = new Map<string, THREE.Group>();
  const colliders: StaticObbCollider[] = [];
  const textures: THREE.Texture[] = [];

  const getChunkGroup = (x: number, z: number): THREE.Group => {
    const cx = Math.floor(x / CHUNK_SIZE_M);
    const cz = Math.floor(z / CHUNK_SIZE_M);
    const k = `${cx},${cz}`;
    let grp = chunkGroups.get(k);
    if (!grp) {
      grp = new THREE.Group();
      grp.name = `dress_${cx}_${cz}`;
      chunkGroups.set(k, grp);
      root.add(grp);
    }
    return grp;
  };

  // PBR Facade Materials: matte plaster + reflective glass windows + randomized emissive interior lights
  const pbrRes = makeFacadeTexture('residential');
  const pbrCom = makeFacadeTexture('commercial');
  const pbrHer = makeFacadeTexture('heritage');
  const pbrApt = makeFacadeTexture('apartment');
  textures.push(
    pbrRes.map, pbrRes.emissiveMap, pbrRes.roughnessMap,
    pbrCom.map, pbrCom.emissiveMap, pbrCom.roughnessMap,
    pbrHer.map, pbrHer.emissiveMap, pbrHer.roughnessMap,
    pbrApt.map, pbrApt.emissiveMap, pbrApt.roughnessMap,
  );

  const matRes = new THREE.MeshStandardMaterial({
    map: pbrRes.map,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: pbrRes.emissiveMap,
    emissiveIntensity: 0.08,
    roughnessMap: pbrRes.roughnessMap,
    roughness: 1.0,
    metalness: 0.08,
    envMapIntensity: 0.72,
    vertexColors: true,
  });
  const matCom = new THREE.MeshStandardMaterial({
    map: pbrCom.map,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: pbrCom.emissiveMap,
    emissiveIntensity: 0.12,
    roughnessMap: pbrCom.roughnessMap,
    roughness: 1.0,
    metalness: 0.12,
    envMapIntensity: 0.85,
    vertexColors: true,
  });
  const matHer = new THREE.MeshStandardMaterial({
    map: pbrHer.map,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: pbrHer.emissiveMap,
    emissiveIntensity: 0.08,
    roughnessMap: pbrHer.roughnessMap,
    roughness: 1.0,
    metalness: 0.06,
    envMapIntensity: 0.65,
    vertexColors: true,
  });
  const matApt = new THREE.MeshStandardMaterial({
    map: pbrApt.map,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: pbrApt.emissiveMap,
    emissiveIntensity: 0.1,
    roughnessMap: pbrApt.roughnessMap,
    roughness: 1.0,
    metalness: 0.1,
    envMapIntensity: 0.8,
    vertexColors: true,
  });
  const facadeMats = [matRes, matCom, matHer, matApt];
  const matRoof = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0.02, side: THREE.DoubleSide });
  const matDetail = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0.04, side: THREE.DoubleSide });
  const lodDetailMeshes: Array<{ centerX: number; centerZ: number; mesh: THREE.Object3D }> = [];

  // Spatial bucket of building polygons so trees/lamps never spawn inside any building
  const BLDG_CELL = 30;
  const bldgGrid = new Map<string, number[][]>();
  const registerBldgCell = (flat: number[], minX: number, maxX: number, minZ: number, maxZ: number) => {
    const cx0 = Math.floor(minX / BLDG_CELL);
    const cx1 = Math.floor(maxX / BLDG_CELL);
    const cz0 = Math.floor(minZ / BLDG_CELL);
    const cz1 = Math.floor(maxZ / BLDG_CELL);
    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cz = cz0; cz <= cz1; cz++) {
        const k = `${cx},${cz}`;
        let arr = bldgGrid.get(k);
        if (!arr) {
          arr = [];
          bldgGrid.set(k, arr);
        }
        arr.push(flat);
      }
    }
  };
  const isInsideAnyBuilding = (x: number, z: number, pad = 0.8): boolean => {
    const cx = Math.floor(x / BLDG_CELL);
    const cz = Math.floor(z / BLDG_CELL);
    const arr = bldgGrid.get(`${cx},${cz}`);
    if (!arr) return false;
    for (const flat of arr) {
      if (
        pointInFlatPoly(x, z, flat) ||
        pointInFlatPoly(x + pad, z, flat) ||
        pointInFlatPoly(x - pad, z, flat) ||
        pointInFlatPoly(x, z + pad, flat) ||
        pointInFlatPoly(x, z - pad, flat)
      ) {
        return true;
      }
    }
    return false;
  };
  const isInsideWater = (x: number, z: number): boolean => {
    for (const wp of graph.waterPolys) {
      if (wp.points.length >= 3 && pointInPoly2D(x, z, wp.points)) return true;
    }
    return false;
  };

  // 1. Build real Overture Pan Bazar buildings into 500m chunks
  interface BldgChunkBuckets {
    cx: number;
    cz: number;
    res: MeshBucket;
    com: MeshBucket;
    her: MeshBucket;
    apt: MeshBucket;
    roof: MeshBucket;
    detail: MeshBucket;
  }
  const bBuckets = new Map<string, BldgChunkBuckets>();
  const getBldgBucket = (x: number, z: number): BldgChunkBuckets => {
    const cx = Math.floor(x / CHUNK_SIZE_M);
    const cz = Math.floor(z / CHUNK_SIZE_M);
    const k = `${cx},${cz}`;
    let bb = bBuckets.get(k);
    if (!bb) {
      bb = {
        cx,
        cz,
        res: emptyBucket(),
        com: emptyBucket(),
        her: emptyBucket(),
        apt: emptyBucket(),
        roof: emptyBucket(),
        detail: emptyBucket(),
      };
      bBuckets.set(k, bb);
    }
    return bb;
  };

  for (const [flat, height, style] of PAN_BAZAR_BUILDINGS) {
    const n = flat.length / 2;
    if (n < 3) continue;
    let sx = 0;
    let sz = 0;
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (let i = 0; i < n; i++) {
      const x = flat[i * 2];
      const z = flat[i * 2 + 1];
      sx += x;
      sz += z;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
    const cx = sx / n;
    const cz = sz / n;
    // Strip any OSM building overlapping the NFR double-track rail corridor, OHE masts, or GHY station platforms
    let hitsRail = isPointOnRailCorridor(cx, cz, 11.5);
    if (!hitsRail) {
      for (let i = 0; i < n; i++) {
        if (isPointOnRailCorridor(flat[i * 2], flat[i * 2 + 1], 10.5)) {
          hitsRail = true;
          break;
        }
      }
    }
    if (!hitsRail) {
      // Also catch large wide buildings straddling tracks between vertices
      const midPairs = [
        [minX, minZ],
        [maxX, minZ],
        [maxX, maxZ],
        [minX, maxZ],
        [(minX + maxX) * 0.5, minZ],
        [(minX + maxX) * 0.5, maxZ],
        [minX, (minZ + maxZ) * 0.5],
        [maxX, (minZ + maxZ) * 0.5],
      ];
      for (const [px, pz] of midPairs) {
        if (isPointOnRailCorridor(px, pz, 10.5)) {
          hitsRail = true;
          break;
        }
      }
    }
    if (hitsRail) continue;

    const bb = getBldgBucket(cx, cz);
    const wallB = style === 1 ? bb.com : style === 2 ? bb.her : style === 4 ? bb.apt : bb.res;
    pushExtrudedBuilding(wallB, bb.roof, bb.detail, flat, height, style, cx, cz);
    registerBldgCell(flat, minX - 1.5, maxX + 1.5, minZ - 1.5, maxZ + 1.5);

    // Compact solid collision box safely clamped off drivable roads & bridge approaches
    const colX = (minX + maxX) * 0.5;
    const colZ = (minZ + maxZ) * 0.5;
    const bldgClr = getRoadAndBridgeClearance(graph, colX, colZ);
    const roadSafe = (bldgClr.minRoadGap - 0.85) / Math.SQRT2;
    const bridgeSafe =
      bldgClr.minBridgeGap > 4.6 ? (bldgClr.minBridgeGap - 4.6) / Math.SQRT2 : 0;
    let hw = Math.min(roadSafe, Math.max(0.4, (maxX - minX) * 0.44));
    let hl = Math.min(roadSafe, Math.max(0.4, (maxZ - minZ) * 0.44));
    if (bldgClr.minRoadGap < 18 && bldgClr.minBridgeGap < 28) {
      hw = Math.min(hw, bridgeSafe);
      hl = Math.min(hl, bridgeSafe);
    }
    // Verify no corner or edge midpoint pinches a curved road or bridge approach
    let scale = 1.0;
    if (hw > 0.35 && hl > 0.35) {
      while (scale >= 0.2) {
        const thw = hw * scale;
        const thl = hl * scale;
        let ok = true;
        const pts: Array<[number, number]> = [
          [colX - thw, colZ - thl],
          [colX + thw, colZ - thl],
          [colX + thw, colZ + thl],
          [colX - thw, colZ + thl],
          [colX, colZ - thl],
          [colX, colZ + thl],
          [colX - thw, colZ],
          [colX + thw, colZ],
        ];
        for (const [px, pz] of pts) {
          const pc = getRoadAndBridgeClearance(graph, px, pz);
          if (pc.minRoadGap < 0.6 || (pc.minRoadGap < 4.6 && pc.minBridgeGap < 4.6)) {
            ok = false;
            break;
          }
        }
        if (ok) break;
        scale -= 0.15;
      }
      hw *= scale;
      hl *= scale;
    }
    if (scale >= 0.2 && hw > 0.35 && hl > 0.35 && bldgClr.minBridgeGap > 4.6) {
      colliders.push({
        x: colX,
        z: colZ,
        yaw: 0,
        hw,
        hl,
        minY: 0,
        maxY: height,
        kind: 'building',
      });
    }
  }

  for (const [k, bb] of bBuckets.entries()) {
    const centerX = (bb.cx + 0.5) * CHUNK_SIZE_M;
    const centerZ = (bb.cz + 0.5) * CHUNK_SIZE_M;
    const grp = chunkGroups.get(k) || getChunkGroup(centerX, centerZ);
    for (const [bucket, mat, isDetail] of [
      [bb.res, matRes, false],
      [bb.com, matCom, false],
      [bb.her, matHer, false],
      [bb.apt, matApt, false],
      [bb.roof, matRoof, false],
      [bb.detail, matDetail, true],
    ] as const) {
      const m = bucketToMesh(bucket, mat, true);
      if (m) {
        m.geometry.computeBoundingSphere();
        m.frustumCulled = true;
        grp.add(m);
        if (isDetail) lodDetailMeshes.push({ centerX, centerZ, mesh: m });
      }
    }
  }

  // 2. Roadside streetlamps strictly outside road surface (zero poles on any road!)
  // 2. Roadside streetlamps, trees, vendors & shopping-district props strictly outside road surface
  const lampTransforms: Array<{ x: number; z: number; yaw: number }> = [];
  const treeTransforms: Array<{ x: number; z: number; scale: number; tint: number }> = [];
  const stallTransforms: Array<{ x: number; z: number; yaw: number; tint: number }> = [];
  const cartTransforms: Array<{ x: number; z: number; yaw: number; tint: number }> = [];
  const benchTransforms: Array<{ x: number; z: number; yaw: number }> = [];
  const planterTransforms: Array<{ x: number; z: number }> = [];
  const binTransforms: Array<{ x: number; z: number; yaw: number; isGreen: boolean }> = [];

  const canPlaceProp = (x: number, z: number, minPad: number): boolean => {
    if (
      x < graph.bounds.minX - 30 ||
      x > graph.bounds.maxX + 30 ||
      z < graph.bounds.minZ - 30 ||
      z > graph.bounds.maxZ + 30
    ) {
      return false;
    }
    if (isPointOnRailCorridor(x, z, 8.2 + minPad)) return false;
    const clr = getRoadAndBridgeClearance(graph, x, z);
    if (clr.minRoadGap < minPad + 1.2 || clr.minBridgeGap < 6.5) return false;
    const r0 = graph.sampleRideHeight(x, z, 0);
    if (r0.onRoad) return false;
    const offsets = [
      [minPad, 0],
      [-minPad, 0],
      [0, minPad],
      [0, -minPad],
    ];
    for (const [ox, oz] of offsets) {
      if (graph.sampleRideHeight(x + ox, z + oz, 0).onRoad) return false;
    }
    // Keep clear underneath/beside elevated bridge decks
    if (graph.sampleRideHeight(x, z, 7.0).onBridge) return false;
    if (isInsideWater(x, z)) return false;
    if (isInsideAnyBuilding(x, z, minPad * 0.8)) return false;
    return true;
  };

  for (const sp of graph.spans) {
    if (sp.walkOnly || sp.isBridge) continue;
    const isMain = sp.highway === 'primary' || sp.highway === 'secondary' || sp.highway === 'tertiary';
    const isRes = sp.highway === 'residential';
    if (!isMain && !isRes) continue;
    const pts = sp.trimmedPoints;
    if (pts.length < 2 || sp.length < 22) continue;

    const lampStep = isMain ? 38 : 65;
    let accum = 12;
    let lampSide = sp.wayId % 2 === 0 ? 1 : -1;
    let treeSide = -lampSide;
    let treeAccum = 18;
    let propAccum = 10;
    let propSide = sp.wayId % 2 === 0 ? -1 : 1;

    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const segLen = Math.hypot(b.x - a.x, b.z - a.z);
      if (segLen < 0.5) continue;
      const dx = (b.x - a.x) / segLen;
      const dz = (b.z - a.z) / segLen;
      const nx = -dz;
      const nz = dx;

      let d = 0;
      const propStep = isMain ? 24 : 58;
      while (d < segLen) {
        const nextLamp = lampStep - accum;
        const nextTree = (isMain ? 34 : 52) - treeAccum;
        const nextProp = propStep - propAccum;
        const step = Math.min(nextLamp, nextTree, nextProp);
        if (d + step > segLen) {
          accum += segLen - d;
          treeAccum += segLen - d;
          propAccum += segLen - d;
          break;
        }
        d += step;
        accum += step;
        treeAccum += step;
        propAccum += step;
        const t = d / segLen;
        const px = a.x + (b.x - a.x) * t;
        const pz = a.z + (b.z - a.z) * t;
        const hw = (a.w + (b.w - a.w) * t) * 0.5;

        if (accum >= lampStep - 0.01) {
          accum = 0;
          const off = hw + 1.25;
          const lx = px + nx * lampSide * off;
          const lz = pz + nz * lampSide * off;
          if (canPlaceProp(lx, lz, 0.55) && lampTransforms.length < 480) {
            const yaw = Math.atan2(-nx * lampSide, -nz * lampSide);
            lampTransforms.push({ x: lx, z: lz, yaw });
            colliders.push({ x: lx, z: lz, yaw: 0, hw: 0.24, hl: 0.24, minY: 0, maxY: 6.2, kind: 'pole' });
          }
          lampSide *= -1;
        }
        if (treeAccum >= (isMain ? 34 : 52) - 0.01) {
          treeAccum = 0;
          const off = hw + 3.4 + hash2(px, pz) * 2.2;
          const tx = px + nx * treeSide * off;
          const tz = pz + nz * treeSide * off;
          if (canPlaceProp(tx, tz, 1.3) && treeTransforms.length < 520) {
            const h = hash2(tx, tz);
            treeTransforms.push({
              x: tx,
              z: tz,
              scale: 0.8 + h * 0.65,
              tint: h > 0.88 ? 2 : h > 0.45 ? 1 : 0, // occasional Krishnachura/Gulmohar orange!
            });
            colliders.push({ x: tx, z: tz, yaw: 0, hw: 0.42, hl: 0.42, minY: 0, maxY: 5.5, kind: 'pillar' });
          }
          treeSide *= -1;
        }
        if (propAccum >= propStep - 0.01) {
          propAccum = 0;
          // Concentrate bustling vendor stalls & thela carts in central Pan Bazar shopping zone
          const distCore = Math.hypot(px - 180, pz + 160);
          const inMarketCore = distCore < 950;
          const roll = hash2(px * 1.3, pz * 1.7);
          const facingRoadYaw = Math.atan2(-nx * propSide, -nz * propSide);

          if (isMain && inMarketCore && roll < 0.36 && stallTransforms.length < 180) {
            const off = hw + 2.45;
            const sx = px + nx * propSide * off;
            const sz = pz + nz * propSide * off;
            if (canPlaceProp(sx, sz, 1.35)) {
              stallTransforms.push({ x: sx, z: sz, yaw: facingRoadYaw, tint: Math.floor(roll * 14) % 5 });
              colliders.push({ x: sx, z: sz, yaw: facingRoadYaw, hw: 1.25, hl: 0.78, minY: 0, maxY: 2.5, kind: 'building' });
            }
          } else if (isMain && roll < 0.68 && cartTransforms.length < 220) {
            const off = hw + 1.95;
            const cx = px + nx * propSide * off;
            const cz = pz + nz * propSide * off;
            if (canPlaceProp(cx, cz, 0.95)) {
              cartTransforms.push({ x: cx, z: cz, yaw: facingRoadYaw + Math.PI * 0.5, tint: Math.floor(roll * 17) % 5 });
              colliders.push({ x: cx, z: cz, yaw: facingRoadYaw + Math.PI * 0.5, hw: 0.85, hl: 0.5, minY: 0, maxY: 1.8, kind: 'building' });
            }
          } else if (roll < 0.84 && benchTransforms.length < 160) {
            const off = hw + 1.65;
            const bx = px + nx * propSide * off;
            const bz = pz + nz * propSide * off;
            if (canPlaceProp(bx, bz, 0.75)) {
              benchTransforms.push({ x: bx, z: bz, yaw: facingRoadYaw });
            }
          } else if (isMain && planterTransforms.length < 220) {
            const off = hw + 1.35;
            const fx = px + nx * propSide * off;
            const fz = pz + nz * propSide * off;
            if (canPlaceProp(fx, fz, 0.55)) {
              planterTransforms.push({ x: fx, z: fz });
            }
          }

          // Municipal twin bins near main-road lamps/vendors
          if (isMain && roll > 0.55 && binTransforms.length < 180) {
            const off = hw + 1.2;
            const gx = px + nx * -propSide * off;
            const gz = pz + nz * -propSide * off;
            if (canPlaceProp(gx, gz, 0.4)) {
              binTransforms.push({ x: gx, z: gz, yaw: facingRoadYaw, isGreen: roll > 0.76 });
            }
          }
          propSide *= -1;
        }
      }
    }
  }

  // Ring Digholi Pukhuri & OSM ponds with lush Guwahati shade trees + solid perimeter fences
  const fenceSpanTransforms: Array<{ x: number; z: number; yaw: number; len: number }> = [];
  const fencePicketTransforms: Array<{ x: number; z: number; yaw: number }> = [];
  const fencePierTransforms: Array<{ x: number; z: number; yaw: number }> = [];

  for (const wp of graph.waterPolys) {
    if (wp.points.length < 4) continue;
    const pts = wp.points;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const segLen = Math.hypot(dx, dz);
      if (segLen < 0.8) continue;

      // Compute outward normal pointing strictly away from water interior
      let nx = -dz / segLen;
      let nz = dx / segLen;
      const rawMx = (a.x + b.x) * 0.5;
      const rawMz = (a.z + b.z) * 0.5;
      if (isInsideWater(rawMx + nx * 1.2, rawMz + nz * 1.2)) {
        nx = -nx;
        nz = -nz;
      }

      // Shade trees spaced cleanly outside the bank
      if (i % 3 === 0) {
        const tx = a.x + nx * 5.2;
        const tz = a.z + nz * 5.2;
        if (canPlaceProp(tx, tz, 1.2) && treeTransforms.length < 620) {
          const h = hash2(tx, tz);
          treeTransforms.push({ x: tx, z: tz, scale: 0.95 + h * 0.7, tint: h > 0.78 ? 2 : h > 0.4 ? 1 : 0 });
          colliders.push({ x: tx, z: tz, yaw: 0, hw: 0.45, hl: 0.45, minY: 0, maxY: 6.0, kind: 'pillar' });
        }
      }

      // Subdivide long water edges into ~10m spans for tight collision & clean brick piers
      const subCount = Math.max(1, Math.ceil(segLen / 10.5));
      for (let s = 0; s < subCount; s++) {
        const t0 = s / subCount;
        const t1 = (s + 1) / subCount;
        const sx0 = a.x + dx * t0 + nx * 0.55;
        const sz0 = a.z + dz * t0 + nz * 0.55;
        const sx1 = a.x + dx * t1 + nx * 0.55;
        const sz1 = a.z + dz * t1 + nz * 0.55;
        const mx = (sx0 + sx1) * 0.5;
        const mz = (sz0 + sz1) * 0.5;
        const spanLen = Math.hypot(sx1 - sx0, sz1 - sz0);
        if (spanLen < 0.7) continue;
        // Skip if a drivable street directly covers the midpoint or ends
        if (graph.sampleRideHeight(mx, mz, 0).onRoad) continue;
        const yaw = Math.atan2(sx1 - sx0, sz1 - sz0);
        const fHw = 0.42;
        const fHl = spanLen * 0.5 + 0.2;
        const fCos = Math.cos(yaw);
        const fSin = Math.sin(yaw);
        let fenceClear = true;
        const fLocals: Array<[number, number]> = [
          [0, 0],
          [-fHw, -fHl],
          [fHw, -fHl],
          [fHw, fHl],
          [-fHw, fHl],
          [0, -fHl],
          [0, fHl],
          [-fHw, 0],
          [fHw, 0],
        ];
        for (const [lx, lz] of fLocals) {
          const wx = mx + lx * fCos + lz * fSin;
          const wz = mz - lx * fSin + lz * fCos;
          const fc = getRoadAndBridgeClearance(graph, wx, wz);
          if (fc.minRoadGap < 0.5 || (fc.minRoadGap < 4.6 && fc.minBridgeGap < 4.6)) {
            fenceClear = false;
            break;
          }
        }
        fenceSpanTransforms.push({ x: mx, z: mz, yaw, len: spanLen });
        if (fenceClear) {
          colliders.push({ x: mx, z: mz, yaw, hw: fHw, hl: fHl, minY: 0, maxY: 2.2, kind: 'building' });
        }
        fencePierTransforms.push({ x: sx0, z: sz0, yaw });
        const pickets = Math.max(1, Math.floor(spanLen / 1.8));
        for (let pIdx = 1; pIdx < pickets; pIdx++) {
          const pt = pIdx / pickets;
          fencePicketTransforms.push({
            x: sx0 + (sx1 - sx0) * pt,
            z: sz0 + (sz1 - sz0) * pt,
            yaw,
          });
        }
      }
    }
  }

  // Render continuous wrought-iron & brick pond boundary fences (4 draw calls total!)
  if (fenceSpanTransforms.length > 0) {
    const brickMat = new THREE.MeshStandardMaterial({ color: 0x9b4d3a, roughness: 0.92, metalness: 0.0 });
    const creamCapMat = new THREE.MeshStandardMaterial({ color: 0xeae0cf, roughness: 0.9, metalness: 0.0 });
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x262d33, roughness: 0.65, metalness: 0.45 });

    const plinthGeo = new THREE.BoxGeometry(0.42, 0.55, 1);
    plinthGeo.translate(0, 0.275, 0);
    const railGeo = new THREE.BoxGeometry(0.09, 0.07, 1);
    const topRailGeo = railGeo.clone();
    topRailGeo.translate(0, 1.58, 0);
    const midRailGeo = railGeo.clone();
    midRailGeo.translate(0, 0.88, 0);

    const plinths = new THREE.InstancedMesh(plinthGeo, brickMat, fenceSpanTransforms.length);
    const topRails = new THREE.InstancedMesh(topRailGeo, ironMat, fenceSpanTransforms.length);
    const midRails = new THREE.InstancedMesh(midRailGeo, ironMat, fenceSpanTransforms.length);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const p = new THREE.Vector3();
    const sc = new THREE.Vector3();
    const yAxis = new THREE.Vector3(0, 1, 0);

    fenceSpanTransforms.forEach((ft, idx) => {
      q.setFromAxisAngle(yAxis, ft.yaw);
      p.set(ft.x, 0, ft.z);
      sc.set(1, 1, ft.len);
      m4.compose(p, q, sc);
      plinths.setMatrixAt(idx, m4);
      topRails.setMatrixAt(idx, m4);
      midRails.setMatrixAt(idx, m4);
    });
    plinths.instanceMatrix.needsUpdate = true;
    topRails.instanceMatrix.needsUpdate = true;
    midRails.instanceMatrix.needsUpdate = true;
    plinths.computeBoundingSphere();
    topRails.computeBoundingSphere();
    midRails.computeBoundingSphere();
    root.add(plinths, topRails, midRails);

    if (fencePierTransforms.length > 0) {
      const pierGeo = new THREE.BoxGeometry(0.62, 1.85, 0.62);
      pierGeo.translate(0, 0.925, 0);
      const capGeo = new THREE.BoxGeometry(0.76, 0.14, 0.76);
      capGeo.translate(0, 1.92, 0);
      const piers = new THREE.InstancedMesh(pierGeo, brickMat, fencePierTransforms.length);
      const caps = new THREE.InstancedMesh(capGeo, creamCapMat, fencePierTransforms.length);
      sc.set(1, 1, 1);
      fencePierTransforms.forEach((pt, idx) => {
        q.setFromAxisAngle(yAxis, pt.yaw);
        p.set(pt.x, 0, pt.z);
        m4.compose(p, q, sc);
        piers.setMatrixAt(idx, m4);
        caps.setMatrixAt(idx, m4);
      });
      piers.instanceMatrix.needsUpdate = true;
      caps.instanceMatrix.needsUpdate = true;
      piers.computeBoundingSphere();
      caps.computeBoundingSphere();
      root.add(piers, caps);
    }

    if (fencePicketTransforms.length > 0) {
      const picketGeo = new THREE.BoxGeometry(0.06, 1.15, 0.06);
      picketGeo.translate(0, 1.08, 0);
      const pickets = new THREE.InstancedMesh(picketGeo, ironMat, fencePicketTransforms.length);
      sc.set(1, 1, 1);
      fencePicketTransforms.forEach((pt, idx) => {
        q.setFromAxisAngle(yAxis, pt.yaw);
        p.set(pt.x, 0, pt.z);
        m4.compose(p, q, sc);
        pickets.setMatrixAt(idx, m4);
      });
      pickets.instanceMatrix.needsUpdate = true;
      pickets.computeBoundingSphere();
      root.add(pickets);
    }
  }

  // Place a visible exterior War Memorial obelisk landmark on the north bank beside the TRUE Dighalipukhuri Tank
  const polyAreaAbs = (pts: Array<{ x: number; z: number }>): number => {
    let area = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      area += a.x * b.z - b.x * a.z;
    }
    return Math.abs(area) * 0.5;
  };
  const largestPond = [...graph.waterPolys].sort((a, b) => polyAreaAbs(b.points) - polyAreaAbs(a.points))[0];
  if (largestPond && largestPond.points.length >= 4) {
    let placedMem = false;
    // Order pond vertices north-first (lowest z) so the monument sits on the real War Memorial north bank
    const northFirst = largestPond.points
      .map((p, idx) => ({ idx, z: p.z }))
      .sort((u, v) => u.z - v.z)
      .map((e) => e.idx);
    for (const dist of [7.5, 11.5, 15.5, 19.5]) {
      if (placedMem) break;
      for (const i of northFirst) {
        const a = largestPond.points[i];
        const b = largestPond.points[(i + 1) % largestPond.points.length];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const len = Math.hypot(dx, dz) || 1;
        let nx = -dz / len;
        let nz = dx / len;
        if (isInsideWater(a.x + nx * 2.5, a.z + nz * 2.5)) {
          nx = -nx;
          nz = -nz;
        }
        const mx = a.x + nx * dist;
        const mz = a.z + nz * dist;
        if (!canPlaceProp(mx, mz, 3.8)) continue;
        // Double check clear of pond edge
        if (isInsideWater(mx, mz)) continue;
        const memGrp = new THREE.Group();
        memGrp.position.set(mx, 0, mz);
        const yaw = Math.atan2(nx, nz);
        memGrp.rotation.y = yaw;

        const deck = new THREE.Mesh(
          new THREE.BoxGeometry(6.8, 0.34, 6.8),
          new THREE.MeshStandardMaterial({ color: 0xb47963, roughness: 0.94, metalness: 0.0 }),
        );
        deck.position.y = 0.17;
        memGrp.add(deck);
        const plinth = new THREE.Mesh(
          new THREE.BoxGeometry(4.4, 0.65, 4.4),
          new THREE.MeshStandardMaterial({ color: 0x3b4046, roughness: 0.72, metalness: 0.12 }),
        );
        plinth.position.y = 0.66;
        memGrp.add(plinth);
        const tier = new THREE.Mesh(
          new THREE.BoxGeometry(3.1, 0.75, 3.1),
          new THREE.MeshStandardMaterial({ color: 0xefe7d8, roughness: 0.9, metalness: 0.0 }),
        );
        tier.position.y = 1.36;
        memGrp.add(tier);
        const obelisk = new THREE.Mesh(
          new THREE.CylinderGeometry(0.45, 0.98, 7.6, 4),
          new THREE.MeshStandardMaterial({ color: 0x363b40, roughness: 0.68, metalness: 0.15 }),
        );
        obelisk.rotation.y = Math.PI / 4;
        obelisk.position.y = 5.5;
        memGrp.add(obelisk);
        const bowl = new THREE.Mesh(
          new THREE.CylinderGeometry(0.5, 0.28, 0.34, 10),
          new THREE.MeshStandardMaterial({ color: 0xd4a238, roughness: 0.35, metalness: 0.75 }),
        );
        bowl.position.set(0, 1.85, 2.0);
        memGrp.add(bowl);
        const flame = new THREE.Mesh(
          new THREE.ConeGeometry(0.22, 0.65, 8),
          new THREE.MeshBasicMaterial({ color: 0xffa726 }),
        );
        flame.position.set(0, 2.3, 2.0);
        memGrp.add(flame);

        const signCanvas = document.createElement('canvas');
        signCanvas.width = 512;
        signCanvas.height = 128;
        const sctx = signCanvas.getContext('2d')!;
        sctx.fillStyle = '#5c2420';
        sctx.fillRect(0, 0, 512, 128);
        sctx.strokeStyle = '#f2cf7c';
        sctx.lineWidth = 8;
        sctx.strokeRect(8, 8, 496, 112);
        sctx.fillStyle = '#fff5e0';
        sctx.font = 'bold 40px system-ui, sans-serif';
        sctx.textAlign = 'center';
        sctx.textBaseline = 'middle';
        sctx.fillText('WAR MEMORIAL', 256, 48);
        sctx.fillStyle = '#f2cf7c';
        sctx.font = '600 22px system-ui, sans-serif';
        sctx.fillText('DIGHALIPUKHURI · AMAR JAWAN', 256, 92);
        const signTex = new THREE.CanvasTexture(signCanvas);
        signTex.colorSpace = THREE.SRGBColorSpace;
        textures.push(signTex);
        const sign = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.96, 0.16), new THREE.MeshBasicMaterial({ map: signTex }));
        sign.position.set(0, 1.9, 3.35);
        memGrp.add(sign);

        root.add(memGrp);
        colliders.push({ x: mx, z: mz, yaw, hw: 2.6, hl: 2.6, minY: 0, maxY: 9.5, kind: 'pillar' });
        placedMem = true;
        break;
      }
    }
  }


  // Render streetlamps with InstancedMesh (2 draw calls total!)
  const lampBulbMat = new THREE.MeshStandardMaterial({
    color: 0xe6e0cf,
    emissive: 0xffd28a,
    emissiveIntensity: 0.15,
    roughness: 0.85,
    metalness: 0.0,
  });
  if (lampTransforms.length > 0) {
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x3b4046, roughness: 0.88, metalness: 0.15 });
    const poleGeo = new THREE.CylinderGeometry(0.08, 0.13, 6.2, 6);
    poleGeo.translate(0, 3.1, 0);
    const armGeo = new THREE.BoxGeometry(0.1, 0.1, 1.45);
    armGeo.translate(0, 6.18, 0.65);
    const bulbGeo = new THREE.BoxGeometry(0.28, 0.12, 0.44);
    bulbGeo.translate(0, 6.08, 1.25);

    const poles = new THREE.InstancedMesh(poleGeo, poleMat, lampTransforms.length);
    const arms = new THREE.InstancedMesh(armGeo, poleMat, lampTransforms.length);
    const bulbs = new THREE.InstancedMesh(bulbGeo, lampBulbMat, lampTransforms.length);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const p = new THREE.Vector3();
    const s = new THREE.Vector3(1, 1, 1);
    const yAxis = new THREE.Vector3(0, 1, 0);
    lampTransforms.forEach((lt, idx) => {
      q.setFromAxisAngle(yAxis, lt.yaw);
      p.set(lt.x, 0, lt.z);
      m4.compose(p, q, s);
      poles.setMatrixAt(idx, m4);
      arms.setMatrixAt(idx, m4);
      bulbs.setMatrixAt(idx, m4);
    });
    poles.instanceMatrix.needsUpdate = true;
    arms.instanceMatrix.needsUpdate = true;
    bulbs.instanceMatrix.needsUpdate = true;
    poles.computeBoundingSphere();
    arms.computeBoundingSphere();
    bulbs.computeBoundingSphere();
    root.add(poles, arms, bulbs);
  }

  // Render composite tropical Guwahati Banyan & Gulmohar (Krishnachura) trees with InstancedMesh!
  if (treeTransforms.length > 0) {
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x524030, roughness: 0.96, metalness: 0.0 });
    const crownMat = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0.0 });
    const rootMat = new THREE.MeshStandardMaterial({ color: 0x624e3a, roughness: 0.95, metalness: 0.0 });

    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.42, 3.8, 7);
    trunkGeo.translate(0, 1.9, 0);
    // Broad main canopy + layered sub-canopy lobe for lush spreading silhouettes
    const crownGeo = new THREE.DodecahedronGeometry(2.75, 1);
    crownGeo.scale(1.38, 0.68, 1.38);
    crownGeo.translate(0, 4.95, 0);
    const subCrownGeo = new THREE.DodecahedronGeometry(1.95, 1);
    subCrownGeo.scale(1.2, 0.72, 1.2);
    subCrownGeo.translate(1.35, 5.65, -0.8);
    // Hanging banyan aerial roots descending around the trunk
    const aerialGeo = new THREE.CylinderGeometry(0.035, 0.045, 3.4, 4);
    aerialGeo.translate(1.2, 2.25, 0.55);

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeTransforms.length);
    const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeTransforms.length);
    const subCrowns = new THREE.InstancedMesh(subCrownGeo, crownMat, treeTransforms.length);
    const banyanList = treeTransforms.filter((t) => t.tint === 0);
    const aerials =
      banyanList.length > 0 ? new THREE.InstancedMesh(aerialGeo, rootMat, banyanList.length * 2) : null;

    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const p = new THREE.Vector3();
    const sc = new THREE.Vector3();
    const col = new THREE.Color();
    const yAxis = new THREE.Vector3(0, 1, 0);
    // Deep banyan green, lush monsoon neem green, vivid scarlet-orange Gulmohar (Krishnachura)!
    const foliagePalette = [0x265229, 0x3b6c33, 0xd8431c];
    const subPalette = [0x336634, 0x487d3a, 0xf2642a];
    let aIdx = 0;
    treeTransforms.forEach((tt, idx) => {
      q.setFromAxisAngle(yAxis, (idx * 1.9) % (Math.PI * 2));
      p.set(tt.x, 0, tt.z);
      sc.set(tt.scale, tt.scale * (0.9 + (idx % 3) * 0.09), tt.scale);
      m4.compose(p, q, sc);
      trunks.setMatrixAt(idx, m4);
      crowns.setMatrixAt(idx, m4);
      subCrowns.setMatrixAt(idx, m4);
      col.setHex(foliagePalette[tt.tint] ?? 0x265229);
      crowns.setColorAt(idx, col);
      col.setHex(subPalette[tt.tint] ?? 0x336634);
      subCrowns.setColorAt(idx, col);
      if (aerials && tt.tint === 0) {
        aerials.setMatrixAt(aIdx++, m4);
        q.setFromAxisAngle(yAxis, (idx * 1.9 + Math.PI * 0.85) % (Math.PI * 2));
        m4.compose(p, q, sc);
        aerials.setMatrixAt(aIdx++, m4);
      }
    });
    trunks.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
    subCrowns.instanceMatrix.needsUpdate = true;
    if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
    if (subCrowns.instanceColor) subCrowns.instanceColor.needsUpdate = true;
    trunks.computeBoundingSphere();
    crowns.computeBoundingSphere();
    subCrowns.computeBoundingSphere();
    root.add(trunks, crowns, subCrowns);
    if (aerials) {
      aerials.count = aIdx;
      aerials.instanceMatrix.needsUpdate = true;
      aerials.computeBoundingSphere();
      root.add(aerials);
    }
  }

  // Render Pan Bazar bustling tea/street-food stalls with painted fascia & 3 warm hanging bulbs!
  const stallPalette = [0x8f332c, 0x25567b, 0x2c6647, 0xb87624, 0x5c3e6b];
  if (stallTransforms.length > 0) {
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x7b5d42, roughness: 0.94, metalness: 0.0 });
    const postMat = new THREE.MeshStandardMaterial({ color: 0x444b52, roughness: 0.72, metalness: 0.35 });
    const roofMat = new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0.08 });
    const baseGeo = new THREE.BoxGeometry(2.5, 1.05, 1.45);
    baseGeo.translate(0, 0.525, 0);
    const backGeo = new THREE.BoxGeometry(2.46, 0.95, 0.14);
    backGeo.translate(0, 1.5, -0.64);
    const postGeo = new THREE.BoxGeometry(0.08, 2.35, 0.08);
    postGeo.translate(0, 1.175, 0);
    const roofGeo = new THREE.BoxGeometry(3.05, 0.12, 2.18);
    roofGeo.rotateX(0.14);
    roofGeo.translate(0, 2.42, 0.08);
    const fasciaGeo = new THREE.BoxGeometry(2.8, 0.28, 0.08);
    fasciaGeo.translate(0, 2.28, 1.02);
    const bulbGeo = new THREE.SphereGeometry(0.095, 6, 6);

    const bases = new THREE.InstancedMesh(baseGeo, baseMat, stallTransforms.length);
    const backs = new THREE.InstancedMesh(backGeo, roofMat, stallTransforms.length);
    const roofs = new THREE.InstancedMesh(roofGeo, roofMat, stallTransforms.length);
    const fascias = new THREE.InstancedMesh(fasciaGeo, roofMat, stallTransforms.length);
    const bulbs = new THREE.InstancedMesh(bulbGeo, lampBulbMat, stallTransforms.length * 3);
    const posts = new THREE.InstancedMesh(postGeo, postMat, stallTransforms.length * 4);
    const m4 = new THREE.Matrix4();
    const pm4 = new THREE.Matrix4();
    const bm4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const pos = new THREE.Vector3();
    const pOff = new THREE.Vector3();
    const bOff = new THREE.Vector3();
    const sc = new THREE.Vector3(1, 1, 1);
    const yAxis = new THREE.Vector3(0, 1, 0);
    const col = new THREE.Color();
    const cornerOffsets = [
      [-1.18, -0.65],
      [1.18, -0.65],
      [-1.18, 0.65],
      [1.18, 0.65],
    ];
    const bulbOffsets = [-0.95, 0, 0.95];
    stallTransforms.forEach((st, idx) => {
      q.setFromAxisAngle(yAxis, st.yaw);
      pos.set(st.x, 0, st.z);
      m4.compose(pos, q, sc);
      bases.setMatrixAt(idx, m4);
      backs.setMatrixAt(idx, m4);
      roofs.setMatrixAt(idx, m4);
      fascias.setMatrixAt(idx, m4);
      col.setHex(stallPalette[st.tint] ?? 0x8f332c);
      roofs.setColorAt(idx, col);
      backs.setColorAt(idx, col);
      fascias.setColorAt(idx, col);
      bulbOffsets.forEach((bx, bIdx) => {
        bOff.set(bx, 2.04 - (bIdx === 1 ? 0.12 : 0), 0.72).applyQuaternion(q).add(pos);
        bm4.compose(bOff, q, sc);
        bulbs.setMatrixAt(idx * 3 + bIdx, bm4);
      });
      cornerOffsets.forEach(([ox, oz], cIdx) => {
        pOff.set(ox, 0, oz).applyQuaternion(q).add(pos);
        pm4.compose(pOff, q, sc);
        posts.setMatrixAt(idx * 4 + cIdx, pm4);
      });
    });
    bases.instanceMatrix.needsUpdate = true;
    backs.instanceMatrix.needsUpdate = true;
    roofs.instanceMatrix.needsUpdate = true;
    fascias.instanceMatrix.needsUpdate = true;
    bulbs.instanceMatrix.needsUpdate = true;
    posts.instanceMatrix.needsUpdate = true;
    if (roofs.instanceColor) roofs.instanceColor.needsUpdate = true;
    if (backs.instanceColor) backs.instanceColor.needsUpdate = true;
    if (fascias.instanceColor) fascias.instanceColor.needsUpdate = true;
    bases.computeBoundingSphere();
    backs.computeBoundingSphere();
    roofs.computeBoundingSphere();
    fascias.computeBoundingSphere();
    bulbs.computeBoundingSphere();
    posts.computeBoundingSphere();
    root.add(bases, backs, roofs, fascias, bulbs, posts);
  }

  // Render street vendor thela handcarts with vibrant octagonal market umbrellas
  if (cartTransforms.length > 0) {
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x8a6540, roughness: 0.94, metalness: 0.0 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x2c2f33, roughness: 0.92, metalness: 0.05 });
    const umbMat = new THREE.MeshStandardMaterial({ roughness: 0.88, metalness: 0.0 });
    const deckGeo = new THREE.BoxGeometry(1.75, 0.14, 1.05);
    deckGeo.translate(0, 0.78, 0);
    const poleGeo = new THREE.CylinderGeometry(0.03, 0.035, 1.95, 6);
    poleGeo.translate(0, 1.68, 0);
    const umbGeo = new THREE.ConeGeometry(1.22, 0.45, 8);
    umbGeo.translate(0, 2.58, 0);
    const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.08, 10);
    wheelGeo.rotateX(Math.PI / 2);

    const decks = new THREE.InstancedMesh(deckGeo, woodMat, cartTransforms.length);
    const poles = new THREE.InstancedMesh(poleGeo, tireMat, cartTransforms.length);
    const umbs = new THREE.InstancedMesh(umbGeo, umbMat, cartTransforms.length);
    const wheels = new THREE.InstancedMesh(wheelGeo, tireMat, cartTransforms.length * 2);
    const m4 = new THREE.Matrix4();
    const wm4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const pos = new THREE.Vector3();
    const wOff = new THREE.Vector3();
    const sc = new THREE.Vector3(1, 1, 1);
    const yAxis = new THREE.Vector3(0, 1, 0);
    const col = new THREE.Color();
    const umbColors = [0xd46a24, 0x236a8b, 0x992e2e, 0x2a6e4b, 0xc99c28];
    cartTransforms.forEach((ct, idx) => {
      q.setFromAxisAngle(yAxis, ct.yaw);
      pos.set(ct.x, 0, ct.z);
      m4.compose(pos, q, sc);
      decks.setMatrixAt(idx, m4);
      poles.setMatrixAt(idx, m4);
      umbs.setMatrixAt(idx, m4);
      col.setHex(umbColors[ct.tint] ?? 0xd46a24);
      umbs.setColorAt(idx, col);
      [-0.56, 0.56].forEach((oz, wIdx) => {
        wOff.set(0, 0.32, oz).applyQuaternion(q).add(pos);
        wm4.compose(wOff, q, sc);
        wheels.setMatrixAt(idx * 2 + wIdx, wm4);
      });
    });
    decks.instanceMatrix.needsUpdate = true;
    poles.instanceMatrix.needsUpdate = true;
    umbs.instanceMatrix.needsUpdate = true;
    wheels.instanceMatrix.needsUpdate = true;
    if (umbs.instanceColor) umbs.instanceColor.needsUpdate = true;
    decks.computeBoundingSphere();
    poles.computeBoundingSphere();
    umbs.computeBoundingSphere();
    wheels.computeBoundingSphere();
    root.add(decks, poles, umbs, wheels);
  }

  // Render sidewalk benches, green planters & municipal bins
  if (benchTransforms.length > 0) {
    const benchWood = new THREE.MeshStandardMaterial({ color: 0x6f4d35, roughness: 0.92, metalness: 0.0 });
    const benchIron = new THREE.MeshStandardMaterial({ color: 0x33383d, roughness: 0.72, metalness: 0.4 });
    const seatGeo = new THREE.BoxGeometry(1.65, 0.08, 0.52);
    seatGeo.translate(0, 0.46, 0);
    const backGeo = new THREE.BoxGeometry(1.65, 0.38, 0.07);
    backGeo.translate(0, 0.74, -0.22);
    const legGeo = new THREE.BoxGeometry(0.1, 0.46, 0.46);
    legGeo.translate(0, 0.23, 0);
    const seats = new THREE.InstancedMesh(seatGeo, benchWood, benchTransforms.length);
    const backs = new THREE.InstancedMesh(backGeo, benchWood, benchTransforms.length);
    const legs = new THREE.InstancedMesh(legGeo, benchIron, benchTransforms.length * 2);
    const m4 = new THREE.Matrix4();
    const lm4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const pos = new THREE.Vector3();
    const lOff = new THREE.Vector3();
    const sc = new THREE.Vector3(1, 1, 1);
    const yAxis = new THREE.Vector3(0, 1, 0);
    benchTransforms.forEach((bt, idx) => {
      q.setFromAxisAngle(yAxis, bt.yaw);
      pos.set(bt.x, 0, bt.z);
      m4.compose(pos, q, sc);
      seats.setMatrixAt(idx, m4);
      backs.setMatrixAt(idx, m4);
      [-0.68, 0.68].forEach((ox, lIdx) => {
        lOff.set(ox, 0, 0).applyQuaternion(q).add(pos);
        lm4.compose(lOff, q, sc);
        legs.setMatrixAt(idx * 2 + lIdx, lm4);
      });
    });
    seats.instanceMatrix.needsUpdate = true;
    backs.instanceMatrix.needsUpdate = true;
    legs.instanceMatrix.needsUpdate = true;
    seats.computeBoundingSphere();
    backs.computeBoundingSphere();
    legs.computeBoundingSphere();
    root.add(seats, backs, legs);
  }

  if (planterTransforms.length > 0) {
    const potMat = new THREE.MeshStandardMaterial({ color: 0xb8a994, roughness: 0.96, metalness: 0.0 });
    const bushMat = new THREE.MeshStandardMaterial({ color: 0x3b6e39, roughness: 0.94, metalness: 0.0 });
    const potGeo = new THREE.CylinderGeometry(0.42, 0.34, 0.56, 8);
    potGeo.translate(0, 0.28, 0);
    const bushGeo = new THREE.DodecahedronGeometry(0.52, 0);
    bushGeo.scale(1.0, 0.85, 1.0);
    bushGeo.translate(0, 0.82, 0);
    const pots = new THREE.InstancedMesh(potGeo, potMat, planterTransforms.length);
    const bushes = new THREE.InstancedMesh(bushGeo, bushMat, planterTransforms.length);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const pos = new THREE.Vector3();
    const sc = new THREE.Vector3(1, 1, 1);
    planterTransforms.forEach((pt, idx) => {
      q.identity();
      pos.set(pt.x, 0, pt.z);
      m4.compose(pos, q, sc);
      pots.setMatrixAt(idx, m4);
      bushes.setMatrixAt(idx, m4);
    });
    pots.instanceMatrix.needsUpdate = true;
    bushes.instanceMatrix.needsUpdate = true;
    pots.computeBoundingSphere();
    bushes.computeBoundingSphere();
    root.add(pots, bushes);
  }

  if (binTransforms.length > 0) {
    const binMat = new THREE.MeshStandardMaterial({ roughness: 0.78, metalness: 0.08 });
    const binGeo = new THREE.CylinderGeometry(0.24, 0.2, 0.72, 8);
    binGeo.translate(0, 0.36, 0);
    const bins = new THREE.InstancedMesh(binGeo, binMat, binTransforms.length);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const pos = new THREE.Vector3();
    const sc = new THREE.Vector3(1, 1, 1);
    const col = new THREE.Color();
    binTransforms.forEach((bt, idx) => {
      q.identity();
      pos.set(bt.x, 0, bt.z);
      m4.compose(pos, q, sc);
      bins.setMatrixAt(idx, m4);
      col.setHex(bt.isGreen ? 0x2c7847 : 0x255f91);
      bins.setColorAt(idx, col);
    });
    bins.instanceMatrix.needsUpdate = true;
    if (bins.instanceColor) bins.instanceColor.needsUpdate = true;
    bins.computeBoundingSphere();
    root.add(bins);
  }

  // 3. Real steel stair risers & handrails for elevated footbridge stair drops (e.g., 144429936_0 over MG Rd)
  const stairMat = new THREE.MeshStandardMaterial({ color: 0x56626b, roughness: 0.85, metalness: 0.25 });
  for (const sp of graph.spans) {
    if (!sp.walkOnly || !sp.isBridge) continue;
    const pts = sp.trimmedPoints;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      if (Math.abs(b.y - a.y) < 2.5) continue;
      // Add steel stair support tower + side posts right under the stair drop
      const top = a.y > b.y ? a : b;
      const bot = a.y > b.y ? b : a;
      const h = Math.max(1, top.y - bot.y);
      const tx = (top.x + bot.x) * 0.5;
      const tz = (top.z + bot.z) * 0.5;
      const tower = new THREE.Mesh(new THREE.BoxGeometry(top.w * 0.9, h, Math.max(0.85, Math.hypot(b.x - a.x, b.z - a.z))), stairMat);
      tower.position.set(tx, bot.y + h * 0.5, tz);
      tower.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
      root.add(tower);
    }
  }

  const dispose = () => {
    for (const t of textures) t.dispose();
  };

  return { group: root, chunkGroups, lodDetailMeshes, colliders, lampBulbMat, facadeMats, dispose };
}
