import { createHash, randomUUID } from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';

/**
 * A preview mints one of these; a commit redeems it. The token binds exactly what was previewed (the proposal,
 * the decision, the record versions it was computed against) to who previewed it, and expires. The server
 * holds no table of tokens: a redeemed token is recognised by the proposal no longer being open, so a replay
 * answers with the receipt already written rather than a second write.
 */
export type ConfirmationClaims = {
  kind: 'proposal-decision';
  proposalId: string;
  decision: 'ACCEPT' | 'REJECT';
  principal: string;
  proposalUpdatedAt: string;
  contractUpdatedAt: string;
};

export const CONFIRMATION_TTL_SECONDS = 600;

const key = (env: Record<string, string | undefined>): Uint8Array => {
  const secret =
    env.EVENT_LOG_SIGNING_SECRET?.trim() || env.ONLYOFFICE_JWT_SECRET?.trim();
  if (!secret)
    throw new Error(
      'EVENT_LOG_SIGNING_SECRET (or ONLYOFFICE_JWT_SECRET) is not configured. Set it under Settings > Apps > Twenty CLM > Variables.',
    );
  return new Uint8Array(
    createHash('sha256').update(`${secret}:twenty-clm-confirmation`).digest(),
  );
};

export const signConfirmation = (
  claims: ConfirmationClaims,
  env: Record<string, string | undefined> = process.env,
  ttlSeconds = CONFIRMATION_TTL_SECONDS,
): Promise<string> =>
  new SignJWT({ ...claims })
    .setProtectedHeader({ alg: 'HS256' })
    .setJti(randomUUID())
    .setIssuedAt()
    .setExpirationTime(`${ttlSeconds}s`)
    .sign(key(env));

export type ConfirmationFailure = 'expired' | 'invalid';

export const verifyConfirmation = async (
  token: string,
  env: Record<string, string | undefined> = process.env,
): Promise<
  | { ok: true; claims: ConfirmationClaims; expiresAt: string }
  | { ok: false; why: ConfirmationFailure }
> => {
  try {
    const { payload } = await jwtVerify(token, key(env), {
      algorithms: ['HS256'],
    });
    const c = payload as Partial<ConfirmationClaims> & { exp?: number };
    if (
      c.kind !== 'proposal-decision' ||
      !c.proposalId ||
      (c.decision !== 'ACCEPT' && c.decision !== 'REJECT') ||
      !c.principal ||
      !c.proposalUpdatedAt ||
      !c.contractUpdatedAt
    )
      return { ok: false, why: 'invalid' };
    return {
      ok: true,
      claims: {
        kind: 'proposal-decision',
        proposalId: c.proposalId,
        decision: c.decision,
        principal: c.principal,
        proposalUpdatedAt: c.proposalUpdatedAt,
        contractUpdatedAt: c.contractUpdatedAt,
      },
      expiresAt: new Date((c.exp ?? 0) * 1000).toISOString(),
    };
  } catch (error) {
    return {
      ok: false,
      why:
        (error as { code?: string }).code === 'ERR_JWT_EXPIRED'
          ? 'expired'
          : 'invalid',
    };
  }
};

/** Who is acting, for binding a token: the member behind the run, else the user, else "an API key" (all keys alike). */
export const principalOf = (
  event: unknown,
  context?: {
    workspaceMemberId?: string | null;
    userWorkspaceId?: string | null;
  } | null,
): string => {
  const e = (event ?? {}) as {
    workspaceMemberId?: string | null;
    userWorkspaceId?: string | null;
  };
  return (
    context?.workspaceMemberId ??
    e.workspaceMemberId ??
    context?.userWorkspaceId ??
    e.userWorkspaceId ??
    'api-key'
  );
};
