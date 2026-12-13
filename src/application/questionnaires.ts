import type { Answer, Id, Questionnaire, QuestionnaireItem, QuestionnaireMapping } from '@/domain/types';
import { controlApplicability } from '@/domain/applicability';
import { toCsv } from '@/export/csv';
import { ValidationError } from '@/storage/repository';
import type { ServiceContext } from './context';
import { requireRole } from './context';
import { recordBase } from './helpers';
import { parseCsv } from './csvImport';

const ANSWERS: readonly Answer[] = ['MET', 'PARTIAL', 'NOT_MET', 'UNKNOWN', 'NA'];

/**
 * Generate a supplier-facing questionnaire from the controls applicable to an
 * arrangement. Question text is derived from the internal control catalogue;
 * no third-party copyrighted questionnaire content is reproduced.
 */
export async function generateQuestionnaire(ctx: ServiceContext, arrangementId: Id): Promise<Questionnaire> {
  requireRole(ctx, ['ADMIN', 'BUSINESS_OWNER', 'RISK_REVIEWER']);
  const arrangement = await ctx.repo.get(ctx, 'arrangements', arrangementId);
  if (!arrangement || arrangement.archivedAt) throw new ValidationError('Arrangement not found');
  const [controls, functions, scopes] = await Promise.all([
    ctx.repo.list(ctx, 'controls'),
    ctx.repo.list(ctx, 'functions'),
    ctx.repo.list(ctx, 'scopeDecisions'),
  ]);
  const linkedFunctions = functions.filter((item) => arrangement.functionIds.includes(item.id));
  const applicable = controls
    .filter((control) => !control.archivedAt)
    .filter((control) => {
      const applicability = controlApplicability(control, arrangement, linkedFunctions, scopes);
      return applicability === 'APPLICABLE' || applicability === 'REVIEW_REQUIRED';
    })
    .sort((a, b) => a.code.localeCompare(b.code));
  if (applicable.length === 0) throw new ValidationError('No applicable controls; resolve scope before generating a questionnaire');
  const items: QuestionnaireItem[] = applicable.map((control, index) => ({
    key: `Q${String(index + 1).padStart(3, '0')}`,
    controlId: control.id,
    question: control.question,
    evidenceHint: control.evidenceHint,
    answer: null,
    comment: '',
  }));
  const supplier = await ctx.repo.get(ctx, 'suppliers', arrangement.supplierId);
  const record: Questionnaire = {
    ...recordBase(ctx.workspaceId, ctx.now),
    arrangementId,
    supplierId: arrangement.supplierId,
    title: `Supplier questionnaire - ${arrangement.name} - ${supplier?.legalName ?? 'supplier'}`,
    state: 'DRAFT',
    items,
    issuedAt: null,
    returnedAt: null,
    assessmentId: null,
  };
  return ctx.repo.create(ctx, 'questionnaires', record, { expectedRevision: null, rationale: 'Generate supplier questionnaire from applicable controls' });
}

export async function markQuestionnaireIssued(ctx: ServiceContext, questionnaireId: Id): Promise<Questionnaire> {
  requireRole(ctx, ['ADMIN', 'BUSINESS_OWNER', 'RISK_REVIEWER']);
  const questionnaire = await ctx.repo.get(ctx, 'questionnaires', questionnaireId);
  if (!questionnaire) throw new ValidationError('Questionnaire not found');
  if (questionnaire.state !== 'DRAFT') throw new ValidationError('Only draft questionnaires can be issued');
  return ctx.repo.update(ctx, 'questionnaires', questionnaireId, { state: 'ISSUED', issuedAt: ctx.now }, { expectedRevision: questionnaire.revision, rationale: 'Mark questionnaire as issued to supplier' });
}

/** CSV the supplier fills in. Answers must be one of MET, PARTIAL, NOT_MET, UNKNOWN, NA. */
export function exportQuestionnaireCsv(questionnaire: Questionnaire): string {
  return toCsv(
    ['key', 'question', 'evidence_hint', 'answer', 'comment'],
    questionnaire.items.map((item) => [item.key, item.question, item.evidenceHint, item.answer ?? '', item.comment]),
    'OFFICIAL',
  );
}

export interface QuestionnaireImportResult {
  updated: number;
  errors: string[];
  questionnaire: Questionnaire | null;
}

/**
 * Import a completed questionnaire CSV. Rows are matched by the stable key
 * column; unknown keys and invalid answers are reported and never written.
 * The import is atomic: any row error rejects the whole file.
 */
export async function importQuestionnaireCsv(ctx: ServiceContext, questionnaireId: Id, csvText: string): Promise<QuestionnaireImportResult> {
  requireRole(ctx, ['ADMIN', 'BUSINESS_OWNER', 'RISK_REVIEWER', 'SECURITY_REVIEWER']);
  const questionnaire = await ctx.repo.get(ctx, 'questionnaires', questionnaireId);
  if (!questionnaire) throw new ValidationError('Questionnaire not found');
  if (questionnaire.state !== 'ISSUED' && questionnaire.state !== 'RETURNED') {
    throw new ValidationError('Questionnaire must be issued before responses can be imported');
  }
  const rows = parseCsv(csvText);
  const [header, ...dataRows] = rows;
  if (!header) throw new ValidationError('CSV file is empty');
  const columns = header.map((cell) => cell.trim().toLowerCase().replace(/[^a-z0-9]/g, ''));
  const keyIndex = columns.indexOf('key');
  const answerIndex = columns.indexOf('answer');
  const commentIndex = columns.indexOf('comment');
  if (keyIndex === -1 || answerIndex === -1) throw new ValidationError('CSV must contain key and answer columns');
  const errors: string[] = [];
  const byKey = new Map(questionnaire.items.map((item) => [item.key, item]));
  const updates = new Map<string, { answer: Answer | null; comment: string }>();
  dataRows.forEach((cells, rowIndex) => {
    const line = rowIndex + 2;
    const key = (cells[keyIndex] ?? '').trim();
    const rawAnswer = (cells[answerIndex] ?? '').trim().toUpperCase();
    const comment = commentIndex === -1 ? '' : (cells[commentIndex] ?? '').trim();
    if (!byKey.has(key)) {
      errors.push(`Row ${line}: unknown item key "${key}"`);
      return;
    }
    if (rawAnswer === '') {
      updates.set(key, { answer: null, comment });
      return;
    }
    if (!ANSWERS.includes(rawAnswer as Answer)) {
      errors.push(`Row ${line}: invalid answer "${rawAnswer}" - expected one of ${ANSWERS.join(', ')}`);
      return;
    }
    updates.set(key, { answer: rawAnswer as Answer, comment });
  });
  if (errors.length > 0) return { updated: 0, errors, questionnaire: null };
  const items = questionnaire.items.map((item) => {
    const update = updates.get(item.key);
    return update ? { ...item, answer: update.answer, comment: update.comment } : item;
  });
  const answeredCount = items.filter((item) => item.answer !== null).length;
  const updated = await ctx.repo.update(ctx, 'questionnaires', questionnaireId, {
    items,
    state: 'RETURNED',
    returnedAt: ctx.now,
  }, { expectedRevision: questionnaire.revision, rationale: `Import supplier questionnaire responses (${answeredCount} answers)` });
  return { updated: answeredCount, errors: [], questionnaire: updated };
}

/**
 * Copy questionnaire answers into the responses of a draft assessment for the
 * same arrangement, where the item maps to a control in scope. Existing
 * responses are not overwritten - only unanswered controls are filled.
 */
export async function applyQuestionnaireToAssessment(ctx: ServiceContext, questionnaireId: Id, assessmentId: Id): Promise<{ applied: number; skipped: number }> {
  requireRole(ctx, ['ADMIN', 'RISK_REVIEWER', 'SECURITY_REVIEWER']);
  const questionnaire = await ctx.repo.get(ctx, 'questionnaires', questionnaireId);
  if (!questionnaire) throw new ValidationError('Questionnaire not found');
  const assessment = await ctx.repo.get(ctx, 'assessments', assessmentId);
  if (!assessment || assessment.archivedAt) throw new ValidationError('Assessment not found');
  if (assessment.arrangementId !== questionnaire.arrangementId) throw new ValidationError('Assessment and questionnaire belong to different arrangements');
  if (assessment.state !== 'DRAFT') throw new ValidationError('Answers can only be applied to a draft assessment; they remain subject to assessor review');
  const responses = await ctx.repo.list(ctx, 'responses');
  let applied = 0;
  let skipped = 0;
  for (const item of questionnaire.items) {
    if (!item.controlId || !item.answer) { skipped += 1; continue; }
    if (!assessment.controlIds.includes(item.controlId)) { skipped += 1; continue; }
    const existing = responses.find((response) => response.assessmentId === assessmentId && response.controlId === item.controlId && !response.archivedAt);
    if (existing) { skipped += 1; continue; }
    if (item.answer === 'NA' && !item.comment) { skipped += 1; continue; }
    const record = {
      ...recordBase(ctx.workspaceId, ctx.now),
      assessmentId,
      controlId: item.controlId,
      answer: item.answer,
      explanation: item.comment ? `Supplier questionnaire response: ${item.comment}` : 'Supplier questionnaire response - assessor review required',
      evidenceIds: [],
      reviewerId: null,
      reviewedAt: null,
      naRationale: item.answer === 'NA' ? `Supplier declared not applicable: ${item.comment}` : null,
      naApprovedBy: null,
    };
    await ctx.repo.create(ctx, 'responses', record, { expectedRevision: null, rationale: 'Apply supplier questionnaire answer to draft assessment - requires assessor verification' });
    applied += 1;
  }
  if (questionnaire.assessmentId !== assessmentId) {
    await ctx.repo.update(ctx, 'questionnaires', questionnaireId, { assessmentId, state: 'IMPORTED' }, { expectedRevision: questionnaire.revision, rationale: 'Link questionnaire to assessment' });
  }
  return { applied, skipped };
}

/* ---------- External format mapping (SIG/CAIQ crosswalk) ---------- */

/**
 * Save a user-maintained crosswalk entry: an external questionnaire question
 * identifier (e.g. a SIG or CAIQ reference the user's counterparties use)
 * mapped onto an internal control. No copyrighted question text is stored -
 * only the identifier the user themselves supplies.
 */
export async function saveQuestionnaireMapping(ctx: ServiceContext, input: { frameworkLabel: string; externalId: string; controlId: Id; note: string }): Promise<QuestionnaireMapping> {
  requireRole(ctx, ['ADMIN', 'RISK_REVIEWER']);
  const control = await ctx.repo.get(ctx, 'controls', input.controlId);
  if (!control || control.archivedAt) throw new ValidationError('Control not found for mapping');
  const existing = await ctx.repo.list(ctx, 'questionnaireMappings');
  const duplicate = existing.find((item) => !item.archivedAt && item.frameworkLabel === input.frameworkLabel && item.externalId === input.externalId);
  if (duplicate) {
    return ctx.repo.update(ctx, 'questionnaireMappings', duplicate.id, { controlId: input.controlId, note: input.note }, { expectedRevision: duplicate.revision, rationale: 'Update external questionnaire mapping' });
  }
  const record: QuestionnaireMapping = { ...recordBase(ctx.workspaceId, ctx.now), ...input };
  return ctx.repo.create(ctx, 'questionnaireMappings', record, { expectedRevision: null, rationale: 'Create external questionnaire mapping' });
}

export async function deleteQuestionnaireMapping(ctx: ServiceContext, mappingId: Id): Promise<void> {
  requireRole(ctx, ['ADMIN', 'RISK_REVIEWER']);
  const mapping = await ctx.repo.get(ctx, 'questionnaireMappings', mappingId);
  if (!mapping) throw new ValidationError('Mapping not found');
  await ctx.repo.archive(ctx, 'questionnaireMappings', mappingId, { expectedRevision: mapping.revision, rationale: 'Remove external questionnaire mapping' });
}

/**
 * Import supplier answers given in an external format CSV. Expected columns:
 * question_id (the external identifier), answer, comment (header names are
 * normalised). Rows are translated through the user's own crosswalk into
 * control identifiers, then applied to the questionnaire items whose control
 * matches. Unmapped rows are reported and never written; any row error
 * rejects the whole file.
 */
export async function crosswalkImport(ctx: ServiceContext, questionnaireId: Id, frameworkLabel: string, csvText: string): Promise<QuestionnaireImportResult> {
  requireRole(ctx, ['ADMIN', 'BUSINESS_OWNER', 'RISK_REVIEWER', 'SECURITY_REVIEWER']);
  const questionnaire = await ctx.repo.get(ctx, 'questionnaires', questionnaireId);
  if (!questionnaire) throw new ValidationError('Questionnaire not found');
  if (questionnaire.state !== 'ISSUED' && questionnaire.state !== 'RETURNED') {
    throw new ValidationError('Questionnaire must be issued before responses can be imported');
  }
  const mappings = (await ctx.repo.list(ctx, 'questionnaireMappings')).filter((item) => !item.archivedAt && item.frameworkLabel === frameworkLabel);
  if (mappings.length === 0) throw new ValidationError(`No crosswalk mappings registered for "${frameworkLabel}" - maintain them below first`);
  const byExternalId = new Map(mappings.map((item) => [item.externalId.trim().toLowerCase(), item.controlId]));
  const rows = parseCsv(csvText);
  const [header, ...dataRows] = rows;
  if (!header) throw new ValidationError('CSV file is empty');
  const columns = header.map((cell) => cell.trim().toLowerCase().replace(/[^a-z0-9]/g, ''));
  const idIndex = columns.findIndex((cell) => ['questionid', 'id', 'reference', 'questionreference'].includes(cell));
  const answerIndex = columns.indexOf('answer');
  const commentIndex = columns.indexOf('comment');
  if (idIndex === -1 || answerIndex === -1) throw new ValidationError('CSV must contain a question identifier column (question_id/id/reference) and an answer column');
  const errors: string[] = [];
  const unmapped: string[] = [];
  const answersByControl = new Map<Id, { answer: Answer; comment: string }>();
  dataRows.forEach((cells, rowIndex) => {
    const line = rowIndex + 2;
    const externalId = (cells[idIndex] ?? '').trim();
    const rawAnswer = (cells[answerIndex] ?? '').trim().toUpperCase();
    const comment = commentIndex === -1 ? '' : (cells[commentIndex] ?? '').trim();
    if (externalId === '' && rawAnswer === '') return;
    const controlId = byExternalId.get(externalId.toLowerCase());
    if (!controlId) {
      unmapped.push(`Row ${line}: no mapping for "${externalId}"`);
      return;
    }
    if (!ANSWERS.includes(rawAnswer as Answer)) {
      errors.push(`Row ${line}: invalid answer "${rawAnswer}"`);
      return;
    }
    answersByControl.set(controlId, { answer: rawAnswer as Answer, comment });
  });
  if (errors.length > 0) return { updated: 0, errors, questionnaire: null };
  if (unmapped.length > 0) return { updated: 0, errors: [`${unmapped.length} row(s) reference unmapped question identifiers - register mappings or correct the file:`, ...unmapped.slice(0, 20)], questionnaire: null };
  let updated = 0;
  const items = questionnaire.items.map((item) => {
    if (!item.controlId) return item;
    const answer = answersByControl.get(item.controlId);
    if (!answer) return item;
    updated += 1;
    return { ...item, answer: answer.answer, comment: answer.comment };
  });
  if (updated === 0) return { updated: 0, errors: ['No questionnaire items matched the mapped controls - the crosswalk does not overlap this questionnaire'], questionnaire: null };
  const saved = await ctx.repo.update(ctx, 'questionnaires', questionnaireId, {
    items,
    state: 'RETURNED',
    returnedAt: ctx.now,
  }, { expectedRevision: questionnaire.revision, rationale: `Import external-format supplier responses via ${frameworkLabel} crosswalk (${updated} answers)` });
  return { updated, errors: [], questionnaire: saved };
}

