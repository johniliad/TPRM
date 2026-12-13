import { exportBackup, importBackup, validateBackup } from '@/export/backup';
import { decryptText, encryptText, isEncryptedEnvelope } from './crypto';
import type { Id } from '@/domain/types';

export interface SyncProbe {
  available: boolean;
  user: string | null;
  reason: string | null;
}

export interface RemoteWorkspace {
  workspace: string;
  bytes: number;
  updatedUnix: number;
}

const ENDPOINT = '/api/sync.php';

async function apiFetch(path: string, init?: RequestInit): Promise<Response> {
  return fetch(`${ENDPOINT}${path}`, {
    credentials: 'same-origin',
    ...init,
  });
}

async function jsonOrNull(response: Response): Promise<Record<string, unknown> | null> {
  const type = response.headers.get('content-type') ?? '';
  if (!type.includes('application/json')) return null;
  try {
    return await response.json() as Record<string, unknown>;
  } catch {
    return null;
  }
}

/**
 * Detects whether the sync API exists on this deployment. In local dev (vite)
 * there is no PHP — every sync feature degrades gracefully to unavailable.
 */
export async function probeSync(): Promise<SyncProbe> {
  try {
    const response = await apiFetch('?ping=1');
    const body = await jsonOrNull(response);
    if (!body) return { available: false, user: null, reason: 'Sync API not present on this deployment' };
    if (response.status === 401) return { available: false, user: null, reason: 'Not authenticated — sign in through Cloudflare Access' };
    if (response.status === 503) return { available: false, user: null, reason: typeof body.error === 'string' ? body.error : 'Sync storage not configured' };
    if (!response.ok || body.ok !== true) return { available: false, user: null, reason: 'Sync probe failed' };
    return { available: true, user: typeof body.user === 'string' ? body.user : null, reason: null };
  } catch {
    return { available: false, user: null, reason: 'Sync API unreachable' };
  }
}

export async function listRemote(): Promise<RemoteWorkspace[]> {
  const response = await apiFetch('?list=1');
  const body = await jsonOrNull(response);
  if (!body || !response.ok) throw new Error('Unable to list remote workspaces');
  const rows = body.workspaces;
  if (!Array.isArray(rows)) return [];
  return rows.filter((row): row is RemoteWorkspace => typeof row === 'object' && row !== null && typeof (row as RemoteWorkspace).workspace === 'string');
}

export interface PushResult {
  bytes: number;
  pushedAt: string;
}

export async function pushWorkspace(workspaceId: Id, passphrase?: string): Promise<PushResult> {
  const blob = await exportBackup(workspaceId);
  const plain = await blob.text();
  const text = passphrase ? await encryptText(plain, passphrase) : plain;
  const response = await apiFetch(`?workspace=${encodeURIComponent(workspaceId)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: text,
  });
  const body = await jsonOrNull(response);
  if (!response.ok) {
    throw new Error(typeof body?.error === 'string' ? `Push failed: ${body.error}` : `Push failed with HTTP ${response.status}`);
  }
  return { bytes: text.length, pushedAt: new Date().toISOString() };
}

export interface PullResult {
  workspaceId: Id;
  bytes: number;
}

/**
 * Downloads and imports a remote workspace. mode REPLACE overwrites the local
 * workspace of the same id — the caller must have explicit user confirmation;
 * NEW_WORKSPACE refuses if it exists locally.
 */
export async function pullWorkspace(workspaceId: Id, mode: 'NEW_WORKSPACE' | 'REPLACE', passphrase?: string): Promise<PullResult> {
  const response = await apiFetch(`?workspace=${encodeURIComponent(workspaceId)}`);
  if (response.status === 404) throw new Error('Workspace not found on the server');
  if (!response.ok) throw new Error(`Pull failed with HTTP ${response.status}`);
  const raw = await response.text();
  let text = raw;
  if (isEncryptedEnvelope(raw)) {
    if (!passphrase) throw new Error('This server copy is encrypted - enter the passphrase it was encrypted with');
    text = await decryptText(raw, passphrase);
  }
  const validation = await validateBackup(text);
  if (!validation.valid) throw new Error(`Remote copy failed validation: ${validation.errors.slice(0, 3).join('; ')}`);
  // The typed confirmation is a UI-level guard against accidental destruction;
  // reaching here means the user explicitly confirmed the pull.
  const confirmation = mode === 'REPLACE' ? `REPLACE ${workspaceId}` : '';
  const file = new File([text], 'sync-download.json', { type: 'application/json' });
  const id = await importBackup(file, mode, confirmation);
  return { workspaceId: id, bytes: text.length };
}

/* ---------- auto-sync bookkeeping (per workspace, per browser) ---------- */

const key = (workspaceId: Id) => `tprm-sync-lastpush-${workspaceId}`;

export function lastPushAt(workspaceId: Id): string | null {
  return localStorage.getItem(key(workspaceId));
}

export function markPushed(workspaceId: Id, at: string): void {
  localStorage.setItem(key(workspaceId), at);
}

export function autoSyncEnabled(): boolean {
  return localStorage.getItem('tprm-sync-autosync') !== 'off';
}

export function setAutoSync(enabled: boolean): void {
  localStorage.setItem('tprm-sync-autosync', enabled ? 'on' : 'off');
}
