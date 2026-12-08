import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  Eye,
  EyeOff,
  FileUp,
  KeyRound,
  Lock,
  ShieldCheck,
  WifiOff,
} from 'lucide-react';
import { isValidEncryptedEnvelope } from '../crypto/webcrypto';
import { useVault } from '../state/VaultContext';
import type { EncryptedVaultEnvelope } from '../types/crypto';
import { evaluatePassphraseStrength } from '../utils/passphrase';
import { BrandMark } from './BrandMark';

export function OnboardingScreen() {
  const { createVault, importInitialBackup } = useVault();
  const [mode, setMode] = useState<'create' | 'restore'>('create');

  // Create vault state
  const [passphrase, setPassphrase] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassphrase, setShowPassphrase] = useState(false);

  // Restore backup state
  const [backupFileName, setBackupFileName] = useState<string | null>(null);
  const [backupEnvelope, setBackupEnvelope] = useState<EncryptedVaultEnvelope | null>(null);
  const [backupPassphrase, setBackupPassphrase] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const strength = evaluatePassphraseStrength(passphrase);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (passphrase.length < 8) {
      setError('Master passphrase must be at least 8 characters long.');
      return;
    }
    if (passphrase !== confirm) {
      setError('Passphrases do not match.');
      return;
    }

    setBusy(true);
    try {
      await createVault(passphrase);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to initialize vault.');
    } finally {
      setBusy(false);
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      if (!isValidEncryptedEnvelope(parsed)) {
        setError('Invalid backup file. Expected a Keyrack v1 .enc.json encrypted envelope.');
        setBackupEnvelope(null);
        setBackupFileName(null);
        return;
      }
      setBackupEnvelope(parsed);
      setBackupFileName(file.name);
    } catch {
      setError('Could not read backup file. Make sure it is valid JSON.');
      setBackupEnvelope(null);
      setBackupFileName(null);
    }
  };

  const handleRestore = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!backupEnvelope) {
      setError('Select a .enc.json backup file first.');
      return;
    }
    if (!backupPassphrase) {
      setError('Enter the backup Master Passphrase.');
      return;
    }
    setBusy(true);
    try {
      await importInitialBackup(backupEnvelope, backupPassphrase);
    } catch {
      setError('Decryption failed. Verify the Master Passphrase for this backup.');
    } finally {
      setBusy(false);
    }
  };

  const strengthBarColors = [
    'bg-[#222731]',
    'bg-red-500',
    'bg-amber-400',
    'bg-sky-400',
    'bg-emerald-400',
  ];

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="flex items-center justify-between">
          <BrandMark />
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#252A34] bg-[#111318] px-2.5 py-1 font-mono text-[11px] text-[#A3AEBF]">
            <WifiOff aria-hidden="true" className="h-3 w-3 text-emerald-400" />
            Zero-Server
          </span>
        </div>

        <section className="surface-panel rounded-2xl p-6 sm:p-7">
          <div className="mb-5 flex gap-1 rounded-lg border border-[#222731] bg-[#0C0E13] p-1">
            <button
              type="button"
              id="onboarding-tab-create"
              aria-pressed={mode === 'create'}
              onClick={() => {
                setMode('create');
                setError(null);
              }}
              className={`min-h-10 flex-1 rounded-md px-3 py-2 text-xs font-medium transition-colors sm:min-h-8 ${
                mode === 'create'
                  ? 'bg-[#1A1E27] text-[#F3F5F8] shadow-sm'
                  : 'text-[#94A0B4] hover:text-[#E2E8F0]'
              }`}
            >
              Create New Vault
            </button>
            <button
              type="button"
              id="onboarding-tab-restore"
              aria-pressed={mode === 'restore'}
              onClick={() => {
                setMode('restore');
                setError(null);
              }}
              className={`min-h-10 flex-1 rounded-md px-3 py-2 text-xs font-medium transition-colors sm:min-h-8 ${
                mode === 'restore'
                  ? 'bg-[#1A1E27] text-[#F3F5F8] shadow-sm'
                  : 'text-[#94A0B4] hover:text-[#E2E8F0]'
              }`}
            >
              Restore Backup
            </button>
          </div>

          {mode === 'create' ? (
            <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
              <div className="space-y-1">
                <h1 className="text-lg font-semibold tracking-tight text-[#F3F5F8]">
                  Initialize Local Vault
                </h1>
                <p className="text-xs leading-relaxed text-[#A3AEBF]">
                  Your secrets are encrypted locally with AES-256-GCM using a key derived via
                  PBKDF2-SHA256 (600,000 iterations).
                </p>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="create-passphrase"
                  className="block text-xs font-medium text-[#CBD5E1]"
                >
                  Master Passphrase
                </label>
                <div className="relative">
                  <input
                    id="create-passphrase"
                    type={showPassphrase ? 'text' : 'password'}
                    value={passphrase}
                    onChange={(e) => setPassphrase(e.target.value)}
                    autoComplete="new-password"
                    placeholder="Minimum 12 characters recommended"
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

                {/* Strength indicator (zero inline styles) */}
                <div className="space-y-1 pt-1">
                  <div className="grid grid-cols-4 gap-1.5" aria-hidden="true">
                    {[1, 2, 3, 4].map((step) => (
                      <div
                        key={step}
                        className={`h-1 rounded-full transition-colors ${
                          strength.score >= step
                            ? strengthBarColors[strength.score]
                            : 'bg-[#222731]'
                        }`}
                      />
                    ))}
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[#94A0B4]">{strength.hint}</span>
                    {strength.score > 0 && (
                      <span className="ml-2 shrink-0 font-mono text-[#CBD5E1]">
                        {strength.label}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="confirm-passphrase"
                  className="block text-xs font-medium text-[#CBD5E1]"
                >
                  Confirm Master Passphrase
                </label>
                <input
                  id="confirm-passphrase"
                  type={showPassphrase ? 'text' : 'password'}
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  autoComplete="new-password"
                  placeholder="Re-enter passphrase"
                  className="input-hardware px-3 py-2.5 font-mono text-sm"
                  required
                />
              </div>

              <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/25 bg-amber-500/5 p-3 text-[11px] leading-relaxed text-amber-200/95">
                <AlertTriangle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                <p>
                  No account or cloud recovery exists. If you forget this passphrase, encrypted
                  data in IndexedDB cannot be recovered.
                </p>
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
                id="create-vault-submit"
                disabled={busy}
                className="btn-primary flex min-h-11 w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm"
              >
                <Lock aria-hidden="true" className="h-4 w-4" />
                {busy ? 'Deriving 256-bit Key…' : 'Create Encrypted Vault'}
              </button>
            </form>
          ) : (
            <form onSubmit={(e) => void handleRestore(e)} className="space-y-4">
              <div className="space-y-1">
                <h1 className="text-lg font-semibold tracking-tight text-[#F3F5F8]">
                  Restore Encrypted Backup
                </h1>
                <p className="text-xs leading-relaxed text-[#A3AEBF]">
                  Import a portable <span className="font-mono text-[#CBD5E1]">.enc.json</span>{' '}
                  backup exported from Keyrack.
                </p>
              </div>

              <div>
                <input
                  ref={fileInputRef}
                  id="restore-backup-file"
                  type="file"
                  accept=".json,.enc.json,application/json"
                  onChange={(e) => void handleFileChange(e)}
                  className="sr-only"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[#343B49] bg-[#0C0E13] px-4 py-6 text-center transition-colors hover:border-sky-400/60 hover:bg-[#10141C]"
                >
                  <FileUp aria-hidden="true" className="h-5 w-5 text-sky-400" />
                  <span className="text-xs font-medium text-[#E2E8F0]">
                    {backupFileName ?? 'Select keyrack-YYYY-MM-DD.enc.json'}
                  </span>
                  <span className="font-mono text-[11px] text-[#8B95A8]">
                    {backupEnvelope
                      ? `Valid v1 envelope · ${backupEnvelope.kdf.iterations.toLocaleString()} PBKDF2 rounds`
                      : 'Verified locally before decrypting'}
                  </span>
                </button>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="restore-passphrase"
                  className="block text-xs font-medium text-[#CBD5E1]"
                >
                  Backup Master Passphrase
                </label>
                <input
                  id="restore-passphrase"
                  type="password"
                  value={backupPassphrase}
                  onChange={(e) => setBackupPassphrase(e.target.value)}
                  autoComplete="current-password"
                  placeholder="Enter passphrase for this backup"
                  className="input-hardware px-3 py-2.5 font-mono text-sm"
                  required
                />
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
                id="restore-vault-submit"
                disabled={busy || !backupEnvelope}
                className="btn-primary flex min-h-11 w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm"
              >
                <KeyRound aria-hidden="true" className="h-4 w-4" />
                {busy ? 'Decrypting Backup…' : 'Decrypt & Restore Vault'}
              </button>
            </form>
          )}
        </section>

        <footer className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 font-mono text-[11px] text-[#8B95A8]">
          <span className="inline-flex items-center gap-1">
            <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5 text-sky-400/90" />
            AES-256-GCM
          </span>
          <span>PBKDF2-SHA256 · 600k</span>
          <span>IndexedDB Local-Only</span>
        </footer>
      </div>
    </main>
  );
}
