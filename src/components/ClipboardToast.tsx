import { CheckCircle2, ClipboardX, ShieldAlert, Timer } from 'lucide-react';
import { useVault } from '../state/VaultContext';

export function ClipboardToast() {
  const { clipboardState, clearClipboardNow } = useVault();

  if (clipboardState.mode === 'idle') return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex justify-center px-3 pb-safe"
    >
      <div className="pointer-events-auto mb-2 w-full max-w-md overflow-hidden rounded-xl border border-[#2C3340] bg-[#12151C]/95 shadow-2xl backdrop-blur-md">
        {clipboardState.mode === 'secret' && (
          <>
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <div
                  aria-hidden="true"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-300"
                >
                  <Timer className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-[#F3F5F8]">
                    Copied <span className="font-mono text-sky-300">{clipboardState.label}</span>
                  </p>
                  <p className="text-[11px] text-[#A3AEBF] tabular-nums">
                    {clipboardState.pendingFocusClear
                      ? clipboardState.message
                      : `Auto-clearing clipboard in ${clipboardState.secondsLeft}s`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                id="clipboard-clear-now-btn"
                onClick={clearClipboardNow}
                className="btn-secondary flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs sm:min-h-8 sm:px-2.5"
              >
                <ClipboardX aria-hidden="true" className="h-3.5 w-3.5 text-amber-300" />
                Clear Now
              </button>
            </div>
            <div aria-hidden="true" className="h-1 w-full bg-[#1C212C]">
              <div
                key={clipboardState.copySequence}
                className="clipboard-countdown-bar h-full w-full bg-amber-400"
              />
            </div>
          </>
        )}

        {clipboardState.mode === 'plain' && (
          <div className="flex items-center gap-2.5 px-4 py-3">
            <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0 text-emerald-400" />
            <p className="truncate text-xs font-medium text-[#E2E8F0]">
              {clipboardState.message}
            </p>
          </div>
        )}

        {clipboardState.mode === 'cleared' && (
          <div className="flex items-center gap-2.5 px-4 py-3">
            <ClipboardX aria-hidden="true" className="h-4 w-4 shrink-0 text-emerald-400" />
            <p className="text-xs font-medium text-emerald-300">
              {clipboardState.message ?? 'Clipboard cleared.'}
            </p>
          </div>
        )}

        {clipboardState.mode === 'error' && (
          <div className="flex items-center gap-2.5 px-4 py-3">
            <ShieldAlert aria-hidden="true" className="h-4 w-4 shrink-0 text-red-400" />
            <p className="text-xs font-medium text-red-300">{clipboardState.message}</p>
          </div>
        )}
      </div>
    </div>
  );
}
