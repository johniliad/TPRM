import type { JSX } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';

const lifecycle = ['Evidence', 'Decision', 'Remediation', 'Monitoring', 'Exit'];

export default function Landing(): JSX.Element {
  return (
    <main className="landing">
      <div className="landing-inner">
        <nav className="landing-nav" aria-label="Public">
          <span className="brand"><ShieldCheck aria-hidden="true" /> TPRM</span>
          <Link className="button button-primary" to="/app">Launch synthetic workspace</Link>
        </nav>
        <section className="hero">
          <p className="status-badge">P0 browser-local demonstration</p>
          <h1>Third-party risk as a governed lifecycle</h1>
          <p>
            TPRM demonstrates relationship-level third-party risk and resilience management for ICT and non-ICT
            arrangements: inventory, applicability, evidence, decisions, contracts, dependencies, monitoring,
            incidents and exit readiness.
          </p>
          <div className="lifecycle-strip" aria-label="Lifecycle summary">
            {lifecycle.map((stage) => <span key={stage}>{stage}</span>)}
          </div>
          <div className="notice">
            <strong>Synthetic data only.</strong> The demo stores records in this browser using IndexedDB, makes no
            network calls, performs no regulatory filing and does not provide a compliance certification or legal opinion.
          </div>
          <div className="button-row">
            <Link className="button button-primary" to="/app">Open demo</Link>
            <Link className="button" to="/app/help">Methodology and limitations</Link>
          </div>
        </section>
      </div>
    </main>
  );
}
