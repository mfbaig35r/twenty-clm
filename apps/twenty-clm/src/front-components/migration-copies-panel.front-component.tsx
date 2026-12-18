import { useState } from 'react';
import { RestApiClient } from 'twenty-client-sdk/rest';
import { defineFrontComponent, PageLayoutType } from 'twenty-sdk/define';
import {
  enqueueSnackbar,
  useSelectedRecordIds,
} from 'twenty-sdk/front-component';
import { Callout } from 'twenty-ui/components/feedback';
import { IconArrowMerge, IconCheck, IconLink, IconX } from 'twenty-ui/icon';
import { Tag } from 'twenty-ui/primitives/data-display';
import { Button } from 'twenty-ui/primitives/input';
import { Card } from 'twenty-ui/primitives/surfaces';
import { Heading, Text } from 'twenty-ui/primitives/typography';
import { useTheme } from 'twenty-ui/theme';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';
import { MIGRATION_COPIES_PANEL_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import { PanelHeader } from 'src/front-components/ui/panel-header';
import { PanelRoot } from 'src/front-components/ui/panel-root';
import { PanelState } from 'src/front-components/ui/panel-state';
import { RefreshButton } from 'src/front-components/ui/refresh-button';
import { useRefresh } from 'src/front-components/ui/use-refresh';
import { routeErrorMessage } from 'src/front-components/utils/route-error-message.util';

type Merge = {
  contracts: {
    contractId: string;
    documentVersionId: string | null;
    file: string;
    signals: string[];
  }[];
  similarity: number;
  keepContractId: string | null;
  executedVersionId: string | null;
};
type Link = {
  childId: string;
  parentId: string | null;
  reference: { title: string; date: string | null };
  match: string;
  candidates: string[];
  childFile: string;
  parentFile: string | null;
  candidateFiles: string[];
};
type Candidates = { files: number; merges: Merge[]; links: Link[] };

const base = (path: string) => path.split('/').pop() ?? path;

/** A run's Copies tab: files that are copies of one document, and amendments to link under their agreement. */
const MigrationCopiesPanel = () => {
  const theme = useTheme();
  const selectedIds = useSelectedRecordIds();
  const runId = selectedIds.length === 1 ? selectedIds[0] : null;
  const [keep, setKeep] = useState<Record<string, string>>({});
  const [parent, setParent] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const { data, error, loading, refresh } = useRefresh(
    runId
      ? () =>
          new RestApiClient().post<Candidates>(
            '/s/migration/groups/candidates',
            {
              runId,
            },
          )
      : null,
    [runId],
  );

  const act = async (
    key: string,
    path: string,
    body: unknown,
    message: string,
  ) => {
    setBusy(key);
    setDone(null);
    try {
      await new RestApiClient().post(path, body);
      setDone(message);
      await refresh();
    } catch (e) {
      await enqueueSnackbar({
        message: 'That did not go through',
        detailedMessage: routeErrorMessage(e),
        variant: 'error',
      });
    } finally {
      setBusy(null);
    }
  };

  const row = {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing['2'],
    flexWrap: 'wrap' as const,
    minWidth: 0,
  };

  return (
    <PanelRoot>
      <PanelHeader
        title="Copies and agreements"
        description="Files that are copies of one document, to keep as one contract with its drafts as earlier versions, and amendments or statements of work to file under the agreement they name. Nothing changes until you confirm."
        actions={
          <RefreshButton
            onClick={() => void refresh()}
            loading={loading}
            disabled={busy !== null}
          />
        }
      />
      {done && (
        <Callout status="success" title="Done" description={done} fullWidth />
      )}
      <PanelState
        data={data}
        error={error}
        errorTitle="Could not compare the run's files"
        isEmpty={(d) => d.merges.length + d.links.length === 0}
        emptyTitle="Nothing to decide"
        emptyDescription={
          data
            ? `No copies and no amendments found among ${data.files} files.`
            : undefined
        }
        rows={4}
      >
        {(d) => (
          <>
            {d.merges.length > 0 && (
              <Heading level={2} size="md">
                Copies of one document
              </Heading>
            )}
            {d.merges.map((m) => {
              const key = m.contracts
                .map((c) => c.contractId)
                .sort()
                .join('|');
              const chosen = keep[key] ?? m.keepContractId;
              const kept = m.contracts.find((c) => c.contractId === chosen);
              return (
                <Card.Root key={key} fullWidth>
                  <Card.Header style={row}>
                    <Tag color="purple">{`${Math.round(m.similarity * 100)}% the same text`}</Tag>
                    <Text size="sm" color="light">
                      {m.keepContractId
                        ? 'One copy reads as signed'
                        : 'No copy reads as signed: pick the one to keep'}
                    </Text>
                  </Card.Header>
                  {m.contracts.map((c) => (
                    <Card.Content key={c.contractId} divider style={row}>
                      <Button
                        size="sm"
                        variant={c.contractId === chosen ? 'solid' : 'outline'}
                        startIcon={
                          c.contractId === chosen ? (
                            <IconCheck size={14} />
                          ) : undefined
                        }
                        onClick={() =>
                          setKeep({ ...keep, [key]: c.contractId })
                        }
                      >
                        {c.contractId === chosen ? 'Keep' : 'Keep this one'}
                      </Button>
                      <div
                        style={{
                          flex: 1,
                          minWidth: 0,
                          display: 'flex',
                          flexDirection: 'column',
                        }}
                      >
                        <Text truncate>{base(c.file)}</Text>
                        <Text size="xs" color="light" truncate>
                          {c.signals.length
                            ? c.signals.join(' · ')
                            : 'no signs either way'}
                        </Text>
                      </div>
                    </Card.Content>
                  ))}
                  <Card.Footer style={row}>
                    <Text size="sm" color="light">
                      {kept
                        ? `One contract from ${m.contracts.length} copies; ${base(kept.file)} becomes the latest version${chosen === m.keepContractId ? ', marked Signed' : ''}. The other contracts go to the trash.`
                        : 'Pick the copy to keep.'}
                    </Text>
                    <div style={{ flex: 1 }} />
                    <Button
                      size="sm"
                      variant="solid"
                      startIcon={<IconArrowMerge size={14} />}
                      disabled={!kept || busy !== null}
                      loading={busy === key}
                      onClick={() =>
                        void act(
                          key,
                          '/s/migration/groups/merge',
                          {
                            keepContractId: chosen,
                            mergeContractIds: m.contracts
                              .map((c) => c.contractId)
                              .filter((id) => id !== chosen),
                            executedVersionId:
                              chosen === m.keepContractId
                                ? m.executedVersionId
                                : null,
                          },
                          `${m.contracts.length} copies are now one contract.`,
                        )
                      }
                    >
                      Merge
                    </Button>
                  </Card.Footer>
                </Card.Root>
              );
            })}
            {d.links.length > 0 && (
              <Heading level={2} size="md">
                Amendments and statements of work
              </Heading>
            )}
            {d.links.map((l) => {
              const chosen = parent[l.childId] ?? l.parentId;
              const named = `${l.reference.title}${l.reference.date ? ` dated ${l.reference.date}` : ''}`;
              return (
                <Card.Root key={l.childId} fullWidth>
                  <Card.Header style={row}>
                    <Tag color={l.parentId ? 'green' : 'orange'}>
                      {l.parentId
                        ? 'Title and date match'
                        : l.match === 'not found'
                          ? 'Agreement not found'
                          : 'Pick the agreement'}
                    </Tag>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <Text truncate>{base(l.childFile)}</Text>
                    </div>
                  </Card.Header>
                  <Card.Content
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: theme.spacing['2'],
                    }}
                  >
                    <Text size="sm" color="light">{`Names the ${named}.`}</Text>
                    {l.candidates.map((id, i) => (
                      <div key={id} style={row}>
                        <Button
                          size="sm"
                          variant={id === chosen ? 'solid' : 'outline'}
                          startIcon={
                            id === chosen ? <IconCheck size={14} /> : undefined
                          }
                          onClick={() =>
                            setParent({ ...parent, [l.childId]: id })
                          }
                        >
                          {id === chosen ? 'Under this one' : 'File under this'}
                        </Button>
                        <Text truncate>{base(l.candidateFiles[i] ?? id)}</Text>
                      </div>
                    ))}
                  </Card.Content>
                  {l.candidates.length > 0 && (
                    <Card.Footer style={row}>
                      <div style={{ flex: 1 }} />
                      <Button
                        size="sm"
                        variant="ghost"
                        startIcon={<IconX size={14} />}
                        disabled={busy !== null || !chosen}
                        onClick={() =>
                          setParent({ ...parent, [l.childId]: '' })
                        }
                      >
                        Clear
                      </Button>
                      <Button
                        size="sm"
                        variant="solid"
                        startIcon={<IconLink size={14} />}
                        disabled={!chosen || busy !== null}
                        loading={busy === l.childId}
                        onClick={() =>
                          void act(
                            l.childId,
                            '/s/migration/groups/link',
                            {
                              childContractId: l.childId,
                              parentContractId: chosen,
                            },
                            `${base(l.childFile)} is filed under its agreement.`,
                          )
                        }
                      >
                        Link
                      </Button>
                    </Card.Footer>
                  )}
                </Card.Root>
              );
            })}
          </>
        )}
      </PanelState>
    </PanelRoot>
  );
};

export default defineFrontComponent({
  universalIdentifier: MIGRATION_COPIES_PANEL_UNIVERSAL_IDENTIFIER,
  name: 'migration-copies-panel',
  description:
    "A migration run's copies of one document to merge, and amendments to link under their agreement, each confirmed by a person",
  component: MigrationCopiesPanel,
  widgetAvailability: {
    pageLayoutType: PageLayoutType.RECORD_PAGE,
    objectUniversalIdentifiers: [CLM_OBJECT.migrationRun],
  },
});
