import { useState } from 'react';
import { CoreApiClient } from 'twenty-client-sdk/core';
import { RestApiClient } from 'twenty-client-sdk/rest';
import { defineFrontComponent, PageLayoutType } from 'twenty-sdk/define';
import {
  enqueueSnackbar,
  useLocale,
  useSelectedRecordIds,
} from 'twenty-sdk/front-component';
import { Callout } from 'twenty-ui/components/feedback';
import {
  IconCheck,
  IconChevronDown,
  IconChevronRight,
  IconMessageCircle,
  IconRefresh,
  IconX,
} from 'twenty-ui/icon';
import { Tag } from 'twenty-ui/primitives/data-display';
import { Button, Input } from 'twenty-ui/primitives/input';
import { Collapsible } from 'twenty-ui/primitives/layout';
import { Card } from 'twenty-ui/primitives/surfaces';
import { Text } from 'twenty-ui/primitives/typography';
import { useTheme } from 'twenty-ui/theme';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';
import { CONTRACT_OBLIGATIONS_PANEL_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import { DateField } from 'src/front-components/ui/date-field';
import { FormField } from 'src/front-components/ui/form-field';
import { PanelHeader } from 'src/front-components/ui/panel-header';
import { PanelRoot } from 'src/front-components/ui/panel-root';
import { PanelState } from 'src/front-components/ui/panel-state';
import { RefreshButton } from 'src/front-components/ui/refresh-button';
import { useRefresh } from 'src/front-components/ui/use-refresh';
import { formatDate } from 'src/front-components/utils/format-date.util';
import { PAGE, PAGE_INFO, pageAll } from 'src/utils/page-all.util';
import { routeErrorMessage } from 'src/front-components/utils/route-error-message.util';

type Obligation = {
  id: string;
  name: string;
  kind: string | null;
  status: string | null;
  outcome: string | null;
  dueDate: string | null;
  description: string;
  decidedAt: string | null;
  proposed: boolean | null;
  obligor: string | null;
  trigger: string | null;
  confidence: number | null;
  documentClause: { clausePath: string; heading: string } | null;
  owner: {
    name: { firstName: string | null; lastName: string | null } | null;
  } | null;
};
type ContractDates = {
  endDate: string | null;
  effectiveDate: string | null;
  status: string | null;
};
type ObligationsData = { rows: Obligation[]; contract: ContractDates | null };

const KIND_LABEL: Record<string, string> = {
  RENEWAL_NOTICE: 'Notice deadline',
  EXPIRY: 'Expiry',
  PAYMENT: 'Payment',
  DELIVERABLE: 'Deliverable',
  REPORTING: 'Reporting',
  OTHER: 'Obligation',
};
const STATUS_COLOR: Record<string, 'blue' | 'green' | 'red' | 'gray'> = {
  OPEN: 'blue',
  DONE: 'green',
  OVERDUE: 'red',
  CANCELLED: 'gray',
};
type GroupColor = 'green' | 'orange' | 'blue' | 'purple' | 'gray';
/** Review order: what costs money or time first; covenants and standards last and folded. */
const PROPOSED_GROUPS: {
  kind: string;
  label: string;
  color: GroupColor;
  openByDefault: boolean;
}[] = [
  { kind: 'PAYMENT', label: 'Payments', color: 'green', openByDefault: true },
  {
    kind: 'RENEWAL_NOTICE',
    label: 'Notices',
    color: 'orange',
    openByDefault: true,
  },
  { kind: 'REPORTING', label: 'Reporting', color: 'blue', openByDefault: true },
  {
    kind: 'DELIVERABLE',
    label: 'Deliverables',
    color: 'purple',
    openByDefault: false,
  },
  {
    kind: 'OTHER',
    label: 'Covenants and standards',
    color: 'gray',
    openByDefault: false,
  },
];

const isRenewalKind = (kind: string | null) =>
  kind === 'RENEWAL_NOTICE' || kind === 'EXPIRY';
const daysFromToday = (iso: string) =>
  Math.round(
    (Date.parse(`${iso}T00:00:00Z`) -
      Date.parse(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`)) /
      86_400_000,
  );

const load = async (contractId: string): Promise<ObligationsData> => {
  const client = new CoreApiClient();
  const [edges, { contract }] = await Promise.all([
    pageAll((after) =>
      client
        .query({
          obligations: {
            __args: {
              filter: { contractId: { eq: contractId } },
              orderBy: [{ dueDate: 'AscNullsLast' }],
              first: PAGE,
              after,
            },
            edges: {
              node: {
                id: true,
                name: true,
                kind: true,
                status: true,
                outcome: true,
                dueDate: true,
                description: true,
                decidedAt: true,
                proposed: true,
                obligor: true,
                trigger: true,
                confidence: true,
                documentClause: { clausePath: true, heading: true },
                owner: { name: { firstName: true, lastName: true } },
              },
            },
            pageInfo: PAGE_INFO,
          },
        })
        .then((r) => r.obligations),
    ),
    client.query({
      contract: {
        __args: { filter: { id: { eq: contractId } } },
        endDate: true,
        effectiveDate: true,
        status: true,
      },
    }),
  ]);
  return {
    rows: edges.map((e) => e.node as Obligation),
    contract: (contract ?? null) as ContractDates | null,
  };
};

type ProposedGroupProps = {
  group: (typeof PROPOSED_GROUPS)[number];
  items: Obligation[];
  busy: string | null;
  locale: string;
  onDecideAll: (decision: 'ACCEPT' | 'DISMISS') => void;
  onDecide: (row: Obligation, decision: 'ACCEPT' | 'DISMISS') => void;
};

/** One kind of proposed obligation: a folded group with Accept all and Dismiss all, each row decided on its own inside. */
const ProposedGroup = ({
  group,
  items,
  busy,
  locale,
  onDecideAll,
  onDecide,
}: ProposedGroupProps) => {
  const theme = useTheme();
  const [open, setOpen] = useState(group.openByDefault);
  return (
    <Collapsible.Root open={open} onOpenChange={setOpen}>
      <Card.Content
        divider
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: theme.spacing['2'],
          flexWrap: 'wrap',
        }}
      >
        <Collapsible.Trigger
          aria-label={`${open ? 'Collapse' : 'Expand'} ${group.label}`}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: theme.spacing['2'],
            background: 'none',
            border: 'none',
            padding: 0,
            cursor: 'pointer',
            color: 'inherit',
            font: 'inherit',
            flex: 1,
            minWidth: 0,
            textAlign: 'left',
          }}
        >
          {open ? (
            <IconChevronDown size={14} />
          ) : (
            <IconChevronRight size={14} />
          )}
          <Tag color={group.color}>{group.label}</Tag>
          <Text size="xs" color="light">{`${items.length} proposed`}</Text>
        </Collapsible.Trigger>
        <Button
          size="sm"
          variant="outline"
          color="success"
          startIcon={<IconCheck size={14} />}
          loading={busy === `ACCEPT-ALL:${group.kind}`}
          disabled={busy !== null}
          onClick={() => onDecideAll('ACCEPT')}
        >
          Accept all
        </Button>
        <Button
          size="sm"
          variant="ghost"
          startIcon={<IconX size={14} />}
          loading={busy === `DISMISS-ALL:${group.kind}`}
          disabled={busy !== null}
          onClick={() => onDecideAll('DISMISS')}
        >
          Dismiss all
        </Button>
      </Card.Content>
      <Collapsible.Panel>
        {items.map((row) => (
          <Card.Content
            key={row.id}
            divider
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: theme.spacing['2'],
              flexWrap: 'wrap',
              paddingLeft: `calc(${theme.spacing['3']} + ${theme.spacing['2']} + 14px)`,
            }}
          >
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                minWidth: 0,
                flex: 1,
              }}
            >
              <Text truncate>
                {row.obligor ? `${row.obligor}: ${row.name}` : row.name}
              </Text>
              <Text size="xs" color="light" truncate>
                {row.trigger ? `${row.trigger} · ` : ''}
                {row.dueDate ? `due ${formatDate(row.dueDate, locale)} · ` : ''}
                {row.documentClause
                  ? `clause ${row.documentClause.clausePath}${row.documentClause.heading ? ` ${row.documentClause.heading}` : ''}`
                  : ''}
                {row.confidence !== null
                  ? ` · ${Math.round(row.confidence * 100)}%`
                  : ''}
              </Text>
            </div>
            <Button
              size="sm"
              variant="solid"
              color="success"
              startIcon={<IconCheck size={14} />}
              loading={busy === `ACCEPT:${row.id}`}
              disabled={busy !== null}
              onClick={() => onDecide(row, 'ACCEPT')}
            >
              Accept
            </Button>
            <Button
              size="sm"
              variant="ghost"
              startIcon={<IconX size={14} />}
              loading={busy === `DISMISS:${row.id}`}
              disabled={busy !== null}
              onClick={() => onDecide(row, 'DISMISS')}
            >
              Dismiss
            </Button>
          </Card.Content>
        ))}
      </Collapsible.Panel>
    </Collapsible.Root>
  );
};

/** Obligations tab: the renewal decision lives here, next to the notice deadline it answers. */
const ContractObligationsPanel = () => {
  const theme = useTheme();
  const locale = useLocale();
  const selectedIds = useSelectedRecordIds();
  const contractId = selectedIds.length === 1 ? selectedIds[0] : null;
  const [busy, setBusy] = useState<string | null>(null);
  const [newEndDate, setNewEndDate] = useState<string | null>(null);
  const [note, setNote] = useState('');

  const { data, error, loading, refresh } = useRefresh(
    contractId ? () => load(contractId) : null,
    [contractId],
  );
  const contract = data?.contract ?? null;

  if (contractId === null) {
    return (
      <PanelRoot>
        <Callout
          status="info"
          title="Open one contract"
          description="Obligations are shown for a single contract record."
          fullWidth
        />
      </PanelRoot>
    );
  }

  const decide = async (
    decision: 'RENEW' | 'RENEGOTIATE' | 'TERMINATE',
    obligationId?: string,
  ) => {
    setBusy(decision);
    try {
      const r = await new RestApiClient().post<{
        contractStatus: string;
        newEndDate: string | null;
        obligationsClosed: number;
      }>('/s/renewals/decide', {
        contractId,
        obligationId,
        decision,
        newEndDate: decision === 'RENEW' ? newEndDate : null,
        note,
      });
      await enqueueSnackbar({
        message: `Contract is now ${r.contractStatus.replace(/_/g, ' ').toLowerCase()}${r.newEndDate ? `, new end date ${formatDate(r.newEndDate, locale)}` : ''}`,
        variant: decision === 'TERMINATE' ? 'warning' : 'success',
      });
      setNote('');
      setNewEndDate(null);
      await refresh();
    } catch (e) {
      await enqueueSnackbar({
        message: 'Could not record the decision',
        detailedMessage: routeErrorMessage(e),
        variant: 'error',
      });
    } finally {
      setBusy(null);
    }
  };

  const decideMany = async (
    items: Obligation[],
    decision: 'ACCEPT' | 'DISMISS',
    kind: string,
  ) => {
    setBusy(`${decision}-ALL:${kind}`);
    try {
      const r = await new RestApiClient().post<{ count: number }>(
        '/s/obligations/decide-many',
        { contractId, obligationIds: items.map((i) => i.id), decision },
      );
      await enqueueSnackbar({
        message:
          decision === 'ACCEPT'
            ? `Accepted ${r.count} obligation${r.count === 1 ? '' : 's'}`
            : `Dismissed ${r.count} proposal${r.count === 1 ? '' : 's'}`,
        variant: decision === 'ACCEPT' ? 'success' : 'info',
      });
      await refresh();
    } catch (e) {
      await enqueueSnackbar({
        message: 'Could not record the decisions',
        detailedMessage: routeErrorMessage(e),
        variant: 'error',
      });
    } finally {
      setBusy(null);
    }
  };

  const decideProposed = async (
    row: Obligation,
    decision: 'ACCEPT' | 'DISMISS',
  ) => {
    setBusy(`${decision}:${row.id}`);
    try {
      await new RestApiClient().post('/s/obligations/decide', {
        obligationId: row.id,
        decision,
      });
      await enqueueSnackbar({
        message:
          decision === 'ACCEPT'
            ? `Accepted: ${row.name}`
            : `Dismissed: ${row.name}`,
        variant: decision === 'ACCEPT' ? 'success' : 'info',
      });
      await refresh();
    } catch (e) {
      await enqueueSnackbar({
        message: 'Could not record the decision',
        detailedMessage: routeErrorMessage(e),
        variant: 'error',
      });
    } finally {
      setBusy(null);
    }
  };

  const update = async (
    row: Obligation,
    status: 'DONE' | 'CANCELLED' | 'OPEN',
  ) => {
    setBusy(`${status}:${row.id}`);
    try {
      await new RestApiClient().post('/s/obligations/update', {
        obligationId: row.id,
        status,
      });
      await refresh();
    } catch (e) {
      await enqueueSnackbar({
        message: 'Could not update the obligation',
        detailedMessage: routeErrorMessage(e),
        variant: 'error',
      });
    } finally {
      setBusy(null);
    }
  };

  return (
    <PanelRoot>
      <PanelHeader
        title="Obligations"
        description={
          contract?.endDate
            ? `Ends ${formatDate(contract.endDate, locale)}. The daily sweep raises a notice deadline inside the lead window; the decision is taken here.`
            : 'Set an end date and notice period on the contract and the daily sweep will raise the notice deadline here.'
        }
        actions={
          <RefreshButton
            onClick={() => void refresh()}
            loading={loading}
            disabled={busy !== null}
          />
        }
      />
      <PanelState
        data={data}
        error={error}
        errorTitle="Could not load obligations"
        isEmpty={(d) => d.rows.length === 0}
        emptyTitle="No obligations yet"
        emptyDescription="Notice deadlines and expiries appear here automatically. Add payments, deliverables or reports as Obligation records."
      >
        {({ rows }) => {
          const live = rows.filter((r) => !r.proposed);
          const proposed = rows.filter((r) => r.proposed);
          const openRenewal = live.find(
            (r) =>
              isRenewalKind(r.kind) &&
              (r.status === 'OPEN' || r.status === 'OVERDUE'),
          );
          const others = live.filter((r) => r !== openRenewal);
          return (
            <>
              {openRenewal && (
                <Card.Root fullWidth>
                  <Card.Header>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: theme.spacing['2'],
                        flexWrap: 'wrap',
                      }}
                    >
                      <Tag
                        color={STATUS_COLOR[openRenewal.status ?? ''] ?? 'gray'}
                      >
                        {KIND_LABEL[openRenewal.kind ?? ''] ?? 'Deadline'}
                      </Tag>
                      <Text weight="medium">
                        {openRenewal.dueDate
                          ? `${formatDate(openRenewal.dueDate, locale)} (${daysFromToday(openRenewal.dueDate) < 0 ? `${-daysFromToday(openRenewal.dueDate)} days ago` : `in ${daysFromToday(openRenewal.dueDate)} days`})`
                          : 'No date'}
                      </Text>
                    </div>
                  </Card.Header>
                  <Card.Content
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: theme.spacing['3'],
                    }}
                  >
                    <Text size="xs" color="light">
                      {openRenewal.description}
                    </Text>
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns:
                          'repeat(auto-fit, minmax(220px, 1fr))',
                        gap: theme.spacing['2'],
                        alignItems: 'end',
                      }}
                    >
                      <FormField label="New end date if renewing">
                        <DateField
                          ariaLabel="New end date"
                          size="sm"
                          value={newEndDate}
                          onValueChange={setNewEndDate}
                          minDate={contract?.endDate ?? null}
                          placeholder="Roll forward one term"
                        />
                      </FormField>
                      <FormField label="Note">
                        <Input
                          size="sm"
                          value={note}
                          onChange={(e) => setNote(e.target.value)}
                          placeholder="Why, and anything the next owner should know"
                        />
                      </FormField>
                    </div>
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
                      variant="solid"
                      color="success"
                      startIcon={<IconRefresh size={14} />}
                      loading={busy === 'RENEW'}
                      disabled={busy !== null}
                      onClick={() => void decide('RENEW', openRenewal.id)}
                    >
                      Renew
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      startIcon={<IconMessageCircle size={14} />}
                      loading={busy === 'RENEGOTIATE'}
                      disabled={busy !== null}
                      onClick={() => void decide('RENEGOTIATE', openRenewal.id)}
                    >
                      Renegotiate
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      color="danger"
                      startIcon={<IconX size={14} />}
                      loading={busy === 'TERMINATE'}
                      disabled={busy !== null}
                      onClick={() => void decide('TERMINATE', openRenewal.id)}
                    >
                      Terminate
                    </Button>
                  </Card.Footer>
                </Card.Root>
              )}

              {proposed.length > 0 && (
                <Card.Root fullWidth>
                  <Card.Header>
                    <Text weight="medium">{`Read from the document · ${proposed.length} to review`}</Text>
                    <Text size="xs" color="light">
                      Duties the model found in the clauses, by kind. Accept one
                      to track it; dismiss one to drop it. Each cites its
                      clause. Payments and notices first; covenants are folded
                      until you open them.
                    </Text>
                  </Card.Header>
                  {PROPOSED_GROUPS.map((group) => {
                    const items = proposed
                      .filter((r) => (r.kind ?? 'OTHER') === group.kind)
                      .sort(
                        (a, b) => (b.confidence ?? 0) - (a.confidence ?? 0),
                      );
                    if (items.length === 0) return null;
                    return (
                      <ProposedGroup
                        key={group.kind}
                        group={group}
                        items={items}
                        busy={busy}
                        locale={locale}
                        onDecideAll={(decision) =>
                          void decideMany(items, decision, group.kind)
                        }
                        onDecide={(row, decision) =>
                          void decideProposed(row, decision)
                        }
                      />
                    );
                  })}
                </Card.Root>
              )}

              {others.length > 0 && (
                <Card.Root fullWidth>
                  {others.map((row) => (
                    <Card.Content
                      key={row.id}
                      divider
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: theme.spacing['2'],
                        flexWrap: 'wrap',
                      }}
                    >
                      <Tag color={STATUS_COLOR[row.status ?? ''] ?? 'gray'}>
                        {(row.status ?? 'OPEN').toLowerCase()}
                      </Tag>
                      <div
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          minWidth: 0,
                          flex: 1,
                        }}
                      >
                        <Text truncate>{row.name}</Text>
                        <Text size="xs" color="light" truncate>
                          {KIND_LABEL[row.kind ?? ''] ?? row.kind} ·{' '}
                          {row.dueDate
                            ? `due ${formatDate(row.dueDate, locale)}`
                            : 'no due date'}
                          {row.outcome && row.outcome !== 'OPEN'
                            ? ` · ${row.outcome.toLowerCase()}`
                            : ''}
                          {row.owner?.name?.firstName
                            ? ` · ${row.owner.name.firstName} ${row.owner.name.lastName ?? ''}`
                            : ''}
                        </Text>
                      </div>
                      {row.status === 'OPEN' || row.status === 'OVERDUE' ? (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            color="success"
                            startIcon={<IconCheck size={14} />}
                            loading={busy === `DONE:${row.id}`}
                            disabled={busy !== null || isRenewalKind(row.kind)}
                            onClick={() => void update(row, 'DONE')}
                          >
                            Done
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            startIcon={<IconX size={14} />}
                            loading={busy === `CANCELLED:${row.id}`}
                            disabled={busy !== null}
                            onClick={() => void update(row, 'CANCELLED')}
                          >
                            Cancel
                          </Button>
                        </>
                      ) : (
                        <Button
                          size="sm"
                          variant="ghost"
                          loading={busy === `OPEN:${row.id}`}
                          disabled={busy !== null}
                          onClick={() => void update(row, 'OPEN')}
                        >
                          Reopen
                        </Button>
                      )}
                    </Card.Content>
                  ))}
                </Card.Root>
              )}
            </>
          );
        }}
      </PanelState>
    </PanelRoot>
  );
};

export default defineFrontComponent({
  universalIdentifier: CONTRACT_OBLIGATIONS_PANEL_UNIVERSAL_IDENTIFIER,
  name: 'contract-obligations-panel',
  description:
    'Obligations of a contract with the renew / renegotiate / terminate decision on the open notice deadline',
  component: ContractObligationsPanel,
  widgetAvailability: {
    pageLayoutType: PageLayoutType.RECORD_PAGE,
    objectUniversalIdentifiers: [CLM_OBJECT.contract],
  },
});
