import { useEffect, useRef } from 'react';
import { db } from '@/storage/db';
import { autoSyncEnabled, lastPushAt, markPushed, probeSync, pushWorkspace } from '@/sync/syncClient';
import { publishIfEnabled } from '@/sync/publish';
import type { Id } from '@/domain/types';

const INTERVAL_MS = 60_000;
const COUNT_KEY = (workspaceId: Id) => `tprm-sync-count-${workspaceId}`;

async function dirtySinceLastPush(workspaceId: Id): Promise<boolean> {
  const count = await db.auditEvents.where('workspaceId').equals(workspaceId).count();
  const pushedCount = Number(localStorage.getItem(COUNT_KEY(workspaceId)) ?? '-1');
  return count !== pushedCount;
}

async function markClean(workspaceId: Id): Promise<void> {
  const count = await db.auditEvents.where('workspaceId').equals(workspaceId).count();
  localStorage.setItem(COUNT_KEY(workspaceId), String(count));
}

/**
 * Background auto-sync: pushes the active workspace to the sync API when the
 * audit event count changed since the last push. Never pulls automatically —
 * overwriting local data is always an explicit user action.
 */
export function useAutoSync(workspaceId: Id | null): void {
  const busy = useRef(false);
  useEffect(() => {
    if (!workspaceId) return undefined;
    let cancelled = false;
    let available = false;

    const tick = async () => {
      if (cancelled || busy.current || !autoSyncEnabled()) return;
      busy.current = true;
      try {
        if (!available) {
          const probe = await probeSync();
          available = probe.available;
          if (!available) return;
        }
        if (await dirtySinceLastPush(workspaceId)) {
          const result = await pushWorkspace(workspaceId);
          markPushed(workspaceId, result.pushedAt);
          await markClean(workspaceId);
          try {
            const ws = await db.workspaces.get(workspaceId);
            if (ws) await publishIfEnabled(workspaceId, ws.name);
          } catch {
            // publishing is best-effort; sync itself succeeded
          }
        }
      } catch {
        available = false; // re-probe next tick
      } finally {
        busy.current = false;
      }
    };

    const timer = window.setInterval(() => void tick(), INTERVAL_MS);
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') void tick();
    };
    document.addEventListener('visibilitychange', onVisibility);
    const boot = window.setTimeout(() => void tick(), 5_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.clearTimeout(boot);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [workspaceId]);
}

export function syncCountMarkClean(workspaceId: Id): Promise<void> {
  return markClean(workspaceId);
}

export { lastPushAt };
