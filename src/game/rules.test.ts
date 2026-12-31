import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_BOTS_PER_KIND,
  MOUND_PEAK_HEIGHT,
  MOUND_RADIUS,
  PILE_TOTAL,
  STORE_WIDTH,
  calculateReceiptScanValue,
  calculateShredPayout,
  computePushImpulse,
  computeStats,
  createDefaultGear,
  createDefaultSave,
  formatCount,
  formatMoney,
  getActiveGoalSnapshot,
  getBotCost,
  getPileElevationAt,
  getUpgradeCost,
  isLaserInSweetSpot,
  isValidBotOrder,
  pickReceiptTier,
  rollMysteryCrate,
  sanitizeSaveData,
} from './rules';

test('cathedral factory is scaled for colossal 14.8m 1,000,000 climbable receipt mountain', () => {
  assert.ok(STORE_WIDTH >= 80);
  assert.equal(PILE_TOTAL, 1_000_000);
  assert.ok(MOUND_RADIUS >= 16);
  assert.ok(MOUND_PEAK_HEIGHT >= 14);
  const hCenter = getPileElevationAt(-21.5, -2.5, -21.5, -2.5, MOUND_RADIUS, MOUND_PEAK_HEIGHT);
  const hMid = getPileElevationAt(-21.5 + MOUND_RADIUS * 0.5, -2.5, -21.5, -2.5, MOUND_RADIUS, MOUND_PEAK_HEIGHT);
  const hFloor = getPileElevationAt(0, -2.5, -21.5, -2.5, MOUND_RADIUS, MOUND_PEAK_HEIGHT);
  assert.ok(hCenter >= 14);
  assert.ok(hMid > 6 && hMid < hCenter);
  assert.equal(hFloor, 0);

  const push = computePushImpulse(0, 0, 5, 0, 0.5, 0, 1.25);
  assert.ok(push !== null && push.ix > 0 && push.iy > 0);
  assert.equal(computePushImpulse(0, 0, 5, 0, 3.0, 0, 1.25), null);
});

test('upgrade and bot costs scale monotonically including new shredder/drone bots', () => {
  const c0 = getUpgradeCost('shredder_power', 0);
  const c1 = getUpgradeCost('shredder_power', 1);
  assert.ok(c1 > c0);
  assert.equal(getUpgradeCost('magnet_reach', 99), Infinity);

  const b0 = getBotCost('drone', 0);
  const b1 = getBotCost('drone', 1);
  assert.ok(b1 > b0);
  assert.equal(getBotCost('shredder', MAX_BOTS_PER_KIND), Infinity);
});

test('computeStats applies upgrades, gear bonuses, and espresso boost cleanly', () => {
  const base = createDefaultSave().upgrades;
  const s0 = computeStats(base);
  const sUp = computeStats(
    {
      ...base,
      carry_capacity: 2,
      grab_speed: 3,
      scan_speed: 3,
      receipt_value: 2,
      walk_speed: 2,
      magnet_reach: 2,
      shredder_power: 2,
      vip_radar: 2,
      jump_boost: 2,
    },
    { ...createDefaultGear(), pro_gloves: true, golden_scanner: true },
    true,
  );
  assert.equal(sUp.carryCapacity, s0.carryCapacity + 18); // +16 upgrade +2 pro_gloves
  assert.ok(sUp.grabRatePerSec > s0.grabRatePerSec);
  assert.ok(sUp.scanRatePerSec > s0.scanRatePerSec);
  assert.ok(sUp.valueMultiplier > s0.valueMultiplier * 1.5);
  assert.ok(sUp.walkSpeed > s0.walkSpeed * 1.4);
  assert.ok(sUp.grabReach > s0.grabReach);
  assert.ok(sUp.shredMultiplier > s0.shredMultiplier);
  assert.ok(sUp.vipChanceBonus > s0.vipChanceBonus);
  assert.ok(sUp.jumpVelocity > s0.jumpVelocity);
});

test('payouts support frenzy doubling, shredder pulp, and mystery crates', () => {
  assert.equal(calculateReceiptScanValue('standard', 1, 0, false, false), 1);
  assert.equal(calculateReceiptScanValue('standard', 1, 0, true, false), 2);
  assert.equal(calculateReceiptScanValue('vip_gold', 1, 0, false, true), 30);
  assert.equal(isLaserInSweetSpot(0.5, 0.36, 0.64), true);
  assert.equal(isLaserInSweetSpot(0.1, 0.36, 0.64), false);

  const shred = calculateShredPayout(['standard', 'hardware', 'vip_gold'], 1, false);
  const shredFrenzy = calculateShredPayout(['standard', 'hardware', 'vip_gold'], 1, true);
  assert.ok(shred >= 15);
  assert.ok(shredFrenzy >= shred * 1.9);

  const jackpot = rollMysteryCrate(() => 0.05);
  assert.equal(jackpot.kind, 'jackpot');
  assert.ok(jackpot.cash >= 180);
  const buff = rollMysteryCrate(() => 0.95);
  assert.equal(buff.kind, 'buff_frenzy');
});

test('tier picker supports VIP Hunt and formatting stays safe', () => {
  assert.equal(pickReceiptTier(() => 0.01), 'standard');
  assert.equal(pickReceiptTier(() => 0.99), 'vip_gold');
  assert.equal(pickReceiptTier(() => 0.05, true), 'vip_gold');
  assert.equal(formatMoney(450), '$450');
  assert.equal(formatMoney(12500), '$12.5K');
  assert.equal(formatMoney(2500000), '$2.50M');
  assert.equal(formatCount(1_000_000), '1,000,000');
});

test('save sanitization migrates older saves to v4 with new bots, gear, and goals', () => {
  assert.equal(isValidBotOrder('shredder', 'shred_pile'), true);
  assert.equal(isValidBotOrder('drone', 'orbit_hands'), true);
  assert.equal(isValidBotOrder('drone', 'scan_tray'), false);

  const clean = sanitizeSaveData({
    version: 3,
    cash: 320,
    totalScanned: 19.7,
    totalShredded: 5.2,
    pileRemaining: 999_800.4,
    upgrades: { carry_capacity: 999, bogus: 5, shredder_power: 2 },
    gear: { leaf_blower: true, nonexistent: true },
    bots: [
      { kind: 'picker', order: 'vip_hunt' },
      { kind: 'drone', order: 'orbit_hands' },
      { kind: 'shredder', order: 'bogus_order' },
      { kind: 'invalid', order: 'idle' },
    ],
    completedGoals: ['scan_10', 'fake_goal'],
    muted: true,
    musicMuted: false,
  });
  assert.equal(clean.version, 4);
  assert.equal(clean.cash, 320);
  assert.equal(clean.totalScanned, 19);
  assert.equal(clean.totalShredded, 5);
  assert.equal(clean.pileRemaining, 999_800);
  assert.equal(clean.upgrades.carry_capacity, 15);
  assert.equal(clean.upgrades.shredder_power, 2);
  assert.equal(clean.gear.leaf_blower, true);
  assert.equal(clean.gear.golden_scanner, false);
  assert.equal(clean.bots.length, 3);
  assert.equal(clean.bots[1].order, 'orbit_hands');
  assert.equal(clean.bots[2].order, 'shred_pile');
  const nextGoal = getActiveGoalSnapshot(clean);
  assert.ok(nextGoal && nextGoal.id === 'shred_8' && nextGoal.current === 5);
});
