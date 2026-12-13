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
          <span className="button-row">
            <Link className="button" to="/about">About</Link>
            <Link className="button" to="/about#disclaimer">Disclaimer</Link>
            <a className="button" href="https://www.iliadis.net/" target="_blank" rel="noopener noreferrer">iliadis.net</a>
            <Link className="button button-primary" to="/app">Launch synthetic workspace</Link>
          </span>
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
            <strong>Demonstration only — do not input any real data.</strong> This application is provided solely
            as a demonstration of what a TPRM application should do. It is not meant to be used by anyone to input
            any real data here: do not enter real supplier, contract, personal, financial or organisational data.
            The demo stores records in this browser using IndexedDB, performs no regulatory filing and does not
            provide a compliance certification, professional advice or legal opinion.{' '}
            <Link to="/about#disclaimer">Read the full disclaimer</Link>.
          </div>
          <div className="button-row">
            <Link className="button button-primary" to="/app">Open demo</Link>
            <Link className="button" to="/app/help">Methodology and limitations</Link>
          </div>
          <footer className="landing-footer" style={{ marginTop: '2rem', fontSize: '0.875rem' }}>
            <p>
              <a href="https://www.iliadis.net/#john-iliadis" target="_blank" rel="noopener noreferrer">Built by Dr. John ILIADIS</a>
              {' · '}Third Party Risk Assessment{' · '}
              <Link to="/about">About this product</Link>
            </p>
          </footer>
        </section>
      </div>
    </main>
  );
}
