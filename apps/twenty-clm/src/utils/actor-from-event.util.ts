type Identified = { userWorkspaceId?: string | null; workspaceMemberId?: string | null; userId?: string | null };

/** Who to attribute an event to: the calling user when the platform tells us, otherwise the app itself. */
export const actorFromEvent = (event: unknown, fallback = 'application'): string => {
  const e = (event ?? {}) as Identified;
  return e.workspaceMemberId ?? e.userWorkspaceId ?? e.userId ?? fallback;
};
