import type {
  BiometricWrapRecord,
  EncryptedVaultEnvelope,
  VaultStorageRecord,
} from '../types/crypto';

const DB_NAME = 'keyrack-db';
const DB_VERSION = 1;
const VAULT_STORE = 'vault';
const BIOMETRIC_STORE = 'biometric';
const PRIMARY_KEY = 'primary';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = globalThis.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(VAULT_STORE)) {
        db.createObjectStore(VAULT_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(BIOMETRIC_STORE)) {
        db.createObjectStore(BIOMETRIC_STORE, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('Failed to open Keyrack IndexedDB storage.'));
  });
}

async function runTx<T>(
  storeName: string,
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    const req = action(store);

    let resultValue: T;
    req.onsuccess = () => {
      resultValue = req.result;
    };
    req.onerror = () => {
      reject(req.error ?? new Error(`IndexedDB request failed on store "${storeName}".`));
    };
    tx.oncomplete = () => {
      db.close();
      resolve(resultValue);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error(`IndexedDB transaction failed on store "${storeName}".`));
    };
    tx.onabort = () => {
      db.close();
      reject(tx.error ?? new Error(`IndexedDB transaction aborted on store "${storeName}".`));
    };
  });
}

export async function loadVaultEnvelope(): Promise<EncryptedVaultEnvelope | null> {
  const record = await runTx<VaultStorageRecord | undefined>(VAULT_STORE, 'readonly', (store) =>
    store.get(PRIMARY_KEY),
  );
  return record?.envelope ?? null;
}

export async function saveVaultEnvelope(envelope: EncryptedVaultEnvelope): Promise<void> {
  const record: VaultStorageRecord = {
    id: PRIMARY_KEY,
    envelope,
  };
  await runTx(VAULT_STORE, 'readwrite', (store) => store.put(record));
}

export async function hasVault(): Promise<boolean> {
  const envelope = await loadVaultEnvelope();
  return envelope !== null;
}

export async function clearVault(): Promise<void> {
  await runTx(VAULT_STORE, 'readwrite', (store) => store.delete(PRIMARY_KEY));
}

export async function loadBiometricRecord(): Promise<BiometricWrapRecord | null> {
  const record = await runTx<BiometricWrapRecord | undefined>(
    BIOMETRIC_STORE,
    'readonly',
    (store) => store.get(PRIMARY_KEY),
  );
  return record ?? null;
}

export async function saveBiometricRecord(record: BiometricWrapRecord): Promise<void> {
  await runTx(BIOMETRIC_STORE, 'readwrite', (store) => store.put(record));
}

export async function clearBiometricRecord(): Promise<void> {
  await runTx(BIOMETRIC_STORE, 'readwrite', (store) => store.delete(PRIMARY_KEY));
}
