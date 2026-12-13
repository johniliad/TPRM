import { useRef, useState, type JSX } from 'react';
import { useWorkspace } from '@/app/WorkspaceProvider';
import { useMutation } from '@/hooks/useMutation';
import { generateQuestionnaire, markQuestionnaireIssued, exportQuestionnaireCsv, importQuestionnaireCsv, applyQuestionnaireToAssessment, saveQuestionnaireMapping, deleteQuestionnaireMapping, crosswalkImport } from '@/application/questionnaires';
import type { Assessment, Control, Questionnaire, QuestionnaireMapping } from '@/domain/types';
import { Button, DataTable, Field } from './ui';

function downloadText(fileName: string, text: string): void {
  const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}

/** Supplier questionnaire lifecycle: generate, issue, export, import, apply. */
export function QuestionnairePanel({ arrangementId, assessments }: {
  arrangementId: string;
  assessments: readonly Assessment[];
}): JSX.Element {
  const { serviceContext } = useWorkspace();
  const fileRef = useRef<HTMLInputElement>(null);
  const [result, setResult] = useState<string | null>(null);
  const [questionnaires, setQuestionnaires] = useState<readonly Questionnaire[]>([]);
  const [mappings, setMappings] = useState<readonly QuestionnaireMapping[]>([]);
  const [controls, setControls] = useState<readonly Control[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [mapLabel, setMapLabel] = useState('');
  const [mapExternalId, setMapExternalId] = useState('');
  const [mapControlId, setMapControlId] = useState('');
  const [mapNote, setMapNote] = useState('');
  const [crosswalkLabel, setCrosswalkLabel] = useState('');
  const [showMappings, setShowMappings] = useState(false);

  const refresh = useMutation<undefined, undefined>(async () => {
    if (!serviceContext) return;
    const all = await serviceContext.repo.list(serviceContext, 'questionnaires');
    setQuestionnaires(all.filter((item) => item.arrangementId === arrangementId && !item.archivedAt));
    setMappings((await serviceContext.repo.list(serviceContext, 'questionnaireMappings')).filter((item) => !item.archivedAt));
    setControls((await serviceContext.repo.list(serviceContext, 'controls')).filter((item) => !item.archivedAt).sort((a, b) => a.code.localeCompare(b.code)));
    setLoaded(true);
  });
  if (!loaded && !refresh.pending) void refresh.run(undefined);

  const generate = useMutation<undefined, undefined>(async () => {
    if (!serviceContext) return;
    await generateQuestionnaire(serviceContext, arrangementId);
    await refresh.run(undefined);
  });
  const issue = useMutation<string, undefined>(async (id) => {
    if (!serviceContext) return;
    await markQuestionnaireIssued(serviceContext, id);
    await refresh.run(undefined);
  });
  const importCsv = useMutation<string, undefined>(async (id) => {
    if (!serviceContext) return;
    const file = fileRef.current?.files?.[0];
    if (!file) { setResult('Choose the completed CSV file first'); return; }
    const text = await file.text();
    const outcome = await importQuestionnaireCsv(serviceContext, id, text);
    if (outcome.errors.length > 0) {
      setResult(`Import rejected - no rows written:\n${outcome.errors.join('\n')}`);
    } else {
      setResult(`Imported ${outcome.updated} answers. Responses remain subject to assessor review.`);
    }
    await refresh.run(undefined);
  });
  const apply = useMutation<string, undefined>(async (id) => {
    if (!serviceContext) return;
    const draft = assessments.find((item) => item.state === 'DRAFT' && !item.archivedAt);
    if (!draft) { setResult('No draft assessment exists for this arrangement - create one first'); return; }
    const outcome = await applyQuestionnaireToAssessment(serviceContext, id, draft.id);
    setResult(`Applied ${outcome.applied} answers to the draft assessment (${outcome.skipped} skipped - already answered, out of scope, or blank). Every applied answer requires assessor verification.`);
    await refresh.run(undefined);
  });

  const saveMapping = useMutation<undefined, undefined>(async () => {
    if (!serviceContext || !mapControlId) return;
    await saveQuestionnaireMapping(serviceContext, { frameworkLabel: mapLabel.trim(), externalId: mapExternalId.trim(), controlId: mapControlId, note: mapNote.trim() });
    setMapExternalId(''); setMapNote('');
    await refresh.run(undefined);
  });
  const removeMapping = useMutation<string, undefined>(async (id) => {
    if (!serviceContext) return;
    await deleteQuestionnaireMapping(serviceContext, id);
    await refresh.run(undefined);
  });
  const crosswalk = useMutation<string, undefined>(async (id) => {
    if (!serviceContext) return;
    const file = fileRef.current?.files?.[0];
    if (!file) { setResult('Choose the completed external-format CSV file first'); return; }
    if (!crosswalkLabel) { setResult('Choose the external format label first'); return; }
    const text = await file.text();
    const outcome = await crosswalkImport(serviceContext, id, crosswalkLabel, text);
    if (outcome.errors.length > 0) {
      setResult('Crosswalk import rejected - no rows written:\n' + outcome.errors.join('\n'));
    } else {
      setResult('Crosswalk import applied ' + outcome.updated + ' answers. Responses remain subject to assessor review.');
    }
    await refresh.run(undefined);
  });
  const frameworkLabels = [...new Set(mappings.map((item) => item.frameworkLabel))];

  const rows = questionnaires.map((item) => ({
    ...item,
    answered: item.items.filter((entry) => entry.answer !== null).length,
    total: item.items.length,
  }));
  return (
    <section className="card" style={{ marginTop: '1rem' }}>
      <h2>Supplier questionnaires</h2>
      <p>Generate a questionnaire from the applicable controls, send the CSV to the supplier, import the completed file, then apply answers into a draft assessment. Questions derive from the internal control catalogue - no third-party copyrighted questionnaire content is reproduced. Imported answers are supplier assertions: they require assessor verification and evidence before they can support a MET control.</p>
      <div className="button-row">
        <Button variant="primary" disabled={generate.pending} onClick={() => void generate.run(undefined)}>Generate questionnaire</Button>
      </div>
      {generate.error ? <p className="danger-notice">{generate.error}</p> : null}
      <Field id="questionnaire-file" label="Completed CSV for import">
        <input id="questionnaire-file" type="file" accept=".csv,text/csv" ref={fileRef} />
      </Field>
      {result ? <p className={result.startsWith('Import rejected') ? 'danger-notice' : 'warning'} style={{ whiteSpace: 'pre-line' }}>{result}</p> : null}
      <DataTable rows={rows} caption="Questionnaires" exportName="tprm-questionnaires" columns={[
        { key: 'title', label: 'Title', render: (row) => row.title },
        { key: 'state', label: 'State', render: (row) => row.state, sortValue: (row) => row.state },
        { key: 'answers', label: 'Answers', render: (row) => `${row.answered}/${row.total}` },
        { key: 'actions', label: 'Actions', render: (row) => (
          <span className="button-row">
            {row.state === 'DRAFT' ? <Button disabled={issue.pending} onClick={() => void issue.run(row.id)}>Mark issued</Button> : null}
            <Button onClick={() => downloadText(`questionnaire-${row.id.slice(0, 8)}.csv`, exportQuestionnaireCsv(row))}>Export CSV</Button>
            {row.state === 'ISSUED' || row.state === 'RETURNED' ? <Button disabled={importCsv.pending} onClick={() => void importCsv.run(row.id)}>Import answers</Button> : null}
            {(row.state === 'ISSUED' || row.state === 'RETURNED') && frameworkLabels.length > 0 ? <Button disabled={crosswalk.pending} onClick={() => void crosswalk.run(row.id)}>Import via crosswalk</Button> : null}
            {row.state === 'RETURNED' || row.state === 'IMPORTED' ? <Button disabled={apply.pending} onClick={() => void apply.run(row.id)}>Apply to draft assessment</Button> : null}
          </span>
        ) },
      ]} />
      {frameworkLabels.length > 0 ? (
        <Field id="crosswalk-label" label="External format for crosswalk import">
          <select id="crosswalk-label" value={crosswalkLabel} onChange={(event) => setCrosswalkLabel(event.target.value)}>
            <option value="">Choose format label</option>
            {frameworkLabels.map((label) => <option key={label} value={label}>{label}</option>)}
          </select>
        </Field>
      ) : null}
      <h3 style={{ marginTop: '1rem' }}>
        External format crosswalk{' '}
        <Button onClick={() => setShowMappings(!showMappings)}>{showMappings ? 'Hide' : 'Manage mappings'}</Button>
      </h3>
      {showMappings ? (
        <div>
          <p className="muted">Map external questionnaire question identifiers (the references your counterparties use in their own formats) onto internal controls. Only identifiers you supply are stored - no third-party questionnaire content. Import then translates supplier answers through this crosswalk.</p>
          <form className="form-panel" onSubmit={(event) => { event.preventDefault(); void saveMapping.run(undefined); }}>
            <div className="grid grid-2">
              <Field id="map-label" label="Format label"><input id="map-label" value={mapLabel} onChange={(e) => setMapLabel(e.target.value)} placeholder="e.g. SIG Lite 2024" required /></Field>
              <Field id="map-external" label="External question ID"><input id="map-external" value={mapExternalId} onChange={(e) => setMapExternalId(e.target.value)} placeholder="e.g. A.1.1" required /></Field>
              <Field id="map-control" label="Internal control"><select id="map-control" value={mapControlId} onChange={(e) => setMapControlId(e.target.value)} required><option value="">Choose control</option>{controls.map((control) => <option key={control.id} value={control.id}>{control.code} - {control.question.slice(0, 60)}</option>)}</select></Field>
              <Field id="map-note" label="Note"><input id="map-note" value={mapNote} onChange={(e) => setMapNote(e.target.value)} /></Field>
            </div>
            <Button type="submit" variant="primary" disabled={saveMapping.pending || !mapLabel.trim() || !mapExternalId.trim() || !mapControlId}>Save mapping</Button>
            {saveMapping.error ? <p className="danger-notice">{saveMapping.error}</p> : null}
          </form>
          <DataTable rows={mappings} caption="Crosswalk mappings" exportName="tprm-questionnaire-mappings" columns={[
            { key: 'label', label: 'Format', render: (row) => row.frameworkLabel, sortValue: (row) => row.frameworkLabel },
            { key: 'external', label: 'External ID', render: (row) => row.externalId },
            { key: 'control', label: 'Control', render: (row) => controls.find((control) => control.id === row.controlId)?.code ?? row.controlId },
            { key: 'note', label: 'Note', render: (row) => row.note },
            { key: 'actions', label: '', render: (row) => <Button disabled={removeMapping.pending} onClick={() => void removeMapping.run(row.id)}>Remove</Button> },
          ]} />
        </div>
      ) : null}
    </section>
  );
}
