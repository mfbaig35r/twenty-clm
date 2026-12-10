import { randomUUID } from 'node:crypto';

/**
 * An in-memory stand-in for the generated CoreApiClient, enough for the passes to run against: typed selections in,
 * connection shapes out. Filters understand and/or/not and the operators the app uses; relations resolve through
 * `<name>Id`; cursors are row indexes. It is not Twenty, and tests that lean on it say what they assume.
 */
type Row = Record<string, unknown>;
type Selection = Record<string, unknown>;

const PLURAL: Record<string, string> = {
  contract: 'contracts',
  documentVersion: 'documentVersions',
  documentClause: 'documentClauses',
  documentEntity: 'documentEntities',
  documentEvent: 'documentEvents',
  extractionProposal: 'extractionProposals',
  obligation: 'obligations',
  approval: 'approvals',
  company: 'companies',
  person: 'people',
  template: 'templates',
  matter: 'matters',
  workspaceMember: 'workspaceMembers',
};
const SINGULAR = Object.fromEntries(
  Object.entries(PLURAL).map(([s, p]) => [p, s]),
);
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

const matches = (row: Row, filter: unknown): boolean => {
  if (!filter || typeof filter !== 'object') return true;
  for (const [key, cond] of Object.entries(filter as Record<string, unknown>)) {
    if (key === 'and') return (cond as unknown[]).every((f) => matches(row, f));
    if (key === 'or') return (cond as unknown[]).some((f) => matches(row, f));
    if (key === 'not') return !matches(row, cond);
    const value = row[key];
    const c = cond as Record<string, unknown>;
    if (c && typeof c === 'object' && !Array.isArray(c)) {
      for (const [op, expected] of Object.entries(c)) {
        const e = expected as never;
        const ok =
          op === 'eq'
            ? value === e
            : op === 'neq'
              ? value !== e
              : op === 'in'
                ? (e as unknown as unknown[]).includes(value)
                : op === 'is'
                  ? (e as unknown as string) === 'NULL'
                    ? value === null || value === undefined
                    : value !== null && value !== undefined
                  : op === 'gte'
                    ? (value as never) >= e
                    : op === 'gt'
                      ? (value as never) > e
                      : op === 'lte'
                        ? (value as never) <= e
                        : op === 'lt'
                          ? (value as never) < e
                          : op === 'ilike'
                            ? new RegExp(
                                '^' +
                                  String(e)
                                    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
                                    .replace(/%/g, '.*') +
                                  '$',
                                'i',
                              ).test(String(value ?? ''))
                            : op === 'startsWith'
                              ? String(value ?? '').startsWith(String(e))
                              : (() => {
                                  // A nested object filter (name: { lastName: { in } }) recurses into the field.
                                  return matches((value as Row) ?? {}, {
                                    [op]: e,
                                  });
                                })();
        if (!ok) return false;
      }
    } else if (value !== c) return false;
  }
  return true;
};

export class FakeCoreClient {
  tables: Record<string, Row[]> = {};
  /** Every mutation root called, in order, so a test can assert what was written and in what order. */
  writes: string[] = [];

  table(name: string): Row[] {
    return (this.tables[name] ??= []);
  }

  seed(plural: string, row: Row): Row {
    const full = {
      id: randomUUID(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      deletedAt: null,
      ...row,
    };
    this.table(plural).push(full);
    return full;
  }

  private project(row: Row, selection: Selection, plural: string): Row {
    const out: Row = {};
    for (const [field, sel] of Object.entries(selection)) {
      if (field === '__args') continue;
      if (field in row && (sel === true || row[field] === null))
        out[field] = row[field];
      else if (sel === true) out[field] = row[field] ?? null;
      else if (sel && typeof sel === 'object') {
        // A relation: one row through `<field>Id`, or a connection of rows pointing back at this one.
        const related = PLURAL[field];
        if (`${field}Id` in row && related) {
          const target = this.table(related).find(
            (r) => r.id === row[`${field}Id`] && !r.deletedAt,
          );
          out[field] = target
            ? this.project(target, sel as Selection, related)
            : null;
        } else if (SINGULAR[field]) {
          const back = `${SINGULAR[plural]}Id`;
          const rows = this.table(field).filter(
            (r) => r[back] === row.id && !r.deletedAt,
          );
          out[field] = this.connection(rows, sel as Selection, field);
        } else if (row[field] && typeof row[field] === 'object')
          out[field] = row[field];
        else out[field] = null;
      }
    }
    return out;
  }

  private connection(rows: Row[], sel: Selection, plural: string) {
    const args = (sel.__args ?? {}) as {
      filter?: unknown;
      orderBy?: Record<string, string>[];
      first?: number;
      after?: string;
    };
    let list = rows.filter((r) => !r.deletedAt && matches(r, args.filter));
    for (const order of [...(args.orderBy ?? [])].reverse()) {
      const [[field, dir]] = Object.entries(order);
      const desc = dir.startsWith('Desc');
      list = [...list].sort((a, b) => {
        const x = a[field] as never,
          y = b[field] as never;
        if (x === y) return 0;
        if (x === null || x === undefined) return 1;
        if (y === null || y === undefined) return -1;
        return (x > y ? 1 : -1) * (desc ? -1 : 1);
      });
    }
    const start = args.after ? Number(args.after) : 0;
    const first = args.first ?? 60;
    const page = list.slice(start, start + first);
    const nodeSel = ((sel.edges as Selection)?.node ?? {}) as Selection;
    return {
      edges: page.map((r) => ({ node: this.project(r, nodeSel, plural) })),
      totalCount: list.length,
      pageInfo: {
        hasNextPage: start + first < list.length,
        endCursor: String(start + first),
      },
    };
  }

  async query(selection: Selection): Promise<Record<string, unknown>> {
    const out: Record<string, unknown> = {};
    for (const [root, sel] of Object.entries(selection)) {
      const s = sel as Selection;
      if (PLURAL[root]) {
        const args = (s.__args ?? {}) as { filter?: { id?: { eq?: string } } };
        const id = args.filter?.id?.eq;
        const row = this.table(PLURAL[root]).find(
          (r) => r.id === id && !r.deletedAt,
        );
        if (!row)
          throw {
            errors: [
              {
                message: 'Record not found',
                extensions: { code: 'NOT_FOUND' },
              },
            ],
          };
        out[root] = this.project(row, s, PLURAL[root]);
      } else if (SINGULAR[root]) {
        out[root] = this.connection(this.table(root), s, root);
      } else throw new Error(`fake client: unknown query root ${root}`);
    }
    return out;
  }

  async mutation(selection: Selection): Promise<Record<string, unknown>> {
    const out: Record<string, unknown> = {};
    for (const [root, sel] of Object.entries(selection)) {
      this.writes.push(root);
      const s = sel as Selection;
      const args = (s.__args ?? {}) as {
        id?: string;
        data?: Row | Row[];
        filter?: unknown;
      };
      const m = root.match(/^(create|update|delete|destroy)(.+)$/);
      if (!m) throw new Error(`fake client: unknown mutation ${root}`);
      const [, verb, rest] = m;
      const name = lowerFirst(rest);
      const plural = PLURAL[name] ?? (SINGULAR[name] ? name : null);
      if (!plural) throw new Error(`fake client: unknown object in ${root}`);
      const many = name === plural;
      if (verb === 'create') {
        const rows = (many ? (args.data as Row[]) : [args.data as Row]).map(
          (d) => this.seed(plural, d),
        );
        out[root] = many
          ? rows.map((r) => this.project(r, s, plural))
          : this.project(rows[0], s, plural);
      } else if (verb === 'update') {
        const rows = many
          ? this.table(plural).filter(
              (r) => !r.deletedAt && matches(r, args.filter),
            )
          : this.table(plural).filter((r) => r.id === args.id);
        for (const r of rows)
          Object.assign(r, args.data as Row, {
            updatedAt: new Date().toISOString(),
          });
        out[root] = many
          ? rows.map((r) => this.project(r, s, plural))
          : rows[0]
            ? this.project(rows[0], s, plural)
            : null;
      } else {
        const rows = many
          ? this.table(plural).filter(
              (r) => !r.deletedAt && matches(r, args.filter),
            )
          : this.table(plural).filter((r) => r.id === args.id);
        for (const r of rows) r.deletedAt = new Date().toISOString();
        out[root] = many
          ? rows.map((r) => ({ id: r.id }))
          : rows[0]
            ? { id: rows[0].id }
            : null;
      }
    }
    return out;
  }
}

export const capitalised = capital;
