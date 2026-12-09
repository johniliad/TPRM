import type { Framework, Id, Incident, ISODateTime, Notification, RecordBase } from '@/domain/types';
import { gdprDeadline, nis2Deadlines } from '@/domain/notifications';
import { ValidationError } from '@/storage/repository';
import type { ServiceContext } from './context';
import { requireRole } from './context';
import { recordBase } from './helpers';

export async function createIncident(ctx: ServiceContext, input: Omit<Incident, keyof RecordBase>): Promise<Incident> {
  requireRole(ctx, ['ADMIN', 'BUSINESS_OWNER', 'RISK_REVIEWER', 'SECURITY_REVIEWER']);
  const record: Incident = { ...recordBase(ctx.workspaceId, ctx.now), ...input, state: input.state ?? 'OPEN' };
  return ctx.repo.create(ctx, 'incidents', record, { expectedRevision: null, rationale: 'Record supplier incident; reportability remains pending human review' });
}

export async function confirmReportability(
  ctx: ServiceContext,
  incidentId: Id,
  framework: Framework,
  input: { reportable: boolean; rationale: string; triggerAt: ISODateTime; authority: string },
): Promise<Notification[]> {
  requireRole(ctx, ['ADMIN', 'RISK_REVIEWER', 'SECURITY_REVIEWER', 'LEGAL_REVIEWER']);
  const incident = await ctx.repo.get(ctx, 'incidents', incidentId);
  if (!incident) throw new ValidationError('Incident not found');
  const created: Notification[] = [];
  if (!input.reportable) {
    const notification: Notification = {
      ...recordBase(ctx.workspaceId, ctx.now),
      incidentId,
      framework,
      kind: 'INITIAL',
      classification: 'NOT_REPORTABLE',
      triggerAt: input.triggerAt,
      deadlineAt: null,
      submittedAt: null,
      authority: input.authority,
      rationale: input.rationale,
      reviewerId: ctx.actorId,
      receiptEvidenceIds: [],
    };
    created.push(await ctx.repo.create(ctx, 'notifications', notification, { expectedRevision: null, rationale: 'Record human-confirmed non-reportability decision' }));
    return created;
  }
  const rows: Omit<Notification, keyof RecordBase>[] = [];
  if (framework === 'NIS2') {
    const deadlines = nis2Deadlines(input.triggerAt, null, false);
    rows.push(
      { incidentId, framework, kind: 'EARLY_WARNING', classification: 'REPORTABLE', triggerAt: input.triggerAt, deadlineAt: deadlines.earlyWarning, submittedAt: null, authority: input.authority, rationale: input.rationale, reviewerId: ctx.actorId, receiptEvidenceIds: [] },
      { incidentId, framework, kind: 'INITIAL', classification: 'REPORTABLE', triggerAt: input.triggerAt, deadlineAt: deadlines.notification, submittedAt: null, authority: input.authority, rationale: input.rationale, reviewerId: ctx.actorId, receiptEvidenceIds: [] },
    );
  } else if (framework === 'GDPR') {
    rows.push({ incidentId, framework, kind: 'PROCESSOR_NOTICE', classification: 'REPORTABLE', triggerAt: input.triggerAt, deadlineAt: gdprDeadline(input.triggerAt), submittedAt: null, authority: input.authority, rationale: input.rationale, reviewerId: ctx.actorId, receiptEvidenceIds: [] });
  } else {
    rows.push({ incidentId, framework, kind: 'INITIAL', classification: 'REPORTABLE', triggerAt: input.triggerAt, deadlineAt: null, submittedAt: null, authority: input.authority, rationale: `${input.rationale} Deadline requires approved legal/source-specific determination.`, reviewerId: ctx.actorId, receiptEvidenceIds: [] });
  }
  for (const row of rows) {
    created.push(await ctx.repo.create(ctx, 'notifications', { ...recordBase(ctx.workspaceId, ctx.now), ...row }, { expectedRevision: null, rationale: 'Create human-confirmed regulatory notification work item' }));
  }
  return created;
}

export async function recordSubmission(ctx: ServiceContext, notificationId: Id, submittedAt: ISODateTime, receiptEvidenceIds: Id[]): Promise<Notification> {
  requireRole(ctx, ['ADMIN', 'RISK_REVIEWER', 'LEGAL_REVIEWER']);
  const notification = await ctx.repo.get(ctx, 'notifications', notificationId);
  if (!notification) throw new ValidationError('Notification not found');
  const updated = await ctx.repo.update(ctx, 'notifications', notificationId, {
    submittedAt,
    receiptEvidenceIds,
  }, { expectedRevision: notification.revision, rationale: 'Record external submission receipt; application does not transmit to authorities' });
  if (notification.framework === 'NIS2' && notification.kind === 'INITIAL') {
    const existing = (await ctx.repo.list(ctx, 'notifications')).some((item) => item.incidentId === notification.incidentId && item.kind === 'FINAL' && !item.archivedAt);
    if (!existing) {
      const deadlines = nis2Deadlines(notification.triggerAt ?? submittedAt, submittedAt, false);
      const finalNotice: Notification = {
        ...recordBase(ctx.workspaceId, ctx.now),
        incidentId: notification.incidentId,
        framework: 'NIS2',
        kind: 'FINAL',
        classification: 'REPORTABLE',
        triggerAt: notification.triggerAt,
        deadlineAt: deadlines.final,
        submittedAt: null,
        authority: notification.authority,
        rationale: 'Final report clock derived from recorded initial notification submission; legal review required.',
        reviewerId: ctx.actorId,
        receiptEvidenceIds: [],
      };
      await ctx.repo.create(ctx, 'notifications', finalNotice, { expectedRevision: null, rationale: 'Create NIS2 final report work item from actual submission time' });
    }
  }
  return updated;
}
