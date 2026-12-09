import { useState, type JSX } from 'react';
import { useWorkspace } from '@/app/WorkspaceProvider';
import { useWorkspaceQuery } from '@/hooks/useWorkspaceQuery';
import { useMutation } from '@/hooks/useMutation';
import { buildExecutiveReport, downloadReport } from '@/export/reports';
import { Button, Field, LoadingState } from '@/components/ui';

export default function Reports(): JSX.Element {
  const { serviceContext } = useWorkspace();
  const [entityId, setEntityId] = useState('');
  const [format, setFormat] = useState<'JSON' | 'CSV' | 'PRINT'>('JSON');
  const { data, loading } = useWorkspaceQuery(async (ctx) => ({ entities: await ctx.repo.list(ctx, 'entities') }), []);
  const download = useMutation<undefined, undefined>(async () => {
    if (!serviceContext || !data) throw new Error('Workspace not ready');
    const entityIds = entityId ? [entityId] : data.entities.map((item) => item.id);
    const report = await buildExecutiveReport(serviceContext, entityIds, serviceContext.now.slice(0, 10));
    downloadReport(report, format);
  });
  if (loading || !data) return <LoadingState label="Loading reports…" />;
  return (
    <section>
      <header className="page-header"><div><h1>Reports</h1><p>Self-contained printable artifacts. Reports are exported locally only and retain internal confidentiality by default.</p></div></header>
      <form className="form-panel" onSubmit={(event) => { event.preventDefault(); void download.run(undefined); }}>
        <div className="grid grid-3">
          <Field id="report-entity" label="Entity scope"><select id="report-entity" value={entityId} onChange={(event) => setEntityId(event.target.value)}><option value="">All entities</option>{data.entities.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
          <Field id="report-format" label="Format"><select id="report-format" value={format} onChange={(event) => setFormat(event.target.value as typeof format)}><option value="JSON">JSON</option><option value="CSV">CSV summary</option><option value="PRINT">Printable view</option></select></Field>
        </div>
        <Button type="submit" variant="primary" disabled={download.pending}>Generate report</Button>
        {download.error ? <p className="danger-notice">{download.error}</p> : null}
      </form>
      <section className="card"><h2>Report boundaries</h2><p>Executive reports summarize exposure and confidence while preserving uncertainty. They are generated from current local workspace state and include timestamp, methodology and limitation disclosures.</p></section>
    </section>
  );
}
