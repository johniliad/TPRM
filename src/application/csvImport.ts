import { ZodError } from 'zod';
import type { ServiceContext } from '@/application/context';
import { recordBase } from '@/application/helpers';
import { parseRecord } from '@/domain/schemas';
import type { Arrangement, BusinessFunction, Supplier } from '@/domain/types';

export type ImportKind = 'suppliers' | 'functions' | 'arrangements';

export interface ImportRow<T> {
  index: number;
  record: T | null;
  errors: string[];
  warnings: string[];
}

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text.charAt(i);
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cell += '"'; i += 1; } else inQuotes = false;
      } else cell += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1;
      row.push(cell);
      cell = '';
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== '')) rows.push(row);
  return rows;
}

function normalizeHeader(header: string): string {
  return header.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
}

function asObjects(rows: string[][]): { headers: string[]; objects: Record<string, string>[] } {
  const [headerRow, ...dataRows] = rows;
  if (!headerRow) return { headers: [], objects: [] };
  const headers = headerRow.map(normalizeHeader);
  const objects = dataRows.map((cells) => {
    const obj: Record<string, string> = {};
    headers.forEach((header, i) => { obj[header] = (cells[i] ?? '').trim(); });
    return obj;
  });
  return { headers, objects };
}

const nullable = (value: string): string | null => value === '' ? null : value;
const optionalNumber = (value: string): number | null => {
  if (value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : Number.NaN;
};

function validate<T>(table: 'suppliers' | 'functions' | 'arrangements', candidate: unknown): { record: T | null; errors: string[] } {
  try {
    return { record: parseRecord(table, candidate) as T, errors: [] };
  } catch (error) {
    if (error instanceof ZodError) {
      return { record: null, errors: error.issues.slice(0, 5).map((issue) => `${issue.path.join('.') || 'record'}: ${issue.message}`) };
    }
    return { record: null, errors: [error instanceof Error ? error.message : String(error)] };
  }
}

export function previewSuppliers(ctx: ServiceContext, csvText: string): ImportRow<Supplier>[] {
  const { objects } = asObjects(parseCsv(csvText));
  return objects.map((obj, index) => {
    const candidate = {
      ...recordBase(ctx.workspaceId, ctx.now),
      legalName: obj.legalname ?? '',
      tradingName: nullable(obj.tradingname ?? ''),
      parentSupplierId: null,
      country: (obj.country ?? '').toUpperCase(),
      identifierType: (obj.identifiertype ?? 'UNKNOWN').toUpperCase(),
      identifier: nullable(obj.identifier ?? ''),
      website: nullable(obj.website ?? ''),
      contactRole: nullable(obj.contactrole ?? ''),
      contactEmail: nullable(obj.contactemail ?? ''),
      notes: obj.notes ?? '',
    };
    const { record, errors } = validate<Supplier>('suppliers', candidate);
    return { index, record, errors, warnings: [] };
  });
}

export function previewFunctions(ctx: ServiceContext, csvText: string, lookups: { entities: readonly { id: string; name: string }[]; actors: readonly { id: string; displayName: string }[] }): ImportRow<BusinessFunction>[] {
  const { objects } = asObjects(parseCsv(csvText));
  return objects.map((obj, index) => {
    const warnings: string[] = [];
    const entity = lookups.entities.find((item) => item.name.toLowerCase() === (obj.entity ?? '').toLowerCase());
    const owner = lookups.actors.find((item) => item.displayName.toLowerCase() === (obj.owner ?? '').toLowerCase());
    const candidate = {
      ...recordBase(ctx.workspaceId, ctx.now),
      entityId: entity?.id ?? '',
      name: obj.name ?? '',
      ownerId: owner?.id ?? '',
      criticality: (obj.criticality ?? 'UNKNOWN').toUpperCase(),
      criticalityRationale: obj.criticalityrationale ?? 'Imported without documented rationale — review required',
      rtoHours: optionalNumber(obj.rtohours ?? ''),
      rpoHours: optionalNumber(obj.rpohours ?? ''),
      impactToleranceHours: optionalNumber(obj.impacttolerancehours ?? ''),
      lastAssessment: nullable(obj.lastassessment ?? ''),
    };
    const { record, errors } = validate<BusinessFunction>('functions', candidate);
    const rowErrors = [...errors];
    if (!entity) rowErrors.push(`Entity "${obj.entity ?? ''}" not found — create it in Settings first`);
    if (!owner) rowErrors.push(`Owner "${obj.owner ?? ''}" not found — use an actor display name`);
    if (candidate.rtoHours !== null && Number.isNaN(candidate.rtoHours)) rowErrors.push('rtoHours is not a number');
    if (candidate.impactToleranceHours !== null && Number.isNaN(candidate.impactToleranceHours)) rowErrors.push('impactToleranceHours is not a number');
    if ((obj.criticality ?? '') === '') warnings.push('Criticality missing — recorded as UNKNOWN (a data-quality gap, not an error)');
    return { index, record: rowErrors.length === 0 ? record : null, errors: rowErrors, warnings };
  });
}

export function previewArrangements(ctx: ServiceContext, csvText: string, lookups: {
  entities: readonly { id: string; name: string }[];
  actors: readonly { id: string; displayName: string }[];
  suppliers: readonly { id: string; legalName: string }[];
  functions: readonly { id: string; name: string }[];
}): ImportRow<Arrangement>[] {
  const { objects } = asObjects(parseCsv(csvText));
  return objects.map((obj, index) => {
    const warnings: string[] = [];
    const entity = lookups.entities.find((item) => item.name.toLowerCase() === (obj.entity ?? '').toLowerCase());
    const owner = lookups.actors.find((item) => item.displayName.toLowerCase() === (obj.owner ?? '').toLowerCase());
    const supplier = lookups.suppliers.find((item) => item.legalName.toLowerCase() === (obj.supplier ?? '').toLowerCase());
    const functionNames = (obj.functions ?? '').split(';').map((name) => name.trim()).filter(Boolean);
    const functionIds: string[] = [];
    const missingFunctions: string[] = [];
    for (const name of functionNames) {
      const fn = lookups.functions.find((item) => item.name.toLowerCase() === name.toLowerCase());
      if (fn) functionIds.push(fn.id); else missingFunctions.push(name);
    }
    const noticeDays = optionalNumber(obj.noticedays ?? '');
    const candidate = {
      ...recordBase(ctx.workspaceId, ctx.now),
      entityId: entity?.id ?? '',
      supplierId: supplier?.id ?? '',
      reference: obj.reference ?? '',
      name: obj.name ?? '',
      serviceKind: (obj.servicekind ?? 'UNKNOWN').toUpperCase(),
      serviceTypeCode: nullable(obj.servicetypecode ?? ''),
      ownerId: owner?.id ?? '',
      functionIds,
      stage: 'DRAFT',
      startDate: nullable(obj.startdate ?? ''),
      endDate: nullable(obj.enddate ?? ''),
      renewalDate: nullable(obj.renewaldate ?? ''),
      noticeDays: noticeDays === null ? null : Math.trunc(noticeDays),
      deliveryCountries: (obj.deliverycountries ?? '').split(';').map((c) => c.trim().toUpperCase()).filter(Boolean),
      processingCountries: (obj.processingcountries ?? '').split(';').map((c) => c.trim().toUpperCase()).filter(Boolean),
      storageCountries: (obj.storagecountries ?? '').split(';').map((c) => c.trim().toUpperCase()).filter(Boolean),
      personalData: (obj.personaldata ?? 'UNKNOWN').toUpperCase(),
      dataClasses: (obj.dataclasses ?? '').split(';').map((c) => c.trim()).filter(Boolean),
      substitutability: (obj.substitutability ?? 'UNKNOWN').toUpperCase(),
      alternatives: (obj.alternatives ?? '').split(';').map((c) => c.trim()).filter(Boolean),
      annualCostMinor: optionalNumber(obj.annualcostminor ?? ''),
      currency: nullable(obj.currency ?? '')?.toUpperCase() ?? null,
    };
    const { record, errors } = validate<Arrangement>('arrangements', candidate);
    const rowErrors = [...errors];
    if (!entity) rowErrors.push(`Entity "${obj.entity ?? ''}" not found`);
    if (!owner) rowErrors.push(`Owner "${obj.owner ?? ''}" not found — use an actor display name`);
    if (!supplier) rowErrors.push(`Supplier "${obj.supplier ?? ''}" not found — import suppliers first`);
    for (const name of missingFunctions) rowErrors.push(`Function "${name}" not found — import functions first`);
    if ((obj.personaldata ?? '') === '') warnings.push('personalData missing — recorded as UNKNOWN');
    return { index, record: rowErrors.length === 0 ? record : null, errors: rowErrors, warnings };
  });
}

export const TEMPLATES: Record<ImportKind, { headers: string; example: string }> = {
  suppliers: {
    headers: 'legalName,tradingName,country,identifierType,identifier,website,contactRole,contactEmail,notes',
    example: 'legalName,tradingName,country,identifierType,identifier,website,contactRole,contactEmail,notes\nAcme Cloud SA,,NL,LEI,5493001KJTIIGC8Y1R12,https://example.com,Vendor manager,vendor@example.com,',
  },
  functions: {
    headers: 'entity,name,owner,criticality,criticalityRationale,rtoHours,rpoHours,impactToleranceHours,lastAssessment',
    example: 'entity,name,owner,criticality,rtoHours,impactToleranceHours\nIliadis Bank SA,Payments,Risk Officer,CRITICAL_IMPORTANT,4,8',
  },
  arrangements: {
    headers: 'entity,supplier,reference,name,serviceKind,owner,functions,startDate,renewalDate,noticeDays,deliveryCountries,processingCountries,storageCountries,personalData,dataClasses,substitutability,annualCostMinor,currency',
    example: 'entity,supplier,reference,name,serviceKind,owner,functions,renewalDate,noticeDays,personalData\nIliadis Bank SA,Acme Cloud SA,ARR-001,Cloud hosting,ICT,Risk Officer,Payments,2027-01-31,90,YES',
  },
};
