import { useMemo, useState } from 'react';
import { CoreApiClient } from 'twenty-client-sdk/core';
import { RestApiClient } from 'twenty-client-sdk/rest';
import { defineFrontComponent, PageLayoutType } from 'twenty-sdk/define';
import { useSelectedRecordIds } from 'twenty-sdk/front-component';
import { Callout } from 'twenty-ui/components/feedback';
import { IconChevronDown, IconChevronRight } from 'twenty-ui/icon';
import { Tag } from 'twenty-ui/primitives/data-display';
import { Loader } from 'twenty-ui/primitives/feedback';
import { Button, Input } from 'twenty-ui/primitives/input';
import { Collapsible } from 'twenty-ui/primitives/layout';
import { Card } from 'twenty-ui/primitives/surfaces';
import { Text } from 'twenty-ui/primitives/typography';
import { useTheme } from 'twenty-ui/theme';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';
import { CONTRACT_CLAUSES_PANEL_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import { PanelHeader } from 'src/front-components/ui/panel-header';
import { PanelRoot } from 'src/front-components/ui/panel-root';
import { PanelState } from 'src/front-components/ui/panel-state';
import { RefreshButton } from 'src/front-components/ui/refresh-button';
import { useIsNarrow } from 'src/front-components/ui/use-is-narrow';
import { useRefresh } from 'src/front-components/ui/use-refresh';
import { PAGE, PAGE_INFO, pageAll } from 'src/utils/page-all.util';

type Entity = {
  id: string;
  entityType: string;
  value: string;
  normalizedValue: string;
  entityRole: string;
};
/** What the list query carries per clause: everything but the text, which is fetched when a row is opened. */
type Clause = {
  id: string;
  clausePath: string;
  heading: string;
  number: string;
  level: number | null;
  ordinal: number | null;
  clauseType: string;
  subject: string;
  subjectSource: string | null;
  summary: string;
  documentEntities: { edges: { node: Entity }[] };
};
type Version = {
  id: string;
  name: string;
  versionNumber: number | null;
  clauseCount: number | null;
  clauseCoverage: number | null;
  createdAt: string;
};
type ClausesData = { version: Version | null; clauses: Clause[] };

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
const TYPE_LABEL: Record<string, { label: string; color: TagColor }> = {
  DEFINITIONS: { label: 'Definitions', color: 'gray' },
  PARTIES: { label: 'Parties', color: 'gray' },
  RECITALS: { label: 'Recitals', color: 'gray' },
  TERM: { label: 'Term', color: 'blue' },
  TERMINATION: { label: 'Termination', color: 'red' },
  PAYMENT: { label: 'Payment', color: 'green' },
  PRICING: { label: 'Pricing', color: 'green' },
  CONFIDENTIALITY: { label: 'Confidentiality', color: 'purple' },
  INTELLECTUAL_PROPERTY: { label: 'IP', color: 'purple' },
  INDEMNITY: { label: 'Indemnity', color: 'orange' },
  LIABILITY: { label: 'Liability', color: 'orange' },
  WARRANTIES: { label: 'Warranties', color: 'yellow' },
  GOVERNING_LAW: { label: 'Governing law', color: 'sky' },
  DISPUTES: { label: 'Disputes', color: 'sky' },
  NOTICES: { label: 'Notices', color: 'turquoise' },
  ASSIGNMENT: { label: 'Assignment', color: 'turquoise' },
  FORCE_MAJEURE: { label: 'Force majeure', color: 'turquoise' },
  INSURANCE: { label: 'Insurance', color: 'turquoise' },
  DATA_PROTECTION: { label: 'Data protection', color: 'pink' },
  NON_COMPETE: { label: 'Non-compete', color: 'pink' },
  SIGNATURES: { label: 'Signatures', color: 'gray' },
  SCHEDULE: { label: 'Schedule', color: 'gray' },
  OTHER: { label: 'Other', color: 'gray' },
};
const ENTITY_LABEL: Record<string, string> = {
  PARTY: 'Party',
  DEFINED_TERM: 'Defined term',
  DATE: 'Date',
  AMOUNT: 'Amount',
  DURATION: 'Duration',
  GOVERNING_LAW: 'Governing law',
  PLACE: 'Place',
  PERSON: 'Person',
  EMAIL: 'Email',
  ADDRESS: 'Address',
};
const ENTITY_PLURAL: Record<string, string> = {
  PARTY: 'parties',
  DEFINED_TERM: 'defined terms',
  DATE: 'dates',
  AMOUNT: 'amounts',
  DURATION: 'durations',
  GOVERNING_LAW: 'governing law',
  PLACE: 'places',
  PERSON: 'people',
  EMAIL: 'emails',
  ADDRESS: 'addresses',
};
const ENTITY_ORDER = [
  'PARTY',
  'DEFINED_TERM',
  'GOVERNING_LAW',
  'AMOUNT',
  'DURATION',
  'DATE',
  'PERSON',
  'PLACE',
  'ADDRESS',
  'EMAIL',
];
const ENTITY_COLOR: Record<string, TagColor> = {
  PARTY: 'blue',
  AMOUNT: 'green',
  DATE: 'sky',
  DURATION: 'sky',
};

/** One chip per distinct value; parties and defined terms first, dates and amounts after. */
const distinctFacts = (entities: Entity[]): Entity[] => {
  const seen = new Set<string>();
  return entities
    .filter((e) => {
      const k = `${e.entityType}|${(e.normalizedValue || e.value).toLowerCase()}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .sort(
      (a, b) =>
        (ENTITY_ORDER.indexOf(a.entityType) + 1 || 99) -
        (ENTITY_ORDER.indexOf(b.entityType) + 1 || 99),
    );
};

/** "2 parties · 6 defined terms · 1 date": say what was found, not how many things of an unnamed kind. */
const describeKinds = (entities: Entity[]): string => {
  const counts = new Map<string, number>();
  for (const e of distinctFacts(entities))
    counts.set(e.entityType, (counts.get(e.entityType) ?? 0) + 1);
  return [...counts.entries()]
    .sort((a, b) => ENTITY_ORDER.indexOf(a[0]) - ENTITY_ORDER.indexOf(b[0]))
    .map(([type, n]) =>
      n === 1
        ? `1 ${(ENTITY_LABEL[type] ?? type).toLowerCase()}`
        : `${n} ${ENTITY_PLURAL[type] ?? type.toLowerCase()}`,
    )
    .join(' · ');
};

const loadLatestVersion = async (
  contractId: string,
): Promise<Version | null> => {
  const { documentVersions } = await new CoreApiClient().query({
    documentVersions: {
      __args: {
        filter: { contractId: { eq: contractId } },
        orderBy: [
          { versionNumber: 'DescNullsLast' },
          { createdAt: 'DescNullsLast' },
        ],
        first: 1,
      },
      edges: {
        node: {
          id: true,
          name: true,
          versionNumber: true,
          clauseCount: true,
          clauseCoverage: true,
          createdAt: true,
        },
      },
    },
  });
  return (documentVersions?.edges?.[0]?.node as Version | undefined) ?? null;
};

const loadClauses = async (documentVersionId: string): Promise<Clause[]> => {
  const edges = await pageAll((after) =>
    new CoreApiClient()
      .query({
        documentClauses: {
          __args: {
            filter: { documentVersionId: { eq: documentVersionId } },
            orderBy: [{ ordinal: 'AscNullsLast' }],
            first: PAGE,
            after,
          },
          edges: {
            node: {
              id: true,
              clausePath: true,
              heading: true,
              number: true,
              level: true,
              ordinal: true,
              clauseType: true,
              subject: true,
              subjectSource: true,
              summary: true,
              documentEntities: {
                __args: { first: 60 },
                edges: {
                  node: {
                    id: true,
                    entityType: true,
                    value: true,
                    normalizedValue: true,
                    entityRole: true,
                  },
                },
              },
            },
          },
          pageInfo: PAGE_INFO,
        },
      })
      .then((r) => r.documentClauses),
  );
  return edges.map((e) => e.node as Clause);
};

const loadClausesData = async (contractId: string): Promise<ClausesData> => {
  const version = await loadLatestVersion(contractId);
  return { version, clauses: version ? await loadClauses(version.id) : [] };
};

/** The one route call a row makes when opened: the clause in full. */
const loadClauseText = async (clauseId: string): Promise<string> => {
  const clause = await new RestApiClient().post<{
    heading: string;
    text: string;
  }>('/s/clauses/get', { clauseId });
  // The stored text repeats the heading on its first line; the row already shows it.
  return clause.heading && clause.text.startsWith(clause.heading)
    ? clause.text.slice(clause.heading.length).replace(/^\n/, '')
    : clause.text;
};

/** One clause: a folded row with its type and facts; the text arrives from the server the first time it is opened. */
const ClauseRow = ({ clause }: { clause: Clause }) => {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const type = TYPE_LABEL[clause.clauseType] ?? {
    label: clause.clauseType,
    color: 'gray' as TagColor,
  };
  const facts = distinctFacts(clause.documentEntities.edges.map((e) => e.node));
  const { data: body, error } = useRefresh(
    open ? () => loadClauseText(clause.id) : null,
    [open, clause.id],
  );
  const subjectIsNew =
    clause.subject &&
    clause.subject.toLowerCase() !==
      (clause.heading ?? '').replace(/\s+/g, ' ').toLowerCase() &&
    clause.subject.toLowerCase() !== type.label.toLowerCase();

  return (
    <Collapsible.Root open={open} onOpenChange={setOpen}>
      <Card.Content
        divider
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: theme.spacing['1'],
          paddingLeft: `calc(${theme.spacing['3']} + ${Math.max(0, (clause.level ?? 1) - 1) * 14}px)`,
        }}
      >
        <Collapsible.Trigger
          aria-label={`${open ? 'Collapse' : 'Expand'} clause ${clause.clausePath}`}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: theme.spacing['2'],
            background: 'none',
            border: 'none',
            padding: 0,
            cursor: 'pointer',
            textAlign: 'left',
            width: '100%',
            color: 'inherit',
            font: 'inherit',
          }}
        >
          {open ? (
            <IconChevronDown size={14} />
          ) : (
            <IconChevronRight size={14} />
          )}
          <Text size="xs" color="light">
            {clause.number || clause.clausePath}
          </Text>
          <div style={{ flex: 1, minWidth: 0 }}>
            <Text truncate>
              {clause.heading || clause.subject || type.label}
            </Text>
          </div>
          {subjectIsNew && (
            <Text size="xs" color="light" truncate>
              {clause.subject}
            </Text>
          )}
          <Tag color={type.color}>{type.label}</Tag>
          {facts.length > 0 && (
            <Text size="xs" color="light" truncate>
              {describeKinds(facts)}
            </Text>
          )}
        </Collapsible.Trigger>
        {!open && clause.summary && (
          <Text size="xs" color="light" truncate>
            {clause.summary}
          </Text>
        )}
        <Collapsible.Panel>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: theme.spacing['1'],
            }}
          >
            {error && (
              <Callout
                status="error"
                title="Could not load the clause text"
                description={error}
                fullWidth
              />
            )}
            {body === null && !error && <Loader />}
            {body !== null && (
              <Text
                size="sm"
                style={{
                  whiteSpace: 'pre-wrap',
                  lineHeight: theme.text.lineHeight.lg,
                }}
              >
                {body}
              </Text>
            )}
            {facts.length > 0 && (
              <div
                style={{
                  display: 'flex',
                  gap: theme.spacing['1'],
                  flexWrap: 'wrap',
                  marginTop: theme.spacing['1'],
                }}
              >
                {facts.map((e) => (
                  <Tag key={e.id} color={ENTITY_COLOR[e.entityType] ?? 'gray'}>
                    {`${ENTITY_LABEL[e.entityType] ?? e.entityType}: ${e.entityType === 'PARTY' && e.entityRole ? `${e.normalizedValue} (${e.entityRole})` : e.normalizedValue || e.value}`}
                  </Tag>
                ))}
              </div>
            )}
          </div>
        </Collapsible.Panel>
      </Card.Content>
    </Collapsible.Root>
  );
};

/** Clauses tab: the latest version cut into clauses, each typed and carrying the facts read out of it. */
const ContractClausesPanel = () => {
  const theme = useTheme();
  const selectedIds = useSelectedRecordIds();
  const contractId = selectedIds.length === 1 ? selectedIds[0] : null;
  const isNarrow = useIsNarrow();
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<string | null>(null);

  const { data, error, loading, refresh } = useRefresh(
    contractId ? () => loadClausesData(contractId) : null,
    [contractId],
  );
  const clauses = data?.clauses ?? [];
  const version = data?.version ?? null;

  const typesPresent = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of clauses)
      counts.set(c.clauseType, (counts.get(c.clauseType) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [clauses]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return clauses.filter(
      (c) =>
        (!typeFilter || c.clauseType === typeFilter) &&
        (!q ||
          (c.heading ?? '').toLowerCase().includes(q) ||
          (c.subject ?? '').toLowerCase().includes(q) ||
          (c.summary ?? '').toLowerCase().includes(q) ||
          c.documentEntities.edges.some((e) =>
            (e.node.normalizedValue || e.node.value).toLowerCase().includes(q),
          )),
    );
  }, [clauses, query, typeFilter]);

  if (contractId === null) {
    return (
      <PanelRoot>
        <Callout
          status="info"
          title="Open one contract"
          description="Clauses are shown for a single contract record."
          fullWidth
        />
      </PanelRoot>
    );
  }

  const kinds = describeKinds(
    clauses.flatMap((c) => c.documentEntities.edges.map((e) => e.node)),
  );
  const coverage = version?.clauseCoverage ?? null;

  return (
    <PanelRoot>
      <PanelHeader
        title="Clauses"
        description={
          version
            ? `${version.name}: ${clauses.length} clauses${kinds ? `, read from them ${kinds}` : ''}${coverage !== null ? `; ${Math.round(coverage * 1000) / 10}% of the text is in a clause` : ''}.`
            : 'The latest version cut into its clauses, each typed and summarised, with the facts it states: parties, dates, amounts, durations, defined terms.'
        }
        actions={
          <RefreshButton onClick={() => void refresh()} loading={loading} />
        }
      />
      <PanelState
        data={data}
        error={error}
        errorTitle="Could not load the clauses"
        rows={5}
      >
        {({ version: latest, clauses: rows }) => {
          if (latest === null) {
            return (
              <Callout
                status="info"
                title="No document yet"
                description="Upload or generate a version and its clauses will appear here."
                fullWidth
              />
            );
          }
          if (rows.length === 0) {
            return (
              <Callout
                status="info"
                title="Not cut into clauses yet"
                description="Clauses are cut when a .docx version is stored. Older versions are picked up by the backfill; scanned or non-Word files have no clauses."
                fullWidth
              />
            );
          }
          return (
            <>
              <div
                style={{
                  display: 'flex',
                  flexDirection: isNarrow ? 'column' : 'row',
                  gap: theme.spacing['2'],
                  alignItems: isNarrow ? 'stretch' : 'center',
                }}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <Input
                    size="sm"
                    aria-label="Find in clause headings, subjects, summaries and facts"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Find in clauses"
                  />
                </div>
                <div
                  style={{
                    display: 'flex',
                    gap: theme.spacing['1'],
                    flexWrap: 'wrap',
                  }}
                >
                  {typesPresent
                    .slice(0, isNarrow ? 4 : 8)
                    .map(([type, count]) => {
                      const t = TYPE_LABEL[type] ?? {
                        label: type,
                        color: 'gray' as TagColor,
                      };
                      const active = typeFilter === type;
                      return (
                        <Button
                          key={type}
                          size="sm"
                          variant="link"
                          aria-label={`Show ${t.label} clauses`}
                          aria-pressed={active}
                          onClick={() => setTypeFilter(active ? null : type)}
                          style={{
                            opacity: typeFilter && !active ? 0.45 : 1,
                          }}
                        >
                          <Tag color={t.color}>{`${t.label} ${count}`}</Tag>
                        </Button>
                      );
                    })}
                </div>
              </div>
              <Card.Root fullWidth>
                {visible.length === 0 && (
                  <Card.Content>
                    <Text color="light">No clause matches.</Text>
                  </Card.Content>
                )}
                {visible.map((clause) => (
                  <ClauseRow key={clause.id} clause={clause} />
                ))}
              </Card.Root>
            </>
          );
        }}
      </PanelState>
    </PanelRoot>
  );
};

export default defineFrontComponent({
  universalIdentifier: CONTRACT_CLAUSES_PANEL_UNIVERSAL_IDENTIFIER,
  name: 'contract-clauses-panel',
  description:
    "The latest version's clauses, typed and summarised, with the facts read from each",
  component: ContractClausesPanel,
  widgetAvailability: {
    pageLayoutType: PageLayoutType.RECORD_PAGE,
    objectUniversalIdentifiers: [CLM_OBJECT.contract],
  },
});
