import { useCallback, useEffect, useMemo, useState } from 'react';
import { CoreApiClient } from 'twenty-client-sdk/core';
import { Callout } from 'twenty-ui/components/feedback';
import { IconChevronDown, IconChevronRight } from 'twenty-ui/icon';
import { Tag } from 'twenty-ui/primitives/data-display';
import { Card } from 'twenty-ui/primitives/surfaces';
import { Text } from 'twenty-ui/primitives/typography';
import { useTheme } from 'twenty-ui/theme';

import {
  type ClauseChange,
  condenseRuns,
  type DiffClause,
  diffClauses,
} from 'src/clauses/diff-clauses.util';
import { SelectField } from 'src/front-components/ui/select-field';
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
    ),
  };
  return (documentClauses?.edges ?? []).map((e) => e.node as DiffClause);
};

const label = (v: DocumentVersionSummary) =>
  `v${v.versionNumber ?? '?'} · ${v.fileName || v.name}`;
const bodyOf = (c: DiffClause) =>
  c.heading && c.text.startsWith(c.heading)
    ? c.text.slice(c.heading.length).replace(/^\n/, '')
    : c.text;

/**
 * Clause changes between two versions of this contract, computed in the browser from the stored clauses.
 * Defaults to the latest version against the one before it.
 */
export const ClauseChanges = ({
  versions,
  narrow,
}: {
  versions: DocumentVersionSummary[];
  narrow: boolean;
}) => {
  const theme = useTheme();
  const ordered = useMemo(
    () =>
      [...versions].sort(
        (a, b) => (b.versionNumber ?? 0) - (a.versionNumber ?? 0),
      ),
    [versions],
  );
  const [toId, setToId] = useState(ordered[0]?.id ?? '');
  const [fromId, setFromId] = useState(ordered[1]?.id ?? '');
  const [result, setResult] = useState<ReturnType<typeof diffClauses> | null>(
    null,
  );
  const [state, setState] = useState<'idle' | 'loading' | 'missing' | 'error'>(
    'idle',
  );
  const [message, setMessage] = useState('');
  const [showUnchanged, setShowUnchanged] = useState(false);
  const [open, setOpen] = useState<Record<string, boolean>>({});

  const run = useCallback(async () => {
    if (!fromId || !toId || fromId === toId) return;
    setState('loading');
    try {
      const [a, b] = await Promise.all([
        loadClauses(fromId),
        loadClauses(toId),
      ]);
      if (a.length === 0 || b.length === 0) {
        setState('missing');
        setMessage(
          a.length === 0 && b.length === 0
            ? 'Neither version has been cut into clauses yet.'
            : `${a.length === 0 ? 'The older' : 'The newer'} version has not been cut into clauses yet.`,
        );
        setResult(null);
        return;
      }
      setResult(diffClauses(a, b));
      setState('idle');
    } catch (e) {
      setState('error');
      setMessage((e as Error).message);
    }
  }, [fromId, toId]);
  useEffect(() => {
    void run();
  }, [run]);

  const items = ordered.map((v) => ({ value: v.id, label: label(v) }));
  const visible = (result?.changes ?? []).filter(
    (c) => showUnchanged || c.status !== 'unchanged',
  );
  const s = result?.summary;

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: theme.spacing['2'],
        marginTop: theme.spacing['2'],
      }}
    >
      <Text>Clause changes</Text>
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
          value={fromId}
          onValueChange={(v) => setFromId(v ?? '')}
          items={items}
        />
        <Text size="xs" color="light">
          to
        </Text>
        <SelectField
          ariaLabel="Newer version"
          size="sm"
          width={narrow ? '100%' : 300}
          value={toId}
          onValueChange={(v) => setToId(v ?? '')}
          items={items}
        />
        {s && (
          <Text size="xs" color="light">
            {`${s.added} added · ${s.removed} removed · ${s.changed} changed · ${s.renumbered} renumbered · ${s.unchanged} unchanged`}
          </Text>
        )}
        {s && s.unchanged > 0 && (
          <button
            type="button"
            onClick={() => setShowUnchanged(!showUnchanged)}
            style={{
              background: 'none',
              border: 'none',
              padding: 0,
              cursor: 'pointer',
              color: 'inherit',
            }}
            aria-pressed={showUnchanged}
          >
            <Text size="xs" color="light">
              {showUnchanged ? 'Hide unchanged' : 'Show unchanged'}
            </Text>
          </button>
        )}
      </div>
      {fromId === toId && (
        <Callout status="info" title="Pick two different versions" fullWidth />
      )}
      {state === 'missing' && (
        <Callout
          status="info"
          title="Clauses needed"
          description={message}
          fullWidth
        />
      )}
      {state === 'error' && (
        <Callout
          status="error"
          title="Could not compare"
          description={message}
          fullWidth
        />
      )}
      {result && visible.length === 0 && (
        <Callout
          status="success"
          title="No clause changed between these versions"
          fullWidth
        />
      )}
      {result && visible.length > 0 && (
        <Card.Root fullWidth>
          {visible.map((c) => {
            const clause = (c.to ?? c.from)!;
            const key = `${c.from?.id ?? ''}>${c.to?.id ?? ''}`;
            const isOpen = open[key] ?? c.status === 'changed';
            const st = STATUS[c.status];
            return (
              <Card.Content
                key={key}
                divider
                style={{ display: 'flex', flexDirection: 'column', gap: 4 }}
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpen({ ...open, [key]: !isOpen })}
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
                  <Tag color={st.color}>{st.label}</Tag>
                  <Text size="xs" color="light">
                    {c.status === 'renumbered' ||
                    (c.from && c.to && c.from.clausePath !== c.to.clausePath)
                      ? `${c.from!.clausePath} → ${c.to!.clausePath}`
                      : clause.clausePath}
                  </Text>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <Text truncate>
                      {clause.heading || bodyOf(clause).slice(0, 80)}
                    </Text>
                  </div>
                  {c.status === 'changed' && (
                    <Text size="xs" color="light">
                      {`${Math.min(99.9, Math.round(c.similarity * 1000) / 10)}% alike`}
                    </Text>
                  )}
                </button>
                {isOpen && c.status === 'changed' && (
                  <div
                    style={{
                      whiteSpace: 'pre-wrap',
                      fontSize: theme.font.size.sm,
                      lineHeight: 1.6,
                      paddingLeft: 22,
                    }}
                  >
                    {condenseRuns(c.words).map((w, i) =>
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
                                  borderRadius: 2,
                                }
                              : {
                                  background: theme.tag.background.red,
                                  color: theme.tag.text.red,
                                  textDecoration: 'line-through',
                                  borderRadius: 2,
                                }
                          }
                        >
                          {w.text}
                        </span>
                      ),
                    )}
                  </div>
                )}
                {isOpen && (c.status === 'added' || c.status === 'removed') && (
                  <div
                    style={{
                      whiteSpace: 'pre-wrap',
                      fontSize: theme.font.size.sm,
                      lineHeight: 1.6,
                      paddingLeft: 22,
                      textDecoration:
                        c.status === 'removed' ? 'line-through' : undefined,
                      opacity: c.status === 'removed' ? 0.7 : 1,
                    }}
                  >
                    {bodyOf(clause)}
                  </div>
                )}
              </Card.Content>
            );
          })}
        </Card.Root>
      )}
    </div>
  );
};
