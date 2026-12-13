import { db } from '@/storage/db';
import type { Id } from '@/domain/types';

/**
 * Reporting extract: a deliberate, privacy-bounded projection of workspace
 * state published to the server so read-only integrations and the deadline
 * digest can work without the server ever parsing the opaque workspace
 * envelope. Publishing is opt-in; the extract contains summaries only -
 * no notes, rationales, evidence scopes or free text beyond record titles.
 */
export interface ReportingExtract {
  meta: {
    generatedAt: string;
    workspaceId: Id;
    workspaceName: string;
    digest: boolean;
    digestEmail: string | null;
    version: 1;
  };
  arrangements: unknown[];
  findings: unknown[];
  tasks: unknown[];
  signals: unknown[];
}

export async function buildExtract(workspaceId: Id, workspaceName: string, generatedAt: string, digestEnabled: boolean, digestEmail: string | null): Promise<ReportingExtract> {
  const [arrangements, suppliers, findings, tasks, signals] = await Promise.all([
    db.arrangements.where('workspaceId').equals(workspaceId).toArray(),
    db.suppliers.where('workspaceId').equals(workspaceId).toArray(),
    db.findings.where('workspaceId').equals(workspaceId).toArray(),
    db.tasks.where('workspaceId').equals(workspaceId).toArray(),
    db.externalSignals.where('workspaceId').equals(workspaceId).toArray(),
  ]);
  const supplierName = new Map(suppliers.map((item) => [item.id, item.legalName]));
  return {
    meta: {
      generatedAt,
      workspaceId,
      workspaceName,
      digest: digestEnabled,
      digestEmail,
      version: 1,
    },
    arrangements: arrangements.filter((item) => !item.archivedAt).map((item) => ({
      id: item.id,
      reference: item.reference,
      name: item.name,
      stage: item.stage,
      serviceKind: item.serviceKind,
      supplier: supplierName.get(item.supplierId) ?? null,
      renewalDate: item.renewalDate,
      endDate: item.endDate,
      accessLevel: item.accessLevel,
    })),
    findings: findings.filter((item) => !item.archivedAt).map((item) => ({
      id: item.id,
      arrangementId: item.arrangementId,
      title: item.title,
      severity: item.severity,
      state: item.state,
      dueDate: item.dueDate,
    })),
    tasks: tasks.filter((item) => !item.archivedAt).map((item) => ({
      id: item.id,
      arrangementId: item.arrangementId,
      title: item.title,
      dueDate: item.dueDate,
      state: item.state,
      sourceType: item.sourceType,
    })),
    signals: signals.filter((item) => !item.archivedAt).map((item) => ({
      id: item.id,
      supplier: supplierName.get(item.supplierId) ?? null,
      category: item.category,
      severity: item.severity,
      state: item.state,
      observedAt: item.observedAt,
      title: item.title,
    })),
  };
}

export async function publishExtract(workspaceId: Id, extract: ReportingExtract): Promise<void> {
  const response = await fetch(`/api/data.php?workspace=${encodeURIComponent(workspaceId)}`, {
    method: 'PUT',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(extract),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { error?: string } | null;
    throw new Error(body?.error ?? `Publish failed with HTTP ${response.status}`);
  }
}


const PUBLISH_KEY = 'tprm-publish-enabled';
const DIGEST_KEY = 'tprm-digest-enabled';
const DIGEST_EMAIL_KEY = 'tprm-digest-email';

export function publishEnabled(): boolean {
  return localStorage.getItem(PUBLISH_KEY) === '1';
}

export function setPublishEnabled(enabled: boolean): void {
  localStorage.setItem(PUBLISH_KEY, enabled ? '1' : '0');
}

export function digestEnabled(): boolean {
  return localStorage.getItem(DIGEST_KEY) === '1';
}

export function digestEmail(): string | null {
  const value = localStorage.getItem(DIGEST_EMAIL_KEY);
  return value && value.includes('@') ? value : null;
}

export function setDigest(enabled: boolean, email: string | null): void {
  localStorage.setItem(DIGEST_KEY, enabled ? '1' : '0');
  if (email !== null) localStorage.setItem(DIGEST_EMAIL_KEY, email);
}

/** Build and publish if the user opted in. Silent no-op otherwise. */
export async function publishIfEnabled(workspaceId: Id, workspaceName: string): Promise<boolean> {
  if (!publishEnabled()) return false;
  const extract = await buildExtract(workspaceId, workspaceName, new Date().toISOString(), digestEnabled(), digestEmail());
  await publishExtract(workspaceId, extract);
  return true;
}
