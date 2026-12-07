import { base64ToBytes, bytesToBase64 } from './webcrypto';

/**
 * Computes an OpenSSH-style `SHA256:...` fingerprint from an OpenSSH public key string
 * (e.g. `ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAA... user@host`) using native Web Crypto.
 */
export async function computeSshFingerprint(publicKey: string): Promise<string | null> {
  const trimmed = publicKey.trim();
  if (!trimmed) return null;

  const parts = trimmed.split(/\s+/);
  // OpenSSH public keys have format: <key-type> <base64-blob> [optional comment]
  const base64Blob = parts.length >= 2 ? parts[1] : parts[0];
  if (!base64Blob) return null;

  try {
    const keyBytes = base64ToBytes(base64Blob);
    if (keyBytes.byteLength < 16) return null;
    const digest = await globalThis.crypto.subtle.digest('SHA-256', keyBytes);
    const b64 = bytesToBase64(new Uint8Array(digest)).replace(/=+$/, '');
    return `SHA256:${b64}`;
  } catch {
    return null;
  }
}
