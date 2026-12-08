import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  FileUp,
  Fingerprint,
  KeyRound,
  ShieldCheck,
  X,
} from 'lucide-react';
import { isValidEncryptedEnvelope } from '../crypto/webcrypto';
import { useDialogFocus } from '../state/useDialogFocus';
import { useVault } from '../state/VaultContext';
import type { EncryptedVaultEnvelope } from '../types/crypto';
import type { VaultPayload } from '../types/vault';
import { evaluatePassphraseStrength } from '../utils/passphrase';

interface SettingsBackupModalProps {
  onClose: () => void;
}

export function SettingsBackupModal({ onClose }: SettingsBackupModalProps) {
  const {
    vault,
    kdfInfo,
    biometricSupport,
    biometricEnrolled,
    updateSettings,
    enableBiometric,
    disableBiometric,
    changeMasterPassphrase,
    exportEncryptedBackup,
    verifyBackupEnvelope,
    applyBackupImport,
  } = useVault();

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const feedbackRef = useRef<HTMLDivElement | null>(null);
  useDialogFocus(dialogRef, onClose);

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Biometric enroll form
  const [bioPassphrase, setBioPassphrase] = useState('');
  const [bioBusy, setBioBusy] = useState(false);

  // Backup import state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importFileName, setImportFileName] = useState<string | null>(null);
  const [importEnvelope, setImportEnvelope] = useState<EncryptedVaultEnvelope | null>(null);
  const [importPassphrase, setImportPassphrase] = useState('');
  const [verifiedPayload, setVerifiedPayload] = useState<VaultPayload | null>(null);
  const [importBusy, setImportBusy] = useState(false);

  // Change passphrase form
  const [currentPass, setCurrentPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmNewPass, setConfirmNewPass] = useState('');
  const [passBusy, setPassBusy] = useState(false);

  useEffect(() => {
    if ((statusMessage || errorMessage) && feedbackRef.current) {
      feedbackRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      if (errorMessage) {
        feedbackRef.current.focus();
      }
    }
  }, [statusMessage, errorMessage]);

  if (!vault) return null;

  const newPassStrength = evaluatePassphraseStrength(newPass);

  const handleAutoLockChange = async (minutes: number) => {
    setErrorMessage(null);
    await updateSettings({ autoLockMinutes: minutes });
    setStatusMessage(
      minutes === 0
        ? 'Idle auto-lock disabled (manual Lock Now only).'
        : `Idle auto-lock updated to ${minutes} minute${minutes === 1 ? '' : 's'}.`,
    );
  };

  const handleEnrollBiometric = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    if (!bioPassphrase) return;

    setBioBusy(true);
    try {
      await enableBiometric(bioPassphrase);
      setBioPassphrase('');
      setStatusMessage(
        'Biometric quick-unlock enabled. Your vault key is now wrapped locally via WebAuthn PRF.',
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Biometric enrollment failed. Verify your Master Passphrase and browser PRF support.',
      );
    } finally {
      setBioBusy(false);
    }
  };

  const handleDisableBiometric = async () => {
    setErrorMessage(null);
    await disableBiometric();
    setStatusMessage('Biometric quick-unlock removed from this device.');
  };

  const handleExportBackup = async () => {
    setErrorMessage(null);
    try {
      const filename = await exportEncryptedBackup();
      setStatusMessage(`Exported raw encrypted backup: ${filename}`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Backup export failed.');
    }
  };

  const handleImportFileSelect = async (e: ChangeEvent<HTMLInputElement>) => {
    setErrorMessage(null);
    setStatusMessage(null);
    setVerifiedPayload(null);
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      if (!isValidEncryptedEnvelope(parsed)) {
        setErrorMessage('Invalid backup format. Expected a Keyrack v1 .enc.json envelope.');
        setImportEnvelope(null);
        setImportFileName(null);
        return;
      }
      setImportEnvelope(parsed);
      setImportFileName(file.name);
    } catch {
      setErrorMessage('Could not parse backup file as JSON.');
      setImportEnvelope(null);
      setImportFileName(null);
    }
  };

  const handleVerifyBackup = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    if (!importEnvelope || !importPassphrase) return;

    setImportBusy(true);
    try {
      const decrypted = await verifyBackupEnvelope(importEnvelope, importPassphrase);
      setVerifiedPayload(decrypted);
    } catch {
      setErrorMessage('Failed to decrypt backup. Check the backup Master Passphrase.');
      setVerifiedPayload(null);
    } finally {
      setImportBusy(false);
    }
  };

  const handleApplyImport = async (mode: 'merge' | 'replace') => {
    if (!verifiedPayload) return;
    setImportBusy(true);
    setErrorMessage(null);
    try {
      const summary = await applyBackupImport(verifiedPayload, mode);
      setStatusMessage(
        mode === 'merge'
          ? `Merged backup: ${summary.added} added, ${summary.updated} updated (${summary.total} total).`
          : `Replaced vault with ${summary.total} imported credentials.`,
      );
      setImportEnvelope(null);
      setImportFileName(null);
      setImportPassphrase('');
      setVerifiedPayload(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to apply imported backup.');
    } finally {
      setImportBusy(false);
    }
  };

  const handleChangePassphrase = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    if (newPass.length < 8) {
      setErrorMessage('New Master Passphrase must be at least 8 characters.');
      return;
    }
    if (newPass !== confirmNewPass) {
      setErrorMessage('New passphrases do not match.');
      return;
    }

    setPassBusy(true);
    try {
      await changeMasterPassphrase(currentPass, newPass);
      setCurrentPass('');
      setNewPass('');
      setConfirmNewPass('');
      setStatusMessage(
        'Master Passphrase rotated with a fresh salt and IV. Re-enroll biometrics if needed.',
      );
    } catch {
      setErrorMessage('Current Master Passphrase is incorrect.');
    } finally {
      setPassBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="surface-panel flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl focus:outline-none sm:rounded-2xl"
      >
        <div className="flex items-center justify-between border-b border-[#20252F] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <ShieldCheck aria-hidden="true" className="h-4 w-4 text-sky-400" />
            <h2 id="settings-modal-title" className="text-base font-semibold text-[#F3F5F8]">
              Vault Security & Backups
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings modal"
            className="flex min-h-10 min-w-10 items-center justify-center rounded-lg text-[#94A0B4] hover:bg-[#1A1E27] hover:text-[#F3F5F8]"
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5 pb-safe sm:pb-5">
          {statusMessage && (
            <div
              ref={feedbackRef}
              role="status"
              aria-live="polite"
              tabIndex={-1}
              className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200"
            >
              <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0 text-emerald-400" />
              <span>{statusMessage}</span>
            </div>
          )}

          {errorMessage && (
            <div
              ref={feedbackRef}
              role="alert"
              tabIndex={-1}
              className="rounded-xl border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200"
            >
              {errorMessage}
            </div>
          )}

          {/* 1. Portable Encrypted Backup */}
          <section className="space-y-3 rounded-xl border border-[#222731] bg-[#0D1016] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-[#F3F5F8]">
                  Portable Encrypted Backup
                </h3>
                <p className="mt-0.5 text-xs text-[#94A0B4]">
                  Exports the raw IndexedDB AES-256-GCM envelope as{' '}
                  <span className="font-mono text-[#CBD5E1]">keyrack-YYYY-MM-DD.enc.json</span>.
                </p>
              </div>
              <button
                type="button"
                id="export-backup-btn"
                data-dialog-initial-focus
                onClick={() => void handleExportBackup()}
                className="btn-primary inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs sm:min-h-8"
              >
                <Download aria-hidden="true" className="h-3.5 w-3.5" />
                Export .enc.json
              </button>
            </div>

            <div className="space-y-3 border-t border-[#1D222C] pt-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#CBD5E1]">
                  Import Encrypted Backup
                </span>
                <input
                  ref={fileInputRef}
                  id="import-backup-file"
                  type="file"
                  accept=".json,.enc.json,application/json"
                  onChange={(e) => void handleImportFileSelect(e)}
                  className="sr-only"
                />
                <button
                  type="button"
                  id="choose-import-backup-btn"
                  onClick={() => fileInputRef.current?.click()}
                  className="btn-secondary inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs sm:min-h-8"
                >
                  <FileUp aria-hidden="true" className="h-3.5 w-3.5 text-sky-400" />
                  {importFileName ?? 'Choose .enc.json File'}
                </button>
              </div>

              {importEnvelope && !verifiedPayload && (
                <form
                  onSubmit={(e) => void handleVerifyBackup(e)}
                  className="flex flex-col gap-2 sm:flex-row"
                >
                  <input
                    id="import-backup-passphrase"
                    type="password"
                    aria-label="Backup Master Passphrase"
                    value={importPassphrase}
                    onChange={(e) => setImportPassphrase(e.target.value)}
                    placeholder="Enter backup Master Passphrase to verify"
                    className="input-hardware flex-1 px-3 py-2 font-mono text-xs"
                    required
                  />
                  <button
                    type="submit"
                    id="verify-import-backup-btn"
                    disabled={importBusy}
                    className="btn-primary min-h-10 shrink-0 rounded-lg px-4 py-2 text-xs sm:min-h-8"
                  >
                    {importBusy ? 'Verifying…' : 'Verify Backup'}
                  </button>
                </form>
              )}

              {verifiedPayload && (
                <div className="space-y-3 rounded-xl border border-sky-400/35 bg-sky-400/10 p-3.5">
                  <div className="text-xs text-sky-100">
                    <p className="font-semibold">
                      Backup verified: {verifiedPayload.items.length} credential
                      {verifiedPayload.items.length === 1 ? '' : 's'} ready to import
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] text-sky-200/85">
                      {verifiedPayload.items.filter((i) => i.type === 'api_key').length} API Keys ·{' '}
                      {verifiedPayload.items.filter((i) => i.type === 'pat').length} PATs ·{' '}
                      {verifiedPayload.items.filter((i) => i.type === 'ssh_key').length} SSH Keys
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      id="import-merge-btn"
                      disabled={importBusy}
                      onClick={() => void handleApplyImport('merge')}
                      className="btn-primary min-h-10 rounded-lg px-3.5 py-1.5 text-xs sm:min-h-8"
                    >
                      Merge with Current Vault
                    </button>
                    <button
                      type="button"
                      id="import-replace-btn"
                      disabled={importBusy}
                      onClick={() => void handleApplyImport('replace')}
                      className="btn-danger min-h-10 rounded-lg px-3.5 py-1.5 text-xs sm:min-h-8"
                    >
                      Replace Entire Vault
                    </button>
                    <button
                      type="button"
                      onClick={() => setVerifiedPayload(null)}
                      className="btn-secondary min-h-10 rounded-lg px-3 py-1.5 text-xs sm:min-h-8"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* 2. Idle Auto-Lock */}
          <section className="space-y-3 rounded-xl border border-[#222731] bg-[#0D1016] p-4">
            <div className="flex items-center gap-2">
              <Clock aria-hidden="true" className="h-4 w-4 text-sky-400" />
              <h3 className="text-sm font-semibold text-[#F3F5F8]">Idle Auto-Lock Timeout</h3>
            </div>
            <p className="text-xs text-[#94A0B4]">
              Automatically wipes decrypted secrets from memory and returns to the lock screen.
            </p>
            <div className="flex flex-wrap gap-2">
              {[
                { label: '1 min', value: 1 },
                { label: '5 min (Default)', value: 5 },
                { label: '15 min', value: 15 },
                { label: '30 min', value: 30 },
                { label: 'Manual only', value: 0 },
              ].map((opt) => {
                const active = vault.settings.autoLockMinutes === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    id={`autolock-opt-${opt.value}`}
                    aria-pressed={active}
                    onClick={() => void handleAutoLockChange(opt.value)}
                    className={`min-h-10 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors sm:min-h-8 ${
                      active
                        ? 'border-sky-400/50 bg-sky-400/15 text-[#F3F5F8]'
                        : 'border-[#252A34] bg-[#13161E] text-[#A3AEBF] hover:text-[#F3F5F8]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* 3. Biometric Quick-Unlock (WebAuthn PRF) */}
          <section className="space-y-3 rounded-xl border border-[#222731] bg-[#0D1016] p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Fingerprint aria-hidden="true" className="h-4 w-4 text-sky-400" />
                <h3 className="text-sm font-semibold text-[#F3F5F8]">
                  Biometric Quick-Unlock (WebAuthn PRF)
                </h3>
              </div>
              <span
                className={`rounded-md border px-2 py-0.5 font-mono text-[10px] ${
                  biometricEnrolled
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                    : 'border-[#282E3B] bg-[#151820] text-[#94A0B4]'
                }`}
              >
                {biometricEnrolled ? 'ENROLLED' : 'DISABLED'}
              </span>
            </div>

            {!biometricSupport.available ? (
              <p className="text-xs leading-relaxed text-[#94A0B4]">
                {biometricSupport.reason ??
                  'Platform WebAuthn PRF is unavailable on this browser/device.'}{' '}
                Master Passphrase unlock remains fully active.
              </p>
            ) : biometricEnrolled ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-[#A3AEBF]">
                  Wrapped AES-256-GCM vault key is active for this device&apos;s fingerprint or
                  Windows Hello authenticator.
                </p>
                <button
                  type="button"
                  onClick={() => void handleDisableBiometric()}
                  className="btn-danger min-h-10 rounded-lg px-3 py-1.5 text-xs sm:min-h-8"
                >
                  Disable Biometrics
                </button>
              </div>
            ) : (
              <form onSubmit={(e) => void handleEnrollBiometric(e)} className="space-y-2.5">
                <p className="text-xs leading-relaxed text-[#94A0B4]">
                  Uses the WebAuthn PRF extension (Android Pixel Fingerprint / Windows Hello) to
                  locally wrap your vault key without storing your passphrase.
                </p>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="password"
                    aria-label="Confirm Master Passphrase to enroll biometrics"
                    value={bioPassphrase}
                    onChange={(e) => setBioPassphrase(e.target.value)}
                    placeholder="Confirm Master Passphrase to wrap key"
                    className="input-hardware flex-1 px-3 py-2 font-mono text-xs"
                    required
                  />
                  <button
                    type="submit"
                    disabled={bioBusy}
                    className="btn-secondary min-h-10 shrink-0 rounded-lg px-3.5 py-2 text-xs sm:min-h-8"
                  >
                    {bioBusy ? 'Enrolling…' : 'Enable Biometrics'}
                  </button>
                </div>
              </form>
            )}
          </section>

          {/* 4. Rotate Master Passphrase */}
          <section className="space-y-3 rounded-xl border border-[#222731] bg-[#0D1016] p-4">
            <div className="flex items-center gap-2">
              <KeyRound aria-hidden="true" className="h-4 w-4 text-sky-400" />
              <h3 className="text-sm font-semibold text-[#F3F5F8]">Change Master Passphrase</h3>
            </div>
            <form onSubmit={(e) => void handleChangePassphrase(e)} className="space-y-2.5">
              <input
                type="password"
                aria-label="Current Master Passphrase"
                autoComplete="current-password"
                value={currentPass}
                onChange={(e) => setCurrentPass(e.target.value)}
                placeholder="Current Master Passphrase"
                className="input-hardware px-3 py-2 font-mono text-xs"
                required
              />
              <div className="grid gap-2.5 sm:grid-cols-2">
                <input
                  type="password"
                  aria-label="New Master Passphrase"
                  autoComplete="new-password"
                  value={newPass}
                  onChange={(e) => setNewPass(e.target.value)}
                  placeholder="New Master Passphrase"
                  className="input-hardware px-3 py-2 font-mono text-xs"
                  required
                />
                <input
                  type="password"
                  aria-label="Confirm New Master Passphrase"
                  autoComplete="new-password"
                  value={confirmNewPass}
                  onChange={(e) => setConfirmNewPass(e.target.value)}
                  placeholder="Confirm New Passphrase"
                  className="input-hardware px-3 py-2 font-mono text-xs"
                  required
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="font-mono text-[11px] text-[#8B95A8]">
                  {newPass
                    ? `Strength: ${newPassStrength.label}`
                    : 'Generates fresh 16B salt & 12B IV'}
                </span>
                <button
                  type="submit"
                  disabled={passBusy}
                  className="btn-secondary min-h-10 rounded-lg px-3.5 py-1.5 text-xs sm:min-h-8"
                >
                  {passBusy ? 'Re-Encrypting…' : 'Rotate Passphrase'}
                </button>
              </div>
            </form>
          </section>

          {/* Crypto Diagnostic Strip */}
          {kdfInfo && (
            <div className="surface-recessed flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 font-mono text-[11px] text-[#8B95A8]">
              <span>Cipher: AES-256-GCM</span>
              <span>
                KDF: {kdfInfo.alg}-{kdfInfo.hash} ({kdfInfo.iterations.toLocaleString()})
              </span>
              <span>Envelope v1</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
