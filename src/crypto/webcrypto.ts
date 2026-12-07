import type { EncryptedVaultEnvelope, KdfParams } from '../types/crypto';
import type { VaultPayload } from '../types/vault';

export const PBKDF2_ITERATIONS = 600_000;
export const SALT_BYTES = 16;
export const IV_BYTES = 12;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

export function bytesToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function base64UrlToBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const padded = base64url.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return base64ToBytes(padded + '='.repeat(padLen));
}

export function randomBytes(length: number): Uint8Array<ArrayBuffer> {
  const buffer = new ArrayBuffer(length);
  const bytes = new Uint8Array(buffer);
  globalThis.crypto.getRandomValues(bytes);
  return bytes;
}

export function buildEnvelopeAad(version: number, kdf: KdfParams): Uint8Array<ArrayBuffer> {
  const aadText = `keyrack:v${version}:${kdf.alg}:${kdf.hash}:${kdf.iterations}:${kdf.salt}`;
  const encoded = textEncoder.encode(aadText);
  const buffer = new ArrayBuffer(encoded.byteLength);
  const copy = new Uint8Array(buffer);
  copy.set(encoded);
  return copy;
}

export async function deriveVaultKey(
  passphrase: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number = PBKDF2_ITERATIONS,
  extractable: boolean = false,
): Promise<CryptoKey> {
  const subtle = globalThis.crypto.subtle;
  const passphraseBytes = textEncoder.encode(passphrase);
  const keyMaterial = await subtle.importKey('raw', passphraseBytes, 'PBKDF2', false, [
    'deriveKey',
  ]);

  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    {
      name: 'AES-GCM',
      length: 256,
    },
    extractable,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptVault(
  payload: VaultPayload,
  key: CryptoKey,
  kdf: KdfParams,
): Promise<EncryptedVaultEnvelope> {
  const iv = randomBytes(IV_BYTES);
  const plaintext = textEncoder.encode(JSON.stringify(payload));
  const additionalData = buildEnvelopeAad(1, kdf);

  const encrypted = await globalThis.crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv,
      additionalData,
    },
    key,
    plaintext,
  );

  return {
    version: 1,
    kdf: { ...kdf },
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(encrypted)),
  };
}

export async function decryptVault(
  envelope: EncryptedVaultEnvelope,
  key: CryptoKey,
): Promise<VaultPayload> {
  const iv = base64ToBytes(envelope.iv);
  const ciphertext = base64ToBytes(envelope.ciphertext);
  const additionalData = buildEnvelopeAad(envelope.version, envelope.kdf);

  const decrypted = await globalThis.crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv,
      additionalData,
    },
    key,
    ciphertext,
  );

  const json = textDecoder.decode(decrypted);
  const parsed: unknown = JSON.parse(json);
  if (!isValidVaultPayload(parsed)) {
    throw new Error('Decrypted vault payload failed schema validation.');
  }
  return parsed;
}

export async function createEncryptedVault(
  payload: VaultPayload,
  passphrase: string,
  iterations: number = PBKDF2_ITERATIONS,
): Promise<{ envelope: EncryptedVaultEnvelope; key: CryptoKey }> {
  const saltBytes = randomBytes(SALT_BYTES);
  const kdf: KdfParams = {
    alg: 'PBKDF2',
    hash: 'SHA-256',
    iterations,
    salt: bytesToBase64(saltBytes),
  };
  const key = await deriveVaultKey(passphrase, saltBytes, iterations, false);
  const envelope = await encryptVault(payload, key, kdf);
  return { envelope, key };
}

export async function decryptVaultWithPassphrase(
  envelope: EncryptedVaultEnvelope,
  passphrase: string,
): Promise<{ payload: VaultPayload; key: CryptoKey }> {
  const saltBytes = base64ToBytes(envelope.kdf.salt);
  const key = await deriveVaultKey(passphrase, saltBytes, envelope.kdf.iterations, false);
  const payload = await decryptVault(envelope, key);
  return { payload, key };
}

export function isValidEncryptedEnvelope(value: unknown): value is EncryptedVaultEnvelope {
  if (!value || typeof value !== 'object') return false;
  const obj = value as Record<string, unknown>;
  if (obj.version !== 1) return false;
  if (typeof obj.iv !== 'string' || obj.iv.length === 0) return false;
  if (typeof obj.ciphertext !== 'string' || obj.ciphertext.length === 0) return false;
  if (!obj.kdf || typeof obj.kdf !== 'object') return false;

  const kdf = obj.kdf as Record<string, unknown>;
  if (kdf.alg !== 'PBKDF2') return false;
  if (kdf.hash !== 'SHA-256') return false;
  if (typeof kdf.iterations !== 'number' || !Number.isInteger(kdf.iterations) || kdf.iterations < 100_000) {
    return false;
  }
  if (typeof kdf.salt !== 'string' || kdf.salt.length === 0) return false;

  try {
    const saltBytes = base64ToBytes(kdf.salt);
    const ivBytes = base64ToBytes(obj.iv);
    const ctBytes = base64ToBytes(obj.ciphertext);
    return saltBytes.byteLength >= 16 && ivBytes.byteLength === IV_BYTES && ctBytes.byteLength > 16;
  } catch {
    return false;
  }
}

export function isValidVaultPayload(value: unknown): value is VaultPayload {
  if (!value || typeof value !== 'object') return false;
  const obj = value as Record<string, unknown>;
  if (obj.schemaVersion !== 1) return false;
  if (typeof obj.createdAt !== 'string' || typeof obj.updatedAt !== 'string') return false;
  if (!obj.settings || typeof obj.settings !== 'object') return false;
  const settings = obj.settings as Record<string, unknown>;
  if (typeof settings.autoLockMinutes !== 'number') return false;
  if (!Array.isArray(obj.items)) return false;
  return true;
}

export function createEmptyVaultPayload(autoLockMinutes = 5): VaultPayload {
  const now = new Date().toISOString();
  return {
    schemaVersion: 1,
    createdAt: now,
    updatedAt: now,
    settings: {
      autoLockMinutes,
    },
    items: [],
  };
}
