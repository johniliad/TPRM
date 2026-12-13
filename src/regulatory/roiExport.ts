import type { Arrangement, BusinessFunction, Dependency, Entity, ISODate, Supplier } from '@/domain/types';
import { toCsv } from '@/export/csv';

/**
 * DORA Register of Information preparatory extract.
 *
 * Implements Regulation (EU) 2022/2554 Article 28(3) data categories as CSV
 * tables organised along the structure of Implementing Regulation (EU)
 * 2024/2956 (Annexes I-IV). This is a PREPARATORY extract: competent
 * authorities require submission as xBRL-CSV validated against the EBA
 * reporting taxonomy, or via authority-specific Excel templates. These files
 * organise the register content so it can be mapped into those formats; they
 * are not themselves a validated xBRL-CSV package. The data-quality
 * principles of Article 3 (accuracy, completeness, consistency, uniformity,
 * validity) remain the responsibility of the entity - use the data-quality
 * dashboard before submission.
 */

export interface RoiTable {
  table: string;
  fileName: string;
  csv: string;
  rowCount: number;
  warnings: string[];
}

function identifierOf(supplier: Supplier): { type: string; value: string } {
  if (supplier.identifierType === 'LEI' || supplier.identifierType === 'EUID') {
    return { type: supplier.identifierType, value: supplier.identifier ?? '' };
  }
  return { type: supplier.identifierType, value: supplier.identifier ?? '' };
}

export function buildRoiTables(
  entities: readonly Entity[],
  arrangements: readonly Arrangement[],
  suppliers: readonly Supplier[],
  functions: readonly BusinessFunction[],
  dependencies: readonly Dependency[],
  asOf: ISODate,
): RoiTable[] {
  const tables: RoiTable[] = [];
  const activeEntities = entities.filter((item) => !item.archivedAt);
  const activeArrangements = arrangements.filter((item) => !item.archivedAt && item.stage !== 'CLOSED');
  const supplierById = new Map(suppliers.map((item) => [item.id, item]));
  const functionById = new Map(functions.map((item) => [item.id, item]));

  // Entity table: the financial entities maintaining the register.
  {
    const warnings: string[] = [];
    const rows = activeEntities.map((entity) => {
      if (!entity.lei) warnings.push(`${entity.name}: no LEI recorded - required by Article 3(5) for legal persons`);
      return [
        entity.name,
        entity.lei ?? '',
        entity.entityType,
        entity.country,
        entity.competentAuthority ?? '',
      ];
    });
    tables.push({
      table: 'RT.01 - Entities maintaining the register',
      fileName: 'roi-entities.csv',
      csv: toCsv(['entity_name', 'lei', 'entity_type', 'country', 'competent_authority'], rows, 'OFFICIAL'),
      rowCount: rows.length,
      warnings,
    });
  }

  // Contractual arrangements table: one row per arrangement, direct providers.
  {
    const warnings: string[] = [];
    const rows = activeArrangements.map((arrangement) => {
      const supplier = supplierById.get(arrangement.supplierId);
      if (!supplier) {
        warnings.push(`${arrangement.reference}: supplier record missing`);
        return null;
      }
      const identifier = identifierOf(supplier);
      if ((identifier.type !== 'LEI' && identifier.type !== 'EUID') || !identifier.value) {
        warnings.push(`${supplier.legalName}: no valid LEI/EUID - required for ICT third-party providers that are legal persons`);
      }
      const linkedFunctions = arrangement.functionIds.map((id) => functionById.get(id)).filter((fn) => fn != null);
      const supportsCritical = linkedFunctions.some((fn) => fn.criticality === 'CRITICAL_IMPORTANT') ? 'YES' : linkedFunctions.some((fn) => fn.criticality === 'UNKNOWN') ? 'UNKNOWN' : 'NO';
      const entity = activeEntities.find((item) => item.id === arrangement.entityId);
      return [
        arrangement.reference,
        entity?.name ?? '',
        arrangement.name,
        arrangement.serviceKind,
        arrangement.serviceTypeCode ?? '',
        supplier.legalName,
        identifier.type,
        identifier.value,
        supplier.country,
        supportsCritical,
        arrangement.startDate ?? '',
        arrangement.endDate ?? '',
        arrangement.renewalDate ?? '',
        arrangement.noticeDays === null ? '' : arrangement.noticeDays,
        [...new Set([...arrangement.processingCountries, ...arrangement.storageCountries])].join(';'),
        arrangement.substitutability,
        arrangement.stage,
      ];
    }).filter((row) => row !== null);
    tables.push({
      table: 'RT.02 - Contractual arrangements with ICT third-party providers',
      fileName: 'roi-arrangements.csv',
      csv: toCsv([
        'arrangement_reference', 'entity_name', 'arrangement_name', 'service_kind', 'service_type_code',
        'provider_legal_name', 'provider_identifier_type', 'provider_identifier', 'provider_country',
        'supports_critical_or_important', 'start_date', 'end_date', 'renewal_date', 'notice_period_days',
        'data_processing_locations', 'substitutability', 'lifecycle_stage',
      ], rows, 'OFFICIAL'),
      rowCount: rows.length,
      warnings,
    });
  }

  // Functions table: critical or important function identification.
  {
    const warnings: string[] = [];
    const rows = functions.filter((item) => !item.archivedAt).map((fn) => {
      if (fn.criticality === 'UNKNOWN') warnings.push(`${fn.name}: criticality not determined - register accuracy requires a decision`);
      const entity = activeEntities.find((item) => item.id === fn.entityId);
      return [
        entity?.name ?? '',
        fn.name,
        fn.criticality,
        fn.impactToleranceHours === null ? '' : fn.impactToleranceHours,
        fn.rtoHours === null ? '' : fn.rtoHours,
        fn.rpoHours === null ? '' : fn.rpoHours,
        fn.lastAssessment ?? '',
      ];
    });
    tables.push({
      table: 'RT.03 - Functions of the financial entity',
      fileName: 'roi-functions.csv',
      csv: toCsv(['entity_name', 'function_name', 'criticality', 'impact_tolerance_hours', 'rto_hours', 'rpo_hours', 'last_assessment_date'], rows, 'OFFICIAL'),
      rowCount: rows.length,
      warnings,
    });
  }

  // Subcontractors table: nth-party chain underpinning critical or important functions.
  {
    const warnings: string[] = [];
    const rows = dependencies.filter((item) => !item.archivedAt).map((dependency) => {
      const arrangement = arrangements.find((item) => item.id === dependency.arrangementId);
      const from = supplierById.get(dependency.fromSupplierId);
      const to = supplierById.get(dependency.toSupplierId);
      if (!arrangement || !from || !to) return null;
      if (dependency.supportsCriticalFunction === 'UNKNOWN') {
        warnings.push(`${from.legalName} -> ${to.legalName}: critical-function support not determined`);
      }
      const identifier = identifierOf(to);
      return [
        arrangement.reference,
        from.legalName,
        to.legalName,
        identifier.type,
        identifier.value,
        to.country,
        dependency.serviceDescription,
        dependency.supportsCriticalFunction,
        dependency.countries.join(';'),
        dependency.lastVerified ?? '',
      ];
    }).filter((row) => row !== null);
    tables.push({
      table: 'RT.04 - Subcontractors underpinning critical or important functions',
      fileName: 'roi-subcontractors.csv',
      csv: toCsv([
        'arrangement_reference', 'direct_provider_name', 'subcontractor_name', 'subcontractor_identifier_type',
        'subcontractor_identifier', 'subcontractor_country', 'service_description', 'supports_critical_function',
        'service_locations', 'chain_last_verified',
      ], rows, 'OFFICIAL'),
      rowCount: rows.length,
      warnings,
    });
  }

  void asOf;
  return tables;
}

export function downloadRoiTables(tables: readonly RoiTable[]): void {
  for (const table of tables) {
    const blob = new Blob([table.csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = table.fileName;
    anchor.click();
    URL.revokeObjectURL(url);
  }
}
