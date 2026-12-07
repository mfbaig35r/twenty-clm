import { useCallback, useEffect, useState } from 'react';
import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineFrontComponent, PageLayoutType } from 'twenty-sdk/define';
import { useLocale, useRecordId } from 'twenty-sdk/front-component';
import { Callout } from 'twenty-ui/components/feedback';
import { IconRefresh } from 'twenty-ui/icon';
import { Tag } from 'twenty-ui/primitives/data-display';
import { Button } from 'twenty-ui/primitives/input';
import { Card } from 'twenty-ui/primitives/surfaces';
import { Text } from 'twenty-ui/primitives/typography';
import { useTheme } from 'twenty-ui/theme';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';
import { PanelHeader } from 'src/front-components/ui/panel-header';
import { PAGE, PAGE_INFO, pageAll } from 'src/utils/page-all.util';

type EventRow = {
  id: string;
  name: string;
  eventType: string | null;
  occurredAt: string | null;
  actor: string;
  detail: string;
  sequence: number | null;
  hash: string;
  documentVersion: { name: string } | null;
};

type TagColor =
  | 'blue'
  | 'sky'
  | 'turquoise'
  | 'purple'
  | 'yellow'
  | 'orange'
  | 'pink'
  | 'red'
  | 'green'
  | 'gray';
const TYPE: Record<string, { label: string; color: TagColor }> = {
  VERSION_CREATED: { label: 'Version', color: 'blue' },
  VERSION_DOWNLOADED: { label: 'Download', color: 'sky' },
  VERSION_VERIFIED: { label: 'Verified', color: 'turquoise' },
  EDITOR_OPENED: { label: 'Editor', color: 'purple' },
  DRAFT_GENERATED: { label: 'Draft', color: 'purple' },
  TEMPLATE_ATTACHED: { label: 'Template', color: 'purple' },
  STATUS_CHANGED: { label: 'Status', color: 'yellow' },
  INTAKE_ROUTED: { label: 'Routed', color: 'orange' },
  APPROVAL_REQUESTED: { label: 'Approval', color: 'pink' },
  APPROVAL_DECIDED: { label: 'Decision', color: 'red' },
  RENEWAL_DECIDED: { label: 'Renewal', color: 'green' },
  OBLIGATION_UPDATED: { label: 'Obligation', color: 'green' },
  EXPORT_CREATED: { label: 'Counterparty copy', color: 'gray' },
  LOG_EXPORTED: { label: 'Log export', color: 'gray' },
  EXTRACTION_PROPOSED: { label: 'Proposed', color: 'purple' },
  EXTRACTION_DECIDED: { label: 'Field written', color: 'purple' },
  REQUEST_RECEIVED: { label: 'Request', color: 'orange' },
  MODEL_CALL: { label: 'Model call', color: 'purple' },
  COUNTERPARTY_MERGED: { label: 'Merged', color: 'turquoise' },
};

/** Facts worth a glance, from the event's JSON detail. Hashes, ids and the actor id stay in the record page. */
const summarise = (detail: string): string => {
  try {
    const parsed = JSON.parse(detail) as Record<string, unknown>;
    return Object.entries(parsed)
      .filter(
        ([k, v]) =>
          !/id$|sha256|hash|removedParts|placeholders/i.test(k) &&
          v !== null &&
          v !== '' &&
          typeof v !== 'object',
      )
      .slice(0, 5)
      .map(
        ([k, v]) =>
          `${k.replace(/([A-Z])/g, ' $1').toLowerCase()}: ${String(v)}`,
      )
      .join(' · ');
  } catch {
    return '';
  }
};

const load = async (contractId: string): Promise<EventRow[]> => {
  const documentEvents = {
    edges: await pageAll((after) =>
      new CoreApiClient()
        .query({
          documentEvents: {
            __args: {
              filter: { contractId: { eq: contractId } },
              orderBy: [{ sequence: 'DescNullsLast' }],
              first: PAGE,
              after,
            },
            edges: {
              node: {
                id: true,
                name: true,
                eventType: true,
                occurredAt: true,
                actor: true,
                detail: true,
                sequence: true,
                hash: true,
                documentVersion: { name: true },
              },
            },
            pageInfo: PAGE_INFO,
          },
        })
        .then((r) => r.documentEvents),
    ),
  };
  return (documentEvents?.edges ?? []).map((e) => e.node as EventRow);
};

/** History tab: this contract's slice of the append-only audit log, newest first. */
const ContractHistoryPanel = () => {
  const theme = useTheme();
  const locale = useLocale();
  const contractId = useRecordId();
  const [rows, setRows] = useState<EventRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!contractId) return;
    try {
      setRows(await load(contractId));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [contractId]);
  useEffect(() => {
    void refresh();
  }, [refresh]);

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
        title="History"
        description="Every recorded action on this contract's documents, newest first. Each entry is hash-chained to the one before it and exported daily to write-once storage."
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
          title="Could not load the history"
          description={error}
          fullWidth
        />
      )}
      {rows !== null && rows.length === 0 && (
        <Callout
          status="info"
          title="Nothing recorded yet"
          description="Uploads, downloads, drafts, approvals, renewals and status changes will appear here as they happen."
          fullWidth
        />
      )}
      {rows !== null && rows.length > 0 && (
        <Card.Root fullWidth>
          {rows.map((row) => {
            const type = TYPE[row.eventType ?? ''] ?? {
              label: row.eventType ?? 'Event',
              color: 'gray' as TagColor,
            };
            const summary = summarise(row.detail);
            return (
              <Card.Content
                key={row.id}
                divider
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: theme.spacing['2'],
                  flexWrap: 'wrap',
                }}
              >
                <Tag color={type.color}>{type.label}</Tag>
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    minWidth: 0,
                    flex: 1,
                    gap: 2,
                  }}
                >
                  <Text truncate>{row.name}</Text>
                  <Text size="xs" color="light" truncate>
                    {row.actor} ·{' '}
                    {row.occurredAt
                      ? new Date(row.occurredAt).toLocaleString(locale)
                      : ''}
                    {row.documentVersion?.name
                      ? ` · ${row.documentVersion.name}`
                      : ''}
                    {summary ? ` · ${summary}` : ''}
                  </Text>
                </div>
                <Text size="xs" color="light">
                  #{row.sequence ?? '?'} · {row.hash.slice(0, 10)}
                </Text>
              </Card.Content>
            );
          })}
        </Card.Root>
      )}
    </div>
  );
};

export default defineFrontComponent({
  universalIdentifier: '906784f1-ce1a-4a40-93c7-ecbe241126a7',
  name: 'contract-history-panel',
  description: "This contract's audit events, newest first",
  component: ContractHistoryPanel,
  widgetAvailability: {
    pageLayoutType: PageLayoutType.RECORD_PAGE,
    objectUniversalIdentifiers: [CLM_OBJECT.contract],
  },
});
