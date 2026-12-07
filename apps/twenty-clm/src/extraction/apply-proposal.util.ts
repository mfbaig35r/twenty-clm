import { CoreApiClient } from 'twenty-client-sdk/core';

import { coerceProposedValue } from 'src/extraction/coerce-proposed-value.util';
import {
  counterpartyAutoAcceptable,
  isPlaceholderName,
  looksLikePerson,
} from 'src/extraction/counterparty-sanity.util';
import { type ExtractableField } from 'src/extraction/types';
import { escapeLike } from 'src/utils/escape-like.util';
import { normaliseText } from 'src/utils/normalise-text.util';

export type ApplyResult =
  { applied: Record<string, unknown> } | { error: string; status: number };

/** Names match without punctuation as well as case: "Acme, Inc." is "Acme Inc". Looser than normaliseText on purpose. */
const nameKey = (s: string) => normaliseText(s.replace(/[.,]/g, ''));

/**
 * Writes one accepted value into the contract. A counterparty name resolves to a Company: an exact or normalised
 * match by name (exact only under `strict`, the automatic path), else, when `createCompany` is set, a new
 * Company; otherwise the caller is told to create it.
 */
export const applyProposal = async (
  client: CoreApiClient,
  contractId: string,
  field: ExtractableField,
  value: string,
  options: { createCompany?: boolean; role?: string; strict?: boolean } = {},
): Promise<ApplyResult> => {
  let applied: Record<string, unknown> = {};
  if (
    field === 'counterpartyName' &&
    !isPlaceholderName(value) &&
    looksLikePerson(value, options.role ?? '')
  ) {
    // An individual is the counterparty contact, not a Company. Match by name, else create the Person.
    const parts = value
      .replace(/,\s*(jr|sr|ii|iii|iv)\.?$/i, '')
      .trim()
      .split(/\s+/);
    const firstName = parts.slice(0, -1).join(' ') || parts[0];
    const lastName = parts.length > 1 ? parts[parts.length - 1] : '';
    const { people } = await client.query({
      people: {
        __args: {
          filter: {
            name: {
              firstName: { ilike: firstName },
              lastName: { ilike: lastName || '%' },
            },
          },
          first: 5,
        },
        edges: {
          node: { id: true, name: { firstName: true, lastName: true } },
        },
      },
    });
    const match = (people?.edges ?? [])
      .map((e) => e.node)
      .find(
        (p) =>
          nameKey(`${p.name?.firstName ?? ''} ${p.name?.lastName ?? ''}`) ===
          nameKey(`${firstName} ${lastName}`),
      );
    let personId = match?.id;
    if (!personId) {
      if (!options.createCompany)
        return {
          error: `No person named "${value}" in the workspace. Create them, then accept again.`,
          status: 422,
        };
      const created = await client.mutation({
        createPerson: {
          __args: { data: { name: { firstName, lastName } } },
          id: true,
        },
      });
      personId = created.createPerson?.id;
    }
    applied = { counterpartyContactId: personId };
  } else if (field === 'counterpartyName') {
    const { companies } = await client.query({
      companies: {
        __args: {
          filter: {
            name: { ilike: `%${escapeLike(value.split(/[,(]/)[0].trim())}%` },
          },
          first: 20,
        },
        edges: { node: { id: true, name: true } },
      },
    });
    const candidates = (companies?.edges ?? []).map((e) => e.node);
    // A single substring hit is enough when a person is deciding; the automatic path takes only an exact match,
    // or "Plug" would land on the one company whose name contains it.
    const match =
      candidates.find((c) => nameKey(c.name ?? '') === nameKey(value)) ??
      (!options.strict && candidates.length === 1 ? candidates[0] : undefined);
    if (match) applied = { counterpartyId: match.id };
    else if (options.createCompany) {
      const sane = counterpartyAutoAcceptable(value, options.role ?? '');
      if (!sane.ok)
        return {
          error:
            sane.reason === 'person'
              ? `"${value}" reads as a person, not a company; place them as the counterparty contact instead.`
              : `"${value}" is a placeholder, not a party.`,
          status: 422,
        };
      const created = await client.mutation({
        createCompany: { __args: { data: { name: value } }, id: true },
      });
      applied = { counterpartyId: created.createCompany?.id };
    } else
      return {
        error: `No company named "${value}" in the workspace. Create it, then accept again.`,
        status: 422,
      };
  } else {
    const coerced = coerceProposedValue(field, value);
    if ('error' in coerced)
      return { error: `Cannot apply ${field}: ${coerced.error}`, status: 422 };
    applied = coerced.patch;
  }
  await client.mutation({
    updateContract: { __args: { id: contractId, data: applied }, id: true },
  });
  return { applied };
};
