import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { type Workspace } from '../../twenty.ts';
import { type ItemRecord, type SurveyedFile } from '../../types.ts';
import { proposeMapping } from '../mapping.ts';
import { readExportRows } from '../rows.ts';
import { rowItemName, runExport } from '../run-export.ts';

const dir = mkdtempSync(join(tmpdir(), 'clm-export-'));
const file = (relativePath: string, sha: string): SurveyedFile => {
  const absolutePath = join(dir, relativePath.replace(/\//g, '_'));
  writeFileSync(absolutePath, relativePath);
  return {
    relativePath,
    absolutePath,
    size: 10,
    isSymbolicLink: false,
    sha256: sha,
    contentType: 'application/pdf',
    reading: 'PDF_TEXT',
    pages: 1,
    skipReason: null,
  };
};

describe('runExport', () => {
  it('accounts for every row and every file no row names', async () => {
    const header = [
      'ID',
      'Contract Name',
      'Counterparty',
      'Expiration Date',
      'Document',
    ];
    const files = [
      file('msa.pdf', 's-msa'),
      file('stored.pdf', 's-stored'),
      file('broken.pdf', 's-broken'),
      file('extra.pdf', 's-extra'),
    ];
    const rows = readExportRows(
      header,
      [
        ['1', 'Northwind MSA', 'Northwind', '2027-03-01', 'msa.pdf'],
        ['2', 'Lease', 'Harbor', '', 'missing.pdf'],
        ['3', 'Verbal deal', 'Northwind', '', ''],
        ['4', 'Old sublease', '', '', 'stored.pdf'],
        ['5', 'Broken', '', '', 'broken.pdf'],
      ],
      proposeMapping(header),
      files.map((f) => f.relativePath),
    );
    const items = new Map<string, ItemRecord>();
    const contracts: Record<string, unknown>[] = [];
    const companies: string[] = [];
    const deleted: string[] = [];
    const workspace: Workspace = {
      route: async <T>(path: string, body: unknown): Promise<T> => {
        const b = body as Record<string, unknown>;
        if (path === 'migration/runs/start')
          return { id: 'run-1', name: 'Old CLM' } as T;
        if (path === 'migration/items/record') {
          for (const i of b.items as ItemRecord[]) items.set(i.name, i);
          return {} as T;
        }
        if (path === 'migration/runs/finish')
          return { counts: {}, report: 'r' } as T;
        if (path === 'storage/sign-upload')
          return { uploadUrl: `put://${b.fileName}`, storageKey: 'k' } as T;
        if (path === 'versions/create') return { id: `v-${b.contractId}` } as T;
        throw new Error(path);
      },
      graphql: async <T>(
        query: string,
        variables?: Record<string, unknown>,
      ): Promise<T> => {
        if (query.includes('documentVersions'))
          return {
            documentVersions: {
              edges: [
                {
                  node: {
                    id: 'v-old',
                    name: 'v1 · sublease.pdf',
                    sha256: 's-stored',
                    contractId: 'c-old',
                  },
                },
              ],
            },
          } as T;
        if (query.includes('companies('))
          return { companies: { edges: [] } } as T;
        if (query.includes('createCompany')) {
          companies.push(variables?.name as string);
          return { createCompany: { id: `co-${companies.length}` } } as T;
        }
        if (query.includes('createContract')) {
          contracts.push((variables?.data ?? {}) as Record<string, unknown>);
          return { createContract: { id: `c-${contracts.length}` } } as T;
        }
        if (query.includes('deleteContract')) {
          deleted.push(variables?.id as string);
          return {} as T;
        }
        throw new Error(query);
      },
      put: async (url) => {
        if (url.includes('broken')) throw new Error('upload: 503');
      },
    };
    await runExport(
      workspace,
      rows,
      new Map(files.map((f) => [f.relativePath, f])),
      [files[3] as SurveyedFile],
      {
        name: 'Old CLM',
        source: '/x/export.csv + /x/files',
      },
    );

    expect(items.size).toBe(6);
    expect(items.get(rowItemName(rows[0]!))).toMatchObject({
      outcome: 'CREATED',
      reason: null,
      documentVersionId: 'v-c-1',
    });
    expect(contracts[0]).toMatchObject({
      name: 'Northwind MSA',
      endDate: '2027-03-01',
      counterpartyId: 'co-1',
    });
    expect(String(contracts[0]?.summary)).toContain(
      'Migrated from /x/export.csv, row 2 (id 1).',
    );
    expect(items.get(rowItemName(rows[1]!))).toMatchObject({
      outcome: 'CREATED',
      reason: 'its file "missing.pdf" is not in the folder',
      documentVersionId: null,
    });
    expect(items.get(rowItemName(rows[2]!))).toMatchObject({
      outcome: 'CREATED',
      reason: 'no document in the export',
    });
    expect(companies).toEqual(['Northwind', 'Harbor']);
    expect(items.get(rowItemName(rows[3]!))).toMatchObject({
      outcome: 'DUPLICATE',
      documentVersionId: 'v-old',
    });
    expect(items.get(rowItemName(rows[4]!))).toMatchObject({
      outcome: 'FAILED',
      reason: 'upload: 503',
    });
    expect(deleted).toHaveLength(1);
    expect(items.get('extra.pdf')).toMatchObject({
      outcome: 'CREATED',
      reason: 'not named by any row of the export',
    });
  });
});
