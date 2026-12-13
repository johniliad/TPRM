import { useState, type JSX } from 'react';
import { useWorkspace } from '@/app/WorkspaceProvider';
import { useMutation } from '@/hooks/useMutation';
import { updateArrangementFacts, type ArrangementFactsPatch } from '@/application/records';
import type { Arrangement, BusinessFunction, Tri } from '@/domain/types';
import { Button, Field } from './ui';

function parseCountries(text: string): string[] {
  return text.split(',').map((item) => item.trim().toUpperCase()).filter((item) => /^[A-Z]{2}$/.test(item));
}

/**
 * Editable arrangement facts - the intake facts the inherent-risk engine,
 * applicability and gates all depend on. Every save requires the operator's
 * own rationale, recorded verbatim in the audit chain.
 */
export function ArrangementFactsEditor(props: { arrangement: Arrangement; functions: BusinessFunction[]; onSaved?: () => void }): JSX.Element {
  const { serviceContext } = useWorkspace();
  const a = props.arrangement;
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(a.name);
  const [reference, setReference] = useState(a.reference);
  const [serviceKind, setServiceKind] = useState(a.serviceKind);
  const [startDate, setStartDate] = useState(a.startDate ?? '');
  const [endDate, setEndDate] = useState(a.endDate ?? '');
  const [renewalDate, setRenewalDate] = useState(a.renewalDate ?? '');
  const [noticeDays, setNoticeDays] = useState(a.noticeDays !== null ? String(a.noticeDays) : '');
  const [delivery, setDelivery] = useState(a.deliveryCountries.join(', '));
  const [processing, setProcessing] = useState(a.processingCountries.join(', '));
  const [storage, setStorage] = useState(a.storageCountries.join(', '));
  const [personalData, setPersonalData] = useState<Tri>(a.personalData);
  const [dataClasses, setDataClasses] = useState(a.dataClasses.join(', '));
  const [substitutability, setSubstitutability] = useState(a.substitutability);
  const [accessLevel, setAccessLevel] = useState(a.accessLevel);
  const [annualCost, setAnnualCost] = useState(a.annualCostMinor !== null ? String(a.annualCostMinor / 100) : '');
  const [currency, setCurrency] = useState(a.currency ?? '');
  const [rationale, setRationale] = useState('');
  const save = useMutation<undefined, undefined>(async () => {
    if (!serviceContext) throw new Error('Workspace not ready');
    const patch: ArrangementFactsPatch = {
      name: name.trim(),
      reference: reference.trim(),
      serviceKind,
      startDate: startDate || null,
      endDate: endDate || null,
      renewalDate: renewalDate || null,
      noticeDays: noticeDays === '' ? null : Number.parseInt(noticeDays, 10),
      deliveryCountries: parseCountries(delivery),
      processingCountries: parseCountries(processing),
      storageCountries: parseCountries(storage),
      personalData,
      dataClasses: dataClasses.split(',').map((item) => item.trim()).filter((item) => item.length > 0),
      substitutability,
      accessLevel,
      annualCostMinor: annualCost === '' ? null : Math.round(Number.parseFloat(annualCost) * 100),
      currency: currency.trim().toUpperCase() || null,
    };
    await updateArrangementFacts(serviceContext, a.id, patch, a.revision, rationale.trim());
  });
  if (!editing) {
    return <Button onClick={() => setEditing(true)}>Edit arrangement facts</Button>;
  }
  return (
    <form className="form-panel" onSubmit={(event) => {
      event.preventDefault();
      void save.run(undefined).then(() => { if (!save.error) { setEditing(false); setRationale(''); props.onSaved?.(); } });
    }}>
      <h3>Edit arrangement facts</h3>
      <p className="muted">These facts drive inherent risk tiering, control applicability and lifecycle gates. Answer honestly - choose Unknown rather than guessing; you can correct it when you learn more.</p>
      <div className="grid grid-3">
        <Field id="edit-name" label="Name"><input id="edit-name" value={name} onChange={(event) => setName(event.target.value)} required /></Field>
        <Field id="edit-ref" label="Reference"><input id="edit-ref" value={reference} onChange={(event) => setReference(event.target.value)} required /></Field>
        <Field id="edit-kind" label="Service kind"><select id="edit-kind" value={serviceKind} onChange={(event) => setServiceKind(event.target.value as typeof serviceKind)}>
          <option value="ICT">ICT service</option><option value="NON_ICT">Non-ICT service</option><option value="MIXED">Mixed</option><option value="UNKNOWN">Unknown</option>
        </select></Field>
        <Field id="edit-start" label="Start date"><input id="edit-start" type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} /></Field>
        <Field id="edit-end" label="End date"><input id="edit-end" type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} /></Field>
        <Field id="edit-renewal" label="Renewal date"><input id="edit-renewal" type="date" value={renewalDate} onChange={(event) => setRenewalDate(event.target.value)} /></Field>
        <Field id="edit-notice" label="Notice period (days)"><input id="edit-notice" type="number" min="0" value={noticeDays} onChange={(event) => setNoticeDays(event.target.value)} placeholder="Unknown" /></Field>
        <Field id="edit-access" label="Supplier access to your systems/data"><select id="edit-access" value={accessLevel} onChange={(event) => setAccessLevel(event.target.value as typeof accessLevel)}>
          <option value="UNKNOWN">Unknown - not yet determined</option><option value="NONE">No access</option><option value="LIMITED">Limited operational access</option><option value="PRIVILEGED">Privileged or administrative access</option>
        </select></Field>
        <Field id="edit-pd" label="Personal data processed"><select id="edit-pd" value={personalData} onChange={(event) => setPersonalData(event.target.value as Tri)}>
          <option value="UNKNOWN">Unknown - not yet determined</option><option value="YES">Yes</option><option value="NO">No</option>
        </select></Field>
        <Field id="edit-classes" label="Data classes (comma separated)"><input id="edit-classes" value={dataClasses} onChange={(event) => setDataClasses(event.target.value)} placeholder="e.g. customer, financial, employee" /></Field>
        <Field id="edit-subst" label="Substitutability"><select id="edit-subst" value={substitutability} onChange={(event) => setSubstitutability(event.target.value as typeof substitutability)}>
          <option value="UNKNOWN">Unknown - not yet assessed</option><option value="EASY">Easily substitutable</option><option value="DIFFICULT">Difficult to substitute</option><option value="NONE">No alternative exists</option>
        </select></Field>
        <Field id="edit-cost" label="Annual cost"><input id="edit-cost" type="number" min="0" step="0.01" value={annualCost} onChange={(event) => setAnnualCost(event.target.value)} placeholder="Unknown" /></Field>
        <Field id="edit-ccy" label="Currency"><input id="edit-ccy" value={currency} onChange={(event) => setCurrency(event.target.value)} maxLength={3} placeholder="EUR" /></Field>
        <Field id="edit-delivery" label="Delivery countries (ISO codes)"><input id="edit-delivery" value={delivery} onChange={(event) => setDelivery(event.target.value)} placeholder="e.g. GR, DE" /></Field>
        <Field id="edit-processing" label="Processing countries"><input id="edit-processing" value={processing} onChange={(event) => setProcessing(event.target.value)} placeholder="e.g. GR, DE" /></Field>
        <Field id="edit-storage" label="Storage countries"><input id="edit-storage" value={storage} onChange={(event) => setStorage(event.target.value)} placeholder="e.g. GR, DE" /></Field>
      </div>
      <Field id="edit-rationale" label="Why are you making this correction? (recorded verbatim in the audit chain)">
        <textarea id="edit-rationale" value={rationale} onChange={(event) => setRationale(event.target.value)} required minLength={10} placeholder="e.g. Received the signed contract - recording actual dates, countries and data classes from it" />
      </Field>
      <div className="button-row">
        <Button type="submit" variant="primary" disabled={save.pending || rationale.trim().length < 10}>Save correction</Button>
        <Button type="button" onClick={() => setEditing(false)}>Cancel</Button>
      </div>
      {save.error ? <p className="danger-notice">{save.error}</p> : null}
    </form>
  );
}
