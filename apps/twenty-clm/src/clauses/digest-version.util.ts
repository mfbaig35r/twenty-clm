import { CoreApiClient } from 'twenty-client-sdk/core';

import {
  type DigestClause,
  type DigestParty,
  digestWithModel,
} from 'src/clauses/digest-version-with-model.util';
import { withModelLog } from 'src/clauses/model-call-log.util';
import { selectComplete } from 'src/clauses/type-version-clauses.util';
import {
  counterpartyByElimination,
  parseOurEntities,
  pickCitedClause,
  sameValue,
  verifyAgainstFacts,
  type Verification,
} from 'src/clauses/verify-proposal.util';
import { applyProposal } from 'src/extraction/apply-proposal.util';
import { mayAutoAccept } from 'src/extraction/auto-accept-rule.util';
import { isPlaceholderName } from 'src/extraction/counterparty-sanity.util';
import { FIELD_LABEL } from 'src/extraction/types';
import { currentContractValue } from 'src/utils/current-contract-value.util';
import { recordDocumentEvent } from 'src/utils/record-document-event.util';
import { PAGE, PAGE_INFO, pageAll } from 'src/utils/page-all.util';
import { notFoundAs } from 'src/utils/not-found-as.util';

export type DigestResult =
  | { status: 'off' }
  | { status: 'not-found' }
  | { status: 'no-clauses' }
  | {
      status: 'done';
      documentVersionId: string;
      intent: string;
      digestSentences: number;
      droppedSentences: number;
      proposed: {
        field: string;
        value: string;
        verification: Verification;
        autoAccepted: boolean;
      }[];
      unchanged: number;
      model: string;
    };

const FACT_TYPES = new Set([
  'PARTY',
  'DATE',
  'AMOUNT',
  'DURATION',
  'GOVERNING_LAW',
]);

/**
 * Digest one version and propose the contract fields it supports. Writes the digest and intent, creates
 * proposals (cross-checked against the facts in the cited clause), and under the auto-accept setting applies
 * verified, confident proposals into empty fields, recording that the app did it.
 */
export const digestVersion = async (
  documentVersionId: string,
  env: Record<string, string | undefined> = process.env,
  chosen = selectComplete(env),
): Promise<DigestResult> => {
  if (!chosen) return { status: 'off' };
  const client = new CoreApiClient({ runAs: 'application' });
  const { documentVersion } = await client
    .query({
      documentVersion: {
        __args: { filter: { id: { eq: documentVersionId } } },
        id: true,
        name: true,
        contractId: true,
      },
    })
    .catch((error) => notFoundAs(error, { documentVersion: null }));
  if (!documentVersion?.contractId) return { status: 'not-found' };
  const [{ documentClauses }, { documentEntities }, { contract }] =
    await Promise.all([
      pageAll((after) =>
        client
          .query({
            documentClauses: {
              __args: {
                filter: { documentVersionId: { eq: documentVersionId } },
                orderBy: [{ ordinal: 'AscNullsLast' }],
                first: PAGE,
                after,
              },
              edges: {
                node: {
                  id: true,
                  clausePath: true,
                  heading: true,
                  subject: true,
                  summary: true,
                  text: true,
                  clauseType: true,
                },
              },
              pageInfo: PAGE_INFO,
            },
          })
          .then((r) => r.documentClauses),
      ).then((edges) => ({ documentClauses: { edges } })),
      pageAll((after) =>
        client
          .query({
            documentEntities: {
              __args: {
                filter: { documentVersionId: { eq: documentVersionId } },
                first: PAGE,
                after,
              },
              edges: {
                node: {
                  documentClauseId: true,
                  entityType: true,
                  value: true,
                  normalizedValue: true,
                  entityRole: true,
                  aliases: true,
                },
              },
              pageInfo: PAGE_INFO,
            },
          })
          .then((r) => r.documentEntities),
      ).then((edges) => ({ documentEntities: { edges } })),
      client.query({
        contract: {
          __args: { filter: { id: { eq: documentVersion.contractId } } },
          id: true,
          name: true,
          contractType: true,
          effectiveDate: true,
          endDate: true,
          noticePeriodDays: true,
          autoRenew: true,
          governingLaw: true,
          value: { amountMicros: true, currencyCode: true },
          counterparty: { name: true },
          counterpartyContact: { name: { firstName: true, lastName: true } },
        },
      }),
    ]);
  if (!contract) return { status: 'not-found' };
  const clauseRows = (documentClauses?.edges ?? []).map((e) => e.node);
  if (clauseRows.length === 0) return { status: 'no-clauses' };
  const factsByClause = new Map<
    string,
    { entityType: string; value: string; normalizedValue: string }[]
  >();
  const parties: DigestParty[] = [];
  for (const { node } of documentEntities?.edges ?? []) {
    const t = node.entityType ?? '';
    if (t === 'PARTY')
      parties.push({
        name: node.normalizedValue || node.value || '',
        role: node.entityRole ?? '',
        aliases: (node.aliases ?? '').split(' | ').filter(Boolean),
      });
    if (FACT_TYPES.has(t) && node.documentClauseId)
      factsByClause.set(node.documentClauseId, [
        ...(factsByClause.get(node.documentClauseId) ?? []),
        {
          entityType: t,
          value: node.value ?? '',
          normalizedValue: node.normalizedValue ?? '',
        },
      ]);
  }
  const clauses: DigestClause[] = clauseRows.map((c) => ({
    clausePath: c.clausePath ?? '',
    heading: c.heading || null,
    subject: c.subject || null,
    summary: c.summary || null,
    text: c.text ?? '',
    clauseType: c.clauseType ?? 'OTHER',
    facts: (factsByClause.get(c.id) ?? []).map(
      (f) => `${f.entityType.toLowerCase()} ${f.normalizedValue || f.value}`,
    ),
  }));
  const ours = parseOurEntities(env.OUR_ENTITIES);
  const logged = withModelLog(chosen, {
    purpose: 'digest',
    contractId: contract.id,
    documentVersionId,
  });
  const digest = await digestWithModel(
    parties,
    ours.length ? [env.OUR_ENTITIES ?? ''] : [],
    clauses,
    logged.complete,
  );
  if (!digest)
    return {
      status: 'done',
      documentVersionId,
      intent: 'OTHER',
      digestSentences: 0,
      droppedSentences: 0,
      proposed: [],
      unchanged: 0,
      model: chosen.model,
    };

  await client.mutation({
    updateDocumentVersion: {
      __args: {
        id: documentVersionId,
        data: { documentIntent: digest.intent },
      },
      id: true,
    },
  });
  if (digest.digest)
    await client.mutation({
      updateContract: {
        __args: { id: contract.id, data: { digest: digest.digest } },
        id: true,
      },
    });

  // Counterparty by elimination from the resolved parties beats the model's guess.
  const byElimination = counterpartyByElimination(parties, ours);
  const fields = digest.fields.filter((f) => f.field !== 'counterpartyName');
  if (byElimination && !isPlaceholderName(byElimination.name))
    fields.push({
      field: 'counterpartyName',
      value: byElimination.name,
      clausePath: clauses[0].clausePath,
      quote: byElimination.name,
      confidence: 0.9,
    });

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
  const autoAccept =
    (env.AUTO_ACCEPT_PROPOSALS ?? 'false').trim().toLowerCase() === 'true';
  const floor = Number(env.AUTO_ACCEPT_MIN_CONFIDENCE ?? '0.8') || 0.8;
  const byPath = new Map<string, typeof clauseRows>();
  for (const c of clauseRows)
    byPath.set(c.clausePath ?? '', [
      ...(byPath.get(c.clausePath ?? '') ?? []),
      c,
    ]);
  const proposed: {
    field: string;
    value: string;
    verification: Verification;
    autoAccepted: boolean;
  }[] = [];
  let unchanged = 0;
  for (const f of fields) {
    const current = currentContractValue(contract, f.field);
    if (sameValue(current, f.value)) {
      unchanged += 1;
      continue;
    }
    if (open.has(`${f.field}=${f.value}`)) continue;
    const clause = pickCitedClause(
      (byPath.get(f.clausePath) ?? []).map((c) => ({
        ...c,
        text: c.text ?? '',
        factCount: (factsByClause.get(c.id) ?? []).length,
      })),
      f.quote,
    );
    const verification = clause
      ? verifyAgainstFacts(
          f.field,
          f.value,
          factsByClause.get(clause.id) ?? [],
          clause.text ?? '',
        )
      : 'UNVERIFIED';
    const canAuto =
      autoAccept &&
      mayAutoAccept(f.field, current, verification, f.confidence, floor, {
        intent: digest.intent,
        value: f.value,
      });
    const created = await client.mutation({
      createExtractionProposal: {
        __args: {
          data: {
            name: `${FIELD_LABEL[f.field]}: ${f.value}`,
            contractField: f.field,
            proposedValue: f.value,
            currentValue: current,
            confidence: f.confidence,
            quote: f.quote.slice(0, 1000),
            status: 'PROPOSED',
            provider: 'digest',
            model: chosen.model,
            verification,
            autoAccepted: false,
            contractId: contract.id,
            documentVersionId,
            documentClauseId: clause?.id ?? undefined,
          },
        },
        id: true,
      },
    });
    const proposalId = created.createExtractionProposal?.id;
    let autoAccepted = false;
    if (canAuto && proposalId) {
      const result = await applyProposal(
        client,
        contract.id,
        f.field,
        f.value,
        { createCompany: true, strict: true },
      ).catch((error: Error) => ({ error: error.message, status: 500 }));
      if (!('error' in result)) {
        autoAccepted = true;
        await client.mutation({
          updateExtractionProposal: {
            __args: {
              id: proposalId,
              data: {
                status: 'ACCEPTED',
                decidedAt: new Date().toISOString(),
                autoAccepted: true,
              },
            },
            id: true,
          },
        });
        await recordDocumentEvent({
          eventType: 'EXTRACTION_DECIDED',
          name: `Auto-accepted · ${FIELD_LABEL[f.field]}: ${f.value}`,
          actor: 'Twenty CLM (auto-accept)',
          contractId: contract.id,
          documentVersionId,
          detail: {
            proposalId,
            decision: 'ACCEPT',
            field: f.field,
            before: current,
            after: f.value,
            autoAccepted: true,
            verification,
            confidence: f.confidence,
            clausePath: f.clausePath,
          },
        });
      }
    }
    proposed.push({
      field: f.field,
      value: f.value,
      verification,
      autoAccepted,
    });
  }
  if (proposed.length > 0)
    await recordDocumentEvent({
      eventType: 'EXTRACTION_PROPOSED',
      name: `${proposed.length} value${proposed.length === 1 ? '' : 's'} proposed from the digest of ${documentVersion.name ?? 'a version'}`,
      actor: 'Twenty CLM',
      contractId: contract.id,
      documentVersionId,
      detail: {
        provider: 'digest',
        model: chosen.model,
        intent: digest.intent,
        proposed: proposed.map((p) => p.field),
        autoAccepted: proposed
          .filter((p) => p.autoAccepted)
          .map((p) => p.field),
        unchanged,
      },
    });
  return {
    status: 'done',
    documentVersionId,
    intent: digest.intent,
    digestSentences: digest.digest
      ? digest.digest.split(/(?<=[.!?])\s+/).length
      : 0,
    droppedSentences: digest.droppedSentences,
    proposed,
    unchanged,
    model: chosen.model,
  };
};
