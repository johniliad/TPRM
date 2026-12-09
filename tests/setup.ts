import 'fake-indexeddb/auto';
import '@testing-library/jest-dom/vitest';
import { createHash } from 'node:crypto';

// Node's WebCrypto resolves digests via the threadpool, which lets the fake
// IndexedDB transaction auto-commit before the awaited continuation runs
// (PrematureCommitError under Dexie.waitFor). A synchronous node:crypto digest
// resolves on the microtask queue so the transaction stays alive.
const subtle = globalThis.crypto?.subtle;
if (subtle) {
  Object.defineProperty(subtle, 'digest', {
    configurable: true,
    value: (algorithm: AlgorithmIdentifier, data: BufferSource): Promise<ArrayBuffer> => {
      const name = (typeof algorithm === 'string' ? algorithm : algorithm.name).toUpperCase();
      const nodeAlgorithm = { 'SHA-1': 'sha1', 'SHA-256': 'sha256', 'SHA-384': 'sha384', 'SHA-512': 'sha512' }[name];
      if (!nodeAlgorithm) return Promise.reject(new Error(`Unsupported digest algorithm: ${name}`));
      const view = data instanceof ArrayBuffer ? new Uint8Array(data) : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
      const digest = createHash(nodeAlgorithm).update(view).digest();
      return Promise.resolve(digest.buffer.slice(digest.byteOffset, digest.byteOffset + digest.byteLength));
    },
  });
}
