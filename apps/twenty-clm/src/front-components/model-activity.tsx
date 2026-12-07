import { useCallback, useEffect, useState } from 'react';
import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineFrontComponent } from 'twenty-sdk/define';
import { AppPath, navigate, useLocale } from 'twenty-sdk/front-component';
import { MetricRow } from 'twenty-ui/components/data-display';
import { Callout } from 'twenty-ui/components/feedback';
import { IconRefresh } from 'twenty-ui/icon';
import { Tag } from 'twenty-ui/primitives/data-display';
import { Button } from 'twenty-ui/primitives/input';
import { Card } from 'twenty-ui/primitives/surfaces';
import { Heading, Text } from 'twenty-ui/primitives/typography';
import { useTheme } from 'twenty-ui/theme';

import { PanelHeader } from 'src/front-components/ui/panel-header';
import { PAGE, PAGE_INFO, pageAll } from 'src/utils/page-all.util';

export const MODEL_ACTIVITY_FRONT_COMPONENT_UNIVERSAL_IDENTIFIER =
  '56da4d61-23ee-494e-b88f-194b6747921a';

type CallDetail = {
  purpose?: string;
  provider?: string;
  model?: string;
  ms?: number;
  ok?: boolean;
  error?: string;
  inputTokens?: number | null;
  outputTokens?: number | null;
};
type Call = { occurredAt: string; detail: CallDetail };
type Written = {
  id: string;
  contractField: string;
  proposedValue: string;
  currentValue: string;
  confidence: number | null;
  verification: string | null;
  decidedAt: string | null;
  model: string;
  contract: { id: string; name: string } | null;
  documentClause: {
    clausePath: string;
    heading: string;
    subject: string;
  } | null;
};

/** Latency and token totals for a set of calls; percentiles over the sorted latencies. */
export type Summary = {
  calls: number;
  failed: number;
  p50: number;
  p95: number;
  inputTokens: number;
  outputTokens: number;
  byPurpose: { purpose: string; calls: number; p50: number; failed: number }[];
};

const percentile = (sorted: number[], q: number): number =>
  sorted.length === 0
    ? 0
    : sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];

export const summarise = (calls: CallDetail[]): Summary => {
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

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
const PURPOSE: Record<string, string> = {
  labels: 'Clause labels',
  parties: 'Parties',
  digest: 'Digest and proposals',
  obligations: 'Obligations',
  extraction: 'Field extraction',
};
const FIELD: Record<string, string> = {
  counterpartyName: 'Counterparty',
  contractType: 'Type',
  effectiveDate: 'Effective date',
  endDate: 'End date',
  governingLaw: 'Governing law',
  noticePeriodDays: 'Notice period',
  autoRenew: 'Auto-renew',
  value: 'Value',
  name: 'Name',
};

const load = async () => {
  const client = new CoreApiClient();
  const since = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();
  const [{ documentEvents }, { extractionProposals }] = await Promise.all([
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
    ).then((edges) => ({ documentEvents: { edges } })),
    client.query({
      extractionProposals: {
        __args: {
          filter: { autoAccepted: { eq: true } },
          orderBy: [{ decidedAt: 'DescNullsLast' }],
          first: 40,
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
  const calls: Call[] = (documentEvents?.edges ?? []).map((e) => {
    let detail: CallDetail = {};
    try {
      detail = JSON.parse(e.node.detail ?? '{}') as CallDetail;
    } catch {
      detail = {};
    }
    return { occurredAt: e.node.occurredAt ?? '', detail };
  });
  return {
    calls,
    written: (extractionProposals?.edges ?? []).map((e) => e.node as Written),
  };
};

/** Model activity: what the configured model was asked this week, how long it took, and what the app wrote on its own. */
const ModelActivity = () => {
  const theme = useTheme();
  const locale = useLocale();
  const [data, setData] = useState<{
    calls: Call[];
    written: Written[];
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const refresh = useCallback(async () => {
    try {
      setData(await load());
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);

  const dayAgo = Date.now() - 24 * 3600 * 1000;
  const week = summarise((data?.calls ?? []).map((c) => c.detail));
  const day = summarise(
    (data?.calls ?? [])
      .filter((c) => new Date(c.occurredAt).getTime() >= dayAgo)
      .map((c) => c.detail),
  );
  const model = data?.calls[0]?.detail.model;
  const failures = (data?.calls ?? [])
    .filter((c) => c.detail.ok === false)
    .slice(0, 5);

  return (
    <div
      style={{
        maxWidth: 1080,
        margin: '0 auto',
        padding: theme.spacing['4'],
        display: 'flex',
        flexDirection: 'column',
        gap: theme.spacing['4'],
      }}
    >
      <PanelHeader
        title="Model activity"
        description={`Every call the app made to the configured model${model ? ` (${model})` : ''} in the last seven days, from the audit log, and the contract fields it filled without a person.`}
        actions={
          <Button
            size="sm"
            variant="outline"
            startIcon={<IconRefresh size={14} />}
            onClick={() => void refresh()}
          >
            Refresh
          </Button>
        }
      />
      {error && (
        <Callout
          status="error"
          title="Could not load model activity"
          description={error}
          fullWidth
        />
      )}
      {data && data.calls.length === 0 && (
        <Callout
          status="info"
          title="No model calls this week"
          description="Calls appear here once a provider is configured under Settings > Apps > Twenty CLM and a document is uploaded or labelled."
          fullWidth
        />
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
          gap: theme.spacing['3'],
        }}
      >
        {[
          { label: 'Last 24 hours', s: day },
          { label: 'Last 7 days', s: week },
        ].map(({ label, s }) => (
          <Card.Root key={label} fullWidth>
            <Card.Header>
              <Heading level={2} size="md">
                {label}
              </Heading>
            </Card.Header>
            <Card.Content
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: theme.spacing['2'],
              }}
            >
              <MetricRow value={data ? s.calls : '…'}>Model calls</MetricRow>
              <MetricRow value={data ? s.failed : '…'}>Failed calls</MetricRow>
              <MetricRow value={data ? seconds(s.p50) : '…'}>
                Median latency
              </MetricRow>
              <MetricRow value={data ? seconds(s.p95) : '…'}>
                95th percentile latency
              </MetricRow>
              <MetricRow
                value={data ? s.inputTokens.toLocaleString(locale) : '…'}
              >
                Input tokens
              </MetricRow>
              <MetricRow
                value={data ? s.outputTokens.toLocaleString(locale) : '…'}
              >
                Output tokens
              </MetricRow>
            </Card.Content>
          </Card.Root>
        ))}
        <Card.Root fullWidth>
          <Card.Header>
            <Heading level={2} size="md">
              By purpose, 7 days
            </Heading>
          </Card.Header>
          <Card.Content
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: theme.spacing['2'],
            }}
          >
            {week.byPurpose.length === 0 && (
              <Text color="light">{data ? 'No calls' : 'Loading…'}</Text>
            )}
            {week.byPurpose.map((p) => (
              <MetricRow
                key={p.purpose}
                value={p.calls}
                progress={
                  week.calls ? Math.round((p.calls / week.calls) * 100) : 0
                }
                progressValueText={`median ${seconds(p.p50)}${p.failed ? `, ${p.failed} failed` : ''}`}
              >
                {PURPOSE[p.purpose] ?? p.purpose}
              </MetricRow>
            ))}
          </Card.Content>
        </Card.Root>
      </div>

      {failures.length > 0 && (
        <Card.Root fullWidth>
          <Card.Header>
            <Heading level={2} size="md">
              Latest failures
            </Heading>
          </Card.Header>
          {failures.map((c, i) => (
            <Card.Content
              key={i}
              divider
              style={{
                display: 'flex',
                gap: theme.spacing['2'],
                alignItems: 'baseline',
                flexWrap: 'wrap',
              }}
            >
              <Tag color="red">
                {PURPOSE[c.detail.purpose ?? ''] ?? c.detail.purpose ?? 'call'}
              </Tag>
              <Text size="xs" color="light">
                {new Date(c.occurredAt).toLocaleString(locale)} ·{' '}
                {seconds(c.detail.ms ?? 0)}
              </Text>
              <Text size="xs" truncate>
                {c.detail.error}
              </Text>
            </Card.Content>
          ))}
        </Card.Root>
      )}

      <Card.Root fullWidth>
        <Card.Header>
          <Heading level={2} size="md">
            Fields the app filled on its own
          </Heading>
          <Text size="xs" color="light">
            Newest first. Each one was verified against a fact read from the
            cited clause and can be reverted from the contract's Review tab.
          </Text>
        </Card.Header>
        {data && data.written.length === 0 && (
          <Card.Content>
            <Text color="light">Nothing auto-accepted yet.</Text>
          </Card.Content>
        )}
        {(data?.written ?? []).map((w) => (
          <Card.Content
            key={w.id}
            divider
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: theme.spacing['2'],
              flexWrap: 'wrap',
            }}
          >
            <Tag color="purple">
              {FIELD[w.contractField] ?? w.contractField}
            </Tag>
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                minWidth: 0,
                flex: 1,
                gap: 2,
              }}
            >
              <Text truncate>
                {w.proposedValue}
                {w.currentValue ? ` (was ${w.currentValue})` : ''}
              </Text>
              <Text size="xs" color="light" truncate>
                {w.decidedAt
                  ? new Date(w.decidedAt).toLocaleString(locale)
                  : ''}
                {w.documentClause
                  ? ` · §${w.documentClause.clausePath}${w.documentClause.subject || w.documentClause.heading ? ` ${w.documentClause.subject || w.documentClause.heading}` : ''}`
                  : ' · no clause cited'}
                {w.confidence !== null
                  ? ` · confidence ${Math.round(w.confidence * 100)}%`
                  : ''}
                {w.verification
                  ? ` · ${w.verification.toLowerCase().replace('_', ' ')}`
                  : ''}
                {w.model ? ` · ${w.model}` : ''}
              </Text>
            </div>
            {w.contract && (
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  void navigate(AppPath.RecordShowPage, {
                    objectNameSingular: 'contract',
                    objectRecordId: w.contract!.id,
                  })
                }
              >
                {w.contract.name || 'Contract'}
              </Button>
            )}
          </Card.Content>
        ))}
      </Card.Root>
    </div>
  );
};

export default defineFrontComponent({
  universalIdentifier: MODEL_ACTIVITY_FRONT_COMPONENT_UNIVERSAL_IDENTIFIER,
  name: 'model-activity',
  description:
    'Model calls this week, their latency and tokens, and the fields the app filled on its own',
  component: ModelActivity,
});
