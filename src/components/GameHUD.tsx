import {
  Bot,
  Hand,
  Inbox,
  Layers,
  Music,
  Music2,
  Pause,
  ReceiptText,
  ScanBarcode,
  ShoppingBag,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { formatCount, formatMoney, isLaserInSweetSpot, RECEIPT_TIERS } from '../game/rules';
import type { HudSnapshot } from '../game/types';

interface GameHUDProps {
  hud: HudSnapshot;
  canAffordAnything: boolean;
  onOpenShop: (tab?: 'upgrades' | 'bots') => void;
  onToggleMute: () => void;
  onToggleMusic: () => void;
  onPause: () => void;
  onPrimaryAction: () => void;
  onToggleAutoScan: () => void;
}

export function GameHUD({
  hud,
  canAffordAnything,
  onOpenShop,
  onToggleMute,
  onToggleMusic,
  onPause,
  onPrimaryAction,
  onToggleAutoScan,
}: GameHUDProps) {
  const fillPct = Math.min(
    100,
    Math.round((hud.receiptsHeld / Math.max(1, hud.receiptCapacity)) * 100),
  );

  const canStartScan = hud.atScanner && (hud.receiptsHeld > 0 || hud.trayCount > 0);
  const showGrabPrompt = hud.nearPile && !hud.handsFull;
  const showFullPrompt = hud.handsFull && !hud.atScanner;
  const scan = hud.activeScan;
  const inSweetSpot = scan.active && isLaserInSweetSpot(scan.laserPos, scan.sweetMin, scan.sweetMax);

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3 sm:p-4">
      {/* Top Bar */}
      <div className="flex items-start justify-between gap-3">
        {/* Left: Cash + Exact Receipts Held + Drop Tray */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Cash Readout */}
          <div className="flex flex-col rounded-xl border border-emerald-400/35 bg-slate-950/90 px-4 py-2 shadow-lg">
            <span className="font-mono text-[10px] font-bold tracking-[0.18em] text-emerald-300/90 uppercase">
              Cash
            </span>
            <div className="flex items-baseline gap-2">
              <span
                id="hud-cash"
                className="font-mono text-2xl leading-none font-black text-white tabular-nums sm:text-3xl"
              >
                {formatMoney(hud.cash)}
              </span>
              {hud.cashPerSec > 0 && (
                <span className="font-mono text-xs font-bold text-emerald-400 tabular-nums">
                  +{formatMoney(hud.cashPerSec)}/s
                </span>
              )}
            </div>
          </div>

          {/* Exact Receipts in Hands Readout + mini tiered paper stack chips */}
          <div className="flex min-w-[196px] flex-col rounded-xl border border-stone-300/25 bg-slate-950/90 px-3.5 py-2 shadow-lg">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-mono text-[10px] font-bold tracking-[0.16em] text-amber-300 uppercase">
                <ReceiptText className="h-3.5 w-3.5" />
                In Hands
              </span>
              <span className="font-mono text-xs font-bold text-slate-300 tabular-nums">
                {hud.receiptsHeld > 0
                  ? `+${formatMoney(hud.receiptValue)}`
                  : `${hud.totalScanned} scanned`}
              </span>
            </div>
            <div className="mt-1 flex items-center gap-2">
              <span
                id="hud-held"
                className="font-mono text-base leading-none font-black text-stone-100 tabular-nums"
              >
                {hud.receiptsHeld}/{hud.receiptCapacity}
              </span>
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full transition-all duration-150 ${
                    hud.handsFull ? 'bg-amber-400' : 'bg-sky-400'
                  }`}
                  style={{ width: `${fillPct}%` }}
                />
              </div>
            </div>
            {/* Mini exact slip bar showing actual receipt tiers held */}
            {hud.heldTiers.length > 0 && (
              <div className="mt-1.5 flex items-center gap-0.5 overflow-hidden">
                {hud.heldTiers.slice(-14).map((tier, idx) => (
                  <span
                    key={`${idx}-${tier}`}
                    className="h-2 w-2.5 rounded-[2px] border border-slate-900/60"
                    style={{ backgroundColor: RECEIPT_TIERS[tier].paperColor }}
                    title={RECEIPT_TIERS[tier].name}
                  />
                ))}
                {hud.lastPickedTier && (
                  <span
                    key={hud.lastPickedSeq}
                    className="ml-1.5 truncate font-mono text-[9px] font-bold text-emerald-300"
                  >
                    +{RECEIPT_TIERS[hud.lastPickedTier].name}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Shared Counter Drop Tray indicator (for bot deliveries) */}
          {(hud.trayCount > 0 || hud.totalBots > 0) && (
            <div className="flex flex-col rounded-xl border border-sky-400/30 bg-slate-950/90 px-3 py-2 shadow-lg">
              <span className="flex items-center gap-1 font-mono text-[10px] font-bold tracking-[0.14em] text-sky-300 uppercase">
                <Inbox className="h-3 w-3" />
                Tray
              </span>
              <span
                id="hud-tray"
                className="font-mono text-sm leading-tight font-black text-white tabular-nums"
              >
                {hud.trayCount}/{hud.trayCapacity}
              </span>
            </div>
          )}

          {/* 1M Pile Remaining Readout */}
          <div className="flex flex-col rounded-xl border border-amber-400/30 bg-slate-950/90 px-3.5 py-2 shadow-lg">
            <span className="flex items-center gap-1 font-mono text-[10px] font-bold tracking-[0.15em] text-amber-300/90 uppercase">
              <Layers className="h-3 w-3" />
              Pile
            </span>
            <span
              id="hud-pile-remaining"
              className="font-mono text-sm leading-tight font-black text-amber-100 tabular-nums sm:text-base"
            >
              {formatCount(hud.pileRemaining)}
            </span>
          </div>

          {/* Active Scan Combo badge */}
          {hud.scanCombo >= 2 && (
            <div className="rounded-xl border border-rose-400/40 bg-slate-950/90 px-3 py-2 font-mono text-xs font-black text-rose-300 shadow-lg tabular-nums">
              {hud.scanCombo}x STREAK
            </div>
          )}
        </div>

        {/* Right: Upgrades, Bots, Mute, Pause */}
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            id="hud-bots-btn"
            type="button"
            onClick={() => onOpenShop('bots')}
            className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-sky-400/45 bg-slate-950/90 px-3 py-2.5 font-mono text-xs font-black tracking-wider text-sky-200 uppercase shadow-lg transition hover:bg-slate-800"
          >
            <Bot className="h-4 w-4" />
            <span className="hidden sm:inline">Bots</span>
            {hud.totalBots > 0 && (
              <span className="rounded bg-sky-500/25 px-1.5 py-0.5 text-[10px] text-sky-200 tabular-nums">
                {hud.totalBots}
              </span>
            )}
          </button>

          <button
            id="hud-shop-btn"
            type="button"
            onClick={() => onOpenShop('upgrades')}
            className={`relative flex cursor-pointer items-center gap-2 rounded-xl border px-3.5 py-2.5 font-mono text-xs font-black tracking-wider uppercase shadow-lg transition ${
              canAffordAnything
                ? 'border-amber-300/80 bg-amber-500 text-slate-950 hover:bg-amber-400'
                : 'border-slate-700 bg-slate-950/90 text-slate-100 hover:bg-slate-800'
            }`}
          >
            <ShoppingBag className="h-4 w-4" />
            <span className="hidden sm:inline">Upgrades</span>
            <span className="rounded bg-black/20 px-1.5 py-0.5 text-[10px]">U</span>
          </button>

          <button
            id="hud-music-btn"
            type="button"
            onClick={onToggleMusic}
            aria-label={hud.musicMuted ? 'Unmute chill music' : 'Mute chill music'}
            title={hud.musicMuted ? 'Play chill music' : 'Mute chill music'}
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border border-slate-700 bg-slate-950/90 text-slate-200 shadow-lg transition hover:bg-slate-800"
          >
            {hud.musicMuted ? (
              <Music2 className="h-4 w-4 text-slate-500" />
            ) : (
              <Music className="h-4 w-4 text-emerald-300" />
            )}
          </button>

          <button
            id="hud-mute-btn"
            type="button"
            onClick={onToggleMute}
            aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border border-slate-700 bg-slate-950/90 text-slate-200 shadow-lg transition hover:bg-slate-800"
          >
            {hud.muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4" />}
          </button>

          <button
            id="hud-pause-btn"
            type="button"
            onClick={onPause}
            aria-label="Pause game"
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border border-slate-700 bg-slate-950/90 text-slate-200 shadow-lg transition hover:bg-slate-800"
          >
            <Pause className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Center: Static Subtle Crosshair Dot (highlights subtly when targeting a specific receipt) */}
      {!scan.active && (
        <div className="pointer-events-none fixed inset-0 flex items-center justify-center">
          <div
            className={`rounded-full transition-all duration-100 ${
              hud.targetedReceiptTier && !hud.handsFull
                ? 'h-3.5 w-3.5 border-2 border-amber-300 bg-white/95 shadow-[0_0_8px_rgba(252,211,77,0.7)]'
                : 'h-1.5 w-1.5 bg-white/85 ring-2 ring-slate-950/70'
            }`}
          />
        </div>
      )}

      {/* Bottom: Interactive Real Barcode Scanning Deck OR Contextual Action Prompt */}
      <div className="flex flex-col items-center gap-2 pb-1">
        {scan.active ? (
          <div
            id="scanner-deck"
            className="pointer-events-auto flex w-full max-w-md flex-col gap-2.5 rounded-2xl border-2 border-emerald-400/70 bg-slate-950/95 p-3.5 shadow-[0_18px_46px_rgba(2,6,23,0.75)]"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ScanBarcode className="h-4 w-4 text-emerald-400" />
                <span className="font-mono text-xs font-black tracking-wide text-white uppercase">
                  {scan.tierName}
                </span>
                <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-300 tabular-nums">
                  {scan.remaining} left
                </span>
              </div>
              <button
                id="autoscan-toggle-btn"
                type="button"
                onClick={onToggleAutoScan}
                className={`flex cursor-pointer items-center gap-1 rounded-lg border px-2 py-1 font-mono text-[10px] font-black uppercase transition ${
                  scan.autoScan
                    ? 'border-emerald-400 bg-emerald-600/30 text-emerald-200'
                    : 'border-slate-700 bg-slate-900 text-slate-400 hover:bg-slate-800'
                }`}
              >
                <Zap className="h-3 w-3" />
                Auto {scan.autoScan ? 'ON' : 'OFF'}
              </button>
            </div>

            {/* Paper Receipt Barcode Strip with Real Sweeping Red Laser */}
            <div
              className="relative h-16 w-full overflow-hidden rounded-xl border-2 border-stone-400/60"
              style={{ backgroundColor: RECEIPT_TIERS[scan.tier].paperColor }}
            >
              {/* Sweet-spot target zone */}
              <div
                className="absolute inset-y-0 border-x-2 border-emerald-500/80 bg-emerald-400/28"
                style={{
                  left: `${scan.sweetMin * 100}%`,
                  width: `${(scan.sweetMax - scan.sweetMin) * 100}%`,
                }}
              />
              {/* Printed Barcode Bars */}
              <div className="pointer-events-none absolute inset-x-4 top-2 bottom-5 flex items-stretch justify-between opacity-90">
                {[3, 1, 2, 4, 1, 3, 2, 1, 4, 2, 1, 3, 2, 4, 1, 2, 3, 1, 4, 2, 1, 3, 1, 2].map(
                  (w, idx) => (
                    <div
                      key={idx}
                      className="bg-slate-900"
                      style={{ width: `${w * 2.1}px` }}
                    />
                  ),
                )}
              </div>
              <div className="pointer-events-none absolute inset-x-0 bottom-0.5 text-center font-mono text-[10px] font-bold tracking-[0.26em] text-slate-800">
                {scan.barcodeDigits}
              </div>
              {/* Sweeping Optical Laser Beam */}
              <div
                className={`absolute inset-y-0 w-1.5 -translate-x-1/2 shadow-[0_0_12px_rgba(239,68,68,0.95)] ${
                  inSweetSpot ? 'bg-emerald-400 shadow-[0_0_14px_rgba(74,222,128,0.95)]' : 'bg-red-500'
                }`}
                style={{ left: `${scan.laserPos * 100}%` }}
              />
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="font-mono text-[11px] font-bold text-slate-300">
                {scan.lastResult === 'perfect' ? (
                  <span className="text-emerald-400">PERFECT 1.5x! +{formatMoney(scan.lastPayout)}</span>
                ) : scan.lastResult === 'good' ? (
                  <span className="text-sky-300">SCANNED +{formatMoney(scan.lastPayout)}</span>
                ) : (
                  <span>Hit the green zone for 1.5x!</span>
                )}
              </div>

              <button
                id="hud-action-btn"
                type="button"
                onClick={onPrimaryAction}
                className={`cursor-pointer rounded-xl border-2 px-4 py-2 font-mono text-xs font-black tracking-wide uppercase transition ${
                  inSweetSpot
                    ? 'border-emerald-200 bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                    : 'border-rose-300/70 bg-rose-600 text-white hover:bg-rose-500'
                }`}
              >
                [E / Space] Scan!
              </button>
            </div>
          </div>
        ) : canStartScan ? (
          <button
            id="hud-action-btn"
            type="button"
            onClick={onPrimaryAction}
            className="pointer-events-auto flex cursor-pointer items-center gap-2.5 rounded-2xl border-2 border-emerald-300/80 bg-emerald-600 px-6 py-3 font-mono text-sm font-black tracking-wide text-white shadow-[0_10px_28px_rgba(5,150,105,0.48)] transition hover:bg-emerald-500 active:translate-y-0.5"
          >
            <ScanBarcode className="h-5 w-5" />
            <span>
              [E] OPEN SCANNER ({hud.receiptsHeld > 0 ? `${hud.receiptsHeld} HELD` : `${hud.trayCount} TRAY`})
            </span>
          </button>
        ) : showGrabPrompt ? (
          <button
            id="hud-action-btn"
            type="button"
            onClick={onPrimaryAction}
            className="pointer-events-auto flex cursor-pointer items-center gap-2.5 rounded-2xl border-2 border-sky-300/80 bg-sky-600 px-6 py-3 font-mono text-sm font-black tracking-wide text-white shadow-[0_10px_28px_rgba(2,132,199,0.48)] transition hover:bg-sky-500 active:translate-y-0.5"
          >
            <Hand className="h-5 w-5" />
            <span>
              {hud.targetedReceiptTier && hud.targetedReceiptName
                ? `[E] TAKE ${hud.targetedReceiptName.toUpperCase()} ($${RECEIPT_TIERS[hud.targetedReceiptTier].baseValue})`
                : '[E] GRAB RECEIPT'}
            </span>
          </button>
        ) : showFullPrompt ? (
          <div className="rounded-xl border border-amber-300/60 bg-slate-950/92 px-4 py-2 font-mono text-xs font-black tracking-wide text-amber-300 shadow-lg">
            HANDS FULL ({hud.receiptsHeld}/{hud.receiptCapacity}) · WALK TO CENTER SCANNER
          </div>
        ) : (
          hud.receiptsHeld === 0 && (
            <div className="rounded-xl border border-slate-700/70 bg-slate-950/82 px-4 py-1.5 font-mono text-[11px] font-bold tracking-wide text-slate-200 shadow-md">
              1,000,000 RECEIPT MOUNTAIN · AIM &amp; PRESS [E]
            </div>
          )
        )}

        <div className="rounded-lg border border-slate-800/80 bg-slate-950/75 px-3 py-1 font-mono text-[10px] font-semibold tracking-wide text-slate-300">
          WASD Move · Space Jump · Drag / Q C Look · E Grab / Scan · U Upgrades &amp; Bots
        </div>
      </div>
    </div>
  );
}
