import type { JSX } from 'react';
import type { Actor, AuditEvent, Id } from '@/domain/types';
import { DataTable, EmptyState } from '@/components/ui';

export function RecordActivity({ events, actors, entityId, entityName }: {
  events: readonly AuditEvent[];
  actors: readonly Actor[];
  entityId: Id;
  entityName: string;
}): JSX.Element {
  const rows = events
    .filter((event) => event.entityId === entityId)
    .sort((a, b) => b.at.localeCompare(a.at));
  if (rows.length === 0) return <EmptyState title="No recorded activity" description="Every mutation through the service layer writes a hash-chained audit event. This record has none yet." />;
  const actorName = (id: Id) => actors.find((actor) => actor.id === id)?.displayName ?? id.slice(-6);
  return (
    <DataTable
      rows={rows}
      caption={`Audit activity for ${entityName}`}
      exportName={`tprm-audit-${entityName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
      columns={[
        { key: 'at', label: 'When', render: (row) => row.at.replace('T', ' ').slice(0, 19), sortValue: (row) => row.at },
        { key: 'actor', label: 'Actor', render: (row) => actorName(row.actorId) },
        { key: 'action', label: 'Action', render: (row) => row.action, sortValue: (row) => row.action },
        { key: 'rationale', label: 'Rationale', render: (row) => row.rationale },
        { key: 'hash', label: 'Chain hash', render: (row) => <code className="hash-fragment">{row.hash.slice(0, 12)}…</code> },
      ]}
    />
  );
}
