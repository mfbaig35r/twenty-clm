import { RestApiClient } from 'twenty-client-sdk/rest';
import { defineFrontComponent } from 'twenty-sdk/define';
import { AppPath, navigate, useLocale } from 'twenty-sdk/front-component';
import { MetricRow } from 'twenty-ui/components/data-display';
import { Tag } from 'twenty-ui/primitives/data-display';
import { Button } from 'twenty-ui/primitives/input';
import { Card } from 'twenty-ui/primitives/surfaces';
import { Heading, Text } from 'twenty-ui/primitives/typography';
import { useTheme } from 'twenty-ui/theme';

import { MODEL_ACTIVITY_FRONT_COMPONENT_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import { PanelHeader } from 'src/front-components/ui/panel-header';
import { PanelRoot } from 'src/front-components/ui/panel-root';
import { PanelState } from 'src/front-components/ui/panel-state';
import { RefreshButton } from 'src/front-components/ui/refresh-button';
import { useRefresh } from 'src/front-components/ui/use-refresh';
import { formatDateTime } from 'src/front-components/utils/format-date-time.util';
import {
  type ModelActivitySummary,
  type ModelCallSummary,
} from 'src/logic-functions/model-activity-summary.logic-function';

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

/** The summary is computed on the server; the browser only paints it. */
const loadSummary = () =>
  new RestApiClient().post<ModelActivitySummary>(
    '/s/model-activity/summary',
    {},
  );

const WindowCard = ({
  label,
  summary,
  locale,
}: {
  label: string;
  summary: ModelCallSummary;
  locale: string;
}) => {
  const theme = useTheme();
  return (
    <Card.Root fullWidth>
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
        <MetricRow value={summary.calls}>Model calls</MetricRow>
        <MetricRow value={summary.failed}>Failed calls</MetricRow>
        <MetricRow value={seconds(summary.p50)}>Median latency</MetricRow>
        <MetricRow value={seconds(summary.p95)}>
          95th percentile latency
        </MetricRow>
        <MetricRow value={summary.inputTokens.toLocaleString(locale)}>
          Input tokens
        </MetricRow>
        <MetricRow value={summary.outputTokens.toLocaleString(locale)}>
          Output tokens
        </MetricRow>
      </Card.Content>
    </Card.Root>
  );
};

/** Model activity: what the configured model was asked this week, how long it took, and what the app wrote on its own. */
const ModelActivity = () => {
  const theme = useTheme();
  const locale = useLocale();
  const { data, error, loading, refresh } = useRefresh(loadSummary, []);

  return (
    <PanelRoot variant="page">
      <PanelHeader
        title="Model activity"
        description={`Every call the app made to the configured model${data?.model ? ` (${data.model})` : ''} in the last seven days, from the audit log, and the contract fields it filled without a person.`}
        actions={
          <RefreshButton onClick={() => void refresh()} loading={loading} />
        }
      />
      <PanelState
        data={data}
        error={error}
        errorTitle="Could not load model activity"
        isEmpty={(s) => s.week.calls === 0 && s.autoAccepted.length === 0}
        emptyTitle="No model calls this week"
        emptyDescription="Calls appear here once a provider is configured under Settings > Apps > Twenty CLM and a document is uploaded or labelled."
        rows={4}
      >
        {(summary) => (
          <>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
                gap: theme.spacing['3'],
              }}
            >
              <WindowCard
                label="Last 24 hours"
                summary={summary.day}
                locale={locale}
              />
              <WindowCard
                label="Last 7 days"
                summary={summary.week}
                locale={locale}
              />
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
                  {summary.week.byPurpose.length === 0 && (
                    <Text color="light">No calls</Text>
                  )}
                  {summary.week.byPurpose.map((p) => (
                    <MetricRow
                      key={p.purpose}
                      value={p.calls}
                      progress={
                        summary.week.calls
                          ? Math.round((p.calls / summary.week.calls) * 100)
                          : 0
                      }
                      progressValueText={`median ${seconds(p.p50)}${p.failed ? `, ${p.failed} failed` : ''}`}
                    >
                      {PURPOSE[p.purpose] ?? p.purpose}
                    </MetricRow>
                  ))}
                </Card.Content>
              </Card.Root>
            </div>

            {summary.failures.length > 0 && (
              <Card.Root fullWidth>
                <Card.Header>
                  <Heading level={2} size="md">
                    Latest failures
                  </Heading>
                </Card.Header>
                {summary.failures.map((failure, i) => (
                  <Card.Content
                    key={`${failure.occurredAt}-${i}`}
                    divider
                    style={{
                      display: 'flex',
                      gap: theme.spacing['2'],
                      alignItems: 'baseline',
                      flexWrap: 'wrap',
                    }}
                  >
                    <Tag color="red">
                      {PURPOSE[failure.purpose] ?? failure.purpose}
                    </Tag>
                    <Text size="xs" color="light">
                      {formatDateTime(failure.occurredAt, locale)} ·{' '}
                      {seconds(failure.ms)}
                    </Text>
                    <Text size="xs" truncate>
                      {failure.error}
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
                  Newest first. Each one was verified against a document fact
                  read from the cited clause and can be reverted from the
                  contract's Review tab.
                </Text>
              </Card.Header>
              {summary.autoAccepted.length === 0 && (
                <Card.Content>
                  <Text color="light">Nothing auto-accepted yet.</Text>
                </Card.Content>
              )}
              {summary.autoAccepted.map((w) => (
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
                      gap: theme.spacing['1'],
                    }}
                  >
                    <Text truncate>
                      {w.proposedValue}
                      {w.currentValue ? ` (was ${w.currentValue})` : ''}
                    </Text>
                    <Text size="xs" color="light" truncate>
                      {formatDateTime(w.decidedAt, locale)}
                      {w.clausePath
                        ? ` · §${w.clausePath}${w.clauseLabel ? ` ${w.clauseLabel}` : ''}`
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
          </>
        )}
      </PanelState>
    </PanelRoot>
  );
};

export default defineFrontComponent({
  universalIdentifier: MODEL_ACTIVITY_FRONT_COMPONENT_UNIVERSAL_IDENTIFIER,
  name: 'model-activity',
  description:
    'Model calls this week, their latency and tokens, and the fields the app filled on its own',
  component: ModelActivity,
});
