import { useEffect, useMemo, useRef, useState } from 'react';
import { GameHUD } from './components/GameHUD';
import { PauseModal } from './components/PauseModal';
import { ShopPanel } from './components/ShopPanel';
import { TitleOverlay } from './components/TitleOverlay';
import { ReceiptGame3D } from './game/ReceiptGame3D';
import {
  BOT_DEFS,
  PILE_TOTAL,
  TRAY_CAPACITY,
  UPGRADE_DEFS,
  computeStats,
  createDefaultSave,
  getBotCost,
  getUpgradeCost,
} from './game/rules';
import type { BotKind, BotOrder, HudSnapshot, UpgradeId } from './game/types';

const DEFAULT_SAVE = createDefaultSave();

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  cash: 0,
  lifetimeCash: 0,
  cashPerSec: 0,
  totalScanned: 0,
  pileRemaining: PILE_TOTAL,
  pileTotal: PILE_TOTAL,
  receiptsHeld: 0,
  heldTiers: [],
  receiptCapacity: computeStats(DEFAULT_SAVE.upgrades).carryCapacity,
  receiptValue: 0,
  trayCount: 0,
  trayCapacity: TRAY_CAPACITY,
  handsFull: false,
  scanCombo: 0,
  nearPile: false,
  targetedReceiptTier: null,
  targetedReceiptName: null,
  atScanner: false,
  isScanning: false,
  activeScan: {
    active: false,
    source: 'hands',
    tier: 'standard',
    tierName: 'Store Receipt',
    baseValue: 1,
    barcodeDigits: '0482 1991 8401',
    laserPos: 0.5,
    sweetMin: 0.36,
    sweetMax: 0.64,
    lastResult: 'none',
    lastPayout: 0,
    remaining: 0,
    autoScan: false,
  },
  lastPickedTier: null,
  lastPickedSeq: 0,
  upgrades: { ...DEFAULT_SAVE.upgrades },
  bots: [],
  totalBots: 0,
  muted: false,
  musicMuted: false,
  stats: computeStats(DEFAULT_SAVE.upgrades),
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const gameRef = useRef<ReceiptGame3D | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [shopOpen, setShopOpen] = useState(false);
  const [shopTab, setShopTab] = useState<'upgrades' | 'bots'>('upgrades');

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const game = new ReceiptGame3D(mount, (snap) => {
      setHud(snap);
    });
    gameRef.current = game;
    return () => {
      game.dispose();
      gameRef.current = null;
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (shopOpen) {
          setShopOpen(false);
          return;
        }
        const phase = gameRef.current ? hud.phase : 'title';
        if (phase === 'playing') {
          gameRef.current?.pauseGame();
        } else if (phase === 'paused') {
          gameRef.current?.resumeGame();
        }
        return;
      }

      if (e.code === 'KeyU' && hud.phase === 'playing') {
        setShopTab('upgrades');
        setShopOpen((open) => !open);
        return;
      }

      if (e.code === 'KeyB' && hud.phase === 'playing') {
        setShopTab('bots');
        setShopOpen((open) => !open);
        return;
      }

      if ((e.code === 'Enter' || e.code === 'Space') && hud.phase === 'title') {
        e.preventDefault();
        gameRef.current?.startGame();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hud.phase, shopOpen]);

  const canAffordAnything = useMemo(() => {
    const up = UPGRADE_DEFS.some((u) => {
      const lvl = hud.upgrades[u.id] ?? 0;
      if (lvl >= u.maxLevel) return false;
      return hud.cash >= getUpgradeCost(u.id, lvl);
    });
    if (up) return true;
    return BOT_DEFS.some((b) => {
      const owned = hud.bots.filter((x) => x.kind === b.kind).length;
      if (owned >= b.maxCount) return false;
      return hud.cash >= getBotCost(b.kind, owned);
    });
  }, [hud.cash, hud.upgrades, hud.bots]);

  const handleOpenShop = (tab?: 'upgrades' | 'bots') => {
    if (tab) {
      setShopTab(tab);
      setShopOpen(true);
    } else {
      setShopOpen((open) => !open);
    }
  };

  const handlePlay = () => {
    setShopOpen(false);
    gameRef.current?.startGame();
  };

  const handleBuyUpgrade = (id: UpgradeId) => {
    gameRef.current?.buyUpgrade(id);
  };

  const handleBuyBot = (kind: BotKind) => {
    gameRef.current?.buyBot(kind);
  };

  const handleSetBotOrder = (botId: number, order: BotOrder) => {
    gameRef.current?.setBotOrder(botId, order);
  };

  const handleResetSave = () => {
    setShopOpen(false);
    gameRef.current?.resetSave();
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-slate-950 select-none">
      {/* Full-viewport 3D First-Person Receipt Hall */}
      <div ref={mountRef} className="fixed inset-0 h-full w-full" />

      {hud.phase === 'title' && (
        <TitleOverlay
          hasProgress={hud.lifetimeCash > 0 || hud.totalScanned > 0}
          lifetimeCash={hud.lifetimeCash}
          totalScanned={hud.totalScanned}
          onPlay={handlePlay}
        />
      )}

      {hud.phase === 'playing' && (
        <GameHUD
          hud={hud}
          canAffordAnything={canAffordAnything}
          onOpenShop={handleOpenShop}
          onToggleMute={() => gameRef.current?.toggleMute()}
          onToggleMusic={() => gameRef.current?.toggleMusic()}
          onPause={() => {
            setShopOpen(false);
            gameRef.current?.pauseGame();
          }}
          onPrimaryAction={() => gameRef.current?.triggerPrimaryAction()}
          onToggleAutoScan={() => gameRef.current?.toggleAutoScan()}
        />
      )}

      {hud.phase === 'playing' && shopOpen && (
        <ShopPanel
          hud={hud}
          activeTab={shopTab}
          onTabChange={setShopTab}
          onBuyUpgrade={handleBuyUpgrade}
          onBuyBot={handleBuyBot}
          onSetBotOrder={handleSetBotOrder}
          onClose={() => setShopOpen(false)}
        />
      )}

      {hud.phase === 'paused' && (
        <PauseModal
          cash={hud.cash}
          lifetimeCash={hud.lifetimeCash}
          totalScanned={hud.totalScanned}
          onResume={() => gameRef.current?.resumeGame()}
          onTitle={() => {
            setShopOpen(false);
            gameRef.current?.returnToTitle();
          }}
          onResetSave={handleResetSave}
        />
      )}
    </div>
  );
}
