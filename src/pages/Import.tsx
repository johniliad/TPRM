import { useState, type JSX } from 'react';
import { useWorkspace } from '@/app/WorkspaceProvider';
import { useWorkspaceQuery } from '@/hooks/useWorkspaceQuery';
import { useMutation } from '@/hooks/useMutation';
import { previewArrangements, previewFunctions, previewSuppliers, TEMPLATES, type ImportKind, type ImportRow } from '@/application/csvImport';
import { Button, Field, LoadingState } from '@/components/ui';

export default function ImportPage(): JSX.Element {
  const { serviceContext } = useWorkspace();
  const [kind, setKind] = useState<ImportKind>('suppliers');
  const [csvText, setCsvText] = useState('');
  const [rows, setRows] = useState<ImportRow<never>[]>([]);
  const [result, setResult] = useState<{ imported: number; skipped: number } | null>(null);
  const { data, loading } = useWorkspaceQuery(async (ctx) => ({
    entities: await ctx.repo.list(ctx, 'entities'),
    suppliers: await ctx.repo.list(ctx, 'suppliers'),
    functions: await ctx.repo.list(ctx, 'functions'),
  }), []);
  const { actors } = useWorkspace();

  const commit = useMutation<undefined, { imported: number; skipped: number }>(async () => {
    if (!serviceContext) throw new Error('Workspace not ready');
    let imported = 0;
    let skipped = 0;
    for (const row of rows) {
      if (!row.record) { skipped += 1; continue; }
      try {
        await serviceContext.repo.create(serviceContext, kind, row.record, { expectedRevision: null, rationale: `Bulk CSV import row ${row.index + 2}` });
        imported += 1;
      } catch {
        skipped += 1;
      }
    }
    return { imported, skipped };
  });

  if (loading || !data || !serviceContext) return <LoadingState label="Loading import context…" />;

  const preview = () => {
    setResult(null);
    if (kind === 'suppliers') setRows(previewSuppliers(serviceContext, csvText) as ImportRow<never>[]);
    else if (kind === 'functions') setRows(previewFunctions(serviceContext, csvText, { entities: data.entities, actors }) as ImportRow<never>[]);
    else setRows(previewArrangements(serviceContext, csvText, { entities: data.entities, actors, suppliers: data.suppliers, functions: data.functions }) as ImportRow<never>[]);
  };

  const valid = rows.filter((row) => row.record !== null).length;
  const invalid = rows.length - valid;

  return (
    <section>
      <header className="page-header">
        <div><h1>Bulk import</h1><p>CSV onboarding with validation preview. Rows are validated against the same Zod schemas as manual entry — invalid rows are never written. Foreign references (entity, owner, supplier, functions) resolve by name and must already exist.</p></div>
      </header>
      <div className="form-panel">
        <div className="grid grid-3">
          <Field id="import-kind" label="Record type">
            <select id="import-kind" value={kind} onChange={(event) => { setKind(event.target.value as ImportKind); setRows([]); setResult(null); }}>
              <option value="suppliers">Suppliers</option>
              <option value="functions">Business functions</option>
              <option value="arrangements">Arrangements</option>
            </select>
          </Field>
          <Field id="import-file" label="Load CSV file">
            <input id="import-file" type="file" accept=".csv,text/csv" onChange={(event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              void file.text().then((text) => setCsvText(text));
            }} />
          </Field>
          <Field id="import-actions" label="Actions">
            <span className="button-row">
              <Button onClick={preview} disabled={csvText.trim() === ''}>Validate preview</Button>
              <Button variant="primary" disabled={valid === 0 || commit.pending} onClick={() => void commit.run(undefined).then((outcome) => { if (outcome) { setResult(outcome); setRows([]); setCsvText(''); } }).catch(() => undefined)}>Import {valid} valid row(s)</Button>
            </span>
          </Field>
        </div>
        <Field id="import-paste" label={`CSV content — expected headers: ${TEMPLATES[kind].headers}`}>
          <textarea id="import-paste" rows={8} value={csvText} onChange={(event) => { setCsvText(event.target.value); setRows([]); setResult(null); }} placeholder={TEMPLATES[kind].example} spellCheck={false} />
        </Field>
        {commit.error ? <p className="danger-notice">{commit.error}</p> : null}
      </div>
      {result ? <p className="success-notice">Import complete: {result.imported} record(s) imported, {result.skipped} skipped. Every row is individually audit-logged.</p> : null}
      {rows.length > 0 ? (
        <>
          <h2>Validation preview — {valid} valid, {invalid} invalid</h2>
          <table className="simulation-detail import-preview">
            <thead><tr><th>Row</th><th>Status</th><th>Issues</th></tr></thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.index}>
                  <td>{row.index + 2}</td>
                  <td className={row.record ? '' : 'deadline-overdue'}>{row.record ? 'VALID' : 'INVALID'}</td>
                  <td>
                    {row.errors.map((error) => <div key={error} className="danger-notice-inline">{error}</div>)}
                    {row.warnings.map((warning) => <div key={warning} className="text-warning">{warning}</div>)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : null}
    </section>
  );
}
