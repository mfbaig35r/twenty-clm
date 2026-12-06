import { CoreApiClient } from 'twenty-client-sdk/core';

import { coerceProposedValue } from 'src/extraction/coerce-proposed-value.util';
import { counterpartyAutoAcceptable } from 'src/extraction/counterparty-sanity.util';
import { type ExtractableField } from 'src/extraction/types';

export type ApplyResult = { applied: Record<string, unknown> } | { error: string; status: number };

const norm = (s: string) => s.replace(/\s+/g, ' ').replace(/[.,]/g, '').trim().toLowerCase();

/**
 * Writes one accepted value into the contract. A counterparty name resolves to a Company: an exact or normalised
 * match by name, else, when `createCompany` is set, a new Company; otherwise the caller is told to create it.
 */
export const applyProposal = async (client: CoreApiClient, contractId: string, field: ExtractableField, value: string, options: { createCompany?: boolean; role?: string } = {}): Promise<ApplyResult> => {
  let applied: Record<string, unknown> = {};
  if (field === 'counterpartyName') {
    const { companies } = await client.query({ companies: { __args: { filter: { name: { ilike: `%${value.split(/[,(]/)[0].trim()}%` } }, first: 20 }, edges: { node: { id: true, name: true } } } });
    const candidates = (companies?.edges ?? []).map((e) => e.node);
    const match = candidates.find((c) => norm(c.name ?? '') === norm(value)) ?? (candidates.length === 1 ? candidates[0] : undefined);
    if (match) applied = { counterpartyId: match.id };
    else if (options.createCompany) {
      const sane = counterpartyAutoAcceptable(value, options.role ?? '');
      if (!sane.ok) return { error: sane.reason === 'person' ? `"${value}" reads as a person, not a company; place them as the counterparty contact instead.` : `"${value}" is a placeholder, not a party.`, status: 422 };
      const created = await client.mutation({ createCompany: { __args: { data: { name: value } }, id: true } });
      applied = { counterpartyId: created.createCompany?.id };
    } else return { error: `No company named "${value}" in the workspace. Create it, then accept again.`, status: 422 };
  } else {
    const coerced = coerceProposedValue(field, value);
    if ('error' in coerced) return { error: `Cannot apply ${field}: ${coerced.error}`, status: 422 };
    applied = coerced.patch;
  }
  await client.mutation({ updateContract: { __args: { id: contractId, data: applied }, id: true } });
  return { applied };
};
