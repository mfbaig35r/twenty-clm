import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { extractEntities } from 'src/clauses/extract-entities.util';
import { segmentDocx } from 'src/clauses/segment-docx.util';
import { errorMessage } from 'src/utils/error-message.util';

/**
 * Segmentation harness over a folder of .docx files. Not a unit test: it runs only when CLAUSE_HARNESS_DIR is set
 * and writes a JSON report beside the folder so segmenter changes can be judged on real paper.
 *   CLAUSE_HARNESS_DIR=/path/to/docx yarn vitest run --config vitest.unit.config.ts src/clauses/__tests__/clause-harness.spec.ts
 */
const dir = process.env.CLAUSE_HARNESS_DIR ?? '';

describe.skipIf(!dir)('clause harness', () => {
  it('segments every document and reports', () => {
    const files = readdirSync(dir)
      .filter((f) => f.endsWith('.docx'))
      .sort();
    const rows = files.map((file) => {
      const started = Date.now();
      try {
        const r = segmentDocx(readFileSync(join(dir, file)));
        const types = new Map<string, number>();
        for (const c of r.clauses)
          types.set(c.clauseType, (types.get(c.clauseType) ?? 0) + 1);
        const parties = r.clauses
          .slice(0, 3)
          .flatMap((c) => extractEntities(c.text, { preamble: true }))
          .filter((e) => e.entityType === 'PARTY');
        return {
          file,
          chars: r.plainText.length,
          clauses: r.clauses.length,
          headed: r.clauses.filter((c) => c.heading).length,
          numbered: r.clauses.filter((c) => c.number).length,
          maxLevel: Math.max(0, ...r.clauses.map((c) => c.level)),
          coverage: Number(r.coverage.toFixed(4)),
          fallback: r.fallback,
          other: types.get('OTHER') ?? 0,
          parties: parties.map((p) => `${p.normalizedValue} (${p.role})`),
          ms: Date.now() - started,
          firstLines: r.plainText
            .split('\n')
            .slice(0, 6)
            .map((l) => l.slice(0, 80)),
        };
      } catch (e) {
        return { file, error: errorMessage(e) };
      }
    });
    const ok = rows.filter((r) => !('error' in r)) as Exclude<
      (typeof rows)[number],
      { error: string }
    >[];
    const summary = {
      files: rows.length,
      errors: rows.length - ok.length,
      fallback: ok.filter((r) => r.fallback).length,
      meanCoverage: Number(
        (
          ok.reduce((n, r) => n + r.coverage, 0) / Math.max(1, ok.length)
        ).toFixed(4),
      ),
      withParties: ok.filter((r) => r.parties.length > 0).length,
      meanOtherShare: Number(
        (
          ok.reduce((n, r) => n + r.other / Math.max(1, r.clauses), 0) /
          Math.max(1, ok.length)
        ).toFixed(3),
      ),
      totalMs: ok.reduce((n, r) => n + r.ms, 0),
    };
    writeFileSync(
      join(dir, '..', 'clause-harness-report.json'),
      JSON.stringify({ summary, rows }, null, 1),
    );
    expect(summary.errors).toBe(0);
  });
});
