import { useState, type JSX } from 'react';
import { useWorkspace } from '@/app/WorkspaceProvider';
import { useMutation } from '@/hooks/useMutation';
import { DEFAULT_RISK_CONFIG } from '@/domain/inherentRisk';
import type { PolicyVersion, RiskScaleConfigData } from '@/domain/types';
import { Button, Field } from './ui';

const WEIGHT_LABELS: Record<keyof RiskScaleConfigData['weights'], string> = {
  functionCriticality: 'Function criticality',
  personalData: 'Personal data',
  dataClasses: 'Data class breadth',
  accessLevel: 'Access level',
  substitutability: 'Substitutability',
  geography: 'Geography',
  costConcentration: 'Cost concentration',
};

/**
 * Governance parameter editor. Deliberately lives in the POLICY versioning
 * flow, not casual settings: risk weights, tier thresholds and cadences are
 * governance decisions - they are edited while a policy is DRAFT and frozen
 * when the policy is independently approved. Every change carries the
 * operator's rationale into the audit chain.
 */
export function RiskConfigEditor(props: { policy: PolicyVersion }): JSX.Element {
  const { serviceContext } = useWorkspace();
  const base = props.policy.riskConfig ?? DEFAULT_RISK_CONFIG;
  const [open, setOpen] = useState(false);
  const [weights, setWeights] = useState({ ...base.weights });
  const [tier1, setTier1] = useState(base.tierThresholds.tier1);
  const [tier2, setTier2] = useState(base.tierThresholds.tier2);
  const [reassess, setReassess] = useState({ ...base.reassessMonths });
  const [remediation, setRemediation] = useState<Record<string, Record<string, number>>>(JSON.parse(JSON.stringify(base.remediationDays)) as Record<string, Record<string, number>>);
  const [rationale, setRationale] = useState('');
  const editable = props.policy.status === 'DRAFT';
  const save = useMutation<undefined, undefined>(async () => {
    if (!serviceContext) throw new Error('Workspace not ready');
    if (tier1 <= tier2) throw new Error('Tier 1 threshold must be higher than tier 2 - otherwise every arrangement collapses into tier 1');
    const totalWeight = Object.values(weights).reduce((sum, value) => sum + value, 0);
    if (totalWeight <= 0) throw new Error('Weights cannot all be zero');
    const config: RiskScaleConfigData = {
      weights: { ...weights },
      tierThresholds: { tier1, tier2 },
      reassessMonths: { ...reassess },
      remediationDays: remediation as RiskScaleConfigData['remediationDays'],
    };
    await serviceContext.repo.update(serviceContext, 'policies', props.policy.id, { riskConfig: config }, { expectedRevision: props.policy.revision, rationale: rationale.trim() });
  });
  if (!open) {
    return (
      <span>
        <Button disabled={!editable} title={editable ? undefined : 'Only draft policies can be edited - create a new draft version to change governance parameters'} onClick={() => setOpen(true)}>
          {props.policy.riskConfig ? 'View governance parameters' : 'Configure governance parameters'}
        </Button>
        {!editable && props.policy.status !== 'DRAFT' ? <span className="muted"> frozen at approval</span> : null}
      </span>
    );
  }
  return (
    <section className="form-panel risk-config-editor">
      <h3>Governance parameters — {props.policy.version} ({props.policy.status})</h3>
      <p className="muted">These weights shape inherent-risk tiering, which drives assessment depth, reassessment cadence and remediation deadlines. Editing is only possible while the policy is draft; approval freezes them.</p>
      <h4>Factor weights</h4>
      <div className="grid grid-4">
        {(Object.keys(WEIGHT_LABELS) as (keyof RiskScaleConfigData['weights'])[]).map((key) => (
          <Field key={key} id={`w-${key}`} label={WEIGHT_LABELS[key]}>
            <input id={`w-${key}`} type="number" min="0" max="10" value={weights[key]} disabled={!editable} onChange={(event) => setWeights((prev) => ({ ...prev, [key]: Number.parseInt(event.target.value, 10) || 0 }))} />
          </Field>
        ))}
      </div>
      <h4>Tier thresholds (score out of 100)</h4>
      <div className="grid grid-4">
        <Field id="th-tier1" label="Tier 1 at or above"><input id="th-tier1" type="number" min="1" max="100" value={tier1} disabled={!editable} onChange={(event) => setTier1(Number.parseInt(event.target.value, 10) || 0)} /></Field>
        <Field id="th-tier2" label="Tier 2 at or above"><input id="th-tier2" type="number" min="0" max="100" value={tier2} disabled={!editable} onChange={(event) => setTier2(Number.parseInt(event.target.value, 10) || 0)} /></Field>
        {(['1', '2', '3'] as const).map((tier) => (
          <Field key={tier} id={`re-${tier}`} label={`Tier ${tier} reassessment (months)`}>
            <input id={`re-${tier}`} type="number" min="1" max="120" value={reassess[tier]} disabled={!editable} onChange={(event) => setReassess((prev) => ({ ...prev, [tier]: Number.parseInt(event.target.value, 10) || 12 }))} />
          </Field>
        ))}
      </div>
      <h4>Remediation deadlines (days by tier and severity)</h4>
      <table className="simulation-detail">
        <thead><tr><th>Tier</th><th>Critical</th><th>High</th><th>Medium</th><th>Low</th></tr></thead>
        <tbody>
          {(['1', '2', '3'] as const).map((tier) => (
            <tr key={tier}>
              <td>Tier {tier}</td>
              {(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'] as const).map((severity) => (
                <td key={severity}>
                  <input aria-label={`Tier ${tier} ${severity} remediation days`} type="number" min="1" max="365" value={remediation[tier]?.[severity] ?? 90} disabled={!editable} style={{ width: '4.5rem' }} onChange={(event) => setRemediation((prev) => ({ ...prev, [tier]: { ...prev[tier], [severity]: Number.parseInt(event.target.value, 10) || 90 } }))} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {editable ? (
        <>
          <Field id="rc-rationale" label="Why are these parameters changing? (recorded verbatim in the audit chain)">
            <textarea id="rc-rationale" value={rationale} onChange={(event) => setRationale(event.target.value)} rows={2} placeholder="e.g. Board risk appetite review - access-level exposure weighted higher after the incident" />
          </Field>
          <div className="button-row">
            <Button variant="primary" disabled={save.pending || rationale.trim().length < 10} onClick={() => void save.run(undefined).then(() => { if (!save.error) setOpen(false); })}>Save parameters</Button>
            <Button onClick={() => setOpen(false)}>Close</Button>
          </div>
        </>
      ) : <div className="button-row"><Button onClick={() => setOpen(false)}>Close</Button></div>}
      {save.error ? <p className="danger-notice">{save.error}</p> : null}
    </section>
  );
}
