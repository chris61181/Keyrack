import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { createEmptyVaultPayload, createEncryptedVault } from '../src/crypto/webcrypto';
import {
  clearBiometricRecord,
  clearVault,
  hasVault,
  loadBiometricRecord,
  loadVaultEnvelope,
  saveBiometricRecord,
  saveVaultEnvelope,
} from '../src/storage/idb';

describe('IndexedDB encrypted storage', () => {
  it('stores and retrieves only encrypted envelopes and biometric wrap records', async () => {
    await clearVault();
    await clearBiometricRecord();

    expect(await hasVault()).toBe(false);
    expect(await loadVaultEnvelope()).toBeNull();

    const payload = createEmptyVaultPayload(5);
    const { envelope } = await createEncryptedVault(payload, 'dummy-idb-passphrase', 100_000);

    await saveVaultEnvelope(envelope);
    expect(await hasVault()).toBe(true);

    const loaded = await loadVaultEnvelope();
    expect(loaded).toEqual(envelope);

    const bio = {
      id: 'primary' as const,
      credentialId: 'dummyCredId',
      prfSalt: 'AAAA',
      hkdfSalt: 'BBBB',
      wrapIv: 'CCCC',
      wrappedKey: 'DDDD',
      createdAt: '2026-12-06T00:00:00.000Z',
    };
    await saveBiometricRecord(bio);
    expect(await loadBiometricRecord()).toEqual(bio);

    await clearBiometricRecord();
    expect(await loadBiometricRecord()).toBeNull();

    await clearVault();
    expect(await hasVault()).toBe(false);
  });
});
