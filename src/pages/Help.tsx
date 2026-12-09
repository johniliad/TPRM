import type { JSX } from 'react';

export default function Help(): JSX.Element {
  return (
    <section>
      <header className="page-header"><div><h1>Help</h1><p>Synthetic TPRM demonstration workspace. This is not regulatory advice.</p></div></header>
      <div className="grid grid-2">
        <section className="card"><h2>Recommended demo path</h2><ol><li>Open <strong>Suppliers</strong> and select a high-criticality supplier.</li><li>Open <strong>Assessment</strong>, answer controls, attach evidence, then submit.</li><li>Review the assessment and record a decision.</li><li>Open <strong>Contracts</strong> and activate a contract.</li><li>Review <strong>Monitoring</strong>, <strong>Incidents</strong>, and <strong>Exit plans</strong>.</li><li>Open <strong>Audit</strong> and export a report or backup.</li></ol></section>
        <section className="card"><h2>Important boundaries</h2><ul><li>All data is synthetic and stored locally in IndexedDB.</li><li>Monitoring only refreshes when you click refresh.</li><li>No notification is sent to an authority.</li><li>Backup import/export is local file movement; confidentiality is by policy label only.</li></ul></section>
      </div>
    </section>
  );
}
