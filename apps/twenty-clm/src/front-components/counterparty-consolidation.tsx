import { useCallback, useEffect, useState } from 'react';
import { RestApiClient } from 'twenty-client-sdk/rest';
import { defineFrontComponent } from 'twenty-sdk/define';
import { AppPath, navigate, useLocale } from 'twenty-sdk/front-component';
import { Callout } from 'twenty-ui/components/feedback';
import {
  IconArrowMerge,
  IconCheck,
  IconRefresh,
  IconTrash,
  IconX,
} from 'twenty-ui/icon';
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
import { PanelHeader } from 'src/front-components/ui/panel-header';

export const COUNTERPARTY_CONSOLIDATION_FRONT_COMPONENT_UNIVERSAL_IDENTIFIER =
  '43727601-515c-4e10-945a-67a71bbc25d1';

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
          gap: 2,
        }}
      >
        <Text truncate>
          <span
            style={{ cursor: 'pointer', textDecoration: 'underline' }}
            onClick={() =>
              void navigate(AppPath.RecordShowPage, {
                objectNameSingular: kind,
                objectRecordId: r.id,
              })
            }
          >
            {r.name || '(no name)'}
          </span>
          {r.domain ? (
            <Text size="xs" color="light">{` · ${r.domain}`}</Text>
          ) : null}
        </Text>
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
          {` · created ${new Date(r.createdAt).toLocaleDateString(locale)}`}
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

/** Counterparties page: duplicate Companies and People the app can see, merged one confirmed decision at a time. */
const CounterpartyConsolidation = () => {
  const theme = useTheme();
  const locale = useLocale();
  const [data, setData] = useState<Candidates | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [winners, setWinners] = useState<Record<string, string>>({});
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setData(
        await new RestApiClient().post<Candidates>(
          '/s/consolidation/candidates',
          {},
        ),
      );
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);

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
      setError((e as Error).message);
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
          <Card.Footer
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: theme.spacing['2'],
              flexWrap: 'wrap',
            }}
          >
            <Text size="sm">{pending.summary}</Text>
            <div style={{ flex: 1 }} />
            <Button
              size="sm"
              variant="ghost"
              startIcon={<IconX size={14} />}
              disabled={busy}
              onClick={() => setPending(null)}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              variant="solid"
              startIcon={<IconCheck size={14} />}
              loading={busy}
              onClick={() => void run()}
            >
              Confirm merge
            </Button>
          </Card.Footer>
        )}
      </Card.Root>
    );
  };

  const total = data
    ? data.companies.length +
      data.people.length +
      data.companiesThatArePeople.length +
      data.placeholders.length
    : 0;

  return (
    <div
      style={{
        maxWidth: 1080,
        margin: '0 auto',
        padding: theme.spacing['4'],
        display: 'flex',
        flexDirection: 'column',
        gap: theme.spacing['4'],
      }}
    >
      <PanelHeader
        title="Counterparties"
        description="Records that read as the same counterparty, with the contracts and document names behind each. Nothing is merged until you confirm it; merged records go to the trash and can be restored."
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
          title="Something went wrong"
          description={error}
          fullWidth
        />
      )}
      {done && (
        <Callout status="success" title="Done" description={done} fullWidth />
      )}
      {data && total === 0 && (
        <Callout
          status="success"
          title="No duplicates found"
          description={`Checked ${data.counts.companies} companies and ${data.counts.people} people against ${data.counts.contracts} contracts.`}
          fullWidth
        />
      )}
      {!data && !error && <Text color="light">Comparing names…</Text>}

      {data && data.companies.length > 0 && (
        <>
          <Heading level={2} size="md">
            Companies
          </Heading>
          {data.companies.map(clusterCard)}
        </>
      )}
      {data && data.people.length > 0 && (
        <>
          <Heading level={2} size="md">
            People
          </Heading>
          {data.people.map(clusterCard)}
        </>
      )}

      {data && data.companiesThatArePeople.length > 0 && (
        <>
          <Heading level={2} size="md">
            Companies that are people
          </Heading>
          <Text size="sm" color="light">
            An early sweep created these as Companies. Each matches a Person
            record; its contracts can point at the person as counterparty
            contact instead.
          </Text>
          {data.companiesThatArePeople.map(({ company, person }) => {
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
                <RecordRow r={person} kind="person" chosen locale={locale} />
                {isPending && (
                  <Card.Footer
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: theme.spacing['2'],
                      flexWrap: 'wrap',
                    }}
                  >
                    <Text size="sm">{pending.summary}</Text>
                    <div style={{ flex: 1 }} />
                    <Button
                      size="sm"
                      variant="ghost"
                      startIcon={<IconX size={14} />}
                      disabled={busy}
                      onClick={() => setPending(null)}
                    >
                      Cancel
                    </Button>
                    <Button
                      size="sm"
                      variant="solid"
                      startIcon={<IconCheck size={14} />}
                      loading={busy}
                      onClick={() => void run()}
                    >
                      Confirm
                    </Button>
                  </Card.Footer>
                )}
              </Card.Root>
            );
          })}
        </>
      )}

      {data && data.placeholders.length > 0 && (
        <>
          <Heading level={2} size="md">
            Not counterparties
          </Heading>
          <Text size="sm" color="light">
            Company records whose name is a role, a phrase or a bare
            abbreviation. Removing one clears it from its contracts and moves it
            to the trash.
          </Text>
          <Card.Root fullWidth>
            {data.placeholders.map(({ record, reason }) => {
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
                        gap: 2,
                      }}
                    >
                      <Text truncate>{record.name}</Text>
                      <Text size="xs" color="light" truncate>
                        {reason} · {plural(record.contracts.length, 'contract')}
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
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: theme.spacing['2'],
                        flexWrap: 'wrap',
                      }}
                    >
                      <Text size="sm">{pending.summary}</Text>
                      <div style={{ flex: 1 }} />
                      <Button
                        size="sm"
                        variant="ghost"
                        startIcon={<IconX size={14} />}
                        disabled={busy}
                        onClick={() => setPending(null)}
                      >
                        Cancel
                      </Button>
                      <Button
                        size="sm"
                        variant="solid"
                        color="danger"
                        startIcon={<IconCheck size={14} />}
                        loading={busy}
                        onClick={() => void run()}
                      >
                        Confirm
                      </Button>
                    </div>
                  )}
                </Card.Content>
              );
            })}
          </Card.Root>
        </>
      )}
    </div>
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
