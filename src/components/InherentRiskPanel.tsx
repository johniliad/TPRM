import { useState, type JSX } from 'react';
import type { Arrangement, BusinessFunction, PolicyVersion } from '@/domain/types';
import { computeInherentRisk, tierRequirements, DEFAULT_RISK_CONFIG } from '@/domain/inherentRisk';
import { useWorkspace } from '@/app/WorkspaceProvider';
import { useMutation } from '@/hooks/useMutation';
import { Button } from './ui';

/**
 * Explainable inherent risk panel: every factor, its input and its
 * contribution is visible. UNKNOWN inputs are flagged - absence of
 * knowledge contributes a deliberate non-zero score.
 */
export function InherentRiskPanel({ arrangement, functions, policy }: {
  arrangement: Arrangement;
  functions: readonly BusinessFunction[];
  policy: PolicyVersion | null;
}): JSX.Element {
  const { serviceContext } = useWorkspace();
  const [editing, setEditing] = useState(false);
  const config = policy?.riskConfig ?? DEFAULT_RISK_CONFIG;
  const linked = functions.filter((fn) => arrangement.functionIds.includes(fn.id));
  const result = computeInherentRisk(arrangement, linked, config);
  const requirements = tierRequirements(result.tier, config);
  const saveAccess = useMutation<string, undefined>(async (value) => {
    if (!serviceContext) return;
    await serviceContext.repo.update(serviceContext, 'arrangements', arrangement.id, { accessLevel: value as Arrangement['accessLevel'] }, { expectedRevision: arrangement.revision, rationale: `Record supplier access level: ${value}` });
    setEditing(false);
  });
  return (
    <section className="card">
      <h2>Inherent risk assessment</h2>
      <p>
        <strong>Score {result.score}/100</strong> — tier {result.tier} ({result.band}).{' '}
        {requirements.description}.
      </p>
      {result.unknownInputs.length > 0 ? (
        <p className="warning">Unresolved inputs inflate the score deliberately: {result.unknownInputs.join(', ')}. Record these facts to replace assumption with knowledge.</p>
      ) : null}
      <div className="radar-wrap" tabIndex={0}>
        <table className="simulation-detail">
          <thead><tr><th>Factor</th><th>Recorded input</th><th>Raw</th><th>Weight</th><th>Contribution</th></tr></thead>
          <tbody>
            {result.factors.map((factor) => (
              <tr key={factor.factor}>
                <td>{factor.factor}{factor.unknown ? ' (assumed)' : ''}</td>
                <td>{factor.input}</td>
                <td>{factor.rawScore}</td>
                <td>{factor.weight}</td>
                <td>{factor.contribution.toFixed(1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3>Supplier access level</h3>
      {editing ? (
        <form onSubmit={(event) => { event.preventDefault(); const select = event.currentTarget.elements.namedItem('accessLevel'); if (select instanceof HTMLSelectElement) void saveAccess.run(select.value); }}>
          <select id="access-level-edit" name="accessLevel" defaultValue={arrangement.accessLevel} aria-label="Access level">
            <option value="NONE">None - no system access</option>
            <option value="LIMITED">Limited - scoped accounts or read access</option>
            <option value="PRIVILEGED">Privileged - admin, API keys or broad access</option>
            <option value="UNKNOWN">Unknown - not yet determined</option>
          </select>
          <div className="button-row" style={{ marginTop: '0.5rem' }}>
            <Button type="submit" variant="primary" disabled={saveAccess.pending}>Save</Button>
            <Button type="button" onClick={() => setEditing(false)}>Cancel</Button>
          </div>
          {saveAccess.error ? <p className="danger-notice">{saveAccess.error}</p> : null}
        </form>
      ) : (
        <p>{arrangement.accessLevel} <Button onClick={() => setEditing(true)}>Change</Button></p>
      )}
      {!policy?.riskConfig ? <p><small>Using default risk scale weights. Governance can override them in the approved policy risk configuration.</small></p> : null}
    </section>
  );
}
