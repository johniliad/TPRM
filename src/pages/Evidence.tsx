import { useState, type JSX } from 'react';
import { useWorkspace } from '@/app/WorkspaceProvider';
import { useWorkspaceQuery } from '@/hooks/useWorkspaceQuery';
import { useMutation } from '@/hooks/useMutation';
import { effectiveEvidenceLevel } from '@/domain/evidence';
import { uploadEvidenceFile, downloadEvidenceFile } from '@/sync/fileClient';
import { updateEvidenceMetadata, validateEvidence } from '@/application/records';
import { downloadAllEvidenceFiles } from '@/sync/zipDownload';
import type { Evidence } from '@/domain/types';
import { Button, DataTable, Field, LoadingState } from '@/components/ui';

export default function EvidencePage(): JSX.Element {
  const { serviceContext, now } = useWorkspace();
  const [filter, setFilter] = useState('');
  const [title, setTitle] = useState('');
  const [issuer, setIssuer] = useState('');
  const [expiresOn, setExpiresOn] = useState('');
  const { data, loading } = useWorkspaceQuery(async (ctx) => ({ evidence: await ctx.repo.list(ctx, 'evidence'), responses: await ctx.repo.list(ctx, 'responses') }), []);
  const create = useMutation<undefined, undefined>(async () => {
    if (!serviceContext) return;
    const record: Evidence = { id: crypto.randomUUID(), workspaceId: serviceContext.workspaceId, createdAt: serviceContext.now, updatedAt: serviceContext.now, revision: 0, archivedAt: null, title, kind: 'OTHER', issuer, level: 'ASSERTED', scope: 'Operator-described evidence scope', issuedOn: now.slice(0, 10), expiresOn: expiresOn || null, validatedAt: null, validatedBy: null, reference: null, sha256: null, sensitivity: 'INTERNAL', notes: '', file: null };
    await serviceContext.repo.create(serviceContext, 'evidence', record, { expectedRevision: null, rationale: 'Create evidence metadata record' });
    setTitle(''); setIssuer('');
  });
  const attach = useMutation<{ evidenceId: string; file: File }, undefined>(async ({ evidenceId, file }) => {
    if (!serviceContext || !data) return;
    const evidence = data.evidence.find((item) => item.id === evidenceId);
    if (!evidence) return;
    const uploaded = await uploadEvidenceFile(file);
    await serviceContext.repo.update(serviceContext, 'evidence', evidenceId, {
      file: { fileName: uploaded.fileName, sizeBytes: uploaded.sizeBytes, sha256: uploaded.sha256, uploadedAt: serviceContext.now },
      sha256: uploaded.sha256,
    }, { expectedRevision: evidence.revision, rationale: `Attach evidence file ${uploaded.fileName} (content-addressed, integrity-verified)` });
  });
  const download = useMutation<{ sha256: string; fileName: string }, undefined>(async ({ sha256, fileName }) => {
    await downloadEvidenceFile(sha256, fileName);
  });
  const [zipMessage, setZipMessage] = useState<string | null>(null);
  const zipAll = useMutation<undefined, undefined>(async () => {
    if (!data) return;
    const files = data.evidence
      .filter((item) => !item.archivedAt && item.file !== null)
      .map((item) => {
        const ref = item.file;
        if (!ref) throw new Error('unreachable');
        return { sha256: ref.sha256, fileName: ref.fileName };
      });
    if (files.length === 0) { setZipMessage('No evidence files stored on the server yet.'); return; }
    const outcome = await downloadAllEvidenceFiles(files);
    setZipMessage(`Archive downloaded: ${outcome.included} files included${outcome.failed > 0 ? `, ${outcome.failed} failed to download` : ''}.`);
  });
  const [editId, setEditId] = useState<string | null>(null);
  const [editScope, setEditScope] = useState('');
  const [editKind, setEditKind] = useState('');
  const [editLevel, setEditLevel] = useState('');
  const [editExpiry, setEditExpiry] = useState('');
  const [editIssued, setEditIssued] = useState('');
  const [editRationale, setEditRationale] = useState('');
  const [validateRationale, setValidateRationale] = useState<Record<string, string>>({});
  const edit = useMutation<undefined, undefined>(async () => {
    if (!serviceContext || !data || !editId) return;
    const evidence = data.evidence.find((item) => item.id === editId);
    if (!evidence) return;
    await updateEvidenceMetadata(serviceContext, editId, {
      scope: editScope.trim() || evidence.scope,
      kind: (editKind || evidence.kind) as Evidence['kind'],
      level: (editLevel || evidence.level) as Evidence['level'],
      issuedOn: editIssued || evidence.issuedOn,
      expiresOn: editExpiry || null,
    }, evidence.revision, editRationale.trim());
  });
  const validate = useMutation<string, undefined>(async (evidenceId) => {
    if (!serviceContext || !data) return;
    const evidence = data.evidence.find((item) => item.id === evidenceId);
    if (!evidence) return;
    const rationale = (validateRationale[evidenceId] ?? '').trim();
    await validateEvidence(serviceContext, evidenceId, evidence.revision, rationale);
  });
  const openEdit = (row: Evidence) => {
    setEditId(row.id);
    setEditScope(row.scope);
    setEditKind(row.kind);
    setEditLevel(row.level);
    setEditExpiry(row.expiresOn ?? '');
    setEditIssued(row.issuedOn ?? '');
    setEditRationale('');
  };
  if (loading || !data) return <LoadingState label="Loading evidence…" />;
  const rows = data.evidence.filter((item) => !item.archivedAt).map((item) => ({ ...item, effective: effectiveEvidenceLevel(item, now.slice(0, 10)), usedBy: data.responses.filter((response) => response.evidenceIds.includes(item.id)).length }));
  const filtered = rows.filter((item) => !filter || (filter === 'STALE' && item.effective === 'NONE') || (filter === 'UNVERIFIED' && item.effective !== 'VALIDATED'));
  return (
    <section>
      <header className="page-header"><div><h1>Evidence</h1><p>Evidence register. Expired, future-dated or unreviewed evidence cannot establish a MET control. Files are stored on the sync server content-addressed by SHA-256 and integrity-verified on every download; without the sync API, records remain metadata-only.</p></div></header>
      <form className="form-panel" onSubmit={(event) => { event.preventDefault(); void create.run(undefined); }}>
        <h2>Add evidence metadata</h2>
        <div className="grid grid-3">
          <Field id="evidence-title" label="Title"><input id="evidence-title" value={title} onChange={(event) => setTitle(event.target.value)} required /></Field>
          <Field id="evidence-issuer" label="Issuer"><input id="evidence-issuer" value={issuer} onChange={(event) => setIssuer(event.target.value)} required /></Field>
          <Field id="evidence-expiry" label="Expires"><input id="evidence-expiry" type="date" value={expiresOn} onChange={(event) => setExpiresOn(event.target.value)} /></Field>
        </div>
        <Button type="submit" variant="primary" disabled={create.pending}>Add asserted evidence</Button>{create.error ? <p className="danger-notice">{create.error}</p> : null}
      </form>
      <div className="button-row" style={{ marginBottom: '1rem' }}>
        <Button disabled={zipAll.pending} onClick={() => void zipAll.run(undefined)}>Download all files as ZIP</Button>
        {zipMessage ? <span className="muted">{zipMessage}</span> : null}
      </div>
      <Field id="evidence-filter" label="Filter"><select id="evidence-filter" value={filter} onChange={(event) => setFilter(event.target.value)}><option value="">All</option><option value="STALE">Expired / ineffective</option><option value="UNVERIFIED">Not validated</option></select></Field>
      <DataTable rows={filtered} caption="Evidence register" exportName="tprm-evidence-register" columns={[
        { key: 'title', label: 'Title', render: (row) => row.title, sortValue: (row) => row.title },
        { key: 'issuer', label: 'Issuer', render: (row) => row.issuer, sortValue: (row) => row.issuer },
        { key: 'level', label: 'Recorded / effective', render: (row) => `${row.level} / ${row.effective}`, sortValue: (row) => row.effective },
        { key: 'scope', label: 'Scope', render: (row) => row.scope },
        { key: 'expiry', label: 'Expiry', render: (row) => row.expiresOn ?? '—', sortValue: (row) => row.expiresOn },
        { key: 'used', label: 'Linked controls', render: (row) => row.usedBy, sortValue: (row) => row.usedBy },
        { key: 'file', label: 'File', render: (row) => (
          <span className="button-row">
            {row.file ? (
              <Button disabled={download.pending} onClick={() => void download.run({ sha256: row.file?.sha256 ?? '', fileName: row.file?.fileName ?? 'evidence-file' })}>
                Download {row.file.fileName} ({Math.round(row.file.sizeBytes / 1024)} KB)
              </Button>
            ) : (
              <label className="file-attach-label">
                Attach file
                <input type="file" style={{ display: 'none' }} disabled={attach.pending} onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void attach.run({ evidenceId: row.id, file });
                  event.target.value = '';
                }} />
              </label>
            )}
          </span>
        ) },
        { key: 'actions', label: 'Actions', render: (row) => (
          <span className="button-row">
            <Button onClick={() => openEdit(row)}>Edit</Button>
            {row.validatedAt ? <span className="muted">validated</span> : (
              <span className="validate-inline">
                <input aria-label={`Validation rationale for ${row.title}`} placeholder="Why is this evidence genuine?" value={validateRationale[row.id] ?? ''} onChange={(event) => setValidateRationale((prev) => ({ ...prev, [row.id]: event.target.value }))} />
                <Button variant="primary" disabled={validate.pending || (validateRationale[row.id] ?? '').trim().length < 10} onClick={() => void validate.run(row.id)}>Validate</Button>
              </span>
            )}
          </span>
        ) },
      ]} />
      {attach.error ? <p className="danger-notice">{attach.error}</p> : null}
      {download.error ? <p className="danger-notice">{download.error}</p> : null}
      {editId ? (
        <form className="form-panel" onSubmit={(event) => { event.preventDefault(); void edit.run(undefined).then(() => { if (!edit.error) setEditId(null); }); }}>
          <h3>Edit evidence metadata</h3>
          <div className="grid grid-2">
            <Field id="ev-edit-kind" label="Kind"><select id="ev-edit-kind" value={editKind} onChange={(event) => setEditKind(event.target.value)}>
              <option value="OTHER">Other</option><option value="CERTIFICATE">Certificate</option><option value="REPORT">Report</option><option value="TEST">Test (e.g. penetration test)</option><option value="CONTRACT">Contract</option><option value="ATTESTATION">Attestation</option>
            </select></Field>
            <Field id="ev-edit-level" label="Level"><select id="ev-edit-level" value={editLevel} onChange={(event) => setEditLevel(event.target.value)}>
              <option value="ASSERTED">Asserted (unverified claim)</option><option value="DOCUMENTED">Documented</option><option value="VALIDATED">Independently validated</option>
            </select></Field>
            <Field id="ev-edit-issued" label="Issued on"><input id="ev-edit-issued" type="date" value={editIssued} onChange={(event) => setEditIssued(event.target.value)} /></Field>
            <Field id="ev-edit-expiry" label="Expires on"><input id="ev-edit-expiry" type="date" value={editExpiry} onChange={(event) => setEditExpiry(event.target.value)} /></Field>
          </div>
          <Field id="ev-edit-scope" label="Scope - what exactly does this evidence cover?"><textarea id="ev-edit-scope" value={editScope} onChange={(event) => setEditScope(event.target.value)} rows={2} /></Field>
          <Field id="ev-edit-rationale" label="Why are you correcting this record? (recorded verbatim in the audit chain)"><textarea id="ev-edit-rationale" value={editRationale} onChange={(event) => setEditRationale(event.target.value)} rows={2} placeholder="e.g. Received the actual certificate - correcting scope and dates to match it" /></Field>
          <div className="button-row">
            <Button type="submit" variant="primary" disabled={edit.pending || editRationale.trim().length < 10}>Save corrections</Button>
            <Button type="button" onClick={() => setEditId(null)}>Cancel</Button>
          </div>
          {edit.error ? <p className="danger-notice">{edit.error}</p> : null}
        </form>
      ) : null}
      {validate.error ? <p className="danger-notice">{validate.error}</p> : null}
    </section>
  );
}
