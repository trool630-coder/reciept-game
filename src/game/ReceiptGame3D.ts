import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { AudioEngine } from './AudioEngine';
import {
  BIG_PILE_POS,
  SCANNER_POS,
  buildBigReceiptPile3D,
  buildBot3D,
  buildFirstPersonHands3D,
  buildMiddleScanner3D,
  buildStoreRoom3D,
  buildTitleHuman3D,
  createReceiptLibrary,
  type BigReceiptPileRig,
  type BotRig,
  type FirstPersonHandsRig,
  type MiddleScannerRig,
  type ReceiptTextures,
  type StoreRoomRig,
  type TitleHumanRig,
} from './ReceiptWorld3D';
import {
  PILE_TOTAL,
  RECEIPT_TIERS,
  STORE_DEPTH,
  STORE_WIDTH,
  TRAY_CAPACITY,
  UPGRADE_DEFS,
  calculateReceiptScanValue,
  computePushImpulse,
  computeStats,
  createDefaultSave,
  formatMoney,
  generateBarcodeDigits,
  getBotCost,
  getBotDef,
  getPileElevationAt,
  getUpgradeCost,
  isLaserInSweetSpot,
  isValidBotOrder,
  pickReceiptTier,
  sanitizeSaveData,
} from './rules';
import type {
  ActiveScanState,
  BotKind,
  BotOrder,
  GamePhase,
  HudSnapshot,
  OwnedBot,
  ReceiptTier,
  SaveData,
  UpgradeId,
} from './types';

const SAVE_KEY = 'receipt_rush_fp_save_v2';
const EYE_HEIGHT = 1.66;
const PLAYER_RADIUS = 0.56;
const PARTICLE_COUNT = 160;

const GRAVITY = 21.0;
const JUMP_VEL = 7.4;
const LOOSE_RECEIPT_COUNT = 220;
const MAX_LOOSE_RECEIPTS = 240;
const PALLET_HALF_W = 13.0;
const PALLET_HALF_D = 12.2;
const PALLET_DECK_Y = 0.08;
const GRAB_REACH_M = 7.0;

type TargetedReceipt =
  | { source: 'loose'; index: number; tier: ReceiptTier; pos: THREE.Vector3; dist: number }
  | { source: 'pile'; tier: ReceiptTier; instanceId: number; pos: THREE.Vector3; dist: number };

interface LooseReceipt {
  id: number;
  tier: ReceiptTier;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  vRotX: number;
  vRotZ: number;
  phase: number;
  mesh: THREE.Mesh;
}

interface PickupArc {
  tier: ReceiptTier;
  stage: 'toRightHand' | 'toLeftStack';
  t: number;
  startPos: THREE.Vector3;
  midPos: THREE.Vector3;
  mesh: THREE.Mesh;
}

interface FlyingReceipt {
  tier: ReceiptTier;
  stage: 'toGlass' | 'acrossLaser' | 'drop';
  t: number;
  startX: number;
  startY: number;
  startZ: number;
  value: number;
  perfect: boolean;
  scannedNumber: number;
  remainingAfter: number;
  mesh: THREE.Mesh;
}

interface LiveBot {
  id: number;
  kind: BotKind;
  name: string;
  order: BotOrder;
  x: number;
  z: number;
  yaw: number;
  vx: number;
  vz: number;
  carried: ReceiptTier[];
  carryCap: number;
  workTimer: number;
  state: 'toPile' | 'loading' | 'toTray' | 'toPlayer' | 'sweeping' | 'scanning' | 'idle';
  stateLabel: string;
  rig: BotRig;
}

interface Particle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  size: number;
  color: THREE.Color;
}

interface SpritePopup {
  sprite: THREE.Sprite;
  velY: number;
  life: number;
  maxLife: number;
}

const _tmpMat4 = new THREE.Matrix4();
const _tmpQuat = new THREE.Quaternion();
const _tmpScale = new THREE.Vector3();
const _handPosA = new THREE.Vector3();
const _handPosB = new THREE.Vector3();

function createIdleScanState(autoScan: boolean): ActiveScanState {
  return {
    active: false,
    source: 'hands',
    tier: 'standard',
    tierName: 'Store Receipt',
    baseValue: 6,
    barcodeDigits: '0482 1991 8401',
    laserPos: 0.5,
    sweetMin: 0.36,
    sweetMax: 0.64,
    lastResult: 'none',
    lastPayout: 0,
    remaining: 0,
    autoScan,
  };
}

export class ReceiptGame3D {
  private readonly container: HTMLElement;
  private readonly onHudUpdate: (hud: HudSnapshot) => void;
  private readonly audio: AudioEngine;
  private readonly resizeObserver: ResizeObserver;
  private readonly isSoftwareGl: boolean;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly envMapTexture: THREE.Texture;

  private readonly receiptLib: ReceiptTextures;
  private readonly storeRoom: StoreRoomRig;
  private readonly bigPile: BigReceiptPileRig;
  private readonly scanner: MiddleScannerRig;
  private readonly fpHands: FirstPersonHandsRig;
  private readonly titleHuman: TitleHumanRig;
  private readonly particleMesh: THREE.InstancedMesh;
  private readonly maxAniso: number;
  private readonly raycaster = new THREE.Raycaster();
  private readonly centerNdc = new THREE.Vector2(0, 0);
  private readonly extraDisposables: Array<{ dispose: () => void }> = [];

  private phase: GamePhase = 'title';
  private save: SaveData;

  // First-person human state (meters)
  private px = 1.8;
  private py = 0;
  private pz = 15.8;
  private pvx = 0;
  private pvy = 0;
  private pvz = 0;
  private onGround = true;
  private yaw = 0.1;
  private pitch = -0.04;
  private walkBobPhase = 0;
  private lastStepSinSign = 1;
  private moundRustleTimer = 0;
  private targetScanAccum = 0;
  private targetedReceipt: TargetedReceipt | null = null;

  // Receipt gameplay state
  private heldReceipts: ReceiptTier[] = [];
  private trayReceipts: ReceiptTier[] = []; // shared drop basket on checkout counter filled by bots!
  private looseRespawnTimer = 0;
  private handsFullNotified = false;
  private lastPickedTier: ReceiptTier | null = null;
  private lastPickedSeq = 0;

  // Interactive real barcode scanning state
  private isScanning = false;
  private autoScan = false;
  private scanSource: 'hands' | 'tray' = 'hands';
  private activeLaserPos = 0.5;
  private activeLaserDir = 1;
  private activeSweetMin = 0.36;
  private activeSweetMax = 0.64;
  private activeBarcodeSeed = 1;
  private activeAutoTimer = 0;
  private lastScanResult: 'none' | 'perfect' | 'good' = 'none';
  private lastScanPayout = 0;
  private scanCombo = 0;
  private scanComboTimer = 0;
  private scanBatchEarned = 0;
  private scanBatchCount = 0;
  private lastScanTotalText = '$0';

  private looseReceipts: LooseReceipt[] = [];
  private pickupArcs: PickupArc[] = [];
  private flyingReceipts: FlyingReceipt[] = [];
  private liveBots: LiveBot[] = [];
  private nextReceiptId = 1;
  private nextBotId = 1;
  private readonly particles: Particle[] = [];
  private readonly popups: SpritePopup[] = [];
  private cashHistory: Array<{ time: number; amount: number }> = [];

  // Input state (iframe-safe drag-to-look + WASD + E interact)
  private readonly keys = new Set<string>();
  private draggingLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  private simTime = 0;
  private autosaveTimer = 0;
  private hudEmitAccum = 0;
  private hudDirty = true;
  private lastTimeMs = 0;
  private frameId = 0;
  private disposed = false;

  constructor(container: HTMLElement, onHudUpdate: (hud: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.audio = new AudioEngine();
    this.save = this.loadSave();
    this.audio.setMuted(this.save.muted);
    this.audio.setMusicMuted(this.save.musicMuted);

    this.isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'receipt-canvas');
    this.container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', (e) => e.preventDefault());

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x1f2a36);
    this.scene.fog = new THREE.Fog(0x24303e, 38, 102);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envMapTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envMapTexture;
    pmrem.dispose();

    const w = Math.max(320, this.container.clientWidth || window.innerWidth);
    const h = Math.max(240, this.container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(66, w / h, 0.08, 140);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);
    this.renderer.setSize(w, h);

    // Rich warm-vs-cool industrial factory lighting rig
    const hemi = new THREE.HemisphereLight(0xc2dcff, 0x4b3f35, 0.92);
    this.scene.add(hemi);

    const keySun = new THREE.DirectionalLight(0xffddb0, 2.25);
    keySun.position.set(22, 32, 22);
    keySun.castShadow = true;
    keySun.shadow.mapSize.set(2048, 2048);
    keySun.shadow.camera.left = -38;
    keySun.shadow.camera.right = 38;
    keySun.shadow.camera.top = 28;
    keySun.shadow.camera.bottom = -28;
    keySun.shadow.camera.near = 4;
    keySun.shadow.camera.far = 96;
    keySun.shadow.bias = -0.0005;
    keySun.shadow.normalBias = 0.025;
    this.scene.add(keySun);

    const rimCool = new THREE.DirectionalLight(0x7cc4ff, 0.95);
    rimCool.position.set(-28, 18, -16);
    this.scene.add(rimCool);

    // Warm high-bay hero light illuminating the colossal 1,000,000 receipt mountain
    const pileLight = new THREE.PointLight(0xffdca3, 85, 42, 1.5);
    pileLight.position.set(BIG_PILE_POS.x + 3.5, 11.8, BIG_PILE_POS.z + 5.5);
    this.scene.add(pileLight);

    // Crisp cool-white bay light over Checkout Lane 1 & riveted metal Helper Bots
    const scanLight = new THREE.PointLight(0xd8f3ff, 58, 30, 1.55);
    scanLight.position.set(SCANNER_POS.x - 1.2, 8.8, SCANNER_POS.z + 3.2);
    this.scene.add(scanLight);

    this.maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    // Build warehouse-scale 1M receipt hall with AAA PBR materials
    this.receiptLib = createReceiptLibrary(this.maxAniso);
    this.storeRoom = buildStoreRoom3D(this.maxAniso);
    this.scene.add(this.storeRoom.group);

    this.bigPile = buildBigReceiptPile3D(this.receiptLib, this.maxAniso);
    this.bigPile.setPileCount(this.save.pileRemaining);
    this.scene.add(this.bigPile.group);

    this.scanner = buildMiddleScanner3D(this.maxAniso);
    this.scene.add(this.scanner.group);

    this.fpHands = buildFirstPersonHands3D(this.receiptLib, this.maxAniso);
    this.fpHands.group.visible = false;
    this.camera.add(this.fpHands.group);

    this.titleHuman = buildTitleHuman3D(this.receiptLib, this.maxAniso);
    this.titleHuman.group.position.set(-0.4, 0, 5.2);
    this.scene.add(this.titleHuman.group);

    const pGeo = new THREE.BoxGeometry(1, 1, 1);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, PARTICLE_COUNT);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;
    this.scene.add(this.particleMesh);
    this.extraDisposables.push(pGeo, pMat);
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      this.particles.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
        size: 0.08,
        color: new THREE.Color(0xf8fafc),
      });
      _tmpMat4.makeScale(0, 0, 0);
      this.particleMesh.setMatrixAt(i, _tmpMat4);
    }

    this.rebuildBotsFromSave();
    this.seedLooseReceipts();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
    this.bindEvents();

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      this.startGame();
    } else {
      this.syncBodyState();
      this.emitHud(true);
    }

    this.updateCamera(1);
    this.lastTimeMs = performance.now();
    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  }

  private loadSave(): SaveData {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return createDefaultSave();
      return sanitizeSaveData(JSON.parse(raw));
    } catch {
      return createDefaultSave();
    }
  }

  private persistSave(): void {
    try {
      this.save.bots = this.liveBots.map((b) => ({ kind: b.kind, order: b.order }));
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.save));
    } catch {
      // ignore quota errors
    }
  }

  private syncBodyState(): void {
    document.body.dataset.state = this.phase;
  }

  // --- Bots Management ---
  private rebuildBotsFromSave(): void {
    for (const b of this.liveBots) {
      this.scene.remove(b.rig.group);
      b.rig.dispose();
    }
    this.liveBots = [];
    this.nextBotId = 1;
    for (const sb of this.save.bots) {
      this.spawnLiveBot(sb.kind, sb.order);
    }
  }

  private spawnLiveBot(kind: BotKind, order: BotOrder): LiveBot {
    const def = getBotDef(kind);
    const id = this.nextBotId++;
    const idx = this.liveBots.filter((b) => b.kind === kind).length;
    const rig = buildBot3D(kind, this.receiptLib, this.maxAniso);
    const startX = SCANNER_POS.x - 4.2 - idx * 1.1;
    const startZ = SCANNER_POS.z + (kind === 'scanner' ? 2.8 : 3.6 + idx * 0.9);
    rig.group.position.set(startX, 0, startZ);
    this.scene.add(rig.group);

    const bot: LiveBot = {
      id,
      kind,
      name: `${def.name} #${idx + 1}`,
      order: isValidBotOrder(kind, order) ? order : def.defaultOrder,
      x: startX,
      z: startZ,
      yaw: 0,
      vx: 0,
      vz: 0,
      carried: [],
      carryCap: kind === 'runner' ? 12 : kind === 'picker' ? 6 : 1,
      workTimer: 0,
      state: 'idle',
      stateLabel: 'Ready',
      rig,
    };
    this.liveBots.push(bot);
    return bot;
  }

  public buyBot(kind: BotKind): boolean {
    this.audio.unlock();
    const owned = this.liveBots.filter((b) => b.kind === kind).length;
    const cost = getBotCost(kind, owned);
    if (this.save.cash < cost) return false;
    this.save.cash -= cost;
    const def = getBotDef(kind);
    const bot = this.spawnLiveBot(kind, def.defaultOrder);
    this.audio.playUpgrade();
    this.spawnBurst3D(bot.x, 1.1, bot.z, def.bodyHex, 14, 3.2);
    this.spawnPopup3D(bot.x, 2.0, bot.z, `${bot.name} READY!`, def.accent);
    this.persistSave();
    this.hudDirty = true;
    this.emitHud(true);
    return true;
  }

  public setBotOrder(botId: number, order: BotOrder): boolean {
    const bot = this.liveBots.find((b) => b.id === botId);
    if (!bot || !isValidBotOrder(bot.kind, order)) return false;
    this.audio.unlock();
    bot.order = order;
    bot.state = 'idle';
    bot.workTimer = 0;
    this.audio.playBotClick();
    this.persistSave();
    this.hudDirty = true;
    this.emitHud(true);
    return true;
  }

  // --- Public UI Actions ---
  public startGame(): void {
    this.audio.unlock();
    this.heldReceipts = [];
    this.handsFullNotified = false;
    this.isScanning = false;
    this.scanCombo = 0;
    this.scanComboTimer = 0;
    this.scanBatchEarned = 0;
    this.scanBatchCount = 0;
    this.lastScanResult = 'none';
    this.targetedReceipt = null;
    this.clearPickupArcs();
    this.clearFlyingReceipts();
    this.bigPile.setPileCount(this.save.pileRemaining);
    this.seedLooseReceipts();

    this.px = 1.8;
    this.py = 0;
    this.pz = 15.8;
    this.pvx = 0;
    this.pvy = 0;
    this.pvz = 0;
    this.onGround = true;
    this.yaw = 0.1;
    this.pitch = -0.04;

    this.phase = 'playing';
    this.fpHands.group.visible = true;
    this.titleHuman.group.visible = false;
    this.keys.clear();
    this.draggingLook = false;
    this.syncBodyState();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    this.updateCamera(1);
    this.emitHud(true);
  }

  public pauseGame(): void {
    if (this.phase !== 'playing') return;
    this.phase = 'paused';
    this.keys.clear();
    this.draggingLook = false;
    this.syncBodyState();
    this.emitHud(true);
  }

  public resumeGame(): void {
    if (this.phase !== 'paused') return;
    this.phase = 'playing';
    this.keys.clear();
    this.syncBodyState();
    this.emitHud(true);
  }

  public returnToTitle(): void {
    this.phase = 'title';
    this.isScanning = false;
    this.fpHands.group.visible = false;
    this.titleHuman.group.visible = true;
    this.keys.clear();
    this.draggingLook = false;
    this.syncBodyState();
    this.emitHud(true);
  }

  public toggleMute(): void {
    this.audio.unlock();
    const muted = this.audio.toggleMute();
    this.save.muted = muted;
    this.persistSave();
    this.emitHud(true);
  }

  public toggleMusic(): void {
    this.audio.unlock();
    const musicMuted = this.audio.toggleMusic();
    this.save.musicMuted = musicMuted;
    this.persistSave();
    this.emitHud(true);
  }

  public toggleAutoScan(): void {
    this.audio.unlock();
    this.autoScan = !this.autoScan;
    this.audio.playBotClick();
    this.hudDirty = true;
    this.emitHud(true);
  }

  public buyUpgrade(id: UpgradeId): boolean {
    this.audio.unlock();
    const lvl = this.save.upgrades[id] ?? 0;
    const cost = getUpgradeCost(id, lvl);
    if (this.save.cash < cost) return false;
    this.save.cash -= cost;
    this.save.upgrades[id] = lvl + 1;
    this.audio.playUpgrade();
    const def = UPGRADE_DEFS.find((u) => u.id === id);
    if (def) {
      this.spawnPopup3D(this.px, 2.35, this.pz - 2.2, `${def.name} Lv.${lvl + 1}!`, def.accent);
    }
    this.persistSave();
    this.hudDirty = true;
    this.emitHud(true);
    return true;
  }

  public resetSave(): void {
    this.save = createDefaultSave();
    this.heldReceipts = [];
    this.trayReceipts = [];
    this.rebuildBotsFromSave();
    this.clearPickupArcs();
    this.clearFlyingReceipts();
    this.isScanning = false;
    this.scanCombo = 0;
    this.targetedReceipt = null;
    this.bigPile.restoreAllInstances();
    this.bigPile.setPileCount(this.save.pileRemaining);
    this.seedLooseReceipts();
    this.px = 1.8;
    this.py = 0;
    this.pz = 15.8;
    this.pvx = 0;
    this.pvy = 0;
    this.pvz = 0;
    this.onGround = true;
    this.yaw = 0.1;
    this.pitch = -0.04;
    this.persistSave();
    this.phase = 'playing';
    this.fpHands.group.visible = true;
    this.titleHuman.group.visible = false;
    this.syncBodyState();
    this.emitHud(true);
  }

  public triggerPrimaryAction(): boolean {
    if (this.phase !== 'playing') return false;
    this.audio.unlock();
    if (this.isAtScannerBay()) {
      return this.triggerScanOrFire();
    }
    if (this.canGrabManual()) {
      return this.triggerGrabFromPile();
    }
    return false;
  }

  private findNearestLooseReceipt(maxDist = 3.8): number {
    let bestIdx = -1;
    let bestD = maxDist;
    const eyeY = this.py + 1.0;
    for (let i = 0; i < this.looseReceipts.length; i++) {
      const lr = this.looseReceipts[i];
      const d = Math.hypot(lr.x - this.px, (lr.y - eyeY) * 0.55, lr.z - this.pz);
      if (d < bestD) {
        bestD = d;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  /**
   * Raycasts strictly from the center crosshair against every loose receipt AND every
   * individual 3D curled slip on the 1,000,000 mountain so you take EXACTLY the one you look at!
   */
  private findCrosshairReceipt(): TargetedReceipt | null {
    this.raycaster.setFromCamera(this.centerNdc, this.camera);
    this.raycaster.far = GRAB_REACH_M;

    let best: TargetedReceipt | null = null;
    const looseMeshes = this.looseReceipts.map((r) => r.mesh);
    if (looseMeshes.length > 0) {
      const hits = this.raycaster.intersectObjects(looseMeshes, false);
      if (hits.length > 0) {
        const hit = hits[0];
        const idx = this.looseReceipts.findIndex((r) => r.mesh === hit.object);
        if (idx !== -1) {
          const lr = this.looseReceipts[idx];
          best = {
            source: 'loose',
            index: idx,
            tier: lr.tier,
            pos: new THREE.Vector3(lr.x, Math.max(0.14, lr.y), lr.z),
            dist: hit.distance,
          };
        }
      }
    }

    const pileMeshes = Object.values(this.bigPile.tierMeshes);
    const pileHits = this.raycaster.intersectObjects(pileMeshes, false);
    if (pileHits.length > 0) {
      const hit = pileHits[0];
      if (hit.instanceId !== undefined && (!best || hit.distance < best.dist)) {
        const tier = this.bigPile.instanceTiers.get(hit.object as THREE.InstancedMesh);
        if (tier) {
          best = {
            source: 'pile',
            tier,
            instanceId: hit.instanceId,
            pos: hit.point.clone(),
            dist: hit.distance,
          };
        }
      }
    }

    return best;
  }

  private canGrabManual(): boolean {
    return this.targetedReceipt !== null || this.isNearBigPile() || this.findNearestLooseReceipt(3.8) !== -1;
  }

  public triggerGrabFromPile(): boolean {
    if (this.phase !== 'playing') return false;
    const stats = computeStats(this.save.upgrades);
    const pendingInFlight = this.pickupArcs.length;
    if (this.heldReceipts.length + pendingInFlight >= stats.carryCapacity) {
      if (!this.handsFullNotified) {
        this.handsFullNotified = true;
        this.audio.playBagFull();
        this.spawnPopup3D(this.px, this.py + 2.15, this.pz - 1.2, 'HANDS FULL!', '#fde047');
      }
      return false;
    }

    // Re-evaluate fresh raycast right at click/E press so the EXACT receipt under your crosshair is taken!
    const exact = this.findCrosshairReceipt();

    if (exact && exact.source === 'loose') {
      const lr = this.looseReceipts[exact.index];
      if (lr) {
        this.scene.remove(lr.mesh);
        this.looseReceipts.splice(exact.index, 1);
        if (this.save.pileRemaining > 0) {
          this.save.pileRemaining--;
          this.bigPile.setPileCount(this.save.pileRemaining);
        }
        this.launchPickupArc(lr.tier, lr.x, Math.max(0.14, lr.y), lr.z);
        this.targetedReceipt = null;
        this.fpHands.triggerGrab();
        this.hudDirty = true;
        this.emitHud(true);
        return true;
      }
    }

    if (exact && exact.source === 'pile') {
      if (this.bigPile.takeInstance(exact.tier, exact.instanceId)) {
        if (this.save.pileRemaining > 0) {
          this.save.pileRemaining--;
          this.bigPile.setPileCount(this.save.pileRemaining);
        }
        this.launchPickupArc(exact.tier, exact.pos.x, exact.pos.y, exact.pos.z);
        this.targetedReceipt = null;
        this.fpHands.triggerGrab();
        this.hudDirty = true;
        this.emitHud(true);
        return true;
      }
    }

    // Fallback when looking slightly off a slip while standing beside loose receipts: take nearest exact loose receipt!
    const nearIdx = this.findNearestLooseReceipt(3.8);
    if (nearIdx !== -1) {
      const lr = this.looseReceipts[nearIdx];
      this.scene.remove(lr.mesh);
      this.looseReceipts.splice(nearIdx, 1);
      if (this.save.pileRemaining > 0) {
        this.save.pileRemaining--;
        this.bigPile.setPileCount(this.save.pileRemaining);
      }
      this.launchPickupArc(lr.tier, lr.x, Math.max(0.14, lr.y), lr.z);
      this.targetedReceipt = null;
      this.fpHands.triggerGrab();
      this.hudDirty = true;
      this.emitHud(true);
      return true;
    }

    // Fallback right against the 1M mountain surface (still takes 1 exact receipt!)
    if (this.isNearBigPile() && this.save.pileRemaining > 0) {
      this.save.pileRemaining--;
      this.bigPile.setPileCount(this.save.pileRemaining);
      const tier = pickReceiptTier();
      const fwdX = -Math.sin(this.yaw);
      const fwdZ = -Math.cos(this.yaw);
      const sx = THREE.MathUtils.clamp(this.px + fwdX * 1.6, BIG_PILE_POS.x - this.bigPile.moundRadius + 0.4, BIG_PILE_POS.x + this.bigPile.moundRadius - 0.4);
      const sz = THREE.MathUtils.clamp(this.pz + fwdZ * 1.6, BIG_PILE_POS.z - this.bigPile.moundRadius + 0.4, BIG_PILE_POS.z + this.bigPile.moundRadius - 0.4);
      const sy = this.getGroundY(sx, sz) + 0.22;
      this.launchPickupArc(tier, sx, sy, sz);
      this.fpHands.triggerGrab();
      this.hudDirty = true;
      this.emitHud(true);
      return true;
    }

    return false;
  }

  public triggerScanOrFire(): boolean {
    if (this.phase !== 'playing' || !this.isAtScannerBay()) return false;
    if (!this.isScanning) {
      const hasHands = this.heldReceipts.length > 0;
      const hasTray = this.trayReceipts.length > 0;
      if (!hasHands && !hasTray) return false;
      this.scanSource = hasHands ? 'hands' : 'tray';
      this.isScanning = true;
      this.scanBatchEarned = 0;
      this.scanBatchCount = 0;
      this.lastScanResult = 'none';
      this.prepareNextBarcodeScan();
      this.audio.playPaperRustle();
      this.hudDirty = true;
      this.emitHud(true);
      return true;
    }

    // Already actively scanning! Fire the optical laser right now!
    return this.fireCurrentLaserScan(false);
  }

  private prepareNextBarcodeScan(): void {
    this.activeBarcodeSeed++;
    this.activeLaserPos = 0.08;
    this.activeLaserDir = 1;
    // Slight random placement of the sweet zone along the barcode for tactile feel
    const center = 0.34 + Math.random() * 0.32;
    this.activeSweetMin = Math.max(0.14, center - 0.14);
    this.activeSweetMax = Math.min(0.86, center + 0.14);
    this.activeAutoTimer = 0;
  }

  private fireCurrentLaserScan(fromAuto: boolean): boolean {
    if (!this.isScanning) return false;
    const activeArr = this.scanSource === 'hands' ? this.heldReceipts : this.trayReceipts;
    if (activeArr.length === 0) {
      const fallbackArr = this.heldReceipts.length > 0 ? this.heldReceipts : this.trayReceipts;
      if (fallbackArr.length === 0) {
        this.isScanning = false;
        this.hudDirty = true;
        return false;
      }
      this.scanSource = this.heldReceipts.length > 0 ? 'hands' : 'tray';
    }
    const list = this.scanSource === 'hands' ? this.heldReceipts : this.trayReceipts;
    const tier = list.pop()!;
    this.handsFullNotified = false;
    this.scanCombo++;
    this.scanComboTimer = 4.6;
    this.scanBatchCount++;

    const perfect = !fromAuto && isLaserInSweetSpot(this.activeLaserPos, this.activeSweetMin, this.activeSweetMax);
    const stats = computeStats(this.save.upgrades);
    const value = calculateReceiptScanValue(tier, stats.valueMultiplier, this.scanCombo, perfect);
    this.lastScanResult = perfect ? 'perfect' : 'good';
    this.lastScanPayout = value;

    this.fpHands.triggerScanSwipe();
    const mesh = this.receiptLib.createMesh(tier, this.scanBatchCount % 3);
    const startX = this.px;
    const startY = 1.24;
    const startZ = this.pz - 0.36;
    mesh.position.set(startX, startY, startZ);
    mesh.scale.setScalar(0.85);
    this.scene.add(mesh);

    this.flyingReceipts.push({
      tier,
      stage: 'toGlass',
      t: 0,
      startX,
      startY,
      startZ,
      value,
      perfect,
      scannedNumber: this.scanBatchCount,
      remainingAfter: this.heldReceipts.length + this.trayReceipts.length,
      mesh,
    });

    if (this.heldReceipts.length === 0 && this.trayReceipts.length === 0) {
      this.isScanning = false;
    } else if (list.length === 0) {
      this.scanSource = this.heldReceipts.length > 0 ? 'hands' : 'tray';
      this.prepareNextBarcodeScan();
    } else {
      this.prepareNextBarcodeScan();
    }

    this.hudDirty = true;
    this.emitHud(true);
    return true;
  }

  private isAtScannerBay(): boolean {
    const b = this.scanner.scanBayBounds;
    return this.px >= b.minX - 0.55 && this.px <= b.maxX + 0.55 && this.pz >= b.minZ - 0.35 && this.pz <= b.maxZ + 1.05;
  }

  private getGroundY(x: number, z: number): number {
    const moundElev = getPileElevationAt(
      x,
      z,
      BIG_PILE_POS.x,
      BIG_PILE_POS.z,
      this.bigPile.moundRadius,
      this.bigPile.moundPeakHeight,
    );
    if (moundElev > 0) {
      return PALLET_DECK_Y + moundElev;
    }
    if (
      Math.abs(x - BIG_PILE_POS.x) <= PALLET_HALF_W &&
      Math.abs(z - BIG_PILE_POS.z) <= PALLET_HALF_D
    ) {
      return PALLET_DECK_Y;
    }
    return 0;
  }

  private isNearBigPile(): boolean {
    const halfW = PALLET_HALF_W + 2.4;
    const halfD = PALLET_HALF_D + 2.4;
    return (
      Math.abs(this.px - BIG_PILE_POS.x) <= halfW &&
      Math.abs(this.pz - BIG_PILE_POS.z) <= halfD
    );
  }

  private getHeldValue(): number {
    const stats = computeStats(this.save.upgrades);
    let sum = 0;
    for (let i = 0; i < this.heldReceipts.length; i++) {
      sum += calculateReceiptScanValue(this.heldReceipts[i], stats.valueMultiplier, this.scanCombo + i + 1);
    }
    return sum;
  }

  private seedLooseReceipts(): void {
    for (const lr of this.looseReceipts) this.scene.remove(lr.mesh);
    this.looseReceipts = [];
    for (let i = 0; i < LOOSE_RECEIPT_COUNT; i++) {
      this.spawnLooseReceipt(i);
    }
  }

  private spawnLooseReceipt(idx?: number): void {
    if (this.looseReceipts.length >= MAX_LOOSE_RECEIPTS) return;
    const i = idx ?? this.nextReceiptId;
    const ang = (i * 2.39996 + Math.random() * 0.4) % (Math.PI * 2);
    // Spill across both the lower/mid mountain slope AND a wide Too Many Lemons floor sea around the pallet!
    const onSkirt = i % 3 === 0;
    const dist = onSkirt ? 6.5 + Math.random() * 6.5 : 11.8 + Math.random() * 8.2;
    let rx = BIG_PILE_POS.x + Math.cos(ang) * dist;
    let rz = BIG_PILE_POS.z + Math.sin(ang) * dist;
    rx = THREE.MathUtils.clamp(rx, -STORE_WIDTH / 2 + 1.4, SCANNER_POS.x - 4.2);
    rz = THREE.MathUtils.clamp(rz, -STORE_DEPTH / 2 + 1.4, STORE_DEPTH / 2 - 1.4);
    const ry = this.getGroundY(rx, rz) + 0.09 + Math.random() * 0.08;
    const tier = pickReceiptTier();
    const mesh = this.receiptLib.createMesh(tier, i % 3);
    const rotY = Math.random() * Math.PI * 2;
    const rotX = (Math.random() - 0.5) * 0.28;
    const rotZ = (Math.random() - 0.5) * 0.28;
    mesh.position.set(rx, ry, rz);
    mesh.rotation.set(rotX, rotY, rotZ);
    this.scene.add(mesh);
    this.looseReceipts.push({
      id: this.nextReceiptId++,
      tier,
      x: rx,
      y: ry,
      z: rz,
      vx: 0,
      vy: 0,
      vz: 0,
      rotX,
      rotY,
      rotZ,
      vRotX: 0,
      vRotZ: 0,
      phase: Math.random() * Math.PI * 2,
      mesh,
    });
  }

  private clearPickupArcs(): void {
    for (const a of this.pickupArcs) this.scene.remove(a.mesh);
    this.pickupArcs = [];
  }

  private clearFlyingReceipts(): void {
    for (const f of this.flyingReceipts) this.scene.remove(f.mesh);
    this.flyingReceipts = [];
  }

  /**
   * Launches a real 3D curled receipt from the pile / floor -> reaching right hand -> left stack!
   */
  private launchPickupArc(tier: ReceiptTier, sx: number, sy: number, sz: number): void {
    const mesh = this.receiptLib.createMesh(tier, this.nextReceiptId++ % 3);
    mesh.position.set(sx, sy, sz);
    mesh.scale.setScalar(0.75);
    this.scene.add(mesh);
    this.audio.playPaperRustle();
    const pCol =
      tier === 'vip_gold' ? 0xfacc15 : tier === 'hardware' ? 0xf59e0b : tier === 'grocery' ? 0x38bdf8 : 0xf8fafc;
    this.spawnBurst3D(sx, sy, sz, pCol, tier === 'vip_gold' ? 12 : 4, 2.4);

    this.pickupArcs.push({
      tier,
      stage: 'toRightHand',
      t: 0,
      startPos: new THREE.Vector3(sx, sy, sz),
      midPos: new THREE.Vector3(),
      mesh,
    });
    this.fpHands.triggerGrab();
  }

  private finalizeReceiptInHand(tier: ReceiptTier): void {
    const stats = computeStats(this.save.upgrades);
    if (this.heldReceipts.length >= stats.carryCapacity) return;
    this.heldReceipts.push(tier);
    this.lastPickedTier = tier;
    this.lastPickedSeq++;
    this.fpHands.triggerTuck();
    if (tier === 'vip_gold') {
      this.spawnPopup3D(this.px, this.py + 2.05, this.pz - 2.3, '★ VIP GOLD!', '#fde047');
    }
    this.hudDirty = true;
  }

  private awardCash(amount: number): void {
    this.save.cash += amount;
    this.save.lifetimeCash += amount;
    this.cashHistory.push({ time: this.simTime, amount });
    this.hudDirty = true;
  }

  // --- Events ---
  private readonly onKeyDown = (e: KeyboardEvent) => {
    const code = e.code;
    if (this.phase === 'title') {
      if (code === 'Enter' || code === 'Space') {
        e.preventDefault();
        this.startGame();
      }
      return;
    }
    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }
    if (code === 'Escape' || code === 'KeyP') {
      if (this.phase === 'playing') this.pauseGame();
      else if (this.phase === 'paused') this.resumeGame();
      return;
    }
    if (this.phase !== 'playing') return;
    if (code === 'KeyE') {
      e.preventDefault();
      this.triggerPrimaryAction();
      return;
    }
    if (code === 'Space') {
      e.preventDefault();
      if (this.isScanning) {
        this.fireCurrentLaserScan(false);
      } else if (this.onGround) {
        this.pvy = JUMP_VEL;
        this.onGround = false;
      }
      return;
    }
    if (code === 'ArrowUp' || code === 'ArrowDown' || code === 'ArrowLeft' || code === 'ArrowRight') {
      e.preventDefault();
    }
    this.keys.add(code);
  };

  private readonly onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private readonly onPointerDown = (e: PointerEvent) => {
    if (this.phase !== 'playing') return;
    this.audio.unlock();
    this.draggingLook = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private readonly onPointerMove = (e: PointerEvent) => {
    if (!this.draggingLook || this.phase !== 'playing') return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.yaw -= dx * 0.0048;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.0042, -0.58, 0.45);
  };

  private readonly onPointerUp = () => {
    this.draggingLook = false;
  };

  private readonly onContextMenu = (e: MouseEvent) => e.preventDefault();

  private readonly onBlur = () => {
    this.keys.clear();
    this.draggingLook = false;
  };

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
  }

  private handleResize(): void {
    const w = Math.max(320, this.container.clientWidth || window.innerWidth);
    const h = Math.max(240, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  }

  // --- Collisions ---
  private isWalkable(x: number, z: number): boolean {
    const halfW = STORE_WIDTH / 2 - 1.0;
    const halfD = STORE_DEPTH / 2 - 1.0;
    if (x < -halfW || x > halfW || z < -halfD || z > halfD) return false;

    const sc = this.scanner.collider;
    if (
      x > sc.minX - PLAYER_RADIUS &&
      x < sc.maxX + PLAYER_RADIUS &&
      z > sc.minZ - PLAYER_RADIUS &&
      z < sc.maxZ + PLAYER_RADIUS
    ) {
      return false;
    }

    if (this.bigPile.coreRadius > 0 && Math.hypot(x - BIG_PILE_POS.x, z - BIG_PILE_POS.z) < this.bigPile.coreRadius + 0.55) {
      return false;
    }
    return true;
  }

  // --- Simulation Loop ---
  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 6);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(this.tick, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 6);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private readonly tick = () => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.08, Math.max(0.001, (now - this.lastTimeMs) / 1000));
    this.lastTimeMs = now;
    this.step(dt);
    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  };

  private step(dt: number): void {
    this.simTime += dt;
    if (this.phase === 'paused') return;

    const stats = computeStats(this.save.upgrades);

    const cutoff = this.simTime - 4.0;
    while (this.cashHistory.length > 0 && this.cashHistory[0].time < cutoff) {
      this.cashHistory.shift();
    }
    if (this.scanComboTimer > 0) {
      this.scanComboTimer -= dt;
      if (this.scanComboTimer <= 0) this.scanCombo = 0;
    }

    if (this.phase === 'title') {
      this.titleHuman.update(dt);
    } else {
      this.stepFirstPersonMovement(dt, stats.walkSpeed);
      this.stepReceiptPickup(dt, stats);
      this.stepPickupArcs(dt);
      this.stepActiveScanning(dt, stats);
      this.stepBots(dt, stats);
      this.targetScanAccum += dt;
      if (this.targetScanAccum >= 0.08 && !this.isScanning) {
        this.targetScanAccum = 0;
        const prev = this.targetedReceipt;
        const next = this.findCrosshairReceipt();
        this.targetedReceipt = next;
        if (prev?.tier !== next?.tier || (prev === null) !== (next === null)) {
          this.hudDirty = true;
        }
      }
    }

    this.looseRespawnTimer += dt;
    if (this.looseRespawnTimer >= 1.2 && this.looseReceipts.length < LOOSE_RECEIPT_COUNT) {
      this.looseRespawnTimer = 0;
      this.spawnLooseReceipt();
    }

    // Subtle visual fullness tied directly to remaining 1,000,000 pile count
    this.bigPile.setFillRatio(0.92 + (this.save.pileRemaining / PILE_TOTAL) * 0.08);
    this.bigPile.update(dt);

    const topTrayTier = this.trayReceipts.length > 0 ? this.trayReceipts[this.trayReceipts.length - 1] : 'standard';
    this.scanner.setTrayCount(this.trayReceipts.length, TRAY_CAPACITY, topTrayTier);

    const atScannerWithReceipts =
      this.phase === 'playing' &&
      this.isAtScannerBay() &&
      (this.heldReceipts.length > 0 || this.trayReceipts.length > 0);
    const screenTotal = this.isScanning
      ? formatMoney(this.scanBatchEarned)
      : this.heldReceipts.length > 0
        ? formatMoney(this.getHeldValue())
        : this.lastScanTotalText;
    this.scanner.update(
      dt,
      atScannerWithReceipts,
      this.isScanning,
      this.heldReceipts.length + this.trayReceipts.length,
      screenTotal,
      this.isScanning ? this.activeLaserPos : null,
    );

    const moveSpeed01 = THREE.MathUtils.clamp(
      Math.hypot(this.pvx, this.pvz) / Math.max(0.1, stats.walkSpeed),
      0,
      1,
    );
    const currentScanTier = this.getActiveScanTier();
    this.fpHands.setScanHover(this.isScanning, currentScanTier, this.activeLaserPos);
    this.fpHands.update(dt, moveSpeed01, this.heldReceipts, stats.carryCapacity);

    this.stepFlyingReceipts(dt);
    this.stepParticlesAndPopups(dt);
    this.updateCamera(dt);

    if (this.phase === 'playing') {
      this.autosaveTimer += dt;
      if (this.autosaveTimer >= 5) {
        this.autosaveTimer = 0;
        this.persistSave();
      }
    }

    this.hudEmitAccum += dt;
    if (this.hudDirty || this.hudEmitAccum >= 0.08) {
      this.emitHud(false);
    }
  }

  private getActiveScanTier(): ReceiptTier {
    if (this.scanSource === 'hands' && this.heldReceipts.length > 0) {
      return this.heldReceipts[this.heldReceipts.length - 1];
    }
    if (this.trayReceipts.length > 0) {
      return this.trayReceipts[this.trayReceipts.length - 1];
    }
    return 'standard';
  }

  private stepFirstPersonMovement(dt: number, walkSpeed: number): void {
    if (this.keys.has('KeyQ')) this.yaw += dt * 1.9;
    if (this.keys.has('KeyC')) this.yaw -= dt * 1.9;

    const inRight =
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
    const inFwd =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);

    const cos = Math.cos(this.yaw);
    const sin = Math.sin(this.yaw);
    let vx = inRight * cos - inFwd * sin;
    let vz = -inRight * sin - inFwd * cos;
    const len = Math.hypot(vx, vz);
    if (len > 0.01) {
      vx = (vx / len) * walkSpeed;
      vz = (vz / len) * walkSpeed;
    }

    const accel = 14;
    this.pvx += (vx - this.pvx) * (1 - Math.exp(-accel * dt));
    this.pvz += (vz - this.pvz) * (1 - Math.exp(-accel * dt));

    const nx = this.px + this.pvx * dt;
    const nz = this.pz + this.pvz * dt;
    if (this.isWalkable(nx, this.pz)) this.px = nx;
    if (this.isWalkable(this.px, nz)) this.pz = nz;

    const spd = Math.hypot(this.pvx, this.pvz);
    if (spd > 0.25 && this.onGround) {
      this.walkBobPhase += dt * (4 + spd * 1.15);
      const s = Math.sin(this.walkBobPhase) >= 0 ? 1 : -1;
      if (s !== this.lastStepSinSign) {
        this.lastStepSinSign = s;
        const onPile = this.getGroundY(this.px, this.pz) > PALLET_DECK_Y + 0.15;
        this.audio.playFootstep(onPile);
      }
    }

    // Vertical climbing & jumping physics over the colossal receipt mountain!
    const groundY = this.getGroundY(this.px, this.pz);
    if (!this.onGround || this.py > groundY + 0.02) {
      this.pvy -= GRAVITY * dt;
      this.py += this.pvy * dt;
      if (this.py <= groundY) {
        this.py = groundY;
        this.pvy = 0;
        this.onGround = true;
      }
    } else {
      // Smoothly follow both uphill and downhill mound contours while walking!
      this.py = groundY;
      this.pvy = 0;
      this.onGround = true;
    }

    // Subtle tactile paper rustle + fluttering bursts when wading across the mountain!
    if (groundY > PALLET_DECK_Y + 0.25 && spd > 1.2) {
      this.moundRustleTimer += dt;
      if (this.moundRustleTimer >= 0.34) {
        this.moundRustleTimer = 0;
        this.spawnBurst3D(this.px, this.py + 0.18, this.pz, 0xf8fafc, 3, 2.2);
      }
    }
  }

  private stepReceiptPickup(dt: number, _stats: ReturnType<typeof computeStats>): void {
    // NO AUTO-PICKUP! Players physically push/scatter receipts by walking into them,
    // and press [E] whenever they want to grab slips into their hands.
    const halfW = STORE_WIDTH / 2 - 0.85;
    const halfD = STORE_DEPTH / 2 - 0.85;
    const sc = this.scanner.collider;

    for (let i = 0; i < this.looseReceipts.length; i++) {
      const lr = this.looseReceipts[i];
      lr.phase += dt * 1.8;

      // Apply push impulse when player body passes near the receipt
      const verticalOverlap = Math.abs(this.py - lr.y) < 1.85;
      if (verticalOverlap) {
        const push = computePushImpulse(this.px, this.pz, this.pvx, this.pvz, lr.x, lr.z, 1.35);
        if (push) {
          lr.vx += push.ix * Math.min(1, dt * 10);
          lr.vz += push.iz * Math.min(1, dt * 10);
          lr.vy = Math.max(lr.vy, push.iy * 0.85);
          lr.vRotX += (push.iz * 1.9 + (Math.random() - 0.5) * 1.4) * dt * 6;
          lr.vRotZ -= (push.ix * 1.9 + (Math.random() - 0.5) * 1.4) * dt * 6;
          if (Math.hypot(this.pvx, this.pvz) > 0.6) {
            this.audio.playPushRustle();
          }
        }
      }

      // Gravity + gentle slope slide when airborne or sliding across the colossal mound
      const supportY = this.getGroundY(lr.x, lr.z) + 0.08;
      if (lr.y > supportY + 0.01 || lr.vy > 0) {
        lr.vy -= 14.5 * dt;
        lr.y += lr.vy * dt;
        if (lr.y <= supportY) {
          lr.y = supportY;
          if (lr.vy < -1.4) {
            lr.vy = -lr.vy * 0.24;
          } else {
            lr.vy = 0;
          }
          lr.vx *= 0.82;
          lr.vz *= 0.82;
          lr.vRotX *= 0.55;
          lr.vRotZ *= 0.55;
        }
      } else {
        lr.y = supportY;
        // Let pushed receipts gently settle down steep slopes of the mountain
        const dxM = lr.x - BIG_PILE_POS.x;
        const dzM = lr.z - BIG_PILE_POS.z;
        const rM = Math.hypot(dxM, dzM);
        if (supportY > PALLET_DECK_Y + 0.15 && rM > 0.35 && Math.hypot(lr.vx, lr.vz) > 0.35) {
          lr.vx += (dxM / rM) * 3.8 * dt;
          lr.vz += (dzM / rM) * 3.8 * dt;
        }
      }

      lr.x += lr.vx * dt;
      lr.z += lr.vz * dt;
      lr.vx *= Math.pow(0.86, dt * 60);
      lr.vz *= Math.pow(0.86, dt * 60);

      // Keep inside store walls
      if (lr.x < -halfW) {
        lr.x = -halfW;
        lr.vx = Math.abs(lr.vx) * 0.45;
      } else if (lr.x > halfW) {
        lr.x = halfW;
        lr.vx = -Math.abs(lr.vx) * 0.45;
      }
      if (lr.z < -halfD) {
        lr.z = -halfD;
        lr.vz = Math.abs(lr.vz) * 0.45;
      } else if (lr.z > halfD) {
        lr.z = halfD;
        lr.vz = -Math.abs(lr.vz) * 0.45;
      }

      // Bounce lightly off checkout scanner counter
      if (
        lr.x > sc.minX - 0.28 &&
        lr.x < sc.maxX + 0.28 &&
        lr.z > sc.minZ - 0.28 &&
        lr.z < sc.maxZ + 0.28
      ) {
        lr.x = sc.minX - 0.3;
        lr.vx = -Math.abs(lr.vx) * 0.5 - 0.6;
      }

      // Tumble orientation when pushed/airborne, settle smoothly flat against floor
      const airborne = lr.y > supportY + 0.05;
      if (airborne) {
        lr.rotX += lr.vRotX * dt;
        lr.rotZ += lr.vRotZ * dt;
      } else {
        lr.rotX *= Math.pow(0.82, dt * 60);
        lr.rotZ *= Math.pow(0.82, dt * 60);
      }
      lr.vRotX *= Math.pow(0.88, dt * 60);
      lr.vRotZ *= Math.pow(0.88, dt * 60);

      lr.mesh.position.set(lr.x, lr.y + (airborne ? 0 : Math.sin(lr.phase) * 0.008), lr.z);
      lr.mesh.rotation.set(lr.rotX, lr.rotY, lr.rotZ);
    }
  }

  private stepPickupArcs(dt: number): void {
    this.fpHands.getRightHandWorldPos(_handPosA);
    this.fpHands.getLeftStackWorldPos(_handPosB);

    for (let i = this.pickupArcs.length - 1; i >= 0; i--) {
      const arc = this.pickupArcs[i];
      if (arc.stage === 'toRightHand') {
        arc.t += dt * 4.2;
        const p = Math.min(1, arc.t);
        const e = 1 - Math.pow(1 - p, 2);
        arc.mesh.position.lerpVectors(arc.startPos, _handPosA, e);
        arc.mesh.position.y += Math.sin(p * Math.PI) * 0.32;
        arc.mesh.rotation.set(p * 1.6, this.yaw + p * 0.8, Math.sin(p * Math.PI) * 0.25);
        arc.mesh.scale.setScalar(THREE.MathUtils.lerp(0.68, 0.34, e));
        if (arc.t >= 1) {
          arc.stage = 'toLeftStack';
          arc.t = 0;
          arc.midPos.copy(_handPosA);
        }
      } else {
        arc.t += dt * 5.8;
        const p = Math.min(1, arc.t);
        const e = 1 - Math.pow(1 - p, 2);
        arc.mesh.position.lerpVectors(arc.midPos, _handPosB, e);
        arc.mesh.position.y += Math.sin(p * Math.PI) * 0.12;
        arc.mesh.rotation.set(0.22, this.yaw - 0.18, 0);
        arc.mesh.scale.setScalar(0.32);
        if (arc.t >= 1) {
          this.scene.remove(arc.mesh);
          this.pickupArcs.splice(i, 1);
          this.finalizeReceiptInHand(arc.tier);
        }
      }
    }
  }

  private stepActiveScanning(dt: number, stats: ReturnType<typeof computeStats>): void {
    const atScanner = this.isAtScannerBay();
    if (!atScanner || (this.heldReceipts.length === 0 && this.trayReceipts.length === 0)) {
      if (this.isScanning) {
        this.isScanning = false;
        this.hudDirty = true;
      }
      return;
    }

    if (!this.isScanning) return;

    // Sweep real optical laser cleanly back and forth across the barcode!
    const sweepSpeed = 1.0 + Math.min(1.4, (stats.scanRatePerSec - 3.4) * 0.14);
    this.activeLaserPos += this.activeLaserDir * dt * sweepSpeed;
    if (this.activeLaserPos >= 0.96) {
      this.activeLaserPos = 0.96;
      this.activeLaserDir = -1;
    } else if (this.activeLaserPos <= 0.04) {
      this.activeLaserPos = 0.04;
      this.activeLaserDir = 1;
    }

    if (this.autoScan) {
      this.activeAutoTimer += dt * (stats.scanRatePerSec * 0.45);
      if (this.activeAutoTimer >= 1) {
        this.activeAutoTimer = 0;
        this.fireCurrentLaserScan(true);
      }
    }
  }

  private stepFlyingReceipts(dt: number): void {
    const glass = this.scanner.scannerGlassWorld;
    for (let i = this.flyingReceipts.length - 1; i >= 0; i--) {
      const fr = this.flyingReceipts[i];
      if (fr.stage === 'toGlass') {
        fr.t += dt * 4.8;
        const p = Math.min(1, fr.t);
        const e = 1 - Math.pow(1 - p, 2);
        fr.mesh.position.set(
          THREE.MathUtils.lerp(fr.startX, glass.x - 0.55, e),
          THREE.MathUtils.lerp(fr.startY, glass.y + 0.14, e) + Math.sin(p * Math.PI) * 0.42,
          THREE.MathUtils.lerp(fr.startZ, glass.z, e),
        );
        fr.mesh.rotation.set(0, Math.PI / 2, Math.sin(p * Math.PI) * 0.18);
        if (fr.t >= 1) {
          fr.stage = 'acrossLaser';
          fr.t = 0;
        }
      } else if (fr.stage === 'acrossLaser') {
        fr.t += dt * 4.8;
        const p = Math.min(1, fr.t);
        fr.mesh.position.set(
          THREE.MathUtils.lerp(glass.x - 0.55, glass.x + 0.5, p),
          glass.y + 0.08,
          glass.z,
        );
        fr.mesh.rotation.set(0, Math.PI / 2, 0);
        if (fr.t >= 1) {
          fr.stage = 'drop';
          fr.t = 0;
          if (this.phase === 'playing') {
            this.scanBatchEarned += fr.value;
            this.lastScanTotalText = formatMoney(this.scanBatchEarned);
            this.save.totalScanned++;
            this.awardCash(fr.value);
            if (fr.perfect) {
              this.audio.playPerfectBeep();
            } else {
              this.audio.playBarcodeBeep(this.scanCombo);
            }
            const shortName = fr.tier === 'vip_gold' ? 'VIP GOLD' : fr.tier === 'hardware' ? 'BULK' : fr.tier === 'grocery' ? 'GROCERY' : 'RECEIPT';
            const lineText = `${shortName} +$${fr.value}${fr.perfect ? ' PERFECT' : ''}`;
            this.scanner.triggerBeepFlash(this.lastScanTotalText, fr.scannedNumber, fr.remainingAfter, lineText, fr.perfect);
            const popCol = fr.perfect ? '#4ade80' : fr.tier === 'vip_gold' ? '#fde047' : '#e0f2fe';
            this.spawnPopup3D(
              glass.x,
              glass.y + 0.85,
              glass.z,
              fr.perfect ? `PERFECT! +${formatMoney(fr.value)}` : `BEEP! +${formatMoney(fr.value)}`,
              popCol,
            );
            if (fr.remainingAfter === 0) {
              this.audio.playRegisterBell();
            }
          }
          this.spawnBurst3D(glass.x, glass.y + 0.12, glass.z, fr.perfect ? 0x4ade80 : 0xfacc15, fr.perfect ? 12 : 7, 2.8);
        }
      } else {
        fr.t += dt * 4.5;
        fr.mesh.position.x += dt * 1.1;
        fr.mesh.position.y -= dt * 0.5;
        fr.mesh.scale.setScalar(Math.max(0.04, 0.85 * (1 - fr.t)));
        if (fr.t >= 1) {
          this.scene.remove(fr.mesh);
          this.flyingReceipts.splice(i, 1);
        }
      }
    }
  }

  private stepBots(dt: number, stats: ReturnType<typeof computeStats>): void {
    const moveToward = (bot: LiveBot, tx: number, tz: number, speed: number): number => {
      const dx = tx - bot.x;
      const dz = tz - bot.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.25) {
        const step = Math.min(dist, speed * dt);
        bot.vx = (dx / dist) * (step / dt);
        bot.vz = (dz / dist) * (step / dt);
        bot.x += (dx / dist) * step;
        bot.z += (dz / dist) * step;
        bot.yaw = Math.atan2(dx, dz);
      } else {
        bot.vx = 0;
        bot.vz = 0;
      }
      return dist;
    };

    const pileSideX = BIG_PILE_POS.x + this.bigPile.palletHalfW + 0.6;
    const pileSideZ = BIG_PILE_POS.z + 1.8;
    const traySideX = SCANNER_POS.x - 1.45;
    const traySideZ = SCANNER_POS.z + 2.0;

    for (let i = 0; i < this.liveBots.length; i++) {
      const b = this.liveBots[i];
      let working = false;

      if (b.order === 'idle') {
        b.state = 'idle';
        b.stateLabel = 'Resting';
        moveToward(b, SCANNER_POS.x - 3.8 - (i % 3) * 0.8, SCANNER_POS.z + 3.6, 3.0);
      } else if (b.kind === 'picker') {
        const speed = 3.8;
        if (b.order === 'follow') {
          const ang = i * 1.4;
          const dist = moveToward(b, this.px + Math.cos(ang) * 1.65, this.pz + Math.sin(ang) * 1.65, 4.4);
          b.workTimer += dt;
          if (b.workTimer >= 1.65 && this.heldReceipts.length < stats.carryCapacity) {
            b.workTimer = 0;
            const tier = pickReceiptTier();
            this.launchPickupArc(tier, b.x, 1.0, b.z);
            working = true;
            b.stateLabel = 'Handing slip';
          } else {
            b.stateLabel = dist > 2 ? 'Following' : 'Ready beside you';
          }
        } else {
          // gather or vip_hunt -> pile to counter tray!
          const vipBoost = b.order === 'vip_hunt';
          if (b.carried.length < b.carryCap && b.state !== 'toTray') {
            const dist = moveToward(b, pileSideX, pileSideZ + (i % 2) * 1.2, speed);
            if (dist < 0.7) {
              working = true;
              b.stateLabel = vipBoost ? 'Hunting VIP' : 'Grabbing pile';
              b.workTimer += dt * (vipBoost ? 1.0 : 1.7);
              if (b.workTimer >= 1 && this.save.pileRemaining > 0) {
                b.workTimer = 0;
                this.save.pileRemaining = Math.max(0, this.save.pileRemaining - 1);
                this.bigPile.setPileCount(this.save.pileRemaining);
                b.carried.push(pickReceiptTier(Math.random, vipBoost));
                this.hudDirty = true;
              }
            } else {
              b.stateLabel = 'To giant pile';
            }
          } else {
            b.state = 'toTray';
            const dist = moveToward(b, traySideX, traySideZ, speed);
            b.stateLabel = 'Hauling to tray';
            if (dist < 0.75) {
              if (this.trayReceipts.length < TRAY_CAPACITY) {
                while (b.carried.length > 0 && this.trayReceipts.length < TRAY_CAPACITY) {
                  this.trayReceipts.push(b.carried.pop()!);
                }
                this.spawnBurst3D(this.scanner.trayWorld.x, this.scanner.trayWorld.y, this.scanner.trayWorld.z, 0x38bdf8, 6, 2.0);
                b.state = 'toPile';
                this.hudDirty = true;
              } else {
                b.stateLabel = 'Tray full';
              }
            }
          }
        }
      } else if (b.kind === 'runner') {
        const speed = 3.2;
        if (b.order === 'sweep_floor') {
          if (b.carried.length < b.carryCap && this.looseReceipts.length > 0) {
            const target = this.looseReceipts[0];
            const dist = moveToward(b, target.x, target.z, speed + 0.6);
            b.stateLabel = 'Sweeping floor';
            if (dist < 0.85) {
              this.scene.remove(target.mesh);
              this.looseReceipts.shift();
              b.carried.push(target.tier);
              working = true;
            }
          } else if (b.carried.length > 0) {
            const dist = moveToward(b, traySideX, traySideZ + 0.6, speed);
            b.stateLabel = 'Dropping load';
            if (dist < 0.85 && this.trayReceipts.length < TRAY_CAPACITY) {
              while (b.carried.length > 0 && this.trayReceipts.length < TRAY_CAPACITY) {
                this.trayReceipts.push(b.carried.pop()!);
              }
              this.hudDirty = true;
            }
          } else {
            b.stateLabel = 'Patrolling';
          }
        } else {
          // haul_tray
          if (b.carried.length < b.carryCap && b.state !== 'toTray') {
            const dist = moveToward(b, pileSideX + 0.4, pileSideZ - 1.2, speed);
            if (dist < 0.85) {
              working = true;
              b.stateLabel = 'Loading cargo';
              b.workTimer += dt * 2.8;
              if (b.workTimer >= 1 && this.save.pileRemaining > 0) {
                b.workTimer = 0;
                this.save.pileRemaining = Math.max(0, this.save.pileRemaining - 1);
                this.bigPile.setPileCount(this.save.pileRemaining);
                b.carried.push(pickReceiptTier());
                this.hudDirty = true;
              }
            } else {
              b.stateLabel = 'To pile';
            }
          } else {
            b.state = 'toTray';
            const dist = moveToward(b, traySideX, traySideZ + 0.5, speed);
            b.stateLabel = 'Hauling big load';
            if (dist < 0.85 && this.trayReceipts.length < TRAY_CAPACITY) {
              while (b.carried.length > 0 && this.trayReceipts.length < TRAY_CAPACITY) {
                this.trayReceipts.push(b.carried.pop()!);
              }
              b.state = 'toPile';
              this.hudDirty = true;
            }
          }
        }
      } else if (b.kind === 'scanner') {
        const stationX = SCANNER_POS.x + 0.5 + (i % 2) * 0.9;
        const stationZ = SCANNER_POS.z - 1.6;
        const dist = moveToward(b, stationX, stationZ, 3.4);
        if (dist < 0.65 && this.trayReceipts.length > 0) {
          working = true;
          const rate = b.order === 'fast_scan' ? 1.5 : 1.0;
          b.stateLabel = b.order === 'fast_scan' ? 'Turbo scanning' : 'Scanning tray';
          b.workTimer += dt * rate;
          if (b.workTimer >= 1) {
            b.workTimer = 0;
            const tier = this.trayReceipts.pop()!;
            const val = calculateReceiptScanValue(tier, stats.valueMultiplier, Math.min(8, this.scanCombo + 2), false);
            this.save.totalScanned++;
            this.awardCash(val);
            const mesh = this.receiptLib.createMesh(tier, this.nextReceiptId++ % 3);
            mesh.position.set(this.scanner.trayWorld.x, this.scanner.trayWorld.y, this.scanner.trayWorld.z);
            mesh.scale.setScalar(0.68);
            this.scene.add(mesh);
            this.flyingReceipts.push({
              tier,
              stage: 'toGlass',
              t: 0,
              startX: mesh.position.x,
              startY: mesh.position.y,
              startZ: mesh.position.z,
              value: val,
              perfect: false,
              scannedNumber: this.save.totalScanned,
              remainingAfter: this.trayReceipts.length,
              mesh,
            });
            this.hudDirty = true;
          }
        } else {
          b.stateLabel = this.trayReceipts.length === 0 ? 'Waiting for tray' : 'Heading to Lane 1';
        }
      }

      const spd01 = THREE.MathUtils.clamp(Math.hypot(b.vx, b.vz) / 4.2, 0, 1);
      const topTier = b.carried.length > 0 ? b.carried[b.carried.length - 1] : 'standard';
      b.rig.group.position.set(b.x, 0, b.z);
      b.rig.group.rotation.y = b.yaw;
      b.rig.update(dt, spd01, b.carried.length, b.carryCap, topTier, working);
    }
  }

  private spawnBurst3D(x: number, y: number, z: number, colorHex: number, count: number, speed: number): void {
    let spawned = 0;
    for (let i = 0; i < PARTICLE_COUNT && spawned < count; i++) {
      const p = this.particles[i];
      if (p.active) continue;
      p.active = true;
      p.pos.set(x, y, z);
      const a = Math.random() * Math.PI * 2;
      const spd = (0.3 + Math.random() * 0.7) * speed;
      p.vel.set(Math.cos(a) * spd, 1.4 + Math.random() * speed * 0.8, Math.sin(a) * spd);
      p.maxLife = 0.38 + Math.random() * 0.32;
      p.life = p.maxLife;
      p.size = 0.05 + Math.random() * 0.07;
      p.color.setHex(colorHex);
      this.particleMesh.setColorAt(i, p.color);
      spawned++;
    }
    if (this.particleMesh.instanceColor) {
      this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  private spawnPopup3D(x: number, y: number, z: number, text: string, color: string): void {
    const c = document.createElement('canvas');
    const measureCtx = c.getContext('2d')!;
    measureCtx.font = '800 30px "JetBrains Mono", monospace';
    const textW = Math.ceil(measureCtx.measureText(text).width);
    c.width = Math.max(256, Math.min(640, textW + 44));
    c.height = 64;
    const ctx = c.getContext('2d')!;
    ctx.textAlign = 'center';
    ctx.font = '800 30px "JetBrains Mono", monospace';
    ctx.lineWidth = 7;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.strokeText(text, c.width / 2, 42);
    ctx.fillStyle = color;
    ctx.fillText(text, c.width / 2, 42);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sprite = new THREE.Sprite(mat);
    let sx = x + (Math.random() - 0.5) * 0.28;
    let sz = z;
    const dist = Math.hypot(sx - this.px, sz - this.pz);
    if (dist < 2.2) {
      sx = this.px - Math.sin(this.yaw) * 2.4;
      sz = this.pz - Math.cos(this.yaw) * 2.4;
    }
    sprite.position.set(sx, y, sz);
    const scaleH = 0.26;
    sprite.scale.set(scaleH * (c.width / c.height), scaleH, 1);
    sprite.renderOrder = 25;
    this.scene.add(sprite);
    this.popups.push({ sprite, velY: 0.72, life: 0.78, maxLife: 0.78 });
  }

  private stepParticlesAndPopups(dt: number): void {
    let any = false;
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      any = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _tmpMat4.makeScale(0, 0, 0);
        this.particleMesh.setMatrixAt(i, _tmpMat4);
        continue;
      }
      p.vel.y -= 9.5 * dt;
      p.pos.addScaledVector(p.vel, dt);
      const s = p.size * Math.max(0.1, p.life / p.maxLife);
      _tmpScale.set(s, s, s);
      _tmpMat4.compose(p.pos, _tmpQuat, _tmpScale);
      this.particleMesh.setMatrixAt(i, _tmpMat4);
    }
    if (any) this.particleMesh.instanceMatrix.needsUpdate = true;

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.life -= dt;
      pop.sprite.position.y += pop.velY * dt;
      pop.velY *= 0.93;
      (pop.sprite.material as THREE.SpriteMaterial).opacity = Math.min(1, (pop.life / pop.maxLife) * 1.4);
      if (pop.life <= 0) {
        this.scene.remove(pop.sprite);
        pop.sprite.material.map?.dispose();
        pop.sprite.material.dispose();
        this.popups.splice(i, 1);
      }
    }
  }

  private updateCamera(dt: number): void {
    void dt;
    if (this.phase === 'title') {
      const pan = Math.sin(this.simTime * 0.18) * 1.3;
      this.camera.position.set(1.2 + pan, 8.0, 20.2);
      this.camera.lookAt(-1.8, 3.6, -1.2);
      return;
    }

    const spd01 = THREE.MathUtils.clamp(Math.hypot(this.pvx, this.pvz) / 5.4, 0, 1);
    const bobY = this.onGround ? Math.sin(this.walkBobPhase) * 0.036 * spd01 : 0;
    this.camera.position.set(this.px, EYE_HEIGHT + this.py + bobY, this.pz);
    this.camera.rotation.set(this.pitch, this.yaw, 0);
  }

  private emitHud(force: boolean): void {
    if (!force && !this.hudDirty && this.hudEmitAccum < 0.08) return;
    this.hudEmitAccum = 0;
    this.hudDirty = false;
    const stats = computeStats(this.save.upgrades);
    const recentCash = this.cashHistory.reduce((acc, e) => acc + e.amount, 0);
    const tier = this.getActiveScanTier();
    const tierDef = RECEIPT_TIERS[tier];

    const activeScan: ActiveScanState = this.isScanning
      ? {
          active: true,
          source: this.scanSource,
          tier,
          tierName: tierDef.name,
          baseValue: tierDef.baseValue,
          barcodeDigits: generateBarcodeDigits(this.activeBarcodeSeed),
          laserPos: this.activeLaserPos,
          sweetMin: this.activeSweetMin,
          sweetMax: this.activeSweetMax,
          lastResult: this.lastScanResult,
          lastPayout: this.lastScanPayout,
          remaining: this.heldReceipts.length + this.trayReceipts.length,
          autoScan: this.autoScan,
        }
      : createIdleScanState(this.autoScan);

    const bots: OwnedBot[] = this.liveBots.map((b) => ({
      id: b.id,
      kind: b.kind,
      name: b.name,
      order: b.order,
      carriedCount: b.carried.length,
      carryCap: b.carryCap,
      stateLabel: b.stateLabel,
    }));

    this.onHudUpdate({
      phase: this.phase,
      cash: this.save.cash,
      lifetimeCash: this.save.lifetimeCash,
      cashPerSec: Math.round(recentCash / 4),
      totalScanned: this.save.totalScanned,
      receiptsHeld: this.heldReceipts.length,
      heldTiers: this.heldReceipts.slice(-16),
      receiptCapacity: stats.carryCapacity,
      receiptValue: this.getHeldValue(),
      trayCount: this.trayReceipts.length,
      trayCapacity: TRAY_CAPACITY,
      handsFull: this.heldReceipts.length >= stats.carryCapacity,
      scanCombo: this.scanCombo,
      nearPile: this.phase === 'playing' && this.canGrabManual(),
      atScanner: this.phase === 'playing' && this.isAtScannerBay(),
      isScanning: this.isScanning,
      activeScan,
      pileRemaining: this.save.pileRemaining,
      pileTotal: PILE_TOTAL,
      targetedReceiptTier: this.targetedReceipt?.tier ?? null,
      targetedReceiptName: this.targetedReceipt ? RECEIPT_TIERS[this.targetedReceipt.tier].name : null,
      lastPickedTier: this.lastPickedTier,
      lastPickedSeq: this.lastPickedSeq,
      upgrades: { ...this.save.upgrades },
      bots,
      totalBots: bots.length,
      muted: this.audio.isMuted(),
      musicMuted: this.audio.isMusicMuted(),
      stats,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    const dom = this.renderer.domElement;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);

    this.persistSave();
    this.audio.dispose();
    this.storeRoom.dispose();
    this.bigPile.dispose();
    this.scanner.dispose();
    this.fpHands.dispose();
    this.titleHuman.dispose();
    for (const b of this.liveBots) b.rig.dispose();
    this.receiptLib.dispose();
    this.envMapTexture.dispose();
    for (const pop of this.popups) {
      pop.sprite.material.map?.dispose();
      pop.sprite.material.dispose();
    }
    for (const d of this.extraDisposables) d.dispose();
    this.renderer.dispose();
    if (dom.parentNode === this.container) this.container.removeChild(dom);
  }
}
