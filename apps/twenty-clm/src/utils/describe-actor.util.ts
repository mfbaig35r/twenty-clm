import { CoreApiClient } from 'twenty-client-sdk/core';

import { type RunContext } from 'src/types/run-context';

type Identified = {
  userWorkspaceId?: string | null;
  workspaceMemberId?: string | null;
};

export type ActorDescription = { actor: string; actorMemberId: string | null };

/** Names are cached per worker for a while, not for ever: a member who changes their name shows up within the hour. */
const NAME_TTL_MS = 60 * 60 * 1000;
const nameCache = new Map<string, { name: string; expiresAt: number }>();

const memberName = async (workspaceMemberId: string): Promise<string> => {
  const cached = nameCache.get(workspaceMemberId);
  if (cached && cached.expiresAt > Date.now()) return cached.name;
  let name = '';
  try {
    const { workspaceMember } = await new CoreApiClient({
      runAs: 'application',
    }).query({
      workspaceMember: {
        __args: { filter: { id: { eq: workspaceMemberId } } },
        name: { firstName: true, lastName: true },
      },
    });
    name =
      [workspaceMember?.name?.firstName, workspaceMember?.name?.lastName]
        .filter(Boolean)
        .join(' ') || '';
  } catch {
    name = '';
  }
  const resolved = name || `member ${workspaceMemberId.slice(0, 8)}`;
  nameCache.set(workspaceMemberId, {
    name: resolved,
    expiresAt: Date.now() + NAME_TTL_MS,
  });
  return resolved;
};

/**
 * Who to write on an audit event: the member's name when a person triggered the run (from the run context,
 * or from a record event's own actor fields), otherwise "API key" for a keyed route call or "application"
 * for scheduled and system work. The member id travels in the event detail so names can change later.
 */
export const describeActor = async (
  event: unknown,
  context?: RunContext | null,
): Promise<ActorDescription> => {
  const e = (event ?? {}) as Identified & { requestContext?: unknown };
  const workspaceMemberId =
    context?.workspaceMemberId ?? e.workspaceMemberId ?? null;
  if (workspaceMemberId)
    return {
      actor: await memberName(workspaceMemberId),
      actorMemberId: workspaceMemberId,
    };
  const userWorkspaceId = context?.userWorkspaceId ?? e.userWorkspaceId ?? null;
  if (userWorkspaceId)
    return {
      actor: `member ${userWorkspaceId.slice(0, 8)}`,
      actorMemberId: null,
    };
  return {
    actor: e.requestContext ? 'API key' : 'application',
    actorMemberId: null,
  };
};
