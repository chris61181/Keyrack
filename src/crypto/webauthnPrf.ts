import type { BiometricWrapRecord, KdfParams } from '../types/crypto';
import {
  IV_BYTES,
  base64ToBytes,
  base64UrlToBytes,
  bytesToBase64,
  bytesToBase64Url,
  deriveVaultKey,
  randomBytes,
} from './webcrypto';

const HKDF_INFO = new TextEncoder().encode('Keyrack-WebAuthn-PRF-Wrap-v1');

function toArrayBuffer(source: BufferSource): ArrayBuffer {
  if (source instanceof ArrayBuffer) {
    return source.slice(0);
  }
  const view = new Uint8Array(source.buffer, source.byteOffset, source.byteLength);
  const copy = new Uint8Array(new ArrayBuffer(view.byteLength));
  copy.set(view);
  return copy.buffer;
}

export interface BiometricSupportStatus {
  available: boolean;
  reason?: string;
}

export class BiometricPrfError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BiometricPrfError';
  }
}

export async function checkBiometricSupport(): Promise<BiometricSupportStatus> {
  if (typeof window === 'undefined' || !window.isSecureContext) {
    return {
      available: false,
      reason: 'Biometric unlock requires a secure context (HTTPS or localhost).',
    };
  }
  if (typeof window.PublicKeyCredential === 'undefined' || !navigator.credentials) {
    return {
      available: false,
      reason: 'WebAuthn is not supported in this browser.',
    };
  }

  try {
    const hasPlatformAuth =
      await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    if (!hasPlatformAuth) {
      return {
        available: false,
        reason: 'No built-in platform authenticator (fingerprint / Windows Hello) was detected.',
      };
    }
    return { available: true };
  } catch {
    return {
      available: false,
      reason: 'Unable to query platform authenticator availability.',
    };
  }
}

async function derivePrfKek(
  prfOutput: ArrayBuffer,
  hkdfSalt: Uint8Array<ArrayBuffer>,
): Promise<CryptoKey> {
  const subtle = globalThis.crypto.subtle;
  const hkdfMaterial = await subtle.importKey('raw', prfOutput, 'HKDF', false, ['deriveKey']);

  return subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: hkdfSalt,
      info: HKDF_INFO,
    },
    hkdfMaterial,
    {
      name: 'AES-GCM',
      length: 256,
    },
    false,
    ['wrapKey', 'unwrapKey'],
  );
}

async function evaluatePrfAssertion(
  credentialIdBytes: Uint8Array<ArrayBuffer>,
  prfSalt: Uint8Array<ArrayBuffer>,
): Promise<ArrayBuffer> {
  const challenge = randomBytes(32);
  const assertion = (await navigator.credentials.get({
    publicKey: {
      challenge,
      rpId: window.location.hostname,
      allowCredentials: [
        {
          id: credentialIdBytes,
          type: 'public-key',
          transports: ['internal'],
        },
      ],
      userVerification: 'required',
      timeout: 60_000,
      extensions: {
        prf: {
          eval: {
            first: prfSalt,
          },
        },
      },
    },
  })) as PublicKeyCredential | null;

  if (!assertion) {
    throw new BiometricPrfError('Biometric verification was cancelled.');
  }

  const ext = assertion.getClientExtensionResults();
  const prfFirst = ext.prf?.results?.first;
  if (!prfFirst) {
    throw new BiometricPrfError(
      'Your authenticator does not support the WebAuthn PRF extension required for local key unwrapping.',
    );
  }
  return toArrayBuffer(prfFirst);
}

/**
 * Enrolls a platform passkey with WebAuthn PRF and wraps the vault AES-256-GCM key.
 * Re-derives an extractable key strictly for the duration of wrapKey(), then discards it.
 */
export async function enrollBiometricUnlock(
  passphrase: string,
  kdf: KdfParams,
): Promise<BiometricWrapRecord> {
  const support = await checkBiometricSupport();
  if (!support.available) {
    throw new BiometricPrfError(support.reason ?? 'Biometric unlock is not available.');
  }

  const prfSalt = randomBytes(32);
  const challenge = randomBytes(32);
  const userId = randomBytes(16);

  const credential = (await navigator.credentials.create({
    publicKey: {
      challenge,
      rp: {
        name: 'Keyrack',
        id: window.location.hostname,
      },
      user: {
        id: userId,
        name: 'keyrack-local-vault',
        displayName: 'Keyrack Local Vault',
      },
      pubKeyCredParams: [
        { alg: -7, type: 'public-key' },
        { alg: -257, type: 'public-key' },
      ],
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        residentKey: 'preferred',
        userVerification: 'required',
      },
      timeout: 60_000,
      extensions: {
        prf: {
          eval: {
            first: prfSalt,
          },
        },
      },
    },
  })) as PublicKeyCredential | null;

  if (!credential) {
    throw new BiometricPrfError('Passkey creation was cancelled.');
  }

  const rawId = new Uint8Array(credential.rawId.slice(0));
  const createExt = credential.getClientExtensionResults();

  let prfOutput: ArrayBuffer | undefined = createExt.prf?.results?.first
    ? toArrayBuffer(createExt.prf.results.first)
    : undefined;

  if (!prfOutput) {
    if (createExt.prf?.enabled === false) {
      throw new BiometricPrfError(
        'This device/browser does not support the WebAuthn PRF extension. Use your Master Passphrase instead.',
      );
    }
    // Standard WebAuthn L3 flow: create() indicates enabled=true, get() evaluates PRF.
    prfOutput = await evaluatePrfAssertion(rawId, prfSalt);
  }

  const hkdfSalt = randomBytes(16);
  const wrapIv = randomBytes(IV_BYTES);
  const kek = await derivePrfKek(prfOutput, hkdfSalt);

  const vaultSalt = base64ToBytes(kdf.salt);
  const extractableVaultKey = await deriveVaultKey(passphrase, vaultSalt, kdf.iterations, true);

  const wrappedKeyBuffer = await globalThis.crypto.subtle.wrapKey(
    'raw',
    extractableVaultKey,
    kek,
    {
      name: 'AES-GCM',
      iv: wrapIv,
    },
  );

  return {
    id: 'primary',
    credentialId: bytesToBase64Url(rawId),
    prfSalt: bytesToBase64(prfSalt),
    hkdfSalt: bytesToBase64(hkdfSalt),
    wrapIv: bytesToBase64(wrapIv),
    wrappedKey: bytesToBase64(new Uint8Array(wrappedKeyBuffer)),
    createdAt: new Date().toISOString(),
  };
}

/**
 * Unwraps the non-extractable AES-256-GCM vault key using a previously enrolled
 * WebAuthn PRF platform credential.
 */
export async function unlockWithBiometrics(record: BiometricWrapRecord): Promise<CryptoKey> {
  const credentialIdBytes = base64UrlToBytes(record.credentialId);
  const prfSalt = base64ToBytes(record.prfSalt);
  const hkdfSalt = base64ToBytes(record.hkdfSalt);
  const wrapIv = base64ToBytes(record.wrapIv);
  const wrappedKey = base64ToBytes(record.wrappedKey);

  const prfOutput = await evaluatePrfAssertion(credentialIdBytes, prfSalt);
  const kek = await derivePrfKek(prfOutput, hkdfSalt);

  return globalThis.crypto.subtle.unwrapKey(
    'raw',
    wrappedKey,
    kek,
    {
      name: 'AES-GCM',
      iv: wrapIv,
    },
    {
      name: 'AES-GCM',
      length: 256,
    },
    false,
    ['encrypt', 'decrypt'],
  );
}
