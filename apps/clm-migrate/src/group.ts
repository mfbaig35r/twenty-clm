import { type Workspace } from './twenty.ts';

export type MergeCandidate = {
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

export type LinkCandidate = {
  childId: string;
  parentId: string | null;
  reference: { title: string; date: string | null };
  match: 'title and date' | 'title only' | 'not found' | 'ambiguous';
  candidates: string[];
  childFile: string;
  parentFile: string | null;
  candidateFiles: string[];
};

export type Candidates = {
  files: number;
  merges: MergeCandidate[];
  links: LinkCandidate[];
};

/** How a person answers one proposal: apply it as suggested, apply it keeping another copy, or leave it. */
export type Decision =
  { apply: false } | { apply: true; keepContractId?: string };

export type GroupOptions = {
  decideMerge: (merge: MergeCandidate) => Promise<Decision>;
  decideLink: (link: LinkCandidate) => Promise<Decision>;
  log?: (line: string) => void;
};

export const candidates = (workspace: Workspace, runId: string) =>
  workspace.route<Candidates>('migration/groups/candidates', { runId });

/**
 * Walks a run's grouping proposals and applies what the person decides: a merge keeps the copy they confirm (the
 * suggested executed copy, or another they pick; with none picked, nothing is merged), a link records the parent
 * the child names. Links are offered after merges, so a child's parent is the contract that was kept.
 */
export const reviewGroups = async (
  workspace: Workspace,
  runId: string,
  options: GroupOptions,
): Promise<{ merged: number; linked: number; left: number }> => {
  const log = options.log ?? (() => {});
  const result = { merged: 0, linked: 0, left: 0 };
  const first = await candidates(workspace, runId);
  for (const merge of first.merges) {
    const decision = await options.decideMerge(merge);
    const keep = decision.apply
      ? (decision.keepContractId ?? merge.keepContractId)
      : null;
    if (!keep) {
      result.left += 1;
      continue;
    }
    const keptCopy = merge.contracts.find((c) => c.contractId === keep);
    await workspace.route('migration/groups/merge', {
      keepContractId: keep,
      mergeContractIds: merge.contracts
        .map((c) => c.contractId)
        .filter((id) => id !== keep),
      // The executed copy is the suggested one only when the person kept it; a copy they picked is not marked signed.
      executedVersionId:
        keep === merge.keepContractId ? merge.executedVersionId : null,
    });
    result.merged += 1;
    log(
      `merged    ${merge.contracts.map((c) => c.file).join(' + ')}  (kept ${keptCopy?.file ?? keep})`,
    );
  }
  // Merging changes which contracts exist; ask again for the links.
  const second = first.merges.length
    ? await candidates(workspace, runId)
    : first;
  for (const link of second.links) {
    const decision = await options.decideLink(link);
    const parent = decision.apply
      ? (decision.keepContractId ?? link.parentId)
      : null;
    if (!parent) {
      result.left += 1;
      continue;
    }
    await workspace.route('migration/groups/link', {
      childContractId: link.childId,
      parentContractId: parent,
    });
    result.linked += 1;
    log(`linked    ${link.childFile}  under  ${link.parentFile ?? parent}`);
  }
  return result;
};

/** Accepts only what the tool can stand behind on its own: a merge with an executed copy, a title-and-date link. */
export const acceptSuggested: Pick<GroupOptions, 'decideMerge' | 'decideLink'> =
  {
    decideMerge: async (m) => ({ apply: m.keepContractId !== null }),
    decideLink: async (l) => ({
      apply: l.match === 'title and date' && l.parentId !== null,
    }),
  };
