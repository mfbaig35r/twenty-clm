import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { ALL_GUIDES } from 'src/guides/all-guides';

// Where on-screen words are written: the app's UI, layouts, records and settings, the Word add-in, and the roles.
const SOURCES = [
  'front-components',
  'navigation-menu-items',
  'page-layouts',
  'objects',
  'settings-menu-items',
  'workflows',
  'views',
  'application-config.ts',
  '../../word-addin/src',
  // Workspace roles are created per workspace by this script, not shipped by the app.
  '../../../infra/setup-workspace-roles.mjs',
];
// Words Twenty itself shows, not the app.
const TWENTY_UI = new Set(['More']);

const files = (path: string): string[] =>
  statSync(path).isDirectory()
    ? readdirSync(path).flatMap((f) =>
        f === '__tests__' ? [] : files(join(path, f)),
      )
    : [path];

const source = SOURCES.flatMap((s) => files(join(__dirname, '../..', s)))
  .map((f) => readFileSync(f, 'utf8'))
  .join('\n');

describe('ALL_GUIDES', () => {
  it('has a title, a summary and a body for each guide, and unique keys', () => {
    expect(new Set(ALL_GUIDES.map((g) => g.key)).size).toBe(ALL_GUIDES.length);
    for (const g of ALL_GUIDES) {
      expect(g.title.length).toBeGreaterThan(3);
      expect(g.summary.length).toBeGreaterThan(20);
      expect(g.body.length).toBeGreaterThan(200);
    }
  });

  it('names only on-screen words that exist in the app', () => {
    const missing = ALL_GUIDES.flatMap((g) =>
      [...g.body.matchAll(/\*\*([^*]+)\*\*/g)]
        .map((m) => m[1] as string)
        .filter((label) => !TWENTY_UI.has(label) && !source.includes(label))
        .map((label) => `${g.key}: ${label}`),
    );
    expect(missing).toEqual([]);
  });

  it('uses no em dashes', () => {
    expect(
      ALL_GUIDES.filter((g) => /—/.test(g.body + g.summary + g.title)).map(
        (g) => g.key,
      ),
    ).toEqual([]);
  });
});
