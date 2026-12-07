import { describe, expect, it } from 'vitest';
import {
  PBKDF2_ITERATIONS,
  base64ToBytes,
  createEmptyVaultPayload,
  createEncryptedVault,
  decryptVault,
  decryptVaultWithPassphrase,
  encryptVault,
  isValidEncryptedEnvelope,
} from '../src/crypto/webcrypto';
import { computeSshFingerprint } from '../src/crypto/sshFingerprint';

describe('Keyrack Web Crypto engine', () => {
  it('encrypts and decrypts a vault with PBKDF2-SHA256 (600k iterations) and AES-256-GCM', async () => {
    const payload = createEmptyVaultPayload(5);
    payload.items.push({
      id: 'dummy-api-1',
      type: 'api_key',
      label: 'Dummy Gemini Key',
      provider: 'Google AI',
      environment: 'dev',
      tags: ['ai', 'test'],
      createdAt: '2026-12-06T00:00:00.000Z',
      updatedAt: '2026-12-06T00:00:00.000Z',
      notes: 'Dummy test entry',
      apiKey: 'AIzaSy-DUMMY-KEY-1234567890',
      envVarName: 'GEMINI_API_KEY',
      projectOrAccount: 'dummy-project',
    });

    const { envelope, key } = await createEncryptedVault(
      payload,
      'correct-horse-battery-staple-99!',
    );

    expect(envelope.version).toBe(1);
    expect(envelope.kdf.alg).toBe('PBKDF2');
    expect(envelope.kdf.hash).toBe('SHA-256');
    expect(envelope.kdf.iterations).toBe(PBKDF2_ITERATIONS);
    expect(base64ToBytes(envelope.kdf.salt).byteLength).toBe(16);
    expect(base64ToBytes(envelope.iv).byteLength).toBe(12);
    expect(isValidEncryptedEnvelope(envelope)).toBe(true);

    // Ensure plaintext secret never appears inside the serialized envelope
    const rawJson = JSON.stringify(envelope);
    expect(rawJson).not.toContain('AIzaSy-DUMMY-KEY-1234567890');
    expect(rawJson).not.toContain('Dummy Gemini Key');

    // Decrypt with derived key
    const decryptedDirect = await decryptVault(envelope, key);
    expect(decryptedDirect.items).toHaveLength(1);
    expect(decryptedDirect.items[0].label).toBe('Dummy Gemini Key');

    // Decrypt from scratch with Master Passphrase
    const { payload: decryptedPass } = await decryptVaultWithPassphrase(
      envelope,
      'correct-horse-battery-staple-99!',
    );
    expect(decryptedPass).toEqual(payload);
  }, 15_000);

  it('generates a fresh 12-byte IV on every save', async () => {
    const payload = createEmptyVaultPayload(5);
    const { envelope: first, key } = await createEncryptedVault(
      payload,
      'dummy-passphrase-for-iv-test',
      100_000,
    );
    const second = await encryptVault(payload, key, first.kdf);

    expect(second.iv).not.toBe(first.iv);
    expect(second.ciphertext).not.toBe(first.ciphertext);
    expect(base64ToBytes(second.iv).byteLength).toBe(12);
  });

  it('rejects wrong passphrases and tampered envelope metadata (AAD)', async () => {
    const payload = createEmptyVaultPayload(5);
    const { envelope, key } = await createEncryptedVault(
      payload,
      'original-dummy-passphrase',
      100_000,
    );

    await expect(
      decryptVaultWithPassphrase(envelope, 'wrong-dummy-passphrase'),
    ).rejects.toThrow();

    // Tamper KDF iterations (bound in AES-GCM AAD)
    const tampered = {
      ...envelope,
      kdf: {
        ...envelope.kdf,
        iterations: 100_001,
      },
    };
    await expect(decryptVault(tampered, key)).rejects.toThrow();
  });

  it('validates encrypted envelope schemas strictly', () => {
    expect(isValidEncryptedEnvelope(null)).toBe(false);
    expect(isValidEncryptedEnvelope({ version: 2 })).toBe(false);
    expect(
      isValidEncryptedEnvelope({
        version: 1,
        kdf: { alg: 'PBKDF2', hash: 'SHA-256', iterations: 5000, salt: 'AAAAAAAAAAAAAAAAAAAAAA==' },
        iv: 'AAAAAAAAAAAAAAAA',
        ciphertext: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==',
      }),
    ).toBe(false);
  });

  it('computes SHA-256 OpenSSH fingerprints locally via Web Crypto', async () => {
    const dummyPub =
      'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl dummy@test';
    const fp = await computeSshFingerprint(dummyPub);
    expect(fp).toMatch(/^SHA256:[A-Za-z0-9+/]{43}$/);
  });
});
