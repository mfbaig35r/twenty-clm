import { defineLogicFunction } from 'twenty-sdk/define';
import { type RoutePayload } from 'twenty-sdk/logic-function';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { type RunContext } from 'src/types/run-context';
import {
  assertPersonBehindRun,
  authorizationResponse,
} from 'src/utils/assert-caller-can-update.util';
import { PAGE, PAGE_INFO, pageAll } from 'src/utils/page-all.util';

/** The detail a MODEL_CALL event carries; every field optional because older events may lack some. */
export type ModelCallDetail = {
  purpose?: string;
  provider?: string;
  model?: string;
  ms?: number;
  ok?: boolean;
  error?: string;
  inputTokens?: number | null;
  outputTokens?: number | null;
};

/** Latency and token totals for a set of calls; percentiles over the sorted latencies. */
export type ModelCallSummary = {
  calls: number;
  failed: number;
  p50: number;
  p95: number;
  inputTokens: number;
  outputTokens: number;
  byPurpose: { purpose: string; calls: number; p50: number; failed: number }[];
};

export type ModelActivityFailure = {
  occurredAt: string;
  purpose: string;
  ms: number;
  error: string;
};

export type ModelActivityAutoAccepted = {
  id: string;
  contractField: string;
  proposedValue: string;
  currentValue: string;
  confidence: number | null;
  verification: string | null;
  decidedAt: string | null;
  model: string;
  contract: { id: string; name: string } | null;
  clausePath: string | null;
  /** The clause's subject, else its heading; what a reader needs beside the path. */
  clauseLabel: string | null;
};

/** What the Model activity tab shows: a week of calls folded into numbers on the server. */
export type ModelActivitySummary = {
  /** The model named on the most recent call, when there was one. */
  model: string | null;
  day: ModelCallSummary;
  week: ModelCallSummary;
  failures: ModelActivityFailure[];
  autoAccepted: ModelActivityAutoAccepted[];
};

const DAY_MS = 24 * 3600 * 1000;
const WINDOW_DAYS = 7;
const FAILURES_SHOWN = 5;
const AUTO_ACCEPTED_SHOWN = 40;

const percentile = (sorted: number[], q: number): number =>
  sorted.length === 0
    ? 0
    : sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];

export const summarise = (calls: ModelCallDetail[]): ModelCallSummary => {
  const ms = calls.map((c) => c.ms ?? 0).sort((a, b) => a - b);
  const purposes = [...new Set(calls.map((c) => c.purpose ?? 'other'))];
  return {
    calls: calls.length,
    failed: calls.filter((c) => c.ok === false).length,
    p50: percentile(ms, 0.5),
    p95: percentile(ms, 0.95),
    inputTokens: calls.reduce((n, c) => n + (c.inputTokens ?? 0), 0),
    outputTokens: calls.reduce((n, c) => n + (c.outputTokens ?? 0), 0),
    byPurpose: purposes
      .map((purpose) => {
        const own = calls.filter((c) => (c.purpose ?? 'other') === purpose);
        return {
          purpose,
          calls: own.length,
          p50: percentile(
            own.map((c) => c.ms ?? 0).sort((a, b) => a - b),
            0.5,
          ),
          failed: own.filter((c) => c.ok === false).length,
        };
      })
      .sort((a, b) => b.calls - a.calls),
  };
};

const parseDetail = (detail: string | null | undefined): ModelCallDetail => {
  try {
    return JSON.parse(detail ?? '{}') as ModelCallDetail;
  } catch {
    return {};
  }
};

/**
 * Model activity for the metrics page. Folds a week of MODEL_CALL events into counts, latency
 * percentiles and token totals here, so the browser receives a few hundred bytes instead of the week.
 * Reads as the app: the audit log is the app's own record and the numbers carry no document content.
 */
const handler = async (event: RoutePayload, context?: RunContext) => {
  try {
    assertPersonBehindRun(
      event as { userWorkspaceId?: string | null },
      'workspace settings',
      process.env,
      context,
    );
  } catch (error) {
    const response = authorizationResponse(error);
    if (response) return response;
    throw error;
  }

  const client = new CoreApiClient({ runAs: 'application' });
  const now = Date.now();
  const since = new Date(now - WINDOW_DAYS * DAY_MS).toISOString();
  const [events, { extractionProposals }] = await Promise.all([
    pageAll((after) =>
      client
        .query({
          documentEvents: {
            __args: {
              filter: {
                eventType: { eq: 'MODEL_CALL' },
                occurredAt: { gte: since },
              },
              orderBy: [{ occurredAt: 'DescNullsLast' }],
              first: PAGE,
              after,
            },
            edges: { node: { occurredAt: true, detail: true } },
            pageInfo: PAGE_INFO,
          },
        })
        .then((r) => r.documentEvents),
    ),
    client.query({
      extractionProposals: {
        __args: {
          filter: { autoAccepted: { eq: true } },
          orderBy: [{ decidedAt: 'DescNullsLast' }],
          first: AUTO_ACCEPTED_SHOWN,
        },
        edges: {
          node: {
            id: true,
            contractField: true,
            proposedValue: true,
            currentValue: true,
            confidence: true,
            verification: true,
            decidedAt: true,
            model: true,
            contract: { id: true, name: true },
            documentClause: { clausePath: true, heading: true, subject: true },
          },
        },
      },
    }),
  ]);

  const calls = events.map((edge) => ({
    occurredAt: edge.node.occurredAt ?? '',
    detail: parseDetail(edge.node.detail),
  }));
  const dayAgo = now - DAY_MS;

  const summary: ModelActivitySummary = {
    model: calls.find((c) => c.detail.model)?.detail.model ?? null,
    day: summarise(
      calls
        .filter((c) => new Date(c.occurredAt).getTime() >= dayAgo)
        .map((c) => c.detail),
    ),
    week: summarise(calls.map((c) => c.detail)),
    failures: calls
      .filter((c) => c.detail.ok === false)
      .slice(0, FAILURES_SHOWN)
      .map((c) => ({
        occurredAt: c.occurredAt,
        purpose: c.detail.purpose ?? 'other',
        ms: c.detail.ms ?? 0,
        error: c.detail.error ?? 'unknown error',
      })),
    autoAccepted: (extractionProposals?.edges ?? []).map(({ node }) => ({
      id: node.id,
      contractField: node.contractField ?? '',
      proposedValue: node.proposedValue ?? '',
      currentValue: node.currentValue ?? '',
      confidence: node.confidence ?? null,
      verification: node.verification ?? null,
      decidedAt: node.decidedAt ?? null,
      model: node.model ?? '',
      contract: node.contract
        ? { id: node.contract.id, name: node.contract.name ?? '' }
        : null,
      clausePath: node.documentClause?.clausePath ?? null,
      clauseLabel:
        node.documentClause?.subject || node.documentClause?.heading || null,
    })),
  };
  return summary;
};

export default defineLogicFunction({
  universalIdentifier: 'c07ff7d1-3f5c-434c-a3ee-5a7a3d4a004f',
  name: 'model-activity-summary',
  description:
    'A week of model calls folded into counts, latency percentiles and token totals, with the latest failures and auto-accepted fields; for the Model activity tab',
  timeoutSeconds: 60,
  handler,
  httpRouteTriggerSettings: {
    path: '/model-activity/summary',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
