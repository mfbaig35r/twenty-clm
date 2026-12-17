import { describe, expect, it } from 'vitest';

import { acceptSuggested, type Candidates, reviewGroups } from '../group.ts';
import { type Workspace } from '../twenty.ts';

const merge = {
  contracts: [
    {
      contractId: 'signed',
      documentVersionId: 'v-signed',
      file: 'MSA (signed).pdf',
      signals: ['signed (/s/ and a name)'],
    },
    {
      contractId: 'draft',
      documentVersionId: 'v-draft',
      file: 'MSA (draft).docx',
      signals: ['marked as a draft'],
    },
  ],
  similarity: 0.93,
  keepContractId: 'signed',
  executedVersionId: 'v-signed',
};
const links = [
  {
    childId: 'amend',
    parentId: 'signed',
    reference: { title: 'Master Services Agreement', date: '2024-03-01' },
    match: 'title and date' as const,
    candidates: ['signed'],
    childFile: 'Amendment.pdf',
    parentFile: 'MSA (signed).pdf',
    candidateFiles: ['MSA (signed).pdf'],
  },
  {
    childId: 'amend2',
    parentId: null,
    reference: { title: 'Master Services Agreement', date: null },
    match: 'ambiguous' as const,
    candidates: ['signed', 'old'],
    childFile: 'Amendment 2.pdf',
    parentFile: null,
    candidateFiles: ['MSA (signed).pdf', 'Old MSA.pdf'],
  },
];

const fake = () => {
  const calls: { path: string; body: unknown }[] = [];
  const workspace: Workspace = {
    route: async <T>(path: string, body: unknown): Promise<T> => {
      calls.push({ path, body });
      if (path === 'migration/groups/candidates')
        return {
          files: 5,
          merges: calls.filter((c) => c.path === 'migration/groups/merge')
            .length
            ? []
            : [merge],
          links,
        } as Candidates as T;
      return {} as T;
    },
    graphql: async () => {
      throw new Error('not used');
    },
    put: async () => {},
  };
  return { workspace, calls };
};

describe('reviewGroups', () => {
  it('applies the clear proposals and leaves the rest', async () => {
    const { workspace, calls } = fake();
    const result = await reviewGroups(workspace, 'run-1', acceptSuggested);
    expect(result).toEqual({ merged: 1, linked: 1, left: 1 });
    expect(
      calls.find((c) => c.path === 'migration/groups/merge')?.body,
    ).toEqual({
      keepContractId: 'signed',
      mergeContractIds: ['draft'],
      executedVersionId: 'v-signed',
    });
    expect(calls.find((c) => c.path === 'migration/groups/link')?.body).toEqual(
      {
        childContractId: 'amend',
        parentContractId: 'signed',
      },
    );
  });

  it('does not mark a copy the person picked instead as the signed one', async () => {
    const { workspace, calls } = fake();
    await reviewGroups(workspace, 'run-1', {
      decideMerge: async () => ({ apply: true, keepContractId: 'draft' }),
      decideLink: async () => ({ apply: false }),
    });
    expect(
      calls.find((c) => c.path === 'migration/groups/merge')?.body,
    ).toEqual({
      keepContractId: 'draft',
      mergeContractIds: ['signed'],
      executedVersionId: null,
    });
  });
});
