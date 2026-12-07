import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { EncryptedVaultEnvelope, KdfParams } from '../types/crypto';
import type { CredentialItem, VaultPayload, VaultSettings } from '../types/vault';
import {
  createEmptyVaultPayload,
  createEncryptedVault,
  decryptVault,
  decryptVaultWithPassphrase,
  encryptVault,
} from '../crypto/webcrypto';
import {
  checkBiometricSupport,
  enrollBiometricUnlock,
  unlockWithBiometrics,
  type BiometricSupportStatus,
} from '../crypto/webauthnPrf';
import {
  clearBiometricRecord,
  clearVault,
  loadBiometricRecord,
  loadVaultEnvelope,
  saveBiometricRecord,
  saveVaultEnvelope,
} from '../storage/idb';
import {
  downloadTextFile,
  formatBackupFilename,
  mergeCredentialItems,
  serializeEncryptedBackup,
} from '../utils/exporters';
import { useClipboardGuard, type ClipboardState } from './useClipboardGuard';
import { useIdleLock } from './useIdleLock';

export type VaultStatus = 'loading' | 'onboarding' | 'locked' | 'unlocked';

interface VaultContextValue {
  status: VaultStatus;
  vault: VaultPayload | null;
  kdfInfo: KdfParams | null;
  lockNotice: string | null;
  biometricSupport: BiometricSupportStatus;
  biometricEnrolled: boolean;
  clipboardState: ClipboardState;
  copySecret: (value: string, label: string) => Promise<void>;
  copyPlain: (value: string, label: string) => Promise<void>;
  clearClipboardNow: () => void;
  createVault: (passphrase: string) => Promise<void>;
  importInitialBackup: (envelope: EncryptedVaultEnvelope, passphrase: string) => Promise<void>;
  unlockWithPassphrase: (passphrase: string) => Promise<void>;
  unlockBiometric: () => Promise<void>;
  lockNow: (notice?: string) => void;
  upsertCredential: (item: CredentialItem) => Promise<void>;
  deleteCredential: (id: string) => Promise<void>;
  updateSettings: (partial: Partial<VaultSettings>) => Promise<void>;
  changeMasterPassphrase: (currentPassphrase: string, newPassphrase: string) => Promise<void>;
  enableBiometric: (passphrase: string) => Promise<void>;
  disableBiometric: () => Promise<void>;
  exportEncryptedBackup: () => Promise<string>;
  verifyBackupEnvelope: (
    envelope: EncryptedVaultEnvelope,
    backupPassphrase: string,
  ) => Promise<VaultPayload>;
  applyBackupImport: (
    importedPayload: VaultPayload,
    mode: 'merge' | 'replace',
  ) => Promise<{ added: number; updated: number; total: number }>;
  wipeLocalVault: () => Promise<void>;
}

const VaultContext = createContext<VaultContextValue | null>(null);

export function VaultProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<VaultStatus>('loading');
  const [vault, setVault] = useState<VaultPayload | null>(null);
  const [kdfInfo, setKdfInfo] = useState<KdfParams | null>(null);
  const [lockNotice, setLockNotice] = useState<string | null>(null);
  const [biometricSupport, setBiometricSupport] = useState<BiometricSupportStatus>({
    available: false,
  });
  const [biometricEnrolled, setBiometricEnrolled] = useState(false);

  // Strictly volatile in-memory key reference (never serialized or placed in Web Storage)
  const vaultKeyRef = useRef<CryptoKey | null>(null);
  const kdfRef = useRef<KdfParams | null>(null);

  const { clipboardState, copySecret, copyPlain, clearNow, clearOnLock } = useClipboardGuard();

  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      try {
        const [envelope, bioRecord, bioSupport] = await Promise.all([
          loadVaultEnvelope(),
          loadBiometricRecord(),
          checkBiometricSupport(),
        ]);
        if (cancelled) return;

        setBiometricSupport(bioSupport);
        setBiometricEnrolled(bioRecord !== null);

        if (envelope) {
          kdfRef.current = envelope.kdf;
          setKdfInfo(envelope.kdf);
          setStatus('locked');
        } else {
          setStatus('onboarding');
        }
      } catch {
        if (!cancelled) {
          setStatus('onboarding');
        }
      }
    }

    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, []);

  const persistVault = useCallback(async (nextVault: VaultPayload) => {
    const key = vaultKeyRef.current;
    const kdf = kdfRef.current;
    if (!key || !kdf) {
      throw new Error('Vault is locked.');
    }

    const stamped: VaultPayload = {
      ...nextVault,
      updatedAt: new Date().toISOString(),
    };

    const envelope = await encryptVault(stamped, key, kdf);
    await saveVaultEnvelope(envelope);
    setVault(stamped);
  }, []);

  const lockNow = useCallback(
    (notice?: string) => {
      vaultKeyRef.current = null;
      setVault(null);
      clearOnLock();
      setLockNotice(notice ?? null);
      setStatus('locked');
    },
    [clearOnLock],
  );

  useIdleLock(
    status === 'unlocked',
    vault?.settings.autoLockMinutes ?? 5,
    () => lockNow('Vault auto-locked after period of inactivity.'),
  );

  const createVault = useCallback(async (passphrase: string) => {
    const initialPayload = createEmptyVaultPayload(5);
    const { envelope, key } = await createEncryptedVault(initialPayload, passphrase);
    await saveVaultEnvelope(envelope);
    await clearBiometricRecord();

    vaultKeyRef.current = key;
    kdfRef.current = envelope.kdf;
    setKdfInfo(envelope.kdf);
    setBiometricEnrolled(false);
    setLockNotice(null);
    setVault(initialPayload);
    setStatus('unlocked');
  }, []);

  const importInitialBackup = useCallback(
    async (envelope: EncryptedVaultEnvelope, passphrase: string) => {
      const { payload, key } = await decryptVaultWithPassphrase(envelope, passphrase);
      await saveVaultEnvelope(envelope);
      await clearBiometricRecord();

      vaultKeyRef.current = key;
      kdfRef.current = envelope.kdf;
      setKdfInfo(envelope.kdf);
      setBiometricEnrolled(false);
      setLockNotice(null);
      setVault(payload);
      setStatus('unlocked');
    },
    [],
  );

  const unlockWithPassphrase = useCallback(async (passphrase: string) => {
    const envelope = await loadVaultEnvelope();
    if (!envelope) {
      throw new Error('No local vault found.');
    }
    const { payload, key } = await decryptVaultWithPassphrase(envelope, passphrase);

    vaultKeyRef.current = key;
    kdfRef.current = envelope.kdf;
    setKdfInfo(envelope.kdf);
    setLockNotice(null);
    setVault(payload);
    setStatus('unlocked');
  }, []);

  const unlockBiometric = useCallback(async () => {
    const [envelope, bioRecord] = await Promise.all([
      loadVaultEnvelope(),
      loadBiometricRecord(),
    ]);
    if (!envelope || !bioRecord) {
      throw new Error('Biometric unlock is not configured on this device.');
    }
    const key = await unlockWithBiometrics(bioRecord);
    const payload = await decryptVault(envelope, key);

    vaultKeyRef.current = key;
    kdfRef.current = envelope.kdf;
    setKdfInfo(envelope.kdf);
    setLockNotice(null);
    setVault(payload);
    setStatus('unlocked');
  }, []);

  const upsertCredential = useCallback(
    async (item: CredentialItem) => {
      if (!vault) throw new Error('Vault is locked.');
      const exists = vault.items.some((existing) => existing.id === item.id);
      const nextItems = exists
        ? vault.items.map((existing) => (existing.id === item.id ? item : existing))
        : [item, ...vault.items];

      await persistVault({
        ...vault,
        items: nextItems,
      });
    },
    [persistVault, vault],
  );

  const deleteCredential = useCallback(
    async (id: string) => {
      if (!vault) throw new Error('Vault is locked.');
      const nextItems = vault.items.filter((item) => item.id !== id);
      await persistVault({
        ...vault,
        items: nextItems,
      });
    },
    [persistVault, vault],
  );

  const updateSettings = useCallback(
    async (partial: Partial<VaultSettings>) => {
      if (!vault) throw new Error('Vault is locked.');
      await persistVault({
        ...vault,
        settings: {
          ...vault.settings,
          ...partial,
        },
      });
    },
    [persistVault, vault],
  );

  const changeMasterPassphrase = useCallback(
    async (currentPassphrase: string, newPassphrase: string) => {
      if (!vault) throw new Error('Vault is locked.');
      const currentEnvelope = await loadVaultEnvelope();
      if (!currentEnvelope) throw new Error('No vault envelope stored.');

      // Verify current passphrase first
      await decryptVaultWithPassphrase(currentEnvelope, currentPassphrase);

      const stamped: VaultPayload = {
        ...vault,
        updatedAt: new Date().toISOString(),
      };
      const { envelope: newEnvelope, key: newKey } = await createEncryptedVault(
        stamped,
        newPassphrase,
      );

      await saveVaultEnvelope(newEnvelope);
      await clearBiometricRecord();

      vaultKeyRef.current = newKey;
      kdfRef.current = newEnvelope.kdf;
      setKdfInfo(newEnvelope.kdf);
      setBiometricEnrolled(false);
      setVault(stamped);
    },
    [vault],
  );

  const enableBiometric = useCallback(async (passphrase: string) => {
    const envelope = await loadVaultEnvelope();
    if (!envelope) throw new Error('No local vault found.');

    // Verify master passphrase before enrolling biometric wrap
    await decryptVaultWithPassphrase(envelope, passphrase);

    const record = await enrollBiometricUnlock(passphrase, envelope.kdf);
    await saveBiometricRecord(record);
    setBiometricEnrolled(true);
  }, []);

  const disableBiometric = useCallback(async () => {
    await clearBiometricRecord();
    setBiometricEnrolled(false);
  }, []);

  const exportEncryptedBackup = useCallback(async () => {
    const envelope = await loadVaultEnvelope();
    if (!envelope) throw new Error('No encrypted vault available to export.');
    const filename = formatBackupFilename();
    downloadTextFile(filename, serializeEncryptedBackup(envelope), 'application/json');
    return filename;
  }, []);

  const verifyBackupEnvelope = useCallback(
    async (envelope: EncryptedVaultEnvelope, backupPassphrase: string) => {
      const { payload } = await decryptVaultWithPassphrase(envelope, backupPassphrase);
      return payload;
    },
    [],
  );

  const applyBackupImport = useCallback(
    async (importedPayload: VaultPayload, mode: 'merge' | 'replace') => {
      if (!vault) throw new Error('Vault is locked.');

      if (mode === 'replace') {
        const nextVault: VaultPayload = {
          ...vault,
          items: importedPayload.items,
        };
        await persistVault(nextVault);
        return {
          added: importedPayload.items.length,
          updated: 0,
          total: importedPayload.items.length,
        };
      }

      const { merged, added, updated } = mergeCredentialItems(
        vault.items,
        importedPayload.items,
      );
      await persistVault({
        ...vault,
        items: merged,
      });
      return { added, updated, total: merged.length };
    },
    [persistVault, vault],
  );

  const wipeLocalVault = useCallback(async () => {
    await Promise.all([clearVault(), clearBiometricRecord()]);
    vaultKeyRef.current = null;
    kdfRef.current = null;
    setVault(null);
    setKdfInfo(null);
    setBiometricEnrolled(false);
    clearOnLock();
    setLockNotice(null);
    setStatus('onboarding');
  }, [clearOnLock]);

  return (
    <VaultContext.Provider
      value={{
        status,
        vault,
        kdfInfo,
        lockNotice,
        biometricSupport,
        biometricEnrolled,
        clipboardState,
        copySecret,
        copyPlain,
        clearClipboardNow: clearNow,
        createVault,
        importInitialBackup,
        unlockWithPassphrase,
        unlockBiometric,
        lockNow,
        upsertCredential,
        deleteCredential,
        updateSettings,
        changeMasterPassphrase,
        enableBiometric,
        disableBiometric,
        exportEncryptedBackup,
        verifyBackupEnvelope,
        applyBackupImport,
        wipeLocalVault,
      }}
    >
      {children}
    </VaultContext.Provider>
  );
}

export function useVault(): VaultContextValue {
  const ctx = useContext(VaultContext);
  if (!ctx) {
    throw new Error('useVault must be used within a VaultProvider');
  }
  return ctx;
}
