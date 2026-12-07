import { useCallback, useEffect, useRef, useState } from 'react';

export const CLIPBOARD_TTL_SECONDS = 30;

export interface ClipboardState {
  mode: 'idle' | 'secret' | 'plain' | 'cleared' | 'error';
  label: string;
  secondsLeft: number;
  copySequence: number;
  pendingFocusClear: boolean;
  message?: string;
}

const INITIAL_STATE: ClipboardState = {
  mode: 'idle',
  label: '',
  secondsLeft: 0,
  copySequence: 0,
  pendingFocusClear: false,
};

async function writeClipboardText(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  // Safe fallback for environments where clipboard API rejects without focus
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.className = 'sr-only';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    textarea.remove();
    return ok;
  } catch {
    return false;
  }
}

export function useClipboardGuard() {
  const [state, setState] = useState<ClipboardState>(INITIAL_STATE);
  const expiresAtRef = useRef<number | null>(null);
  const intervalRef = useRef<number | null>(null);
  const dismissTimeoutRef = useRef<number | null>(null);
  const pendingClearRef = useRef(false);
  const seqRef = useRef(0);

  const stopTimers = useCallback(() => {
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    if (dismissTimeoutRef.current !== null) {
      window.clearTimeout(dismissTimeoutRef.current);
      dismissTimeoutRef.current = null;
    }
  }, []);

  const performClipboardClear = useCallback(
    async (silent = false) => {
      stopTimers();
      expiresAtRef.current = null;

      if (typeof document !== 'undefined' && !document.hasFocus()) {
        pendingClearRef.current = true;
        if (!silent) {
          setState((prev) => ({
            ...prev,
            mode: 'secret',
            secondsLeft: 0,
            pendingFocusClear: true,
            message: 'Clipboard clear queued — return to window or click Clear Now.',
          }));
        }
        return;
      }

      pendingClearRef.current = false;
      await writeClipboardText('');

      if (silent) {
        setState(INITIAL_STATE);
        return;
      }

      setState((prev) => ({
        ...prev,
        mode: 'cleared',
        secondsLeft: 0,
        pendingFocusClear: false,
        message: 'Clipboard overwritten with empty string.',
      }));

      dismissTimeoutRef.current = window.setTimeout(() => {
        setState(INITIAL_STATE);
      }, 2400);
    },
    [stopTimers],
  );

  // If timer expired while tab was unfocused, clear immediately on focus return.
  useEffect(() => {
    const onFocusOrVisible = () => {
      if (pendingClearRef.current && document.visibilityState === 'visible') {
        void performClipboardClear(false);
      } else if (expiresAtRef.current !== null) {
        const remaining = Math.ceil((expiresAtRef.current - Date.now()) / 1000);
        if (remaining <= 0) {
          void performClipboardClear(false);
        }
      }
    };

    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);
    return () => {
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [performClipboardClear]);

  useEffect(() => {
    return () => {
      stopTimers();
    };
  }, [stopTimers]);

  const copySecret = useCallback(
    async (value: string, label: string) => {
      stopTimers();
      pendingClearRef.current = false;

      const ok = await writeClipboardText(value);
      if (!ok) {
        setState({
          mode: 'error',
          label,
          secondsLeft: 0,
          copySequence: ++seqRef.current,
          pendingFocusClear: false,
          message: 'Clipboard access was blocked by the browser.',
        });
        dismissTimeoutRef.current = window.setTimeout(() => setState(INITIAL_STATE), 3500);
        return;
      }

      const targetTime = Date.now() + CLIPBOARD_TTL_SECONDS * 1000;
      expiresAtRef.current = targetTime;
      const nextSeq = ++seqRef.current;

      setState({
        mode: 'secret',
        label,
        secondsLeft: CLIPBOARD_TTL_SECONDS,
        copySequence: nextSeq,
        pendingFocusClear: false,
      });

      intervalRef.current = window.setInterval(() => {
        if (expiresAtRef.current === null) return;
        const remaining = Math.ceil((expiresAtRef.current - Date.now()) / 1000);
        if (remaining <= 0) {
          void performClipboardClear(false);
        } else {
          setState((prev) =>
            prev.mode === 'secret' ? { ...prev, secondsLeft: remaining } : prev,
          );
        }
      }, 250);
    },
    [performClipboardClear, stopTimers],
  );

  const copyPlain = useCallback(
    async (value: string, label: string) => {
      // Do not disturb an active secret auto-clear timer; just copy non-secret if idle
      const ok = await writeClipboardText(value);
      if (!ok) {
        setState({
          mode: 'error',
          label,
          secondsLeft: 0,
          copySequence: ++seqRef.current,
          pendingFocusClear: false,
          message: 'Clipboard access was blocked by the browser.',
        });
        dismissTimeoutRef.current = window.setTimeout(() => setState(INITIAL_STATE), 3000);
        return;
      }

      stopTimers();
      expiresAtRef.current = null;
      pendingClearRef.current = false;

      setState({
        mode: 'plain',
        label,
        secondsLeft: 0,
        copySequence: ++seqRef.current,
        pendingFocusClear: false,
        message: `Copied ${label}`,
      });

      dismissTimeoutRef.current = window.setTimeout(() => {
        setState(INITIAL_STATE);
      }, 2600);
    },
    [stopTimers],
  );

  const clearNow = useCallback(() => {
    void performClipboardClear(false);
  }, [performClipboardClear]);

  const clearOnLock = useCallback(() => {
    if (expiresAtRef.current !== null || pendingClearRef.current) {
      void performClipboardClear(true);
    } else {
      stopTimers();
      setState(INITIAL_STATE);
    }
  }, [performClipboardClear, stopTimers]);

  return {
    clipboardState: state,
    copySecret,
    copyPlain,
    clearNow,
    clearOnLock,
  };
}
