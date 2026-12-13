import { describe, expect, it } from 'vitest';
import { decryptText, encryptText, isEncryptedEnvelope } from '@/sync/crypto';

describe('sync envelope encryption', () => {
  it('round-trips plaintext through encrypt/decrypt', async () => {
    const plaintext = JSON.stringify({ workspace: 'test', records: [1, 2, 3], unicode: 'κόσμε — émigré' });
    const envelope = await encryptText(plaintext, 'correct horse battery staple');
    expect(isEncryptedEnvelope(envelope)).toBe(true);
    expect(envelope).not.toContain('workspace');
    expect(envelope).not.toContain(plaintext);
    const decrypted = await decryptText(envelope, 'correct horse battery staple');
    expect(decrypted).toBe(plaintext);
  });

  it('produces different envelopes for the same plaintext (random salt and iv)', async () => {
    const first = await encryptText('same input', 'passphrase');
    const second = await encryptText('same input', 'passphrase');
    expect(first).not.toBe(second);
  });

  it('rejects decryption with the wrong passphrase', async () => {
    const envelope = await encryptText('secret payload', 'right');
    await expect(decryptText(envelope, 'wrong')).rejects.toThrow('passphrase is wrong');
  });

  it('rejects malformed envelopes and non-envelopes', async () => {
    expect(isEncryptedEnvelope('{"plain": true}')).toBe(false);
    await expect(decryptText('TPRMENC1:only-two', 'x')).rejects.toThrow('Malformed');
    await expect(decryptText('{"plain": true}', 'x')).rejects.toThrow('Not an encrypted envelope');
  });
});
