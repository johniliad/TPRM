import { useEffect, useRef, useState, type ButtonHTMLAttributes, type JSX, type ReactNode } from 'react';
import type { RiskBand } from '@/domain/types';
import { toCsv } from '@/export/csv';

function nodeText(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map((item) => nodeText(item)).join('');
  if (typeof node === 'object' && 'props' in node) {
    const children = (node as { props?: { children?: ReactNode } }).props?.children;
    return nodeText(children);
  }
  return '';
}

function downloadCsv(filename: string, csv: string): void {
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function Button(props: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'danger' }): JSX.Element {
  const { variant = 'secondary', className = '', ...rest } = props;
  return <button type="button" className={`button button-${variant} ${className}`} {...rest} />;
}

export function RiskBadge({ band }: { band: RiskBand }): JSX.Element {
  return <span className={`risk-badge risk-${band.toLowerCase()}`}>{band.replace('_', ' ')}</span>;
}

export function EmptyState(props: { title: string; description: string; action?: ReactNode }): JSX.Element {
  return (
    <section className="empty-state">
      <h3>{props.title}</h3>
      <p>{props.description}</p>
      {props.action}
    </section>
  );
}

export function ErrorState(props: { message: string; retry?: () => void }): JSX.Element {
  return (
    <section className="error-state" role="alert">
      <h3>Unable to complete request</h3>
      <p>{props.message}</p>
      {props.retry ? <Button onClick={props.retry}>Retry</Button> : null}
    </section>
  );
}

export function LoadingState({ label }: { label: string }): JSX.Element {
  return <p className="loading" role="status">{label}</p>;
}

export function Field(props: { id: string; label: string; error?: string; hint?: string; children: ReactNode }): JSX.Element {
  const descriptionId = `${props.id}-description`;
  return (
    <div className={`field ${props.error ? 'field-error' : ''}`}>
      <label htmlFor={props.id}>{props.label}</label>
      {props.children}
      {props.hint || props.error ? <p id={descriptionId} className="field-help">{props.error ?? props.hint}</p> : null}
    </div>
  );
}

export function ConfirmDialog({ open, title, description, onConfirm, onCancel, danger }: { open: boolean; title: string; description: string; onConfirm: () => void; onCancel: () => void; danger?: boolean }): JSX.Element | null {
  const previousFocus = useRef<Element | null>(null);
  useEffect(() => {
    if (!open) return;
    previousFocus.current = document.activeElement;
    document.querySelector<HTMLButtonElement>('[data-confirm-dialog="true"] .button-primary, [data-confirm-dialog="true"] .button-danger')?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel();
      if (event.key === 'Tab') {
        const dialog = document.querySelector('[data-confirm-dialog="true"]');
        const focusable = dialog ? [...dialog.querySelectorAll<HTMLElement>('button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])')] : [];
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (!first || !last) return;
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (previousFocus.current instanceof HTMLElement) previousFocus.current.focus();
    };
  }, [open, onCancel]);
  if (!open) return null;
  return (
    <div className="dialog-backdrop" role="presentation">
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="confirm-title" data-confirm-dialog="true">
        <h2 id="confirm-title">{title}</h2>
        <p>{description}</p>
        <div className="button-row">
          <Button onClick={onCancel}>Cancel</Button>
          <Button autoFocus variant={danger ? 'danger' : 'primary'} onClick={onConfirm}>Confirm</Button>
        </div>
      </div>
    </div>
  );
}

export interface Column<T> {
  key: string;
  label: string;
  render: (row: T) => ReactNode;
  sortValue?: (row: T) => string | number | null;
}

export function DataTable<T extends { id: string }>(props: {
  rows: readonly T[];
  columns: readonly Column<T>[];
  caption: string;
  onSelect?: (row: T) => void;
  exportName?: string;
}): JSX.Element {
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [direction, setDirection] = useState<'asc' | 'desc'>('asc');
  const [pageSize, setPageSize] = useState(25);
  const [page, setPage] = useState(0);
  const sorted = [...props.rows].sort((a, b) => {
    if (!sortKey) return 0;
    const column = props.columns.find((item) => item.key === sortKey);
    if (!column?.sortValue) return 0;
    const left = column.sortValue(a);
    const right = column.sortValue(b);
    if (left === null && right === null) return 0;
    if (left === null) return 1;
    if (right === null) return -1;
    const result = typeof left === 'number' && typeof right === 'number' ? left - right : String(left).localeCompare(String(right));
    return direction === 'asc' ? result : -result;
  });
  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const currentPage = Math.min(page, totalPages - 1);
  const visible = sorted.slice(currentPage * pageSize, (currentPage + 1) * pageSize);
  return (
    <div className="table-wrap">
      <div className="table-toolbar">
        <span>{props.rows.length} records</span>
        {props.exportName ? (
          <Button onClick={() => {
            const headers = props.columns.map((column) => column.label);
            const rows = sorted.map((row) => props.columns.map((column) => {
              const value = column.sortValue ? column.sortValue(row) : null;
              const text = nodeText(column.render(row)).trim();
              return text || (value === null ? '' : String(value));
            }));
            downloadCsv(`${props.exportName}.csv`, toCsv(headers, rows));
          }}>Export CSV</Button>
        ) : null}
        <label>
          Rows
          <select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(0); }}>
            {[25, 50, 100].map((size) => <option key={size} value={size}>{size}</option>)}
          </select>
        </label>
      </div>
      <table>
        <caption>{props.caption}</caption>
        <thead>
          <tr>
            {props.columns.map((column) => (
              <th key={column.key} aria-sort={sortKey === column.key ? (direction === 'asc' ? 'ascending' : 'descending') : 'none'}>
                {column.sortValue ? (
                  <button type="button" className="sort-button" onClick={() => {
                    if (sortKey === column.key) setDirection(direction === 'asc' ? 'desc' : 'asc');
                    else { setSortKey(column.key); setDirection('asc'); }
                  }}>{column.label}</button>
                ) : column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {visible.map((row) => (
            <tr
              key={row.id}
              tabIndex={props.onSelect ? 0 : -1}
              onClick={() => props.onSelect?.(row)}
              onKeyDown={(event) => {
                if (props.onSelect && (event.key === 'Enter' || event.key === ' ')) {
                  event.preventDefault();
                  props.onSelect(row);
                }
              }}
            >
              {props.columns.map((column) => <td key={column.key}>{column.render(row)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="pagination" aria-label="Table pagination">
        <Button disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Previous</Button>
        <span>Page {currentPage + 1} of {totalPages}</span>
        <Button disabled={currentPage >= totalPages - 1} onClick={() => setPage(currentPage + 1)}>Next</Button>
      </div>
    </div>
  );
}

const ALLOWED_SOURCE_HOSTS = new Set([
  'eur-lex.europa.eu',
  'www.eba.europa.eu',
  'www.enisa.europa.eu',
  'csrc.nist.gov',
  'cyber.gov.gr',
  'www.iliadis.net',
  'iliadis.net',
]);

function allowedSourceUrl(raw: string): string | null {
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' && ALLOWED_SOURCE_HOSTS.has(url.hostname) ? url.toString() : null;
  } catch {
    return null;
  }
}

export function SourceLink(props: { url: string; locator: string; label: string }): JSX.Element {
  const href = allowedSourceUrl(props.url);
  if (!href) return <span>{props.label} <span className="muted">({props.locator})</span></span>;
  return <a href={href} target="_blank" rel="noopener noreferrer">{props.label} <span className="muted">({props.locator})</span></a>;
}
