import { useEffect, useRef } from 'react';

export function useIdleLock(
  enabled: boolean,
  autoLockMinutes: number,
  onLock: () => void,
): void {
  const lastActivityRef = useRef<number>(Date.now());
  const onLockRef = useRef(onLock);
  onLockRef.current = onLock;

  useEffect(() => {
    if (!enabled || autoLockMinutes <= 0) {
      return;
    }

    const timeoutMs = autoLockMinutes * 60_000;
    lastActivityRef.current = Date.now();
    let lastRecorded = lastActivityRef.current;

    const recordActivity = () => {
      const now = Date.now();
      if (now - lastRecorded > 2000) {
        lastRecorded = now;
        lastActivityRef.current = now;
      }
    };

    const checkExpiry = () => {
      if (Date.now() - lastActivityRef.current >= timeoutMs) {
        onLockRef.current();
      }
    };

    const events: Array<keyof WindowEventMap> = [
      'pointerdown',
      'keydown',
      'touchstart',
      'scroll',
      'mousemove',
    ];

    for (const evt of events) {
      window.addEventListener(evt, recordActivity, { passive: true });
    }
    window.addEventListener('focus', checkExpiry);
    document.addEventListener('visibilitychange', checkExpiry);

    const intervalId = window.setInterval(checkExpiry, 10_000);

    return () => {
      for (const evt of events) {
        window.removeEventListener(evt, recordActivity);
      }
      window.removeEventListener('focus', checkExpiry);
      document.removeEventListener('visibilitychange', checkExpiry);
      window.clearInterval(intervalId);
    };
  }, [enabled, autoLockMinutes]);
}
