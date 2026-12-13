import { useState, type JSX } from 'react';
import { Button, Field } from './ui';

/**
 * Inline rationale capture for governed actions. The audit chain is only as
 * honest as the reasons recorded in it - so significant actions ask the
 * operator WHY, in their own words, instead of writing boilerplate constants.
 *
 * Usage: render instead of the plain action button. On confirm, the parent's
 * mutation runs with the typed rationale.
 */
export function RationalePrompt(props: {
  actionLabel: string;
  promptLabel: string;
  placeholder?: string;
  variant?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
  onConfirm: (rationale: string) => void;
  pending?: boolean;
}): JSX.Element {
  const [open, setOpen] = useState(false);
  const [rationale, setRationale] = useState('');
  if (!open) {
    return (
      <Button variant={props.variant ?? 'secondary'} disabled={props.disabled} onClick={() => setOpen(true)}>
        {props.actionLabel}
      </Button>
    );
  }
  return (
    <span className="rationale-prompt">
      <Field id={`rationale-${props.actionLabel.replace(/\s+/g, '-').toLowerCase()}`} label={props.promptLabel}>
        <textarea
          id={`rationale-${props.actionLabel.replace(/\s+/g, '-').toLowerCase()}`}
          value={rationale}
          onChange={(event) => setRationale(event.target.value)}
          placeholder={props.placeholder ?? 'Record the actual reason - this text is written verbatim into the audit chain'}
          minLength={10}
          rows={2}
        />
      </Field>
      <span className="button-row">
        <Button
          variant={props.variant ?? 'primary'}
          disabled={props.pending || rationale.trim().length < 10}
          onClick={() => {
            props.onConfirm(rationale.trim());
            setRationale('');
            setOpen(false);
          }}
        >
          Confirm: {props.actionLabel}
        </Button>
        <Button onClick={() => { setOpen(false); setRationale(''); }}>Cancel</Button>
      </span>
    </span>
  );
}
