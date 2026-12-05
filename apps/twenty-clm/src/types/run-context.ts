/** The second argument Twenty passes to every logic function handler: who, if anyone, triggered the run. */
export type RunContext = {
  workspaceId?: string;
  userWorkspaceId?: string | null;
  workspaceMemberId?: string | null;
  retryCount?: number;
  maxRetries?: number;
};
