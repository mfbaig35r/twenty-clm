import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineFrontComponent } from 'twenty-sdk/define';
import { AppPath, navigate } from 'twenty-sdk/front-component';
import { MetricRow } from 'twenty-ui/components/data-display';
import {
  IconBell,
  IconCircleCheck,
  IconFileText,
  IconSignature,
} from 'twenty-ui/icon';
import { Button } from 'twenty-ui/primitives/input';
import { Card } from 'twenty-ui/primitives/surfaces';
import { Heading, Text } from 'twenty-ui/primitives/typography';
import { useTheme } from 'twenty-ui/theme';

import {
  APP_DISPLAY_NAME,
  MAIN_PAGE_FRONT_COMPONENT_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';
import { PanelHeader } from 'src/front-components/ui/panel-header';
import { PanelRoot } from 'src/front-components/ui/panel-root';
import { PanelState } from 'src/front-components/ui/panel-state';
import { RefreshButton } from 'src/front-components/ui/refresh-button';
import { useRefresh } from 'src/front-components/ui/use-refresh';

type Counts = {
  total: number;
  byStage: { label: string; statuses: ContractStatus[]; count: number }[];
  pendingApprovals: number;
  obligationsDueSoon: number;
  obligationsOverdue: number;
};

type ContractStatus =
  | 'REQUESTED'
  | 'DRAFT'
  | 'IN_NEGOTIATION'
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'OUT_FOR_SIGNATURE'
  | 'SIGNED'
  | 'ACTIVE'
  | 'EXPIRING'
  | 'RENEWED'
  | 'TERMINATED'
  | 'EXPIRED';
const STAGES: { label: string; statuses: ContractStatus[] }[] = [
  { label: 'Requested', statuses: ['REQUESTED'] },
  { label: 'Drafting and negotiation', statuses: ['DRAFT', 'IN_NEGOTIATION'] },
  { label: 'Pending approval', statuses: ['PENDING_APPROVAL', 'APPROVED'] },
  { label: 'Out for signature', statuses: ['OUT_FOR_SIGNATURE'] },
  { label: 'Live', statuses: ['SIGNED', 'ACTIVE', 'RENEWED'] },
  { label: 'Expiring', statuses: ['EXPIRING'] },
];

const loadCounts = async (): Promise<Counts> => {
  const client = new CoreApiClient();
  const today = new Date().toISOString().slice(0, 10);
  const in30 = new Date(Date.now() + 30 * 86_400_000)
    .toISOString()
    .slice(0, 10);
  const [total, ...stages] = await Promise.all([
    client.query({ contracts: { __args: { first: 1 }, totalCount: true } }),
    ...STAGES.map((stage) =>
      client.query({
        contracts: {
          __args: { filter: { status: { in: stage.statuses } }, first: 1 },
          totalCount: true,
        },
      }),
    ),
  ]);
  const [pending, dueSoon, overdue] = await Promise.all([
    client.query({
      approvals: {
        __args: { filter: { decision: { eq: 'PENDING' } }, first: 1 },
        totalCount: true,
      },
    }),
    client.query({
      obligations: {
        __args: {
          filter: {
            and: [
              { proposed: { eq: false } },
              { status: { eq: 'OPEN' } },
              { dueDate: { gte: today } },
              { dueDate: { lte: in30 } },
            ],
          },
          first: 1,
        },
        totalCount: true,
      },
    }),
    client.query({
      obligations: {
        __args: {
          filter: {
            // Commitments only: the model's proposed obligations are not overdue, they are unreviewed.
            proposed: { eq: false },
            status: { in: ['OPEN', 'OVERDUE'] },
            dueDate: { lt: today },
          },
          first: 1,
        },
        totalCount: true,
      },
    }),
  ]);
  return {
    total: total.contracts?.totalCount ?? 0,
    byStage: STAGES.map((stage, i) => ({
      ...stage,
      count: stages[i].contracts?.totalCount ?? 0,
    })),
    pendingApprovals: pending.approvals?.totalCount ?? 0,
    obligationsDueSoon: dueSoon.obligations?.totalCount ?? 0,
    obligationsOverdue: overdue.obligations?.totalCount ?? 0,
  };
};

/** The app's home page: where contracts sit in the lifecycle and what needs a human this week. */
const Overview = () => {
  const theme = useTheme();
  const { data: counts, error, loading, refresh } = useRefresh(loadCounts, []);

  const goTo = (objectNamePlural: string) =>
    void navigate(AppPath.RecordIndexPage, { objectNamePlural });
  const pct = (count: number) =>
    counts && counts.total > 0 ? Math.round((count / counts.total) * 100) : 0;

  return (
    <PanelRoot variant="page">
      <PanelHeader
        title={APP_DISPLAY_NAME}
        description="Contracts from request to renewal, inside Twenty. Versions are never changed once stored and each carries its hash; approvals and alerts run as workflows."
        actions={
          <>
            <RefreshButton onClick={() => void refresh()} loading={loading} />
            <Button
              size="sm"
              variant="solid"
              color="accent"
              startIcon={<IconFileText size={14} />}
              onClick={() => goTo('contracts')}
            >
              Open contracts
            </Button>
          </>
        }
      />

      <PanelState
        data={counts}
        error={error}
        errorTitle="Could not load the overview"
        rows={4}
      >
        {(c) => (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
              gap: theme.spacing['4'],
            }}
          >
            <Card.Root fullWidth>
              <Card.Header>
                <Heading level={2} size="md">
                  Pipeline
                </Heading>
              </Card.Header>
              <Card.Content
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: theme.spacing['2'],
                }}
              >
                {c.byStage.map((stage) => (
                  <MetricRow
                    key={stage.label}
                    value={stage.count}
                    progress={pct(stage.count)}
                    progressValueText={`${stage.count} of ${c.total}`}
                  >
                    {stage.label}
                  </MetricRow>
                ))}
              </Card.Content>
              <Card.Footer>
                <Text size="xs" color="light">
                  {`${c.total} contracts in total`}
                </Text>
              </Card.Footer>
            </Card.Root>

            <Card.Root fullWidth>
              <Card.Header>
                <Heading level={2} size="md">
                  Needs a human
                </Heading>
              </Card.Header>
              <Card.Content
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: theme.spacing['2'],
                }}
              >
                <MetricRow
                  startIcon={<IconCircleCheck size={14} />}
                  value={c.pendingApprovals}
                >
                  Approvals waiting for a decision
                </MetricRow>
                <MetricRow
                  startIcon={<IconBell size={14} />}
                  value={c.obligationsDueSoon}
                >
                  Notice deadlines and expiries in the next 30 days
                </MetricRow>
                <MetricRow
                  startIcon={<IconBell size={14} />}
                  value={c.obligationsOverdue}
                >
                  Overdue obligations
                </MetricRow>
                <MetricRow
                  startIcon={<IconSignature size={14} />}
                  value={
                    c.byStage.find((s) => s.label === 'Out for signature')
                      ?.count ?? 0
                  }
                >
                  Out for signature
                </MetricRow>
              </Card.Content>
              <Card.Footer
                style={{
                  display: 'flex',
                  gap: theme.spacing['2'],
                  flexWrap: 'wrap',
                }}
              >
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => goTo('approvals')}
                >
                  Approvals
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => goTo('obligations')}
                >
                  Obligations
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => goTo('templates')}
                >
                  Templates
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => goTo('routingRules')}
                >
                  Routing rules
                </Button>
              </Card.Footer>
            </Card.Root>
          </div>
        )}
      </PanelState>
    </PanelRoot>
  );
};

export default defineFrontComponent({
  universalIdentifier: MAIN_PAGE_FRONT_COMPONENT_UNIVERSAL_IDENTIFIER,
  name: `${APP_DISPLAY_NAME} overview`,
  description: 'Pipeline counts and what needs attention',
  component: Overview,
});
