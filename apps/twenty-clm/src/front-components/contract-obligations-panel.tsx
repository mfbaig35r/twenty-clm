import { useCallback, useEffect, useState } from 'react';
import { CoreApiClient } from 'twenty-client-sdk/core';
import { RestApiClient } from 'twenty-client-sdk/rest';
import { defineFrontComponent, PageLayoutType } from 'twenty-sdk/define';
import { enqueueSnackbar, useRecordId } from 'twenty-sdk/front-component';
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
import { Card } from 'twenty-ui/primitives/surfaces';
import { Text } from 'twenty-ui/primitives/typography';
import { useTheme } from 'twenty-ui/theme';

import {
  NARROW_PANEL_WIDTH,
  PanelHeader,
} from 'src/front-components/ui/panel-header';
import { useWidgetWidth } from 'src/front-components/ui/use-widget-width';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';
import { DateField } from 'src/front-components/ui/date-field';
import { PAGE, PAGE_INFO, pageAll } from 'src/utils/page-all.util';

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

/** Obligations tab: the renewal decision lives here, next to the notice deadline it answers. */
const ContractObligationsPanel = () => {
  const theme = useTheme();
  const contractId = useRecordId();
  const narrow = useWidgetWidth() < NARROW_PANEL_WIDTH;
  const [rows, setRows] = useState<Obligation[] | null>(null);
  const [contract, setContract] = useState<ContractDates | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [newEndDate, setNewEndDate] = useState<string | null>(null);
  const [note, setNote] = useState('');

  const refresh = useCallback(async () => {
    if (!contractId) return;
    try {
      const client = new CoreApiClient();
      const [{ obligations }, { contract: c }] = await Promise.all([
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
        ).then((edges) => ({ obligations: { edges } })),
        client.query({
          contract: {
            __args: { filter: { id: { eq: contractId } } },
            endDate: true,
            effectiveDate: true,
            status: true,
          },
        }),
      ]);
      setRows((obligations?.edges ?? []).map((e) => e.node as Obligation));
      setContract((c ?? null) as ContractDates | null);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [contractId]);
  useEffect(() => {
    void refresh();
  }, [refresh]);

  const decide = async (
    decision: 'RENEW' | 'RENEGOTIATE' | 'TERMINATE',
    obligationId?: string,
  ) => {
    if (!contractId) return;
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
        message: `Contract is now ${r.contractStatus.replace(/_/g, ' ').toLowerCase()}${r.newEndDate ? `, new end date ${r.newEndDate}` : ''}`,
        variant: decision === 'TERMINATE' ? 'warning' : 'success',
      });
      setNote('');
      setNewEndDate(null);
      await refresh();
    } catch (e) {
      await enqueueSnackbar({
        message: 'Could not record the decision',
        detailedMessage: (e as Error).message,
        variant: 'error',
      });
    } finally {
      setBusy(null);
    }
  };

  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});

  const decideMany = async (
    items: Obligation[],
    decision: 'ACCEPT' | 'DISMISS',
    kind: string,
  ) => {
    if (!contractId) return;
    setBusy(`${decision}-ALL:${kind}`);
    try {
      const r = await new RestApiClient().post<{ count: number }>(
        '/s/obligations/decide-many',
        { contractId, obligationIds: items.map((i) => i.id), decision },
      );
      await enqueueSnackbar({
        message:
          decision === 'ACCEPT'
            ? `Tracking ${r.count} obligations`
            : `Set aside ${r.count} proposals`,
        variant: decision === 'ACCEPT' ? 'success' : 'info',
      });
      await refresh();
    } catch (e) {
      await enqueueSnackbar({
        message: (e as Error).message,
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
            ? `Tracking: ${row.name}`
            : `Set aside: ${row.name}`,
        variant: decision === 'ACCEPT' ? 'success' : 'info',
      });
      await refresh();
    } catch (e) {
      await enqueueSnackbar({
        message: (e as Error).message,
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
        detailedMessage: (e as Error).message,
        variant: 'error',
      });
    } finally {
      setBusy(null);
    }
  };

  const live = (rows ?? []).filter((r) => !r.proposed);
  const proposed = (rows ?? []).filter((r) => r.proposed);
  const openRenewal = live.find(
    (r) =>
      isRenewalKind(r.kind) && (r.status === 'OPEN' || r.status === 'OVERDUE'),
  );
  const others = live.filter((r) => r !== openRenewal);

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: theme.spacing['3'],
        padding: theme.spacing['3'],
      }}
    >
      <PanelHeader
        title="Obligations"
        description={
          contract?.endDate
            ? `Ends ${contract.endDate}. The daily sweep raises a notice deadline inside the lead window; the decision is taken here.`
            : 'Set an end date and notice period on the contract and the daily sweep will raise the notice deadline here.'
        }
        actions={
          <Button
            size="sm"
            variant="outline"
            startIcon={<IconRefresh size={14} />}
            onClick={() => void refresh()}
            disabled={busy !== null}
          >
            Refresh
          </Button>
        }
      />
      {error && (
        <Callout
          status="error"
          title="Could not load obligations"
          description={error}
          fullWidth
        />
      )}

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
              <Tag color={STATUS_COLOR[openRenewal.status ?? ''] ?? 'gray'}>
                {KIND_LABEL[openRenewal.kind ?? ''] ?? 'Deadline'}
              </Tag>
              <Text weight="medium">
                {openRenewal.dueDate
                  ? `${openRenewal.dueDate} (${daysFromToday(openRenewal.dueDate) < 0 ? `${-daysFromToday(openRenewal.dueDate)} days ago` : `in ${daysFromToday(openRenewal.dueDate)} days`})`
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
                gridTemplateColumns: narrow
                  ? '1fr'
                  : 'minmax(180px, 300px) 1fr',
                gap: theme.spacing['2'],
                alignItems: 'end',
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <Text size="xs" weight="medium">
                  New end date if renewing
                </Text>
                <DateField
                  ariaLabel="New end date"
                  size="sm"
                  value={newEndDate}
                  onValueChange={setNewEndDate}
                  minDate={contract?.endDate ?? null}
                  placeholder="Roll forward one term"
                />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <Text size="xs" weight="medium">
                  Note
                </Text>
                <Input
                  size="sm"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Why, and anything the next owner should know"
                />
              </div>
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
              Duties the model found in the clauses, by kind. Accept to track
              one; dismiss to set it aside. Each cites its clause. Payments and
              notices first; covenants are folded until you open them.
            </Text>
          </Card.Header>
          {PROPOSED_GROUPS.map((group) => {
            const items = proposed
              .filter((r) => (r.kind ?? 'OTHER') === group.kind)
              .sort((a, b) => (b.confidence ?? 0) - (a.confidence ?? 0));
            if (items.length === 0) return null;
            const isOpen = openGroups[group.kind] ?? group.openByDefault;
            return (
              <div key={group.kind}>
                <Card.Content
                  divider
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: theme.spacing['2'],
                    flexWrap: 'wrap',
                  }}
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-label={`${isOpen ? 'Collapse' : 'Expand'} ${group.label}`}
                    onClick={() =>
                      setOpenGroups({ ...openGroups, [group.kind]: !isOpen })
                    }
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: theme.spacing['2'],
                      background: 'none',
                      border: 'none',
                      padding: 0,
                      cursor: 'pointer',
                      color: 'inherit',
                      flex: 1,
                      minWidth: 0,
                      textAlign: 'left',
                    }}
                  >
                    {isOpen ? (
                      <IconChevronDown size={14} />
                    ) : (
                      <IconChevronRight size={14} />
                    )}
                    <Tag color={group.color}>{group.label}</Tag>
                    <Text
                      size="xs"
                      color="light"
                    >{`${items.length} proposed`}</Text>
                  </button>
                  <Button
                    size="sm"
                    variant="outline"
                    color="success"
                    startIcon={<IconCheck size={14} />}
                    loading={busy === `ACCEPT-ALL:${group.kind}`}
                    disabled={busy !== null}
                    onClick={() => void decideMany(items, 'ACCEPT', group.kind)}
                  >
                    Accept all
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    startIcon={<IconX size={14} />}
                    loading={busy === `DISMISS-ALL:${group.kind}`}
                    disabled={busy !== null}
                    onClick={() =>
                      void decideMany(items, 'DISMISS', group.kind)
                    }
                  >
                    Dismiss all
                  </Button>
                </Card.Content>
                {isOpen &&
                  items.map((row) => (
                    <Card.Content
                      key={row.id}
                      divider
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: theme.spacing['2'],
                        flexWrap: 'wrap',
                        paddingLeft: `calc(${theme.spacing['3']} + 22px)`,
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
                          {row.obligor
                            ? `${row.obligor}: ${row.name}`
                            : row.name}
                        </Text>
                        <Text size="xs" color="light" truncate>
                          {row.trigger ? `${row.trigger} · ` : ''}
                          {row.dueDate ? `due ${row.dueDate} · ` : ''}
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
                        onClick={() => void decideProposed(row, 'ACCEPT')}
                      >
                        Accept
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        startIcon={<IconX size={14} />}
                        loading={busy === `DISMISS:${row.id}`}
                        disabled={busy !== null}
                        onClick={() => void decideProposed(row, 'DISMISS')}
                      >
                        Dismiss
                      </Button>
                    </Card.Content>
                  ))}
              </div>
            );
          })}
        </Card.Root>
      )}

      {rows !== null && rows.length === 0 && (
        <Callout
          status="info"
          title="No obligations yet"
          description="Notice deadlines and expiries appear here automatically. Add payments, deliverables or reports as Obligation records."
          fullWidth
        />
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
                  {KIND_LABEL[row.kind ?? ''] ?? row.kind} · due{' '}
                  {row.dueDate ?? 'n/a'}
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
    </div>
  );
};

export default defineFrontComponent({
  universalIdentifier: 'a55d76f0-ab91-485e-958f-66978df8f46e',
  name: 'contract-obligations-panel',
  description:
    'Obligations of a contract with the renew / renegotiate / terminate decision on the open notice deadline',
  component: ContractObligationsPanel,
  widgetAvailability: {
    pageLayoutType: PageLayoutType.RECORD_PAGE,
    objectUniversalIdentifiers: [CLM_OBJECT.contract],
  },
});
