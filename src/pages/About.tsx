import type { JSX } from 'react';
import { Link } from 'react-router-dom';

export default function About(): JSX.Element {
  return (
    <section className="about-page" style={{ maxWidth: '52rem', margin: '2rem auto', padding: '0 1rem' }}>
      <h1>TPRM — Transparent Third-Party Risk Management</h1>
      <p>
        TPRM demonstrates what a third-party risk management application should do: manage the full
        lifecycle of supplier arrangements from intake and inherent-risk tiering through control
        assessment, evidence validation, continuous monitoring and audited exit — answering one
        question: <em>what deserves attention now, and why?</em>
      </p>
      <p>
        Its design philosophy is honesty over theatre: unknowns are first-class values that are
        disclosed rather than averaged away, every governed action carries the operator's own
        rationale into a tamper-evident audit chain, and no risk score is ever presented as more
        certain than the facts underneath it.
      </p>
      <h2>What it demonstrates</h2>
      <ul>
        <li>Inherent-risk scoring and automatic tiering that drives assessment depth, remediation deadlines and reassessment cadence</li>
        <li>Lifecycle gates enforced by rules, not by convention — an arrangement cannot advance while its prerequisites are unmet</li>
        <li>Control assessments where answers require evidence, and expired or unvalidated evidence cannot establish a met control</li>
        <li>Registers for findings, risk acceptances with mandatory expiry, contract obligations, external risk signals and incidents</li>
        <li>Deadline radar, data-quality gap tracking, concentration analysis, KPI trends and a DORA-aligned Register of Information extract</li>
        <li>Optional thin server sync with evidence file storage, read-only integration API and email digests</li>
      </ul>
      <h2 id="disclaimer">Important disclaimer</h2>
      <p>
        <strong>
          This application is provided solely as a demonstration of what a TPRM application should do.
          It is not meant to be used by anyone to input any real data here. Do not enter real supplier,
          contract, personal, financial or organisational data into this application.
        </strong>
      </p>
      <p>
        TPRM is provided for informational and educational purposes only. It is not endorsed, approved,
        certified or validated by any standards body, regulator, government authority or third party.
        Nothing produced by this application constitutes professional advice of any kind, and it must
        not be used as the sole basis for material business decisions.
      </p>
      <p>
        TPRM is an independently developed tool by{' '}
        <a href="https://www.iliadis.net/#john-iliadis" target="_blank" rel="noopener noreferrer">Dr. John ILIADIS</a>.
        It is not endorsed by, affiliated with, or validated by any regulator or any organisation
        referenced for contextual or methodological evidence.
      </p>
      <p><Link to="/app">Enter the application</Link> · <a href="https://www.iliadis.net/" target="_blank" rel="noopener noreferrer">iliadis.net</a></p>
    </section>
  );
}
