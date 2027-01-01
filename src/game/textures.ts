import * as THREE from 'three';

export interface TextureAtlas {
  asphalt: THREE.CanvasTexture;
  asphaltDivided: THREE.CanvasTexture;
  bridgeDeck: THREE.CanvasTexture;
  sidewalk: THREE.CanvasTexture;
  grass: THREE.CanvasTexture;
  waterBump: THREE.CanvasTexture;
  plasterCream: THREE.CanvasTexture;
  plasterOchre: THREE.CanvasTexture;
  plasterTerracotta: THREE.CanvasTexture;
  plasterSage: THREE.CanvasTexture;
  glassOffice: THREE.CanvasTexture;
  brickHeritage: THREE.CanvasTexture;
  templeStone: THREE.CanvasTexture;
  awningRed: THREE.CanvasTexture;
  awningBlue: THREE.CanvasTexture;
  awningGreen: THREE.CanvasTexture;
  steelRedOxide: THREE.CanvasTexture;
  windowEmissive: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  gamosaWeave: THREE.CanvasTexture;
  phoolamBorder: THREE.CanvasTexture;
  asphaltNormal: THREE.CanvasTexture;
  asphaltRoughness: THREE.CanvasTexture;
  curbGS: THREE.CanvasTexture;
  curbAT: THREE.CanvasTexture;
  shutterMetal: THREE.CanvasTexture;
  makeSignTexture: (title: string, subtitle: string, bg: string, fg: string, border?: string) => THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function finalize(
  canvas: HTMLCanvasElement,
  aniso: number,
  isColor = true,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.min(8, Math.max(1, aniso));
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

function addNoise(ctx: CanvasRenderingContext2D, w: number, h: number, alpha = 0.08, seed = 1): void {
  let s = seed * 16807;
  const rnd = () => {
    s = (s * 48271) % 2147483647;
    return (s - 1) / 2147483646;
  };
  for (let i = 0; i < (w * h) / 6; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    const v = Math.floor(110 + rnd() * 145);
    ctx.fillStyle = `rgba(${v},${v},${v},${alpha * (0.4 + rnd() * 0.6)})`;
    ctx.fillRect(x, y, 2, 2);
  }
}

export function createTextureAtlas(maxAnisotropy: number): TextureAtlas {
  const created: THREE.CanvasTexture[] = [];
  const reg = (t: THREE.CanvasTexture) => {
    created.push(t);
    return t;
  };

  // 1. Standard 2-lane weathered Guwahati asphalt with cracks & tire wear
  const [ac, actx] = makeCanvas(512, 512);
  actx.fillStyle = '#33373d';
  actx.fillRect(0, 0, 512, 512);
  addNoise(actx, 512, 512, 0.095, 11);
  // Subtle patched tar repair bands & crack lines
  actx.fillStyle = 'rgba(22, 24, 27, 0.28)';
  actx.fillRect(102, 120, 74, 140);
  actx.strokeStyle = 'rgba(18, 20, 22, 0.48)';
  actx.lineWidth = 2;
  actx.beginPath();
  actx.moveTo(84, 30);
  actx.lineTo(132, 118);
  actx.lineTo(116, 210);
  actx.moveTo(392, 280);
  actx.lineTo(356, 370);
  actx.lineTo(378, 468);
  actx.stroke();
  // Tire wear tracks
  actx.fillStyle = 'rgba(20, 22, 25, 0.28)';
  actx.fillRect(92, 0, 76, 512);
  actx.fillRect(344, 0, 76, 512);
  // Edge white lines
  actx.fillStyle = '#d9d4c7';
  actx.fillRect(20, 0, 10, 512);
  actx.fillRect(482, 0, 10, 512);
  // Center dashed yellow/cream line
  actx.fillStyle = '#e2b749';
  for (let y = 0; y < 512; y += 128) {
    actx.fillRect(250, y + 16, 12, 68);
  }
  const asphalt = reg(finalize(ac, maxAnisotropy, true, 1, 1));

  // 2. Divided 4-lane GS Road asphalt
  const [dc, dctx] = makeCanvas(512, 256);
  dctx.fillStyle = '#2e3338';
  dctx.fillRect(0, 0, 512, 256);
  addNoise(dctx, 512, 256, 0.085, 17);
  dctx.fillStyle = 'rgba(18, 20, 23, 0.25)';
  for (const lx of [58, 152, 332, 424]) dctx.fillRect(lx, 0, 30, 256);
  dctx.fillStyle = '#e2dfd7';
  dctx.fillRect(14, 0, 6, 256);
  dctx.fillRect(492, 0, 6, 256);
  // Lane dashes
  for (let y = 0; y < 256; y += 64) {
    dctx.fillRect(130, y + 8, 5, 34);
    dctx.fillRect(377, y + 8, 5, 34);
  }
  // Central median yellow borders
  dctx.fillStyle = '#d6b042';
  dctx.fillRect(244, 0, 5, 256);
  dctx.fillRect(263, 0, 5, 256);
  dctx.fillStyle = '#4e545b';
  dctx.fillRect(249, 0, 14, 256);
  const asphaltDivided = reg(finalize(dc, maxAnisotropy, true, 1, 1));

  // 3. Multi-lane Bridge & Flyover concrete/asphalt deck (4-lane divided carriageway)
  const [bc, bctx] = makeCanvas(256, 256);
  bctx.fillStyle = '#44494e';
  bctx.fillRect(0, 0, 256, 256);
  addNoise(bctx, 256, 256, 0.1, 31);
  // Subtle tire wear tracks in all 4 lanes
  bctx.fillStyle = 'rgba(26, 28, 30, 0.28)';
  for (const lx of [34, 82, 162, 210]) bctx.fillRect(lx, 0, 14, 256);
  // Transverse steel expansion joints
  bctx.fillStyle = 'rgba(18, 20, 22, 0.72)';
  bctx.fillRect(0, 125, 256, 5);
  bctx.fillStyle = 'rgba(165, 172, 178, 0.45)';
  bctx.fillRect(0, 127, 256, 1);
  // Double amber center median line
  bctx.fillStyle = '#e5b63f';
  bctx.fillRect(123, 0, 3, 256);
  bctx.fillRect(130, 0, 3, 256);
  // Inner dashed white lane dividers
  bctx.fillStyle = '#ece9e1';
  for (let y = 0; y < 256; y += 64) {
    bctx.fillRect(66, y + 10, 3, 28);
    bctx.fillRect(187, y + 10, 3, 28);
  }
  // Crisp outer shoulder lines
  bctx.fillStyle = '#e4e0d4';
  bctx.fillRect(9, 0, 5, 256);
  bctx.fillRect(242, 0, 5, 256);
  const bridgeDeck = reg(finalize(bc, maxAnisotropy, true, 1, 1));

  // 5. Concrete sidewalk slabs
  const [sc, sctx] = makeCanvas(128, 128);
  sctx.fillStyle = '#9c968b';
  sctx.fillRect(0, 0, 128, 128);
  addNoise(sctx, 128, 128, 0.07, 41);
  sctx.strokeStyle = 'rgba(40,38,34,0.35)';
  sctx.lineWidth = 2;
  for (let i = 0; i <= 128; i += 32) {
    sctx.beginPath();
    sctx.moveTo(i, 0);
    sctx.lineTo(i, 128);
    sctx.stroke();
    sctx.beginPath();
    sctx.moveTo(0, i);
    sctx.lineTo(128, i);
    sctx.stroke();
  }
  const sidewalk = reg(finalize(sc, maxAnisotropy, true, 1, 1));

  // 6. Lush Assam valley grass
  const [gc, gctx] = makeCanvas(256, 256);
  gctx.fillStyle = '#43643b';
  gctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 650; i++) {
    const gx = (i * 97) % 256;
    const gy = (i * 53) % 256;
    gctx.fillStyle = i % 3 === 0 ? 'rgba(84,118,62,0.45)' : i % 3 === 1 ? 'rgba(45,74,40,0.45)' : 'rgba(102,115,65,0.25)';
    gctx.fillRect(gx, gy, 5, 5);
  }
  const grass = reg(finalize(gc, maxAnisotropy, true, 28, 28));

  // 7. River bump texture
  const [wc, wctx] = makeCanvas(256, 256);
  wctx.fillStyle = '#808080';
  wctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 6) {
    for (let x = 0; x < 256; x += 4) {
      const val = Math.floor(128 + Math.sin((x + y * 2) * 0.14) * 32 + Math.cos((x * 1.4 - y) * 0.1) * 20);
      wctx.fillStyle = `rgb(${val},${val},${val})`;
      wctx.fillRect(x, y, 4, 6);
    }
  }
  const waterBump = reg(finalize(wc, maxAnisotropy, false, 8, 4));

  // 8. Building facade generator
  const makeFacade = (base: string, trim: string, seed: number) => {
    const [fc, fctx] = makeCanvas(256, 256);
    fctx.fillStyle = base;
    fctx.fillRect(0, 0, 256, 256);
    addNoise(fctx, 256, 256, 0.06, seed);
    // Floor slab ledges
    fctx.fillStyle = trim;
    for (let y = 0; y < 256; y += 64) {
      fctx.fillRect(0, y + 58, 256, 6);
    }
    // Recessed windows + dark grilles
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 4; col++) {
        const wx = 14 + col * 60;
        const wy = 14 + row * 64;
        fctx.fillStyle = 'rgba(20,25,30,0.22)';
        fctx.fillRect(wx - 2, wy - 2, 38, 36);
        fctx.fillStyle = '#253442';
        fctx.fillRect(wx, wy, 34, 32);
        // Glass sky reflection sheen
        const grad = fctx.createLinearGradient(wx, wy, wx + 34, wy + 32);
        grad.addColorStop(0, 'rgba(160,195,215,0.28)');
        grad.addColorStop(1, 'rgba(25,35,45,0.05)');
        fctx.fillStyle = grad;
        fctx.fillRect(wx + 2, wy + 2, 30, 28);
        // Mullions
        fctx.fillStyle = trim;
        fctx.fillRect(wx + 16, wy, 2, 32);
        fctx.fillRect(wx, wy + 16, 34, 2);
      }
    }
    return reg(finalize(fc, maxAnisotropy, true, 1, 1));
  };

  // Night emissive window map
  const [ec, ectx] = makeCanvas(256, 256);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      if ((row * 5 + col * 3) % 3 === 0) continue;
      const wx = 16 + col * 60;
      const wy = 16 + row * 64;
      ectx.fillStyle = (row + col) % 2 === 0 ? '#ffd79a' : '#ffe8c2';
      ectx.fillRect(wx, wy, 30, 28);
    }
  }
  const windowEmissive = reg(finalize(ec, maxAnisotropy, true, 1, 1));

  // Modern glass curtain wall (GS Road)
  const [glc, glctx] = makeCanvas(256, 256);
  glctx.fillStyle = '#2c4a59';
  glctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    for (let x = 0; x < 256; x += 32) {
      const tint = 12 + ((x + y) % 18);
      glctx.fillStyle = `rgb(${36 + tint},${72 + tint},${96 + tint})`;
      glctx.fillRect(x + 2, y + 2, 28, 28);
    }
  }
  glctx.fillStyle = '#5f6f78';
  for (let i = 0; i <= 256; i += 32) {
    glctx.fillRect(i, 0, 2, 256);
    glctx.fillRect(0, i, 256, 3);
  }
  const glassOffice = reg(finalize(glc, maxAnisotropy, true, 1, 1));

  // Heritage Pan Bazaar brick facade
  const [brc, brctx] = makeCanvas(256, 256);
  brctx.fillStyle = '#8b4938';
  brctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 12) {
    const off = (y / 12) % 2 === 0 ? 0 : 12;
    for (let x = -12; x < 256; x += 24) {
      const v = (x * 11 + y * 5) % 18;
      brctx.fillStyle = `rgb(${130 + v},${64 + v * 0.5},${48 + v * 0.4})`;
      brctx.fillRect(x + off + 1, y + 1, 22, 10);
    }
  }
  brctx.fillStyle = '#e6decb';
  for (let y = 0; y < 256; y += 64) {
    brctx.fillRect(0, y + 58, 256, 6);
    for (let col = 0; col < 4; col++) {
      brctx.fillStyle = '#243038';
      brctx.fillRect(16 + col * 60, y + 16, 30, 32);
      brctx.fillStyle = '#e6decb';
    }
  }
  const brickHeritage = reg(finalize(brc, maxAnisotropy, true, 1, 1));

  // Kamakhya ashlar temple stone
  const [tc, tctx] = makeCanvas(256, 256);
  tctx.fillStyle = '#cfc3ad';
  tctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 24) {
    const off = (y / 24) % 2 === 0 ? 0 : 16;
    for (let x = -16; x < 256; x += 32) {
      const v = (x * 3 + y * 7) % 24;
      tctx.fillStyle = `rgb(${194 + v},${176 + v * 0.8},${148 + v * 0.7})`;
      tctx.fillRect(x + off + 1, y + 1, 30, 22);
    }
  }
  addNoise(tctx, 256, 256, 0.08, 77);
  const templeStone = reg(finalize(tc, maxAnisotropy, true, 2, 2));

  // Corrugated tin awnings
  const makeAwning = (c1: string, c2: string) => {
    const [awc, awctx] = makeCanvas(128, 64);
    for (let x = 0; x < 128; x += 16) {
      awctx.fillStyle = (x / 16) % 2 === 0 ? c1 : c2;
      awctx.fillRect(x, 0, 16, 64);
    }
    for (let x = 0; x < 128; x += 4) {
      awctx.fillStyle = 'rgba(0,0,0,0.08)';
      awctx.fillRect(x, 0, 1, 64);
    }
    return reg(finalize(awc, maxAnisotropy, true, 1, 1));
  };

  // Saraighat red-oxide steel
  const [stc, stctx] = makeCanvas(128, 128);
  stctx.fillStyle = '#8b372e';
  stctx.fillRect(0, 0, 128, 128);
  addNoise(stctx, 128, 128, 0.12, 91);
  stctx.fillStyle = 'rgba(40,12,8,0.25)';
  for (let y = 0; y < 128; y += 32) {
    for (let x = 0; x < 128; x += 32) {
      stctx.fillRect(x + 4, y + 4, 3, 3);
      stctx.fillRect(x + 25, y + 25, 3, 3);
    }
  }
  const steelRedOxide = reg(finalize(stc, maxAnisotropy, true, 2, 2));

  // Soft radial contact shadow
  const [shc, shctx] = makeCanvas(128, 128);
  const grad = shctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0,0,0,0.52)');
  grad.addColorStop(0.6, 'rgba(0,0,0,0.2)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  shctx.fillStyle = grad;
  shctx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shc);
  contactShadow.colorSpace = THREE.SRGBColorSpace;
  created.push(contactShadow);

  const makeSignTexture = (
    title: string,
    subtitle: string,
    bg: string,
    fg: string,
    border = '#e0a92b',
  ): THREE.CanvasTexture => {
    const [sgc, sgctx] = makeCanvas(512, 128);
    sgctx.fillStyle = bg;
    sgctx.fillRect(0, 0, 512, 128);
    sgctx.strokeStyle = border;
    sgctx.lineWidth = 8;
    sgctx.strokeRect(8, 8, 496, 112);
    sgctx.fillStyle = fg;
    sgctx.textAlign = 'center';
    sgctx.textBaseline = 'middle';
    sgctx.font = 'bold 42px "Plus Jakarta Sans", sans-serif';
    sgctx.fillText(title, 256, subtitle ? 50 : 64);
    if (subtitle) {
      sgctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
      sgctx.globalAlpha = 0.88;
      sgctx.fillText(subtitle, 256, 92);
      sgctx.globalAlpha = 1;
    }
    const t = new THREE.CanvasTexture(sgc);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
    created.push(t);
    return t;
  };

  return {
    asphalt,
    asphaltDivided,
    bridgeDeck,
    sidewalk,
    grass,
    waterBump,
    plasterCream: makeFacade('#dfd7c5', '#bfb49f', 5),
    plasterOchre: makeFacade('#d7be8f', '#b49b72', 13),
    plasterTerracotta: makeFacade('#c8927a', '#a36e58', 21),
    plasterSage: makeFacade('#aebba6', '#8d9b85', 29),
    glassOffice,
    brickHeritage,
    templeStone,
    awningRed: makeAwning('#b2312e', '#f0e6d2'),
    awningBlue: makeAwning('#265b82', '#e9eff5'),
    awningGreen: makeAwning('#246b4c', '#e6eee9'),
    steelRedOxide,
    windowEmissive,
    contactShadow,
    gamosaWeave: (() => {
      const [gc, gctx] = makeCanvas(128, 256);
      gctx.fillStyle = '#f8f2e6';
      gctx.fillRect(0, 0, 128, 256);
      // Subtle handloom cotton weave
      gctx.fillStyle = 'rgba(180, 165, 140, 0.14)';
      for (let y = 0; y < 256; y += 4) gctx.fillRect(0, y, 128, 1);
      // Vertical side selvedge stripes
      gctx.fillStyle = '#b92b27';
      gctx.fillRect(4, 0, 7, 256);
      gctx.fillRect(117, 0, 7, 256);
      // Classic Assamese red phoolam border bands & diamond floral motifs near ends
      for (const bandY of [18, 194]) {
        gctx.fillStyle = '#b92b27';
        gctx.fillRect(0, bandY, 128, 8);
        gctx.fillRect(0, bandY + 34, 128, 8);
        gctx.fillRect(0, bandY + 11, 128, 2);
        gctx.fillRect(0, bandY + 29, 128, 2);
        for (let x = 16; x < 120; x += 24) {
          gctx.beginPath();
          gctx.moveTo(x, bandY + 14);
          gctx.lineTo(x + 7, bandY + 21);
          gctx.lineTo(x, bandY + 28);
          gctx.lineTo(x - 7, bandY + 21);
          gctx.closePath();
          gctx.fill();
          gctx.fillStyle = '#f8f2e6';
          gctx.fillRect(x - 2, bandY + 19, 4, 4);
          gctx.fillStyle = '#b92b27';
        }
      }
      return reg(finalize(gc, maxAnisotropy, true, 1, 1));
    })(),
    phoolamBorder: (() => {
      const [pc, pctx] = makeCanvas(256, 64);
      pctx.fillStyle = '#d4a33d';
      pctx.fillRect(0, 0, 256, 64);
      // Deep crimson/maroon Assamese woven border stripes
      pctx.fillStyle = '#8e2124';
      pctx.fillRect(0, 0, 256, 9);
      pctx.fillRect(0, 55, 256, 9);
      pctx.fillStyle = '#f6eedb';
      pctx.fillRect(0, 11, 256, 3);
      pctx.fillRect(0, 50, 256, 3);
      // Repeating Mirijim / Kalka diamond motifs
      for (let x = 16; x < 256; x += 32) {
        pctx.fillStyle = '#8e2124';
        pctx.beginPath();
        pctx.moveTo(x, 18);
        pctx.lineTo(x + 11, 32);
        pctx.lineTo(x, 46);
        pctx.lineTo(x - 11, 32);
        pctx.closePath();
        pctx.fill();
        pctx.fillStyle = '#f7e5a8';
        pctx.beginPath();
        pctx.moveTo(x, 25);
        pctx.lineTo(x + 5, 32);
        pctx.lineTo(x, 39);
        pctx.lineTo(x - 5, 32);
        pctx.closePath();
        pctx.fill();
      }
      return reg(finalize(pc, maxAnisotropy, true, 3, 1));
    })(),
    asphaltNormal: (() => {
      // High-frequency tangent-space normal map for realistic sunlit/wet asphalt aggregate
      const size = 256;
      const [nc, nctx] = makeCanvas(size, size);
      const heights = new Float32Array(size * size);
      let s = 9187;
      const rnd = () => {
        s = (s * 48271) % 2147483647;
        return (s - 1) / 2147483646;
      };
      for (let i = 0; i < heights.length; i++) {
        const y = Math.floor(i / size);
        const seam = y % 64 < 2 ? -0.18 : 0;
        heights[i] = rnd() * 0.85 + seam;
      }
      const img = nctx.createImageData(size, size);
      const strength = 2.1;
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const l = heights[y * size + ((x - 1 + size) % size)];
          const r = heights[y * size + ((x + 1) % size)];
          const u = heights[((y - 1 + size) % size) * size + x];
          const d = heights[((y + 1) % size) * size + x];
          const dx = (l - r) * strength;
          const dy = (u - d) * strength;
          const inv = 1 / Math.hypot(dx, dy, 1);
          const idx = (y * size + x) * 4;
          img.data[idx] = Math.round(((dx * inv) * 0.5 + 0.5) * 255);
          img.data[idx + 1] = Math.round(((dy * inv) * 0.5 + 0.5) * 255);
          img.data[idx + 2] = Math.round((inv * 0.5 + 0.5) * 255);
          img.data[idx + 3] = 255;
        }
      }
      nctx.putImageData(img, 0, 0);
      return reg(finalize(nc, maxAnisotropy, false, 1, 2));
    })(),
    asphaltRoughness: (() => {
      // Linear roughness map: polished puddle tire-ruts (darker) vs porous aggregate shoulders (brighter)
      const [rc, rctx] = makeCanvas(256, 256);
      rctx.fillStyle = '#d8d8d8';
      rctx.fillRect(0, 0, 256, 256);
      addNoise(rctx, 256, 256, 0.14, 51);
      const gradL = rctx.createLinearGradient(34, 0, 96, 0);
      gradL.addColorStop(0, 'rgba(95,95,95,0)');
      gradL.addColorStop(0.5, 'rgba(80,80,80,0.75)');
      gradL.addColorStop(1, 'rgba(95,95,95,0)');
      rctx.fillStyle = gradL;
      rctx.fillRect(34, 0, 62, 256);
      const gradR = rctx.createLinearGradient(160, 0, 222, 0);
      gradR.addColorStop(0, 'rgba(95,95,95,0)');
      gradR.addColorStop(0.5, 'rgba(80,80,80,0.75)');
      gradR.addColorStop(1, 'rgba(95,95,95,0)');
      rctx.fillStyle = gradR;
      rctx.fillRect(160, 0, 62, 256);
      return reg(finalize(rc, maxAnisotropy, false, 1, 1));
    })(),
    curbGS: (() => {
      // Crisp G.S. Road black-and-amber painted kerbstone blocks
      const [cc, cctx] = makeCanvas(64, 256);
      for (let y = 0; y < 256; y += 64) {
        cctx.fillStyle = (y / 64) % 2 === 0 ? '#e3b224' : '#202327';
        cctx.fillRect(0, y, 64, 62);
        cctx.fillStyle = '#4e5256';
        cctx.fillRect(0, y + 62, 64, 2);
      }
      return reg(finalize(cc, maxAnisotropy, true, 1, 1));
    })(),
    curbAT: (() => {
      // Crisp A.T. Road red-and-cream heritage kerbstone blocks
      const [cc, cctx] = makeCanvas(64, 256);
      for (let y = 0; y < 256; y += 64) {
        cctx.fillStyle = (y / 64) % 2 === 0 ? '#b8322a' : '#e6e1d5';
        cctx.fillRect(0, y, 64, 62);
        cctx.fillStyle = '#5c5852';
        cctx.fillRect(0, y + 62, 64, 2);
      }
      return reg(finalize(cc, maxAnisotropy, true, 1, 1));
    })(),
    shutterMetal: (() => {
      // Corrugated steel rolling shop shutter texture
      const [sc, sctx] = makeCanvas(128, 128);
      sctx.fillStyle = '#4c575e';
      sctx.fillRect(0, 0, 128, 128);
      for (let y = 0; y < 128; y += 8) {
        sctx.fillStyle = 'rgba(255,255,255,0.12)';
        sctx.fillRect(0, y, 128, 2);
        sctx.fillStyle = 'rgba(0,0,0,0.28)';
        sctx.fillRect(0, y + 5, 128, 3);
      }
      sctx.fillStyle = '#2b3236';
      sctx.fillRect(0, 118, 128, 10);
      return reg(finalize(sc, maxAnisotropy, true, 1, 1));
    })(),
    makeSignTexture,
    dispose: () => {
      created.forEach((t) => t.dispose());
    },
  };
}
