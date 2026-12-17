import { posix } from 'node:path';

import { type Mapping, type Target } from './mapping.ts';
import {
  mapStatus,
  mapType,
  parseDate,
  parseDays,
  parseMoney,
  parseYesNo,
} from './values.ts';

/** One row of an export, read: the contract it describes, its file, what could not be read, what had no field. */
export type ExportRow = {
  /** 1-based, counting the header as row 1, as a spreadsheet shows it. */
  rowNumber: number;
  label: string;
  externalId: string | null;
  contract: Record<string, unknown>;
  counterparty: string | null;
  /** The file under the source folder the row names, when it is there. */
  filePath: string | null;
  /** The file the row names but the folder does not hold. */
  missingFile: string | null;
  problems: string[];
  leftovers: [string, string][];
};

/**
 * Reads export rows through a mapping. Values are taken as the old CLM recorded them, a system of record, so they
 * are set on the contract, not proposed; a value that cannot be read is left out and named as a problem. Columns
 * with no field are kept, as written, for the contract's summary. A row's file is found under the folder by its
 * path, or by its name alone when only one file has that name.
 */
export const readExportRows = (
  header: readonly string[],
  rows: readonly string[][],
  mapping: Mapping,
  folderFiles: readonly string[],
): ExportRow[] => {
  const byPath = new Map(folderFiles.map((f) => [f.toLowerCase(), f]));
  const byName = new Map<string, string[]>();
  for (const f of folderFiles) {
    const key = posix.basename(f).toLowerCase();
    byName.set(key, [...(byName.get(key) ?? []), f]);
  }
  const column = (target: Target) =>
    header.findIndex((h) => mapping[h] === target);
  return rows.map((cells, i) => {
    const get = (target: Target) => {
      const at = column(target);
      return at >= 0 ? (cells[at] ?? '').trim() : '';
    };
    const problems: string[] = [];
    const contract: Record<string, unknown> = {};
    const name = get('name');
    if (name) contract.name = name.slice(0, 200);
    if (get('contractType'))
      contract.contractType = mapType(get('contractType'));
    if (get('status')) {
      const status = mapStatus(get('status'));
      if (status) contract.status = status;
      else problems.push(`status "${get('status')}" is not one of ours`);
    }
    for (const target of ['effectiveDate', 'endDate'] as const) {
      const raw = get(target);
      if (!raw) continue;
      const date = parseDate(raw);
      if (date) contract[target] = date;
      else
        problems.push(
          `${target === 'endDate' ? 'end date' : 'effective date'} "${raw}" could not be read`,
        );
    }
    if (get('value')) {
      const money = parseMoney(get('value'));
      const currency = (get('currency') || money?.currency || '').toUpperCase();
      if (money && /^[A-Z]{3}$/.test(currency))
        contract.value = {
          amountMicros: Math.round(money.amount * 1_000_000),
          currencyCode: currency,
        };
      else
        problems.push(
          money
            ? `value "${get('value')}" has no currency`
            : `value "${get('value')}" could not be read`,
        );
    }
    if (get('noticePeriodDays')) {
      const days = parseDays(get('noticePeriodDays'));
      if (days !== null) contract.noticePeriodDays = days;
      else
        problems.push(
          `notice period "${get('noticePeriodDays')}" could not be read`,
        );
    }
    if (get('autoRenew')) {
      const yes = parseYesNo(get('autoRenew'));
      if (yes !== null) contract.autoRenew = yes;
      else
        problems.push(`auto-renew "${get('autoRenew')}" is neither yes nor no`);
    }
    if (get('governingLaw')) contract.governingLaw = get('governingLaw');

    const named = get('file')
      .replace(/\\/g, '/')
      .replace(/^\.?\//, '');
    let filePath: string | null = null;
    if (named) {
      const candidates = byName.get(posix.basename(named).toLowerCase()) ?? [];
      filePath =
        byPath.get(named.toLowerCase()) ??
        (candidates.length === 1 ? (candidates[0] ?? null) : null);
      if (!filePath && candidates.length > 1)
        problems.push(
          `file "${named}" matches ${candidates.length} files by name`,
        );
    }
    const leftovers: [string, string][] = header
      .map((h, at): [string, string] => [h, (cells[at] ?? '').trim()])
      .filter(([h, v]) => v !== '' && (mapping[h] ?? null) === null);
    return {
      rowNumber: i + 2,
      label: name || (named ? posix.basename(named) : `row ${i + 2}`),
      externalId: get('externalId') || null,
      contract,
      counterparty: get('counterparty') || null,
      filePath,
      missingFile: named && !filePath ? named : null,
      problems,
      leftovers,
    };
  });
};
