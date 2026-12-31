import { Play } from 'lucide-react';
import { formatMoney } from '../game/rules';

interface TitleOverlayProps {
  hasProgress: boolean;
  lifetimeCash: number;
  totalScanned: number;
  onPlay: () => void;
}

export function TitleOverlay({
  hasProgress,
  lifetimeCash,
  totalScanned,
  onPlay,
}: TitleOverlayProps) {
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-between px-4 py-8 sm:py-11">
      {/* Top logo badge — clean matte card so the giant pile & scanner stay prominent */}
      <div className="flex flex-col items-center">
        <div className="flex items-center gap-4 rounded-2xl border border-stone-200/20 bg-slate-950/88 px-6 py-4 shadow-[0_20px_48px_rgba(2,6,23,0.62)]">
          {/* Receipt + red optical laser SVG emblem */}
          <svg
            width="52"
            height="58"
            viewBox="0 0 52 58"
            fill="none"
            aria-hidden="true"
            className="shrink-0 drop-shadow-[0_4px_10px_rgba(0,0,0,0.4)]"
          >
            <path
              d="M8 5L12.5 9L17 5L21.5 9L26 5L30.5 9L35 5L39.5 9L44 5V53L39.5 49L35 53L30.5 49L26 53L21.5 49L17 53L12.5 49L8 53V5Z"
              fill="#F5F0E3"
              stroke="#D6CEBC"
              strokeWidth="1.5"
            />
            <rect x="14" y="14" width="24" height="3" rx="1.5" fill="#1E293B" />
            <rect x="14" y="21" width="16" height="2" rx="1" fill="#64748B" />
            <rect x="33" y="21" width="5" height="2" rx="1" fill="#0F766E" />
            <rect x="14" y="26" width="14" height="2" rx="1" fill="#64748B" />
            <rect x="32" y="26" width="6" height="2" rx="1" fill="#0F766E" />
            {/* Barcode */}
            <rect x="15" y="34" width="2" height="10" fill="#0F172A" />
            <rect x="19" y="34" width="1" height="10" fill="#0F172A" />
            <rect x="22" y="34" width="3" height="10" fill="#0F172A" />
            <rect x="27" y="34" width="1.5" height="10" fill="#0F172A" />
            <rect x="30" y="34" width="2.5" height="10" fill="#0F172A" />
            <rect x="34.5" y="34" width="1" height="10" fill="#0F172A" />
            <rect x="37" y="34" width="1.5" height="10" fill="#0F172A" />
            {/* Red scanner laser beam across barcode */}
            <rect x="3" y="38" width="46" height="3" rx="1.5" fill="#EF4444" />
            <rect x="5" y="39" width="42" height="1" rx="0.5" fill="#FEE2E2" />
          </svg>

          <div className="flex flex-col">
            <h1 className="font-mono text-3xl font-black tracking-tight text-stone-100 sm:text-5xl">
              RECEIPT <span className="text-emerald-400">RUSH</span>
            </h1>
            <span className="mt-0.5 text-xs font-semibold tracking-[0.22em] text-amber-300 uppercase">
              First-Person Checkout Hall
            </span>
          </div>
        </div>

        {hasProgress && (
          <div className="mt-3 flex items-center gap-4 rounded-xl border border-emerald-400/25 bg-slate-950/88 px-4 py-1.5 font-mono text-xs font-bold text-slate-200 shadow-lg">
            <span>
              TOTAL <span className="text-emerald-300">{formatMoney(lifetimeCash)}</span>
            </span>
            <span className="text-slate-600">|</span>
            <span>
              SCANNED <span className="text-amber-300">{totalScanned.toLocaleString()}</span>
            </span>
          </div>
        )}
      </div>

      {/* Bottom play trigger & concise controls line */}
      <div className="pointer-events-auto flex flex-col items-center gap-3">
        <button
          id="play-btn"
          type="button"
          onClick={onPlay}
          className="group flex cursor-pointer items-center gap-3 rounded-2xl border-2 border-emerald-300/70 bg-emerald-600 px-10 py-4 font-mono text-xl font-black tracking-wider text-white shadow-[0_14px_34px_rgba(5,150,105,0.45)] transition hover:-translate-y-0.5 hover:bg-emerald-500 active:translate-y-0"
        >
          <Play className="h-6 w-6 fill-white" />
          <span>{hasProgress ? 'CONTINUE SHIFT' : 'START SHIFT'}</span>
        </button>

        <div className="rounded-xl border border-slate-700/70 bg-slate-950/86 px-4 py-2 font-mono text-[11px] font-semibold tracking-wide text-slate-200 shadow-md">
          <span className="text-amber-300">WASD</span> Move
          <span className="mx-2 text-slate-600">·</span>
          <span className="text-amber-300">Drag / Q C</span> Look
          <span className="mx-2 text-slate-600">·</span>
          <span className="text-emerald-300">E</span> Grab / Scan
          <span className="mx-2 text-slate-600">·</span>
          <span className="text-sky-300">U</span> Upgrades
        </div>
      </div>
    </div>
  );
}
