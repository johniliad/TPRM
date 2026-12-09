import { useState, type JSX } from 'react';
import { useWorkspace } from '@/app/WorkspaceProvider';
import { useWorkspaceQuery } from '@/hooks/useWorkspaceQuery';
import { useMutation } from '@/hooks/useMutation';
import { buildClauseChecklist, reviewClause, signOffContract } from '@/application/contracts';
import { Button, DataTable, Field, LoadingState } from '@/components/ui';
import type { Answer } from '@/domain/types';

export default function Contracts(): JSX.Element {
  const { serviceContext, now } = useWorkspace();
  const [contractId, setContractId] = useState('');
  const { data, loading } = useWorkspaceQuery(async (ctx) => {
    const contracts = await ctx.repo.list(ctx, 'contracts');
    const selected = contracts.find((item) => item.id === contractId) ?? contracts[0] ?? null;
    return {
      contracts,
      selected,
      clauses: await ctx.repo.list(ctx, 'clauses'),
      arrangements: await ctx.repo.list(ctx, 'arrangements'),
      evidence: await ctx.repo.list(ctx, 'evidence'),
      checklist: selected ? await buildClauseChecklist(ctx, selected.arrangementId) : [],
    };
  }, [contractId]);
  const review = useMutation<{ controlCode: string; status: Answer }, undefined>(async (input) => {
    if (!serviceContext || !data?.selected) return;
    await reviewClause(serviceContext, data.selected.id, input.controlCode, { status: input.status, excerptReference: 'Synthetic contract pointer / clause reference', evidenceIds: data.evidence.slice(0, 1).map((item) => item.id), rationale: 'Reviewed in synthetic workspace' });
  });
  const sign = useMutation<undefined, undefined>(async () => {
    if (!serviceContext || !data?.selected) return;
    await signOffContract(serviceContext, data.selected.id, now.slice(0, 10), data.evidence.slice(0, 1).map((item) => item.id));
  });
  if (loading || !data) return <LoadingState label="Loading contracts…" />;
  const clauses = data.clauses.filter((item) => item.contractId === data.selected?.id);
  return (
    <section>
      <header className="page-header"><div><h1>Contracts</h1><p>Clause-by-clause safeguards, signed evidence and contractual gap visibility. The app never generates a signature.</p></div></header>
      <Field id="contract-select" label="Contract"><select id="contract-select" value={data.selected?.id ?? ''} onChange={(event) => setContractId(event.target.value)}>{data.contracts.map((contract) => <option key={contract.id} value={contract.id}>{contract.title} · {contract.state}</option>)}</select></Field>
      {data.selected ? (
        <section className="card">
          <h2>{data.selected.title}</h2>
          <dl className="detail-list"><dt>Arrangement</dt><dd>{data.arrangements.find((item) => item.id === data.selected?.arrangementId)?.name}</dd><dt>Version</dt><dd>{data.selected.version}</dd><dt>State</dt><dd>{data.selected.state}</dd><dt>Signed</dt><dd>{data.selected.signedOn ?? 'Not signed'}</dd><dt>Evidence</dt><dd>{data.selected.evidenceIds.length} record(s)</dd></dl>
          <Button variant="primary" disabled={sign.pending || data.selected.state === 'SIGNED'} onClick={() => void sign.run(undefined)}>Record sign-off</Button>
          {sign.error ? <p className="danger-notice">{sign.error}</p> : null}
        </section>
      ) : null}
      <DataTable rows={data.checklist} caption="Contractual safeguard checklist" exportName="tprm-contractual-safeguard-checklist" columns={[
        { key: 'code', label: 'Control', render: (control) => control.code, sortValue: (control) => control.code },
        { key: 'requirement', label: 'Requirement', render: (control) => control.question },
        { key: 'source', label: 'Source', render: (control) => control.locators.join(', ') },
        { key: 'status', label: 'Review', render: (control) => clauses.find((item) => item.controlCode === control.code)?.status ?? 'UNREVIEWED' },
        { key: 'actions', label: 'Actions', render: (control) => <span className="button-row">{(['MET','PARTIAL','NOT_MET','NA'] as Answer[]).map((status) => <Button key={status} disabled={review.pending} onClick={() => void review.run({ controlCode: control.code, status })}>{status}</Button>)}</span> },
      ]} />
    </section>
  );
}
