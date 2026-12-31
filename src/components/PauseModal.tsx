import { Home, Play, RotateCcw } from 'lucide-react';
import { formatMoney } from '../game/rules';

interface PauseModalProps {
  cash: number;
  lifetimeCash: number;
  totalScanned: number;
  onResume: () => void;
  onTitle: () => void;
  onResetSave: () => void;
}

export function PauseModal({
  cash,
  lifetimeCash,
  totalScanned,
  onResume,
  onTitle,
  onResetSave,
}: PauseModalProps) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/75 p-4">
      <div className="w-full max-w-sm rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl">
        <h2 className="text-center font-mono text-2xl font-black tracking-wide text-white">
          SHIFT PAUSED
        </h2>

        <div className="mt-5 grid grid-cols-3 gap-2 rounded-xl border border-slate-800 bg-slate-950 p-3 text-center font-mono">
          <div>
            <div className="text-[10px] font-bold text-slate-400 uppercase">Cash</div>
            <div className="mt-0.5 text-sm font-black text-emerald-400 tabular-nums">
              {formatMoney(cash)}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-bold text-slate-400 uppercase">Lifetime</div>
            <div className="mt-0.5 text-sm font-black text-white tabular-nums">
              {formatMoney(lifetimeCash)}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-bold text-slate-400 uppercase">Scanned</div>
            <div className="mt-0.5 text-sm font-black text-amber-300 tabular-nums">
              {totalScanned.toLocaleString()}
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-emerald-400/70 bg-emerald-600 px-4 py-3 font-mono text-sm font-black text-white transition hover:bg-emerald-500"
          >
            <Play className="h-4 w-4 fill-white" />
            <span>RESUME SHIFT</span>
          </button>

          <button
            type="button"
            onClick={onTitle}
            className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 font-mono text-xs font-black text-slate-100 transition hover:bg-slate-700"
          >
            <Home className="h-4 w-4" />
            <span>TITLE SCREEN</span>
          </button>

          <button
            type="button"
            onClick={onResetSave}
            className="mt-1 flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-rose-500/40 bg-rose-950/60 px-4 py-2 font-mono text-xs font-bold text-rose-300 transition hover:bg-rose-900/70"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>RESET PROGRESS</span>
          </button>
        </div>
      </div>
    </div>
  );
}
