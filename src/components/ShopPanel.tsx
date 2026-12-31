import { Bot, ShoppingBag, X } from 'lucide-react';
import {
  BOT_DEFS,
  formatMoney,
  getBotCost,
  getBotDef,
  getUpgradeCost,
  UPGRADE_DEFS,
} from '../game/rules';
import type { BotKind, BotOrder, HudSnapshot, UpgradeId } from '../game/types';

interface ShopPanelProps {
  hud: HudSnapshot;
  activeTab: 'upgrades' | 'bots';
  onTabChange: (tab: 'upgrades' | 'bots') => void;
  onBuyUpgrade: (id: UpgradeId) => void;
  onBuyBot: (kind: BotKind) => void;
  onSetBotOrder: (botId: number, order: BotOrder) => void;
  onClose: () => void;
}

export function ShopPanel({
  hud,
  activeTab,
  onTabChange,
  onBuyUpgrade,
  onBuyBot,
  onSetBotOrder,
  onClose,
}: ShopPanelProps) {
  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/72 p-4"
      onClick={onClose}
    >
      <div
        id="shop-panel"
        className="flex max-h-[86vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div>
            <h2 className="font-mono text-lg font-black tracking-wide text-white">
              STORE UPGRADES &amp; BOTS
            </h2>
            <p className="font-mono text-xs font-semibold text-emerald-400 tabular-nums">
              Available Cash: {formatMoney(hud.cash)}
            </p>
          </div>
          <button
            id="shop-close-btn"
            type="button"
            onClick={onClose}
            aria-label="Close upgrades"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-slate-700 bg-slate-800 text-slate-200 transition hover:bg-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-2 border-b border-slate-800 bg-slate-950/50 px-5 py-2.5">
          <button
            id="tab-upgrades-btn"
            type="button"
            onClick={() => onTabChange('upgrades')}
            className={`flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 py-2 font-mono text-xs font-black uppercase transition ${
              activeTab === 'upgrades'
                ? 'border-emerald-400/70 bg-emerald-600/25 text-emerald-200'
                : 'border-slate-800 bg-slate-900 text-slate-400 hover:bg-slate-800'
            }`}
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            Player Upgrades
          </button>
          <button
            id="tab-bots-btn"
            type="button"
            onClick={() => onTabChange('bots')}
            className={`flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 py-2 font-mono text-xs font-black uppercase transition ${
              activeTab === 'bots'
                ? 'border-sky-400/70 bg-sky-600/25 text-sky-200'
                : 'border-slate-800 bg-slate-900 text-slate-400 hover:bg-slate-800'
            }`}
          >
            <Bot className="h-3.5 w-3.5" />
            Helper Bots ({hud.totalBots})
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5">
          {activeTab === 'upgrades' ? (
            <div className="flex flex-col gap-2.5">
              {UPGRADE_DEFS.map((def) => {
                const level = hud.upgrades[def.id] ?? 0;
                const maxed = level >= def.maxLevel;
                const cost = getUpgradeCost(def.id, level);
                const affordable = !maxed && hud.cash >= cost;

                return (
                  <div
                    key={def.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/85 px-4 py-3"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <div
                        className="h-8 w-1.5 shrink-0 rounded-full"
                        style={{ backgroundColor: def.accent }}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate font-mono text-sm font-black text-white">
                            {def.name}
                          </span>
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-300 tabular-nums">
                            LV {level}/{def.maxLevel}
                          </span>
                        </div>
                        <p className="text-xs text-slate-400">{def.shortDesc}</p>
                      </div>
                    </div>

                    <button
                      id={`buy-${def.id}`}
                      type="button"
                      disabled={!affordable}
                      onClick={() => onBuyUpgrade(def.id)}
                      className={`shrink-0 rounded-xl border px-3.5 py-2 font-mono text-xs font-black tabular-nums transition ${
                        maxed
                          ? 'cursor-default border-slate-700 bg-slate-800 text-slate-500'
                          : affordable
                            ? 'cursor-pointer border-emerald-400/70 bg-emerald-600 text-white hover:bg-emerald-500'
                            : 'cursor-not-allowed border-slate-800 bg-slate-900 text-slate-500'
                      }`}
                    >
                      {maxed ? 'MAXED' : formatMoney(cost)}
                    </button>
                  </div>
                );
              })}

              <div className="mt-2 flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-3.5 py-2 font-mono text-[11px] font-semibold text-slate-400 tabular-nums">
                <span>Hold: {hud.stats.carryCapacity}</span>
                <span>Grab: {hud.stats.grabRatePerSec.toFixed(1)}/s</span>
                <span>Scan: {hud.stats.scanRatePerSec.toFixed(1)}/s</span>
                <span>Pay: {hud.stats.valueMultiplier.toFixed(1)}x</span>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {/* Hire New Bots */}
              <div className="flex flex-col gap-2.5">
                <div className="font-mono text-[10px] font-bold tracking-[0.16em] text-slate-400 uppercase">
                  Hire Bots
                </div>
                {BOT_DEFS.map((def) => {
                  const owned = hud.bots.filter((b) => b.kind === def.kind).length;
                  const maxed = owned >= def.maxCount;
                  const cost = getBotCost(def.kind, owned);
                  const affordable = !maxed && hud.cash >= cost;

                  return (
                    <div
                      key={def.kind}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/85 px-4 py-3"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <div
                          className="h-9 w-1.5 shrink-0 rounded-full"
                          style={{ backgroundColor: def.accent }}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-sm font-black text-white">
                              {def.name}
                            </span>
                            <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-300 tabular-nums">
                              {owned}/{def.maxCount}
                            </span>
                          </div>
                          <p className="text-xs text-slate-400">{def.shortDesc}</p>
                        </div>
                      </div>

                      <button
                        id={`buy-bot-${def.kind}`}
                        type="button"
                        disabled={!affordable}
                        onClick={() => onBuyBot(def.kind)}
                        className={`shrink-0 rounded-xl border px-3.5 py-2 font-mono text-xs font-black tabular-nums transition ${
                          maxed
                            ? 'cursor-default border-slate-700 bg-slate-800 text-slate-500'
                            : affordable
                              ? 'cursor-pointer border-sky-400/70 bg-sky-600 text-white hover:bg-sky-500'
                              : 'cursor-not-allowed border-slate-800 bg-slate-900 text-slate-500'
                        }`}
                      >
                        {maxed ? 'MAX' : formatMoney(cost)}
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Active Hired Bot Orders */}
              {hud.bots.length > 0 && (
                <div className="flex flex-col gap-2.5 border-t border-slate-800 pt-3">
                  <div className="font-mono text-[10px] font-bold tracking-[0.16em] text-slate-400 uppercase">
                    Assign Bot Orders
                  </div>
                  {hud.bots.map((bot) => {
                    const def = getBotDef(bot.kind);
                    return (
                      <div
                        key={bot.id}
                        className="rounded-xl border border-slate-800 bg-slate-950/90 p-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className="h-2.5 w-2.5 rounded-full"
                              style={{ backgroundColor: def.accent }}
                            />
                            <span className="font-mono text-xs font-black text-white">
                              {bot.name}
                            </span>
                            <span className="font-mono text-[10px] font-semibold text-slate-400">
                              {bot.stateLabel}
                            </span>
                          </div>
                          {bot.kind !== 'scanner' && (
                            <span className="font-mono text-[10px] font-bold text-amber-300 tabular-nums">
                              {bot.carriedCount}/{bot.carryCap}
                            </span>
                          )}
                        </div>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {def.orders.map((opt) => {
                            const active = bot.order === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => onSetBotOrder(bot.id, opt.id)}
                                title={opt.shortDesc}
                                className={`cursor-pointer rounded-lg border px-2.5 py-1 font-mono text-[10px] font-bold transition ${
                                  active
                                    ? 'border-emerald-400 bg-emerald-600 text-white'
                                    : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
