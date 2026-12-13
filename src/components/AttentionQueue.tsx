import type { JSX } from 'react';
import type { DeadlineItem, DataQualityRow } from './insights';
import type { Task } from '@/domain/types';

export interface AttentionItem {
  key: string;
  severity: 'overdue' | 'urgent' | 'attention';
  title: string;
  why: string;
  path: string;
}

/**
 * Few-style exception monitor: the FIRST thing on the home screen is what
 * needs attention and why, ranked by consequence - not descriptive statistics.
 * Every row links to where the issue is resolved. Unknowns count as first-class
 * exceptions, per the honest-UNKNOWN philosophy.
 */
export function AttentionQueue(props: {
  deadlines: readonly DeadlineItem[];
  tasks: readonly Task[];
  quality: readonly DataQualityRow[];
  overdueFindings: number;
  asOf: string;
  onOpen: (path: string) => void;
}): JSX.Element {
  const items: AttentionItem[] = [];
  for (const item of props.deadlines.filter((entry) => entry.severity === 'overdue')) {
    items.push({ key: `dl-${item.key}`, severity: 'overdue', title: item.label, why: `${item.kind} deadline was ${item.date} - already overdue`, path: item.path });
  }
  for (const task of props.tasks.filter((entry) => entry.state === 'OPEN' && entry.dueDate !== null && entry.dueDate < props.asOf)) {
    items.push({ key: `task-${task.id}`, severity: 'overdue', title: task.title, why: `Work item due ${task.dueDate} - already overdue`, path: '/app/my-work' });
  }
  if (props.overdueFindings > 0) {
    items.push({ key: 'findings-overdue', severity: 'overdue', title: `${props.overdueFindings} remediation finding(s) past their deadline`, why: 'Overdue findings mean unremediated known weaknesses', path: '/app/findings' });
  }
  for (const item of props.deadlines.filter((entry) => entry.severity === 'soon')) {
    items.push({ key: `soon-${item.key}`, severity: 'urgent', title: item.label, why: `${item.kind} deadline ${item.date} - within 30 days`, path: item.path });
  }
  for (const row of props.quality.filter((entry) => entry.count > 0)) {
    items.push({ key: `q-${row.key}`, severity: 'attention', title: `${row.count} × ${row.label.toLowerCase()}`, why: row.detail, path: row.path });
  }
  const rank = { overdue: 0, urgent: 1, attention: 2 } as const;
  items.sort((a, b) => rank[a.severity] - rank[b.severity]);
  const visible = items.slice(0, 15);
  return (
    <section className="card attention-queue">
      <h2>Needs attention {items.length > 0 ? <span className="muted">{items.length} item(s), ranked by consequence</span> : null}</h2>
      {items.length === 0 ? (
        <p className="muted">Nothing needs attention right now - no overdue deadlines, no stale work, no tracked data-quality gaps.</p>
      ) : (
        <div className="radar-wrap" tabIndex={0}>
          <table className="radar-table">
            <caption className="visually-hidden">Items needing attention, ranked by consequence</caption>
            <thead><tr><th>Priority</th><th>Item</th><th>Why it matters</th></tr></thead>
            <tbody>
              {visible.map((item) => (
                <tr key={item.key} tabIndex={0} onClick={() => props.onOpen(item.path)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); props.onOpen(item.path); } }}>
                  <td><span className={`status-badge deadline-${item.severity === 'overdue' ? 'overdue' : item.severity === 'urgent' ? 'soon' : 'upcoming'}`}>{item.severity === 'overdue' ? 'Overdue' : item.severity === 'urgent' ? 'Urgent' : 'Attention'}</span></td>
                  <td>{item.title}</td>
                  <td className="muted">{item.why}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {items.length > visible.length ? <p className="muted">Showing {visible.length} of {items.length} - resolve the top items first.</p> : null}
    </section>
  );
}
