import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { describe, expect, it } from 'vitest';

import { createCursorCodec } from './cursor.ts';
import { AdapterError, fromUpstream } from './errors.ts';
import type { CallLog } from './log.ts';
import { createServer } from './server.ts';
import type { TwentyClient } from './twenty-client.ts';

type Route = (body: Record<string, unknown>) => unknown;

const connect = async (routes: Record<string, Route>, principal = 'alice') => {
  const calls: { path: string; body: Record<string, unknown> }[] = [];
  const logs: CallLog[] = [];
  const twenty: TwentyClient = {
    call: async (path, body) => {
      calls.push({ path, body: body as Record<string, unknown> });
      const route = routes[path];
      if (!route) throw new AdapterError('not_found', `no route ${path}`);
      return route(body as Record<string, unknown>);
    },
    principal: async () => principal,
  };
  const server = createServer({
    twenty,
    cursors: createCursorCodec('test-secret', 60_000, () => 1_000),
    log: (e) => logs.push(e),
    now: () => 1_000,
  });
  const client = new Client({ name: 'spec', version: '0' });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  return { client, calls, logs };
};

const structured = (r: Awaited<ReturnType<Client['callTool']>>) =>
  r.structuredContent as Record<string, unknown>;

describe('server', () => {
  it('lists the ten tools, one of them a write, whose contract is frozen in the snapshot', async () => {
    const { client } = await connect({});
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name)).toEqual([
      'portfolio_snapshot',
      'resolve_counterparty',
      'search_contracts',
      'get_contract',
      'search_clauses',
      'get_clause_evidence',
      'get_renewals',
      'get_obligations',
      'preview_proposal_decision',
      'commit_proposal_decision',
    ]);
    for (const t of tools)
      expect(t.annotations).toMatchObject({ destructiveHint: false });
    expect(
      tools
        .filter((t) => t.annotations?.readOnlyHint === false)
        .map((t) => t.name),
    ).toEqual(['commit_proposal_decision']);
    const contract = tools.map((t) => ({
      name: t.name,
      title: t.title,
      description: t.description,
      input: t.inputSchema,
      annotations: t.annotations,
    }));
    expect(contract).toMatchSnapshot();
    const bytes = Buffer.byteLength(JSON.stringify(tools));
    expect(bytes).toBeLessThan(20_000);
  });

  it('search_clauses forwards typed arguments, returns the envelope with coverage and signs the cursor', async () => {
    const { client, calls, logs } = await connect({
      'clauses/find': (b) => ({
        query: b.query,
        match: b.match,
        count: 1,
        hits: [
          {
            clauseId: 'c1',
            contractId: 'k1',
            clauseType: 'OTHER',
            subject: 'Change of control',
            excerpt: 'x',
          },
        ],
        returned: 1,
        total: 32,
        totalKind: 'exact',
        nextCursor: 'twenty-cursor',
        complete: false,
        warnings: [{ code: 'pattern_match', message: 'm' }],
        coverage: {
          scope: 'latest version of 255 contracts',
          versions_in_scope: 255,
          versions_indexed: 255,
          versions_unindexed: 0,
          versions_block_segmented: 6,
          claim_of_absence_supported: true,
        },
      }),
    });
    const first = await client.callTool({
      name: 'search_clauses',
      arguments: { subject: 'change of control', limit: 1 },
    });
    expect(first.isError).toBeFalsy();
    const payload = structured(first);
    expect(calls[0]).toEqual({
      path: 'clauses/find',
      body: {
        subject: 'change of control',
        match: 'phrase',
        latestOnly: true,
        limit: 1,
        detail: 'compact',
      },
    });
    expect(payload.items).toEqual([
      {
        clause_id: 'c1',
        contract_id: 'k1',
        clause_type: 'OTHER',
        subject: 'Change of control',
        excerpt: 'x',
      },
    ]);
    expect(payload).toMatchObject({
      returned: 1,
      total: 32,
      total_kind: 'exact',
      complete: false,
    });
    expect(
      (payload.coverage as Record<string, unknown>).claim_of_absence_supported,
    ).toBe(true);
    expect(payload).not.toHaveProperty('hits');
    expect(payload).not.toHaveProperty('count');
    const cursor = payload.next_cursor as string;
    expect(cursor).not.toBe('twenty-cursor');
    const content = first.content as { type: string; text: string }[];
    expect(content[0]).toMatchObject({ type: 'text' });
    expect(JSON.parse(content[0]!.text)).toEqual(payload);

    const second = await client.callTool({
      name: 'search_clauses',
      arguments: { subject: 'change of control', limit: 1, cursor },
    });
    expect(second.isError).toBeFalsy();
    expect(calls[1]?.body.after).toBe('twenty-cursor');

    const wrongQuery = await client.callTool({
      name: 'search_clauses',
      arguments: { subject: 'exclusivity', limit: 1, cursor },
    });
    expect(wrongQuery.isError).toBe(true);
    expect(structured(wrongQuery)).toMatchObject({
      error: { code: 'invalid_argument', retryable: false },
    });
    expect(logs.map((l) => l.outcome)).toEqual([
      'ok',
      'ok',
      'invalid_argument',
    ]);
    expect(logs[0]).toMatchObject({
      tool: 'search_clauses',
      principal: 'alice',
      returned: 1,
    });
    expect(JSON.stringify(logs)).not.toContain('change of control');
  });

  it('turns upstream refusals into error results with stable codes and a correlation id', async () => {
    const { client } = await connect({
      'contracts/get': () => {
        throw new AdapterError(
          'permission_denied',
          'The caller may not read this contract',
          false,
          'Ask a member with access',
        );
      },
    });
    const result = await client.callTool({
      name: 'get_contract',
      arguments: { contract_id: '00000000-0000-4000-8000-000000000001' },
    });
    expect(result.isError).toBe(true);
    const error = structured(result).error as Record<string, unknown>;
    expect(error).toMatchObject({
      code: 'permission_denied',
      retryable: false,
      next_step: 'Ask a member with access',
    });
    expect(typeof error.correlation_id).toBe('string');
  });

  it('rejects arguments outside the vocabulary before any upstream call', async () => {
    const { client, calls } = await connect({});
    const result = await client.callTool({
      name: 'search_clauses',
      arguments: { clause_types: ['CHANGE_OF_CONTROL'] },
    });
    expect(result.isError).toBe(true);
    expect(calls).toEqual([]);
  });

  it('get_clause_evidence always asks the route for a list and passes not_found through', async () => {
    const { client, calls } = await connect({
      'clauses/get': (b) => ({
        clauses: [
          {
            clauseId: (b.clauseIds as string[])[0],
            text: 'T',
            versionSha256: 'h',
          },
        ],
        returned: 1,
        notFound: ['00000000-0000-4000-8000-000000000009'],
      }),
    });
    const result = await client.callTool({
      name: 'get_clause_evidence',
      arguments: {
        clause_ids: [
          '00000000-0000-4000-8000-000000000001',
          '00000000-0000-4000-8000-000000000009',
        ],
      },
    });
    expect(calls[0]?.body).toEqual({
      clauseIds: [
        '00000000-0000-4000-8000-000000000001',
        '00000000-0000-4000-8000-000000000009',
      ],
      includeFacts: true,
      includeNeighbours: false,
    });
    expect(structured(result)).toEqual({
      clauses: [
        {
          clause_id: '00000000-0000-4000-8000-000000000001',
          text: 'T',
          version_sha256: 'h',
        },
      ],
      returned: 1,
      not_found: ['00000000-0000-4000-8000-000000000009'],
    });
  });

  it('get_renewals carries an offset through the signed cursor', async () => {
    const { client, calls } = await connect({
      'renewals/upcoming': (b) => ({
        items: [],
        returned: 0,
        total: 120,
        totalKind: 'exact',
        nextCursor: b.offset ? null : '50',
        complete: false,
        warnings: [],
      }),
    });
    const first = await client.callTool({
      name: 'get_renewals',
      arguments: {},
    });
    const cursor = structured(first).next_cursor as string;
    expect(cursor).toBeTruthy();
    await client.callTool({ name: 'get_renewals', arguments: { cursor } });
    expect(calls[1]?.body.offset).toBe(50);
  });

  it('previews a proposal decision as an outcome and commits only with the token, surfacing stale state as its own code', async () => {
    const { client, calls } = await connect({
      'proposals/preview-decision': (b) => ({
        status: 'confirmation_required',
        preview: {
          proposalId: b.proposalId,
          decision: b.decision,
          field: 'governingLaw',
          before: null,
          after: 'California',
          authorized: true,
        },
        confirmationToken: 'tok.tok.tok-long-enough-to-pass-the-minimum',
        expiresAt: '2026-12-09T00:10:00.000Z',
      }),
      'proposals/commit-decision': (b) => {
        if (
          b.confirmationToken === 'tok.tok.tok-long-enough-to-pass-the-minimum'
        )
          return {
            outcome: 'executed',
            idempotent: false,
            receipt: {
              proposalId: 'p1',
              field: 'governingLaw',
              after: 'California',
              event: { id: 'e1', sequence: 9, hash: 'h' },
            },
          };
        throw new AdapterError(
          'stale_state',
          'The proposal or the contract changed since the preview',
          false,
          'Preview again',
        );
      },
    });
    const preview = await client.callTool({
      name: 'preview_proposal_decision',
      arguments: {
        proposal_id: '00000000-0000-4000-8000-000000000001',
        decision: 'ACCEPT',
      },
    });
    expect(preview.isError).toBeFalsy();
    expect(structured(preview)).toMatchObject({
      status: 'confirmation_required',
      preview: { field: 'governingLaw', after: 'California', authorized: true },
    });
    expect(calls[0]?.body).toEqual({
      proposalId: '00000000-0000-4000-8000-000000000001',
      decision: 'ACCEPT',
    });
    const token = structured(preview).confirmation_token as string;
    const commit = await client.callTool({
      name: 'commit_proposal_decision',
      arguments: { confirmation_token: token },
    });
    expect(structured(commit)).toMatchObject({
      outcome: 'executed',
      receipt: { event: { id: 'e1', sequence: 9 } },
    });
    const stale = await client.callTool({
      name: 'commit_proposal_decision',
      arguments: { confirmation_token: 'another.token.that-is-long-enough' },
    });
    expect(stale.isError).toBe(true);
    expect(structured(stale)).toMatchObject({
      error: { code: 'stale_state', retryable: false },
    });
  });

  it('maps a 409 with a stale_state code and a 410 to their own error codes', () => {
    expect(
      fromUpstream(
        409,
        { error: 'changed', code: 'stale_state', current: { x: 1 } },
        'p',
      ).code,
    ).toBe('stale_state');
    expect(
      fromUpstream(409, { error: 'already accepted', code: 'conflict' }, 'p')
        .code,
    ).toBe('conflict');
    expect(fromUpstream(410, { error: 'expired' }, 'p').code).toBe('expired');
  });
});
