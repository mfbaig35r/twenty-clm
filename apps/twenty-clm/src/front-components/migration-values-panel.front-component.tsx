import { useState } from 'react';
import { RestApiClient } from 'twenty-client-sdk/rest';
import { defineFrontComponent, PageLayoutType } from 'twenty-sdk/define';
import {
  enqueueSnackbar,
  useSelectedRecordIds,
} from 'twenty-sdk/front-component';
import { Callout } from 'twenty-ui/components/feedback';
import { IconCheck, IconChecks, IconX } from 'twenty-ui/icon';
import { Tag } from 'twenty-ui/primitives/data-display';
import { Button } from 'twenty-ui/primitives/input';
import { Card } from 'twenty-ui/primitives/surfaces';
import { Text } from 'twenty-ui/primitives/typography';
import { useTheme } from 'twenty-ui/theme';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';
import { MIGRATION_VALUES_PANEL_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import { FIELD_LABEL } from 'src/extraction/types';
import { PanelHeader } from 'src/front-components/ui/panel-header';
import { PanelRoot } from 'src/front-components/ui/panel-root';
import { PanelState } from 'src/front-components/ui/panel-state';
import { RefreshButton } from 'src/front-components/ui/refresh-button';
import { useRefresh } from 'src/front-components/ui/use-refresh';
import { type FieldReview } from 'src/types/field-review';
import { routeErrorMessage } from 'src/front-components/utils/route-error-message.util';

type Review = {
  contracts: number;
  fields: (Omit<FieldReview, 'restIds'> & { rest: number })[];
};

const label = (field: string) =>
  (FIELD_LABEL as Record<string, string>)[field] ?? field;
const percent = (n: number | null) =>
  n === null ? '' : `${Math.round(n * 100)}%`;

/**
 * A run's Values tab: what the model read from the run's documents, field by field. A person checks a fixed sample
 * of each field; once enough of it is decided and it was right often enough, the rest of that field (verified in
 * its clause and confident) can be accepted in one go, with the sample's result written to the run's review log.
 */
const MigrationValuesPanel = () => {
  const theme = useTheme();
  const selectedIds = useSelectedRecordIds();
  const runId = selectedIds.length === 1 ? selectedIds[0] : null;
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const { data, error, loading, refresh } = useRefresh(
    runId
      ? () =>
          new RestApiClient().post<Review>('/s/migration/proposals/review', {
            runId,
          })
      : null,
    [runId],
  );

  const fail = (e: unknown) =>
    enqueueSnackbar({
      message: 'That did not go through',
      detailedMessage: routeErrorMessage(e),
      variant: 'error',
    });

  const decide = async (id: string, decision: 'ACCEPT' | 'REJECT') => {
    setBusy(id);
    try {
      await new RestApiClient().post('/s/extractions/decide', {
        proposalId: id,
        decision,
      });
      await refresh();
    } catch (e) {
      await fail(e);
    } finally {
      setBusy(null);
    }
  };

  const acceptRest = async (field: string) => {
    if (!runId) return;
    setBusy(`rest:${field}`);
    setDone(null);
    let accepted = 0;
    try {
      // The route takes a batch per call to stay inside the app's request budget; keep going until none remain.
      for (;;) {
        const r = await new RestApiClient().post<{
          accepted: number;
          remaining: number;
          failed: string[];
        }>('/s/migration/proposals/accept-rest', { runId, field });
        accepted += r.accepted;
        if (r.remaining === 0 || r.accepted === 0) break;
      }
      setDone(
        `${accepted} ${label(field).toLowerCase()} values accepted after the sample check.`,
      );
      await refresh();
    } catch (e) {
      await fail(e);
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
        title="Values read from the documents"
        description="Check a sample of each field. When enough of the sample is decided and nine in ten were right, accept the rest of that field: only values found in their clause, at 90% confidence or more."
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
        errorTitle="Could not load the run's proposals"
        isEmpty={(d) => d.fields.length === 0}
        emptyTitle="No values proposed yet"
        emptyDescription="Read the run with a model configured (clm-migrate read) and the proposed values appear here."
        rows={4}
      >
        {(d) =>
          d.fields.map((f) => {
            const isOpen = open === f.field;
            return (
              <Card.Root key={f.field} fullWidth>
                <Card.Header style={row}>
                  <div
                    style={{
                      flex: 1,
                      minWidth: 0,
                      display: 'flex',
                      flexDirection: 'column',
                    }}
                  >
                    <Text weight="medium">{label(f.field)}</Text>
                    <Text size="xs" color="light">
                      {`${f.pending} waiting · ${f.accepted} accepted · ${f.rejected} rejected${f.autoAccepted ? ` · ${f.autoAccepted} accepted automatically` : ''}`}
                    </Text>
                  </div>
                  {f.sample.length === 0 ? (
                    <Tag color="gray">Nothing to check</Tag>
                  ) : (
                    <>
                      <Tag
                        color={
                          f.audit.allowsRest
                            ? 'green'
                            : f.audit.decided
                              ? 'orange'
                              : 'gray'
                        }
                      >
                        {f.audit.decided
                          ? `Sample: ${f.audit.decided} of ${f.audit.size} checked, ${percent(f.audit.accuracy)} right`
                          : `Sample of ${f.audit.size} not checked`}
                      </Tag>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setOpen(isOpen ? null : f.field)}
                      >
                        {isOpen ? 'Hide sample' : 'Check the sample'}
                      </Button>
                    </>
                  )}
                  {f.rest > 0 && (
                    <Button
                      size="sm"
                      variant="solid"
                      startIcon={<IconChecks size={14} />}
                      disabled={!f.audit.allowsRest || busy !== null}
                      loading={busy === `rest:${f.field}`}
                      onClick={() => void acceptRest(f.field)}
                    >
                      {`Accept the other ${f.rest}`}
                    </Button>
                  )}
                </Card.Header>
                {isOpen &&
                  f.sample.map((p) => (
                    <Card.Content
                      key={p.id}
                      divider
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: theme.spacing['1'],
                      }}
                    >
                      <div style={row}>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <Text truncate>{p.contractName}</Text>
                        </div>
                        {p.verification === 'VERIFIED' && (
                          <Tag color="green">Found in clause</Tag>
                        )}
                        {p.status === 'PROPOSED' ? (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              startIcon={<IconX size={14} />}
                              disabled={busy !== null}
                              loading={busy === p.id}
                              onClick={() => void decide(p.id, 'REJECT')}
                            >
                              Wrong
                            </Button>
                            <Button
                              size="sm"
                              variant="solid"
                              startIcon={<IconCheck size={14} />}
                              disabled={busy !== null}
                              onClick={() => void decide(p.id, 'ACCEPT')}
                            >
                              Right
                            </Button>
                          </>
                        ) : (
                          <Tag
                            color={p.status === 'ACCEPTED' ? 'green' : 'gray'}
                          >
                            {p.status === 'ACCEPTED' ? 'Right' : 'Wrong'}
                          </Tag>
                        )}
                      </div>
                      <Text size="sm">
                        {`${p.currentValue || 'empty'} → ${p.proposedValue}${p.confidence !== null ? ` · ${percent(p.confidence)} confident` : ''}`}
                      </Text>
                      {p.quote && (
                        <Text size="xs" color="light">
                          {`“${p.quote}”`}
                        </Text>
                      )}
                    </Card.Content>
                  ))}
              </Card.Root>
            );
          })
        }
      </PanelState>
    </PanelRoot>
  );
};

export default defineFrontComponent({
  universalIdentifier: MIGRATION_VALUES_PANEL_UNIVERSAL_IDENTIFIER,
  name: 'migration-values-panel',
  description:
    "A migration run's proposed values by field: check a fixed sample, then accept the rest of a field the sample vouches for",
  component: MigrationValuesPanel,
  widgetAvailability: {
    pageLayoutType: PageLayoutType.RECORD_PAGE,
    objectUniversalIdentifiers: [CLM_OBJECT.migrationRun],
  },
});
