import * as THREE from 'three';
import {
  createApronFabricPbr,
  createBotChassisPbr,
  createBrickDadoPbr,
  createBrushedSteelPbr,
  createConveyorRubberPbr,
  createCorrugatedSteelWallPbr,
  createCounterCabinetPbr,
  createDarkDeckCeilingPbr,
  createDiamondPlateMatPbr,
  createDollarBillTexture,
  createFactoryConcreteFloorPbr,
  createHazardStripePbr,
  createHumanSkinPbr,
  createPaperStackSidePbr,
  createPinPadTexture,
  createReceiptMountainCorePbr,
  createShippingCratePbr,
  createSteelDrumPbr,
  createSteelGirderPbr,
  createThermalPaperBumpMap,
  createWatchDialTexture,
  createWoodPalletPbr,
} from './PbrTextures';
import {
  MOUND_PEAK_HEIGHT,
  MOUND_RADIUS,
  PILE_TOTAL,
  STORE_DEPTH,
  STORE_WIDTH,
  formatCount,
  getBotDef,
} from './rules';
import type { BotKind, ReceiptTier } from './types';

export interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

// Cathedral-scale 1,000,000-receipt mountain on the left & checkout scanner counter on the right!
export const BIG_PILE_POS = new THREE.Vector3(-21.5, 0, -2.5);
export const SCANNER_POS = new THREE.Vector3(16.8, 0, -1.5);

export interface ReceiptTextures {
  createMesh: (tier: ReceiptTier, styleIndex?: number) => THREE.Mesh;
  getMaterial: (tier: ReceiptTier) => THREE.MeshStandardMaterial;
  getGeometry: (styleIndex?: number) => THREE.BufferGeometry;
  dispose: () => void;
}

export interface StoreRoomRig {
  group: THREE.Group;
  update: (dt: number) => void;
  setDiscoMode: (on: boolean) => void;
  dispose: () => void;
}

export interface BigReceiptPileRig {
  group: THREE.Group;
  centerWorld: THREE.Vector3;
  coreRadius: number;
  moundRadius: number;
  moundPeakHeight: number;
  palletHalfW: number;
  palletHalfD: number;
  pickupRadius: number;
  tierMeshes: Record<ReceiptTier, THREE.InstancedMesh>;
  instanceTiers: Map<THREE.InstancedMesh, ReceiptTier>;
  takeInstance: (tier: ReceiptTier, instanceId: number) => boolean;
  restoreAllInstances: () => void;
  setPileCount: (remaining: number) => void;
  setFillRatio: (ratio: number) => void;
  update: (dt: number) => void;
  dispose: () => void;
}

export interface MiddleScannerRig {
  group: THREE.Group;
  scannerGlassWorld: THREE.Vector3;
  trayWorld: THREE.Vector3;
  collider: BoxCollider;
  scanBayBounds: BoxCollider;
  triggerBeepFlash: (totalText: string, scannedCount: number, remaining: number, lineText?: string, perfect?: boolean) => void;
  setTrayCount: (count: number, maxCap: number, topTier: ReceiptTier) => void;
  setGoldenLaser: (enabled: boolean) => void;
  update: (
    dt: number,
    atBayWithReceipts: boolean,
    isScanning: boolean,
    heldCount: number,
    batchTotalText: string,
    externalLaserPos?: number | null,
  ) => void;
  dispose: () => void;
}

export interface FirstPersonHandsRig {
  group: THREE.Group;
  triggerGrab: () => void;
  triggerTuck: () => void;
  triggerScanSwipe: () => void;
  setScanHover: (active: boolean, tier: ReceiptTier, laserPos01: number) => void;
  setGearState: (opts: { neonWatch: boolean; proGloves: boolean; leafBlower: boolean; blowing: boolean }) => void;
  getRightHandWorldPos: (out: THREE.Vector3) => THREE.Vector3;
  getLeftStackWorldPos: (out: THREE.Vector3) => THREE.Vector3;
  update: (
    dt: number,
    moveSpeed01: number,
    heldTiers: ReceiptTier[],
    carryCap: number,
  ) => void;
  dispose: () => void;
}

export interface TitleHumanRig {
  group: THREE.Group;
  update: (dt: number) => void;
  dispose: () => void;
}

export interface BotRig {
  group: THREE.Group;
  update: (dt: number, moveSpeed01: number, carriedCount: number, carryCap: number, topTier: ReceiptTier, working: boolean) => void;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function hash1(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Generates crisp procedural thermal receipt textures for all 4 receipt tiers
 * (serrated edges, store headers, itemized prices, totals, bold barcodes).
 */
function buildReceiptTexture(tier: ReceiptTier, maxAniso: number): THREE.CanvasTexture {
  const presets: Record<
    ReceiptTier,
    { paper: string; accent: string; store: string; sub: string; items: [string, string][]; total: string; seed: number }
  > = {
    standard: {
      paper: '#f5f0e3',
      accent: '#334155',
      store: 'CORNER MART #04',
      sub: 'CUSTOMER RECEIPT',
      items: [['PAPER TOWELS', '$4.99'], ['WATER 6-PK', '$3.75'], ['BATTERIES AA', '$6.49'], ['SNACK PACK', '$2.89']],
      total: '$19.56',
      seed: 1,
    },
    grocery: {
      paper: '#ebe4d2',
      accent: '#0369a1',
      store: 'FRESH GROCER',
      sub: 'LANE 01 · EXPRESS',
      items: [['ORGANIC APPLES', '$7.40'], ['WHOLE MILK', '$4.89'], ['SOURDOUGH', '$5.50'], ['COFFEE BEANS', '$13.99'], ['EGGS DOZEN', '$5.25']],
      total: '$39.99',
      seed: 2,
    },
    hardware: {
      paper: '#e7edf2',
      accent: '#b45309',
      store: 'MEGA HARDWARE',
      sub: 'BULK CONTRACTOR SLIP',
      items: [['DRILL BIT SET', '$24.50'], ['WORK GLOVES', '$14.99'], ['PAINT ROLLER', '$11.80'], ['LADDER STRAP', '$18.40']],
      total: '$75.27',
      seed: 3,
    },
    vip_gold: {
      paper: '#fef08a',
      accent: '#854d0e',
      store: '★ VIP GOLD SLIP ★',
      sub: 'BONUS PRIZE RECEIPT',
      items: [['VIP REBATE', '$50.00'], ['MEMBER BONUS', '$25.00'], ['GOLD REWARD', '$20.00']],
      total: '$95.00',
      seed: 4,
    },
  };

  const p = presets[tier];
  const [c, ctx] = makeCanvas(512, 896);
  ctx.scale(2, 2);
  ctx.clearRect(0, 0, 256, 448);

  ctx.fillStyle = p.paper;
  ctx.beginPath();
  ctx.moveTo(10, 14);
  for (let x = 10; x <= 246; x += 12) {
    ctx.lineTo(x + 6, 4);
    ctx.lineTo(x + 12, 14);
  }
  ctx.lineTo(246, 434);
  for (let x = 246; x >= 10; x -= 12) {
    ctx.lineTo(x - 6, 444);
    ctx.lineTo(x - 12, 434);
  }
  ctx.closePath();
  ctx.fill();

  // Crisp paper outline so layered curled sheets pop cleanly against the huge mountain
  ctx.strokeStyle = tier === 'vip_gold' ? 'rgba(161, 98, 7, 0.72)' : 'rgba(87, 83, 78, 0.56)';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Subtle top accent band
  ctx.fillStyle = p.accent;
  ctx.fillRect(14, 18, 228, 12);

  // Subtle paper crease mottling
  for (let i = 0; i < 120; i++) {
    const x = 16 + hash1(i + p.seed * 73) * 224;
    const y = 32 + hash1(i * 3 + p.seed * 41) * 392;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(120, 113, 108, 0.08)' : 'rgba(255, 255, 255, 0.18)';
    ctx.fillRect(x, y, 8 + (i % 9), 2);
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#0f172a';
  ctx.font = '800 22px "JetBrains Mono", monospace';
  ctx.fillText(p.store, 128, 60);
  ctx.fillStyle = p.accent;
  ctx.font = '700 13px "JetBrains Mono", monospace';
  ctx.fillText(p.sub, 128, 82);
  ctx.fillStyle = '#475569';
  ctx.fillText('12/30/2026  POS #01', 128, 102);
  ctx.fillText('- - - - - - - - - - - -', 128, 122);

  ctx.font = '700 14px "JetBrains Mono", monospace';
  let y = 148;
  for (const [label, price] of p.items) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#1f2328';
    ctx.fillText(label, 24, y);
    ctx.textAlign = 'right';
    ctx.fillText(price, 232, y);
    y += 28;
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#475569';
  ctx.fillText('- - - - - - - - - - - -', 128, y + 6);

  ctx.font = '900 22px "JetBrains Mono", monospace';
  ctx.fillStyle = '#0f172a';
  ctx.textAlign = 'left';
  ctx.fillText('TOTAL', 24, y + 38);
  ctx.textAlign = 'right';
  ctx.fillText(p.total, 232, y + 38);

  // Crisp vertical black barcode
  const barTop = Math.min(318, y + 56);
  const barH = 64;
  ctx.fillStyle = '#0a0a0a';
  let bx = 34;
  let bi = 0;
  while (bx < 222) {
    const w = hash1(bx * 0.8 + p.seed * 19 + bi) > 0.5 ? 4 : 2;
    const gap = hash1(bx * 1.2 + p.seed * 31 + bi) > 0.58 ? 5 : 3;
    ctx.fillRect(bx, barTop, w, barH);
    bx += w + gap;
    bi++;
  }
  ctx.textAlign = 'center';
  ctx.font = '700 12px "JetBrains Mono", monospace';
  ctx.fillStyle = '#334155';
  ctx.fillText(`0482${p.seed}991840${p.seed}`, 128, barTop + barH + 18);
  ctx.font = '800 13px "JetBrains Mono", monospace';
  ctx.fillText('THANK YOU!', 128, barTop + barH + 38);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, Math.min(8, maxAniso));
  tex.needsUpdate = true;
  return tex;
}

function createCurledSheetGeo(style: number, w: number, h: number): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(w, h, 3, 6);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const nx = x / (w * 0.5);
    const ny = y / (h * 0.5);
    let z = 0;
    if (style === 0) {
      z = Math.sin(ny * 2.2) * 0.08 + nx * nx * 0.03;
    } else if (style === 1) {
      z = (1 - ny * ny) * 0.14 - Math.abs(nx) * 0.03;
    } else {
      z = ny * ny * 0.11 + Math.sin(nx * 2.6 + ny * 2.0) * 0.045;
    }
    pos.setZ(i, z);
  }
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

export function createReceiptLibrary(maxAniso: number): ReceiptTextures {
  const tiers: ReceiptTier[] = ['standard', 'grocery', 'hardware', 'vip_gold'];
  const texMap = {} as Record<ReceiptTier, THREE.CanvasTexture>;
  const matMap = {} as Record<ReceiptTier, THREE.MeshStandardMaterial>;
  const geos = [
    createCurledSheetGeo(0, 0.52, 0.88),
    createCurledSheetGeo(1, 0.54, 0.92),
    createCurledSheetGeo(2, 0.5, 0.84),
  ];

  const paperBump = createThermalPaperBumpMap(maxAniso, () => {});
  for (const tier of tiers) {
    const tex = buildReceiptTexture(tier, maxAniso);
    texMap[tier] = tex;
    matMap[tier] = new THREE.MeshStandardMaterial({
      map: tex,
      bumpMap: paperBump,
      bumpScale: 0.012,
      alphaTest: 0.35,
      side: THREE.DoubleSide,
      roughness: tier === 'vip_gold' ? 0.32 : 0.88,
      metalness: tier === 'vip_gold' ? 0.52 : 0.02,
      emissive: tier === 'vip_gold' ? 0x713f12 : 0x000000,
      emissiveIntensity: tier === 'vip_gold' ? 0.22 : 0,
    });
  }

  return {
    createMesh: (tier: ReceiptTier, styleIndex = 0) => {
      const m = new THREE.Mesh(geos[Math.abs(styleIndex) % geos.length], matMap[tier]);
      m.castShadow = true;
      m.receiveShadow = true;
      return m;
    },
    getMaterial: (tier: ReceiptTier) => matMap[tier],
    getGeometry: (styleIndex = 0) => geos[Math.abs(styleIndex) % geos.length],
    dispose: () => {
      paperBump.dispose();
      for (const g of geos) g.dispose();
      for (const t of tiers) {
        texMap[t].dispose();
        matMap[t].dispose();
      }
    },
  };
}

/**
 * Industrial Receipt-Sorting Factory Hall enclosing the colossal 1,000,000 receipt hopper pit
 * on the left & the Checkout Lane 1 optical scanner station on the right.
 */
export function buildStoreRoom3D(maxAniso: number): StoreRoomRig {
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];
  const tg = <T extends THREE.BufferGeometry>(g: T): T => { geos.push(g); return g; };
  const tm = <T extends THREE.Material>(m: T): T => { mats.push(m); return m; };
  const tt = (t: THREE.Texture) => { texs.push(t); };

  const wallH = 18.8;
  const halfW = STORE_WIDTH / 2;
  const halfD = STORE_DEPTH / 2;

  // 1. Poured weathered factory concrete floor PBR (1024x1024 with scuffs & oil sheen)
  const floorPbr = createFactoryConcreteFloorPbr(maxAniso, 10, 7, tt);
  const floorMat = tm(
    new THREE.MeshStandardMaterial({
      map: floorPbr.map,
      bumpMap: floorPbr.bumpMap,
      bumpScale: 0.024,
      roughnessMap: floorPbr.roughnessMap,
      roughness: 0.68,
      metalness: 0.14,
    }),
  );
  const floor = new THREE.Mesh(tg(new THREE.PlaneGeometry(STORE_WIDTH, STORE_DEPTH)), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  // 2. Painted scuffed industrial safety yellow walkway lines & crosswalk from the 1M pile pit -> Lane 1 scanner
  const hazardFloorMat = tm(
    new THREE.MeshStandardMaterial({
      color: 0xeab308,
      roughness: 0.62,
      metalness: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  const guideA = new THREE.Mesh(tg(new THREE.PlaneGeometry(18.0, 0.3)), hazardFloorMat);
  guideA.rotation.x = -Math.PI / 2;
  guideA.position.set(4.5, 0.015, 2.9);
  guideA.receiveShadow = true;
  const guideB = guideA.clone();
  guideB.position.z = -5.8;
  group.add(guideA, guideB);

  // Crosswalk stripes connecting mountain walkway to front Shredder / Hoop zones
  const cwGeo = tg(new THREE.PlaneGeometry(0.55, 2.2));
  for (let i = 0; i < 6; i++) {
    const stripe = new THREE.Mesh(cwGeo, hazardFloorMat);
    stripe.rotation.x = -Math.PI / 2;
    stripe.position.set(1.0 + i * 1.15, 0.016, 10.2);
    group.add(stripe);
  }

  // Painted floor bay markings ("LANE 01", "BAY 04")
  const addFloorLabel = (text: string, x: number, z: number, w: number, h: number, color = '#facc15') => {
    const [fc, fCtx] = makeCanvas(512, 160);
    fCtx.clearRect(0, 0, 512, 160);
    fCtx.strokeStyle = color;
    fCtx.lineWidth = 8;
    fCtx.strokeRect(10, 10, 492, 140);
    fCtx.textAlign = 'center';
    fCtx.fillStyle = color;
    fCtx.font = '800 58px "JetBrains Mono", monospace';
    fCtx.fillText(text, 256, 100);
    const t = new THREE.CanvasTexture(fc);
    t.colorSpace = THREE.SRGBColorSpace;
    tt(t);
    const m = new THREE.Mesh(
      tg(new THREE.PlaneGeometry(w, h)),
      tm(new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.72, depthWrite: false })),
    );
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.02, z);
    group.add(m);
  };
  addFloorLabel('BAY 04 · PIT', 0.2, 6.2, 5.2, 1.6);
  addFloorLabel('TOSS ZONE', 25.0, 12.5, 4.8, 1.5, '#fb923c');
  addFloorLabel('SHRED ZONE', 4.8, 19.0, 4.8, 1.5, '#fb7185');

  // 3. Industrial walls: brick dado lower + hazard cap + vertical corrugated steel cladding
  const corrPbr = createCorrugatedSteelWallPbr(maxAniso, 16, 3, tt);
  const wallSteelMat = tm(
    new THREE.MeshStandardMaterial({
      map: corrPbr.map,
      bumpMap: corrPbr.bumpMap,
      bumpScale: 0.05,
      roughnessMap: corrPbr.roughnessMap,
      roughness: 0.62,
      metalness: 0.42,
    }),
  );
  const brickPbr = createBrickDadoPbr(maxAniso, 18, 1.8, tt);
  const brickMat = tm(
    new THREE.MeshStandardMaterial({
      map: brickPbr.map,
      bumpMap: brickPbr.bumpMap,
      bumpScale: 0.04,
      roughness: 0.9,
      metalness: 0.04,
    }),
  );
  const girderPbr = createSteelGirderPbr(maxAniso, 1, 6, tt);
  const girderMat = tm(
    new THREE.MeshStandardMaterial({
      map: girderPbr.map,
      bumpMap: girderPbr.bumpMap,
      bumpScale: 0.025,
      roughnessMap: girderPbr.roughnessMap,
      roughness: 0.52,
      metalness: 0.78,
    }),
  );
  const hazardTrimPbr = createHazardStripePbr(maxAniso, 28, 1, tt);
  const hazardTrimMat = tm(
    new THREE.MeshStandardMaterial({
      map: hazardTrimPbr.map,
      roughness: 0.55,
      metalness: 0.18,
    }),
  );
  const frameDarkMat = tm(new THREE.MeshStandardMaterial({ color: 0x161d24, roughness: 0.42, metalness: 0.78 }));
  const windowGlassMat = tm(
    new THREE.MeshStandardMaterial({
      color: 0xffecd1,
      emissive: 0xffb36b,
      emissiveIntensity: 0.76,
      roughness: 0.16,
      metalness: 0.2,
    }),
  );
  const copperPipeMat = tm(new THREE.MeshStandardMaterial({ color: 0xb87333, roughness: 0.36, metalness: 0.85 }));
  const galvPipeMat = tm(new THREE.MeshStandardMaterial({ color: 0x6f7c8a, roughness: 0.4, metalness: 0.82 }));
  const craneMat = tm(new THREE.MeshStandardMaterial({ color: 0xd99e0e, roughness: 0.42, metalness: 0.48 }));

  const addWall = (len: number, x: number, z: number, rotY: number, hasWindows: boolean) => {
    const wg = new THREE.Group();
    wg.position.set(x, 0, z);
    wg.rotation.y = rotY;

    const lower = new THREE.Mesh(tg(new THREE.BoxGeometry(len, 2.7, 0.4)), brickMat);
    lower.position.y = 1.35;
    lower.receiveShadow = true;
    const stripe = new THREE.Mesh(tg(new THREE.BoxGeometry(len, 0.24, 0.46)), hazardTrimMat);
    stripe.position.y = 2.82;
    const upper = new THREE.Mesh(tg(new THREE.BoxGeometry(len, wallH - 2.94, 0.32)), wallSteelMat);
    upper.position.y = 2.94 + (wallH - 2.94) / 2;
    upper.receiveShadow = true;
    wg.add(lower, stripe, upper);

    if (hasWindows) {
      const winCount = Math.max(3, Math.floor(len / 14));
      for (let i = 0; i < winCount; i++) {
        const wx = -len / 2 + (i + 0.5) * (len / winCount);
        const frame = new THREE.Mesh(tg(new THREE.BoxGeometry(7.8, 3.8, 0.44)), frameDarkMat);
        frame.position.set(wx, 12.6, 0);
        const pane = new THREE.Mesh(tg(new THREE.BoxGeometry(7.4, 3.4, 0.46)), windowGlassMat);
        pane.position.set(wx, 12.6, 0);
        const mV = new THREE.Mesh(tg(new THREE.BoxGeometry(0.16, 3.45, 0.5)), frameDarkMat);
        mV.position.set(wx, 12.6, 0);
        const mH = new THREE.Mesh(tg(new THREE.BoxGeometry(7.45, 0.16, 0.5)), frameDarkMat);
        mH.position.set(wx, 12.6, 0);
        wg.add(frame, pane, mV, mH);
      }
    }
    group.add(wg);
  };

  addWall(STORE_WIDTH, 0, -halfD, 0, false);
  addWall(STORE_DEPTH, -halfW, 0, Math.PI / 2, false);
  addWall(STORE_DEPTH, halfW, 0, -Math.PI / 2, true);
  addWall(STORE_WIDTH, 0, halfD, Math.PI, true);

  // Back wall tall sunset-amber factory clerestory windows + soft volumetric sunbeams!
  const beamMat = tm(
    new THREE.MeshBasicMaterial({
      color: 0xffdf9a,
      transparent: true,
      opacity: 0.065,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  for (const wx of [-31, 31]) {
    const frame = new THREE.Mesh(tg(new THREE.BoxGeometry(8.2, 4.0, 0.44)), frameDarkMat);
    frame.position.set(wx, 13.0, -halfD + 0.04);
    const pane = new THREE.Mesh(tg(new THREE.BoxGeometry(7.8, 3.6, 0.46)), windowGlassMat);
    pane.position.set(wx, 13.0, -halfD + 0.04);
    const mV1 = new THREE.Mesh(tg(new THREE.BoxGeometry(0.16, 3.65, 0.5)), frameDarkMat);
    mV1.position.set(wx - 2.0, 13.0, -halfD + 0.04);
    const mV2 = mV1.clone();
    mV2.position.x = wx + 2.0;
    const mH = new THREE.Mesh(tg(new THREE.BoxGeometry(7.85, 0.16, 0.5)), frameDarkMat);
    mH.position.set(wx, 13.0, -halfD + 0.04);
    group.add(frame, pane, mV1, mV2, mH);

    // Volumetric warm sun shaft angled down toward the factory floor & mountain
    const beam = new THREE.Mesh(tg(new THREE.ConeGeometry(5.6, 20.0, 14, 1, true)), beamMat);
    beam.position.set(wx * 0.72, 6.2, -halfD + 10.5);
    beam.rotation.x = 0.74;
    beam.rotation.z = wx < 0 ? -0.18 : 0.18;
    group.add(beam);
  }

  // Steel Mezzanine Catwalk spanning back wall at y = 7.8m with glass Control Booth & railings!
  const mezY = 7.8;
  const mezDeck = new THREE.Mesh(tg(new THREE.BoxGeometry(STORE_WIDTH - 2, 0.35, 3.4)), girderMat);
  mezDeck.position.set(0, mezY, -halfD + 1.9);
  mezDeck.receiveShadow = true;
  const mezRailTop = new THREE.Mesh(tg(new THREE.BoxGeometry(STORE_WIDTH - 2, 0.12, 0.12)), craneMat);
  mezRailTop.position.set(0, mezY + 1.22, -halfD + 3.5);
  const mezRailMid = mezRailTop.clone();
  mezRailMid.position.y = mezY + 0.68;
  group.add(mezDeck, mezRailTop, mezRailMid);
  for (let rx = -36; rx <= 36; rx += 4.5) {
    const post = new THREE.Mesh(tg(new THREE.BoxGeometry(0.1, 1.25, 0.1)), craneMat);
    post.position.set(rx, mezY + 0.62, -halfD + 3.5);
    group.add(post);
  }

  // Elevated Control Booth glass office on the right mezzanine overlooking the floor
  const boothBox = new THREE.Mesh(tg(new THREE.BoxGeometry(8.5, 3.2, 2.8)), frameDarkMat);
  boothBox.position.set(17.5, mezY + 1.75, -halfD + 1.65);
  const boothGlass = new THREE.Mesh(
    tg(new THREE.BoxGeometry(7.8, 1.6, 0.12)),
    tm(new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.38 })),
  );
  boothGlass.position.set(17.5, mezY + 2.0, -halfD + 3.06);
  group.add(boothBox, boothGlass);

  // Diagonal orange steel staircase leading down from mezzanine on back-left of Lane 1
  const stairLen = 11.5;
  const stair = new THREE.Mesh(tg(new THREE.BoxGeometry(1.7, 0.32, stairLen)), craneMat);
  stair.position.set(7.5, mezY / 2, -halfD + 7.2);
  stair.rotation.x = 0.72;
  group.add(stair);

  // Industrial corrugated roll-up loading dock bay doors (twin bays!)
  const dockDoorPbr = createCorrugatedSteelWallPbr(maxAniso, 3, 2, tt);
  const dockDoorMat = tm(
    new THREE.MeshStandardMaterial({
      map: dockDoorPbr.map,
      bumpMap: dockDoorPbr.bumpMap,
      bumpScale: 0.04,
      roughness: 0.52,
      metalness: 0.68,
    }),
  );
  for (const dx of [33.5]) {
    const dockFrame = new THREE.Mesh(tg(new THREE.BoxGeometry(7.6, 6.4, 0.46)), hazardTrimMat);
    dockFrame.position.set(dx, 3.2, -halfD + 0.24);
    const dockDoor = new THREE.Mesh(tg(new THREE.BoxGeometry(6.8, 5.9, 0.5)), dockDoorMat);
    dockDoor.position.set(dx, 2.95, -halfD + 0.24);
    dockDoor.rotation.z = Math.PI / 2;
    dockDoor.scale.set(5.9 / 6.8, 6.8 / 5.9, 1);
    group.add(dockFrame, dockDoor);
  }

  // Heavy riveted gunmetal I-beam columns framing bays cleanly
  const colGeo = tg(new THREE.BoxGeometry(0.95, wallH, 0.95));
  for (const cx of [-36, -15, 15, 36]) {
    const col = new THREE.Mesh(colGeo, girderMat);
    col.position.set(cx, wallH / 2, -halfD + 0.48);
    col.receiveShadow = true;
    col.castShadow = true;
    const baseFoot = new THREE.Mesh(tg(new THREE.BoxGeometry(1.3, 1.0, 1.3)), hazardTrimMat);
    baseFoot.position.set(cx, 0.5, -halfD + 0.48);
    group.add(col, baseFoot);
  }

  // Overhead horizontal industrial pipes & twin galvanized HVAC ducts along back wall
  const duct = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.72, 0.72, STORE_WIDTH - 2, 16)), galvPipeMat);
  duct.rotation.z = Math.PI / 2;
  duct.position.set(0, 16.4, -halfD + 1.35);
  const pipeA = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.22, 0.22, STORE_WIDTH - 2, 12)), copperPipeMat);
  pipeA.rotation.z = Math.PI / 2;
  pipeA.position.set(0, 6.95, -halfD + 0.55);
  const pipeB = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.16, 0.16, STORE_WIDTH - 2, 12)), galvPipeMat);
  pipeB.rotation.z = Math.PI / 2;
  pipeB.position.set(0, 6.35, -halfD + 0.48);
  group.add(duct, pipeA, pipeB);

  // Giant glowing LED scoreboard banner framed cleanly between columns (-15..15) above mezzanine!
  const [bC, bCtx] = makeCanvas(1440, 260);
  bCtx.fillStyle = '#0c131a';
  bCtx.fillRect(0, 0, 1440, 260);
  bCtx.strokeStyle = '#facc15';
  bCtx.lineWidth = 14;
  bCtx.strokeRect(10, 10, 1420, 240);
  bCtx.fillStyle = '#eab308';
  bCtx.fillRect(30, 28, 1380, 14);
  bCtx.textAlign = 'center';
  bCtx.fillStyle = '#fde047';
  bCtx.font = '800 72px "Bricolage Grotesque", sans-serif';
  bCtx.fillText('MEGA RECEIPT FACTORY · 1,000,000', 720, 132, 1340);
  bCtx.fillStyle = '#bae6fd';
  bCtx.font = '700 30px "JetBrains Mono", monospace';
  bCtx.fillText('SCAN · SHRED · PAPER TOSS · BOUNCE PAD · SUMMIT DUCK', 720, 198, 1340);
  const bannerTex = new THREE.CanvasTexture(bC);
  bannerTex.colorSpace = THREE.SRGBColorSpace;
  bannerTex.anisotropy = Math.max(1, Math.min(8, maxAniso));
  texs.push(bannerTex);
  const banner = new THREE.Mesh(
    tg(new THREE.PlaneGeometry(24.0, 4.3)),
    tm(new THREE.MeshBasicMaterial({ map: bannerTex })),
  );
  banner.position.set(0, 13.0, -halfD + 0.4);
  group.add(banner);

  // Perimeter realistic industrial props: braced stenciled crates, labeled steel drums, shelving rack, clock!
  const cratePbr = createShippingCratePbr(maxAniso, tt);
  const crateMat = tm(
    new THREE.MeshStandardMaterial({
      map: cratePbr.map,
      bumpMap: cratePbr.bumpMap,
      bumpScale: 0.038,
      roughness: 0.86,
      metalness: 0.08,
    }),
  );
  const addCrate = (x: number, y: number, z: number, sx: number, sy: number, sz: number, ry = 0) => {
    const c = new THREE.Mesh(tg(new THREE.BoxGeometry(sx, sy, sz)), crateMat);
    c.position.set(x, y + sy / 2, z);
    c.rotation.y = ry;
    c.castShadow = true;
    c.receiveShadow = true;
    group.add(c);
  };
  addCrate(5.2, 0, -halfD + 1.5, 2.4, 1.9, 2.2, 0.08);
  addCrate(5.3, 1.9, -halfD + 1.55, 1.7, 1.45, 1.7, -0.15);
  addCrate(8.1, 0, -halfD + 1.4, 2.1, 1.6, 2.0, -0.05);
  addCrate(39.0, 0, 18.0, 2.6, 2.0, 2.2, -0.12);
  addCrate(39.0, 2.0, 18.2, 1.8, 1.6, 1.8, 0.14);

  const drumGeo = tg(new THREE.CylinderGeometry(0.5, 0.5, 1.35, 20));
  const drumSpecs: Array<[string, string, number, number]> = [
    ['#0f766e', 'SOLVENT', 38.2, -halfD + 1.8],
    ['#c2410c', 'INK #4', 39.3, -halfD + 1.85],
    ['#1d4ed8', 'LUBE OIL', 37.3, -halfD + 2.8],
  ];
  const capDrumMat = tm(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.8 }));
  for (const [hex, label, dx, dz] of drumSpecs) {
    const dp = createSteelDrumPbr(hex, label, maxAniso, tt);
    const dm = tm(
      new THREE.MeshStandardMaterial({
        map: dp.map,
        bumpMap: dp.bumpMap,
        bumpScale: 0.03,
        roughness: 0.46,
        metalness: 0.62,
      }),
    );
    const drum = new THREE.Mesh(drumGeo, dm);
    drum.position.set(dx, 0.675, dz);
    drum.castShadow = true;
    drum.receiveShadow = true;
    const bung = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 8)), capDrumMat);
    bung.position.set(dx + 0.16, 1.36, dz - 0.1);
    group.add(drum, bung);
  }

  // Heavy steel warehouse shelving rack loaded with cardboard archive boxes & white thermal rolls
  const rackX = 19.5;
  const rackZ = -halfD + 1.25;
  const rackPostGeo = tg(new THREE.BoxGeometry(0.14, 5.2, 0.14));
  const rackOrangeMat = tm(new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.48, metalness: 0.45 }));
  const boxCardMat = tm(new THREE.MeshStandardMaterial({ color: 0xb08a61, roughness: 0.9 }));
  const rollPaperMat = tm(new THREE.MeshStandardMaterial({ color: 0xf4efe2, roughness: 0.86 }));
  for (const px of [-2.8, 2.8]) {
    for (const pz of [-0.7, 0.7]) {
      const post = new THREE.Mesh(rackPostGeo, girderMat);
      post.position.set(rackX + px, 2.6, rackZ + pz);
      group.add(post);
    }
  }
  for (const sy of [1.4, 3.0, 4.6]) {
    const beam = new THREE.Mesh(tg(new THREE.BoxGeometry(5.8, 0.15, 1.5)), rackOrangeMat);
    beam.position.set(rackX, sy, rackZ);
    beam.receiveShadow = true;
    group.add(beam);
  }
  for (let i = 0; i < 4; i++) {
    const b1 = new THREE.Mesh(tg(new THREE.BoxGeometry(1.05, 0.82, 0.95)), boxCardMat);
    b1.position.set(rackX - 1.9 + i * 1.28, 1.88, rackZ);
    b1.castShadow = true;
    const roll = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.36, 0.36, 0.95, 16)), rollPaperMat);
    roll.rotation.z = Math.PI / 2;
    roll.position.set(rackX - 1.8 + i * 1.2, 3.44, rackZ);
    roll.castShadow = true;
    group.add(b1, roll);
  }
  addCrate(rackX - 1.2, 4.68, rackZ, 1.5, 0.95, 1.1, 0.04);
  addCrate(rackX + 1.2, 4.68, rackZ, 1.3, 0.82, 1.0, -0.06);

  // Wall-mounted red Fire Extinguisher on column x = 15
  const extMat = tm(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.32, metalness: 0.4 }));
  const extBody = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.18, 0.18, 0.84, 14)), extMat);
  extBody.position.set(15.0, 1.75, -halfD + 1.1);
  const extTop = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.06, 0.14, 0.16, 12)), frameDarkMat);
  extTop.position.set(15.0, 2.24, -halfD + 1.1);
  const extSign = new THREE.Mesh(
    tg(new THREE.BoxGeometry(0.38, 0.26, 0.04)),
    tm(new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.5 })),
  );
  extSign.position.set(15.0, 2.66, -halfD + 0.96);
  group.add(extBody, extTop, extSign);

  // Analog Factory Shift Clock mounted cleanly between banner and right clerestory window
  const [clkC, clkCtx] = makeCanvas(256, 256);
  clkCtx.fillStyle = '#0f172a';
  clkCtx.beginPath();
  clkCtx.arc(128, 128, 124, 0, Math.PI * 2);
  clkCtx.fill();
  clkCtx.fillStyle = '#f8fafc';
  clkCtx.beginPath();
  clkCtx.arc(128, 128, 108, 0, Math.PI * 2);
  clkCtx.fill();
  for (let h = 0; h < 12; h++) {
    const a = (h / 12) * Math.PI * 2 - Math.PI / 2;
    clkCtx.strokeStyle = '#0f172a';
    clkCtx.lineWidth = h % 3 === 0 ? 10 : 5;
    clkCtx.beginPath();
    clkCtx.moveTo(128 + Math.cos(a) * 84, 128 + Math.sin(a) * 84);
    clkCtx.lineTo(128 + Math.cos(a) * 100, 128 + Math.sin(a) * 100);
    clkCtx.stroke();
  }
  clkCtx.strokeStyle = '#0f172a';
  clkCtx.lineCap = 'round';
  clkCtx.lineWidth = 10;
  clkCtx.beginPath();
  clkCtx.moveTo(128, 128);
  clkCtx.lineTo(176, 108);
  clkCtx.stroke();
  clkCtx.lineWidth = 6;
  clkCtx.beginPath();
  clkCtx.moveTo(128, 128);
  clkCtx.lineTo(74, 162);
  clkCtx.stroke();
  const clkTex = new THREE.CanvasTexture(clkC);
  clkTex.colorSpace = THREE.SRGBColorSpace;
  texs.push(clkTex);
  const clkHousing = new THREE.Mesh(
    tg(new THREE.CylinderGeometry(1.1, 1.1, 0.18, 28)),
    frameDarkMat,
  );
  clkHousing.rotation.x = Math.PI / 2;
  clkHousing.position.set(20.5, 13.0, -halfD + 0.34);
  const clkMesh = new THREE.Mesh(
    tg(new THREE.CircleGeometry(1.02, 28)),
    tm(new THREE.MeshBasicMaterial({ map: clkTex })),
  );
  clkMesh.position.set(20.5, 13.0, -halfD + 0.44);
  group.add(clkHousing, clkMesh);

  // Overhead yellow industrial bridge crane rails + LIVE MOVING BRIDGE GIRDER & TROLLEY HOOK!
  const craneRailL = new THREE.Mesh(tg(new THREE.BoxGeometry(STORE_WIDTH - 1, 0.48, 0.42)), craneMat);
  craneRailL.position.set(0, 15.65, -halfD + 4.8);
  const craneRailR = craneRailL.clone();
  craneRailR.position.z = halfD - 4.8;
  group.add(craneRailL, craneRailR);

  const craneBridge = new THREE.Group();
  craneBridge.position.set(4.0, 15.35, 0);
  const girderSpan = new THREE.Mesh(tg(new THREE.BoxGeometry(0.68, 0.72, STORE_DEPTH - 9.2)), craneMat);
  const trolley = new THREE.Mesh(tg(new THREE.BoxGeometry(1.6, 0.55, 1.8)), frameDarkMat);
  trolley.position.set(0, -0.58, 0);
  const cable = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.04, 0.04, 3.6, 6)), galvPipeMat);
  cable.position.set(0, -2.5, 0);
  const hookBlock = new THREE.Mesh(tg(new THREE.BoxGeometry(0.65, 0.58, 0.45)), hazardTrimMat);
  hookBlock.position.set(0, -4.3, 0);
  craneBridge.add(girderSpan, trolley, cable, hookBlock);
  group.add(craneBridge);

  // 4. Dark ribbed steel industrial roof deck + skylight strip glow panels
  const ceilPbr = createDarkDeckCeilingPbr(maxAniso, 20, 14, tt);
  const ceilingMat = tm(
    new THREE.MeshStandardMaterial({
      map: ceilPbr.map,
      bumpMap: ceilPbr.bumpMap,
      bumpScale: 0.035,
      roughness: 0.72,
      metalness: 0.55,
    }),
  );
  const ceiling = new THREE.Mesh(tg(new THREE.PlaneGeometry(STORE_WIDTH + 0.8, STORE_DEPTH + 0.8)), ceilingMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = wallH - 0.02;
  group.add(ceiling);

  // 5. Spanning riveted steel roof trusses across the factory hall
  const trussZList = [-20, -10, 0, 10, 20];
  const beamTopGeo = tg(new THREE.BoxGeometry(STORE_WIDTH, 0.46, 0.52));
  const beamBotGeo = tg(new THREE.BoxGeometry(STORE_WIDTH, 0.36, 0.46));
  const braceGeo = tg(new THREE.BoxGeometry(0.2, 2.2, 0.2));
  for (const tz of trussZList) {
    const top = new THREE.Mesh(beamTopGeo, girderMat);
    top.position.set(0, wallH - 0.38, tz);
    const bot = new THREE.Mesh(beamBotGeo, girderMat);
    bot.position.set(0, wallH - 1.85, tz);
    group.add(top, bot);
    for (let bx = -36; bx <= 36; bx += 6.0) {
      const strut = new THREE.Mesh(braceGeo, girderMat);
      strut.position.set(bx, wallH - 1.1, tz);
      strut.rotation.z = (bx / 6.0) % 2 === 0 ? 0.52 : -0.52;
      group.add(strut);
    }
  }

  // 6. Industrial pendant high-bay lamps + optional Sunset Disco Accent Lights!
  const domeMat = tm(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.42, metalness: 0.78 }));
  const warmBulbMat = tm(new THREE.MeshBasicMaterial({ color: 0xfff3cf }));
  const rodGeo = tg(new THREE.CylinderGeometry(0.055, 0.055, 1.5, 6));
  const shadeGeo = tg(new THREE.CylinderGeometry(0.36, 1.05, 0.58, 16));
  const bulbGeo = tg(new THREE.CylinderGeometry(0.86, 0.86, 0.1, 16));
  for (const lx of [-28, -9, 10, 28]) {
    for (const lz of [-11, 11]) {
      const rod = new THREE.Mesh(rodGeo, frameDarkMat);
      rod.position.set(lx, wallH - 1.15, lz);
      const shade = new THREE.Mesh(shadeGeo, domeMat);
      shade.position.set(lx, wallH - 2.0, lz);
      const bulb = new THREE.Mesh(bulbGeo, warmBulbMat);
      bulb.position.set(lx, wallH - 2.28, lz);
      group.add(rod, shade, bulb);
    }
  }

  // Optional Sunset Disco Lights (lit when player unlocks Sunset Disco Lights gear!)
  const discoLightA = new THREE.PointLight(0xec4899, 0, 58, 1.4);
  discoLightA.position.set(16, 10.5, 8);
  const discoLightB = new THREE.PointLight(0x38bdf8, 0, 58, 1.4);
  discoLightB.position.set(-14, 12.0, -8);
  group.add(discoLightA, discoLightB);

  let anim = 0;
  let discoMode = false;

  return {
    group,
    update: (dt: number) => {
      anim += dt;
      // Overhead bridge crane slowly glides back and forth across the factory hall!
      craneBridge.position.x = Math.sin(anim * 0.12) * 16.0 + 4.0;
      trolley.position.z = Math.sin(anim * 0.21) * 11.0;
      if (discoMode) {
        const hueA = (anim * 0.15) % 1;
        const hueB = (anim * 0.15 + 0.5) % 1;
        discoLightA.color.setHSL(hueA, 0.9, 0.62);
        discoLightB.color.setHSL(hueB, 0.9, 0.62);
        discoLightA.intensity = 68;
        discoLightB.intensity = 68;
      } else {
        discoLightA.intensity = 0;
        discoLightB.intensity = 0;
      }
    },
    setDiscoMode: (on: boolean) => {
      discoMode = on;
    },
    dispose: () => {
      for (const t of texs) t.dispose();
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
    },
  };
}

/**
 * COLOSSAL "Too Many Lemons"-style mountain of 520+ layered curled thermal receipts!
 * Climbable with smooth height contour matching getPileElevationAt()!
 */
export function buildBigReceiptPile3D(receipts: ReceiptTextures, maxAniso: number): BigReceiptPileRig {
  const group = new THREE.Group();
  group.position.copy(BIG_PILE_POS);

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];
  const tg = <T extends THREE.BufferGeometry>(g: T): T => { geos.push(g); return g; };
  const tm = <T extends THREE.Material>(m: T): T => { mats.push(m); return m; };
  const tt = (t: THREE.Texture) => { texs.push(t); };

  const woodPbr = createWoodPalletPbr(maxAniso, 4, 4, tt);
  const woodMat = tm(
    new THREE.MeshStandardMaterial({
      map: woodPbr.map,
      bumpMap: woodPbr.bumpMap,
      bumpScale: 0.03,
      roughness: 0.88,
      metalness: 0.04,
    }),
  );
  const steelMat = tm(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.44, metalness: 0.78 }));
  const yellowMat = tm(new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.38, metalness: 0.22 }));

  const hazardPitPbr = createHazardStripePbr(maxAniso, 6, 0.16, tt);
  const hazardPitMat = tm(
    new THREE.MeshStandardMaterial({
      map: hazardPitPbr.map,
      bumpMap: hazardPitPbr.bumpMap,
      bumpScale: 0.02,
      roughness: 0.54,
      metalness: 0.2,
    }),
  );
  const hopperRimHazardPbr = createHazardStripePbr(maxAniso, 4, 0.45, tt);
  const hopperRimHazardMat = tm(
    new THREE.MeshStandardMaterial({
      map: hopperRimHazardPbr.map,
      roughness: 0.48,
      metalness: 0.22,
    }),
  );
  const collarHazardPbr = createHazardStripePbr(maxAniso, 2.5, 0.6, tt);
  const collarHazardMat = tm(
    new THREE.MeshStandardMaterial({
      map: collarHazardPbr.map,
      roughness: 0.48,
      metalness: 0.22,
    }),
  );
  const beaconMat = tm(new THREE.MeshBasicMaterial({ color: 0xffb300 }));

  const moundRadius = MOUND_RADIUS;
  const moundPeakHeight = MOUND_PEAK_HEIGHT;
  const palletHalfW = 17.4;
  const palletHalfD = 16.4;

  // Massive 34.8m x 32.8m heavy timber receiving pit deck (top flush at y=0.08 matching PALLET_DECK_Y!)
  const deck = new THREE.Mesh(tg(new THREE.BoxGeometry(palletHalfW * 2, 0.08, palletHalfD * 2)), woodMat);
  deck.position.set(0, 0.04, 0);
  deck.receiveShadow = true;
  deck.castShadow = true;
  group.add(deck);

  // Scuffed yellow/black hazard steel perimeter kick-curbs around receiving pit
  const curbF = new THREE.Mesh(tg(new THREE.BoxGeometry(palletHalfW * 2 + 0.4, 0.16, 0.4)), hazardPitMat);
  curbF.position.set(0, 0.08, palletHalfD + 0.08);
  const curbB = curbF.clone();
  curbB.position.z = -palletHalfD - 0.08;
  const curbR = new THREE.Mesh(tg(new THREE.BoxGeometry(0.4, 0.16, palletHalfD * 2 + 0.4)), hazardPitMat);
  curbR.position.set(palletHalfW + 0.08, 0.08, 0);
  const curbL = curbR.clone();
  curbL.position.x = -palletHalfW - 0.08;
  group.add(curbF, curbB, curbR, curbL);

  for (let i = -10; i <= 10; i++) {
    const slat = new THREE.Mesh(tg(new THREE.BoxGeometry(palletHalfW * 2 + 0.16, 0.035, 0.24)), steelMat);
    slat.position.set(0, 0.025, i * 1.56);
    slat.receiveShadow = true;
    group.add(slat);
  }

  // Sturdy industrial corner bollards with hazard collars & glowing amber warning beacons
  const postGeo = tg(new THREE.CylinderGeometry(0.32, 0.36, 1.48, 12));
  const collarGeo = tg(new THREE.CylinderGeometry(0.38, 0.38, 0.3, 12));
  const capGeo = tg(new THREE.CylinderGeometry(0.22, 0.28, 0.2, 12));
  for (const sx of [-palletHalfW + 0.4, palletHalfW - 0.4]) {
    for (const sz of [-palletHalfD + 0.4, palletHalfD - 0.4]) {
      const p = new THREE.Mesh(postGeo, yellowMat);
      p.position.set(sx, 0.74, sz);
      p.castShadow = true;
      const collar = new THREE.Mesh(collarGeo, collarHazardMat);
      collar.position.set(sx, 0.24, sz);
      const cap = new THREE.Mesh(capGeo, beaconMat);
      cap.position.set(sx, 1.58, sz);
      group.add(p, collar, cap);
    }
  }

  // COLOSSAL overhead factory yellow steel GANTRY HOPPER & TWIN CHUTES feeding the 14.8m mountain!
  const hopperGroup = new THREE.Group();
  hopperGroup.position.set(0, 17.1, 0);
  const hopperRim = new THREE.Mesh(tg(new THREE.BoxGeometry(9.6, 0.62, 9.6)), hopperRimHazardMat);
  hopperRim.position.set(0, 0.75, 0);
  const hopperFunnel = new THREE.Mesh(tg(new THREE.CylinderGeometry(5.2, 1.9, 2.35, 4)), yellowMat);
  hopperFunnel.rotation.y = Math.PI / 4;
  hopperFunnel.position.set(0, -0.58, 0);
  hopperFunnel.castShadow = true;
  const hopperNozzle = new THREE.Mesh(tg(new THREE.CylinderGeometry(1.48, 1.78, 0.56, 8)), steelMat);
  hopperNozzle.position.set(0, -1.86, 0);
  hopperGroup.add(hopperRim, hopperFunnel, hopperNozzle);
  const hangerGeo = tg(new THREE.CylinderGeometry(0.14, 0.14, 1.5, 6));
  for (const hx of [-4.0, 4.0]) {
    for (const hz of [-4.0, 4.0]) {
      const h = new THREE.Mesh(hangerGeo, steelMat);
      h.position.set(hx, 1.05, hz);
      hopperGroup.add(h);
    }
  }
  group.add(hopperGroup);

  // Live crisp 1,000,000 count floor decal signs along aisle & front edges!
  const [stC, stCtx] = makeCanvas(640, 144);
  const stTex = new THREE.CanvasTexture(stC);
  stTex.colorSpace = THREE.SRGBColorSpace;
  stTex.anisotropy = Math.max(1, Math.min(8, maxAniso));
  texs.push(stTex);
  let lastCountStr = '';
  const drawPileSign = (remaining: number) => {
    const str = formatCount(remaining);
    if (str === lastCountStr) return;
    lastCountStr = str;
    stCtx.clearRect(0, 0, 640, 144);
    stCtx.fillStyle = 'rgba(15, 23, 42, 0.94)';
    stCtx.strokeStyle = '#facc15';
    stCtx.lineWidth = 8;
    stCtx.beginPath();
    stCtx.roundRect(8, 8, 624, 128, 18);
    stCtx.fill();
    stCtx.stroke();
    stCtx.textAlign = 'center';
    stCtx.fillStyle = '#fde047';
    stCtx.font = '800 44px "JetBrains Mono", monospace';
    stCtx.fillText(`${str} RECEIPTS`, 320, 66);
    stCtx.fillStyle = '#e2e8f0';
    stCtx.font = '700 22px "JetBrains Mono", monospace';
    stCtx.fillText('CLIMB · PUSH · BOUNCE TO PEAK!', 320, 108);
    stTex.needsUpdate = true;
  };
  drawPileSign(PILE_TOTAL);

  const decalMat = tm(
    new THREE.MeshBasicMaterial({
      map: stTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  const decalF = new THREE.Mesh(tg(new THREE.PlaneGeometry(9.6, 2.15)), decalMat);
  decalF.rotation.x = -Math.PI / 2;
  decalF.position.set(0, 0.03, palletHalfD + 1.35);
  group.add(decalF);

  const decalR = new THREE.Mesh(tg(new THREE.PlaneGeometry(9.6, 2.15)), decalMat);
  decalR.rotation.x = -Math.PI / 2;
  decalR.rotation.z = Math.PI / 2;
  decalR.position.set(palletHalfW + 1.35, 0.03, 0);
  group.add(decalR);

  // Towering 14.8m sculpted dome matching getPileElevationAt() 1-to-1!
  const moundGroup = new THREE.Group();
  moundGroup.position.set(0, 0.08, 0);
  group.add(moundGroup);

  const domeGeo = tg(new THREE.CylinderGeometry(0.18, moundRadius, moundPeakHeight, 52, 22, false));
  const dPos = domeGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < dPos.count; i++) {
    const x = dPos.getX(i);
    const y = dPos.getY(i);
    const z = dPos.getZ(i);
    const ringT = (y + moundPeakHeight / 2) / moundPeakHeight;
    const desiredR = Math.max(0.1, (1 - ringT) * moundRadius);
    const ang = Math.atan2(z, x);
    const normR = Math.min(1, desiredR / moundRadius);
    const curveH = Math.pow(Math.cos(normR * Math.PI * 0.5), 0.72) * moundPeakHeight;
    const ripple = (hash1(x * 2.1 + z * 2.9 + y * 1.5) - 0.5) * 0.42 * (1 - normR * 0.45);
    dPos.setXYZ(i, Math.cos(ang) * desiredR, Math.max(0, curveH + ripple), Math.sin(ang) * desiredR);
  }
  domeGeo.computeVertexNormals();

  // AAA 1024x1024 overlapping printed receipt collage albedo + bump + roughness PBR
  const corePbr = createReceiptMountainCorePbr(maxAniso, tt);
  const coreMat = tm(
    new THREE.MeshStandardMaterial({
      map: corePbr.map,
      bumpMap: corePbr.bumpMap,
      bumpScale: 0.065,
      roughnessMap: corePbr.roughnessMap,
      roughness: 0.88,
      metalness: 0.05,
    }),
  );
  const core = new THREE.Mesh(domeGeo, coreMat);
  core.castShadow = true;
  core.receiveShadow = true;
  moundGroup.add(core);

  // Spilling receipt apron drifts around base perimeter so the 1M pile feels HUGE and overflowing!
  const driftGeo = tg(new THREE.SphereGeometry(5.2, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52));
  driftGeo.scale(1.35, 0.34, 1.0);
  const driftCoords: Array<[number, number, number]> = [
    [13.4, 7.6, -0.45],
    [11.8, -8.8, 0.55],
    [-4.5, 13.8, 0.15],
  ];
  for (const [dx, dz, ry] of driftCoords) {
    const dr = new THREE.Mesh(driftGeo, coreMat);
    dr.position.set(dx, 0, dz);
    dr.rotation.y = ry;
    dr.receiveShadow = true;
    moundGroup.add(dr);
  }

  // 3,200 raycastable 3D curled thermal receipts grouped into JUST 4 InstancedMesh draw calls!
  const tierBuckets: Record<ReceiptTier, THREE.Matrix4[]> = {
    standard: [],
    grocery: [],
    hardware: [],
    vip_gold: [],
  };
  const tierOrigMatrices: Record<ReceiptTier, THREE.Matrix4[]> = {
    standard: [],
    grocery: [],
    hardware: [],
    vip_gold: [],
  };
  const tierTaken: Record<ReceiptTier, boolean[]> = {
    standard: [],
    grocery: [],
    hardware: [],
    vip_gold: [],
  };
  const tiers: ReceiptTier[] = ['standard', 'standard', 'standard', 'grocery', 'grocery', 'hardware', 'vip_gold'];
  const total = 3200;
  const dummy = new THREE.Object3D();

  for (let i = 0; i < total; i++) {
    const f = i / total;
    const angle = i * 2.3999632;
    const r = (0.3 + Math.sqrt(1 - f * 0.988) * (moundRadius - 0.1)) * (0.93 + hash1(i * 4.7) * 0.14);
    const clampedR = Math.min(moundRadius + 0.35, r);
    const x = Math.cos(angle) * clampedR;
    const z = Math.sin(angle) * clampedR;
    const normR = Math.min(1, clampedR / moundRadius);
    const h = Math.max(0.14, Math.pow(Math.cos(normR * Math.PI * 0.5), 0.72) * moundPeakHeight) + hash1(i * 7.1) * 0.35;

    const slope = Math.min(0.98, normR * 1.06);
    dummy.position.set(x, h, z);
    dummy.rotation.set(
      Math.sin(angle) * slope + (hash1(i * 5.1) - 0.5) * 0.48,
      hash1(i * 3.3) * Math.PI * 2,
      -Math.cos(angle) * slope + (hash1(i * 6.9) - 0.5) * 0.48,
    );
    const sc = 1.65 + hash1(i * 2.3) * 1.05;
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();

    const tier = i % 22 === 5 ? 'vip_gold' : tiers[i % tiers.length];
    const cloned = dummy.matrix.clone();
    tierBuckets[tier].push(cloned);
    tierOrigMatrices[tier].push(cloned);
    tierTaken[tier].push(false);
  }

  const sheetGeo = receipts.getGeometry(0);
  const tierMeshes = {} as Record<ReceiptTier, THREE.InstancedMesh>;
  const instanceTiers = new Map<THREE.InstancedMesh, ReceiptTier>();
  for (const tier of ['standard', 'grocery', 'hardware', 'vip_gold'] as ReceiptTier[]) {
    const list = tierBuckets[tier];
    const inst = new THREE.InstancedMesh(sheetGeo, receipts.getMaterial(tier), Math.max(1, list.length));
    for (let j = 0; j < list.length; j++) {
      inst.setMatrixAt(j, list[j]);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingBox();
    inst.computeBoundingSphere();
    inst.receiveShadow = true;
    inst.castShadow = false;
    moundGroup.add(inst);
    tierMeshes[tier] = inst;
    instanceTiers.set(inst, tier);
  }

  // 64 fluttering crown slips + 36 cascading receipts pouring live out of the giant overhead hopper chute!
  const flutterers: Array<{ mesh: THREE.Mesh; baseY: number; rx: number; rz: number; phase: number }> = [];
  for (let i = 0; i < 64; i++) {
    const ang = (i / 64) * Math.PI * 2;
    const r = 0.8 + hash1(i * 8.3) * 7.8;
    const normR = r / moundRadius;
    const h = Math.pow(Math.cos(normR * Math.PI * 0.5), 0.72) * moundPeakHeight + 0.34;
    const tier = i % 5 === 0 ? 'vip_gold' : tiers[i % tiers.length];
    const sheet = receipts.createMesh(tier, i % 3);
    sheet.position.set(Math.cos(ang) * r, h, Math.sin(ang) * r);
    const rx = Math.sin(ang) * 0.34;
    const rz = -Math.cos(ang) * 0.34;
    sheet.rotation.set(rx, hash1(i * 3.9) * Math.PI * 2, rz);
    sheet.scale.setScalar(1.85 + hash1(i * 2.1) * 0.85);
    moundGroup.add(sheet);
    flutterers.push({ mesh: sheet, baseY: h, rx, rz, phase: i * 0.7 });
  }

  const cascaders: Array<{ mesh: THREE.Mesh; offset: number; ang: number; rad: number; spin: number }> = [];
  for (let i = 0; i < 36; i++) {
    const tier = i % 6 === 0 ? 'vip_gold' : tiers[i % tiers.length];
    const sheet = receipts.createMesh(tier, i % 3);
    const ang = hash1(i * 11.7) * Math.PI * 2;
    const rad = 0.2 + hash1(i * 4.3) * 1.15;
    sheet.scale.setScalar(1.45 + hash1(i * 2.9) * 0.55);
    group.add(sheet);
    cascaders.push({
      mesh: sheet,
      offset: i / 36,
      ang,
      rad,
      spin: (hash1(i * 9.1) - 0.5) * 4.5,
    });
  }

  const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
  let animTime = 0;
  let fill = 1;
  let targetFill = 1;

  return {
    group,
    centerWorld: BIG_PILE_POS.clone(),
    coreRadius: 0, // CLIMBABLE!
    moundRadius,
    moundPeakHeight,
    palletHalfW,
    palletHalfD,
    pickupRadius: moundRadius + 3.4,
    tierMeshes,
    instanceTiers,
    takeInstance: (tier, instanceId) => {
      const takenArr = tierTaken[tier];
      if (!takenArr || instanceId < 0 || instanceId >= takenArr.length || takenArr[instanceId]) {
        return false;
      }
      takenArr[instanceId] = true;
      tierMeshes[tier].setMatrixAt(instanceId, zeroMat);
      tierMeshes[tier].instanceMatrix.needsUpdate = true;
      return true;
    },
    restoreAllInstances: () => {
      for (const tier of ['standard', 'grocery', 'hardware', 'vip_gold'] as ReceiptTier[]) {
        const orig = tierOrigMatrices[tier];
        const takenArr = tierTaken[tier];
        const mesh = tierMeshes[tier];
        for (let j = 0; j < orig.length; j++) {
          takenArr[j] = false;
          mesh.setMatrixAt(j, orig[j]);
        }
        mesh.instanceMatrix.needsUpdate = true;
      }
    },
    setPileCount: (remaining: number) => {
      drawPileSign(remaining);
    },
    setFillRatio: (ratio: number) => {
      targetFill = THREE.MathUtils.clamp(ratio, 0.9, 1.0);
    },
    update: (dt: number) => {
      animTime += dt;
      fill += (targetFill - fill) * (1 - Math.exp(-5 * dt));
      moundGroup.scale.set(1, fill, 1);

      for (let i = 0; i < flutterers.length; i++) {
        const fl = flutterers[i];
        const w = Math.sin(animTime * 2.2 + fl.phase);
        fl.mesh.position.y = fl.baseY + w * 0.065;
        fl.mesh.rotation.x = fl.rx + w * 0.065;
        fl.mesh.rotation.z = fl.rz + Math.cos(animTime * 1.9 + fl.phase) * 0.055;
      }

      for (let i = 0; i < cascaders.length; i++) {
        const cs = cascaders[i];
        const t = (animTime * 0.52 + cs.offset) % 1;
        const spread = cs.rad * (0.45 + t * 2.3);
        const y = 15.6 - t * 2.15;
        cs.mesh.position.set(
          Math.cos(cs.ang + Math.sin(animTime * 2 + i) * 0.25) * spread,
          y,
          Math.sin(cs.ang + Math.cos(animTime * 1.8 + i) * 0.25) * spread,
        );
        cs.mesh.rotation.set(animTime * cs.spin * 0.5, cs.ang + animTime * 1.4, Math.sin(animTime * 3 + i) * 0.8);
      }
    },
    dispose: () => {
      for (const t of texs) t.dispose();
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
    },
  };
}

/**
 * Hero Store Checkout Scanner Counter placed RIGHT IN THE MIDDLE of the store hall!
 */
export function buildMiddleScanner3D(maxAniso: number): MiddleScannerRig {
  const group = new THREE.Group();
  group.position.copy(SCANNER_POS);

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];
  const tg = <T extends THREE.BufferGeometry>(g: T): T => { geos.push(g); return g; };
  const tm = <T extends THREE.Material>(m: T): T => { mats.push(m); return m; };

  const steelPbr = createBrushedSteelPbr(maxAniso, (t) => texs.push(t));
  const beltPbr = createConveyorRubberPbr(maxAniso, (t) => texs.push(t));
  const cabinetPbr = createCounterCabinetPbr(maxAniso, (t) => texs.push(t));
  const matPbr = createDiamondPlateMatPbr(maxAniso, (t) => texs.push(t));
  const billTex = createDollarBillTexture(maxAniso, (t) => texs.push(t));
  const pinTex = createPinPadTexture(maxAniso, (t) => texs.push(t));
  const stackEdgePbr = createPaperStackSidePbr(maxAniso, (t) => texs.push(t));

  const bodyDarkMat = tm(
    new THREE.MeshStandardMaterial({
      map: cabinetPbr.map,
      bumpMap: cabinetPbr.bumpMap,
      bumpScale: 0.032,
      roughness: 0.46,
      metalness: 0.56,
    }),
  );
  const antiFatigueMat = tm(
    new THREE.MeshStandardMaterial({
      map: matPbr.map,
      bumpMap: matPbr.bumpMap,
      bumpScale: 0.03,
      roughness: 0.86,
      metalness: 0.14,
    }),
  );
  const tealMat = tm(new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.34, metalness: 0.25 }));
  const stainlessMat = tm(
    new THREE.MeshStandardMaterial({
      map: steelPbr.map,
      roughnessMap: steelPbr.roughnessMap,
      roughness: 0.38,
      metalness: 0.92,
    }),
  );
  const rubberMat = tm(
    new THREE.MeshStandardMaterial({
      map: beltPbr.map,
      bumpMap: beltPbr.bumpMap,
      bumpScale: 0.025,
      roughness: 0.88,
      metalness: 0.08,
    }),
  );
  const glassMat = tm(
    new THREE.MeshPhysicalMaterial({
      color: 0x07090e,
      roughness: 0.05,
      metalness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
    }),
  );
  const yellowMat = tm(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.32, metalness: 0.12 }));
  const greenBillMat = tm(new THREE.MeshStandardMaterial({ map: billTex, roughness: 0.84 }));
  const goldCoinMat = tm(new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.32, metalness: 0.78 }));
  const stackEdgeMat = tm(
    new THREE.MeshStandardMaterial({
      map: stackEdgePbr.map,
      bumpMap: stackEdgePbr.bumpMap,
      bumpScale: 0.028,
      roughness: 0.9,
    }),
  );

  // 1. Grounded Customer Standing Mat in front (+Z) of scanner window (diamond-plate rubber!)
  const bayW = 4.6;
  const bayD = 2.4;
  const bayCZ = 2.02;
  const matSlab = new THREE.Mesh(tg(new THREE.BoxGeometry(bayW, 0.04, bayD)), antiFatigueMat);
  matSlab.position.set(0, 0.02, bayCZ);
  matSlab.receiveShadow = true;
  group.add(matSlab);

  const [mC, mCtx] = makeCanvas(768, 384);
  mCtx.fillStyle = '#12181f';
  mCtx.fillRect(0, 0, 768, 384);
  mCtx.strokeStyle = '#38bdf8';
  mCtx.lineWidth = 14;
  mCtx.strokeRect(14, 14, 740, 356);
  mCtx.strokeStyle = 'rgba(56, 189, 248, 0.9)';
  mCtx.lineWidth = 12;
  mCtx.lineCap = 'round';
  mCtx.lineJoin = 'round';
  for (const ax of [84, 684]) {
    for (const ay of [165, 225]) {
      mCtx.beginPath();
      mCtx.moveTo(ax - 24, ay + 14);
      mCtx.lineTo(ax, ay - 10);
      mCtx.lineTo(ax + 24, ay + 14);
      mCtx.stroke();
    }
  }
  mCtx.textAlign = 'center';
  mCtx.fillStyle = '#38bdf8';
  mCtx.font = '800 54px "Bricolage Grotesque", sans-serif';
  mCtx.fillText('RECEIPT SCANNER', 384, 168);
  mCtx.fillStyle = '#f8fafc';
  mCtx.font = '800 38px "JetBrains Mono", monospace';
  mCtx.fillText('STAND HERE · PRESS [E]', 384, 248);
  const bayTex = new THREE.CanvasTexture(mC);
  bayTex.colorSpace = THREE.SRGBColorSpace;
  bayTex.anisotropy = Math.max(1, Math.min(8, maxAniso));
  texs.push(bayTex);
  const bayDecal = new THREE.Mesh(
    tg(new THREE.PlaneGeometry(4.2, 2.02)),
    tm(new THREE.MeshBasicMaterial({ map: bayTex, polygonOffset: true, polygonOffsetFactor: -1 })),
  );
  bayDecal.rotation.x = -Math.PI / 2;
  bayDecal.position.set(0, 0.046, bayCZ);
  group.add(bayDecal);

  const glowMat = tm(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.9,
      roughness: 0.3,
    }),
  );
  const stripF = new THREE.Mesh(tg(new THREE.BoxGeometry(bayW - 0.3, 0.025, 0.1)), glowMat);
  stripF.position.set(0, 0.052, bayCZ + bayD / 2 - 0.12);
  const stripB = stripF.clone();
  stripB.position.z = bayCZ - bayD / 2 + 0.12;
  group.add(stripF, stripB);

  // 2. Main Retail Checkout Lane Counter Cabinet
  const cW = 4.4;
  const cH = 0.96;
  const cD = 1.5;

  const plinth = new THREE.Mesh(tg(new THREE.BoxGeometry(cW - 0.12, 0.14, cD - 0.14)), stainlessMat);
  plinth.position.set(0, 0.07, 0);
  plinth.receiveShadow = true;
  group.add(plinth);

  const cabinet = new THREE.Mesh(tg(new THREE.BoxGeometry(cW, cH - 0.16, cD)), bodyDarkMat);
  cabinet.position.set(0, 0.14 + (cH - 0.16) / 2, 0);
  cabinet.castShadow = true;
  cabinet.receiveShadow = true;
  group.add(cabinet);

  const stripe = new THREE.Mesh(tg(new THREE.BoxGeometry(cW - 0.18, 0.28, 0.04)), tealMat);
  stripe.position.set(0, 0.56, cD / 2 + 0.01);
  group.add(stripe);

  const deck = new THREE.Mesh(tg(new THREE.BoxGeometry(cW + 0.12, 0.08, cD + 0.1)), stainlessMat);
  deck.position.set(0, cH + 0.02, 0);
  deck.castShadow = true;
  deck.receiveShadow = true;
  group.add(deck);

  // Mini rubber store checkout belt + yellow lane divider bar
  const miniBelt = new THREE.Mesh(tg(new THREE.BoxGeometry(1.9, 0.03, 0.95)), rubberMat);
  miniBelt.position.set(-1.05, cH + 0.07, 0.04);
  miniBelt.receiveShadow = true;
  group.add(miniBelt);

  const divBar = new THREE.Mesh(tg(new THREE.BoxGeometry(0.11, 0.08, 0.78)), yellowMat);
  divBar.position.set(-1.55, cH + 0.12, 0.04);
  divBar.rotation.y = 0.1;
  divBar.castShadow = true;
  group.add(divBar);

  // 3. Recessed Flatbed Optical Barcode Laser Scanner Window (hero centerpiece!)
  const scanX = 0.56;
  const scanZ = 0.1;
  const bezel = new THREE.Mesh(tg(new THREE.BoxGeometry(1.12, 0.05, 1.02)), stainlessMat);
  bezel.position.set(scanX, cH + 0.07, scanZ);
  group.add(bezel);

  const glassWin = new THREE.Mesh(tg(new THREE.BoxGeometry(0.9, 0.03, 0.82)), glassMat);
  glassWin.position.set(scanX, cH + 0.09, scanZ);
  group.add(glassWin);

  const laserMat = tm(
    new THREE.MeshBasicMaterial({
      color: 0xff2222,
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const laserBeam = new THREE.Mesh(tg(new THREE.BoxGeometry(0.82, 0.032, 0.052)), laserMat);
  laserBeam.position.set(scanX, cH + 0.13, scanZ);
  group.add(laserBeam);

  const laserSheetMat = tm(
    new THREE.MeshBasicMaterial({
      color: 0xff1a1a,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const laserSheet = new THREE.Mesh(tg(new THREE.PlaneGeometry(0.78, 0.48)), laserSheetMat);
  laserSheet.position.set(scanX, cH + 0.34, scanZ);
  group.add(laserSheet);

  // 4. Slide-out Cash Register Drawer with green dollar bills & gold coins
  const drawer = new THREE.Group();
  drawer.position.set(1.48, 0.85, 0.42);
  const drawerBox = new THREE.Mesh(tg(new THREE.BoxGeometry(0.78, 0.15, 0.72)), bodyDarkMat);
  drawerBox.castShadow = true;
  drawer.add(drawerBox);
  for (let i = -1; i <= 1; i++) {
    const bills = new THREE.Mesh(tg(new THREE.BoxGeometry(0.18, 0.06, 0.3)), greenBillMat);
    bills.position.set(i * 0.22, 0.07, 0.16);
    drawer.add(bills);
  }
  const coins = new THREE.Mesh(tg(new THREE.BoxGeometry(0.62, 0.04, 0.18)), goldCoinMat);
  coins.position.set(0, 0.06, -0.14);
  drawer.add(coins);
  const handle = new THREE.Mesh(tg(new THREE.BoxGeometry(0.32, 0.045, 0.06)), stainlessMat);
  handle.position.set(0, 0, 0.38);
  drawer.add(handle);
  group.add(drawer);

  // 5. Dual-sided Live Itemized POS Cash Register Monitor + Wire Drop Tray for bots!
  const trayGroup = new THREE.Group();
  trayGroup.position.set(-1.36, cH + 0.08, 0.25);
  const trayBase = new THREE.Mesh(tg(new THREE.BoxGeometry(0.92, 0.04, 0.76)), stainlessMat);
  trayGroup.add(trayBase);
  const railGeoH = tg(new THREE.BoxGeometry(0.92, 0.16, 0.04));
  const railGeoV = tg(new THREE.BoxGeometry(0.04, 0.16, 0.76));
  const railF = new THREE.Mesh(railGeoH, bodyDarkMat); railF.position.set(0, 0.08, 0.36);
  const railB = new THREE.Mesh(railGeoH, bodyDarkMat); railB.position.set(0, 0.08, -0.36);
  const railL = new THREE.Mesh(railGeoV, bodyDarkMat); railL.position.set(-0.44, 0.08, 0);
  const railR = new THREE.Mesh(railGeoV, bodyDarkMat); railR.position.set(0.44, 0.08, 0);
  trayGroup.add(railF, railB, railL, railR);

  const trayStackBlock = new THREE.Mesh(
    tg(new THREE.BoxGeometry(0.66, 0.32, 0.52)),
    stackEdgeMat,
  );
  trayStackBlock.position.set(0, 0.18, 0);
  trayStackBlock.visible = false;
  trayGroup.add(trayStackBlock);
  group.add(trayGroup);

  const [posC, posCtx] = makeCanvas(512, 320);
  const posTex = new THREE.CanvasTexture(posC);
  posTex.colorSpace = THREE.SRGBColorSpace;
  posTex.anisotropy = Math.max(1, Math.min(8, maxAniso));
  texs.push(posTex);
  let lastPosKey = '';
  const recentLines: string[] = [];

  const renderPos = (head: string, sub: string, accent: string) => {
    const tapeKey = recentLines.join(';');
    const k = `${head}|${sub}|${accent}|${tapeKey}`;
    if (k === lastPosKey) return;
    lastPosKey = k;
    posCtx.fillStyle = '#091516';
    posCtx.fillRect(0, 0, 512, 320);
    posCtx.strokeStyle = accent;
    posCtx.lineWidth = 10;
    posCtx.strokeRect(8, 8, 496, 304);
    posCtx.fillStyle = '#122c2c';
    posCtx.fillRect(22, 22, 468, 66);
    posCtx.textAlign = 'center';
    posCtx.fillStyle = accent;
    posCtx.font = '800 34px "JetBrains Mono", monospace';
    posCtx.fillText(head, 256, 66);

    // Itemized scanned receipt tape inside the POS screen
    posCtx.textAlign = 'left';
    posCtx.font = '700 20px "JetBrains Mono", monospace';
    const startY = 122;
    if (recentLines.length === 0) {
      posCtx.fillStyle = '#64748b';
      posCtx.textAlign = 'center';
      posCtx.fillText('SWIPE RECEIPT BARCODE TO SCAN', 256, 152);
    } else {
      for (let i = 0; i < recentLines.length; i++) {
        const line = recentLines[i];
        posCtx.fillStyle = line.includes('PERFECT') ? '#4ade80' : '#cbd5e1';
        posCtx.fillText(line, 34, startY + i * 26);
      }
    }

    posCtx.fillStyle = '#122c2c';
    posCtx.fillRect(22, 226, 468, 70);
    posCtx.textAlign = 'center';
    posCtx.fillStyle = '#f8fafc';
    posCtx.font = '900 46px "JetBrains Mono", monospace';
    posCtx.fillText(sub, 256, 276);
    posTex.needsUpdate = true;
  };
  renderPos('LANE 1 READY', '$0', '#38bdf8');

  const posMat = tm(new THREE.MeshBasicMaterial({ map: posTex }));
  const posStand = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.06, 0.08, 0.66, 10)), stainlessMat);
  posStand.position.set(1.48, cH + 0.36, -0.34);
  const posScreen = new THREE.Mesh(tg(new THREE.BoxGeometry(1.38, 0.86, 0.14)), [
    bodyDarkMat,
    bodyDarkMat,
    bodyDarkMat,
    bodyDarkMat,
    posMat,
    posMat,
  ]);
  posScreen.position.set(1.48, cH + 0.88, -0.34);
  posScreen.rotation.x = -0.14;
  posScreen.castShadow = true;
  group.add(posStand, posScreen);

  // 6. Card Reader / PIN Pad & Handheld Barcode Scanner Gun
  const pinStand = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.035, 0.04, 0.28, 8)), stainlessMat);
  pinStand.position.set(1.62, cH + 0.18, 0.42);
  const pinFaceMat = tm(new THREE.MeshBasicMaterial({ map: pinTex }));
  const pinBody = new THREE.Mesh(tg(new THREE.BoxGeometry(0.3, 0.08, 0.4)), [
    bodyDarkMat,
    bodyDarkMat,
    pinFaceMat,
    bodyDarkMat,
    bodyDarkMat,
    bodyDarkMat,
  ]);
  pinBody.position.set(1.62, cH + 0.34, 0.48);
  pinBody.rotation.x = 0.55;
  group.add(pinStand, pinBody);

  // Spare thermal receipt paper roll + stainless receipt spike on the counter deck!
  const spareRoll = new THREE.Mesh(
    tg(new THREE.CylinderGeometry(0.11, 0.11, 0.16, 16)),
    tm(new THREE.MeshStandardMaterial({ color: 0xf5efe0, roughness: 0.86 })),
  );
  spareRoll.position.set(-0.55, cH + 0.14, -0.45);
  const rollCore = new THREE.Mesh(
    tg(new THREE.CylinderGeometry(0.038, 0.038, 0.168, 12)),
    tm(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 })),
  );
  rollCore.position.copy(spareRoll.position);
  group.add(spareRoll, rollCore);

  const cradle = new THREE.Mesh(tg(new THREE.BoxGeometry(0.16, 0.12, 0.18)), bodyDarkMat);
  cradle.position.set(-0.18, cH + 0.12, 0.48);
  const gunHandle = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.035, 0.042, 0.28, 8)), rubberMat);
  gunHandle.position.set(-0.18, cH + 0.25, 0.48);
  gunHandle.rotation.z = -0.2;
  const gunHead = new THREE.Mesh(tg(new THREE.BoxGeometry(0.2, 0.11, 0.14)), yellowMat);
  gunHead.position.set(-0.13, cH + 0.4, 0.48);
  group.add(cradle, gunHandle, gunHead);

  // 7. Overhead Dark High-Contrast "LANE 1 · SCAN" Sign Pole
  const pX = -1.82;
  const pZ = -0.45;
  const pole = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.065, 0.08, 3.05, 10)), stainlessMat);
  pole.position.set(pX, 1.64, pZ);
  pole.castShadow = true;
  group.add(pole);

  const [lC, lCtx] = makeCanvas(512, 224);
  lCtx.fillStyle = '#0c3533';
  lCtx.fillRect(0, 0, 512, 224);
  lCtx.strokeStyle = '#facc15';
  lCtx.lineWidth = 14;
  lCtx.strokeRect(8, 8, 496, 208);
  lCtx.textAlign = 'center';
  lCtx.fillStyle = '#facc15';
  lCtx.font = '800 66px "Bricolage Grotesque", sans-serif';
  lCtx.fillText('LANE 1 · SCAN', 256, 106);
  lCtx.fillStyle = '#e0f2fe';
  lCtx.font = '800 32px "JetBrains Mono", monospace';
  lCtx.fillText('RECEIPT CHECKOUT', 256, 168);
  const laneTex = new THREE.CanvasTexture(lC);
  laneTex.colorSpace = THREE.SRGBColorSpace;
  laneTex.anisotropy = Math.max(1, Math.min(8, maxAniso));
  texs.push(laneTex);
  const laneMat = tm(new THREE.MeshStandardMaterial({ map: laneTex, roughness: 0.72, metalness: 0.04 }));
  const laneBox = new THREE.Mesh(tg(new THREE.BoxGeometry(1.75, 0.76, 0.22)), [
    bodyDarkMat, bodyDarkMat, bodyDarkMat, bodyDarkMat, laneMat, laneMat,
  ]);
  laneBox.position.set(pX, 3.22, pZ);
  laneBox.castShadow = true;
  group.add(laneBox);

  const beaconMat = tm(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    }),
  );
  const beacon = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.14, 0.16, 0.28, 12)), beaconMat);
  beacon.position.set(pX, 3.74, pZ);
  group.add(beacon);

  const scanLight = new THREE.PointLight(0xff2a2a, 1.5, 6, 2);
  scanLight.position.set(scanX, cH + 0.65, scanZ);
  group.add(scanLight);

  const collider: BoxCollider = {
    minX: SCANNER_POS.x - cW / 2 - 0.1,
    maxX: SCANNER_POS.x + cW / 2 + 0.1,
    minZ: SCANNER_POS.z - cD / 2 - 0.1,
    maxZ: SCANNER_POS.z + cD / 2 + 0.1,
  };
  const scanBayBounds: BoxCollider = {
    minX: SCANNER_POS.x - bayW / 2,
    maxX: SCANNER_POS.x + bayW / 2,
    minZ: SCANNER_POS.z + bayCZ - bayD / 2,
    maxZ: SCANNER_POS.z + bayCZ + bayD / 2,
  };

  let scanTime = 0;
  let beepFlash = 0;
  let drawerOpen = 0;
  let drawerSlide = 0;
  let goldenLaser = false;

  return {
    group,
    scannerGlassWorld: new THREE.Vector3(SCANNER_POS.x + scanX, cH + 0.15, SCANNER_POS.z + scanZ),
    trayWorld: new THREE.Vector3(SCANNER_POS.x - 1.36, cH + 0.3, SCANNER_POS.z + 0.25),
    collider,
    scanBayBounds,
    triggerBeepFlash: (totalText, scannedCount, remaining, lineText, perfect) => {
      beepFlash = perfect ? 0.36 : 0.22;
      drawerOpen = 2.0;
      if (lineText) {
        recentLines.push(lineText);
        if (recentLines.length > 4) recentLines.shift();
      }
      renderPos(
        perfect ? 'PERFECT 1.5x!' : remaining > 0 ? `SCANNING (${scannedCount})` : 'COMPLETE!',
        totalText,
        '#4ade80',
      );
    },
    setTrayCount: (count, maxCap) => {
      if (count <= 0) {
        trayStackBlock.visible = false;
      } else {
        trayStackBlock.visible = true;
        const pct = Math.min(1, count / Math.max(1, maxCap));
        const h = 0.08 + pct * 0.62;
        trayStackBlock.scale.y = h / 0.32;
        trayStackBlock.position.y = 0.02 + h * 0.5;
      }
    },
    setGoldenLaser: (enabled) => {
      goldenLaser = enabled;
    },
    update: (dt, atBayWithReceipts, isScanning, heldCount, batchTotalText, externalLaserPos) => {
      scanTime += dt;
      beepFlash = Math.max(0, beepFlash - dt);
      drawerOpen = Math.max(0, drawerOpen - dt);

      if (typeof externalLaserPos === 'number') {
        laserBeam.position.z = scanZ + (externalLaserPos - 0.5) * 0.72;
      } else {
        const speed = isScanning ? 10 : 3.2;
        laserBeam.position.z = scanZ + Math.sin(scanTime * speed) * 0.3;
      }
      laserSheet.position.z = laserBeam.position.z;

      if (beepFlash > 0) {
        laserMat.color.setHex(0x4ade80);
        laserSheetMat.color.setHex(0x22c55e);
        laserSheetMat.opacity = 0.68;
        scanLight.color.setHex(0x22c55e);
        scanLight.intensity = 3.5;
      } else if (goldenLaser) {
        laserMat.color.setHex(0xfde047);
        laserSheetMat.color.setHex(0xfacc15);
        laserSheetMat.opacity = isScanning ? 0.55 : 0.28;
        scanLight.color.setHex(0xfacc15);
        scanLight.intensity = isScanning ? 3.1 : 1.6;
      } else {
        laserMat.color.setHex(0xff2222);
        laserSheetMat.color.setHex(0xff1a1a);
        laserSheetMat.opacity = isScanning ? 0.42 : 0.18;
        scanLight.color.setHex(0xff2222);
        scanLight.intensity = isScanning ? 2.4 : 1.0;
      }

      const targetDrawer = drawerOpen > 0 ? 0.36 : 0.0;
      drawerSlide += (targetDrawer - drawerSlide) * (1 - Math.exp(-9 * dt));
      drawer.position.z = 0.42 + drawerSlide;

      if (isScanning) {
        const pulse = 1.4 + Math.sin(scanTime * 16) * 0.6;
        beaconMat.color.setHex(0x38bdf8);
        beaconMat.emissive.setHex(0x0ea5e9);
        beaconMat.emissiveIntensity = pulse;
        glowMat.color.setHex(0x38bdf8);
        glowMat.emissive.setHex(0x0ea5e9);
        glowMat.emissiveIntensity = 1.1;
      } else if (atBayWithReceipts) {
        beaconMat.color.setHex(0x22c55e);
        beaconMat.emissive.setHex(0x16a34a);
        beaconMat.emissiveIntensity = 1.85;
        glowMat.color.setHex(0x4ade80);
        glowMat.emissive.setHex(0x22c55e);
        glowMat.emissiveIntensity = 1.05;
        renderPos(`PRESS [E] (${heldCount})`, batchTotalText, '#4ade80');
      } else {
        beaconMat.color.setHex(0xf59e0b);
        beaconMat.emissive.setHex(0xf59e0b);
        beaconMat.emissiveIntensity = 1.1;
        glowMat.color.setHex(0xfacc15);
        glowMat.emissive.setHex(0xeab308);
        glowMat.emissiveIntensity = 0.55;
        if (drawerOpen <= 0) {
          renderPos('LANE 1 READY', batchTotalText, '#38bdf8');
        }
      }
    },
    dispose: () => {
      for (const t of texs) t.dispose();
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
    },
  };
}

/**
 * Visible First-Person Human Hands & Arms attached to camera!
 * Holds a growing stack of curled paper receipts in the left hand and swipes with the right!
 */
export function buildFirstPersonHands3D(receipts: ReceiptTextures, maxAniso = 4): FirstPersonHandsRig {
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];
  const tg = <T extends THREE.BufferGeometry>(g: T): T => { geos.push(g); return g; };
  const tm = <T extends THREE.Material>(m: T): T => { mats.push(m); return m; };

  const apronPbr = createApronFabricPbr(maxAniso, (t) => texs.push(t));
  const steelPbr = createBrushedSteelPbr(maxAniso, (t) => texs.push(t));
  const skinPbr = createHumanSkinPbr(maxAniso, (t) => texs.push(t));
  const watchDialTex = createWatchDialTexture(maxAniso, (t) => texs.push(t));
  const stackSidePbr = createPaperStackSidePbr(maxAniso, (t) => texs.push(t));

  const skinMat = tm(
    new THREE.MeshStandardMaterial({
      color: 0xe6cbb9,
      map: skinPbr.map,
      bumpMap: skinPbr.bumpMap,
      bumpScale: 0.015,
      roughnessMap: skinPbr.roughnessMap,
      roughness: 0.72,
      metalness: 0.02,
    }),
  );
  const nailMat = tm(
    new THREE.MeshPhysicalMaterial({
      color: 0xf4dfd2,
      roughness: 0.28,
      metalness: 0.02,
      clearcoat: 0.55,
    }),
  );
  const sleeveMat = tm(
    new THREE.MeshStandardMaterial({
      map: apronPbr.map,
      bumpMap: apronPbr.bumpMap,
      bumpScale: 0.018,
      roughness: 0.86,
      metalness: 0.03,
    }),
  );
  const cuffMat = tm(
    new THREE.MeshStandardMaterial({
      color: 0xedeae2,
      bumpMap: apronPbr.bumpMap,
      bumpScale: 0.01,
      roughness: 0.88,
    }),
  );
  const strapMat = tm(new THREE.MeshStandardMaterial({ color: 0x1b2026, roughness: 0.72, metalness: 0.1 }));
  const watchCaseMat = tm(
    new THREE.MeshStandardMaterial({
      map: steelPbr.map,
      roughnessMap: steelPbr.roughnessMap,
      color: 0xdbe4ee,
      roughness: 0.24,
      metalness: 0.94,
    }),
  );
  const watchFaceMat = tm(new THREE.MeshBasicMaterial({ map: watchDialTex }));
  const paperEdgeMat = tm(
    new THREE.MeshStandardMaterial({
      map: stackSidePbr.map,
      bumpMap: stackSidePbr.bumpMap,
      bumpScale: 0.026,
      roughness: 0.9,
    }),
  );

  const makeArm = (side: -1 | 1): THREE.Group => {
    const arm = new THREE.Group();
    const sleeveGeo = tg(new THREE.CylinderGeometry(0.056, 0.069, 0.36, 16));
    sleeveGeo.rotateX(Math.PI / 2);
    const sleeve = new THREE.Mesh(sleeveGeo, sleeveMat);
    sleeve.position.set(0, 0, 0.18);

    // Rolled stitched cuff with tiny mother-of-pearl button
    const cuffGeo = tg(new THREE.CylinderGeometry(0.061, 0.059, 0.048, 16));
    cuffGeo.rotateX(Math.PI / 2);
    const cuff = new THREE.Mesh(cuffGeo, cuffMat);
    cuff.position.set(0, 0, 0.0);
    const btn = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.007, 0.007, 0.006, 10)), watchCaseMat);
    btn.position.set(side * 0.056, 0.015, 0.0);
    btn.rotation.z = Math.PI / 2;

    // Tapered forearm extending slightly deeper into the rounded wrist joint
    const forearmGeo = tg(new THREE.CylinderGeometry(0.039, 0.049, 0.256, 18));
    forearmGeo.rotateX(Math.PI / 2);
    const forearm = new THREE.Mesh(forearmGeo, skinMat);
    forearm.position.set(0, -0.001, -0.128);

    // Smooth wrist bridge & sculpted palm with rounded knuckle ridge and thumb muscle mound
    const wristCapGeo = tg(new THREE.SphereGeometry(0.039, 16, 12));
    wristCapGeo.scale(1.02, 0.84, 1.12);
    const wristCap = new THREE.Mesh(wristCapGeo, skinMat);
    wristCap.position.set(0, -0.003, -0.214);

    const palmGeo = tg(new THREE.BoxGeometry(0.092, 0.036, 0.104));
    const palm = new THREE.Mesh(palmGeo, skinMat);
    palm.position.set(0, -0.005, -0.256);

    const palmEdgeGeo = tg(new THREE.SphereGeometry(0.025, 12, 10));
    palmEdgeGeo.scale(0.8, 0.68, 1.42);
    const thenar = new THREE.Mesh(palmEdgeGeo, skinMat);
    thenar.position.set(-side * 0.034, -0.004, -0.242);

    const knuckleBarGeo = tg(new THREE.CylinderGeometry(0.019, 0.019, 0.094, 14));
    knuckleBarGeo.rotateZ(Math.PI / 2);
    const knuckleBar = new THREE.Mesh(knuckleBarGeo, skinMat);
    knuckleBar.position.set(0, -0.002, -0.305);

    // Two-segment articulated thumb tucked organically into the thenar muscle mound
    const thumbPivot = new THREE.Group();
    thumbPivot.position.set(-side * 0.042, -0.001, -0.23);
    thumbPivot.rotation.set(0.18, side * 0.54, 0);
    const thumbBaseGeo = tg(new THREE.CylinderGeometry(0.013, 0.016, 0.046, 12));
    thumbBaseGeo.rotateX(Math.PI / 2);
    const thumbBase = new THREE.Mesh(thumbBaseGeo, skinMat);
    thumbBase.position.set(0, 0, -0.022);
    const thumbTipGeo = tg(new THREE.CylinderGeometry(0.011, 0.013, 0.036, 12));
    thumbTipGeo.rotateX(Math.PI / 2);
    const thumbTip = new THREE.Mesh(thumbTipGeo, skinMat);
    thumbTip.position.set(0, 0.006, -0.056);
    thumbTip.rotation.x = 0.28;
    const thumbNail = new THREE.Mesh(tg(new THREE.BoxGeometry(0.014, 0.004, 0.016)), nailMat);
    thumbNail.position.set(0, 0.017, -0.066);
    thumbPivot.add(thumbBase, thumbTip, thumbNail);

    arm.add(sleeve, cuff, btn, forearm, wristCap, palm, thenar, knuckleBar, thumbPivot);

    if (side === -1) {
      // Detailed Chronograph Wristwatch: textured strap + brushed steel case + real dial face!
      const strapGeo = tg(new THREE.CylinderGeometry(0.047, 0.048, 0.028, 16));
      strapGeo.rotateX(Math.PI / 2);
      const strap = new THREE.Mesh(strapGeo, strapMat);
      strap.position.set(0, 0, -0.142);

      const caseGeo = tg(new THREE.CylinderGeometry(0.026, 0.028, 0.014, 20));
      const watchCase = new THREE.Mesh(caseGeo, watchCaseMat);
      watchCase.position.set(0.004, 0.047, -0.142);
      const dial = new THREE.Mesh(tg(new THREE.CircleGeometry(0.022, 20)), watchFaceMat);
      dial.rotation.x = -Math.PI / 2;
      dial.position.set(0.004, 0.0545, -0.142);
      const crown = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.005, 0.005, 0.01, 8)), watchCaseMat);
      crown.rotation.x = Math.PI / 2;
      crown.position.set(0.004, 0.048, -0.114);
      arm.add(strap, watchCase, dial, crown);
    }

    // Multi-segment gently curved articulated fingers with subtle glossy fingernails
    const proxGeo = tg(new THREE.CylinderGeometry(0.01, 0.012, 0.042, 10));
    proxGeo.rotateX(Math.PI / 2);
    const distGeo = tg(new THREE.CylinderGeometry(0.0085, 0.01, 0.036, 10));
    distGeo.rotateX(Math.PI / 2);
    const nailGeo = tg(new THREE.BoxGeometry(0.011, 0.0035, 0.014));
    const fingerLengths = [0.92, 1.06, 1.0, 0.84];
    for (let i = 0; i < 4; i++) {
      const f = i - 1.5;
      const lenScale = fingerLengths[i];
      const fg = new THREE.Group();
      fg.position.set(f * 0.0235, 0.004, -0.305);
      fg.rotation.x = 0.24 + Math.abs(f) * 0.04;
      const prox = new THREE.Mesh(proxGeo, skinMat);
      prox.position.set(0, 0, -0.02 * lenScale);
      prox.scale.z = lenScale;
      const dist = new THREE.Mesh(distGeo, skinMat);
      dist.position.set(0, -0.007, -0.052 * lenScale);
      dist.rotation.x = 0.34;
      dist.scale.z = lenScale;
      const nail = new THREE.Mesh(nailGeo, nailMat);
      nail.position.set(0, 0.001, -0.062 * lenScale);
      nail.rotation.x = 0.34;
      fg.add(prox, dist, nail);
      arm.add(fg);
    }
    return arm;
  };

  const leftArm = makeArm(-1);
  leftArm.position.set(-0.34, -0.33, -0.44);
  leftArm.rotation.set(0.22, -0.24, -0.06);
  group.add(leftArm);

  const rightArm = makeArm(1);
  rightArm.position.set(0.34, -0.34, -0.44);
  rightArm.rotation.set(0.18, 0.28, 0.06);
  group.add(rightArm);

  // Physical individually-stacked paper receipts cradled inside the left human hand!
  const MAX_VISIBLE_SHEETS = 28;
  const heldStack = new THREE.Group();
  heldStack.position.set(0.03, 0.042, -0.265);
  const stackBlock = new THREE.Mesh(tg(new THREE.BoxGeometry(0.165, 0.14, 0.25)), paperEdgeMat);
  stackBlock.position.y = 0.07;
  stackBlock.visible = false;
  heldStack.add(stackBlock);

  const visibleSheets: THREE.Mesh[] = [];
  for (let i = 0; i < MAX_VISIBLE_SHEETS; i++) {
    const sh = receipts.createMesh('standard', i % 3);
    sh.scale.set(0.32, 0.24, 0.28);
    sh.rotation.y = (hash1(i * 3.1) - 0.5) * 0.2;
    sh.position.set((hash1(i * 5.7) - 0.5) * 0.018, 0.01 + i * 0.012, (hash1(i * 7.3) - 0.5) * 0.016);
    sh.visible = false;
    heldStack.add(sh);
    visibleSheets.push(sh);
  }

  // Diegetic crisp wrist/thumb count badge right beside the held stack so you see exact count in your hand!
  const [badgeC, badgeCtx] = makeCanvas(160, 72);
  const badgeTex = new THREE.CanvasTexture(badgeC);
  badgeTex.colorSpace = THREE.SRGBColorSpace;
  const badgeMat = tm(new THREE.MeshBasicMaterial({ map: badgeTex, transparent: true, depthTest: false }));
  const badgeMesh = new THREE.Mesh(tg(new THREE.PlaneGeometry(0.13, 0.058)), badgeMat);
  badgeMesh.position.set(0.11, 0.095, 0.03);
  badgeMesh.rotation.set(-0.22, 0.24, 0.05);
  badgeMesh.renderOrder = 15;
  heldStack.add(badgeMesh);

  let lastBadgeKey = '';
  const updateBadge = (count: number, cap: number) => {
    const k = `${count}/${cap}`;
    if (k === lastBadgeKey) return;
    lastBadgeKey = k;
    const full = count >= cap;
    badgeCtx.clearRect(0, 0, 160, 72);
    badgeCtx.fillStyle = full ? 'rgba(217, 119, 6, 0.94)' : 'rgba(15, 23, 42, 0.9)';
    badgeCtx.strokeStyle = full ? '#fde047' : '#38bdf8';
    badgeCtx.lineWidth = 6;
    badgeCtx.beginPath();
    badgeCtx.roundRect(6, 6, 148, 60, 14);
    badgeCtx.fill();
    badgeCtx.stroke();
    badgeCtx.textAlign = 'center';
    badgeCtx.fillStyle = full ? '#ffffff' : '#f8fafc';
    badgeCtx.font = '900 32px "JetBrains Mono", monospace';
    badgeCtx.fillText(full ? `FULL ${count}` : `${count}/${cap}`, 80, 47);
    badgeTex.needsUpdate = true;
  };

  heldStack.visible = false;
  leftArm.add(heldStack);

  // Active receipt held visibly in the RIGHT hand when grabbing or actively scanning over the laser!
  const swipeSlip = receipts.createMesh('standard', 1);
  swipeSlip.scale.set(0.32, 0.26, 0.28);
  swipeSlip.position.set(-0.02, 0.042, -0.34);
  swipeSlip.visible = false;
  rightArm.add(swipeSlip);

  const worldTmp = new THREE.Vector3();
  let bobTime = 0;
  let grabAnim = 0;
  let tuckBounce = 0;
  let swipeAnim = 0;
  let scanHover = false;
  let scanHoverTier: ReceiptTier = 'standard';
  let scanHoverLaserPos = 0.5;
  let blowingActive = false;

  // Compact Industrial Leaf Blower nozzle tucked onto right arm when Leaf Blower gear is unlocked!
  const blowerGroup = new THREE.Group();
  blowerGroup.position.set(0.08, -0.02, -0.18);
  const blowerBody = new THREE.Mesh(
    tg(new THREE.CylinderGeometry(0.044, 0.056, 0.24, 12)),
    tm(new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.38, metalness: 0.42 })),
  );
  blowerBody.rotation.x = Math.PI / 2;
  const blowerTube = new THREE.Mesh(
    tg(new THREE.CylinderGeometry(0.022, 0.032, 0.34, 10)),
    tm(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.72 })),
  );
  blowerTube.rotation.x = Math.PI / 2;
  blowerTube.position.z = -0.26;
  const airConeMat = tm(
    new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const airCone = new THREE.Mesh(tg(new THREE.ConeGeometry(0.24, 0.65, 10, 1, true)), airConeMat);
  airCone.rotation.x = -Math.PI / 2;
  airCone.position.z = -0.74;
  airCone.visible = false;
  blowerGroup.add(blowerBody, blowerTube, airCone);
  blowerGroup.visible = false;
  rightArm.add(blowerGroup);

  return {
    group,
    triggerGrab: () => {
      grabAnim = 1.0;
    },
    triggerTuck: () => {
      tuckBounce = 1.0;
    },
    triggerScanSwipe: () => {
      swipeAnim = 1.0;
    },
    setScanHover: (active, tier, laserPos01) => {
      scanHover = active;
      scanHoverTier = tier;
      scanHoverLaserPos = laserPos01;
    },
    setGearState: ({ neonWatch, proGloves, leafBlower, blowing }) => {
      if (neonWatch) {
        watchFaceMat.color.setHex(0x6ee7b7);
      } else {
        watchFaceMat.color.setHex(0xffffff);
      }
      if (proGloves) {
        cuffMat.color.setHex(0x0ea5e9);
        sleeveMat.color.setHex(0x334155);
      } else {
        cuffMat.color.setHex(0xedeae2);
        sleeveMat.color.setHex(0xffffff);
      }
      blowerGroup.visible = leafBlower;
      blowingActive = leafBlower && blowing;
      airCone.visible = blowingActive;
    },
    getRightHandWorldPos: (out) => {
      worldTmp.set(0, 0.02, -0.3);
      return rightArm.localToWorld(out.copy(worldTmp));
    },
    getLeftStackWorldPos: (out) => {
      worldTmp.set(0.03, 0.14, -0.26);
      return leftArm.localToWorld(out.copy(worldTmp));
    },
    update: (dt, moveSpeed01, heldTiers, carryCap) => {
      bobTime += dt * (2.2 + moveSpeed01 * 7.8);
      grabAnim = Math.max(0, grabAnim - dt * 3.0);
      tuckBounce = Math.max(0, tuckBounce - dt * 5.2);
      swipeAnim = Math.max(0, swipeAnim - dt * 3.4);

      const heldCount = heldTiers.length;
      const walkAmp = 0.012 + moveSpeed01 * 0.026;
      const swayX = Math.sin(bobTime * 0.5) * walkAmp;
      const swayY = Math.abs(Math.cos(bobTime)) * walkAmp * 0.85;

      // Left arm cradles stack and dips subtly with a crisp bounce every time a receipt lands!
      const stackLift = heldCount > 0 ? 0.048 : 0;
      const bounceDip = Math.sin(tuckBounce * Math.PI) * 0.026;
      leftArm.position.set(-0.33 + swayX, -0.32 + swayY + stackLift - bounceDip, -0.46);
      leftArm.rotation.set(0.22 - grabAnim * 0.12 - tuckBounce * 0.08, -0.24, -0.06);

      // Right arm reaches forward on grab, hovers over laser while actively scanning, & swipes on beep!
      if (scanHover) {
        const sweepX = (scanHoverLaserPos - 0.5) * 0.22;
        rightArm.position.set(0.14 + sweepX, -0.24 + swayY * 0.35, -0.58 - swipeAnim * 0.08);
        rightArm.rotation.set(-0.14 - swipeAnim * 0.18, 0.36, 0.18);
        swipeSlip.visible = true;
        swipeSlip.material = receipts.getMaterial(scanHoverTier);
        swipeSlip.rotation.set(0.42, 0.12, 0);
      } else {
        const grabZ = -Math.sin(grabAnim * Math.PI) * 0.28;
        const grabX = -Math.sin(grabAnim * Math.PI) * 0.12;
        const grabY = Math.sin(grabAnim * Math.PI) * 0.06;
        const swipeX = -Math.sin(swipeAnim * Math.PI) * 0.26;
        const swipeZ = -Math.sin(swipeAnim * Math.PI) * 0.16;
        rightArm.position.set(0.34 + swayX + grabX + swipeX, -0.33 + swayY + grabY, -0.46 + grabZ + swipeZ);
        rightArm.rotation.set(0.18 - grabAnim * 0.22 - swipeAnim * 0.25, 0.28 + swipeAnim * 0.35, 0.06);
        swipeSlip.visible = swipeAnim > 0.08 || grabAnim > 0.35;
        if (swipeSlip.visible && heldCount > 0) {
          swipeSlip.material = receipts.getMaterial(heldTiers[heldCount - 1]);
        }
        swipeSlip.rotation.set(0, 0, 0);
      }

      if (heldCount > 0) {
        heldStack.visible = true;
        const shownLayers = Math.min(MAX_VISIBLE_SHEETS, heldCount);
        const overflow = Math.max(0, heldCount - MAX_VISIBLE_SHEETS);
        const baseH = overflow > 0 ? Math.min(0.18, overflow * 0.008) : 0;

        if (baseH > 0.004) {
          stackBlock.visible = true;
          stackBlock.scale.y = baseH / 0.14;
          stackBlock.position.y = baseH * 0.5;
        } else {
          stackBlock.visible = false;
        }

        // Render the exact tier color/texture of each receipt sitting in your stack!
        const startIdx = heldCount - shownLayers;
        for (let i = 0; i < MAX_VISIBLE_SHEETS; i++) {
          const sh = visibleSheets[i];
          if (i < shownLayers) {
            sh.visible = true;
            sh.material = receipts.getMaterial(heldTiers[startIdx + i]);
            sh.position.y = baseH + 0.012 + i * 0.0105;
          } else {
            sh.visible = false;
          }
        }
        const stackTopY = baseH + 0.012 + shownLayers * 0.0105;
        badgeMesh.position.y = Math.min(0.32, Math.max(0.085, stackTopY * 0.72));
        updateBadge(heldCount, carryCap);
      } else {
        heldStack.visible = false;
      }
    },
    dispose: () => {
      badgeTex.dispose();
      for (const t of texs) t.dispose();
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
    },
  };
}

/**
 * Full 3D Human Store Worker figure visible on the Title Screen diorama
 * standing right between the Giant Receipt Pile and Middle Checkout Scanner!
 */
export function buildTitleHuman3D(receipts: ReceiptTextures, maxAniso = 4): TitleHumanRig {
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];
  const tg = <T extends THREE.BufferGeometry>(g: T): T => { geos.push(g); return g; };
  const tm = <T extends THREE.Material>(m: T): T => { mats.push(m); return m; };

  const apronPbr = createApronFabricPbr(maxAniso, (t) => texs.push(t));
  const skinPbr = createHumanSkinPbr(maxAniso, (t) => texs.push(t));
  const skinMat = tm(
    new THREE.MeshStandardMaterial({
      map: skinPbr.map,
      bumpMap: skinPbr.bumpMap,
      bumpScale: 0.01,
      roughness: 0.64,
    }),
  );
  const apronMat = tm(
    new THREE.MeshStandardMaterial({
      map: apronPbr.map,
      bumpMap: apronPbr.bumpMap,
      bumpScale: 0.014,
      roughness: 0.82,
    }),
  );
  const hiVisMat = tm(
    new THREE.MeshStandardMaterial({ color: 0xeab308, emissive: 0xca8a04, emissiveIntensity: 0.16, roughness: 0.42 }),
  );
  const shirtMat = tm(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.82 }));
  const pantsMat = tm(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.82 }));
  const hairMat = tm(new THREE.MeshStandardMaterial({ color: 0x3b2a1a, roughness: 0.85 }));
  const shoeMat = tm(new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.56 }));
  const eyeMat = tm(new THREE.MeshBasicMaterial({ color: 0x0f172a }));

  // Shoes & Legs (bottom-center grounded at y = 0!)
  for (const sx of [-0.14, 0.14]) {
    const shoe = new THREE.Mesh(tg(new THREE.BoxGeometry(0.16, 0.1, 0.28)), shoeMat);
    shoe.position.set(sx, 0.05, 0.04);
    shoe.castShadow = true;
    const leg = new THREE.Mesh(tg(new THREE.BoxGeometry(0.16, 0.78, 0.18)), pantsMat);
    leg.position.set(sx, 0.49, 0);
    leg.castShadow = true;
    group.add(shoe, leg);
  }

  // Torso (shirt + woven apron + factory high-vis reflective straps + badge!)
  const torso = new THREE.Mesh(tg(new THREE.BoxGeometry(0.46, 0.58, 0.28)), shirtMat);
  torso.position.set(0, 1.15, 0);
  torso.castShadow = true;
  const apron = new THREE.Mesh(tg(new THREE.BoxGeometry(0.4, 0.76, 0.31)), apronMat);
  apron.position.set(0, 1.0, 0.01);
  apron.castShadow = true;
  const vestL = new THREE.Mesh(tg(new THREE.BoxGeometry(0.06, 0.58, 0.32)), hiVisMat);
  vestL.position.set(-0.14, 1.15, 0.01);
  const vestR = vestL.clone();
  vestR.position.x = 0.14;
  const badge = new THREE.Mesh(
    tg(new THREE.BoxGeometry(0.12, 0.06, 0.02)),
    hiVisMat,
  );
  badge.position.set(0.09, 1.24, 0.18);
  group.add(torso, apron, vestL, vestR, badge);

  // Head + Eyes + Yellow Factory Hard Hat
  const head = new THREE.Mesh(tg(new THREE.BoxGeometry(0.32, 0.34, 0.32)), skinMat);
  head.position.set(0, 1.62, 0);
  head.castShadow = true;
  const eyeL = new THREE.Mesh(tg(new THREE.BoxGeometry(0.045, 0.045, 0.02)), eyeMat);
  eyeL.position.set(-0.075, 1.64, 0.165);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.075;
  const hair = new THREE.Mesh(tg(new THREE.BoxGeometry(0.34, 0.12, 0.34)), hairMat);
  hair.position.set(0, 1.74, -0.02);
  const hatDome = new THREE.Mesh(tg(new THREE.SphereGeometry(0.21, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58)), hiVisMat);
  hatDome.position.set(0, 1.75, 0);
  hatDome.castShadow = true;
  const hatBrim = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.23, 0.24, 0.04, 14)), hiVisMat);
  hatBrim.position.set(0, 1.75, 0.04);
  group.add(head, eyeL, eyeR, hair, hatDome, hatBrim);

  // Arms holding a crisp stack of printed thermal receipts
  const armGeo = tg(new THREE.BoxGeometry(0.14, 0.46, 0.14));
  const armL = new THREE.Mesh(armGeo, shirtMat);
  armL.position.set(-0.3, 1.14, 0.16);
  armL.rotation.x = -1.05;
  const armR = new THREE.Mesh(armGeo, shirtMat);
  armR.position.set(0.3, 1.14, 0.16);
  armR.rotation.x = -1.05;
  const handStack = receipts.createMesh('standard', 0);
  handStack.scale.set(0.56, 0.56, 0.56);
  handStack.position.set(0, 1.04, 0.42);
  group.add(armL, armR, handStack);

  let t = 0;
  return {
    group,
    update: (dt) => {
      t += dt;
      group.position.y = Math.sin(t * 2.1) * 0.015;
      group.rotation.y = Math.sin(t * 0.9) * 0.12 - 0.18;
    },
    dispose: () => {
      for (const t of texs) t.dispose();
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
    },
  };
}

/**
 * Articulated 3D Store Worker Helper Bot (picker / scanner / runner)
 * Visibly carries real stacked receipts across the checkout hall!
 */
export function buildBot3D(kind: BotKind, receipts: ReceiptTextures, maxAniso = 4): BotRig {
  const def = getBotDef(kind);
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];
  const tg = <T extends THREE.BufferGeometry>(g: T): T => { geos.push(g); return g; };
  const tm = <T extends THREE.Material>(m: T): T => { mats.push(m); return m; };
  const tt = (t: THREE.Texture) => { texs.push(t); };

  // AAA painted brushed-metal industrial armor with rivets, louvers, hazard stripes & stencil IDs!
  const chassisPbr = createBotChassisPbr(kind, maxAniso, tt);
  const steelPbr = createBrushedSteelPbr(maxAniso, tt);
  const treadPbr = createConveyorRubberPbr(maxAniso, tt);

  const bodyMat = tm(
    new THREE.MeshStandardMaterial({
      map: chassisPbr.map,
      bumpMap: chassisPbr.bumpMap,
      bumpScale: 0.035,
      roughnessMap: chassisPbr.roughnessMap,
      roughness: 0.5,
      metalness: 0.52,
    }),
  );
  const darkMat = tm(
    new THREE.MeshStandardMaterial({
      color: 0x1b222c,
      roughness: 0.52,
      metalness: 0.55,
    }),
  );
  const treadMat = tm(
    new THREE.MeshStandardMaterial({
      map: treadPbr.map,
      bumpMap: treadPbr.bumpMap,
      bumpScale: 0.04,
      roughness: 0.9,
      metalness: 0.06,
    }),
  );
  const steelMat = tm(
    new THREE.MeshStandardMaterial({
      map: steelPbr.map,
      roughnessMap: steelPbr.roughnessMap,
      color: 0xdbe4ee,
      roughness: 0.28,
      metalness: 0.92,
    }),
  );
  const accentMat = tm(new THREE.MeshStandardMaterial({ color: def.bodyHex, roughness: 0.32, metalness: 0.45 }));
  const eyeMat = tm(new THREE.MeshBasicMaterial({ color: 0xe0f2fe }));
  const ledMat = tm(
    new THREE.MeshStandardMaterial({
      color: 0x4ade80,
      emissive: 0x22c55e,
      emissiveIntensity: 1.65,
      roughness: 0.18,
    }),
  );

  // Custom Hovering Quad-Rotor Magnet Drone rig for kind === 'drone'!
  if (kind === 'drone') {
    const core = new THREE.Mesh(tg(new THREE.OctahedronGeometry(0.46, 1)), bodyMat);
    core.scale.set(1.15, 0.65, 1.15);
    core.castShadow = true;
    const eyeRing = new THREE.Mesh(tg(new THREE.TorusGeometry(0.48, 0.045, 8, 24)), ledMat);
    eyeRing.rotation.x = Math.PI / 2;
    const beamCone = new THREE.Mesh(
      tg(new THREE.ConeGeometry(0.75, 2.2, 12, 1, true)),
      tm(
        new THREE.MeshBasicMaterial({
          color: 0xc084fc,
          transparent: true,
          opacity: 0.22,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      ),
    );
    beamCone.position.y = -1.2;
    const rotors: THREE.Mesh[] = [];
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const arm = new THREE.Mesh(tg(new THREE.BoxGeometry(0.08, 0.06, 0.72)), steelMat);
        arm.position.set(sx * 0.36, 0.14, sz * 0.36);
        arm.rotation.y = sx * sz > 0 ? Math.PI / 4 : -Math.PI / 4;
        const prop = new THREE.Mesh(
          tg(new THREE.BoxGeometry(0.62, 0.02, 0.08)),
          tm(new THREE.MeshBasicMaterial({ color: 0xe9d5ff })),
        );
        prop.position.set(sx * 0.58, 0.22, sz * 0.58);
        group.add(arm, prop);
        rotors.push(prop);
      }
    }
    const carryGroup = new THREE.Group();
    carryGroup.position.set(0, -0.58, 0);
    const topSlip = receipts.createMesh('vip_gold', 0);
    topSlip.scale.set(0.62, 0.62, 0.62);
    carryGroup.add(topSlip);
    carryGroup.visible = false;
    group.add(core, eyeRing, beamCone, carryGroup);

    let anim = 0;
    return {
      group,
      update: (dt, _speed, carriedCount, _cap, topTier, working) => {
        anim += dt;
        for (const r of rotors) {
          r.rotation.y += dt * (working ? 32 : 18);
        }
        beamCone.visible = working || carriedCount > 0;
        core.position.y = Math.sin(anim * 3.4) * 0.12;
        eyeRing.position.y = core.position.y;
        carryGroup.visible = carriedCount > 0;
        if (carriedCount > 0) {
          topSlip.material = receipts.getMaterial(topTier);
          topSlip.rotation.y += dt * 2.5;
        }
      },
      dispose: () => {
        for (const t of texs) t.dispose();
        for (const g of geos) g.dispose();
        for (const m of mats) m.dispose();
      },
    };
  }

  // Heavy wheeled chassis base with armored side skirts & rubber tread tires
  const chassisW = kind === 'runner' ? 1.05 : 0.74;
  const chassisD = kind === 'runner' ? 1.28 : 0.8;
  const chassis = new THREE.Mesh(tg(new THREE.BoxGeometry(chassisW, 0.26, chassisD)), darkMat);
  chassis.position.y = 0.21;
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  group.add(chassis);

  // Bumper rail with hazard accents
  const bumper = new THREE.Mesh(tg(new THREE.BoxGeometry(chassisW + 0.08, 0.08, 0.1)), accentMat);
  bumper.position.set(0, 0.16, chassisD / 2 + 0.04);
  group.add(bumper);

  const wheelGeo = tg(new THREE.CylinderGeometry(0.16, 0.16, 0.1, 16));
  wheelGeo.rotateZ(Math.PI / 2);
  const hubGeo = tg(new THREE.CylinderGeometry(0.08, 0.08, 0.115, 12));
  hubGeo.rotateZ(Math.PI / 2);
  const wheels: THREE.Mesh[] = [];
  for (const sx of [-chassisW / 2 - 0.03, chassisW / 2 + 0.03]) {
    for (const sz of [-chassisD * 0.31, chassisD * 0.31]) {
      const w = new THREE.Mesh(wheelGeo, treadMat);
      w.position.set(sx, 0.16, sz);
      w.castShadow = true;
      const hub = new THREE.Mesh(hubGeo, steelMat);
      hub.position.set(sx, 0.16, sz);
      group.add(w, hub);
      wheels.push(w);
    }
  }

  // Industrial riveted torso chassis + beveled shoulder cowls + cooling backpack
  const torsoH = kind === 'runner' ? 0.64 : 0.82;
  const torsoZ = kind === 'runner' ? -0.2 : 0;
  const torso = new THREE.Mesh(
    tg(new THREE.BoxGeometry(chassisW * 0.82, torsoH, chassisD * 0.62)),
    bodyMat,
  );
  torso.position.set(0, 0.34 + torsoH / 2, torsoZ);
  torso.castShadow = true;
  torso.receiveShadow = true;
  group.add(torso);

  const backpack = new THREE.Mesh(
    tg(new THREE.BoxGeometry(chassisW * 0.56, torsoH * 0.66, 0.16)),
    darkMat,
  );
  backpack.position.set(0, 0.36 + torsoH * 0.52, torsoZ - chassisD * 0.34);
  group.add(backpack);

  // Chest diagnostic light strip
  const chestLed = new THREE.Mesh(tg(new THREE.BoxGeometry(chassisW * 0.42, 0.045, 0.03)), ledMat);
  chestLed.position.set(0, 0.34 + torsoH * 0.72, torsoZ + chassisD * 0.32);
  group.add(chestLed);

  // Machined steel shoulder joints
  for (const sx of [-1, 1]) {
    const sh = new THREE.Mesh(tg(new THREE.BoxGeometry(0.14, 0.22, 0.24)), steelMat);
    sh.position.set(sx * (chassisW * 0.46), 0.34 + torsoH - 0.14, torsoZ);
    sh.castShadow = true;
    group.add(sh);
  }

  // Articulated sensor head & glossy glass visor with crisp glowing optics
  const head = new THREE.Mesh(tg(new THREE.BoxGeometry(0.52, 0.32, 0.4)), steelMat);
  head.position.set(0, 0.34 + torsoH + 0.18, torsoZ);
  head.castShadow = true;
  group.add(head);

  const visor = new THREE.Mesh(
    tg(new THREE.BoxGeometry(0.42, 0.14, 0.04)),
    tm(new THREE.MeshPhysicalMaterial({ color: 0x090d14, roughness: 0.06, metalness: 0.4, clearcoat: 1.0 })),
  );
  visor.position.set(0, head.position.y, head.position.z + 0.21);
  const eyeL = new THREE.Mesh(tg(new THREE.BoxGeometry(0.095, 0.055, 0.02)), eyeMat);
  eyeL.position.set(-0.1, head.position.y, head.position.z + 0.235);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.1;
  group.add(visor, eyeL, eyeR);

  // Dual antenna mast & luminous status dome
  const ant = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.022, 0.028, 0.26, 10)), steelMat);
  ant.position.set(0, head.position.y + 0.27, head.position.z);
  const beacon = new THREE.Mesh(tg(new THREE.SphereGeometry(0.075, 12, 12)), ledMat);
  beacon.position.set(0, head.position.y + 0.4, head.position.z);
  group.add(ant, beacon);

  // Articulated robotic manipulator arm
  const armPivot = new THREE.Group();
  armPivot.position.set(chassisW * 0.48, 0.78, 0.14);
  const armBar = new THREE.Mesh(tg(new THREE.BoxGeometry(0.11, 0.11, 0.5)), steelMat);
  armBar.position.set(0, 0, 0.22);
  armBar.castShadow = true;
  const claw = new THREE.Mesh(tg(new THREE.BoxGeometry(0.16, 0.08, 0.12)), darkMat);
  claw.position.set(0, 0, 0.48);
  armPivot.add(armBar, claw);
  if (kind === 'scanner') {
    const wand = new THREE.Mesh(
      tg(new THREE.BoxGeometry(0.12, 0.1, 0.24)),
      tm(new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.7 })),
    );
    wand.position.set(0, -0.04, 0.52);
    armPivot.add(wand);
  }
  group.add(armPivot);

  // Physical carried stack of receipts on front steel tray!
  const trayPlate = new THREE.Mesh(
    tg(new THREE.BoxGeometry(kind === 'runner' ? 0.66 : 0.46, 0.04, kind === 'runner' ? 0.52 : 0.4)),
    steelMat,
  );
  trayPlate.position.set(0, kind === 'runner' ? 0.35 : 0.62, kind === 'runner' ? 0.36 : 0.38);
  group.add(trayPlate);

  const carryGroup = new THREE.Group();
  carryGroup.position.set(0, kind === 'runner' ? 0.37 : 0.64, kind === 'runner' ? 0.36 : 0.38);
  const botStackPbr = createPaperStackSidePbr(maxAniso, tt);
  const carryBlock = new THREE.Mesh(
    tg(new THREE.BoxGeometry(kind === 'runner' ? 0.58 : 0.4, 0.28, kind === 'runner' ? 0.44 : 0.34)),
    tm(new THREE.MeshStandardMaterial({ map: botStackPbr.map, bumpMap: botStackPbr.bumpMap, bumpScale: 0.025, roughness: 0.9 })),
  );
  carryBlock.position.y = 0.14;
  carryGroup.add(carryBlock);
  const topSlip = receipts.createMesh('standard', 0);
  topSlip.scale.set(kind === 'runner' ? 0.85 : 0.58, 0.45, kind === 'runner' ? 0.7 : 0.5);
  topSlip.position.y = 0.3;
  carryGroup.add(topSlip);
  carryGroup.visible = false;
  group.add(carryGroup);

  let anim = 0;
  return {
    group,
    update: (dt, moveSpeed01, carriedCount, carryCap, topTier, working) => {
      anim += dt * (2.5 + moveSpeed01 * 8);
      head.rotation.y = Math.sin(anim * 0.45) * 0.18;
      for (const w of wheels) {
        w.rotation.x += dt * moveSpeed01 * 9.5;
      }
      if (working) {
        armPivot.rotation.x = Math.sin(anim * 3.2) * 0.42 - 0.18;
        ledMat.color.setHex(0x38bdf8);
        ledMat.emissive.setHex(0x0ea5e9);
        ledMat.emissiveIntensity = 1.8 + Math.sin(anim * 4) * 0.5;
      } else {
        armPivot.rotation.x = -0.05;
        ledMat.color.setHex(carriedCount > 0 ? 0xfacc15 : 0x4ade80);
        ledMat.emissive.setHex(carriedCount > 0 ? 0xeab308 : 0x22c55e);
        ledMat.emissiveIntensity = 1.1;
      }

      if (carriedCount > 0) {
        carryGroup.visible = true;
        const pct = Math.min(1, carriedCount / Math.max(1, carryCap));
        const h = 0.08 + pct * (kind === 'runner' ? 0.62 : 0.36);
        carryBlock.scale.y = h / 0.28;
        carryBlock.position.y = h * 0.5;
        topSlip.position.y = h + 0.02;
        topSlip.material = receipts.getMaterial(topTier);
      } else {
        carryGroup.visible = false;
      }
    },
    dispose: () => {
      for (const t of texs) t.dispose();
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
    },
  };
}
