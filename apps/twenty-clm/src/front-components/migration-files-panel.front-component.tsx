import { useState } from 'react';
import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineFrontComponent, PageLayoutType } from 'twenty-sdk/define';
import {
  AppPath,
  navigate,
  useSelectedRecordIds,
} from 'twenty-sdk/front-component';
import { Tag } from 'twenty-ui/primitives/data-display';
import { Button } from 'twenty-ui/primitives/input';
import { Card } from 'twenty-ui/primitives/surfaces';
import { Text } from 'twenty-ui/primitives/typography';
import { useTheme } from 'twenty-ui/theme';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';
import { MIGRATION_FILES_PANEL_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import { PanelHeader } from 'src/front-components/ui/panel-header';
import { PanelRoot } from 'src/front-components/ui/panel-root';
import { PanelState } from 'src/front-components/ui/panel-state';
import { RefreshButton } from 'src/front-components/ui/refresh-button';
import { useRefresh } from 'src/front-components/ui/use-refresh';

type Item = {
  id: string;
  name: string;
  outcome: string | null;
  reason: string | null;
  reading: string | null;
  readStatus: string | null;
  readNote: string | null;
  contractId: string | null;
};

type Filter = 'all' | 'attention' | 'created' | 'duplicates' | 'skipped';

const FILTERS: { key: Filter; label: string; keep: (i: Item) => boolean }[] = [
  {
    key: 'attention',
    label: 'Needs attention',
    keep: (i) =>
      i.outcome === 'FAILED' ||
      i.readStatus === 'FAILED' ||
      i.readStatus === 'NEEDS_OCR',
  },
  { key: 'created', label: 'Created', keep: (i) => i.outcome === 'CREATED' },
  {
    key: 'duplicates',
    label: 'Duplicates',
    keep: (i) => i.outcome === 'DUPLICATE',
  },
  { key: 'skipped', label: 'Skipped', keep: (i) => i.outcome === 'SKIPPED' },
  { key: 'all', label: 'All', keep: () => true },
];

const OUTCOME: Record<
  string,
  { label: string; color: 'green' | 'sky' | 'gray' | 'red' }
> = {
  CREATED: { label: 'Created', color: 'green' },
  DUPLICATE: { label: 'Duplicate', color: 'sky' },
  SKIPPED: { label: 'Skipped', color: 'gray' },
  FAILED: { label: 'Failed', color: 'red' },
};
const READ: Record<
  string,
  { label: string; color: 'green' | 'sky' | 'gray' | 'red' | 'orange' }
> = {
  PENDING: { label: 'Waiting to be read', color: 'gray' },
  READ: { label: 'Read', color: 'green' },
  CLAUSES_ONLY: { label: 'Clauses only', color: 'sky' },
  NEEDS_OCR: { label: 'Needs OCR', color: 'orange' },
  FAILED: { label: 'Reading failed', color: 'red' },
};

const loadItems = async (runId: string): Promise<Item[]> => {
  const client = new CoreApiClient();
  const items: Item[] = [];
  let after: string | undefined;
  for (;;) {
    const { migrationItems } = await client.query({
      migrationItems: {
        __args: {
          filter: { migrationRunId: { eq: runId } },
          orderBy: [{ name: 'AscNullsLast' }],
          first: 200,
          ...(after ? { after } : {}),
        },
        edges: {
          node: {
            id: true,
            name: true,
            outcome: true,
            reason: true,
            reading: true,
            readStatus: true,
            readNote: true,
            contractId: true,
          },
        },
        pageInfo: { hasNextPage: true, endCursor: true },
      },
    });
    for (const { node } of migrationItems?.edges ?? [])
      items.push({
        id: node.id,
        name: node.name ?? '',
        outcome: node.outcome ?? null,
        reason: node.reason ?? null,
        reading: node.reading ?? null,
        readStatus: node.readStatus ?? null,
        readNote: node.readNote ?? null,
        contractId: node.contractId ?? null,
      });
    if (!migrationItems?.pageInfo?.hasNextPage) break;
    after = migrationItems.pageInfo.endCursor ?? undefined;
  }
  return items;
};

/** A run's Files tab: every file the run found, what became of it, and how its reading went. */
const MigrationFilesPanel = () => {
  const theme = useTheme();
  const selectedIds = useSelectedRecordIds();
  const runId = selectedIds.length === 1 ? selectedIds[0] : null;
  const [filter, setFilter] = useState<Filter>('attention');
  const { data, error, loading, refresh } = useRefresh(
    runId ? () => loadItems(runId) : null,
    [runId],
  );

  return (
    <PanelRoot>
      <PanelHeader
        title="Files"
        description="Every file the run found, with its outcome and, for a created file, how reading it went."
        actions={
          <RefreshButton onClick={() => void refresh()} loading={loading} />
        }
      />
      <div
        style={{ display: 'flex', gap: theme.spacing['1'], flexWrap: 'wrap' }}
      >
        {FILTERS.map((f) => (
          <Button
            key={f.key}
            size="sm"
            variant={filter === f.key ? 'solid' : 'outline'}
            onClick={() => setFilter(f.key)}
          >
            {`${f.label}${data ? ` · ${data.filter(f.keep).length}` : ''}`}
          </Button>
        ))}
      </div>
      <PanelState
        data={data}
        error={error}
        errorTitle="Could not load the run's files"
        isEmpty={(d) =>
          d.filter((FILTERS.find((f) => f.key === filter) ?? FILTERS[4]).keep)
            .length === 0
        }
        emptyTitle={
          filter === 'attention' ? 'Nothing needs attention' : 'No files here'
        }
        emptyDescription={
          filter === 'attention'
            ? 'No file failed, and none waits for OCR or a second reading.'
            : undefined
        }
        rows={6}
      >
        {(d) => (
          <Card.Root fullWidth>
            {d
              .filter(
                (FILTERS.find((f) => f.key === filter) ?? FILTERS[4]).keep,
              )
              .map((item, index, shown) => (
                <Card.Content
                  key={item.id}
                  divider={index < shown.length - 1}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: theme.spacing['1'],
                    minWidth: 0,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: theme.spacing['2'],
                      flexWrap: 'wrap',
                      minWidth: 0,
                    }}
                  >
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <Text truncate>{item.name}</Text>
                    </div>
                    {item.outcome && OUTCOME[item.outcome] && (
                      <Tag color={OUTCOME[item.outcome].color}>
                        {OUTCOME[item.outcome].label}
                      </Tag>
                    )}
                    {item.outcome === 'CREATED' &&
                      READ[item.readStatus ?? 'PENDING'] && (
                        <Tag color={READ[item.readStatus ?? 'PENDING'].color}>
                          {READ[item.readStatus ?? 'PENDING'].label}
                        </Tag>
                      )}
                    {item.contractId && (
                      <Button
                        size="sm"
                        variant="link"
                        onClick={() =>
                          void navigate(AppPath.RecordShowPage, {
                            objectNameSingular: 'contract',
                            objectRecordId: item.contractId as string,
                          })
                        }
                      >
                        Open contract
                      </Button>
                    )}
                  </div>
                  {(item.reason || item.readNote) && (
                    <Text size="xs" color="light">
                      {[item.reason, item.readNote].filter(Boolean).join(' · ')}
                    </Text>
                  )}
                </Card.Content>
              ))}
          </Card.Root>
        )}
      </PanelState>
    </PanelRoot>
  );
};

export default defineFrontComponent({
  universalIdentifier: MIGRATION_FILES_PANEL_UNIVERSAL_IDENTIFIER,
  name: 'migration-files-panel',
  description:
    "A migration run's files: outcome, reason and reading state of each, filtered to what needs attention",
  component: MigrationFilesPanel,
  widgetAvailability: {
    pageLayoutType: PageLayoutType.RECORD_PAGE,
    objectUniversalIdentifiers: [CLM_OBJECT.migrationRun],
  },
});
