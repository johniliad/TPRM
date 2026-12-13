import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Actor, Id, Workspace } from '@/domain/types';
import { Repository } from '@/storage/repository';
import { db } from '@/storage/db';
import { createWorkspace, getWorkspace, listWorkspaces, LOCAL_MODE_DISCLAIMER } from '@/storage/workspaces';
import type { ServiceContext } from '@/application/context';
import { useAutoSync } from '@/sync/useAutoSync';

interface WorkspaceContextValue {
  workspace: Workspace | null;
  workspaces: Workspace[];
  actor: Actor | null;
  actors: Actor[];
  serviceContext: ServiceContext | null;
  now: string;
  loading: boolean;
  error: string | null;
  disclaimer: string;
  selectWorkspace: (id: Id) => Promise<void>;
  selectActor: (id: Id) => void;
  createWorkspace: (name: string, mode: Workspace['mode']) => Promise<void>;
  refresh: () => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);
const repo = new Repository(db);
const WORKSPACE_KEY = 'tprm.activeWorkspace';
const ACTOR_KEY = 'tprm.activeActor';

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [actors, setActors] = useState<Actor[]>([]);
  const [actorId, setActorId] = useState<Id | null>(() => localStorage.getItem(ACTOR_KEY));
  const [now, setNow] = useState(() => new Date().toISOString());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadWorkspace = useCallback(async (preferredId?: Id) => {
    setError(null);
    let rows = await listWorkspaces();
    if (rows.length === 0) {
      const created = await createWorkspace('Synthetic Demonstration', 'SYNTHETIC');
      rows = [created];
    }
    setWorkspaces(rows);
    const stored = preferredId ?? localStorage.getItem(WORKSPACE_KEY) ?? rows[0]?.id ?? null;
    const selected = stored ? await getWorkspace(stored) : null;
    const active = selected ?? rows[0] ?? null;
    setWorkspace(active);
    if (active) {
      localStorage.setItem(WORKSPACE_KEY, active.id);
      const actorRows = await db.actors.where('workspaceId').equals(active.id).toArray();
      const activeActors = actorRows.filter((item) => !item.archivedAt && item.active);
      setActors(activeActors);
      if (!activeActors.some((item) => item.id === actorId)) {
        const fallback = activeActors.find((item) => item.roles.includes('ADMIN')) ?? activeActors[0] ?? null;
        setActorId(fallback?.id ?? null);
        if (fallback) localStorage.setItem(ACTOR_KEY, fallback.id);
      }
    } else {
      setActors([]);
    }
  }, [actorId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadWorkspace().catch((loadError: unknown) => {
        setError(loadError instanceof Error ? loadError.message : 'Unable to initialise workspace');
      }).finally(() => setLoading(false));
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadWorkspace]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date().toISOString()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useAutoSync(workspace?.id ?? null);

  const actor = actors.find((item) => item.id === actorId) ?? actors[0] ?? null;
  const serviceContext = useMemo<ServiceContext | null>(() => {
    if (!workspace || !actor) return null;
    return { workspaceId: workspace.id, actorId: actor.id, actor, repo, now };
  }, [workspace, actor, now]);

  const value = useMemo<WorkspaceContextValue>(() => ({
    workspace,
    workspaces,
    actor,
    actors,
    serviceContext,
    now,
    loading,
    error,
    disclaimer: LOCAL_MODE_DISCLAIMER,
    selectWorkspace: async (id: Id) => {
      localStorage.setItem(WORKSPACE_KEY, id);
      await loadWorkspace(id);
    },
    selectActor: (id: Id) => {
      localStorage.setItem(ACTOR_KEY, id);
      setActorId(id);
    },
    createWorkspace: async (name: string, mode: Workspace['mode']) => {
      const created = await createWorkspace(name, mode);
      await loadWorkspace(created.id);
    },
    refresh: async () => {
      setNow(new Date().toISOString());
      await loadWorkspace(workspace?.id);
    },
  }), [workspace, workspaces, actor, actors, serviceContext, now, loading, error, loadWorkspace]);

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace(): WorkspaceContextValue {
  const value = useContext(WorkspaceContext);
  if (!value) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return value;
}
