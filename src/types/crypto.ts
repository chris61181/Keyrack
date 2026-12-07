export interface KdfParams {
  alg: 'PBKDF2';
  hash: 'SHA-256';
  iterations: number;
  /** Standard base64 encoding of 16 random bytes */
  salt: string;
}

export interface EncryptedVaultEnvelope {
  version: 1;
  kdf: KdfParams;
  /** Standard base64 encoding of 12 random bytes */
  iv: string;
  /** Standard base64 encoding of AES-256-GCM ciphertext + 16-byte tag */
  ciphertext: string;
}

export interface VaultStorageRecord {
  id: 'primary';
  envelope: EncryptedVaultEnvelope;
}

export interface BiometricWrapRecord {
  id: 'primary';
  /** base64url encoded WebAuthn credential ID */
  credentialId: string;
  /** base64 encoded 32-byte random PRF evaluation salt */
  prfSalt: string;
  /** base64 encoded 16-byte HKDF salt */
  hkdfSalt: string;
  /** base64 encoded 12-byte AES-GCM wrap IV */
  wrapIv: string;
  /** base64 encoded AES-GCM wrapped raw 256-bit vault key */
  wrappedKey: string;
  createdAt: string;
}
