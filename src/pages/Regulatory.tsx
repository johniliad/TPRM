import { useState, type JSX } from 'react';
import { SOURCE_CATALOG } from '@/regulatory/sources';
import { CONTROL_CATALOG, MECHANISM_COVERAGE } from '@/regulatory/controlCatalog';
import { DataTable, Field, SourceLink } from '@/components/ui';

export default function Regulatory(): JSX.Element {
  const [sourceCode, setSourceCode] = useState('S01');
  const source = SOURCE_CATALOG.find((item) => item.code === sourceCode) ?? SOURCE_CATALOG[0];
  if (!source) return <section><h1>Regulatory sources</h1><p>No source catalogue is configured.</p></section>;
  const controls = CONTROL_CATALOG.filter((control) => control.sourceCodes.includes(source.code));
  const mechanismCoverage = MECHANISM_COVERAGE.filter((item) => item.sourceCodes.includes(source.code));
  return (
    <section>
      <header className="page-header"><div><h1>Regulatory sources</h1><p>Catalog declarations in scope. This page does not render legal authority as verified fact.</p></div></header>
      <Field id="source" label="Source"><select id="source" value={source.code} onChange={(event) => setSourceCode(event.target.value)}>{SOURCE_CATALOG.map((item) => <option key={item.code} value={item.code}>{item.code} · {item.title}</option>)}</select></Field>
      <div className="grid grid-2">
        <section className="card"><h2>{source.code} · {source.title}</h2><p>{source.legalStatus} · version {source.version} · locator {source.locator}</p><p><SourceLink url={source.url} locator={source.locator} label="Canonical source" /></p><p>Review status: {source.reviewStatus}. Operator legal validation is required before relying on this mapping.</p></section>
        <section className="card"><h2>Mapped controls</h2><p>{controls.length} controls cite this source.</p></section>
      </div>
      {mechanismCoverage.length > 0 ? (
        <section className="card">
          <h2>Mechanism coverage</h2>
          {mechanismCoverage.map((item) => <p key={item.locator}><strong>{item.locator}</strong> — covered by application mechanism ({item.mechanism}), not control questions. {item.note}</p>)}
        </section>
      ) : null}
      <DataTable rows={controls.map((control) => ({ ...control, id: control.code }))} caption={`Controls mapping to ${source.code}`} columns={[
        { key: 'code', label: 'ID', render: (row) => row.code },
        { key: 'name', label: 'Control', render: (row) => row.question },
        { key: 'refs', label: 'References', render: (row) => row.locators.join(', ') },
        { key: 'scope', label: 'Scope', render: (row) => `${row.domain} · ${row.framework}` },
      ]} />
    </section>
  );
}
