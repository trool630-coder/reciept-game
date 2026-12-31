import * as THREE from 'three';
import type { BotKind } from './types';

function hash1(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

export interface PbrMaterialMaps {
  map: THREE.CanvasTexture;
  bumpMap?: THREE.CanvasTexture;
  roughnessMap?: THREE.CanvasTexture;
}

function finalizeTex(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  maxAniso: number,
  repX = 1,
  repY = 1,
  register: (t: THREE.Texture) => void,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repX, repY);
  tex.anisotropy = Math.max(1, Math.min(8, maxAniso));
  register(tex);
  return tex;
}

/**
 * 1024x1024 retail terrazzo floor with speckled quartz chips, grout grid, worn sheen, and subtle bump.
 */
export function createTerrazzoFloorPbr(
  maxAniso: number,
  repX: number,
  repY: number,
  register: (t: THREE.Texture) => void,
): PbrMaterialMaps {
  const sz = 1024;
  const [cMap, ctx] = makeCanvas(sz, sz);
  const [cBump, bCtx] = makeCanvas(sz, sz);
  const [cRough, rCtx] = makeCanvas(sz, sz);

  ctx.fillStyle = '#e5e2db';
  ctx.fillRect(0, 0, sz, sz);
  bCtx.fillStyle = '#8a8a8a';
  bCtx.fillRect(0, 0, sz, sz);
  rCtx.fillStyle = '#707070';
  rCtx.fillRect(0, 0, sz, sz);

  // Subtle tile base variation across 4x4 slabs
  const slab = sz / 4;
  for (let gx = 0; gx < 4; gx++) {
    for (let gy = 0; gy < 4; gy++) {
      const shade = 224 + Math.floor((hash1(gx * 7.3 + gy * 13.1) - 0.5) * 14);
      ctx.fillStyle = `rgb(${shade}, ${shade - 2}, ${shade - 6})`;
      ctx.fillRect(gx * slab, gy * slab, slab, slab);
      const rShade = 98 + Math.floor((hash1(gx * 3.1 + gy * 9.7) - 0.5) * 28);
      rCtx.fillStyle = `rgb(${rShade}, ${rShade}, ${rShade})`;
      rCtx.fillRect(gx * slab, gy * slab, slab, slab);
    }
  }

  // Quartz / marble aggregate speckles
  const chipCols = ['#cfc9be', '#b8b2a6', '#f2efe9', '#99a1a8', '#d4c3aa', '#a69d8f'];
  for (let i = 0; i < 3600; i++) {
    const x = hash1(i * 17.3) * sz;
    const y = hash1(i * 31.7) * sz;
    const r = 1.2 + hash1(i * 5.9) * 3.4;
    ctx.fillStyle = chipCols[i % chipCols.length];
    ctx.globalAlpha = 0.55 + hash1(i * 2.1) * 0.35;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * (0.55 + hash1(i * 8.3) * 0.55), hash1(i * 11.1) * Math.PI, 0, Math.PI * 2);
    ctx.fill();

    // Chips slightly shinier in roughness map
    rCtx.fillStyle = i % 3 === 0 ? '#505050' : '#858585';
    rCtx.globalAlpha = 0.5;
    rCtx.fillRect(x - r * 0.5, y - r * 0.5, r, r);

    bCtx.fillStyle = i % 2 === 0 ? '#9c9c9c' : '#7a7a7a';
    bCtx.globalAlpha = 0.4;
    bCtx.fillRect(x - r * 0.5, y - r * 0.5, r, r);
  }
  ctx.globalAlpha = 1;
  rCtx.globalAlpha = 1;
  bCtx.globalAlpha = 1;

  // Recessed grout lines
  ctx.strokeStyle = 'rgba(130, 126, 118, 0.55)';
  ctx.lineWidth = 4;
  bCtx.strokeStyle = '#383838';
  bCtx.lineWidth = 5;
  rCtx.strokeStyle = '#e0e0e0';
  rCtx.lineWidth = 6;
  for (let g = 0; g <= 4; g++) {
    const p = g * slab;
    for (const target of [ctx, bCtx, rCtx]) {
      target.beginPath();
      target.moveTo(p, 0);
      target.lineTo(p, sz);
      target.moveTo(0, p);
      target.lineTo(sz, p);
      target.stroke();
    }
  }

  return {
    map: finalizeTex(cMap, true, maxAniso, repX, repY, register),
    bumpMap: finalizeTex(cBump, false, maxAniso, repX, repY, register),
    roughnessMap: finalizeTex(cRough, false, maxAniso, repX, repY, register),
  };
}

/**
 * Painted architectural drywall with subtle roller stipple and vertical panel seams.
 */
export function createWallPlasterPbr(
  maxAniso: number,
  repX: number,
  repY: number,
  register: (t: THREE.Texture) => void,
): PbrMaterialMaps {
  const sz = 512;
  const [cMap, ctx] = makeCanvas(sz, sz);
  const [cBump, bCtx] = makeCanvas(sz, sz);

  ctx.fillStyle = '#ece9e2';
  ctx.fillRect(0, 0, sz, sz);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, sz, sz);

  for (let i = 0; i < 4200; i++) {
    const x = hash1(i * 19.3) * sz;
    const y = hash1(i * 41.9) * sz;
    const v = 228 + Math.floor((hash1(i * 7.1) - 0.5) * 18);
    ctx.fillStyle = `rgba(${v}, ${v - 2}, ${v - 5}, 0.25)`;
    ctx.fillRect(x, y, 2.5, 2.5);
    const bv = 128 + Math.floor((hash1(i * 11.3) - 0.5) * 32);
    bCtx.fillStyle = `rgba(${bv}, ${bv}, ${bv}, 0.35)`;
    bCtx.fillRect(x, y, 2.5, 2.5);
  }

  // Subtle architectural panel joints
  ctx.strokeStyle = 'rgba(148, 145, 138, 0.28)';
  ctx.lineWidth = 2;
  bCtx.strokeStyle = '#505050';
  bCtx.lineWidth = 2;
  for (let p = 0; p < sz; p += 128) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, sz);
    ctx.stroke();
    bCtx.beginPath();
    bCtx.moveTo(p, 0);
    bCtx.lineTo(p, sz);
    bCtx.stroke();
  }

  return {
    map: finalizeTex(cMap, true, maxAniso, repX, repY, register),
    bumpMap: finalizeTex(cBump, false, maxAniso, repX, repY, register),
  };
}

/**
 * Acoustic ceiling grid tiles with realistic recessed T-bar grid.
 */
export function createCeilingTilePbr(
  maxAniso: number,
  repX: number,
  repY: number,
  register: (t: THREE.Texture) => void,
): PbrMaterialMaps {
  const sz = 512;
  const [cMap, ctx] = makeCanvas(sz, sz);
  const [cBump, bCtx] = makeCanvas(sz, sz);

  ctx.fillStyle = '#d4d8dd';
  ctx.fillRect(0, 0, sz, sz);
  bCtx.fillStyle = '#909090';
  bCtx.fillRect(0, 0, sz, sz);

  for (let i = 0; i < 3200; i++) {
    const x = hash1(i * 11.1) * sz;
    const y = hash1(i * 23.7) * sz;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(110,118,128,0.18)' : 'rgba(245,248,252,0.22)';
    ctx.fillRect(x, y, 2, 2);
    bCtx.fillStyle = '#606060';
    bCtx.fillRect(x, y, 1.5, 1.5);
  }

  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 6;
  bCtx.strokeStyle = '#383838';
  bCtx.lineWidth = 8;
  for (let p = 0; p <= sz; p += 128) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, sz);
    ctx.moveTo(0, p);
    ctx.lineTo(sz, p);
    ctx.stroke();

    bCtx.beginPath();
    bCtx.moveTo(p, 0);
    bCtx.lineTo(p, sz);
    bCtx.moveTo(0, p);
    bCtx.lineTo(sz, p);
    bCtx.stroke();
  }

  return {
    map: finalizeTex(cMap, true, maxAniso, repX, repY, register),
    bumpMap: finalizeTex(cBump, false, maxAniso, repX, repY, register),
  };
}

/**
 * Heavy timber shipping pallet planks with grain fibers, knots, nail heads, and matte roughness.
 */
export function createWoodPalletPbr(
  maxAniso: number,
  repX: number,
  repY: number,
  register: (t: THREE.Texture) => void,
): PbrMaterialMaps {
  const sz = 512;
  const [cMap, ctx] = makeCanvas(sz, sz);
  const [cBump, bCtx] = makeCanvas(sz, sz);

  const planks = 6;
  const pH = sz / planks;
  for (let p = 0; p < planks; p++) {
    const y0 = p * pH;
    const tone = hash1(p * 17.7);
    const r = Math.floor(132 + tone * 26);
    const g = Math.floor(96 + tone * 22);
    const b = Math.floor(62 + tone * 14);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(0, y0, sz, pH);
    bCtx.fillStyle = '#828282';
    bCtx.fillRect(0, y0, sz, pH);

    // Wood grain streaks
    for (let s = 0; s < 38; s++) {
      const sy = y0 + hash1(p * 91 + s * 7.3) * pH;
      const dark = hash1(p * 33 + s * 4.1) > 0.45;
      ctx.strokeStyle = dark ? 'rgba(62, 41, 22, 0.25)' : 'rgba(195, 158, 114, 0.16)';
      ctx.lineWidth = 1 + hash1(s * 3.1) * 2.2;
      ctx.beginPath();
      ctx.moveTo(0, sy);
      for (let x = 32; x <= sz; x += 64) {
        ctx.lineTo(x, sy + Math.sin(x * 0.02 + s) * 2.2);
      }
      ctx.stroke();

      bCtx.strokeStyle = dark ? 'rgba(65,65,65,0.35)' : 'rgba(165,165,165,0.28)';
      bCtx.lineWidth = 1.5;
      bCtx.beginPath();
      bCtx.moveTo(0, sy);
      bCtx.lineTo(sz, sy + Math.sin(s) * 2);
      bCtx.stroke();
    }

    // Plank seam
    ctx.fillStyle = '#3b2817';
    ctx.fillRect(0, y0, sz, 4);
    bCtx.fillStyle = '#202020';
    bCtx.fillRect(0, y0, sz, 5);

    // Nail heads along ends
    for (const nx of [28, sz / 2, sz - 28]) {
      for (const ny of [y0 + pH * 0.28, y0 + pH * 0.72]) {
        ctx.fillStyle = '#475569';
        ctx.beginPath();
        ctx.arc(nx, ny, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#94a3b8';
        ctx.beginPath();
        ctx.arc(nx - 1, ny - 1, 1.5, 0, Math.PI * 2);
        ctx.fill();
        bCtx.fillStyle = '#b8b8b8';
        bCtx.beginPath();
        bCtx.arc(nx, ny, 4.2, 0, Math.PI * 2);
        bCtx.fill();
      }
    }
  }

  return {
    map: finalizeTex(cMap, true, maxAniso, repX, repY, register),
    bumpMap: finalizeTex(cBump, false, maxAniso, repX, repY, register),
  };
}

/**
 * 1024x1024 ultra-dense overlapping printed receipt collage albedo + bump + roughness PBR map.
 * Makes the colossal 1M receipt mountain look packed with thousands of individual crisp slips everywhere!
 */
export function createReceiptMountainCorePbr(
  maxAniso: number,
  register: (t: THREE.Texture) => void,
): PbrMaterialMaps {
  const sz = 1024;
  const [cMap, ctx] = makeCanvas(sz, sz);
  const [cBump, bCtx] = makeCanvas(sz, sz);
  const [cRough, rCtx] = makeCanvas(sz, sz);

  ctx.fillStyle = '#6f6556';
  ctx.fillRect(0, 0, sz, sz);
  bCtx.fillStyle = '#242424';
  bCtx.fillRect(0, 0, sz, sz);
  rCtx.fillStyle = '#dcdcdc';
  rCtx.fillRect(0, 0, sz, sz);

  const paperCols = ['#f7f1e1', '#e8dfca', '#dce7ef', '#fde68a', '#efe5d0', '#dad3c4', '#fbf7ee'];
  const total = 420;
  for (let k = 0; k < total; k++) {
    const px = hash1(k * 13.7 + 1.1) * sz;
    const py = hash1(k * 29.3 + 2.7) * sz;
    const rot = hash1(k * 7.9) * Math.PI * 2;
    const rw = 48 + hash1(k * 3.1) * 44;
    const rh = 82 + hash1(k * 5.3) * 70;
    const isVip = k % 22 === 0;
    const col = isVip ? '#fcd34d' : paperCols[k % paperCols.length];
    const bumpTone = 96 + Math.floor((k / total) * 155);

    for (const ox of [-sz, 0, sz]) {
      for (const oy of [-sz, 0, sz]) {
        const cx = px + ox;
        const cy = py + oy;
        if (cx < -140 || cx > sz + 140 || cy < -140 || cy > sz + 140) continue;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(rot);
        ctx.fillStyle = 'rgba(20, 16, 12, 0.52)';
        ctx.fillRect(-rw / 2 + 5, -rh / 2 + 6, rw + 2, rh + 2);
        ctx.fillStyle = col;
        ctx.fillRect(-rw / 2, -rh / 2, rw, rh);
        ctx.strokeStyle = 'rgba(55, 48, 38, 0.55)';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(-rw / 2, -rh / 2, rw, rh);

        // Store header stripe
        ctx.fillStyle = isVip ? '#ca8a04' : k % 4 === 0 ? '#0284c7' : k % 5 === 0 ? '#d97706' : '#334155';
        ctx.fillRect(-rw / 2 + 6, -rh / 2 + 7, rw - 12, 5);

        // Printed line rows
        ctx.fillStyle = 'rgba(30, 41, 59, 0.62)';
        for (let ln = 0; ln < 6; ln++) {
          const ly = -rh / 2 + 19 + ln * 10;
          if (ly > rh / 2 - 26) break;
          ctx.fillRect(-rw / 2 + 6, ly, (rw - 16) * (0.48 + hash1(k * 11 + ln) * 0.48), 2.6);
        }

        // Crisp barcode bars
        ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
        for (let b = 0; b < 11; b++) {
          const bx = -rw / 2 + 7 + b * ((rw - 16) / 11);
          ctx.fillRect(bx, rh / 2 - 20, b % 3 === 0 ? 3.2 : 1.5, 13);
        }
        ctx.restore();

        bCtx.save();
        bCtx.translate(cx, cy);
        bCtx.rotate(rot);
        bCtx.fillStyle = `rgb(${bumpTone},${bumpTone},${bumpTone})`;
        bCtx.fillRect(-rw / 2, -rh / 2, rw, rh);
        bCtx.strokeStyle = '#1f1f1f';
        bCtx.lineWidth = 2;
        bCtx.strokeRect(-rw / 2, -rh / 2, rw, rh);
        bCtx.restore();

        if (isVip) {
          rCtx.save();
          rCtx.translate(cx, cy);
          rCtx.rotate(rot);
          rCtx.fillStyle = '#5c5c5c'; // subtle metallic foil shimmer on VIP gold slips!
          rCtx.fillRect(-rw / 2, -rh / 2, rw, rh);
          rCtx.restore();
        }
      }
    }
  }

  return {
    map: finalizeTex(cMap, true, maxAniso, 7, 3.5, register),
    bumpMap: finalizeTex(cBump, false, maxAniso, 7, 3.5, register),
    roughnessMap: finalizeTex(cRough, false, maxAniso, 7, 3.5, register),
  };
}

/**
 * AAA industrial painted-metal chassis texture for Helper Bots:
 * panel seams, rivets, brushed aluminum grain, hazard stripes, louver vents, stencil IDs, edge wear!
 */
export function createBotChassisPbr(
  kind: BotKind,
  maxAniso: number,
  register: (t: THREE.Texture) => void,
): PbrMaterialMaps {
  const sz = 512;
  const [cMap, ctx] = makeCanvas(sz, sz);
  const [cBump, bCtx] = makeCanvas(sz, sz);
  const [cRough, rCtx] = makeCanvas(sz, sz);

  const palette =
    kind === 'picker'
      ? { base: '#0c76b8', dark: '#084e7c', hi: '#38bdf8', code: 'PK-01', label: 'PICKER UNIT' }
      : kind === 'scanner'
        ? { base: '#0d8a64', dark: '#085940', hi: '#34d399', code: 'CS-02', label: 'CASHIER UNIT' }
        : kind === 'runner'
          ? { base: '#c96f0e', dark: '#8c4906', hi: '#fbbf24', code: 'HL-03', label: 'HAULER UNIT' }
          : kind === 'shredder'
            ? { base: '#be123c', dark: '#881337', hi: '#fb7185', code: 'SH-04', label: 'SHREDDER UNIT' }
            : { base: '#6d28d9', dark: '#4c1d95', hi: '#c084fc', code: 'DR-05', label: 'MAGNET DRONE' };

  const grad = ctx.createLinearGradient(0, 0, 0, sz);
  grad.addColorStop(0, palette.hi);
  grad.addColorStop(0.18, palette.base);
  grad.addColorStop(0.84, palette.base);
  grad.addColorStop(1, palette.dark);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, sz, sz);

  bCtx.fillStyle = '#888888';
  bCtx.fillRect(0, 0, sz, sz);
  rCtx.fillStyle = '#686868';
  rCtx.fillRect(0, 0, sz, sz);

  // Subtle horizontal brushed-metal micro grain
  for (let i = 0; i < 620; i++) {
    const y = hash1(i * 19.7) * sz;
    const len = 60 + hash1(i * 5.3) * 200;
    const x = hash1(i * 11.1) * sz;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(10,15,24,0.07)';
    ctx.fillRect(x, y, len, 1.5);
    rCtx.fillStyle = i % 2 === 0 ? 'rgba(70,70,70,0.4)' : 'rgba(130,130,130,0.35)';
    rCtx.fillRect(x, y, len, 1.5);
  }

  // Armor panel border seam + bevel highlight
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.72)';
  ctx.lineWidth = 6;
  ctx.strokeRect(18, 18, sz - 36, sz - 36);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = 2;
  ctx.strokeRect(23, 23, sz - 46, sz - 46);
  bCtx.strokeStyle = '#303030';
  bCtx.lineWidth = 8;
  bCtx.strokeRect(18, 18, sz - 36, sz - 36);

  // Inner inspection hatch
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
  ctx.lineWidth = 4;
  ctx.strokeRect(64, 154, sz - 128, 186);
  bCtx.strokeStyle = '#3a3a3a';
  bCtx.lineWidth = 5;
  bCtx.strokeRect(64, 154, sz - 128, 186);

  // Corner & hatch hex rivets
  const rivets = [
    [36, 36], [sz - 36, 36], [36, sz - 36], [sz - 36, sz - 36],
    [82, 172], [sz - 82, 172], [82, 322], [sz - 82, 322],
    [sz / 2, 36], [sz / 2, sz - 36],
  ];
  for (const [rx, ry] of rivets) {
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(rx, ry, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.arc(rx - 1, ry - 1, 4.5, 0, Math.PI * 2);
    ctx.fill();
    bCtx.fillStyle = '#e0e0e0';
    bCtx.beginPath();
    bCtx.arc(rx, ry, 6.5, 0, Math.PI * 2);
    bCtx.fill();
    rCtx.fillStyle = '#2c2c2c';
    rCtx.beginPath();
    rCtx.arc(rx, ry, 6.5, 0, Math.PI * 2);
    rCtx.fill();
  }

  // Cooling louver vents
  for (let v = 0; v < 5; v++) {
    const vy = 264 + v * 13;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(112, vy, sz - 224, 6);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(112, vy + 6, sz - 224, 2);
    bCtx.fillStyle = '#1a1a1a';
    bCtx.fillRect(112, vy, sz - 224, 7);
  }

  // Crisp industrial hazard caution stripe across lower trim
  ctx.save();
  ctx.beginPath();
  ctx.rect(22, sz - 102, sz - 44, 48);
  ctx.clip();
  ctx.fillStyle = '#facc15';
  ctx.fillRect(22, sz - 102, sz - 44, 48);
  ctx.fillStyle = '#18181b';
  for (let sx = -60; sx < sz + 80; sx += 44) {
    ctx.beginPath();
    ctx.moveTo(sx, sz - 102);
    ctx.lineTo(sx + 22, sz - 102);
    ctx.lineTo(sx - 6, sz - 54);
    ctx.lineTo(sx - 28, sz - 54);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  rCtx.fillStyle = '#9a9a9a';
  rCtx.fillRect(22, sz - 102, sz - 44, 48);

  // Clean metallic stencil serial number
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 62px "JetBrains Mono", monospace';
  ctx.fillText(palette.code, sz / 2, 120);
  ctx.fillStyle = 'rgba(248, 250, 252, 0.85)';
  ctx.font = '800 26px "JetBrains Mono", monospace';
  ctx.fillText(palette.label, sz / 2, 224);

  // Subtle edge wear metallic chips
  for (let w = 0; w < 65; w++) {
    const onEdge = w % 2 === 0;
    const wx = onEdge ? (w % 4 === 0 ? 18 + hash1(w * 3.1) * 14 : sz - 32 + hash1(w * 3.1) * 14) : 18 + hash1(w * 7.7) * (sz - 36);
    const wy = onEdge ? 18 + hash1(w * 9.3) * (sz - 36) : 18 + hash1(w * 2.1) * 14;
    ctx.fillStyle = 'rgba(226, 232, 240, 0.42)';
    ctx.fillRect(wx, wy, 4 + hash1(w * 5.9) * 8, 3);
    rCtx.fillStyle = '#2a2a2a';
    rCtx.fillRect(wx, wy, 6, 4);
  }

  return {
    map: finalizeTex(cMap, true, maxAniso, 1, 1, register),
    bumpMap: finalizeTex(cBump, false, maxAniso, 1, 1, register),
    roughnessMap: finalizeTex(cRough, false, maxAniso, 1, 1, register),
  };
}

/**
 * Fine brushed stainless steel texture for checkout counter deck & hardware trim.
 */
export function createBrushedSteelPbr(
  maxAniso: number,
  register: (t: THREE.Texture) => void,
): PbrMaterialMaps {
  const sz = 512;
  const [cMap, ctx] = makeCanvas(sz, sz);
  const [cRough, rCtx] = makeCanvas(sz, sz);

  ctx.fillStyle = '#9aa5b1';
  ctx.fillRect(0, 0, sz, sz);
  rCtx.fillStyle = '#525252';
  rCtx.fillRect(0, 0, sz, sz);

  for (let i = 0; i < 1100; i++) {
    const y = hash1(i * 13.3) * sz;
    const shade = 140 + Math.floor((hash1(i * 7.1) - 0.5) * 44);
    ctx.fillStyle = `rgba(${shade},${shade + 4},${shade + 8},0.32)`;
    ctx.fillRect(0, y, sz, 1.2);
    const rv = 54 + Math.floor(hash1(i * 5.7) * 56);
    rCtx.fillStyle = `rgba(${rv},${rv},${rv},0.45)`;
    rCtx.fillRect(0, y, sz, 1.2);
  }

  return {
    map: finalizeTex(cMap, true, maxAniso, 2, 1, register),
    roughnessMap: finalizeTex(cRough, false, maxAniso, 2, 1, register),
  };
}

/**
 * Matte ribbed conveyor rubber belt texture for Checkout Lane 1.
 */
export function createConveyorRubberPbr(
  maxAniso: number,
  register: (t: THREE.Texture) => void,
): PbrMaterialMaps {
  const sz = 256;
  const [cMap, ctx] = makeCanvas(sz, sz);
  const [cBump, bCtx] = makeCanvas(sz, sz);

  ctx.fillStyle = '#1e2329';
  ctx.fillRect(0, 0, sz, sz);
  bCtx.fillStyle = '#606060';
  bCtx.fillRect(0, 0, sz, sz);

  for (let x = 0; x < sz; x += 16) {
    ctx.fillStyle = '#293038';
    ctx.fillRect(x, 0, 5, sz);
    bCtx.fillStyle = '#b4b4b4';
    bCtx.fillRect(x, 0, 5, sz);
  }
  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 0, sz, 10);
  ctx.fillRect(0, sz - 10, sz, 10);

  return {
    map: finalizeTex(cMap, true, maxAniso, 3, 1, register),
    bumpMap: finalizeTex(cBump, false, maxAniso, 3, 1, register),
  };
}

/**
 * Woven teal canvas apron fabric texture with diagonal twill & pocket stitch accents.
 */
export function createApronFabricPbr(
  maxAniso: number,
  register: (t: THREE.Texture) => void,
): PbrMaterialMaps {
  const sz = 256;
  const [cMap, ctx] = makeCanvas(sz, sz);
  const [cBump, bCtx] = makeCanvas(sz, sz);

  ctx.fillStyle = '#0f8c7a';
  ctx.fillRect(0, 0, sz, sz);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, sz, sz);

  for (let y = 0; y < sz; y += 6) {
    for (let x = 0; x < sz; x += 6) {
      const alt = ((x + y) / 6) % 2 === 0;
      ctx.fillStyle = alt ? 'rgba(255,255,255,0.06)' : 'rgba(6,58,50,0.1)';
      ctx.fillRect(x, y, 4, 4);
      bCtx.fillStyle = alt ? '#9c9c9c' : '#646464';
      bCtx.fillRect(x, y, 4, 4);
    }
  }

  return {
    map: finalizeTex(cMap, true, maxAniso, 2, 2, register),
    bumpMap: finalizeTex(cBump, false, maxAniso, 2, 2, register),
  };
}

/**
 * 1024x1024 weathered industrial poured concrete factory floor with expansion joints,
 * subtle tire/boot scuff marks, oil patina, aggregate bump, and glossy/matte roughness pools!
 */
export function createFactoryConcreteFloorPbr(
  maxAniso: number,
  repX: number,
  repY: number,
  register: (t: THREE.Texture) => void,
): PbrMaterialMaps {
  const sz = 1024;
  const [cMap, ctx] = makeCanvas(sz, sz);
  const [cBump, bCtx] = makeCanvas(sz, sz);
  const [cRough, rCtx] = makeCanvas(sz, sz);

  ctx.fillStyle = '#474f59';
  ctx.fillRect(0, 0, sz, sz);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, sz, sz);
  rCtx.fillStyle = '#9c9c9c';
  rCtx.fillRect(0, 0, sz, sz);

  // Concrete slab tonal variation (2x2 slabs per tile)
  const slab = sz / 2;
  for (let gx = 0; gx < 2; gx++) {
    for (let gy = 0; gy < 2; gy++) {
      const tone = 68 + Math.floor((hash1(gx * 5.7 + gy * 11.3) - 0.5) * 14);
      ctx.fillStyle = `rgb(${tone}, ${tone + 6}, ${tone + 14})`;
      ctx.fillRect(gx * slab, gy * slab, slab, slab);
    }
  }

  // Soft cloudy trowel / moisture blotches for rich lifelike texture
  for (let i = 0; i < 95; i++) {
    const x = hash1(i * 17.3 + 2.1) * sz;
    const y = hash1(i * 29.7 + 4.3) * sz;
    const rad = 50 + hash1(i * 7.1) * 130;
    const darker = hash1(i * 3.9) > 0.45;
    const g = ctx.createRadialGradient(x, y, 4, x, y, rad);
    g.addColorStop(0, darker ? 'rgba(26, 32, 39, 0.28)' : 'rgba(130, 142, 156, 0.16)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);

    const rg = rCtx.createRadialGradient(x, y, 4, x, y, rad);
    rg.addColorStop(0, darker ? 'rgba(65,65,65,0.45)' : 'rgba(200,200,200,0.4)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    rCtx.fillStyle = rg;
    rCtx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }

  // Fine mineral pitting & sand aggregate
  for (let i = 0; i < 5200; i++) {
    const x = hash1(i * 13.9) * sz;
    const y = hash1(i * 41.3) * sz;
    const s = 1 + hash1(i * 6.7) * 2.6;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(175, 184, 194, 0.16)' : 'rgba(18, 22, 28, 0.24)';
    ctx.fillRect(x, y, s, s);
    bCtx.fillStyle = i % 2 === 0 ? 'rgba(175,175,175,0.32)' : 'rgba(65,65,65,0.38)';
    bCtx.fillRect(x, y, s, s);
  }

  // Subtle forklift/cart scuff tracks
  ctx.strokeStyle = 'rgba(20, 24, 30, 0.18)';
  for (let t = 0; t < 18; t++) {
    ctx.lineWidth = 4 + hash1(t * 2.7) * 10;
    const y = hash1(t * 19.1) * sz;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(sz * 0.3, y + (hash1(t * 5.3) - 0.5) * 40, sz * 0.7, y + (hash1(t * 8.1) - 0.5) * 40, sz, y);
    ctx.stroke();
  }

  // Recessed concrete expansion joints
  ctx.strokeStyle = 'rgba(18, 22, 28, 0.78)';
  ctx.lineWidth = 5;
  bCtx.strokeStyle = '#181818';
  bCtx.lineWidth = 8;
  rCtx.strokeStyle = '#e8e8e8';
  rCtx.lineWidth = 8;
  for (const p of [0, slab, sz]) {
    for (const target of [ctx, bCtx, rCtx]) {
      target.beginPath();
      target.moveTo(p, 0);
      target.lineTo(p, sz);
      target.moveTo(0, p);
      target.lineTo(sz, p);
      target.stroke();
    }
  }
  // Subtle highlight bevel along joint edge
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
  ctx.lineWidth = 2;
  ctx.strokeRect(5, 5, slab - 10, slab - 10);
  ctx.strokeRect(slab + 5, 5, slab - 10, slab - 10);
  ctx.strokeRect(5, slab + 5, slab - 10, slab - 10);
  ctx.strokeRect(slab + 5, slab + 5, slab - 10, slab - 10);

  return {
    map: finalizeTex(cMap, true, maxAniso, repX, repY, register),
    bumpMap: finalizeTex(cBump, false, maxAniso, repX, repY, register),
    roughnessMap: finalizeTex(cRough, false, maxAniso, repX, repY, register),
  };
}

/**
 * Vertical corrugated galvanized factory steel siding with rivets, ribs, and subtle lower grime.
 */
export function createCorrugatedSteelWallPbr(
  maxAniso: number,
  repX: number,
  repY: number,
  register: (t: THREE.Texture) => void,
): PbrMaterialMaps {
  const sz = 512;
  const [cMap, ctx] = makeCanvas(sz, sz);
  const [cBump, bCtx] = makeCanvas(sz, sz);
  const [cRough, rCtx] = makeCanvas(sz, sz);

  const ribs = 16;
  const ribW = sz / ribs;
  for (let i = 0; i < ribs; i++) {
    const x0 = i * ribW;
    const cg = ctx.createLinearGradient(x0, 0, x0 + ribW, 0);
    cg.addColorStop(0, '#2e3844');
    cg.addColorStop(0.28, '#556372');
    cg.addColorStop(0.52, '#647486');
    cg.addColorStop(0.82, '#3d4856');
    cg.addColorStop(1, '#262f39');
    ctx.fillStyle = cg;
    ctx.fillRect(x0, 0, ribW, sz);

    const bg = bCtx.createLinearGradient(x0, 0, x0 + ribW, 0);
    bg.addColorStop(0, '#262626');
    bg.addColorStop(0.5, '#eaeaea');
    bg.addColorStop(1, '#262626');
    bCtx.fillStyle = bg;
    bCtx.fillRect(x0, 0, ribW, sz);

    const rg = rCtx.createLinearGradient(x0, 0, x0 + ribW, 0);
    rg.addColorStop(0, '#b8b8b8');
    rg.addColorStop(0.5, '#686868');
    rg.addColorStop(1, '#b8b8b8');
    rCtx.fillStyle = rg;
    rCtx.fillRect(x0, 0, ribW, sz);
  }

  // Horizontal panel seam & rivets
  ctx.fillStyle = 'rgba(15, 23, 32, 0.55)';
  ctx.fillRect(0, sz * 0.5 - 3, sz, 6);
  for (let rx = 16; rx < sz; rx += ribW) {
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.arc(rx, sz * 0.5 - 12, 2.5, 0, Math.PI * 2);
    ctx.arc(rx, sz * 0.5 + 12, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle grime & warm rust streaks toward bottom
  const grime = ctx.createLinearGradient(0, sz * 0.65, 0, sz);
  grime.addColorStop(0, 'rgba(30, 22, 16, 0)');
  grime.addColorStop(1, 'rgba(42, 28, 18, 0.42)');
  ctx.fillStyle = grime;
  ctx.fillRect(0, sz * 0.65, sz, sz * 0.35);

  for (let s = 0; s < 240; s++) {
    const sx = hash1(s * 17.3) * sz;
    const sy = hash1(s * 23.1) * sz;
    ctx.fillStyle = s % 4 === 0 ? 'rgba(120, 68, 34, 0.14)' : 'rgba(20, 26, 32, 0.16)';
    ctx.fillRect(sx, sy, 3 + hash1(s * 3.1) * 5, 16 + hash1(s * 5.9) * 32);
  }

  return {
    map: finalizeTex(cMap, true, maxAniso, repX, repY, register),
    bumpMap: finalizeTex(cBump, false, maxAniso, repX, repY, register),
    roughnessMap: finalizeTex(cRough, false, maxAniso, repX, repY, register),
  };
}

/**
 * Weathered industrial brick dado lower wall with recessed mortar grid.
 */
export function createBrickDadoPbr(
  maxAniso: number,
  repX: number,
  repY: number,
  register: (t: THREE.Texture) => void,
): PbrMaterialMaps {
  const sz = 512;
  const [cMap, ctx] = makeCanvas(sz, sz);
  const [cBump, bCtx] = makeCanvas(sz, sz);

  ctx.fillStyle = '#2d3136'; // dark mortar
  ctx.fillRect(0, 0, sz, sz);
  bCtx.fillStyle = '#2c2c2c';
  bCtx.fillRect(0, 0, sz, sz);

  const rows = 8;
  const cols = 4;
  const bH = sz / rows;
  const bW = sz / cols;
  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : bW * 0.5;
    for (let c = -1; c <= cols; c++) {
      const bx = c * bW + offset;
      const by = r * bH;
      const tone = hash1(r * 19.3 + c * 7.7);
      const red = Math.floor(88 + tone * 34);
      const grn = Math.floor(54 + tone * 20);
      const blu = Math.floor(46 + tone * 14);
      ctx.fillStyle = `rgb(${red},${grn},${blu})`;
      ctx.fillRect(bx + 4, by + 4, bW - 8, bH - 8);

      bCtx.fillStyle = `rgb(${155 + Math.floor(tone * 55)},${155 + Math.floor(tone * 55)},${155 + Math.floor(tone * 55)})`;
      bCtx.fillRect(bx + 4, by + 4, bW - 8, bH - 8);

      // Subtle brick grain
      for (let g = 0; g < 18; g++) {
        ctx.fillStyle = g % 2 === 0 ? 'rgba(20,12,10,0.22)' : 'rgba(210,160,130,0.1)';
        ctx.fillRect(
          bx + 6 + hash1(r * 99 + c * 17 + g) * (bW - 14),
          by + 6 + hash1(r * 41 + c * 31 + g) * (bH - 14),
          8,
          3,
        );
      }
    }
  }

  return {
    map: finalizeTex(cMap, true, maxAniso, repX, repY, register),
    bumpMap: finalizeTex(cBump, false, maxAniso, repX, repY, register),
  };
}

/**
 * Scuffed industrial yellow/black hazard warning stripe texture.
 */
export function createHazardStripePbr(
  maxAniso: number,
  repX: number,
  repY: number,
  register: (t: THREE.Texture) => void,
): PbrMaterialMaps {
  const sz = 256;
  const [cMap, ctx] = makeCanvas(sz, sz);
  const [cBump, bCtx] = makeCanvas(sz, sz);

  ctx.fillStyle = '#eab308';
  ctx.fillRect(0, 0, sz, sz);
  bCtx.fillStyle = '#909090';
  bCtx.fillRect(0, 0, sz, sz);

  ctx.fillStyle = '#18181b';
  for (let x = -sz; x < sz * 2; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 32, 0);
    ctx.lineTo(x + 32 - sz, sz);
    ctx.lineTo(x - sz, sz);
    ctx.closePath();
    ctx.fill();
  }

  // Scuff wear chips
  for (let i = 0; i < 160; i++) {
    const x = hash1(i * 11.7) * sz;
    const y = hash1(i * 27.3) * sz;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(60, 66, 74, 0.35)' : 'rgba(255, 244, 196, 0.2)';
    ctx.fillRect(x, y, 4 + hash1(i * 3.1) * 10, 2 + hash1(i * 5.7) * 5);
    bCtx.fillStyle = '#606060';
    bCtx.fillRect(x, y, 6, 3);
  }

  return {
    map: finalizeTex(cMap, true, maxAniso, repX, repY, register),
    bumpMap: finalizeTex(cBump, false, maxAniso, repX, repY, register),
  };
}

/**
 * Dark ribbed steel industrial factory roof decking.
 */
export function createDarkDeckCeilingPbr(
  maxAniso: number,
  repX: number,
  repY: number,
  register: (t: THREE.Texture) => void,
): PbrMaterialMaps {
  const sz = 512;
  const [cMap, ctx] = makeCanvas(sz, sz);
  const [cBump, bCtx] = makeCanvas(sz, sz);

  ctx.fillStyle = '#1c242d';
  ctx.fillRect(0, 0, sz, sz);
  bCtx.fillStyle = '#707070';
  bCtx.fillRect(0, 0, sz, sz);

  const ribs = 16;
  const rW = sz / ribs;
  for (let i = 0; i < ribs; i++) {
    const x = i * rW;
    ctx.fillStyle = '#293440';
    ctx.fillRect(x + 4, 0, rW * 0.45, sz);
    ctx.fillStyle = '#141a21';
    ctx.fillRect(x + rW * 0.52, 0, rW * 0.35, sz);
    bCtx.fillStyle = '#cfcfcf';
    bCtx.fillRect(x + 4, 0, rW * 0.45, sz);
    bCtx.fillStyle = '#282828';
    bCtx.fillRect(x + rW * 0.52, 0, rW * 0.35, sz);
  }

  return {
    map: finalizeTex(cMap, true, maxAniso, repX, repY, register),
    bumpMap: finalizeTex(cBump, false, maxAniso, repX, repY, register),
  };
}

/**
 * Riveted painted gunmetal structural steel girder texture.
 */
export function createSteelGirderPbr(
  maxAniso: number,
  repX: number,
  repY: number,
  register: (t: THREE.Texture) => void,
): PbrMaterialMaps {
  const sz = 256;
  const [cMap, ctx] = makeCanvas(sz, sz);
  const [cBump, bCtx] = makeCanvas(sz, sz);
  const [cRough, rCtx] = makeCanvas(sz, sz);

  ctx.fillStyle = '#2b3540';
  ctx.fillRect(0, 0, sz, sz);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, sz, sz);
  rCtx.fillStyle = '#707070';
  rCtx.fillRect(0, 0, sz, sz);

  for (let i = 0; i < 420; i++) {
    const x = hash1(i * 19.3) * sz;
    const y = hash1(i * 11.7) * sz;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(200,215,230,0.08)' : 'rgba(10,14,20,0.16)';
    ctx.fillRect(x, y, 22, 2);
    rCtx.fillStyle = i % 2 === 0 ? '#505050' : '#969696';
    rCtx.fillRect(x, y, 18, 2);
  }

  // Edge flange trim & bolts
  ctx.fillStyle = '#1d242c';
  ctx.fillRect(0, 0, sz, 18);
  ctx.fillRect(0, sz - 18, sz, 18);
  for (let bx = 24; bx < sz; bx += 48) {
    for (const by of [32, sz - 32]) {
      ctx.fillStyle = '#64748b';
      ctx.beginPath();
      ctx.arc(bx, by, 5, 0, Math.PI * 2);
      ctx.fill();
      bCtx.fillStyle = '#dcdcdc';
      bCtx.beginPath();
      bCtx.arc(bx, by, 5, 0, Math.PI * 2);
      bCtx.fill();
    }
  }

  return {
    map: finalizeTex(cMap, true, maxAniso, repX, repY, register),
    bumpMap: finalizeTex(cBump, false, maxAniso, repX, repY, register),
    roughnessMap: finalizeTex(cRough, false, maxAniso, repX, repY, register),
  };
}

/**
 * Natural human skin PBR texture with warm undertones, fine pores, light forearm hair,
 * subtle veins, and realistic satin-matte skin roughness variation.
 */
export function createHumanSkinPbr(
  maxAniso: number,
  register: (t: THREE.Texture) => void,
): PbrMaterialMaps {
  const sz = 512;
  const [cMap, ctx] = makeCanvas(sz, sz);
  const [cBump, bCtx] = makeCanvas(sz, sz);
  const [cRough, rCtx] = makeCanvas(sz, sz);

  const grad = ctx.createLinearGradient(0, 0, sz, sz);
  grad.addColorStop(0, '#e3b699');
  grad.addColorStop(0.5, '#dba887');
  grad.addColorStop(1, '#d19b7a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, sz, sz);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, sz, sz);
  rCtx.fillStyle = '#a8a8a8';
  rCtx.fillRect(0, 0, sz, sz);

  // Soft warm capillary / blush mottling (prevents flat plastic look!)
  for (let i = 0; i < 65; i++) {
    const x = hash1(i * 19.3) * sz;
    const y = hash1(i * 31.7) * sz;
    const rad = 26 + hash1(i * 7.1) * 78;
    const g = ctx.createRadialGradient(x, y, 2, x, y, rad);
    if (i % 3 === 0) {
      g.addColorStop(0, 'rgba(196, 118, 98, 0.14)');
    } else if (i % 3 === 1) {
      g.addColorStop(0, 'rgba(248, 218, 194, 0.14)');
    } else {
      g.addColorStop(0, 'rgba(116, 134, 152, 0.08)'); // faint cool undertone
    }
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }

  // Subtle branching forearm veins
  ctx.strokeStyle = 'rgba(92, 128, 136, 0.14)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (let v = 0; v < 3; v++) {
    const vx = 110 + v * 145;
    ctx.beginPath();
    ctx.moveTo(vx, 0);
    ctx.bezierCurveTo(vx + 22, 170, vx - 18, 330, vx + 10, sz);
    ctx.stroke();
  }

  // Fine skin pores & micro-texture bumps
  for (let i = 0; i < 4200; i++) {
    const x = hash1(i * 11.3) * sz;
    const y = hash1(i * 23.7) * sz;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(155, 102, 74, 0.12)' : 'rgba(255, 232, 214, 0.11)';
    ctx.fillRect(x, y, 2, 2);
    bCtx.fillStyle = i % 3 === 0 ? '#5c5c5c' : '#969696';
    bCtx.fillRect(x, y, 2, 2);
    rCtx.fillStyle = i % 4 === 0 ? '#8a8a8a' : '#bababa';
    rCtx.fillRect(x, y, 3, 3);
  }

  // Very subtle fine forearm hair strokes
  ctx.strokeStyle = 'rgba(92, 62, 42, 0.18)';
  ctx.lineWidth = 1.2;
  for (let h = 0; h < 190; h++) {
    const hx = hash1(h * 17.9 + 5) * sz;
    const hy = hash1(h * 29.1 + 3) * sz;
    const len = 10 + hash1(h * 4.3) * 14;
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(hx + (hash1(h * 8.1) - 0.5) * 6, hy + len);
    ctx.stroke();
  }

  // Subtle knuckle/skin creases
  ctx.strokeStyle = 'rgba(130, 82, 58, 0.14)';
  bCtx.strokeStyle = '#525252';
  for (let c = 0; c < 6; c++) {
    const cy = 60 + c * 74;
    ctx.lineWidth = 1.5;
    bCtx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, cy);
    ctx.lineTo(sz, cy + Math.sin(c) * 12);
    ctx.stroke();
    bCtx.beginPath();
    bCtx.moveTo(0, cy);
    bCtx.lineTo(sz, cy + Math.sin(c) * 12);
    bCtx.stroke();
  }

  return {
    map: finalizeTex(cMap, true, maxAniso, 1, 1, register),
    bumpMap: finalizeTex(cBump, false, maxAniso, 1, 1, register),
    roughnessMap: finalizeTex(cRough, false, maxAniso, 1, 1, register),
  };
}

/**
 * Crisp realistic wristwatch dial & chronograph sub-dials for the player's left wrist.
 */
export function createWatchDialTexture(
  maxAniso: number,
  register: (t: THREE.Texture) => void,
): THREE.CanvasTexture {
  const sz = 256;
  const [c, ctx] = makeCanvas(sz, sz);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, sz, sz);

  const cx = sz / 2;
  const cy = sz / 2;
  const grad = ctx.createRadialGradient(cx - 24, cy - 28, 12, cx, cy, 118);
  grad.addColorStop(0, '#1e293b');
  grad.addColorStop(1, '#05080d');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, 118, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 8;
  ctx.stroke();

  // Minute & hour markers
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2 - Math.PI / 2;
    const major = i % 5 === 0;
    const r0 = major ? 88 : 98;
    const r1 = 108;
    ctx.strokeStyle = major ? '#f8fafc' : '#64748b';
    ctx.lineWidth = major ? 5 : 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.stroke();
  }

  // Date window
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(cx + 38, cy - 12, 34, 24);
  ctx.fillStyle = '#0f172a';
  ctx.font = '900 18px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('30', cx + 55, cy + 7);

  // Subtle green lume branding
  ctx.fillStyle = '#34d399';
  ctx.font = '800 14px "JetBrains Mono", monospace';
  ctx.fillText('SHIFT PRO', cx, cy - 38);

  // Hands (set to ~2:46)
  ctx.strokeStyle = '#f8fafc';
  ctx.lineCap = 'round';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + 52, cy - 22);
  ctx.stroke();
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx - 64, cy + 38);
  ctx.stroke();
  // Orange sweeping seconds hand
  ctx.strokeStyle = '#f97316';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx, cy + 16);
  ctx.lineTo(cx - 22, cy - 82);
  ctx.stroke();
  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.arc(cx, cy, 8, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, Math.min(8, maxAniso));
  register(tex);
  return tex;
}

/**
 * Layered paper-edge striations for thick stacks of receipts (hands, drop tray, bot cargo).
 */
export function createPaperStackSidePbr(
  maxAniso: number,
  register: (t: THREE.Texture) => void,
): PbrMaterialMaps {
  const sz = 256;
  const [cMap, ctx] = makeCanvas(sz, sz);
  const [cBump, bCtx] = makeCanvas(sz, sz);

  ctx.fillStyle = '#ebe4d2';
  ctx.fillRect(0, 0, sz, sz);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, sz, sz);

  for (let y = 0; y < sz; y += 3) {
    const pick = hash1(y * 7.3);
    ctx.fillStyle =
      pick > 0.88
        ? '#f5df8c' // occasional VIP gold edge peeking out!
        : pick > 0.72
          ? '#dce5ec'
          : pick > 0.4
            ? '#f6f1e4'
            : '#c7beab';
    ctx.fillRect(0, y, sz, 2);
    ctx.fillStyle = 'rgba(72, 64, 52, 0.34)';
    ctx.fillRect(0, y + 2, sz, 1);

    bCtx.fillStyle = pick > 0.5 ? '#c4c4c4' : '#424242';
    bCtx.fillRect(0, y, sz, 2);
  }

  return {
    map: finalizeTex(cMap, true, maxAniso, 1, 2, register),
    bumpMap: finalizeTex(cBump, false, maxAniso, 1, 2, register),
  };
}

/**
 * Subtle matte thermal paper fiber grain bump map so individual receipts react realistically to light.
 */
export function createThermalPaperBumpMap(
  maxAniso: number,
  register: (t: THREE.Texture) => void,
): THREE.CanvasTexture {
  const sz = 256;
  const [c, ctx] = makeCanvas(sz, sz);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, sz, sz);
  for (let i = 0; i < 1800; i++) {
    const x = hash1(i * 13.1) * sz;
    const y = hash1(i * 29.7) * sz;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(175,175,175,0.35)' : 'rgba(85,85,85,0.35)';
    ctx.fillRect(x, y, 2 + hash1(i * 4.3) * 5, 1.5);
  }
  // Subtle crumpled fold lines
  ctx.strokeStyle = 'rgba(40,40,40,0.4)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 118);
  ctx.lineTo(sz, 134);
  ctx.moveTo(0, 198);
  ctx.lineTo(sz, 184);
  ctx.stroke();
  return finalizeTex(c, false, maxAniso, 1, 1, register);
}

/**
 * Stenciled industrial braced wooden shipping crate with corner brackets, nails, & cargo stamps.
 */
export function createShippingCratePbr(
  maxAniso: number,
  register: (t: THREE.Texture) => void,
): PbrMaterialMaps {
  const sz = 512;
  const [cMap, ctx] = makeCanvas(sz, sz);
  const [cBump, bCtx] = makeCanvas(sz, sz);

  ctx.fillStyle = '#9c7246';
  ctx.fillRect(0, 0, sz, sz);
  bCtx.fillStyle = '#707070';
  bCtx.fillRect(0, 0, sz, sz);

  // Horizontal inner planks
  for (let p = 0; p < 8; p++) {
    const y0 = p * 64;
    const tone = hash1(p * 11.7);
    ctx.fillStyle = `rgb(${144 + Math.floor(tone * 24)},${102 + Math.floor(tone * 18)},${62 + Math.floor(tone * 14)})`;
    ctx.fillRect(0, y0, sz, 60);
    ctx.fillStyle = '#3f2a15';
    ctx.fillRect(0, y0 + 60, sz, 4);
    bCtx.fillStyle = '#262626';
    bCtx.fillRect(0, y0 + 60, sz, 4);
  }

  // Heavy outer timber framing & diagonal cross brace
  ctx.fillStyle = '#7c5631';
  bCtx.fillStyle = '#cfcfcf';
  for (const target of [ctx, bCtx]) {
    target.fillRect(0, 0, sz, 44);
    target.fillRect(0, sz - 44, sz, 44);
    target.fillRect(0, 0, 44, sz);
    target.fillRect(sz - 44, 0, 44, sz);

    target.save();
    target.translate(sz / 2, sz / 2);
    target.rotate(Math.PI / 4);
    target.fillRect(-22, -320, 44, 640);
    target.restore();
  }

  // Dark steel corner brackets & rivets
  ctx.fillStyle = '#2d3748';
  for (const [bx, by] of [[0, 0], [sz - 58, 0], [0, sz - 58], [sz - 58, sz - 58]]) {
    ctx.fillRect(bx, by, 58, 16);
    ctx.fillRect(bx, by, 16, 58);
  }

  // Crisp black industrial stencil label
  ctx.fillStyle = 'rgba(20, 22, 26, 0.78)';
  ctx.font = '900 32px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('THERMAL ROLLS', sz / 2, 130);
  ctx.font = '800 22px "JetBrains Mono", monospace';
  ctx.fillText('BAY 04 · KEEP DRY', sz / 2, 412);

  return {
    map: finalizeTex(cMap, true, maxAniso, 1, 1, register),
    bumpMap: finalizeTex(cBump, false, maxAniso, 1, 1, register),
  };
}

/**
 * Industrial ribbed steel chemical/ink drum side texture with rolling hoops & caution badge.
 */
export function createSteelDrumPbr(
  baseHex: string,
  labelText: string,
  maxAniso: number,
  register: (t: THREE.Texture) => void,
): PbrMaterialMaps {
  const sz = 512;
  const [cMap, ctx] = makeCanvas(sz, sz);
  const [cBump, bCtx] = makeCanvas(sz, sz);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, sz, sz);
  bCtx.fillStyle = '#787878';
  bCtx.fillRect(0, 0, sz, sz);

  // Subtle grime gradient bottom
  const grime = ctx.createLinearGradient(0, sz * 0.65, 0, sz);
  grime.addColorStop(0, 'rgba(0,0,0,0)');
  grime.addColorStop(1, 'rgba(18,16,14,0.42)');
  ctx.fillStyle = grime;
  ctx.fillRect(0, sz * 0.65, sz, sz * 0.35);

  // White stenciled industrial drum band & warning label
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(0, 198, sz, 114);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 198, sz, 10);
  ctx.fillRect(0, 302, sz, 10);
  ctx.font = '900 38px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(labelText, sz / 2, 268);

  // Embossed rolling steel hoops
  for (const hy of [14, 152, 358, sz - 26]) {
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(0, hy, sz, 8);
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.fillRect(0, hy + 8, sz, 8);
    bCtx.fillStyle = '#efefef';
    bCtx.fillRect(0, hy, sz, 12);
    bCtx.fillStyle = '#2d2d2d';
    bCtx.fillRect(0, hy + 12, sz, 8);
  }

  return {
    map: finalizeTex(cMap, true, maxAniso, 1, 1, register),
    bumpMap: finalizeTex(cBump, false, maxAniso, 1, 1, register),
  };
}

/**
 * Powder-coated dark steel checkout counter cabinet with access seams, vents & rivets.
 */
export function createCounterCabinetPbr(
  maxAniso: number,
  register: (t: THREE.Texture) => void,
): PbrMaterialMaps {
  const sz = 512;
  const [cMap, ctx] = makeCanvas(sz, sz);
  const [cBump, bCtx] = makeCanvas(sz, sz);

  ctx.fillStyle = '#232c36';
  ctx.fillRect(0, 0, sz, sz);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, sz, sz);

  // Powder-coat fine speckle
  for (let i = 0; i < 3200; i++) {
    const x = hash1(i * 19.3) * sz;
    const y = hash1(i * 37.1) * sz;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Cabinet bay doors + louvers + rivets
  for (let p = 0; p < 2; p++) {
    const px = 18 + p * 246;
    ctx.strokeStyle = 'rgba(10, 14, 18, 0.72)';
    ctx.lineWidth = 5;
    ctx.strokeRect(px, 24, 230, sz - 48);
    bCtx.strokeStyle = '#242424';
    bCtx.lineWidth = 6;
    bCtx.strokeRect(px, 24, 230, sz - 48);

    // Corner rivets
    for (const [rx, ry] of [[px + 14, 38], [px + 216, 38], [px + 14, sz - 38], [px + 216, sz - 38]]) {
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath();
      ctx.arc(rx, ry, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Lower cooling vent slots
    for (let v = 0; v < 5; v++) {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(px + 42, sz - 120 + v * 12, 146, 5);
      bCtx.fillStyle = '#181818';
      bCtx.fillRect(px + 42, sz - 120 + v * 12, 146, 6);
    }
  }

  return {
    map: finalizeTex(cMap, true, maxAniso, 2, 1, register),
    bumpMap: finalizeTex(cBump, false, maxAniso, 2, 1, register),
  };
}

/**
 * Crisp realistic stacked US-style cash bill texture inside the open checkout register drawer.
 */
export function createDollarBillTexture(
  maxAniso: number,
  register: (t: THREE.Texture) => void,
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 128);
  ctx.fillStyle = '#d4e2c8';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#166534';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 240, 112);
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 18, 220, 92);

  // Portrait oval
  ctx.fillStyle = '#3f6212';
  ctx.beginPath();
  ctx.ellipse(128, 64, 30, 38, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ecfccb';
  ctx.font = '900 26px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('$', 128, 73);

  ctx.fillStyle = '#14532d';
  ctx.font = '900 20px "JetBrains Mono", monospace';
  ctx.fillText('1', 36, 42);
  ctx.fillText('1', 220, 42);
  ctx.fillText('1', 36, 102);
  ctx.fillText('1', 220, 102);

  // Tan paper bank strap around center
  ctx.fillStyle = 'rgba(217, 119, 6, 0.72)';
  ctx.fillRect(108, 0, 40, 128);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, Math.min(8, maxAniso));
  register(tex);
  return tex;
}

/**
 * Realistic card reader / PIN pad top face with LCD screen, NFC tap icon, & color-coded keypad.
 */
export function createPinPadTexture(
  maxAniso: number,
  register: (t: THREE.Texture) => void,
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 320);
  ctx.fillStyle = '#181e26';
  ctx.fillRect(0, 0, 256, 320);

  // Backlit blue LCD display
  ctx.fillStyle = '#0c4a6e';
  ctx.fillRect(24, 24, 208, 86);
  ctx.fillStyle = '#e0f2fe';
  ctx.font = '800 20px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('READY TO SCAN', 128, 62);
  ctx.fillStyle = '#7dd3fc';
  ctx.font = '700 16px "JetBrains Mono", monospace';
  ctx.fillText('TAP · INSERT', 128, 90);

  // Numeric keypad 3x3
  const labels = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
  for (let i = 0; i < 9; i++) {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const kx = 28 + col * 68;
    const ky = 132 + row * 44;
    ctx.fillStyle = '#334155';
    ctx.fillRect(kx, ky, 58, 36);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 20px "JetBrains Mono", monospace';
    ctx.fillText(labels[i], kx + 29, ky + 25);
  }

  // Red CANCEL / Yellow CLEAR / Green ENTER buttons
  const actions: Array<[string, string, number]> = [
    ['X', '#dc2626', 28],
    ['<', '#eab308', 96],
    ['OK', '#16a34a', 164],
  ];
  for (const [txt, col, kx] of actions) {
    ctx.fillStyle = col;
    ctx.fillRect(kx, 266, 58, 36);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 18px "JetBrains Mono", monospace';
    ctx.fillText(txt, kx + 29, 290);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, Math.min(8, maxAniso));
  register(tex);
  return tex;
}

/**
 * Heavy black rubber diamond-plate anti-fatigue floor mat texture.
 */
export function createDiamondPlateMatPbr(
  maxAniso: number,
  register: (t: THREE.Texture) => void,
): PbrMaterialMaps {
  const sz = 256;
  const [cMap, ctx] = makeCanvas(sz, sz);
  const [cBump, bCtx] = makeCanvas(sz, sz);

  ctx.fillStyle = '#181e24';
  ctx.fillRect(0, 0, sz, sz);
  bCtx.fillStyle = '#505050';
  bCtx.fillRect(0, 0, sz, sz);

  for (let y = 16; y < sz; y += 32) {
    for (let x = 16; x < sz; x += 32) {
      const ang = ((x + y) / 32) % 2 === 0 ? Math.PI / 4 : -Math.PI / 4;
      for (const target of [ctx, bCtx]) {
        target.save();
        target.translate(x, y);
        target.rotate(ang);
        target.fillStyle = target === ctx ? '#2c3540' : '#dadada';
        target.fillRect(-10, -4, 20, 8);
        target.restore();
      }
    }
  }

  return {
    map: finalizeTex(cMap, true, maxAniso, 3, 2, register),
    bumpMap: finalizeTex(cBump, false, maxAniso, 3, 2, register),
  };
}
