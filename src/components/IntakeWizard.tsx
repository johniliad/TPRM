import { useMemo, useState, type JSX } from 'react';
import { useNavigate } from 'react-router-dom';
import { useWorkspace } from '@/app/WorkspaceProvider';
import { useMutation } from '@/hooks/useMutation';
import { createArrangement } from '@/application/arrangements';
import { computeInherentRisk, tierRequirements } from '@/domain/inherentRisk';
import type { Arrangement, BusinessFunction, Entity, Supplier, Tri } from '@/domain/types';
import { Button, Field } from './ui';

function parseCountries(text: string): string[] {
  return text.split(',').map((item) => item.trim().toUpperCase()).filter((item) => /^[A-Z]{2}$/.test(item));
}

/**
 * Guided arrangement intake - one thing per step, capturing the facts the
 * inherent-risk engine needs UP FRONT instead of fabricating silent defaults.
 * Unknown is an explicit, honest choice everywhere. The final step shows the
 * computed tier WITH its explanation before anything is created.
 */
export function IntakeWizard(props: { entities: Entity[]; suppliers: Supplier[]; functions: BusinessFunction[] }): JSX.Element {
  const navigate = useNavigate();
  const { serviceContext } = useWorkspace();
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [entityId, setEntityId] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [functionId, setFunctionId] = useState('');
  const [serviceKind, setServiceKind] = useState<'ICT' | 'NON_ICT' | 'MIXED' | 'UNKNOWN'>('UNKNOWN');
  const [accessLevel, setAccessLevel] = useState<'NONE' | 'LIMITED' | 'PRIVILEGED' | 'UNKNOWN'>('UNKNOWN');
  const [personalData, setPersonalData] = useState<Tri>('UNKNOWN');
  const [substitutability, setSubstitutability] = useState<'EASY' | 'DIFFICULT' | 'NONE' | 'UNKNOWN'>('UNKNOWN');
  const [countries, setCountries] = useState('');
  const create = useMutation<undefined, undefined>(async () => {
    if (!serviceContext) throw new Error('Workspace not ready');
    const parsed = parseCountries(countries);
    const input: Omit<Arrangement, 'id' | 'workspaceId' | 'createdAt' | 'updatedAt' | 'revision' | 'archivedAt'> = {
      entityId, supplierId, reference: `ARR-${Date.now().toString().slice(-6)}`, name: name.trim(), serviceKind, serviceTypeCode: null,
      ownerId: serviceContext.actorId ?? '', functionIds: functionId ? [functionId] : [], stage: 'DRAFT', startDate: null, endDate: null, renewalDate: null, noticeDays: null,
      deliveryCountries: parsed, processingCountries: parsed, storageCountries: parsed, personalData, dataClasses: [], substitutability, alternatives: [], annualCostMinor: null, currency: null,
      accessLevel,
    };
    const record = await createArrangement(serviceContext, input);
    navigate(`/app/arrangements/${record.id}`);
  });
  const preview = useMemo(() => {
    const linked = props.functions.filter((item) => item.id === functionId);
    return computeInherentRisk({
      functionIds: functionId ? [functionId] : [], personalData, dataClasses: [], substitutability,
      processingCountries: parseCountries(countries), storageCountries: parseCountries(countries), deliveryCountries: parseCountries(countries),
      annualCostMinor: null, accessLevel,
    }, linked);
  }, [functionId, personalData, substitutability, countries, accessLevel, props.functions]);
  const step1Valid = name.trim().length > 0 && entityId !== '' && supplierId !== '';
  const reqs = tierRequirements(preview.tier);
  return (
    <section className="form-panel intake-wizard" aria-label="Guided arrangement intake">
      <h2>New arrangement — guided intake <span className="muted">step {step + 1} of 3</span></h2>
      {step === 0 ? (
        <div>
          <p className="muted">Who is involved and what is the service? The supplier must already exist in the directory — add it in Suppliers first if needed.</p>
          <div className="grid grid-2">
            <Field id="wiz-name" label="Arrangement name"><input id="wiz-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Core banking platform hosting" /></Field>
            <Field id="wiz-entity" label="Your entity"><select id="wiz-entity" value={entityId} onChange={(event) => setEntityId(event.target.value)}><option value="">Select</option>{props.entities.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
            <Field id="wiz-supplier" label="Supplier"><select id="wiz-supplier" value={supplierId} onChange={(event) => setSupplierId(event.target.value)}><option value="">Select</option>{props.suppliers.map((item) => <option key={item.id} value={item.id}>{item.legalName}</option>)}</select></Field>
            <Field id="wiz-function" label="Business function supported"><select id="wiz-function" value={functionId} onChange={(event) => setFunctionId(event.target.value)}><option value="">Select</option>{props.functions.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
          </div>
          <div className="button-row"><Button variant="primary" disabled={!step1Valid} onClick={() => setStep(1)}>Continue</Button></div>
        </div>
      ) : null}
      {step === 1 ? (
        <div>
          <p className="muted">What access does the supplier have and what data is involved? Answer honestly — choose Unknown rather than guessing; unknowns are visible and can be corrected later.</p>
          <div className="grid grid-2">
            <Field id="wiz-kind" label="Service kind"><select id="wiz-kind" value={serviceKind} onChange={(event) => setServiceKind(event.target.value as typeof serviceKind)}>
              <option value="UNKNOWN">Unknown — not yet determined</option><option value="ICT">ICT service</option><option value="NON_ICT">Non-ICT service</option><option value="MIXED">Mixed</option>
            </select></Field>
            <Field id="wiz-access" label="Supplier access to your systems or data"><select id="wiz-access" value={accessLevel} onChange={(event) => setAccessLevel(event.target.value as typeof accessLevel)}>
              <option value="UNKNOWN">Unknown — not yet determined</option><option value="NONE">No access</option><option value="LIMITED">Limited operational access</option><option value="PRIVILEGED">Privileged or administrative access</option>
            </select></Field>
            <Field id="wiz-pd" label="Personal data processed by the supplier"><select id="wiz-pd" value={personalData} onChange={(event) => setPersonalData(event.target.value as Tri)}>
              <option value="UNKNOWN">Unknown — not yet determined</option><option value="YES">Yes</option><option value="NO">No</option>
            </select></Field>
            <Field id="wiz-subst" label="How easily could another supplier take over?"><select id="wiz-subst" value={substitutability} onChange={(event) => setSubstitutability(event.target.value as typeof substitutability)}>
              <option value="UNKNOWN">Unknown — not yet assessed</option><option value="EASY">Easily substitutable</option><option value="DIFFICULT">Difficult to substitute</option><option value="NONE">No alternative exists</option>
            </select></Field>
            <Field id="wiz-countries" label="Countries involved (ISO codes, comma separated)"><input id="wiz-countries" value={countries} onChange={(event) => setCountries(event.target.value)} placeholder="e.g. GR, DE — where service is delivered and data handled" /></Field>
          </div>
          <div className="button-row"><Button onClick={() => setStep(0)}>Back</Button><Button variant="primary" onClick={() => setStep(2)}>Review risk tier</Button></div>
        </div>
      ) : null}
      {step === 2 ? (
        <div>
          <h3>Inherent risk assessment — before any controls are considered</h3>
          <p><strong>Tier {preview.tier}</strong> (score {Math.round(preview.score)}/100). {preview.tier === 1 ? 'Highest scrutiny: full control catalogue, annual reassessment, shortest remediation deadlines.' : preview.tier === 2 ? 'Standard scrutiny: mandatory and weighted controls, reassessment every two years.' : 'Baseline scrutiny: mandatory controls, reassessment every three years.'}</p>
          <p className="muted">Assessment depth: {reqs.assessmentDepth}; reassessment every {reqs.reassessMonths} months.</p>
          <table className="simulation-detail"><thead><tr><th>Factor</th><th>Your answer</th><th>Effect</th></tr></thead><tbody>
            {preview.factors.map((factor) => <tr key={factor.factor}><td>{factor.factor}</td><td>{factor.input}</td><td>{factor.unknown ? 'assumed — unknowns score as risk until you record facts' : 'recorded fact'}</td></tr>)}
          </tbody></table>
          <p className="muted">Unknowns deliberately score as risk: the absence of knowledge is itself exposure. You can correct every fact after creation — the tier recalculates automatically.</p>
          <div className="button-row">
            <Button onClick={() => setStep(1)}>Back</Button>
            <Button variant="primary" disabled={create.pending} onClick={() => void create.run(undefined)}>Create arrangement as draft</Button>
          </div>
          {create.error ? <p className="danger-notice">{create.error}</p> : null}
        </div>
      ) : null}
    </section>
  );
}
