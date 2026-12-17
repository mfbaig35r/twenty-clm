import { describe, expect, it } from 'vitest';

import { readRun, type ReadResponse } from '../read.ts';
import { type Workspace } from '../twenty.ts';

/** A run of `files` created files the fake reads `limit` at a time; each call is recorded. */
const fakeReader = (files: number, model: 'on' | 'off' = 'on') => {
  let done = 0;
  const calls: Record<string, unknown>[] = [];
  const workspace: Workspace = {
    route: async <T>(_path: string, body: unknown): Promise<T> => {
      const b = body as { dryRun?: boolean; limit?: number };
      calls.push(b);
      const take = b.dryRun ? 0 : Math.min(b.limit ?? 2, files - done);
      const results = Array.from({ length: take }, (_, i) => ({
        file: `f${done + i}.pdf`,
        readStatus: 'READ',
        readNote: 'ok',
      }));
      done += take;
      const response: ReadResponse = {
        model,
        processed: take,
        remaining: files - done,
        counts: {
          pending: files - done,
          read: done,
          clausesOnly: 0,
          needsOcr: 0,
          failed: 0,
        },
        results,
      };
      return response as T;
    },
    graphql: async () => {
      throw new Error('not used');
    },
    put: async () => {},
  };
  return { workspace, calls };
};

describe('readRun', () => {
  it('previews, then reads a few files per call until none wait', async () => {
    const { workspace, calls } = fakeReader(5);
    const lines: string[] = [];
    const result = await readRun(workspace, 'run-1', {
      perCall: 2,
      log: (l) => lines.push(l),
    });
    expect(calls[0]).toMatchObject({ runId: 'run-1', dryRun: true });
    expect(calls.slice(1).map((c) => c.limit)).toEqual([2, 2, 2]);
    expect(result.counts.read).toBe(5);
    expect(result.remaining).toBe(0);
    expect(lines).toHaveLength(5);
  });

  it('stops when the route keeps returning the same files', async () => {
    const calls: unknown[] = [];
    const stuck: Workspace = {
      route: async <T>(_path: string, body: unknown): Promise<T> => {
        calls.push(body);
        return {
          model: 'on',
          processed: (body as { dryRun?: boolean }).dryRun ? 0 : 1,
          remaining: 1,
          counts: {
            pending: 0,
            read: 0,
            clausesOnly: 0,
            needsOcr: 0,
            failed: 1,
          },
          results: (body as { dryRun?: boolean }).dryRun
            ? []
            : [{ file: 'same.pdf', readStatus: 'FAILED', readNote: 'x' }],
        } as T;
      },
      graphql: async () => {
        throw new Error('not used');
      },
      put: async () => {},
    };
    await readRun(stuck, 'run-1', { retryFailed: true });
    expect(calls).toHaveLength(3);
  });

  it('stops when asked, between calls', async () => {
    const { workspace } = fakeReader(6);
    let calls = 0;
    const result = await readRun(workspace, 'run-1', {
      perCall: 2,
      shouldStop: () => ++calls > 1,
    });
    expect(result.remaining).toBe(4);
  });
});
