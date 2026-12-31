import * as THREE from 'three';
import {
  createBrushedSteelPbr,
  createHazardStripePbr,
  createShippingCratePbr,
} from './PbrTextures';
import type { BoxCollider } from './ReceiptWorld3D';
import type { StationKind } from './types';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

export interface StationPoint {
  kind: StationKind;
  pos: THREE.Vector3;
  interactRadius: number;
}

export interface FactoryStationsRig {
  group: THREE.Group;
  colliders: BoxCollider[];
  stations: Record<StationKind, StationPoint>;
  hoopRimWorld: THREE.Vector3;
  shredderSlotWorld: THREE.Vector3;
  bouncePadWorld: THREE.Vector3;
  bouncePadRadius: number;
  duckWorld: THREE.Vector3;
  triggerShredFlash: () => void;
  triggerAirdropLever: () => void;
  triggerBellRing: () => void;
  triggerHoopScore: (streak: number) => void;
  setDuckVisible: (visible: boolean) => void;
  setJukeboxGlow: (active: boolean) => void;
  setAirdropReady: (ready: boolean) => void;
  update: (dt: number) => void;
  dispose: () => void;
}

/**
 * Interactive 3D Factory Activities & Props:
 * Shredder, Paper Toss Basketball Hoop, Receipt Rain Lever, Vending Machine,
 * Brass Shift Bell, Bounce Pad, Shop Kiosk, Boombox, and Summit Golden Duck!
 */
export function buildFactoryStations3D(
  pilePos: THREE.Vector3,
  pilePeakHeight: number,
  maxAniso: number,
): FactoryStationsRig {
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];
  const tg = <T extends THREE.BufferGeometry>(g: T): T => { geos.push(g); return g; };
  const tm = <T extends THREE.Material>(m: T): T => { mats.push(m); return m; };
  const tt = (t: THREE.Texture) => { texs.push(t); };

  const steelPbr = createBrushedSteelPbr(maxAniso, tt);
  const hazardPbr = createHazardStripePbr(maxAniso, 3, 1, tt);
  const cratePbr = createShippingCratePbr(maxAniso, tt);

  const steelMat = tm(
    new THREE.MeshStandardMaterial({
      map: steelPbr.map,
      roughnessMap: steelPbr.roughnessMap,
      color: 0xcbd5e1,
      roughness: 0.34,
      metalness: 0.88,
    }),
  );
  const darkMetalMat = tm(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.72 }),
  );
  const hazardMat = tm(
    new THREE.MeshStandardMaterial({ map: hazardPbr.map, roughness: 0.5, metalness: 0.2 }),
  );
  const crateMat = tm(
    new THREE.MeshStandardMaterial({
      map: cratePbr.map,
      bumpMap: cratePbr.bumpMap,
      bumpScale: 0.03,
      roughness: 0.86,
    }),
  );
  const redMat = tm(
    new THREE.MeshStandardMaterial({
      color: 0xe11d48,
      emissive: 0x9f1239,
      emissiveIntensity: 0.35,
      roughness: 0.35,
      metalness: 0.45,
    }),
  );
  const brassMat = tm(
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.24, metalness: 0.92 }),
  );
  const goldDuckMat = tm(
    new THREE.MeshPhysicalMaterial({
      color: 0xfacc15,
      emissive: 0xca8a04,
      emissiveIntensity: 0.35,
      roughness: 0.16,
      metalness: 0.25,
      clearcoat: 1.0,
    }),
  );

  const colliders: BoxCollider[] = [];
  const makeSignTex = (title: string, sub: string, border: string, titleCol: string) => {
    const [c, ctx] = makeCanvas(512, 160);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 512, 160);
    ctx.strokeStyle = border;
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, 496, 144);
    ctx.textAlign = 'center';
    ctx.fillStyle = titleCol;
    ctx.font = '800 44px "JetBrains Mono", monospace';
    ctx.fillText(title, 256, 74, 468);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 24px "JetBrains Mono", monospace';
    ctx.fillText(sub, 256, 122, 468);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = Math.max(1, Math.min(8, maxAniso));
    tt(t);
    return t;
  };

  // =========================================================================
  // 1. INDUSTRIAL PAPER SHREDDER / COMPACTOR (x=4.8, z=14.6)
  // =========================================================================
  const shredPos = new THREE.Vector3(4.8, 0, 14.6);
  const shredGroup = new THREE.Group();
  shredGroup.position.copy(shredPos);
  const shredBase = new THREE.Mesh(tg(new THREE.BoxGeometry(2.8, 1.45, 2.0)), darkMetalMat);
  shredBase.position.y = 0.725;
  shredBase.castShadow = true;
  shredBase.receiveShadow = true;
  const shredBody = new THREE.Mesh(tg(new THREE.BoxGeometry(2.4, 0.95, 1.75)), redMat);
  shredBody.position.y = 1.9;
  shredBody.castShadow = true;
  // Yellow funnel hopper on top
  const shredHopper = new THREE.Mesh(tg(new THREE.CylinderGeometry(1.15, 0.75, 0.72, 4)), hazardMat);
  shredHopper.rotation.y = Math.PI / 4;
  shredHopper.position.y = 2.7;
  // Spinning dual blade shafts inside hopper
  const bladeMat = tm(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.95 }));
  const bladeA = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.14, 0.14, 1.45, 8)), bladeMat);
  bladeA.rotation.z = Math.PI / 2;
  bladeA.position.set(0, 2.38, -0.22);
  const bladeB = bladeA.clone();
  bladeB.position.z = 0.22;
  // Confetti pulp bin sticking out front
  const pulpBin = new THREE.Mesh(
    tg(new THREE.BoxGeometry(1.5, 0.75, 0.6)),
    tm(new THREE.MeshStandardMaterial({ color: 0xf4efe2, roughness: 0.92 })),
  );
  pulpBin.position.set(0, 0.42, 0.95);
  // Glowing status light & overhead sign
  const shredLedMat = tm(
    new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x22c55e, emissiveIntensity: 1.8 }),
  );
  const shredLed = new THREE.Mesh(tg(new THREE.SphereGeometry(0.16, 12, 12)), shredLedMat);
  shredLed.position.set(0.95, 2.55, 0.7);
  const shredSign = new THREE.Mesh(
    tg(new THREE.PlaneGeometry(2.6, 0.82)),
    tm(new THREE.MeshBasicMaterial({ map: makeSignTex('SHREDDER', '[E] PULP CASH FAST', '#fb7185', '#fda4af') })),
  );
  shredSign.position.set(0, 3.65, 0);
  const shredSignBack = shredSign.clone();
  shredSignBack.rotation.y = Math.PI;
  shredGroup.add(shredBase, shredBody, shredHopper, bladeA, bladeB, pulpBin, shredLed, shredSign, shredSignBack);
  group.add(shredGroup);
  colliders.push({
    minX: shredPos.x - 1.5,
    maxX: shredPos.x + 1.5,
    minZ: shredPos.z - 1.15,
    maxZ: shredPos.z + 1.25,
  });

  // =========================================================================
  // 2. ARCADE PAPER TOSS BASKETBALL HOOP (x=29.5, z=12.5)
  // =========================================================================
  const hoopPos = new THREE.Vector3(29.5, 0, 12.5);
  const hoopGroup = new THREE.Group();
  hoopGroup.position.copy(hoopPos);
  hoopGroup.rotation.y = -Math.PI / 2; // faces -X toward center floor
  const hPole = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.14, 0.18, 4.6, 12)), darkMetalMat);
  hPole.position.set(0, 2.3, -1.2);
  hPole.castShadow = true;
  const hBase = new THREE.Mesh(tg(new THREE.BoxGeometry(2.2, 0.45, 2.4)), hazardMat);
  hBase.position.set(0, 0.225, -0.7);
  // Industrial glass backboard
  const boardMat = tm(
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.16,
      roughness: 0.2,
    }),
  );
  const backboard = new THREE.Mesh(tg(new THREE.BoxGeometry(2.9, 1.85, 0.12)), boardMat);
  backboard.position.set(0, 4.35, -0.82);
  const boardBorder = new THREE.Mesh(
    tg(new THREE.BoxGeometry(1.15, 0.9, 0.14)),
    tm(new THREE.MeshBasicMaterial({ color: 0xf97316, wireframe: true })),
  );
  boardBorder.position.set(0, 4.08, -0.8);
  // Glowing orange rim + steel mesh basket bin below
  const rimMat = tm(
    new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.85, roughness: 0.3 }),
  );
  const rim = new THREE.Mesh(tg(new THREE.TorusGeometry(0.56, 0.055, 10, 24)), rimMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.set(0, 3.65, -0.15);
  const netMat = tm(
    new THREE.MeshBasicMaterial({ color: 0xf8fafc, wireframe: true, transparent: true, opacity: 0.85 }),
  );
  const net = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.54, 0.32, 0.82, 12, 3, true)), netMat);
  net.position.set(0, 3.24, -0.15);
  // Paper bin catching shots
  const catchBin = new THREE.Mesh(tg(new THREE.BoxGeometry(1.9, 1.0, 1.6)), darkMetalMat);
  catchBin.position.set(0, 0.5, 0.05);
  // Dynamic hoop scoreboard texture
  const [hsC, hsCtx] = makeCanvas(512, 128);
  const hsTex = new THREE.CanvasTexture(hsC);
  hsTex.colorSpace = THREE.SRGBColorSpace;
  tt(hsTex);
  const drawHoopScore = (streak: number) => {
    hsCtx.fillStyle = '#0f172a';
    hsCtx.fillRect(0, 0, 512, 128);
    hsCtx.strokeStyle = '#f97316';
    hsCtx.lineWidth = 8;
    hsCtx.strokeRect(6, 6, 500, 116);
    hsCtx.textAlign = 'center';
    hsCtx.fillStyle = '#fb923c';
    hsCtx.font = '800 38px "JetBrains Mono", monospace';
    hsCtx.fillText(`PAPER TOSS · STREAK ${streak}`, 256, 58);
    hsCtx.fillStyle = '#e2e8f0';
    hsCtx.font = '700 22px "JetBrains Mono", monospace';
    hsCtx.fillText('[E] SHOOT RECEIPT BALL!', 256, 98);
    hsTex.needsUpdate = true;
  };
  drawHoopScore(0);
  const hoopSign = new THREE.Mesh(
    tg(new THREE.PlaneGeometry(3.1, 0.78)),
    tm(new THREE.MeshBasicMaterial({ map: hsTex })),
  );
  hoopSign.position.set(0, 5.78, -0.78);
  hoopGroup.add(hPole, hBase, backboard, boardBorder, rim, net, catchBin, hoopSign);
  group.add(hoopGroup);
  colliders.push({
    minX: hoopPos.x - 1.25,
    maxX: hoopPos.x + 1.5,
    minZ: hoopPos.z - 1.35,
    maxZ: hoopPos.z + 1.35,
  });

  // =========================================================================
  // 3. RECEIPT RAIN EMERGENCY LEVER (x=-1.5, z=-19.5)
  // =========================================================================
  const airPos = new THREE.Vector3(-1.5, 0, -19.5);
  const airGroup = new THREE.Group();
  airGroup.position.copy(airPos);
  const airPed = new THREE.Mesh(tg(new THREE.BoxGeometry(1.75, 1.45, 1.35)), darkMetalMat);
  airPed.position.y = 0.725;
  airPed.castShadow = true;
  const airTop = new THREE.Mesh(tg(new THREE.BoxGeometry(1.9, 0.16, 1.5)), hazardMat);
  airTop.position.y = 1.48;
  const leverPivot = new THREE.Group();
  leverPivot.position.set(0, 1.55, 0);
  const leverShaft = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.06, 0.06, 0.95, 10)), steelMat);
  leverShaft.position.y = 0.45;
  const leverKnobMat = tm(
    new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 1.5 }),
  );
  const leverKnob = new THREE.Mesh(tg(new THREE.SphereGeometry(0.22, 14, 14)), leverKnobMat);
  leverKnob.position.y = 0.95;
  leverPivot.add(leverShaft, leverKnob);
  leverPivot.rotation.x = -0.35;
  const airBeacon = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.18, 0.22, 0.34, 12)), leverKnobMat);
  airBeacon.position.set(0.62, 1.72, -0.35);
  const airSign = new THREE.Mesh(
    tg(new THREE.PlaneGeometry(3.2, 1.0)),
    tm(new THREE.MeshBasicMaterial({ map: makeSignTex('RECEIPT RAIN', '[E] BLAST 40 SLIPS!', '#ef4444', '#fca5a5') })),
  );
  airSign.position.set(0, 3.05, 0);
  airGroup.add(airPed, airTop, leverPivot, airBeacon, airSign);
  group.add(airGroup);
  colliders.push({
    minX: airPos.x - 1.05,
    maxX: airPos.x + 1.05,
    minZ: airPos.z - 0.85,
    maxZ: airPos.z + 0.85,
  });

  // =========================================================================
  // 4. FACTORY VENDING MACHINE (x=27.5, z=-22.5)
  // =========================================================================
  const vendPos = new THREE.Vector3(27.5, 0, -22.5);
  const vendGroup = new THREE.Group();
  vendGroup.position.copy(vendPos);
  const vendBody = new THREE.Mesh(
    tg(new THREE.BoxGeometry(2.5, 4.1, 1.45)),
    tm(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.6 })),
  );
  vendBody.position.y = 2.05;
  vendBody.castShadow = true;
  const vendGlow = new THREE.Mesh(
    tg(new THREE.PlaneGeometry(1.95, 2.35)),
    tm(
      new THREE.MeshBasicMaterial({
        map: makeSignTex('BOOST BAR', 'ESPRESSO · $15', '#fb923c', '#fde047'),
      }),
    ),
  );
  vendGlow.position.set(0, 2.55, 0.74);
  const vendStripe = new THREE.Mesh(
    tg(new THREE.BoxGeometry(2.56, 0.3, 1.5)),
    tm(new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.75 })),
  );
  vendStripe.position.y = 3.92;
  const vendTray = new THREE.Mesh(tg(new THREE.BoxGeometry(1.75, 0.55, 0.25)), steelMat);
  vendTray.position.set(0, 0.72, 0.72);
  vendGroup.add(vendBody, vendGlow, vendStripe, vendTray);
  group.add(vendGroup);
  colliders.push({
    minX: vendPos.x - 1.35,
    maxX: vendPos.x + 1.35,
    minZ: vendPos.z - 0.85,
    maxZ: vendPos.z + 0.85,
  });

  // =========================================================================
  // 5. BRASS FACTORY SHIFT BELL (x=10.6, z=6.2)
  // =========================================================================
  const bellPos = new THREE.Vector3(10.6, 0, 6.2);
  const bellGroup = new THREE.Group();
  bellGroup.position.copy(bellPos);
  const bellPost = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.11, 0.14, 1.9, 10)), darkMetalMat);
  bellPost.position.y = 0.95;
  bellPost.castShadow = true;
  const bellFoot = new THREE.Mesh(tg(new THREE.BoxGeometry(0.85, 0.16, 0.85)), hazardMat);
  bellFoot.position.y = 0.08;
  const bellPivot = new THREE.Group();
  bellPivot.position.set(0, 1.95, 0);
  const bellDome = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.16, 0.42, 0.52, 18)), brassMat);
  bellDome.position.y = -0.1;
  bellDome.castShadow = true;
  bellPivot.add(bellDome);
  const bellSign = new THREE.Mesh(
    tg(new THREE.PlaneGeometry(1.9, 0.62)),
    tm(new THREE.MeshBasicMaterial({ map: makeSignTex('SHIFT BELL', '[E] RING BONUS!', '#fbbf24', '#fde047') })),
  );
  bellSign.position.set(0, 2.72, 0);
  const bellSignBack = bellSign.clone();
  bellSignBack.rotation.y = Math.PI;
  bellGroup.add(bellPost, bellFoot, bellPivot, bellSign, bellSignBack);
  group.add(bellGroup);

  // =========================================================================
  // 6. BOUNCY SPRING PALLET PAD (x=-10.2, z=18.2) — LAUNCHES TO 14.8M PEAK!
  // =========================================================================
  const padPos = new THREE.Vector3(-10.2, 0, 18.2);
  const padGroup = new THREE.Group();
  padGroup.position.copy(padPos);
  const padRim = new THREE.Mesh(tg(new THREE.CylinderGeometry(2.35, 2.55, 0.24, 24)), hazardMat);
  padRim.position.y = 0.12;
  padRim.receiveShadow = true;
  const padTopMat = tm(
    new THREE.MeshStandardMaterial({
      color: 0x4ade80,
      emissive: 0x22c55e,
      emissiveIntensity: 0.72,
      roughness: 0.3,
    }),
  );
  const padTop = new THREE.Mesh(tg(new THREE.CylinderGeometry(1.92, 1.92, 0.12, 24)), padTopMat);
  padTop.position.y = 0.26;
  const padRing = new THREE.Mesh(
    tg(new THREE.TorusGeometry(1.3, 0.08, 10, 24)),
    tm(new THREE.MeshBasicMaterial({ color: 0xfef08a })),
  );
  padRing.rotation.x = Math.PI / 2;
  padRing.position.y = 0.34;
  const padSign = new THREE.Mesh(
    tg(new THREE.PlaneGeometry(2.8, 0.85)),
    tm(new THREE.MeshBasicMaterial({ map: makeSignTex('JUMP PAD', 'BOUNCE TO PEAK!', '#4ade80', '#bbf7d0') })),
  );
  padSign.position.set(0, 1.55, 2.35);
  padSign.rotation.y = Math.PI;
  const padSignF = padSign.clone();
  padSignF.rotation.y = 0;
  padSignF.position.z = -2.35;
  padGroup.add(padRim, padTop, padRing, padSign, padSignF);
  group.add(padGroup);

  // =========================================================================
  // 7. FACTORY SUPERSTORE KIOSK (x=25.0, z=0.5)
  // =========================================================================
  const kioskPos = new THREE.Vector3(25.0, 0, 0.5);
  const kioskGroup = new THREE.Group();
  kioskGroup.position.copy(kioskPos);
  kioskGroup.rotation.y = -Math.PI / 2;
  const kBase = new THREE.Mesh(tg(new THREE.BoxGeometry(1.5, 1.95, 0.75)), darkMetalMat);
  kBase.position.y = 0.975;
  kBase.castShadow = true;
  const kScreen = new THREE.Mesh(
    tg(new THREE.PlaneGeometry(1.22, 0.82)),
    tm(new THREE.MeshBasicMaterial({ map: makeSignTex('SUPERSTORE', '[E] OPEN SHOP', '#38bdf8', '#7dd3fc') })),
  );
  kScreen.position.set(0, 1.48, 0.39);
  const kTop = new THREE.Mesh(tg(new THREE.BoxGeometry(1.65, 0.24, 0.9)), hazardMat);
  kTop.position.y = 2.02;
  kioskGroup.add(kBase, kScreen, kTop);
  group.add(kioskGroup);
  colliders.push({
    minX: kioskPos.x - 0.55,
    maxX: kioskPos.x + 0.55,
    minZ: kioskPos.z - 0.9,
    maxZ: kioskPos.z + 0.9,
  });

  // =========================================================================
  // 8. RETRO FACTORY BOOMBOX ON CRATE TABLE (x=14.8, z=11.0)
  // =========================================================================
  const boomPos = new THREE.Vector3(14.8, 0, 11.0);
  const boomGroup = new THREE.Group();
  boomGroup.position.copy(boomPos);
  const bCrate = new THREE.Mesh(tg(new THREE.BoxGeometry(1.3, 0.95, 0.95)), crateMat);
  bCrate.position.y = 0.475;
  bCrate.castShadow = true;
  const bBody = new THREE.Mesh(tg(new THREE.BoxGeometry(1.1, 0.52, 0.38)), darkMetalMat);
  bBody.position.y = 1.22;
  const spkMat = tm(
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.6 }),
  );
  const spkL = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.18, 0.18, 0.08, 16)), spkMat);
  spkL.rotation.x = Math.PI / 2;
  spkL.position.set(-0.34, 1.22, 0.2);
  const spkR = spkL.clone();
  spkR.position.x = 0.34;
  boomGroup.add(bCrate, bBody, spkL, spkR);
  group.add(boomGroup);

  // =========================================================================
  // 9. SUMMIT GOLDEN DUCK (perched proudly on the 14.8m peak of the 1M pile!)
  // =========================================================================
  const duckWorld = new THREE.Vector3(pilePos.x, pilePeakHeight + 0.58, pilePos.z);
  const duckGroup = new THREE.Group();
  duckGroup.position.copy(duckWorld);
  const dBody = new THREE.Mesh(tg(new THREE.SphereGeometry(0.68, 16, 14)), goldDuckMat);
  dBody.scale.set(1.0, 0.82, 1.25);
  const dHead = new THREE.Mesh(tg(new THREE.SphereGeometry(0.42, 16, 14)), goldDuckMat);
  dHead.position.set(0, 0.64, 0.45);
  const dBeak = new THREE.Mesh(
    tg(new THREE.ConeGeometry(0.2, 0.42, 10)),
    tm(new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.35 })),
  );
  dBeak.rotation.x = Math.PI / 2;
  dBeak.position.set(0, 0.58, 0.94);
  const dHat = new THREE.Mesh(tg(new THREE.SphereGeometry(0.32, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55)), hazardMat);
  dHat.position.set(0, 0.94, 0.44);
  const duckGlowRing = new THREE.Mesh(
    tg(new THREE.TorusGeometry(1.15, 0.06, 10, 28)),
    tm(new THREE.MeshBasicMaterial({ color: 0xfef08a })),
  );
  duckGlowRing.rotation.x = Math.PI / 2;
  duckGlowRing.position.y = -0.35;
  duckGroup.add(dBody, dHead, dBeak, dHat, duckGlowRing);
  group.add(duckGroup);

  let anim = 0;
  let shredFlash = 0;
  let leverPull = 0;
  let bellSwing = 0;
  let airdropReady = true;
  let jukeboxOn = false;

  const hoopRimWorld = new THREE.Vector3(hoopPos.x + 0.15, 3.65, hoopPos.z);

  return {
    group,
    colliders,
    stations: {
      shredder: { kind: 'shredder', pos: shredPos, interactRadius: 3.4 },
      hoop: { kind: 'hoop', pos: new THREE.Vector3(hoopPos.x - 4.2, 0, hoopPos.z), interactRadius: 5.5 },
      airdrop: { kind: 'airdrop', pos: airPos, interactRadius: 3.2 },
      vending: { kind: 'vending', pos: vendPos, interactRadius: 3.4 },
      bell: { kind: 'bell', pos: bellPos, interactRadius: 3.0 },
      duck: { kind: 'duck', pos: duckWorld, interactRadius: 3.6 },
      kiosk: { kind: 'kiosk', pos: kioskPos, interactRadius: 3.2 },
      boombox: { kind: 'boombox', pos: boomPos, interactRadius: 2.8 },
      bounce_pad: { kind: 'bounce_pad', pos: padPos, interactRadius: 2.5 },
    },
    hoopRimWorld,
    shredderSlotWorld: new THREE.Vector3(shredPos.x, 2.7, shredPos.z),
    bouncePadWorld: padPos,
    bouncePadRadius: 2.3,
    duckWorld,
    triggerShredFlash: () => {
      shredFlash = 1.0;
    },
    triggerAirdropLever: () => {
      leverPull = 1.0;
    },
    triggerBellRing: () => {
      bellSwing = 1.0;
    },
    triggerHoopScore: (streak) => {
      drawHoopScore(streak);
    },
    setDuckVisible: (visible) => {
      duckGroup.visible = visible;
    },
    setJukeboxGlow: (active) => {
      jukeboxOn = active;
    },
    setAirdropReady: (ready) => {
      airdropReady = ready;
    },
    update: (dt) => {
      anim += dt;
      shredFlash = Math.max(0, shredFlash - dt * 2.2);
      leverPull = Math.max(0, leverPull - dt * 1.6);
      bellSwing = Math.max(0, bellSwing - dt * 1.4);

      const bladeSpeed = shredFlash > 0 ? 18 : 2.6;
      bladeA.rotation.x += dt * bladeSpeed;
      bladeB.rotation.x -= dt * bladeSpeed;
      shredLedMat.emissiveIntensity = shredFlash > 0 ? 3.2 : 1.1 + Math.sin(anim * 4) * 0.4;

      leverPivot.rotation.x = -0.35 + Math.sin(leverPull * Math.PI) * 1.15;
      leverKnobMat.color.setHex(airdropReady ? 0xef4444 : 0x64748b);
      leverKnobMat.emissive.setHex(airdropReady ? 0xdc2626 : 0x334155);
      leverKnobMat.emissiveIntensity = airdropReady ? 1.4 + Math.sin(anim * 6) * 0.6 : 0.35;

      bellPivot.rotation.z = Math.sin(anim * 22) * bellSwing * 0.55;
      padTopMat.emissiveIntensity = 0.6 + Math.sin(anim * 5) * 0.25;
      padRing.scale.setScalar(1 + Math.sin(anim * 4) * 0.08);

      const spkPulse = jukeboxOn ? 1.5 + Math.sin(anim * 9) * 0.8 : 0.5 + Math.sin(anim * 4) * 0.2;
      spkMat.emissiveIntensity = spkPulse;
      spkMat.emissive.setHex(jukeboxOn ? 0xec4899 : 0x0ea5e9);

      if (duckGroup.visible) {
        duckGroup.position.y = duckWorld.y + Math.sin(anim * 2.8) * 0.28;
        duckGroup.rotation.y += dt * 1.1;
        duckGlowRing.rotation.z += dt * 1.5;
      }
    },
    dispose: () => {
      for (const t of texs) t.dispose();
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
    },
  };
}
