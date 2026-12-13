/** Evidence file upload/download against the content-addressed files API. */

export async function sha256Hex(buffer: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export interface UploadedFile {
  sha256: string;
  fileName: string;
  sizeBytes: number;
}

export async function uploadEvidenceFile(file: File): Promise<UploadedFile> {
  if (file.size > 15 * 1024 * 1024) throw new Error('File exceeds the 15 MiB server limit');
  const buffer = await file.arrayBuffer();
  const sha256 = await sha256Hex(buffer);
  const response = await fetch(`/api/files.php?sha256=${sha256}&name=${encodeURIComponent(file.name)}`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: buffer,
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { error?: string } | null;
    throw new Error(body?.error ?? `Upload failed with HTTP ${response.status}`);
  }
  return { sha256, fileName: file.name, sizeBytes: file.size };
}

export async function downloadEvidenceFile(sha256: string, fileName: string): Promise<void> {
  const response = await fetch(`/api/files.php?sha256=${sha256}`, { credentials: 'same-origin' });
  if (!response.ok) throw new Error(`Download failed with HTTP ${response.status}`);
  const buffer = await response.arrayBuffer();
  const actual = await sha256Hex(buffer);
  if (actual !== sha256) throw new Error('Downloaded file failed integrity verification - content hash mismatch');
  const blob = new Blob([buffer], { type: 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}
