import type { JSX } from 'react';
import { useWorkspaceQuery } from '@/hooks/useWorkspaceQuery';
import { verifyAuditChain } from '@/storage/audit';
import { DataTable, LoadingState } from '@/components/ui';

export default function Audit(): JSX.Element {
  const { data, loading } = useWorkspaceQuery(async (ctx) => {
    const audit = await ctx.repo.list(ctx, 'auditEvents');
    return { audit, verification: await verifyAuditChain(audit) };
  }, []);
  if (loading || !data) return <LoadingState label="Verifying audit chain…" />;
  return (
    <section>
      <header className="page-header"><div><h1>Audit</h1><p>Append-only event chain. Verification is tamper-evident, not proof that no account or machine compromise occurred.</p></div></header>
      <section className={data.verification.valid ? 'success-notice' : 'danger-notice'}>Chain verification: {data.verification.valid ? 'OK' : `FAILED at ${data.verification.brokenAt}`}</section>
      <DataTable rows={[...data.audit].reverse()} caption="Audit events" exportName="tprm-audit-events" columns={[
        { key: 'id', label: 'ID', render: (row) => row.id.slice(0, 8) },
        { key: 'at', label: 'At', render: (row) => row.at, sortValue: (row) => row.at },
        { key: 'actor', label: 'Actor', render: (row) => row.actorId.slice(-6) },
        { key: 'action', label: 'Action', render: (row) => row.action, sortValue: (row) => row.action },
        { key: 'entity', label: 'Entity', render: (row) => `${row.entityType}:${row.entityId.slice(0, 8)}` },
        { key: 'reason', label: 'Reason', render: (row) => row.rationale },
        { key: 'hash', label: 'Hash', render: (row) => row.hash.slice(0, 12) },
      ]} />
    </section>
  );
}
