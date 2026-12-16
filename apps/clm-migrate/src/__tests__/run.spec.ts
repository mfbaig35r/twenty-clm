import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { runMigration } from '../run.ts';
import { type Workspace } from '../twenty.ts';
import { type ItemRecord, type SurveyedFile } from '../types.ts';

const dir = mkdtempSync(join(tmpdir(), 'clm-migrate-'));
const file = (
  relativePath: string,
  sha: string | null,
  over: Partial<SurveyedFile> = {},
): SurveyedFile => {
  const absolutePath = join(dir, relativePath.replace(/\//g, '_'));
  writeFileSync(absolutePath, `bytes of ${relativePath}`);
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
    ...over,
  };
};

/** An in-memory workspace: the routes and queries the run uses, and a record of what it was asked. */
const fakeWorkspace = (
  options: { storedShas?: string[]; failUploadFor?: string } = {},
) => {
  const items = new Map<string, ItemRecord>();
  const contracts = new Set<string>();
  const deleted: string[] = [];
  const summaries: string[] = [];
  let n = 0;
  let finished: { interrupted: boolean } | null = null;
  const workspace: Workspace = {
    route: async <T>(path: string, body: unknown): Promise<T> => {
      const b = body as Record<string, unknown>;
      if (path === 'migration/runs/start')
        return {
          id: (b.runId as string) ?? 'run-1',
          name: (b.name as string) ?? 'Drive',
        } as T;
      if (path === 'migration/items/record') {
        for (const item of b.items as ItemRecord[]) items.set(item.name, item);
        return { created: 1, updated: 0 } as T;
      }
      if (path === 'migration/runs/finish') {
        finished = { interrupted: b.interrupted as boolean };
        return {
          counts: { recorded: items.size },
          report: `report of ${items.size}`,
        } as T;
      }
      if (path === 'storage/sign-upload')
        return {
          uploadUrl: `put://${b.fileName}`,
          storageKey: `key/${b.contractId}`,
        } as T;
      if (path === 'versions/create')
        return { id: `version-${b.contractId}` } as T;
      throw new Error(`unexpected route ${path}`);
    },
    graphql: async <T>(
      query: string,
      variables?: Record<string, unknown>,
    ): Promise<T> => {
      if (query.includes('documentVersions'))
        return {
          documentVersions: {
            edges: (options.storedShas ?? [])
              .filter((s) => ((variables?.shas ?? []) as string[]).includes(s))
              .map((s) => ({
                node: {
                  id: `stored-${s}`,
                  name: `v1 · ${s}`,
                  sha256: s,
                  contractId: `c-${s}`,
                },
              })),
          },
        } as T;
      if (query.includes('migrationItems'))
        return {
          migrationItems: {
            edges: [...items.values()].map((i) => ({
              node: { name: i.name, outcome: i.outcome },
            })),
            pageInfo: { hasNextPage: false, endCursor: null },
          },
        } as T;
      if (query.includes('createContract')) {
        summaries.push(
          String(
            (variables?.data as { summary?: string } | undefined)?.summary,
          ),
        );
        n += 1;
        contracts.add(`contract-${n}`);
        return { createContract: { id: `contract-${n}` } } as T;
      }
      if (query.includes('deleteContract')) {
        deleted.push(variables?.id as string);
        return {} as T;
      }
      throw new Error('unexpected query');
    },
    put: async (url) => {
      if (options.failUploadFor && url.includes(options.failUploadFor))
        throw new Error('upload: 503');
    },
  };
  return { workspace, items, deleted, summaries, finishedWith: () => finished };
};

describe('runMigration', () => {
  it('accounts for every file: created, duplicates, skipped, failed', async () => {
    const files = [
      file('a/MSA.pdf', 'sha-msa'),
      file('b/MSA copy.pdf', 'sha-msa'),
      file('a/Old.pdf', 'sha-old'),
      file('a/Broken.pdf', 'sha-broken'),
      file('.DS_Store', null, { skipReason: 'system file', reading: 'OTHER' }),
    ];
    const fake = fakeWorkspace({
      storedShas: ['sha-old'],
      failUploadFor: 'Broken',
    });
    const result = await runMigration(fake.workspace, files, {
      name: 'Drive',
      source: dir,
    });

    const outcome = (p: string) => fake.items.get(p);
    expect(outcome('a/MSA.pdf')).toMatchObject({
      outcome: 'CREATED',
      contractId: 'contract-1',
      documentVersionId: 'version-contract-1',
    });
    expect(outcome('b/MSA copy.pdf')).toMatchObject({
      outcome: 'DUPLICATE',
      reason: 'same bytes as a/MSA.pdf',
      documentVersionId: 'version-contract-1',
    });
    expect(outcome('a/Old.pdf')).toMatchObject({
      outcome: 'DUPLICATE',
      reason: 'same bytes as the stored version v1 · sha-old',
      documentVersionId: 'stored-sha-old',
    });
    expect(outcome('a/Broken.pdf')).toMatchObject({
      outcome: 'FAILED',
      reason: 'upload: 503',
      contractId: null,
    });
    expect(outcome('.DS_Store')).toMatchObject({
      outcome: 'SKIPPED',
      reason: 'system file',
    });
    expect(fake.deleted).toEqual(['contract-2']);
    expect(fake.items.size).toBe(files.length);
    expect(result.interrupted).toBe(false);
    expect(fake.finishedWith()).toEqual({ interrupted: false });
  });

  it('stops cleanly and resumes only what is not settled', async () => {
    const files = [
      file('one.pdf', 's1'),
      file('two.pdf', 's2'),
      file('three.pdf', 's3'),
    ];
    const fake = fakeWorkspace({ failUploadFor: 'two' });
    const first = await runMigration(fake.workspace, files, {
      name: 'Drive',
      source: dir,
      limit: 2,
    });
    expect(first.interrupted).toBe(true);
    expect(fake.finishedWith()).toEqual({ interrupted: true });
    expect([...fake.items.values()].map((i) => i.outcome)).toEqual([
      'CREATED',
      'FAILED',
    ]);

    const fixed = fakeWorkspace();
    for (const [k, v] of fake.items) fixed.items.set(k, v);
    const second = await runMigration(fixed.workspace, files, {
      name: '',
      source: dir,
      resumeRunId: 'run-1',
    });
    expect(second.runId).toBe('run-1');
    // Settled in the first run: not imported again, its record left as it was.
    expect(fixed.items.get('one.pdf')).toBe(fake.items.get('one.pdf'));
    expect(fixed.items.get('two.pdf')?.outcome).toBe('CREATED');
    expect(fixed.items.get('three.pdf')?.outcome).toBe('CREATED');
    expect(second.interrupted).toBe(false);
    // The resumed run is named by the app, not by the command line.
    expect(fixed.summaries.every((s) => s.includes('run "Drive"'))).toBe(true);
  });
});
