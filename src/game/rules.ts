import type {
  ActiveGoalSnapshot,
  BoostDef,
  BotDef,
  BotKind,
  BotOrder,
  ComputedStats,
  GearDef,
  GearId,
  GoalDef,
  ReceiptTier,
  ReceiptTierDef,
  SaveData,
  SavedBot,
  UpgradeDef,
  UpgradeId,
} from './types';

// Cathedral-scale factory hall built around a colossal 1,000,000-receipt climbable mountain!
export const STORE_WIDTH = 84; // meters (X: -42..+42)
export const STORE_DEPTH = 56; // meters (Z: -28..+28)
export const PILE_TOTAL = 1_000_000;
export const MOUND_RADIUS = 16.5;
export const MOUND_PEAK_HEIGHT = 14.8;
export const TRAY_CAPACITY = 80;
export const MAX_BOTS_PER_KIND = 4;
export const AIRDROP_COOLDOWN_SEC = 28;
export const DUCK_RESPAWN_SEC = 55;

export const RECEIPT_TIERS: Record<ReceiptTier, ReceiptTierDef> = {
  standard: {
    tier: 'standard',
    name: 'Store Receipt',
    baseValue: 1,
    weight: 1,
    paperColor: '#f5f0e3',
    accentColor: '#64748b',
    spawnChance: 55,
  },
  grocery: {
    tier: 'grocery',
    name: 'Long Grocery Slip',
    baseValue: 2,
    weight: 1,
    paperColor: '#ebe4d2',
    accentColor: '#0ea5e9',
    spawnChance: 28,
  },
  hardware: {
    tier: 'hardware',
    name: 'Bulk Order Receipt',
    baseValue: 5,
    weight: 1,
    paperColor: '#e8eef2',
    accentColor: '#f59e0b',
    spawnChance: 13,
  },
  vip_gold: {
    tier: 'vip_gold',
    name: 'Golden VIP Receipt',
    baseValue: 15,
    weight: 1,
    paperColor: '#fef08a',
    accentColor: '#facc15',
    spawnChance: 4,
  },
};

export const UPGRADE_DEFS: readonly UpgradeDef[] = [
  {
    id: 'carry_capacity',
    name: 'Bigger Stack',
    shortDesc: '+8 receipts held in hands',
    baseCost: 12,
    costScale: 1.55,
    maxLevel: 15,
    accent: '#38bdf8',
  },
  {
    id: 'grab_speed',
    name: 'Fast Hands',
    shortDesc: 'Quicker reaching & smoother tuck',
    baseCost: 16,
    costScale: 1.6,
    maxLevel: 12,
    accent: '#34d399',
  },
  {
    id: 'scan_speed',
    name: 'Laser Turbo',
    shortDesc: '+35% faster barcode scanning',
    baseCost: 20,
    costScale: 1.62,
    maxLevel: 12,
    accent: '#f43f5e',
  },
  {
    id: 'receipt_value',
    name: 'Coupon Bonus',
    shortDesc: '+40% payout per scanned receipt',
    baseCost: 24,
    costScale: 1.68,
    maxLevel: 20,
    accent: '#fbbf24',
  },
  {
    id: 'walk_speed',
    name: 'Sneaker Grip',
    shortDesc: '+12% faster walking & climbing',
    baseCost: 15,
    costScale: 1.58,
    maxLevel: 10,
    accent: '#a78bfa',
  },
  {
    id: 'magnet_reach',
    name: 'Long Reach Magnet',
    shortDesc: '+1.2m grab range & bonus nearby slip pull',
    baseCost: 22,
    costScale: 1.62,
    maxLevel: 8,
    accent: '#22d3ee',
  },
  {
    id: 'shredder_power',
    name: 'Shredder Blades',
    shortDesc: '+35% pulp payout at the Paper Shredder',
    baseCost: 28,
    costScale: 1.65,
    maxLevel: 10,
    accent: '#fb7185',
  },
  {
    id: 'vip_radar',
    name: 'Gold Radar',
    shortDesc: 'Boosts Golden VIP & Bulk receipt odds',
    baseCost: 35,
    costScale: 1.72,
    maxLevel: 8,
    accent: '#fde047',
  },
  {
    id: 'jump_boost',
    name: 'Spring Boots',
    shortDesc: 'Higher jumps & monster bounce pad launches',
    baseCost: 18,
    costScale: 1.58,
    maxLevel: 8,
    accent: '#4ade80',
  },
];

export const BOT_DEFS: readonly BotDef[] = [
  {
    kind: 'picker',
    name: 'Picker Bot',
    shortDesc: 'Grabs receipts from the mountain & carries them.',
    baseCost: 45,
    costScale: 1.85,
    maxCount: MAX_BOTS_PER_KIND,
    accent: '#38bdf8',
    bodyHex: 0x0284c7,
    defaultOrder: 'gather',
    orders: [
      { id: 'gather', label: 'Pile → Tray', shortDesc: 'Grabs receipts & fills counter tray' },
      { id: 'vip_hunt', label: 'VIP Hunt', shortDesc: 'Targets rare higher-value slips' },
      { id: 'follow', label: 'Follow Me', shortDesc: 'Walks beside you & hands slips over' },
      { id: 'idle', label: 'Rest', shortDesc: 'Parks quietly near the lane' },
    ],
  },
  {
    kind: 'scanner',
    name: 'Cashier Bot',
    shortDesc: 'Stands at Lane 1 & scans receipts off the tray.',
    baseCost: 75,
    costScale: 1.9,
    maxCount: MAX_BOTS_PER_KIND,
    accent: '#34d399',
    bodyHex: 0x059669,
    defaultOrder: 'scan_tray',
    orders: [
      { id: 'scan_tray', label: 'Scan Tray', shortDesc: 'Scans receipts from the counter tray' },
      { id: 'fast_scan', label: 'Turbo Scan', shortDesc: 'Faster laser sweeps (+35% speed)' },
      { id: 'idle', label: 'Rest', shortDesc: 'Stands by without scanning' },
    ],
  },
  {
    kind: 'runner',
    name: 'Hauler Bot',
    shortDesc: 'Heavy cart bot hauling huge loads across the hall.',
    baseCost: 120,
    costScale: 2.0,
    maxCount: MAX_BOTS_PER_KIND,
    accent: '#fbbf24',
    bodyHex: 0xd97706,
    defaultOrder: 'haul_tray',
    orders: [
      { id: 'haul_tray', label: 'Haul Loads', shortDesc: 'Big 12-receipt runs from pile → tray' },
      { id: 'sweep_floor', label: 'Sweep Floor', shortDesc: 'Collects loose floor receipts → tray' },
      { id: 'idle', label: 'Rest', shortDesc: 'Parks next to the counter' },
    ],
  },
  {
    kind: 'shredder',
    name: 'Shredder Bot',
    shortDesc: 'Feeds pile & floor receipts straight into the Shredder for pulp cash.',
    baseCost: 165,
    costScale: 2.05,
    maxCount: MAX_BOTS_PER_KIND,
    accent: '#fb7185',
    bodyHex: 0xe11d48,
    defaultOrder: 'shred_pile',
    orders: [
      { id: 'shred_pile', label: 'Shred Pile', shortDesc: 'Grabs mountain slips & shreds them' },
      { id: 'shred_floor', label: 'Shred Floor', shortDesc: 'Shreds loose slips scattered around' },
      { id: 'idle', label: 'Rest', shortDesc: 'Parks beside the shredder' },
    ],
  },
  {
    kind: 'drone',
    name: 'Magnet Drone',
    shortDesc: 'Flying drone orbiting the 14.8m peak, beaming rare slips down.',
    baseCost: 240,
    costScale: 2.15,
    maxCount: MAX_BOTS_PER_KIND,
    accent: '#c084fc',
    bodyHex: 0x7c3aed,
    defaultOrder: 'orbit_tray',
    orders: [
      { id: 'orbit_tray', label: 'Air → Tray', shortDesc: 'Drops mountain peak slips in Tray' },
      { id: 'orbit_hands', label: 'Air → Hands', shortDesc: 'Drops bonus slips into your hands' },
      { id: 'idle', label: 'Hover', shortDesc: 'Hovers lazily above the mountain' },
    ],
  },
];

export const GEAR_DEFS: readonly GearDef[] = [
  {
    id: 'neon_watch',
    name: 'Cyber Chrono Watch',
    shortDesc: 'Upgrades your wrist watch with a glowing emerald dial (+5% scan value).',
    cost: 65,
    accent: '#34d399',
  },
  {
    id: 'pro_gloves',
    name: 'Pro Factory Cuffs',
    shortDesc: 'Tactical sleeves & grip trim (+15% grab speed & +2 carry).',
    cost: 90,
    accent: '#38bdf8',
  },
  {
    id: 'leaf_blower',
    name: 'Receipt Leaf Blower',
    shortDesc: 'Hold [F] to blast loose receipts flying across the whole factory!',
    cost: 120,
    accent: '#f59e0b',
  },
  {
    id: 'factory_jukebox',
    name: 'Sunset Disco Lights',
    shortDesc: 'Warm vibrant factory accent glow +15% cash on all payouts!',
    cost: 150,
    accent: '#ec4899',
  },
  {
    id: 'golden_scanner',
    name: 'Golden Super-Laser',
    shortDesc: 'Upgrades Lane 1 laser beam to radiant gold (+30% scan payout!).',
    cost: 195,
    accent: '#facc15',
  },
  {
    id: 'vip_chute',
    name: 'VIP Gold Hopper',
    shortDesc: 'Permanently supercharges Golden VIP odds in the chutes & mountain.',
    cost: 280,
    accent: '#fde047',
  },
];

export const BOOST_DEFS: readonly BoostDef[] = [
  {
    id: 'coffee',
    name: 'Espresso Shot',
    shortDesc: '+45% speed & super jump height for 25s.',
    cost: 15,
    durationSec: 25,
    accent: '#fb923c',
  },
  {
    id: 'lucky_spray',
    name: 'Lucky Gold Spray',
    shortDesc: '2x Golden VIP & Bulk receipt odds for 35s.',
    cost: 30,
    durationSec: 35,
    accent: '#facc15',
  },
  {
    id: 'frenzy_siren',
    name: 'Frenzy Siren',
    shortDesc: 'DOUBLE cash on every scan, shred, & hoop for 20s!',
    cost: 45,
    durationSec: 20,
    accent: '#f43f5e',
  },
  {
    id: 'mystery_crate',
    name: 'Mystery Crate',
    shortDesc: 'Random cash jackpot ($25–$220) or instant buff!',
    cost: 50,
    durationSec: 0,
    accent: '#a855f7',
  },
];

export const GOAL_DEFS: readonly GoalDef[] = [
  { id: 'scan_10', title: 'Scan 10 receipts at Lane 1', target: 10, reward: 25, metric: 'scanned' },
  { id: 'shred_8', title: 'Shred 8 receipts at the Shredder', target: 8, reward: 30, metric: 'shredded' },
  { id: 'hoop_3', title: 'Sink 3 Paper Toss baskets', target: 3, reward: 40, metric: 'baskets' },
  { id: 'airdrop_1', title: 'Pull the Receipt Rain lever', target: 1, reward: 35, metric: 'airdrops' },
  { id: 'summit_1', title: 'Climb to the 14.8m mountain peak', target: 1, reward: 55, metric: 'summit' },
  { id: 'duck_1', title: 'Boop the Summit Golden Duck', target: 1, reward: 75, metric: 'ducks' },
  { id: 'hire_bot_1', title: 'Hire your first Helper Bot', target: 1, reward: 50, metric: 'bots' },
  { id: 'combo_5', title: 'Reach a 5x Lane 1 scan streak', target: 5, reward: 65, metric: 'combo' },
  { id: 'buy_gear_1', title: 'Buy any Factory Gear unlock', target: 1, reward: 80, metric: 'gear' },
  { id: 'cash_1000', title: 'Earn $1,000 lifetime cash', target: 1000, reward: 150, metric: 'lifetimeCash' },
  { id: 'scan_75', title: 'Scan 75 total receipts', target: 75, reward: 180, metric: 'scanned' },
  { id: 'hoop_12', title: 'Sink 12 Paper Toss baskets', target: 12, reward: 160, metric: 'baskets' },
];

export function createDefaultGear(): Record<GearId, boolean> {
  return {
    leaf_blower: false,
    golden_scanner: false,
    neon_watch: false,
    pro_gloves: false,
    factory_jukebox: false,
    vip_chute: false,
  };
}

export function createDefaultSave(): SaveData {
  return {
    version: 4,
    cash: 0,
    lifetimeCash: 0,
    totalScanned: 0,
    totalShredded: 0,
    totalBaskets: 0,
    bestBasketStreak: 0,
    totalAirdrops: 0,
    ducksBooped: 0,
    summitReached: 0,
    bestCombo: 0,
    completedGoals: [],
    pileRemaining: PILE_TOTAL,
    upgrades: {
      carry_capacity: 0,
      grab_speed: 0,
      scan_speed: 0,
      receipt_value: 0,
      walk_speed: 0,
      magnet_reach: 0,
      shredder_power: 0,
      vip_radar: 0,
      jump_boost: 0,
    },
    gear: createDefaultGear(),
    bots: [],
    muted: false,
    musicMuted: false,
  };
}

export function getUpgradeCost(id: UpgradeId, currentLevel: number): number {
  const def = UPGRADE_DEFS.find((u) => u.id === id);
  if (!def || currentLevel >= def.maxLevel) return Infinity;
  return Math.round(def.baseCost * Math.pow(def.costScale, currentLevel));
}

export function getBotCost(kind: BotKind, ownedCount: number): number {
  const def = BOT_DEFS.find((b) => b.kind === kind);
  if (!def || ownedCount >= def.maxCount) return Infinity;
  return Math.round(def.baseCost * Math.pow(def.costScale, ownedCount));
}

export function getGearDef(id: GearId): GearDef {
  return GEAR_DEFS.find((g) => g.id === id) ?? GEAR_DEFS[0];
}

export function getBoostDef(id: BoostId): BoostDef {
  return BOOST_DEFS.find((b) => b.id === id) ?? BOOST_DEFS[0];
}

export function getBotDef(kind: BotKind): BotDef {
  return BOT_DEFS.find((b) => b.kind === kind) ?? BOT_DEFS[0];
}

export function isValidBotOrder(kind: BotKind, order: unknown): order is BotOrder {
  if (typeof order !== 'string') return false;
  return getBotDef(kind).orders.some((o) => o.id === order);
}

export function computeStats(
  upgrades: Record<UpgradeId, number>,
  gear?: Partial<Record<GearId, boolean>>,
  boostCoffeeActive = false,
): ComputedStats {
  const g = gear ?? {};
  const proGloves = Boolean(g.pro_gloves);
  const goldenScanner = Boolean(g.golden_scanner);
  const neonWatch = Boolean(g.neon_watch);
  const jukebox = Boolean(g.factory_jukebox);
  const vipChute = Boolean(g.vip_chute);

  const valueMult =
    (1 + (upgrades.receipt_value ?? 0) * 0.4) *
    (goldenScanner ? 1.3 : 1) *
    (neonWatch ? 1.05 : 1) *
    (jukebox ? 1.15 : 1);

  return {
    carryCapacity: 12 + (upgrades.carry_capacity ?? 0) * 8 + (proGloves ? 2 : 0),
    grabRatePerSec: (4.5 + (upgrades.grab_speed ?? 0) * 1.6) * (proGloves ? 1.15 : 1),
    scanRatePerSec: 3.4 + (upgrades.scan_speed ?? 0) * 1.25,
    valueMultiplier: valueMult,
    walkSpeed: (6.0 + (upgrades.walk_speed ?? 0) * 0.72) * (boostCoffeeActive ? 1.45 : 1),
    grabReach: 7.4 + (upgrades.magnet_reach ?? 0) * 1.2,
    shredMultiplier: (1 + (upgrades.shredder_power ?? 0) * 0.35) * (jukebox ? 1.15 : 1),
    vipChanceBonus: (upgrades.vip_radar ?? 0) * 0.03 + (vipChute ? 0.1 : 0),
    jumpVelocity: (7.8 + (upgrades.jump_boost ?? 0) * 0.85) * (boostCoffeeActive ? 1.28 : 1),
  };
}

export function calculateReceiptScanValue(
  tier: ReceiptTier,
  valueMultiplier: number,
  scanCombo: number,
  perfect = false,
  frenzyActive = false,
): number {
  const base = RECEIPT_TIERS[tier].baseValue;
  const comboBonus = 1 + Math.min(1.5, Math.max(0, scanCombo) * 0.05);
  const frenzyMult = frenzyActive ? 2 : 1;
  const normalVal = Math.max(1, Math.round(base * valueMultiplier * comboBonus * frenzyMult));
  if (!perfect) return normalVal;
  return Math.max(normalVal + 1, Math.round(base * valueMultiplier * comboBonus * frenzyMult * 1.5));
}

export function calculateShredPayout(
  tiers: readonly ReceiptTier[],
  shredMultiplier: number,
  frenzyActive = false,
): number {
  if (tiers.length === 0) return 0;
  let sum = 0;
  for (const t of tiers) {
    sum += RECEIPT_TIERS[t].baseValue;
  }
  const frenzyMult = frenzyActive ? 2 : 1;
  // Shredder is super fast instant cash at ~85% of raw barcode value + shredder blade scaling!
  return Math.max(1, Math.round(sum * 0.85 * shredMultiplier * frenzyMult));
}

export function rollMysteryCrate(
  rng: () => number = Math.random,
): { kind: 'cash' | 'buff_coffee' | 'buff_lucky' | 'buff_frenzy' | 'jackpot'; cash: number; label: string } {
  const r = rng();
  if (r < 0.12) {
    return { kind: 'jackpot', cash: 180 + Math.floor(rng() * 60), label: 'MEGA JACKPOT!' };
  }
  if (r < 0.56) {
    const cash = 28 + Math.floor(rng() * 75);
    return { kind: 'cash', cash, label: `MYSTERY CASH +$${cash}!` };
  }
  if (r < 0.72) {
    return { kind: 'buff_coffee', cash: 15, label: 'FREE ESPRESSO + $15!' };
  }
  if (r < 0.86) {
    return { kind: 'buff_lucky', cash: 20, label: 'LUCKY GOLD SPRAY + $20!' };
  }
  return { kind: 'buff_frenzy', cash: 25, label: '2X FRENZY SIREN + $25!' };
}

export function getGoalMetricValue(save: SaveData, metric: GoalDef['metric']): number {
  switch (metric) {
    case 'scanned':
      return save.totalScanned;
    case 'shredded':
      return save.totalShredded;
    case 'baskets':
      return save.totalBaskets;
    case 'airdrops':
      return save.totalAirdrops;
    case 'summit':
      return save.summitReached;
    case 'bots':
      return save.bots.length;
    case 'combo':
      return save.bestCombo;
    case 'ducks':
      return save.ducksBooped;
    case 'gear':
      return Object.values(save.gear).filter(Boolean).length;
    case 'lifetimeCash':
      return save.lifetimeCash;
  }
}

export function getActiveGoalSnapshot(save: SaveData): ActiveGoalSnapshot | null {
  for (const goal of GOAL_DEFS) {
    if (save.completedGoals.includes(goal.id)) continue;
    return {
      id: goal.id,
      title: goal.title,
      current: Math.min(goal.target, Math.floor(getGoalMetricValue(save, goal.metric))),
      target: goal.target,
      reward: goal.reward,
    };
  }
  return null;
}

export function isLaserInSweetSpot(laserPos: number, sweetMin: number, sweetMax: number): boolean {
  return laserPos >= sweetMin && laserPos <= sweetMax;
}

export function generateBarcodeDigits(seed: number): string {
  const a = Math.abs(Math.floor(seed * 7919 + 104729)) % 9000 + 1000;
  const b = Math.abs(Math.floor(seed * 6131 + 29173)) % 9000 + 1000;
  const c = Math.abs(Math.floor(seed * 4127 + 84731)) % 9000 + 1000;
  return `${a} ${b} ${c}`;
}

/**
 * Returns walkable climb elevation (meters) on the colossal 1M receipt mountain.
 * Returns 0 on the open concrete bay floor outside the pallet/mound radius.
 */
export function getPileElevationAt(
  x: number,
  z: number,
  pileX: number,
  pileZ: number,
  radius = MOUND_RADIUS,
  peakHeight = MOUND_PEAK_HEIGHT,
): number {
  const dx = x - pileX;
  const dz = z - pileZ;
  const r = Math.hypot(dx, dz);
  if (r >= radius) return 0;
  const normR = r / radius;
  return Math.max(0, Math.pow(Math.cos(normR * Math.PI * 0.5), 0.72) * peakHeight);
}

/**
 * Pure push impulse when the player walks into a loose receipt sheet.
 */
export function computePushImpulse(
  px: number,
  pz: number,
  pvx: number,
  pvz: number,
  rx: number,
  rz: number,
  pushRadius = 1.25,
): { ix: number; iy: number; iz: number } | null {
  const dx = rx - px;
  const dz = rz - pz;
  const dist = Math.hypot(dx, dz);
  if (dist >= pushRadius || dist < 0.0001) return null;
  const nx = dx / dist;
  const nz = dz / dist;
  const strength = 1 - dist / pushRadius;
  const playerSpeed = Math.hypot(pvx, pvz);
  const mag = 3.6 + playerSpeed * 1.05;
  return {
    ix: (nx * mag + pvx * 0.4) * strength,
    iy: (1.55 + playerSpeed * 0.28) * strength,
    iz: (nz * mag + pvz * 0.4) * strength,
  };
}

export function pickReceiptTier(
  rng: () => number = Math.random,
  vipBoost = false,
  vipChanceBonus = 0,
): ReceiptTier {
  if (vipBoost) {
    const roll = rng();
    const vipCut = Math.min(0.42, 0.14 + vipChanceBonus * 0.8);
    const hwCut = Math.min(0.76, vipCut + 0.3);
    if (roll < vipCut) return 'vip_gold';
    if (roll < hwCut) return 'hardware';
    if (roll < 0.88) return 'grocery';
    return 'standard';
  }
  const extraVip = Math.min(0.28, vipChanceBonus);
  if (extraVip > 0 && rng() < extraVip) {
    return rng() < 0.38 ? 'vip_gold' : 'hardware';
  }
  const list = Object.values(RECEIPT_TIERS);
  let total = 0;
  for (const r of list) total += r.spawnChance;
  let roll = rng() * total;
  for (const r of list) {
    roll -= r.spawnChance;
    if (roll <= 0) return r.tier;
  }
  return 'standard';
}

export function formatMoney(amount: number): string {
  const n = Math.floor(amount);
  if (n >= 1_000_000_000) return `$${(n / 1_000_000_000).toFixed(2)}B`;
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 10_000) return `$${(n / 1_000).toFixed(1)}K`;
  return `$${n.toLocaleString()}`;
}

export function formatCount(amount: number): string {
  return Math.max(0, Math.floor(amount)).toLocaleString('en-US');
}

export function sanitizeSaveData(raw: unknown): SaveData {
  const base = createDefaultSave();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Partial<SaveData>;

  const num = (v: unknown, fallback = 0) =>
    typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : fallback;

  const upgrades = { ...base.upgrades };
  if (obj.upgrades && typeof obj.upgrades === 'object') {
    for (const def of UPGRADE_DEFS) {
      const lvl = (obj.upgrades as Record<string, unknown>)[def.id];
      upgrades[def.id] = Math.min(def.maxLevel, Math.floor(num(lvl, 0)));
    }
  }

  const gear = createDefaultGear();
  if (obj.gear && typeof obj.gear === 'object') {
    for (const def of GEAR_DEFS) {
      gear[def.id] = Boolean((obj.gear as Record<string, unknown>)[def.id]);
    }
  }

  const validKinds = new Set<BotKind>(['picker', 'scanner', 'runner', 'shredder', 'drone']);
  const bots: SavedBot[] = [];
  const counts: Record<BotKind, number> = { picker: 0, scanner: 0, runner: 0, shredder: 0, drone: 0 };
  if (Array.isArray(obj.bots)) {
    for (const entry of obj.bots) {
      if (!entry || typeof entry !== 'object') continue;
      const e = entry as { kind?: unknown; order?: unknown };
      if (typeof e.kind !== 'string' || !validKinds.has(e.kind as BotKind)) continue;
      const kind = e.kind as BotKind;
      if (counts[kind] >= MAX_BOTS_PER_KIND) continue;
      counts[kind]++;
      const def = getBotDef(kind);
      bots.push({
        kind,
        order: isValidBotOrder(kind, e.order) ? e.order : def.defaultOrder,
      });
    }
  }

  const validGoalIds = new Set(GOAL_DEFS.map((g) => g.id));
  const completedGoals: string[] = [];
  if (Array.isArray(obj.completedGoals)) {
    for (const id of obj.completedGoals) {
      if (typeof id === 'string' && validGoalIds.has(id) && !completedGoals.includes(id)) {
        completedGoals.push(id);
      }
    }
  }

  return {
    version: 4,
    cash: num(obj.cash, 0),
    lifetimeCash: num(obj.lifetimeCash, 0),
    totalScanned: Math.floor(num(obj.totalScanned, 0)),
    totalShredded: Math.floor(num(obj.totalShredded, 0)),
    totalBaskets: Math.floor(num(obj.totalBaskets, 0)),
    bestBasketStreak: Math.floor(num(obj.bestBasketStreak, 0)),
    totalAirdrops: Math.floor(num(obj.totalAirdrops, 0)),
    ducksBooped: Math.floor(num(obj.ducksBooped, 0)),
    summitReached: Math.floor(num(obj.summitReached, 0)),
    bestCombo: Math.floor(num(obj.bestCombo, 0)),
    completedGoals,
    pileRemaining: Math.min(PILE_TOTAL, Math.floor(num(obj.pileRemaining, PILE_TOTAL))),
    upgrades,
    gear,
    bots,
    muted: Boolean(obj.muted),
    musicMuted: Boolean(obj.musicMuted),
  };
}
