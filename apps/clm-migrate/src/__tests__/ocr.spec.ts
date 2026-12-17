import { describe, expect, it, vi } from 'vitest';

import { ocrRunScans } from '../ocr.ts';
import { type Workspace } from '../twenty.ts';

describe('ocrRunScans', () => {
  it('reads each scan from its stored copy and sends the text back', async () => {
    const routes: { path: string; body: unknown }[] = [];
    const workspace: Workspace = {
      graphql: async <T>(): Promise<T> =>
        ({
          migrationItems: {
            edges: [
              { node: { name: 'Scans/lease.pdf', documentVersionId: 'v1' } },
              { node: { name: 'Scans/blank.pdf', documentVersionId: 'v2' } },
            ],
          },
        }) as T,
      route: async <T>(path: string, body: unknown): Promise<T> => {
        routes.push({ path, body });
        if (path === 'storage/sign-download')
          return {
            downloadUrl: `http://files/${(body as { documentVersionId: string }).documentVersionId}`,
          } as T;
        return { clauses: 12 } as T;
      },
      put: async () => {},
    };
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (url) => new Response(String(url)));
    const lines: string[] = [];
    const result = await ocrRunScans(workspace, 'run-1', {
      ocr: async (bytes) =>
        new TextDecoder().decode(bytes).endsWith('v1')
          ? 'LEASE AGREEMENT\n1. Term.'
          : '  \n',
      log: (l) => lines.push(l),
    });
    fetchMock.mockRestore();
    expect(result).toEqual({ done: 1, empty: 1, failed: 0 });
    expect(routes.find((r) => r.path === 'versions/ocr-text')?.body).toEqual({
      documentVersionId: 'v1',
      text: 'LEASE AGREEMENT\n1. Term.',
      engine: 'tesseract',
    });
    expect(lines).toEqual([
      'OCR       Scans/lease.pdf  (12 clauses)',
      'NO TEXT   Scans/blank.pdf  (OCR found nothing to read)',
    ]);
  });
});
