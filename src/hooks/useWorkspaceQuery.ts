import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { useWorkspace } from '@/app/WorkspaceProvider';
import type { ServiceContext } from '@/application/context';

export function useWorkspaceQuery<T>(
  query: (ctx: ServiceContext) => Promise<T>,
  dependencies: readonly unknown[],
): { data: T | undefined; loading: boolean; error: Error | null } {
  const { serviceContext, workspace } = useWorkspace();
  const deps = useMemo(() => [workspace?.id ?? null, serviceContext?.actorId ?? null, ...dependencies], [workspace?.id, serviceContext?.actorId, dependencies]);
  const result = useLiveQuery(async () => {
    if (!serviceContext) return undefined;
    return query(serviceContext);
  }, deps);
  return { data: result, loading: result === undefined && serviceContext !== null, error: null };
}
