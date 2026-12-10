import { type CoreApiClient } from 'twenty-client-sdk/core';
import { describe, expect, it } from 'vitest';

import { FakeCoreClient } from 'src/__tests__/fake-core-client';
import { buildDocx } from 'src/clauses/__tests__/clauses.fixture';
import { diffWords } from 'src/clauses/diff-clauses.util';
import { digestVersion } from 'src/clauses/digest-version.service';
import { indexVersionClauses } from 'src/clauses/index-version-clauses.service';
import { loadVersionClauses } from 'src/clauses/load-version-clauses.util';
import { typeVersionClausesWithModel } from 'src/clauses/type-version-clauses.service';
import { type ChosenModel } from 'src/model/select-model';

const DOCX =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

const paper = (governingLaw: string, extra = '') =>
  buildDocx([
    { text: 'HYDROGEN SUPPLY AGREEMENT', bold: true },
    {
      text: 'This Agreement is made between Plug Power Inc., a Delaware corporation ("Buyer"), and Air Products and Chemicals, Inc. ("Supplier").',
    },
    {
      text: '1. Definitions. Words in quotation marks have the meanings given in Schedule 1.',
    },
    {
      text: `2. Term. This Agreement runs for five years from the Effective Date${extra} and renews for one year unless either party gives ninety days notice.`,
    },
    {
      text: '3. Fees. Buyer pays the fees in Schedule 2 within thirty days of invoice.',
    },
    {
      text: '4. Site conduct. Supplier shall keep the site free of contamination and shall report any spill within one day of noticing it.',
    },
    {
      text: `5. Governing Law. This Agreement is governed by the laws of ${governingLaw}.`,
    },
  ]);

/** A model that answers from the prompt rather than from knowledge: every clause id it is shown gets a label. */
const fakeModel = (digestReply: string): ChosenModel => ({
  provider: 'fake',
  model: 'fake-1',
  lastUsage: () => null,
  complete: async (_system, user) => {
    if (user.includes('id: ')) {
      const ids = [...user.matchAll(/^id: (\S+)$/gm)].map((m) => m[1]);
      const paths = [...user.matchAll(/^path: (\S+)$/gm)].map((m) => m[1]);
      return JSON.stringify(
        ids.map((id, i) => ({
          id,
          subject: paths[i] === '4' ? 'Site conduct' : `Clause ${paths[i]}`,
          type: paths[i] === '4' ? 'WARRANTIES' : 'OTHER',
          confidence: 0.9,
        })),
      );
    }
    return digestReply;
  },
});

describe('the clause pipeline on a fake workspace: index, type, digest, diff', () => {
  const fake = new FakeCoreClient();
  const client = fake as unknown as CoreApiClient;
  const contract = fake.seed('contracts', {
    name: 'Hydrogen Supply Agreement',
    contractType: 'MSA',
    status: 'ACTIVE',
    governingLaw: '',
    value: null,
  });
  const v1 = fake.seed('documentVersions', {
    name: 'v1',
    contractId: contract.id,
    storageKey: 'contracts/x/v1.docx',
    fileName: 'v1.docx',
    fileType: DOCX,
    versionNumber: 1,
    isLocked: false,
    clauseCount: null,
  });

  it('cuts the version into clauses and facts, and writes the count last', async () => {
    const result = await indexVersionClauses(
      v1.id as string,
      false,
      client,
      async () => paper('the State of New York'),
    );
    expect(result.skipped).toBeUndefined();
    // The bold title opens clause 0 and the preamble paragraph joins it; then one clause per number.
    expect(result.clauses).toBe(6);
    expect(result.coverage).toBeGreaterThanOrEqual(0.98);
    // No model configured in this test's environment, so the pipeline reports the steps as off (or omits them).
    expect(result.model?.status ?? 'off').toBe('off');
    expect(fake.table('documentClauses')).toHaveLength(6);
    expect(fake.table('documentEntities').length).toBeGreaterThan(0);
    const version = fake.table('documentVersions')[0];
    expect(version.clauseCount).toBe(6);
    // The count is the marker of a finished index, so it is the last write of the cut.
    const lastCut = fake.writes.lastIndexOf('updateDocumentVersion');
    expect(lastCut).toBeGreaterThan(
      fake.writes.lastIndexOf('createDocumentClauses'),
    );
    expect(lastCut).toBeGreaterThan(
      fake.writes.lastIndexOf('createDocumentEntities'),
    );
    // Rules typed what they could; the site-conduct clause names no type the rules know.
    const byPath = Object.fromEntries(
      fake.table('documentClauses').map((c) => [c.clausePath, c]),
    );
    expect(byPath['5'].clauseType).toBe('GOVERNING_LAW');
    expect(byPath['4'].clauseType).toBe('OTHER');
    expect(byPath['4'].typeSource).toBe('RULES');
  });

  it('lets the model fill the types the rules left and name subjects, and logs the call', async () => {
    const typed = await typeVersionClausesWithModel(
      v1.id as string,
      fakeModel(''),
      client,
    );
    expect(typed.status).toBe('done');
    const byPath = Object.fromEntries(
      fake.table('documentClauses').map((c) => [c.clausePath, c]),
    );
    expect(byPath['4'].clauseType).toBe('WARRANTIES');
    expect(byPath['4'].typeSource).toBe('MODEL');
    expect(byPath['4'].subject).toBe('Site conduct');
    expect(byPath['4'].subjectSource).toBe('MODEL');
    // A rules type is never overwritten by the model.
    expect(byPath['5'].clauseType).toBe('GOVERNING_LAW');
    const calls = fake
      .table('documentEvents')
      .filter((e) => e.eventType === 'MODEL_CALL');
    expect(calls.length).toBeGreaterThanOrEqual(1);
    expect(calls[0].contractId).toBe(contract.id);
  });

  it('digests the version into the contract and proposes fields with citations, never writing them directly', async () => {
    const reply = JSON.stringify({
      intent: 'PRIMARY_CONTRACT',
      digest:
        'Plug Power buys hydrogen from Air Products [§0]. Five-year term [§2].',
      fields: {
        governingLaw: {
          value: 'New York',
          clausePath: '5',
          quote: 'laws of the State of New York',
          confidence: 0.95,
        },
        noticePeriodDays: {
          value: '90',
          clausePath: '2',
          quote: 'ninety days notice',
          confidence: 0.9,
        },
      },
    });
    const digested = await digestVersion(
      v1.id as string,
      { AUTO_ACCEPT_PROPOSALS: 'false' },
      fakeModel(reply),
      client,
    );
    expect(digested.status).toBe('done');
    expect(fake.table('contracts')[0].digest).toContain('Five-year term');
    expect(fake.table('documentVersions')[0].documentIntent).toBe(
      'PRIMARY_CONTRACT',
    );
    const proposals = fake.table('extractionProposals');
    const law = proposals.find((p) => p.contractField === 'governingLaw');
    expect(law).toMatchObject({
      proposedValue: 'New York',
      status: 'PROPOSED',
    });
    expect(law?.documentClauseId).toBeTruthy();
    expect(law?.verification).toBe('VERIFIED');
    // Proposals are not facts: the contract field itself is untouched until a person decides.
    expect(fake.table('contracts')[0].governingLaw).toBe('');
  });

  it('indexes a negotiated second version and the word diff finds the edit', async () => {
    const v2 = fake.seed('documentVersions', {
      name: 'v2',
      contractId: contract.id,
      storageKey: 'contracts/x/v2.docx',
      fileName: 'v2.docx',
      fileType: DOCX,
      versionNumber: 2,
      isLocked: false,
      clauseCount: null,
    });
    await indexVersionClauses(v2.id as string, false, client, async () =>
      paper('England and Wales', ' (the "Initial Term")'),
    );
    const before = await loadVersionClauses(client, v1.id as string);
    const after = await loadVersionClauses(client, v2.id as string);
    expect(after).toHaveLength(before.length);
    const law = (rows: typeof before) =>
      rows.find((c) => c.clausePath === '5')!.text;
    const runs = diffWords(law(before), law(after));
    expect(
      runs.some((r) => r.kind === 'removed' && r.text.includes('New York')),
    ).toBe(true);
    expect(
      runs.some((r) => r.kind === 'added' && r.text.includes('England')),
    ).toBe(true);
    const unchanged = diffWords(
      before.find((c) => c.clausePath === '3')!.text,
      after.find((c) => c.clausePath === '3')!.text,
    );
    expect(unchanged.every((r) => r.kind === 'same')).toBe(true);
  });
});
