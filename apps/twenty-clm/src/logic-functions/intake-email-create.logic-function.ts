import { defineLogicFunction } from 'twenty-sdk/define';
import { CoreApiClient } from 'twenty-client-sdk/core';

import {
  cleanSubject,
  guessContractType,
} from 'src/utils/guess-contract-type.util';
import { recordDocumentEvent } from 'src/utils/record-document-event.util';
import { notFoundAs } from 'src/utils/not-found-as.util';
import { companiesAtDomain, senderDomain } from 'src/utils/sender-domain.util';

type Payload = { from?: string; subject?: string; text?: string };

/**
 * Creates the contract request an inbound email asked for. Routing to an owner and, for NDAs under the cap,
 * drafting and approval follow from the record-created triggers like any other request.
 */
const handler = async (event: unknown) => {
  const payload = ((event as { body?: Payload }).body ??
    event ??
    {}) as Payload;
  const subject = cleanSubject(payload.subject ?? '');
  const from = payload.from ?? 'unknown sender';
  const client = new CoreApiClient({ runAs: 'application' });

  // The sender's company, when the workspace knows one at exactly that domain, is offered, never linked: a From
  // header is forgeable, so the link waits for a person on the Counterparties screen.
  const domain = senderDomain(from);
  let candidate: { id: string; name: string } | null = null;
  let candidatesAtDomain = 0;
  if (domain) {
    const { companies } = await client
      .query({
        companies: {
          __args: {
            filter: {
              domainName: { primaryLinkUrl: { ilike: `%${domain}%` } },
            },
            first: 20,
          },
          edges: {
            node: {
              id: true,
              name: true,
              domainName: { primaryLinkUrl: true },
            },
          },
        },
      })
      .catch((error) => notFoundAs(error, { companies: null }));
    const exact = companiesAtDomain(
      (companies?.edges ?? []).map((e) => e.node),
      domain,
    );
    candidatesAtDomain = exact.length;
    if (exact.length === 1)
      candidate = { id: exact[0].id, name: exact[0].name ?? '' };
  }

  const created = await client.mutation({
    createContract: {
      __args: {
        data: {
          name: subject,
          contractType: guessContractType(`${subject}\n${payload.text ?? ''}`),
          status: 'REQUESTED',
          summary: [
            `Requested by email from ${from}.`,
            candidate
              ? `Possible counterparty: ${candidate.name} (company at ${domain}); confirm it on the contract before relying on it.`
              : candidatesAtDomain > 1
                ? `${candidatesAtDomain} companies share the sender's domain ${domain}; a person picks the counterparty.`
                : '',
            '',
            (payload.text ?? '').slice(0, 4000),
          ]
            .filter((line, i) => line || i === 2)
            .join('\n')
            .trim(),
        },
      },
      id: true,
      name: true,
      contractType: true,
    },
  });
  const contract = created.createContract;
  if (!contract) throw new Error('Contract could not be created');
  await recordDocumentEvent({
    eventType: 'REQUEST_RECEIVED',
    name: `Request received by email · ${contract.name ?? subject}`,
    actor: 'Email intake',
    contractId: contract.id,
    // The sender's address and the subject stay on the contract; the 7-year export carries only the domain.
    detail: {
      senderDomain: from.includes('@')
        ? from.split('@').pop()?.replace(/>.*$/, '')
        : null,
      subjectLength: (payload.subject ?? '').length,
      guessedType: contract.contractType,
      counterpartyCandidateId: candidate?.id ?? null,
      companiesAtSenderDomain: candidatesAtDomain,
    },
  });
  return {
    contractId: contract.id,
    name: contract.name,
    contractType: contract.contractType,
    counterpartyCandidate: candidate,
    companiesAtSenderDomain: candidatesAtDomain,
  };
};

export default defineLogicFunction({
  universalIdentifier: 'efe4fe7e-9abe-497d-bdb6-d555b26f0431',
  name: 'intake-email-create',
  description: 'Create a contract request from a verified inbound email',
  timeoutSeconds: 30,
  handler,
});
