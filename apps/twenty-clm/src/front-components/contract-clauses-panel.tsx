import { useCallback, useEffect, useMemo, useState } from 'react';
import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineFrontComponent, PageLayoutType } from 'twenty-sdk/define';
import { useRecordId } from 'twenty-sdk/front-component';
import { Callout } from 'twenty-ui/components/feedback';
import { IconChevronDown, IconChevronRight, IconRefresh } from 'twenty-ui/icon';
import { Tag } from 'twenty-ui/primitives/data-display';
import { Button, Input } from 'twenty-ui/primitives/input';
import { Card } from 'twenty-ui/primitives/surfaces';
import { Text } from 'twenty-ui/primitives/typography';
import { useTheme } from 'twenty-ui/theme';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';
import { PanelHeader } from 'src/front-components/ui/panel-header';
import { useWidgetWidth } from 'src/front-components/ui/use-widget-width';
import { PAGE, PAGE_INFO, pageAll } from 'src/utils/page-all.util';

type Entity = {
  id: string;
  entityType: string;
  value: string;
  normalizedValue: string;
  entityRole: string;
};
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
  text: string;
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

/** "2 parties · 6 defined terms · 1 date": say what was found, not how many things of an unnamed kind. */
const describeKinds = (
  entities: { entityType: string; normalizedValue: string; value: string }[],
): string => {
  const seen = new Set<string>();
  const counts = new Map<string, number>();
  for (const e of entities) {
    const k = `${e.entityType}|${(e.normalizedValue || e.value).toLowerCase()}`;
    if (seen.has(k)) continue;
    seen.add(k);
    counts.set(e.entityType, (counts.get(e.entityType) ?? 0) + 1);
  }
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
  const documentClauses = {
    edges: await pageAll((after) =>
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
                text: true,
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
    ),
  };
  return (documentClauses?.edges ?? []).map((e) => e.node as Clause);
};

/** Body text without the repeated heading line, for display. */
const bodyOf = (clause: Clause) =>
  clause.heading && clause.text.startsWith(clause.heading)
    ? clause.text.slice(clause.heading.length).replace(/^\n/, '')
    : clause.text;

/** Clauses tab: the latest version cut into clauses, each typed and carrying the things read out of it. */
const ContractClausesPanel = () => {
  const theme = useTheme();
  const contractId = useRecordId();
  const isNarrow = useWidgetWidth() < 560;
  const [version, setVersion] = useState<Version | null | undefined>(undefined);
  const [clauses, setClauses] = useState<Clause[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<string | null>(null);
  const [open, setOpen] = useState<Record<string, boolean>>({});

  const refresh = useCallback(async () => {
    if (!contractId) return;
    try {
      const v = await loadLatestVersion(contractId);
      setVersion(v);
      setClauses(v ? await loadClauses(v.id) : []);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [contractId]);
  useEffect(() => {
    void refresh();
  }, [refresh]);

  const typesPresent = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of clauses ?? [])
      counts.set(c.clauseType, (counts.get(c.clauseType) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [clauses]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (clauses ?? []).filter(
      (c) =>
        (!typeFilter || c.clauseType === typeFilter) &&
        (!q ||
          c.text.toLowerCase().includes(q) ||
          (c.heading ?? '').toLowerCase().includes(q) ||
          (c.subject ?? '').toLowerCase().includes(q) ||
          (c.summary ?? '').toLowerCase().includes(q)),
    );
  }, [clauses, query, typeFilter]);

  const kinds = describeKinds(
    (clauses ?? []).flatMap((c) => c.documentEntities.edges.map((e) => e.node)),
  );
  const coverage = version?.clauseCoverage ?? null;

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
        title="Clauses"
        description={
          version
            ? `${version.name}: ${clauses?.length ?? 0} clauses${kinds ? `, read from them ${kinds}` : ''}${coverage !== null ? `; ${Math.round(coverage * 1000) / 10}% of the text is in a clause` : ''}.`
            : 'The latest version cut into its clauses, each typed and summarised, with the facts it states: parties, dates, amounts, durations, defined terms.'
        }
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
          title="Could not load the clauses"
          description={error}
          fullWidth
        />
      )}
      {version === null && (
        <Callout
          status="info"
          title="No document yet"
          description="Upload or generate a version and its clauses will appear here."
          fullWidth
        />
      )}
      {version && clauses !== null && clauses.length === 0 && (
        <Callout
          status="info"
          title="Not cut into clauses yet"
          description="Clauses are cut when a .docx version is stored. Older versions are picked up by the backfill; scanned or non-Word files have no clauses."
          fullWidth
        />
      )}
      {clauses !== null && clauses.length > 0 && (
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
                aria-label="Find in clauses"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Find in clauses"
              />
            </div>
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
              {typesPresent.slice(0, isNarrow ? 4 : 8).map(([type, count]) => {
                const t = TYPE_LABEL[type] ?? {
                  label: type,
                  color: 'gray' as TagColor,
                };
                return (
                  <button
                    key={type}
                    type="button"
                    aria-label={`Show ${t.label} clauses`}
                    aria-pressed={typeFilter === type}
                    onClick={() =>
                      setTypeFilter(typeFilter === type ? null : type)
                    }
                    style={{
                      background: 'none',
                      border: 'none',
                      padding: 0,
                      cursor: 'pointer',
                      opacity: typeFilter && typeFilter !== type ? 0.45 : 1,
                    }}
                  >
                    <Tag color={t.color}>{`${t.label} ${count}`}</Tag>
                  </button>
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
            {visible.map((clause) => {
              const t = TYPE_LABEL[clause.clauseType] ?? {
                label: clause.clauseType,
                color: 'gray' as TagColor,
              };
              const isOpen = open[clause.id] ?? false;
              const body = bodyOf(clause);
              // One chip per distinct value; parties and defined terms first, dates and amounts after.
              const order: Record<string, number> = {
                PARTY: 0,
                DEFINED_TERM: 1,
                GOVERNING_LAW: 2,
                AMOUNT: 3,
                DURATION: 4,
                DATE: 5,
              };
              const seen = new Set<string>();
              const entities = clause.documentEntities.edges
                .map((e) => e.node)
                .filter((e) => {
                  const k = `${e.entityType}|${(e.normalizedValue || e.value).toLowerCase()}`;
                  if (seen.has(k)) return false;
                  seen.add(k);
                  return true;
                })
                .sort(
                  (a, b) =>
                    (order[a.entityType] ?? 9) - (order[b.entityType] ?? 9),
                );
              return (
                <Card.Content
                  key={clause.id}
                  divider
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: theme.spacing['1'],
                    paddingLeft: `calc(${theme.spacing['3']} + ${Math.max(0, (clause.level ?? 1) - 1) * 14}px)`,
                  }}
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-label={`${isOpen ? 'Collapse' : 'Expand'} clause ${clause.clausePath}`}
                    onClick={() => setOpen({ ...open, [clause.id]: !isOpen })}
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
                    }}
                  >
                    {isOpen ? (
                      <IconChevronDown size={14} />
                    ) : (
                      <IconChevronRight size={14} />
                    )}
                    <Text size="xs" color="light">
                      {clause.number || clause.clausePath}
                    </Text>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <Text truncate>
                        {clause.heading || body.slice(0, 80)}
                      </Text>
                    </div>
                    {clause.subject &&
                      clause.subject.toLowerCase() !==
                        (clause.heading ?? '')
                          .replace(/\s+/g, ' ')
                          .toLowerCase() &&
                      clause.subject.toLowerCase() !==
                        t.label.toLowerCase() && (
                        <Text size="xs" color="light" truncate>
                          {clause.subject}
                        </Text>
                      )}
                    <Tag color={t.color}>{t.label}</Tag>
                    {entities.length > 0 && (
                      <Text size="xs" color="light" truncate>
                        {describeKinds(entities)}
                      </Text>
                    )}
                  </button>
                  {!isOpen && (clause.summary || body) && (
                    <Text size="xs" color="light" truncate>
                      {clause.summary ||
                        body.replace(/\s+/g, ' ').slice(0, 160)}
                    </Text>
                  )}
                  {isOpen && (
                    <>
                      <div
                        style={{
                          whiteSpace: 'pre-wrap',
                          fontSize: theme.font.size.sm,
                          lineHeight: 1.5,
                        }}
                      >
                        {body}
                      </div>
                      {entities.length > 0 && (
                        <div
                          style={{
                            display: 'flex',
                            gap: 4,
                            flexWrap: 'wrap',
                            marginTop: theme.spacing['1'],
                          }}
                        >
                          {entities.map((e) => (
                            <Tag
                              key={e.id}
                              color={
                                e.entityType === 'PARTY'
                                  ? 'blue'
                                  : e.entityType === 'AMOUNT'
                                    ? 'green'
                                    : e.entityType === 'DATE' ||
                                        e.entityType === 'DURATION'
                                      ? 'sky'
                                      : 'gray'
                              }
                            >
                              {`${ENTITY_LABEL[e.entityType] ?? e.entityType}: ${e.entityType === 'PARTY' && e.entityRole ? `${e.normalizedValue} (${e.entityRole})` : e.normalizedValue || e.value}`}
                            </Tag>
                          ))}
                        </div>
                      )}
                    </>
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
  universalIdentifier: 'c5de5d8c-a7a9-4f5c-bb6e-5a950ea0dde3',
  name: 'contract-clauses-panel',
  description:
    "The latest version's clauses, typed and summarised, with the facts read from each",
  component: ContractClausesPanel,
  widgetAvailability: {
    pageLayoutType: PageLayoutType.RECORD_PAGE,
    objectUniversalIdentifiers: [CLM_OBJECT.contract],
  },
});
