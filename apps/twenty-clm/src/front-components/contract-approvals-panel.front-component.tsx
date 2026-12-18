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
import { IconCheck, IconCircleCheck, IconX } from 'twenty-ui/icon';
import { Tag } from 'twenty-ui/primitives/data-display';
import { Button, Input } from 'twenty-ui/primitives/input';
import { Card } from 'twenty-ui/primitives/surfaces';
import { Text } from 'twenty-ui/primitives/typography';
import { useTheme } from 'twenty-ui/theme';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';
import { CONTRACT_APPROVALS_PANEL_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import { PanelHeader } from 'src/front-components/ui/panel-header';
import { PanelRoot } from 'src/front-components/ui/panel-root';
import { PanelState } from 'src/front-components/ui/panel-state';
import { RefreshButton } from 'src/front-components/ui/refresh-button';
import { SelectField } from 'src/front-components/ui/select-field';
import { useIsNarrow } from 'src/front-components/ui/use-is-narrow';
import { useRefresh } from 'src/front-components/ui/use-refresh';
import { formatDateTime } from 'src/front-components/utils/format-date-time.util';
import { routeErrorMessage } from 'src/front-components/utils/route-error-message.util';

type ApprovalRow = {
  id: string;
  name: string;
  step: number | null;
  decision: string | null;
  comment: string;
  decidedAt: string | null;
  createdAt: string;
  approver: {
    id: string;
    name: { firstName: string | null; lastName: string | null } | null;
  } | null;
  documentVersion: { name: string } | null;
};
type Member = {
  id: string;
  name: { firstName: string | null; lastName: string | null } | null;
};
type ApprovalsData = { rows: ApprovalRow[]; members: Member[] };

const DECISION_COLOR: Record<string, 'yellow' | 'green' | 'red' | 'gray'> = {
  PENDING: 'yellow',
  APPROVED: 'green',
  REJECTED: 'red',
};
const memberName = (m: Member | ApprovalRow['approver']) =>
  [m?.name?.firstName, m?.name?.lastName].filter(Boolean).join(' ') ||
  'Unassigned';

const load = async (contractId: string): Promise<ApprovalsData> => {
  const client = new CoreApiClient();
  const [{ approvals }, { workspaceMembers }] = await Promise.all([
    client.query({
      approvals: {
        __args: {
          filter: { contractId: { eq: contractId } },
          orderBy: [{ step: 'AscNullsLast' }],
          first: 100,
        },
        edges: {
          node: {
            id: true,
            name: true,
            step: true,
            decision: true,
            comment: true,
            decidedAt: true,
            createdAt: true,
            approver: { id: true, name: { firstName: true, lastName: true } },
            documentVersion: { name: true },
          },
        },
      },
    }),
    client.query({
      workspaceMembers: {
        __args: { first: 100 },
        edges: {
          node: { id: true, name: { firstName: true, lastName: true } },
        },
      },
    }),
  ]);
  return {
    rows: (approvals?.edges ?? []).map((e) => e.node as ApprovalRow),
    members: (workspaceMembers?.edges ?? []).map((e) => e.node as Member),
  };
};

/** Approvals tab: request a step from a member, and let approvers decide with a comment. Status changes happen server-side. */
const ContractApprovalsPanel = () => {
  const theme = useTheme();
  const locale = useLocale();
  const selectedIds = useSelectedRecordIds();
  const contractId = selectedIds.length === 1 ? selectedIds[0] : null;
  const narrow = useIsNarrow();
  const [approverId, setApproverId] = useState('');
  const [comments, setComments] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const { data, error, loading, refresh } = useRefresh(
    contractId ? () => load(contractId) : null,
    [contractId],
  );
  const members = data?.members ?? [];

  if (contractId === null) {
    return (
      <PanelRoot>
        <Callout
          status="info"
          title="Open one contract"
          description="Approvals are shown for a single contract record."
          fullWidth
        />
      </PanelRoot>
    );
  }

  const request = async () => {
    setBusy('request');
    try {
      const r = await new RestApiClient().post<{ name: string }>(
        '/s/approvals/request',
        { contractId, ...(approverId ? { approverId } : {}) },
      );
      await enqueueSnackbar({
        message: `${r.name} opened; contract is Pending approval`,
        variant: 'success',
      });
      await refresh();
    } catch (e) {
      await enqueueSnackbar({
        message: 'Could not request approval',
        detailedMessage: routeErrorMessage(e),
        variant: 'error',
      });
    } finally {
      setBusy(null);
    }
  };

  const decide = async (
    row: ApprovalRow,
    decision: 'APPROVED' | 'REJECTED',
  ) => {
    setBusy(`${decision}:${row.id}`);
    try {
      const r = await new RestApiClient().post<{ contractStatus: string }>(
        '/s/approvals/decide',
        { approvalId: row.id, decision, comment: comments[row.id] ?? '' },
      );
      await enqueueSnackbar({
        message: `${row.name} ${decision.toLowerCase()}; contract is now ${r.contractStatus.replace(/_/g, ' ').toLowerCase()}`,
        variant: decision === 'APPROVED' ? 'success' : 'warning',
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

  return (
    <PanelRoot>
      <PanelHeader
        title="Approvals"
        description="Each step is decided by its approver. A rejection sends the contract back to negotiation; the next round starts fresh."
        actions={
          <>
            <RefreshButton
              onClick={() => void refresh()}
              loading={loading}
              disabled={busy !== null}
            />
            <SelectField
              ariaLabel="Approver"
              size="sm"
              width={narrow ? '100%' : 220}
              value={approverId || '__none__'}
              onValueChange={(v) =>
                setApproverId(!v || v === '__none__' ? '' : v)
              }
              items={[
                { value: '__none__', label: 'Approver: unassigned' },
                ...members.map((m) => ({ value: m.id, label: memberName(m) })),
              ]}
            />
            <Button
              size="sm"
              variant="solid"
              color="accent"
              startIcon={<IconCircleCheck size={14} />}
              loading={busy === 'request'}
              disabled={busy !== null}
              onClick={() => void request()}
            >
              Request approval
            </Button>
          </>
        }
      />
      <PanelState
        data={data}
        error={error}
        errorTitle="Could not load approvals"
        isEmpty={(d) => d.rows.length === 0}
        emptyTitle="No approval steps yet"
        emptyDescription="Request one here, or run the Request approval workflow from the contract menu. Legal ops can duplicate that workflow in the builder to add value or type conditions."
      >
        {({ rows }) =>
          rows.map((row) => (
            <Card.Root key={row.id} fullWidth>
              <Card.Content
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: theme.spacing['2'],
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: theme.spacing['2'],
                    flexWrap: 'wrap',
                  }}
                >
                  <Tag color="gray">{`Step ${row.step ?? '?'}`}</Tag>
                  <Text weight="medium">{memberName(row.approver)}</Text>
                  <Tag color={DECISION_COLOR[row.decision ?? ''] ?? 'gray'}>
                    {(row.decision ?? 'PENDING').toLowerCase()}
                  </Tag>
                  <Text size="xs" color="light">
                    {row.documentVersion?.name ?? 'no version'} · requested{' '}
                    {formatDateTime(row.createdAt, locale)}
                    {row.decidedAt
                      ? ` · decided ${formatDateTime(row.decidedAt, locale)}`
                      : ''}
                  </Text>
                </div>
                {row.decision === 'PENDING' ? (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: theme.spacing['2'],
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ flex: 1, minWidth: 160 }}>
                      <Input
                        size="sm"
                        aria-label={`Comment for step ${row.step}`}
                        value={comments[row.id] ?? ''}
                        onChange={(e) =>
                          setComments({ ...comments, [row.id]: e.target.value })
                        }
                        placeholder="Comment (optional)"
                      />
                    </div>
                    <Button
                      size="sm"
                      variant="solid"
                      color="success"
                      startIcon={<IconCheck size={14} />}
                      loading={busy === `APPROVED:${row.id}`}
                      disabled={busy !== null}
                      onClick={() => void decide(row, 'APPROVED')}
                    >
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      color="danger"
                      startIcon={<IconX size={14} />}
                      loading={busy === `REJECTED:${row.id}`}
                      disabled={busy !== null}
                      onClick={() => void decide(row, 'REJECTED')}
                    >
                      Reject
                    </Button>
                  </div>
                ) : row.comment ? (
                  <Text size="xs">{row.comment}</Text>
                ) : null}
              </Card.Content>
            </Card.Root>
          ))
        }
      </PanelState>
    </PanelRoot>
  );
};

export default defineFrontComponent({
  universalIdentifier: CONTRACT_APPROVALS_PANEL_UNIVERSAL_IDENTIFIER,
  name: 'contract-approvals-panel',
  description:
    'Request approval steps on a contract and record decisions; contract status follows the steps',
  component: ContractApprovalsPanel,
  widgetAvailability: {
    pageLayoutType: PageLayoutType.RECORD_PAGE,
    objectUniversalIdentifiers: [CLM_OBJECT.contract],
  },
});
