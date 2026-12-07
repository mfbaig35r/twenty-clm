import { useMemo, useState } from 'react';
import { CoreApiClient } from 'twenty-client-sdk/core';
import { useLocale } from 'twenty-sdk/front-component';
import { Callout } from 'twenty-ui/components/feedback';
import { IconChevronDown, IconChevronRight } from 'twenty-ui/icon';
import { Tag } from 'twenty-ui/primitives/data-display';
import { Button } from 'twenty-ui/primitives/input';
import { Collapsible } from 'twenty-ui/primitives/layout';
import { Card } from 'twenty-ui/primitives/surfaces';
import { Text } from 'twenty-ui/primitives/typography';
import { useTheme } from 'twenty-ui/theme';

import {
  type ClauseChange,
  condenseRuns,
  type DiffClause,
  diffClauses,
} from 'src/clauses/diff-clauses.util';
import { PanelState } from 'src/front-components/ui/panel-state';
import { SelectField } from 'src/front-components/ui/select-field';
import { useIsNarrow } from 'src/front-components/ui/use-is-narrow';
import { useRefresh } from 'src/front-components/ui/use-refresh';
import { formatDate } from 'src/front-components/utils/format-date.util';
import { type DocumentVersionSummary } from 'src/types/document-version-summary';
import { PAGE, PAGE_INFO, pageAll } from 'src/utils/page-all.util';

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
const STATUS: Record<
  ClauseChange['status'],
  { label: string; color: TagColor }
> = {
  added: { label: 'Added', color: 'green' },
  removed: { label: 'Removed', color: 'red' },
  changed: { label: 'Changed', color: 'orange' },
  renumbered: { label: 'Renumbered', color: 'sky' },
  unchanged: { label: 'Unchanged', color: 'gray' },
};

const loadClauses = async (
  documentVersionId: string,
): Promise<DiffClause[]> => {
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
              clauseType: true,
              text: true,
              sha256: true,
              ordinal: true,
            },
          },
          pageInfo: PAGE_INFO,
        },
      })
      .then((r) => r.documentClauses),
  );
  return edges.map((e) => e.node as DiffClause);
};

type Comparison =
  | { kind: 'diff'; result: ReturnType<typeof diffClauses> }
  | { kind: 'missing'; message: string };

const compare = async (fromId: string, toId: string): Promise<Comparison> => {
  const [a, b] = await Promise.all([loadClauses(fromId), loadClauses(toId)]);
  if (a.length === 0 || b.length === 0) {
    return {
      kind: 'missing',
      message:
        a.length === 0 && b.length === 0
          ? 'Neither version has been cut into clauses yet.'
          : `${a.length === 0 ? 'The older' : 'The newer'} version has not been cut into clauses yet.`,
    };
  }
  return { kind: 'diff', result: diffClauses(a, b) };
};

const bodyOf = (c: DiffClause) =>
  c.heading && c.text.startsWith(c.heading)
    ? c.text.slice(c.heading.length).replace(/^\n/, '')
    : c.text;

/** One change, folded to its header until opened; changed clauses open by default since they are what the reader came for. */
const ChangeRow = ({ change }: { change: ClauseChange }) => {
  const theme = useTheme();
  const [open, setOpen] = useState(change.status === 'changed');
  const clause = (change.to ?? change.from)!;
  const status = STATUS[change.status];
  const renumbered =
    change.status === 'renumbered' ||
    (change.from &&
      change.to &&
      change.from.clausePath !== change.to.clausePath);
  const hasBody = change.status !== 'renumbered';

  return (
    <Collapsible.Root open={open} onOpenChange={setOpen}>
      <Card.Content
        divider
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: theme.spacing['1'],
        }}
      >
        <Collapsible.Trigger
          disabled={!hasBody}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: theme.spacing['2'],
            background: 'none',
            border: 'none',
            padding: 0,
            cursor: hasBody ? 'pointer' : 'default',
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
          <Tag color={status.color}>{status.label}</Tag>
          <Text size="xs" color="light">
            {renumbered
              ? `${change.from!.clausePath} → ${change.to!.clausePath}`
              : clause.clausePath}
          </Text>
          <div style={{ flex: 1, minWidth: 0 }}>
            <Text truncate>
              {clause.heading || bodyOf(clause).slice(0, 80)}
            </Text>
          </div>
          {change.status === 'changed' && (
            <Text size="xs" color="light">
              {`${Math.min(99.9, Math.round(change.similarity * 1000) / 10)}% alike`}
            </Text>
          )}
        </Collapsible.Trigger>
        <Collapsible.Panel>
          {change.status === 'changed' && (
            <Text
              size="sm"
              style={{
                whiteSpace: 'pre-wrap',
                lineHeight: theme.text.lineHeight.lg,
                paddingLeft: `calc(${theme.spacing['2']} + 14px)`,
              }}
            >
              {condenseRuns(change.words).map((w, i) =>
                w.kind === 'same' ? (
                  <span key={i}>{w.text}</span>
                ) : (
                  <span
                    key={i}
                    style={
                      w.kind === 'added'
                        ? {
                            background: theme.tag.background.green,
                            color: theme.tag.text.green,
                            borderRadius: theme.border.radius.xs,
                          }
                        : {
                            background: theme.tag.background.red,
                            color: theme.tag.text.red,
                            textDecoration: 'line-through',
                            borderRadius: theme.border.radius.xs,
                          }
                    }
                  >
                    {w.text}
                  </span>
                ),
              )}
            </Text>
          )}
          {(change.status === 'added' || change.status === 'removed') && (
            <Text
              size="sm"
              color={change.status === 'removed' ? 'light' : 'primary'}
              style={{
                whiteSpace: 'pre-wrap',
                lineHeight: theme.text.lineHeight.lg,
                paddingLeft: `calc(${theme.spacing['2']} + 14px)`,
                textDecoration:
                  change.status === 'removed' ? 'line-through' : undefined,
              }}
            >
              {bodyOf(clause)}
            </Text>
          )}
        </Collapsible.Panel>
      </Card.Content>
    </Collapsible.Root>
  );
};

type ClauseComparisonProps = { fromId: string; toId: string };

/** The comparison itself, mounted only once the reader opens it, so the clauses are fetched on demand. */
const ClauseComparison = ({ fromId, toId }: ClauseComparisonProps) => {
  const theme = useTheme();
  const [showUnchanged, setShowUnchanged] = useState(false);
  const comparable = fromId !== '' && toId !== '' && fromId !== toId;
  const { data, error } = useRefresh(
    comparable ? () => compare(fromId, toId) : null,
    [fromId, toId, comparable],
  );

  if (!comparable) {
    return (
      <Callout
        status="info"
        title={
          fromId === toId
            ? 'Pick two different versions'
            : 'Pick two versions to compare'
        }
        fullWidth
      />
    );
  }

  return (
    <PanelState data={data} error={error} errorTitle="Could not compare">
      {(comparison) => {
        if (comparison.kind === 'missing') {
          return (
            <Callout
              status="info"
              title="Clauses needed"
              description={comparison.message}
              fullWidth
            />
          );
        }
        const { summary, changes } = comparison.result;
        const visible = changes.filter(
          (c) => showUnchanged || c.status !== 'unchanged',
        );
        return (
          <>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: theme.spacing['2'],
                flexWrap: 'wrap',
              }}
            >
              <Text size="xs" color="light">
                {`${summary.added} added · ${summary.removed} removed · ${summary.changed} changed · ${summary.renumbered} renumbered · ${summary.unchanged} unchanged`}
              </Text>
              {summary.unchanged > 0 && (
                <Button
                  size="sm"
                  variant="link"
                  aria-pressed={showUnchanged}
                  onClick={() => setShowUnchanged((current) => !current)}
                >
                  {showUnchanged ? 'Hide unchanged' : 'Show unchanged'}
                </Button>
              )}
            </div>
            {visible.length === 0 ? (
              <Callout
                status="success"
                title="No clause changed between these versions"
                fullWidth
              />
            ) : (
              <Card.Root fullWidth>
                {visible.map((change) => (
                  <ChangeRow
                    key={`${change.from?.id ?? ''}>${change.to?.id ?? ''}`}
                    change={change}
                  />
                ))}
              </Card.Root>
            )}
          </>
        );
      }}
    </PanelState>
  );
};

/**
 * Clause changes between two versions of this contract, computed in the browser from the stored clauses.
 * Folded by default and fetched only when opened. The pickers follow the latest version until the reader
 * chooses otherwise, so a new upload is compared against the one before it without a click.
 */
export const ClauseChanges = ({
  versions,
}: {
  versions: DocumentVersionSummary[];
}) => {
  const theme = useTheme();
  const locale = useLocale();
  const narrow = useIsNarrow();
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState<{
    from: string | null;
    to: string | null;
  }>({ from: null, to: null });
  const ordered = useMemo(
    () =>
      [...versions].sort(
        (a, b) => (b.versionNumber ?? 0) - (a.versionNumber ?? 0),
      ),
    [versions],
  );
  const known = (id: string | null) =>
    id !== null && ordered.some((v) => v.id === id) ? id : null;
  const toId = known(chosen.to) ?? ordered[0]?.id ?? '';
  const fromId = known(chosen.from) ?? ordered[1]?.id ?? '';
  const items = ordered.map((v) => ({
    value: v.id,
    label: `v${v.versionNumber ?? '?'} · ${v.fileName || v.name} · ${formatDate(v.createdAt, locale)}`,
  }));

  return (
    <Collapsible.Root open={open} onOpenChange={setOpen}>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: theme.spacing['2'],
        }}
      >
        <Collapsible.Trigger
          render={
            <Button
              size="sm"
              variant="ghost"
              startIcon={
                open ? (
                  <IconChevronDown size={14} />
                ) : (
                  <IconChevronRight size={14} />
                )
              }
            />
          }
        >
          {open ? 'Hide clause changes' : 'Compare clauses between versions'}
        </Collapsible.Trigger>
        <Collapsible.Panel>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: theme.spacing['2'],
            }}
          >
            <div
              style={{
                display: 'flex',
                flexDirection: narrow ? 'column' : 'row',
                gap: theme.spacing['2'],
                alignItems: narrow ? 'stretch' : 'center',
                flexWrap: 'wrap',
              }}
            >
              <SelectField
                ariaLabel="Older version"
                size="sm"
                width={narrow ? '100%' : 300}
                value={fromId || null}
                onValueChange={(v) => setChosen((c) => ({ ...c, from: v }))}
                items={items}
              />
              <Text size="xs" color="light">
                to
              </Text>
              <SelectField
                ariaLabel="Newer version"
                size="sm"
                width={narrow ? '100%' : 300}
                value={toId || null}
                onValueChange={(v) => setChosen((c) => ({ ...c, to: v }))}
                items={items}
              />
            </div>
            {open && <ClauseComparison fromId={fromId} toId={toId} />}
          </div>
        </Collapsible.Panel>
      </div>
    </Collapsible.Root>
  );
};
