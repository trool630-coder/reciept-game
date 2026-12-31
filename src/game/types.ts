export type GamePhase = 'title' | 'playing' | 'paused';

export type ReceiptTier = 'standard' | 'grocery' | 'hardware' | 'vip_gold';

export type UpgradeId =
  | 'carry_capacity'
  | 'grab_speed'
  | 'scan_speed'
  | 'receipt_value'
  | 'walk_speed'
  | 'magnet_reach'
  | 'shredder_power'
  | 'vip_radar'
  | 'jump_boost';

export type BotKind = 'picker' | 'scanner' | 'runner' | 'shredder' | 'drone';

export type BotOrder =
  | 'gather'
  | 'vip_hunt'
  | 'follow'
  | 'scan_tray'
  | 'fast_scan'
  | 'haul_tray'
  | 'sweep_floor'
  | 'shred_pile'
  | 'shred_floor'
  | 'orbit_hands'
  | 'orbit_tray'
  | 'idle';

export type GearId =
  | 'leaf_blower'
  | 'golden_scanner'
  | 'neon_watch'
  | 'pro_gloves'
  | 'factory_jukebox'
  | 'vip_chute';

export type BoostId = 'coffee' | 'lucky_spray' | 'frenzy_siren' | 'mystery_crate';

export type StationKind =
  | 'shredder'
  | 'hoop'
  | 'airdrop'
  | 'vending'
  | 'bell'
  | 'duck'
  | 'kiosk'
  | 'boombox'
  | 'bounce_pad';

export interface BotOrderOption {
  id: BotOrder;
  label: string;
  shortDesc: string;
}

export interface BotDef {
  kind: BotKind;
  name: string;
  shortDesc: string;
  baseCost: number;
  costScale: number;
  maxCount: number;
  accent: string;
  bodyHex: number;
  defaultOrder: BotOrder;
  orders: readonly BotOrderOption[];
}

export interface GearDef {
  id: GearId;
  name: string;
  shortDesc: string;
  cost: number;
  accent: string;
}

export interface BoostDef {
  id: BoostId;
  name: string;
  shortDesc: string;
  cost: number;
  durationSec: number;
  accent: string;
}

export interface GoalDef {
  id: string;
  title: string;
  target: number;
  reward: number;
  metric:
    | 'scanned'
    | 'shredded'
    | 'baskets'
    | 'airdrops'
    | 'summit'
    | 'bots'
    | 'combo'
    | 'ducks'
    | 'gear'
    | 'lifetimeCash';
}

export interface OwnedBot {
  id: number;
  kind: BotKind;
  name: string;
  order: BotOrder;
  carriedCount: number;
  carryCap: number;
  stateLabel: string;
}

export interface ReceiptTierDef {
  tier: ReceiptTier;
  name: string;
  baseValue: number;
  weight: number;
  paperColor: string;
  accentColor: string;
  spawnChance: number;
}

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  shortDesc: string;
  baseCost: number;
  costScale: number;
  maxLevel: number;
  accent: string;
}

export interface ComputedStats {
  carryCapacity: number;
  grabRatePerSec: number;
  scanRatePerSec: number;
  valueMultiplier: number;
  walkSpeed: number;
  grabReach: number;
  shredMultiplier: number;
  vipChanceBonus: number;
  jumpVelocity: number;
}

export interface SavedBot {
  kind: BotKind;
  order: BotOrder;
}

export interface SaveData {
  version: 4;
  cash: number;
  lifetimeCash: number;
  totalScanned: number;
  totalShredded: number;
  totalBaskets: number;
  bestBasketStreak: number;
  totalAirdrops: number;
  ducksBooped: number;
  summitReached: number;
  bestCombo: number;
  completedGoals: string[];
  pileRemaining: number;
  upgrades: Record<UpgradeId, number>;
  gear: Record<GearId, boolean>;
  bots: SavedBot[];
  muted: boolean;
  musicMuted: boolean;
}

export interface ActiveScanState {
  active: boolean;
  source: 'hands' | 'tray';
  tier: ReceiptTier;
  tierName: string;
  baseValue: number;
  barcodeDigits: string;
  laserPos: number;
  sweetMin: number;
  sweetMax: number;
  lastResult: 'none' | 'perfect' | 'good';
  lastPayout: number;
  remaining: number;
  autoScan: boolean;
}

export interface ActiveBoostTimers {
  coffee: number;
  lucky_spray: number;
  frenzy_siren: number;
}

export interface ActiveGoalSnapshot {
  id: string;
  title: string;
  current: number;
  target: number;
  reward: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  cash: number;
  lifetimeCash: number;
  cashPerSec: number;
  totalScanned: number;
  totalShredded: number;
  totalBaskets: number;
  basketStreak: number;
  receiptsHeld: number;
  heldTiers: ReceiptTier[];
  receiptCapacity: number;
  receiptValue: number;
  trayCount: number;
  trayCapacity: number;
  handsFull: boolean;
  scanCombo: number;
  nearPile: boolean;
  atScanner: boolean;
  nearStation: StationKind | null;
  nearStationLabel: string | null;
  nearStationCost: number | null;
  airdropCooldown: number;
  duckReady: boolean;
  isScanning: boolean;
  activeScan: ActiveScanState;
  pileRemaining: number;
  pileTotal: number;
  targetedReceiptTier: ReceiptTier | null;
  targetedReceiptName: string | null;
  lastPickedTier: ReceiptTier | null;
  lastPickedSeq: number;
  toastText: string | null;
  toastSeq: number;
  toastAccent: 'emerald' | 'amber' | 'sky' | 'rose';
  upgrades: Record<UpgradeId, number>;
  gear: Record<GearId, boolean>;
  boosts: ActiveBoostTimers;
  bots: OwnedBot[];
  totalBots: number;
  activeGoal: ActiveGoalSnapshot | null;
  completedGoalCount: number;
  totalGoalCount: number;
  muted: boolean;
  musicMuted: boolean;
  stats: ComputedStats;
}
