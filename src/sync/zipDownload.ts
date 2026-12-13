/**
 * Minimal dependency-free ZIP writer (STORE method, no compression) for
 * downloading all evidence files as one archive. STORE is sufficient:
 * evidence files are typically already-compressed formats.
 */

function crc32(bytes: Uint8Array): number {
  let table: Uint32Array | null = (crc32 as unknown as { table: Uint32Array | null }).table ?? null;
  if (!table) {
    table = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) {
      let c = n;
      for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c >>> 0;
    }
    (crc32 as unknown as { table: Uint32Array }).table = table;
  }
  let crc = 0xffffffff;
  for (const byte of bytes) crc = (table[(crc ^ byte) & 0xff] as number ^ (crc >>> 8)) >>> 0;
  return (crc ^ 0xffffffff) >>> 0;
}

export interface ZipEntry {
  name: string;
  data: Uint8Array<ArrayBuffer>;
}

export function buildZip(entries: readonly ZipEntry[]): Blob {
  const encoder = new TextEncoder();
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  const push16 = (view: DataView, at: number, value: number) => view.setUint16(at, value, true);
  const push32 = (view: DataView, at: number, value: number) => view.setUint32(at, value, true);

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name.replace(/[^\w.\-/ ]/g, '_'));
    const crc = crc32(entry.data);
    const local = new DataView(new ArrayBuffer(30));
    push32(local, 0, 0x04034b50);
    push16(local, 4, 20);
    push16(local, 6, 0x0800); // UTF-8 names
    push16(local, 8, 0); // STORE
    push16(local, 10, 0);
    push16(local, 12, 0);
    push32(local, 14, crc);
    push32(local, 18, entry.data.length);
    push32(local, 22, entry.data.length);
    push16(local, 26, nameBytes.length);
    push16(local, 28, 0);
    parts.push(new Uint8Array(local.buffer), nameBytes, entry.data);

    const centralHeader = new DataView(new ArrayBuffer(46));
    push32(centralHeader, 0, 0x02014b50);
    push16(centralHeader, 4, 20);
    push16(centralHeader, 6, 20);
    push16(centralHeader, 8, 0x0800);
    push16(centralHeader, 10, 0);
    push32(centralHeader, 16, crc);
    push32(centralHeader, 20, entry.data.length);
    push32(centralHeader, 24, entry.data.length);
    push16(centralHeader, 28, nameBytes.length);
    push32(centralHeader, 42, offset);
    central.push(new Uint8Array(centralHeader.buffer), nameBytes);
    offset += 30 + nameBytes.length + entry.data.length;
  }

  const centralStart = offset;
  let centralSize = 0;
  for (const part of central) centralSize += part.length;
  const end = new DataView(new ArrayBuffer(22));
  push32(end, 0, 0x06054b50);
  push16(end, 8, entries.length);
  push16(end, 10, entries.length);
  push32(end, 12, centralSize);
  push32(end, 16, centralStart);
  return new Blob([...parts, ...central, new Uint8Array(end.buffer)] as unknown as BlobPart[], { type: 'application/zip' });
}

export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}

/** Download every server-stored evidence file as one ZIP archive. */
export async function downloadAllEvidenceFiles(files: readonly { sha256: string; fileName: string }[]): Promise<{ included: number; failed: number }> {
  const entries: ZipEntry[] = [];
  let failed = 0;
  for (const file of files) {
    try {
      const response = await fetch(`/api/files.php?sha256=${file.sha256}`, { credentials: 'same-origin' });
      if (!response.ok) { failed += 1; continue; }
      const buffer = await response.arrayBuffer();
      entries.push({ name: `evidence/${file.sha256.slice(0, 12)}-${file.fileName}`, data: new Uint8Array(buffer) as Uint8Array<ArrayBuffer> });
    } catch {
      failed += 1;
    }
  }
  if (entries.length > 0) {
    downloadBlob(buildZip(entries), `tprm-evidence-files-${new Date().toISOString().slice(0, 10)}.zip`);
  }
  return { included: entries.length, failed };
}
