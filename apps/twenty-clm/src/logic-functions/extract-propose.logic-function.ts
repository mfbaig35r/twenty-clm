import { defineLogicFunction } from 'twenty-sdk/define';
import { Response } from 'twenty-sdk/logic-function';
import { CoreApiClient } from 'twenty-client-sdk/core';

import {
  focusTextFromClauses,
  locateQuote,
  type ClauseForExtraction,
} from 'src/clauses/clauses-for-extraction.util';
import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';
import { selectProvider } from 'src/extraction/select-provider';
import { selectComplete } from 'src/clauses/type-version-clauses.util';
import { FIELD_LABEL } from 'src/extraction/types';
import { type RunContext } from 'src/types/run-context';
import {
  assertCallerCanUpdate,
  CallerForbiddenError,
  forbiddenResponse,
} from 'src/utils/assert-caller-can-update.util';
import { currentContractValue } from 'src/utils/current-contract-value.util';
import { describeActor } from 'src/utils/describe-actor.util';
import { recordDocumentEvent } from 'src/utils/record-document-event.util';
import { routeBody } from 'src/utils/route-body.util';
import { PAGE, PAGE_INFO, pageAll } from 'src/utils/page-all.util';
import { notFoundAs } from 'src/utils/not-found-as.util';

type CreatedEvent = {
  recordId?: string;
  properties?: { after?: { id?: string; source?: string } };
};
type RouteInput = { documentVersionId?: string };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
const AUTO_SOURCES = ['COUNTERPARTY', 'MIGRATION'];

/**
 * AI-1. Reads a version's text through the configured provider and writes Extraction Proposals beside the
 * contract's current values. Runs on demand (POST /s/extractions/propose) and automatically when a
 * counterparty or migrated version arrives. Never touches a contract field: that takes a person, in
 * extraction-decide.
 */
const handler = async (event: unknown, context?: RunContext) => {
  const asEvent = event as CreatedEvent;
  const fromEvent = Boolean(asEvent.recordId);
  const documentVersionId =
    asEvent.recordId ??
    asEvent.properties?.after?.id ??
    routeBody<RouteInput>(event).documentVersionId;
  if (!documentVersionId)
    return json({ error: 'documentVersionId is required' }, 400);

  const provider = selectProvider();
  if (!provider)
    return fromEvent
      ? { skipped: 'AI_PROVIDER is off' }
      : json(
          {
            error:
              'Extraction is off. Set AI_PROVIDER to stub or anthropic under Settings > Apps > Twenty CLM > Variables.',
          },
          409,
        );
  // On a created version, the clause layer's digest pass proposes the same fields from the clauses when a model is
  // configured; two writers deduping against the same snapshot of open proposals wrote duplicates. The event path
  // therefore runs only for the built-in provider; the route (the Extract button) always runs.
  if (fromEvent && selectComplete())
    return {
      skipped:
        'the digest pass proposes from the clauses when a model is configured',
    };

  const client = new CoreApiClient({ runAs: 'application' });
  const { documentVersion } = await client
    .query({
      documentVersion: {
        __args: { filter: { id: { eq: documentVersionId } } },
        id: true,
        name: true,
        fileName: true,
        source: true,
        extractedText: true,
        contractId: true,
      },
    })
    .catch((error) => notFoundAs(error, { documentVersion: null }));
  if (!documentVersion?.contractId)
    return json({ error: 'Document version not found' }, 404);
  if (fromEvent && !AUTO_SOURCES.includes(documentVersion.source ?? ''))
    return {
      skipped: `source ${documentVersion.source} is not extracted automatically`,
    };
  if (!fromEvent) {
    try {
      await assertCallerCanUpdate(
        event as { userWorkspaceId?: string | null },
        'contract',
        documentVersion.contractId,
        context,
      );
    } catch (error) {
      if (error instanceof CallerForbiddenError)
        return forbiddenResponse(error);
      throw error;
    }
  }
  // When the version has been cut into clauses, read the clauses that carry these values rather than the whole
  // document, and cite the clause on each proposal. Versions without clauses fall back to the extracted text.
  const documentClauses = {
    edges: await pageAll((after) =>
      client
        .query({
          documentClauses: {
            __args: {
              filter: { documentVersionId: { eq: documentVersion.id } },
              orderBy: [{ ordinal: 'AscNullsLast' }],
              first: PAGE,
              after,
            },
            edges: {
              node: {
                id: true,
                clausePath: true,
                clauseType: true,
                ordinal: true,
                text: true,
              },
            },
            pageInfo: PAGE_INFO,
          },
        })
        .then((r) => r.documentClauses),
    ),
  };
  const clauses: ClauseForExtraction[] = (documentClauses?.edges ?? []).map(
    (e) => e.node as ClauseForExtraction,
  );
  const text =
    clauses.length > 0
      ? focusTextFromClauses(clauses)
      : (documentVersion.extractedText ?? '');
  if (text.trim().length < 20)
    return fromEvent
      ? { skipped: 'no text extracted from this version' }
      : json({ error: 'This version has no extractable text' }, 422);

  const { contract } = await client.query({
    contract: {
      __args: { filter: { id: { eq: documentVersion.contractId } } },
      id: true,
      name: true,
      effectiveDate: true,
      endDate: true,
      noticePeriodDays: true,
      autoRenew: true,
      governingLaw: true,
      value: { amountMicros: true, currencyCode: true },
      counterparty: { name: true },
    },
  });
  if (!contract) return json({ error: 'Contract not found' }, 404);

  const extractionProposals = {
    edges: await pageAll((after) =>
      client
        .query({
          extractionProposals: {
            __args: {
              filter: {
                contractId: { eq: contract.id },
                status: { eq: 'PROPOSED' },
              },
              first: PAGE,
              after,
            },
            edges: { node: { contractField: true, proposedValue: true } },
            pageInfo: PAGE_INFO,
          },
        })
        .then((r) => r.extractionProposals),
    ),
  };
  const open = new Set(
    (extractionProposals?.edges ?? []).map(
      (e) => `${e.node.contractField}=${e.node.proposedValue}`,
    ),
  );

  const proposals = await provider.extract(text);
  const created: { field: string; value: string; confidence: number }[] = [];
  let unchanged = 0;
  for (const proposal of proposals) {
    const current = currentContractValue(contract, proposal.field);
    if (current.trim().toLowerCase() === proposal.value.trim().toLowerCase()) {
      unchanged += 1;
      continue;
    }
    if (open.has(`${proposal.field}=${proposal.value}`)) continue;
    await client.mutation({
      createExtractionProposal: {
        __args: {
          data: {
            name: `${FIELD_LABEL[proposal.field]}: ${proposal.value}`,
            contractField: proposal.field,
            proposedValue: proposal.value,
            currentValue: current,
            confidence: proposal.confidence,
            quote: proposal.quote.slice(0, 1000),
            status: 'PROPOSED',
            provider: provider.name,
            model: provider.model,
            contractId: contract.id,
            documentVersionId: documentVersion.id,
            documentClauseId: locateQuote(clauses, proposal.quote) ?? undefined,
          },
        },
        id: true,
      },
    });
    created.push({
      field: proposal.field,
      value: proposal.value,
      confidence: proposal.confidence,
    });
  }

  if (created.length > 0) {
    await recordDocumentEvent({
      eventType: 'EXTRACTION_PROPOSED',
      name: `${created.length} value${created.length === 1 ? '' : 's'} proposed from ${documentVersion.name ?? 'a version'}`,
      ...(await describeActor(event, context)),
      contractId: contract.id,
      documentVersionId: documentVersion.id,
      detail: {
        provider: provider.name,
        model: provider.model,
        proposed: created.map((c) => c.field),
        unchanged,
        readFrom: clauses.length > 0 ? 'clauses' : 'text',
      },
    });
  }
  return {
    documentVersionId: documentVersion.id,
    provider: provider.name,
    model: provider.model,
    readFrom: clauses.length > 0 ? 'clauses' : 'text',
    proposed: created,
    unchanged,
  };
};

export default defineLogicFunction({
  universalIdentifier: '7bec0992-a1b0-4f4b-834b-c0cfcbe8b89e',
  name: 'extract-propose',
  description:
    'Propose contract field values from a document version through the configured AI provider',
  timeoutSeconds: 120,
  handler,
  eventTriggerSettings: {
    on: 'recordEvent',
    objectUniversalIdentifier: CLM_OBJECT.documentVersion,
    action: 'created',
  },
  httpRouteTriggerSettings: {
    path: '/extractions/propose',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
