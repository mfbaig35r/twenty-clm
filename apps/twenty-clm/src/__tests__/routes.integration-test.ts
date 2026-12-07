import { CoreApiClient } from 'twenty-client-sdk/core';
import { MetadataApiClient } from 'twenty-client-sdk/metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { APPLICATION_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import { verifyEventChain } from 'src/utils/chain-document-event.util';

/**
 * The app's routes against a freshly installed test workspace, driven with the test API key.
 * Storage-backed routes need S3 variables and are covered by infra/fidelity-harness.mjs instead.
 */
const BASE = (process.env.TWENTY_API_URL ?? '').replace(/\/$/, '');
const KEY = process.env.TWENTY_API_KEY ?? '';

const route = async (path: string, body: unknown) => {
  const r = await fetch(`${BASE}/s/${path}`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${KEY}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  return {
    status: r.status,
    json: (await r.json().catch(() => null)) as Record<string, unknown> | null,
  };
};

const setRoutesAcceptApiKeys = async (value: string) => {
  const metadata = new MetadataApiClient();
  const apps = await metadata.query({
    findManyApplications: { id: true, universalIdentifier: true },
  });
  const app = apps.findManyApplications.find(
    (a: { universalIdentifier: string }) =>
      a.universalIdentifier === APPLICATION_UNIVERSAL_IDENTIFIER,
  );
  if (!app) throw new Error('app not installed');
  await metadata.mutation({
    updateOneApplicationVariable: {
      __args: { applicationId: app.id, key: 'ROUTES_ACCEPT_API_KEYS', value },
    },
  });
  // Variables reach functions on their next cold start; give the platform a moment.
  await new Promise((r) => setTimeout(r, 1500));
};

describe('routes', () => {
  const client = new CoreApiClient();
  let contractId = '';

  beforeAll(async () => {
    const created = await client.mutation({
      createContract: {
        __args: {
          data: {
            name: 'Routes integration contract',
            contractType: 'NDA',
            status: 'REQUESTED',
          },
        },
        id: true,
      },
    });
    contractId = created.createContract?.id ?? '';
    expect(contractId).not.toBe('');
  });

  afterAll(async () => {
    if (contractId)
      await client
        .mutation({ destroyContract: { __args: { id: contractId }, id: true } })
        .catch(() => undefined);
  });

  it('refuses unauthenticated calls', async () => {
    const r = await fetch(`${BASE}/s/alerts/run`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    });
    expect([401, 403]).toContain(r.status);
  });

  it('refuses API keys on mutating routes until the workspace allows them, then checks input', async () => {
    await setRoutesAcceptApiKeys('false');
    const denied = await route('renewals/decide', {
      contractId,
      decision: 'RENEW',
    });
    expect(denied.status).toBe(403);

    await setRoutesAcceptApiKeys('true');
    const bad = await route('renewals/decide', {
      contractId,
      decision: 'EXTEND',
    });
    expect(bad.status).toBe(400);
    const missing = await route('renewals/decide', {
      contractId: '00000000-0000-4000-8000-000000000000',
      decision: 'RENEW',
    });
    expect(missing.status).toBe(404);
  });

  it('routes a request, runs an approval round trip and records the chain of events', async () => {
    const routed = await route('intake/route', { contractId });
    expect(routed.status).toBe(200);
    expect(routed.json?.routed).toBe(false);

    const requested = await route('approvals/request', { contractId });
    expect(requested.status).toBe(200);
    const approvalId = requested.json?.approvalId as string;
    expect(approvalId).toBeTruthy();

    const decided = await route('approvals/decide', {
      approvalId,
      decision: 'APPROVED',
      comment: 'integration',
    });
    expect(decided.status).toBe(200);
    expect(decided.json?.contractStatus).toBe('APPROVED');

    const again = await route('approvals/decide', {
      approvalId,
      decision: 'REJECTED',
    });
    expect(again.status).toBe(409);

    const { contract } = await client.query({
      contract: {
        __args: { filter: { id: { eq: contractId } } },
        status: true,
      },
    });
    expect(contract?.status).toBe('APPROVED');

    const { documentEvents } = await client.query({
      documentEvents: {
        __args: { orderBy: [{ sequence: 'AscNullsLast' }], first: 200 },
        edges: {
          node: {
            id: true,
            sequence: true,
            previousHash: true,
            hash: true,
            eventType: true,
            occurredAt: true,
            actor: true,
            contractId: true,
            documentVersionId: true,
            detail: true,
          },
        },
      },
    });
    const events = (documentEvents?.edges ?? []).map((e) => ({
      sequence: e.node.sequence ?? 0,
      previousHash: e.node.previousHash ?? '',
      hash: e.node.hash ?? '',
      eventType: e.node.eventType ?? '',
      occurredAt: new Date(
        e.node.occurredAt as unknown as string,
      ).toISOString(),
      actor: e.node.actor ?? '',
      contractId: e.node.contractId ?? null,
      documentVersionId: e.node.documentVersionId ?? null,
      detail: e.node.detail ?? '{}',
    }));
    const types = events
      .filter((e) => e.contractId === contractId)
      .map((e) => e.eventType);
    expect(types).toEqual(
      expect.arrayContaining([
        'APPROVAL_REQUESTED',
        'APPROVAL_DECIDED',
        'STATUS_CHANGED',
      ]),
    );
    expect(verifyEventChain(events)).toEqual({
      ok: true,
      brokenAtSequence: null,
    });
  });

  it('runs the renewal sweep', async () => {
    const r = await route('alerts/run', {});
    expect(r.status).toBe(200);
    expect(r.json).toMatchObject({ leadDays: 90 });
  });

  describe('clause routes', () => {
    it('validates input and answers 404 for unknown ids', async () => {
      expect((await route('clauses/index', {})).status).toBe(400);
      expect(
        (
          await route('clauses/index', {
            documentVersionId: '00000000-0000-4000-8000-000000000000',
          })
        ).status,
      ).toBe(404);
      expect((await route('clauses/get', {})).status).toBe(400);
      expect(
        (
          await route('clauses/get', {
            clauseId: '00000000-0000-4000-8000-000000000000',
          })
        ).status,
      ).toBe(404);
      expect(
        (
          await route('clauses/diff', {
            fromVersionId: '00000000-0000-4000-8000-000000000000',
          })
        ).status,
      ).toBe(400);
      expect((await route('clauses/type', {})).status).toBe(400);
      expect((await route('parties/resolve', {})).status).toBe(400);
      expect((await route('contracts/digest', {})).status).toBe(400);
      expect((await route('obligations/propose', {})).status).toBe(400);
      expect(
        (
          await route('obligations/propose', {
            documentVersionId: '00000000-0000-4000-8000-000000000000',
          })
        ).status,
      ).toBe(409);
      expect(
        (
          await route('obligations/decide', {
            obligationId: '00000000-0000-4000-8000-000000000000',
            decision: 'ACCEPT',
          })
        ).status,
      ).toBe(404);
      expect(
        (
          await route('obligations/decide-many', {
            contractId,
            obligationIds: ['00000000-0000-4000-8000-000000000000'],
            decision: 'DISMISS',
          })
        ).status,
      ).toBe(404);
      expect(
        (
          await route('facts/refresh', {
            documentVersionId: '00000000-0000-4000-8000-000000000000',
          })
        ).status,
      ).toBe(404);
      // The test workspace leaves auto-accept off.
      expect((await route('proposals/auto-accept', { limit: 1 })).status).toBe(
        409,
      );
      expect(
        (
          await route('contracts/digest', {
            documentVersionId: '00000000-0000-4000-8000-000000000000',
          })
        ).status,
      ).toBe(404);
      expect(
        (
          await route('parties/resolve', {
            documentVersionId: '00000000-0000-4000-8000-000000000000',
          })
        ).status,
      ).toBe(404);
      expect((await route('clauses/label-backfill', { limit: 1 })).status).toBe(
        409,
      );
      // An unknown version is 404 before the provider is consulted: the route checks the version's contract first.
      expect(
        (
          await route('clauses/type', {
            documentVersionId: '00000000-0000-4000-8000-000000000000',
          })
        ).status,
      ).toBe(404);
      expect(
        (
          await route('clauses/diff', {
            fromVersionId: '00000000-0000-4000-8000-000000000000',
            toVersionId: '00000000-0000-4000-8000-000000000001',
          })
        ).status,
      ).toBe(404);
    });

    it('searches clauses and entities with the shape agents rely on', async () => {
      const clauses = await route('clauses/find', {
        query: 'zzqx-no-such-words',
        limit: 5,
      });
      expect(clauses.status).toBe(200);
      expect(clauses.json).toMatchObject({ count: 0, hits: [] });
      const typed = await route('clauses/find', {
        clauseType: 'GOVERNING_LAW',
        contractId,
        limit: 5,
      });
      expect(typed.status).toBe(200);
      expect(Array.isArray(typed.json?.hits)).toBe(true);
      const entities = await route('entities/find', {
        entityType: 'PARTY',
        contractId,
        limit: 5,
      });
      expect(entities.status).toBe(200);
      expect(entities.json).toMatchObject({ count: 0, hits: [] });
    });

    it('backfills in bounded batches and reports what is left', async () => {
      const r = await route('clauses/backfill', { limit: 1 });
      expect(r.status).toBe(200);
      expect(typeof r.json?.processed).toBe('number');
      expect((r.json?.processed as number) <= 1).toBe(true);
    });
  });
});
