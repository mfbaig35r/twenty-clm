import { useState } from 'react';
import { RestApiClient } from 'twenty-client-sdk/rest';
import { defineFrontComponent } from 'twenty-sdk/define';
import {
  AppPath,
  enqueueSnackbar,
  navigate,
  useLocale,
} from 'twenty-sdk/front-component';
import { Callout } from 'twenty-ui/components/feedback';
import { IconArrowMerge, IconCheck, IconTrash, IconX } from 'twenty-ui/icon';
import { Tag } from 'twenty-ui/primitives/data-display';
import { Button } from 'twenty-ui/primitives/input';
import { Card } from 'twenty-ui/primitives/surfaces';
import { Heading, Text } from 'twenty-ui/primitives/typography';
import { useTheme } from 'twenty-ui/theme';

import {
  type Candidates,
  type CandidateRecord,
  type Cluster,
} from 'src/consolidation/find-candidates.util';
import { COUNTERPARTY_CONSOLIDATION_FRONT_COMPONENT_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import { PanelHeader } from 'src/front-components/ui/panel-header';
import { PanelRoot } from 'src/front-components/ui/panel-root';
import { PanelState } from 'src/front-components/ui/panel-state';
import { RefreshButton } from 'src/front-components/ui/refresh-button';
import { useRefresh } from 'src/front-components/ui/use-refresh';
import { formatDate } from 'src/front-components/utils/format-date.util';
import { routeErrorMessage } from 'src/front-components/utils/route-error-message.util';

type MergeResult = {
  contractsRepointed: number;
  peopleMoved: number | 'not permitted';
  trashed: boolean;
  note: string | null;
};
type Pending = {
  key: string;
  kind: 'company' | 'person' | 'company-is-person' | 'placeholder';
  winnerId: string | null;
  loserIds: string[];
  summary: string;
};

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

const loadCandidates = () =>
  new RestApiClient().post<Candidates>('/s/consolidation/candidates', {});

/** One record of a cluster: name, the contracts behind it, what the documents called it. */
const RecordRow = ({
  r,
  kind,
  chosen,
  onChoose,
  locale,
}: {
  r: CandidateRecord;
  kind: 'company' | 'person';
  chosen: boolean;
  onChoose?: () => void;
  locale: string;
}) => {
  const theme = useTheme();
  return (
    <Card.Content
      divider
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: theme.spacing['2'],
        flexWrap: 'wrap',
      }}
    >
      {onChoose && (
        <Button
          size="sm"
          variant={chosen ? 'solid' : 'outline'}
          startIcon={chosen ? <IconCheck size={14} /> : undefined}
          onClick={onChoose}
        >
          {chosen ? 'Keep' : 'Keep this one'}
        </Button>
      )}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          minWidth: 0,
          flex: 1,
          gap: theme.spacing['1'],
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'baseline',
            gap: theme.spacing['1'],
            minWidth: 0,
          }}
        >
          <Button
            size="sm"
            variant="link"
            onClick={() =>
              void navigate(AppPath.RecordShowPage, {
                objectNameSingular: kind,
                objectRecordId: r.id,
              })
            }
          >
            {r.name || '(no name)'}
          </Button>
          {r.domain ? (
            <Text size="xs" color="light" truncate>
              {r.domain}
            </Text>
          ) : null}
        </div>
        <Text size="xs" color="light" truncate>
          {plural(r.contracts.length, 'contract')}
          {r.contracts.length > 0
            ? `: ${r.contracts
                .slice(0, 3)
                .map((c) => c.name)
                .join(
                  '; ',
                )}${r.contracts.length > 3 ? ` and ${r.contracts.length - 3} more` : ''}`
            : ''}
          {` · created ${formatDate(r.createdAt, locale)}`}
        </Text>
        {r.aliases.length > 0 && (
          <Text size="xs" color="light" truncate>
            In the documents: {r.aliases.join(' · ')}
          </Text>
        )}
      </div>
    </Card.Content>
  );
};

/** The confirm row shown under a card once a merge has been asked for. */
const ConfirmRow = ({
  summary,
  busy,
  danger,
  label,
  onCancel,
  onConfirm,
}: {
  summary: string;
  busy: boolean;
  danger?: boolean;
  label: string;
  onCancel: () => void;
  onConfirm: () => void;
}) => {
  const theme = useTheme();
  return (
    <Card.Footer
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: theme.spacing['2'],
        flexWrap: 'wrap',
      }}
    >
      <Text size="sm">{summary}</Text>
      <div style={{ flex: 1 }} />
      <Button
        size="sm"
        variant="ghost"
        startIcon={<IconX size={14} />}
        disabled={busy}
        onClick={onCancel}
      >
        Cancel
      </Button>
      <Button
        size="sm"
        variant="solid"
        color={danger ? 'danger' : 'neutral'}
        startIcon={<IconCheck size={14} />}
        loading={busy}
        onClick={onConfirm}
      >
        {label}
      </Button>
    </Card.Footer>
  );
};

/** Counterparties page: duplicate Companies and People the app can see, merged one confirmed decision at a time. */
const CounterpartyConsolidation = () => {
  const theme = useTheme();
  const locale = useLocale();
  const [winners, setWinners] = useState<Record<string, string>>({});
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  const { data, error, loading, refresh } = useRefresh(loadCandidates, []);

  const winnerOf = (c: Cluster) => winners[c.key] ?? c.suggestedWinnerId;
  const ask = (p: Pending) => {
    setDone(null);
    setPending(p);
  };
  const run = async () => {
    if (!pending) return;
    setBusy(true);
    try {
      const r = await new RestApiClient().post<MergeResult>(
        '/s/consolidation/merge',
        {
          kind: pending.kind,
          winnerId: pending.winnerId ?? undefined,
          loserIds: pending.loserIds,
        },
      );
      setDone(
        `${plural(r.contractsRepointed, 'contract')} repointed${typeof r.peopleMoved === 'number' && r.peopleMoved > 0 ? `, ${plural(r.peopleMoved, 'person')} moved` : ''}${r.trashed ? ', the rest moved to the trash' : ''}.${r.note ? ` ${r.note}` : ''}`,
      );
      setPending(null);
      await refresh();
    } catch (e) {
      await enqueueSnackbar({
        message: 'Could not merge the records',
        detailedMessage: routeErrorMessage(e),
        variant: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const clusterCard = (c: Cluster) => {
    const winner = winnerOf(c);
    const win = c.records.find((r) => r.id === winner);
    const losers = c.records.filter((r) => r.id !== winner);
    const moved = losers.reduce((n, r) => n + r.contracts.length, 0);
    const isPending = pending?.key === c.key;
    return (
      <Card.Root key={c.key} fullWidth>
        <Card.Header
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: theme.spacing['2'],
            flexWrap: 'wrap',
          }}
        >
          <Tag color={c.kind === 'company' ? 'blue' : 'purple'}>
            {c.kind === 'company' ? 'Company' : 'Person'}
          </Tag>
          <Text>
            {plural(c.records.length, 'record')} that read as the same {c.kind}
          </Text>
          <div style={{ flex: 1 }} />
          {!isPending && (
            <Button
              size="sm"
              variant="outline"
              startIcon={<IconArrowMerge size={14} />}
              disabled={busy || pending !== null}
              onClick={() =>
                ask({
                  key: c.key,
                  kind: c.kind,
                  winnerId: winner,
                  loserIds: losers.map((r) => r.id),
                  summary: `Merge ${plural(losers.length, 'record')} into "${win?.name ?? ''}". ${plural(moved, 'contract')} will point at it instead; the ${losers.length === 1 ? 'other record goes' : 'other records go'} to the trash, where ${losers.length === 1 ? 'it' : 'they'} can be restored.`,
                })
              }
            >
              Merge into "{win?.name ?? ''}"
            </Button>
          )}
        </Card.Header>
        {c.records.map((r) => (
          <RecordRow
            key={r.id}
            r={r}
            kind={c.kind}
            chosen={r.id === winner}
            onChoose={() => {
              setWinners({ ...winners, [c.key]: r.id });
              if (pending?.key === c.key) setPending(null);
            }}
            locale={locale}
          />
        ))}
        {isPending && (
          <ConfirmRow
            summary={pending.summary}
            busy={busy}
            label="Confirm merge"
            onCancel={() => setPending(null)}
            onConfirm={() => void run()}
          />
        )}
      </Card.Root>
    );
  };

  return (
    <PanelRoot variant="page">
      <PanelHeader
        title="Counterparties"
        description="Records that read as the same counterparty, with the contracts and document names behind each. Nothing is merged until you confirm it; merged records go to the trash and can be restored."
        actions={
          <RefreshButton
            onClick={() => void refresh()}
            loading={loading}
            disabled={busy}
          />
        }
      />
      {done && (
        <Callout status="success" title="Done" description={done} fullWidth />
      )}
      <PanelState
        data={data}
        error={error}
        errorTitle="Could not compare counterparties"
        isEmpty={(d) =>
          d.companies.length +
            d.people.length +
            d.companiesThatArePeople.length +
            d.placeholders.length ===
          0
        }
        emptyTitle="No duplicates found"
        emptyDescription={
          data
            ? `Checked ${data.counts.companies} companies and ${data.counts.people} people against ${data.counts.contracts} contracts.`
            : undefined
        }
        rows={4}
      >
        {(d) => (
          <>
            {d.companies.length > 0 && (
              <>
                <Heading level={2} size="md">
                  Companies
                </Heading>
                {d.companies.map(clusterCard)}
              </>
            )}
            {d.people.length > 0 && (
              <>
                <Heading level={2} size="md">
                  People
                </Heading>
                {d.people.map(clusterCard)}
              </>
            )}

            {d.companiesThatArePeople.length > 0 && (
              <>
                <Heading level={2} size="md">
                  Companies that are people
                </Heading>
                <Text size="sm" color="light">
                  An early sweep created these as Companies. Each matches a
                  Person record; its contracts can point at the person as
                  counterparty contact instead.
                </Text>
                {d.companiesThatArePeople.map(({ company, person }) => {
                  const key = `cip:${company.id}`;
                  const isPending = pending?.key === key;
                  return (
                    <Card.Root key={key} fullWidth>
                      <Card.Header
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: theme.spacing['2'],
                          flexWrap: 'wrap',
                        }}
                      >
                        <Tag color="orange">Company is a person</Tag>
                        <div style={{ flex: 1 }} />
                        {!isPending && (
                          <Button
                            size="sm"
                            variant="outline"
                            startIcon={<IconArrowMerge size={14} />}
                            disabled={busy || pending !== null}
                            onClick={() =>
                              ask({
                                key,
                                kind: 'company-is-person',
                                winnerId: person.id,
                                loserIds: [company.id],
                                summary: `${plural(company.contracts.length, 'contract')} will point at ${person.name} as counterparty contact with no company; the Company record goes to the trash.`,
                              })
                            }
                          >
                            Use the person
                          </Button>
                        )}
                      </Card.Header>
                      <RecordRow
                        r={company}
                        kind="company"
                        chosen={false}
                        locale={locale}
                      />
                      <RecordRow
                        r={person}
                        kind="person"
                        chosen
                        locale={locale}
                      />
                      {isPending && (
                        <ConfirmRow
                          summary={pending.summary}
                          busy={busy}
                          label="Confirm"
                          onCancel={() => setPending(null)}
                          onConfirm={() => void run()}
                        />
                      )}
                    </Card.Root>
                  );
                })}
              </>
            )}

            {d.placeholders.length > 0 && (
              <>
                <Heading level={2} size="md">
                  Not counterparties
                </Heading>
                <Text size="sm" color="light">
                  Company records whose name is a role, a phrase or a bare
                  abbreviation. Removing one clears it from its contracts and
                  moves it to the trash.
                </Text>
                <Card.Root fullWidth>
                  {d.placeholders.map(({ record, reason }) => {
                    const key = `ph:${record.id}`;
                    const isPending = pending?.key === key;
                    return (
                      <Card.Content
                        key={key}
                        divider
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
                          <div
                            style={{
                              display: 'flex',
                              flexDirection: 'column',
                              minWidth: 0,
                              flex: 1,
                              gap: theme.spacing['1'],
                            }}
                          >
                            <Text truncate>{record.name}</Text>
                            <Text size="xs" color="light" truncate>
                              {reason} ·{' '}
                              {plural(record.contracts.length, 'contract')}
                              {record.contracts.length
                                ? `: ${record.contracts
                                    .slice(0, 3)
                                    .map((c) => c.name)
                                    .join('; ')}`
                                : ''}
                            </Text>
                          </div>
                          {!isPending && (
                            <Button
                              size="sm"
                              variant="outline"
                              color="danger"
                              startIcon={<IconTrash size={14} />}
                              disabled={busy || pending !== null}
                              onClick={() =>
                                ask({
                                  key,
                                  kind: 'placeholder',
                                  winnerId: null,
                                  loserIds: [record.id],
                                  summary: `Clear the counterparty on ${plural(record.contracts.length, 'contract')} and move "${record.name}" to the trash.`,
                                })
                              }
                            >
                              Remove
                            </Button>
                          )}
                        </div>
                        {isPending && (
                          <ConfirmRow
                            summary={pending.summary}
                            busy={busy}
                            danger
                            label="Confirm"
                            onCancel={() => setPending(null)}
                            onConfirm={() => void run()}
                          />
                        )}
                      </Card.Content>
                    );
                  })}
                </Card.Root>
              </>
            )}
          </>
        )}
      </PanelState>
    </PanelRoot>
  );
};

export default defineFrontComponent({
  universalIdentifier:
    COUNTERPARTY_CONSOLIDATION_FRONT_COMPONENT_UNIVERSAL_IDENTIFIER,
  name: 'counterparty-consolidation',
  description:
    'Duplicate Companies and People among contract counterparties, merged one confirmed decision at a time',
  component: CounterpartyConsolidation,
});
