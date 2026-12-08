import { useState, type FormEvent } from 'react';
import {
  Eye,
  EyeOff,
  Fingerprint,
  Lock,
  ShieldCheck,
  Trash2,
  Unlock,
  WifiOff,
} from 'lucide-react';
import { useVault } from '../state/VaultContext';
import { BrandMark } from './BrandMark';

export function LockScreen() {
  const {
    unlockWithPassphrase,
    unlockBiometric,
    biometricEnrolled,
    biometricSupport,
    lockNotice,
    kdfInfo,
    wipeLocalVault,
  } = useVault();

  const [passphrase, setPassphrase] = useState('');
  const [showPassphrase, setShowPassphrase] = useState(false);
  const [busy, setBusy] = useState(false);
  const [bioBusy, setBioBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const handleUnlock = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!passphrase) return;

    setBusy(true);
    try {
      await unlockWithPassphrase(passphrase);
      setPassphrase('');
    } catch {
      setError('Incorrect Master Passphrase or corrupted vault envelope.');
    } finally {
      setBusy(false);
    }
  };

  const handleBiometricUnlock = async () => {
    setError(null);
    setBioBusy(true);
    try {
      await unlockBiometric();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Biometric unlock failed. Use your Master Passphrase instead.',
      );
    } finally {
      setBioBusy(false);
    }
  };

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="flex items-center justify-between">
          <BrandMark />
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#252A34] bg-[#111318] px-2.5 py-1 font-mono text-[11px] text-[#A3AEBF]">
            <WifiOff aria-hidden="true" className="h-3 w-3 text-emerald-400" />
            Offline Locked
          </span>
        </div>

        <section className="surface-panel space-y-5 rounded-2xl p-6 sm:p-7">
          <div className="flex items-start gap-3">
            <div
              aria-hidden="true"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#28303E] bg-[#141923] text-sky-400"
            >
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-[#F3F5F8]">
                Vault Locked
              </h1>
              <p className="text-xs text-[#A3AEBF]">
                Memory cleared. Authenticate locally to decrypt your credentials.
              </p>
            </div>
          </div>

          {lockNotice && (
            <div
              role="status"
              className="rounded-lg border border-sky-500/25 bg-sky-500/10 px-3 py-2 text-xs text-sky-200"
            >
              {lockNotice}
            </div>
          )}

          {biometricEnrolled && biometricSupport.available && (
            <div className="space-y-3">
              <button
                type="button"
                id="biometric-unlock-btn"
                onClick={() => void handleBiometricUnlock()}
                disabled={bioBusy || busy}
                className="flex min-h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-sky-400/35 bg-sky-400/10 px-4 py-3 text-sm font-medium text-sky-200 transition-colors hover:bg-sky-400/15 disabled:opacity-50"
              >
                <Fingerprint aria-hidden="true" className="h-5 w-5 text-sky-400" />
                {bioBusy ? 'Waiting for Biometric Verification…' : 'Unlock with Biometrics'}
              </button>
              <div className="flex items-center gap-3 text-[11px] text-[#8B95A8]">
                <div className="h-px flex-1 bg-[#222731]" />
                <span className="font-mono uppercase tracking-wider">or master passphrase</span>
                <div className="h-px flex-1 bg-[#222731]" />
              </div>
            </div>
          )}

          <form onSubmit={(e) => void handleUnlock(e)} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="unlock-passphrase"
                className="block text-xs font-medium text-[#CBD5E1]"
              >
                Master Passphrase
              </label>
              <div className="relative">
                <input
                  id="unlock-passphrase"
                  type={showPassphrase ? 'text' : 'password'}
                  value={passphrase}
                  onChange={(e) => setPassphrase(e.target.value)}
                  autoComplete="current-password"
                  autoFocus
                  placeholder="Enter your master passphrase"
                  className="input-hardware py-2.5 pl-3 pr-12 font-mono text-sm"
                  required
                />
                <button
                  type="button"
                  aria-pressed={showPassphrase}
                  onClick={() => setShowPassphrase((v) => !v)}
                  className="absolute right-0.5 top-1/2 flex min-h-10 min-w-10 -translate-y-1/2 items-center justify-center rounded-md text-[#94A0B4] hover:text-[#F3F5F8]"
                  aria-label={showPassphrase ? 'Hide passphrase' : 'Show passphrase'}
                >
                  {showPassphrase ? (
                    <EyeOff aria-hidden="true" className="h-4 w-4" />
                  ) : (
                    <Eye aria-hidden="true" className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {error && (
              <p
                role="alert"
                className="rounded-lg border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs text-red-200"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              id="unlock-vault-submit"
              disabled={busy || bioBusy}
              className="btn-primary flex min-h-11 w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm"
            >
              <Unlock aria-hidden="true" className="h-4 w-4" />
              {busy ? 'Decrypting Vault…' : 'Unlock Vault'}
            </button>
          </form>

          <div className="border-t border-[#1E232D] pt-4">
            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="min-h-9 rounded px-1 text-xs text-[#8B95A8] transition-colors hover:text-red-300"
              >
                Reset or restore a different vault…
              </button>
            ) : (
              <div className="space-y-2.5 rounded-lg border border-red-500/30 bg-red-500/5 p-3">
                <p className="text-xs text-red-200">
                  Permanently delete the encrypted local vault from this browser? Make sure you
                  have a <span className="font-mono">.enc.json</span> backup first.
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void wipeLocalVault()}
                    className="btn-danger inline-flex min-h-10 items-center gap-1.5 rounded-md px-3 py-1.5 text-xs sm:min-h-8"
                  >
                    <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                    Wipe Local Vault
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="btn-secondary min-h-10 rounded-md px-3 py-1.5 text-xs sm:min-h-8"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>

        <footer className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 font-mono text-[11px] text-[#8B95A8]">
          <span className="inline-flex items-center gap-1">
            <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5 text-sky-400/90" />
            AES-256-GCM
          </span>
          <span>
            {kdfInfo
              ? `${kdfInfo.alg}-${kdfInfo.hash} · ${kdfInfo.iterations.toLocaleString()}`
              : 'PBKDF2-SHA256'}
          </span>
          <span>0 Network Calls</span>
        </footer>
      </div>
    </main>
  );
}
