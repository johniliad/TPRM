/**
 * Client-side encryption of sync envelopes (AES-GCM 256, key derived from a
 * user passphrase via PBKDF2). The server stores opaque envelopes already -
 * with encryption enabled it stores ciphertext it cannot read, closing the
 * honest limitation of unencrypted-at-rest sync payloads.
 *
 * Envelope format: TPRMENC1:<salt>:<iv>:<ciphertext> (all base64).
 * The passphrase NEVER leaves the browser and is never stored persistently -
 * session memory only. Wrong passphrases produce garbage that fails backup
 * validation, which the pull path surfaces honestly.
 */

const MAGIC = 'TPRMENC1';
const PBKDF2_ITERATIONS = 210_000;

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(text: string): Uint8Array {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

export function isEncryptedEnvelope(text: string): boolean {
  return text.startsWith(`${MAGIC}:`);
}

export async function deriveKey(passphrase: string, salt: Uint8Array): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: salt as unknown as BufferSource, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptText(plaintext: string, passphrase: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt);
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv as unknown as BufferSource }, key, new TextEncoder().encode(plaintext));
  return `${MAGIC}:${toBase64(salt)}:${toBase64(iv)}:${toBase64(new Uint8Array(ciphertext))}`;
}

export async function decryptText(envelope: string, passphrase: string): Promise<string> {
  if (!isEncryptedEnvelope(envelope)) throw new Error('Not an encrypted envelope');
  const parts = envelope.split(':');
  if (parts.length !== 4) throw new Error('Malformed encrypted envelope');
  const [, saltText, ivText, ciphertextText] = parts as [string, string, string, string];
  const key = await deriveKey(passphrase, fromBase64(saltText));
  try {
    const plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(ivText) as unknown as BufferSource }, key, fromBase64(ciphertextText) as unknown as BufferSource);
    return new TextDecoder().decode(plaintext);
  } catch {
    throw new Error('Decryption failed - the passphrase is wrong or the envelope is corrupted');
  }
}
