import { useState } from 'react';
import { CoreApiClient } from 'twenty-client-sdk/core';
import { RestApiClient } from 'twenty-client-sdk/rest';
import { defineFrontComponent, PageLayoutType } from 'twenty-sdk/define';
import {
  enqueueSnackbar,
  useSelectedRecordIds,
} from 'twenty-sdk/front-component';
import { Callout } from 'twenty-ui/components/feedback';
import { IconCheck, IconRefresh, IconSparkles, IconX } from 'twenty-ui/icon';
import { Tag } from 'twenty-ui/primitives/data-display';
import { Button } from 'twenty-ui/primitives/input';
import { Card } from 'twenty-ui/primitives/surfaces';
import { Text } from 'twenty-ui/primitives/typography';
import { useTheme } from 'twenty-ui/theme';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';
import { CONTRACT_EXTRACTIONS_PANEL_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import { PanelHeader } from 'src/front-components/ui/panel-header';
import { PanelRoot } from 'src/front-components/ui/panel-root';
import { PanelState } from 'src/front-components/ui/panel-state';
import { RefreshButton } from 'src/front-components/ui/refresh-button';
import { SelectField } from 'src/front-components/ui/select-field';
import { useIsNarrow } from 'src/front-components/ui/use-is-narrow';
import { useRefresh } from 'src/front-components/ui/use-refresh';
import { routeErrorMessage } from 'src/front-components/utils/route-error-message.util';

type ProposalRow = {
  id: string;
  name: string;
  contractField: string;
  proposedValue: string;
  currentValue: string;
  confidence: number | null;
  quote: string;
  status: string | null;
  provider: string;
  model: string;
  documentVersion: { name: string } | null;
  documentClause: { clausePath: string; heading: string } | null;
  verification: string | null;
  autoAccepted: boolean | null;
  createdAt: string;
};
type VersionOption = { id: string; name: string; source: string | null };
type DigestFailure = { error: string; ms: number; at: string };
type ExtractionsData = {
  rows: ProposalRow[];
  versions: VersionOption[];
  digest: string;
  digestFailure: DigestFailure | null;
};

const LABEL: Record<string, string> = {
  name: 'Title',
  contractType: 'Type',
  counterpartyName: 'Counterparty',
  effectiveDate: 'Effective date',
  endDate: 'End date',
  noticePeriodDays: 'Notice period (days)',
  autoRenew: 'Auto-renews',
  governingLaw: 'Governing law',
  value: 'Value',
  status: 'Status',
};
const confidenceColor = (c: number | null): 'green' | 'yellow' | 'gray' =>
  c === null ? 'gray' : c >= 0.7 ? 'green' : c >= 0.5 ? 'yellow' : 'gray';

const load = async (contractId: string): Promise<ExtractionsData> => {
  const client = new CoreApiClient();
  const [
    { extractionProposals },
    { documentVersions },
    { contract },
    { documentEvents },
  ] = await Promise.all([
    client.query({
      extractionProposals: {
        __args: {
          filter: { contractId: { eq: contractId } },
          orderBy: [{ createdAt: 'DescNullsLast' }],
          first: 100,
        },
        edges: {
          node: {
            id: true,
            name: true,
            contractField: true,
            proposedValue: true,
            currentValue: true,
            confidence: true,
            quote: true,
            status: true,
            provider: true,
            model: true,
            createdAt: true,
            documentVersion: { name: true },
            documentClause: { clausePath: true, heading: true },
            verification: true,
            autoAccepted: true,
          },
        },
      },
    }),
    client.query({
      documentVersions: {
        __args: {
          filter: { contractId: { eq: contractId } },
          orderBy: [{ versionNumber: 'DescNullsLast' }],
          first: 30,
        },
        edges: { node: { id: true, name: true, source: true } },
      },
    }),
    client.query({
      contract: {
        __args: { filter: { id: { eq: contractId } } },
        digest: true,
      },
    }),
    client.query({
      documentEvents: {
        __args: {
          filter: {
            contractId: { eq: contractId },
            eventType: { eq: 'MODEL_CALL' },
          },
          orderBy: [{ occurredAt: 'DescNullsLast' }],
          first: 30,
        },
        edges: { node: { occurredAt: true, detail: true } },
      },
    }),
  ]);
  // The newest digest call, so a failed one (a model timeout on a long document) is visible instead of a silent gap.
  let digestFailure: DigestFailure | null = null;
  for (const { node } of documentEvents?.edges ?? []) {
    try {
      const d = JSON.parse(node.detail ?? '{}') as {
        purpose?: string;
        ok?: boolean;
        error?: string;
        ms?: number;
      };
      if (d.purpose !== 'digest') continue;
      if (d.ok === false)
        digestFailure = {
          error: d.error ?? 'unknown error',
          ms: d.ms ?? 0,
          at: node.occurredAt ?? '',
        };
      break;
    } catch {
      /* malformed detail: ignore */
    }
  }
  return {
    rows: (extractionProposals?.edges ?? []).map((e) => e.node as ProposalRow),
    versions: (documentVersions?.edges ?? []).map(
      (e) => e.node as VersionOption,
    ),
    digest: contract?.digest ?? '',
    digestFailure,
  };
};

/** The digest with its "[§1.2]" citations rendered as chips. */
const Digest = ({ text }: { text: string }) => {
  const theme = useTheme();
  return (
    <Text size="sm" style={{ lineHeight: theme.text.lineHeight.lg }}>
      {text.split(/(\[§[^\]]*\])/g).map((part, i) =>
        /^\[§/.test(part) ? (
          <Tag key={i} color="gray" variant="soft">
            {part.slice(1, -1)}
          </Tag>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </Text>
  );
};

/** Review tab: values a provider read from a document, each beside the current value, accepted or rejected one click at a time. */
const ContractExtractionsPanel = () => {
  const theme = useTheme();
  const selectedIds = useSelectedRecordIds();
  const contractId = selectedIds.length === 1 ? selectedIds[0] : null;
  const narrow = useIsNarrow();
  const [chosenVersionId, setChosenVersionId] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [off, setOff] = useState<string | null>(null);

  const { data, error, loading, refresh } = useRefresh(
    contractId ? () => load(contractId) : null,
    [contractId],
  );
  const versions = data?.versions ?? [];
  // Follows the latest version until the reader picks another one.
  const versionId =
    chosenVersionId && versions.some((v) => v.id === chosenVersionId)
      ? chosenVersionId
      : (versions[0]?.id ?? null);

  if (contractId === null) {
    return (
      <PanelRoot>
        <Callout
          status="info"
          title="Open one contract"
          description="Proposals are shown for a single contract record."
          fullWidth
        />
      </PanelRoot>
    );
  }

  const propose = async () => {
    if (!versionId) return;
    setBusy('propose');
    try {
      const r = await new RestApiClient().post<{
        proposed: unknown[];
        unchanged: number;
        provider: string;
      }>('/s/extractions/propose', { documentVersionId: versionId });
      setOff(null);
      await enqueueSnackbar({
        message: `${r.proposed.length} proposal${r.proposed.length === 1 ? '' : 's'} from ${r.provider}${r.unchanged ? `, ${r.unchanged} already matched` : ''}`,
        variant: 'success',
      });
      await refresh();
    } catch (e) {
      const message = (e as Error).message;
      if (/Extraction is off/.test(message)) setOff(message);
      else
        await enqueueSnackbar({
          message: 'Could not extract from the document',
          detailedMessage: message,
          variant: 'error',
        });
    } finally {
      setBusy(null);
    }
  };

  const retryDigest = async () => {
    const latest = versions[0]?.id;
    if (!latest) return;
    setBusy('digest');
    try {
      const r = await new RestApiClient().post<{
        status: string;
        proposed?: unknown[];
      }>('/s/contracts/digest', { documentVersionId: latest });
      await enqueueSnackbar({
        message:
          r.status === 'done'
            ? `Digest written${r.proposed?.length ? `, ${r.proposed.length} proposal${r.proposed.length === 1 ? '' : 's'}` : ''}`
            : `Digest: ${r.status}`,
        variant: r.status === 'done' ? 'success' : 'warning',
      });
      await refresh();
    } catch (e) {
      await enqueueSnackbar({
        message: 'Could not write the digest',
        detailedMessage: routeErrorMessage(e),
        variant: 'error',
      });
    } finally {
      setBusy(null);
    }
  };

  const decide = async (row: ProposalRow, decision: 'ACCEPT' | 'REJECT') => {
    setBusy(`${decision}:${row.id}`);
    try {
      await new RestApiClient().post('/s/extractions/decide', {
        proposalId: row.id,
        decision,
      });
      const field = LABEL[row.contractField] ?? row.contractField;
      await enqueueSnackbar({
        message:
          decision === 'ACCEPT'
            ? `${field} set to ${row.proposedValue}`
            : `${field} proposal rejected`,
        variant: decision === 'ACCEPT' ? 'success' : 'info',
      });
      await refresh();
    } catch (e) {
      await enqueueSnackbar({
        message: 'Could not record the decision',
        detailedMessage: routeErrorMessage(e),
        variant: 'error',
      });
    } finally {
      setBusy(null);
    }
  };

  const renderRow = (row: ProposalRow, withActions: boolean) => (
    <Card.Content
      key={row.id}
      divider
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: theme.spacing['1'],
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: theme.spacing['2'],
          flexWrap: 'wrap',
        }}
      >
        <Text weight="medium">
          {LABEL[row.contractField] ?? row.contractField}
        </Text>
        <Tag color={confidenceColor(row.confidence)}>
          {row.confidence === null
            ? 'confidence unknown'
            : `${Math.round(row.confidence * 100)}% confidence`}
        </Tag>
        {row.verification === 'VERIFIED' && (
          <Tag color="green">Verified in clause</Tag>
        )}
        {row.verification === 'UNVERIFIED' && (
          <Tag color="orange">Not found in clause</Tag>
        )}
        {row.status && row.status !== 'PROPOSED' && (
          <Tag color={row.status === 'ACCEPTED' ? 'green' : 'gray'}>
            {row.status === 'ACCEPTED'
              ? row.autoAccepted
                ? 'Auto-accepted'
                : 'Accepted'
              : 'Rejected'}
          </Tag>
        )}
        <div style={{ flex: 1 }} />
        {withActions && (
          <>
            <Button
              size="sm"
              variant="solid"
              color="success"
              startIcon={<IconCheck size={14} />}
              loading={busy === `ACCEPT:${row.id}`}
              disabled={busy !== null}
              onClick={() => void decide(row, 'ACCEPT')}
            >
              Accept
            </Button>
            <Button
              size="sm"
              variant="outline"
              startIcon={<IconX size={14} />}
              loading={busy === `REJECT:${row.id}`}
              disabled={busy !== null}
              onClick={() => void decide(row, 'REJECT')}
            >
              Reject
            </Button>
          </>
        )}
      </div>
      <Text size="sm">
        {row.currentValue ? `${row.currentValue} → ` : 'empty → '}
        <strong>{row.proposedValue}</strong>
      </Text>
      {row.quote && (
        <Text size="xs" color="light">
          “{row.quote}” ·{' '}
          {row.documentClause
            ? `clause ${row.documentClause.clausePath}${row.documentClause.heading ? ` ${row.documentClause.heading}` : ''} · `
            : ''}
          {row.documentVersion?.name ?? 'version'} · {row.provider} {row.model}
        </Text>
      )}
    </Card.Content>
  );

  return (
    <PanelRoot>
      <PanelHeader
        title="Extraction review"
        description="Values read from a document by the configured provider, beside what the contract holds now. Nothing is written until you accept it, and every decision is recorded."
        actions={
          <>
            <RefreshButton
              onClick={() => void refresh()}
              loading={loading}
              disabled={busy !== null}
            />
            <SelectField
              ariaLabel="Version to read"
              size="sm"
              width={narrow ? '100%' : 260}
              value={versionId}
              onValueChange={setChosenVersionId}
              items={versions.map((v) => ({
                value: v.id,
                label: `${v.name}${v.source ? ` (${v.source.toLowerCase()})` : ''}`,
              }))}
              placeholder="Pick a version"
              disabled={versions.length === 0}
            />
            <Button
              size="sm"
              variant="solid"
              color="accent"
              startIcon={<IconSparkles size={14} />}
              loading={busy === 'propose'}
              disabled={busy !== null || !versionId}
              onClick={() => void propose()}
            >
              Extract
            </Button>
          </>
        }
      />
      {off && (
        <Callout
          status="info"
          title="Extraction is switched off"
          description="An administrator chooses a provider under Settings > Apps > Twenty CLM > Setup, AI extraction: Built-in heuristics (nothing leaves the server), or Anthropic or OpenAI with an API key."
          fullWidth
        />
      )}
      <PanelState
        data={data}
        error={error}
        errorTitle="Could not load proposals"
        isEmpty={(d) =>
          d.rows.length === 0 && !d.digest && !d.digestFailure && !off
        }
        emptyTitle="No proposals yet"
        emptyDescription="Counterparty and migrated versions are read automatically when a provider is configured. Pick a version and press Extract to run it now."
      >
        {({ rows, digest, digestFailure }) => {
          const open = rows.filter((r) => r.status === 'PROPOSED');
          const decided = rows.filter((r) => r.status !== 'PROPOSED');
          return (
            <>
              {digestFailure && !digest && (
                <Callout
                  status="warning"
                  title="The digest of the latest document failed at the model"
                  description={`${digestFailure.error}${digestFailure.ms ? ` after ${(digestFailure.ms / 1000).toFixed(0)} s` : ''}. Long documents can outrun the model's time limit; a retry sends the same clauses again.`}
                  fullWidth
                  action={
                    <Button
                      size="sm"
                      variant="outline"
                      startIcon={<IconRefresh size={14} />}
                      loading={busy === 'digest'}
                      disabled={busy !== null}
                      onClick={() => void retryDigest()}
                    >
                      Retry the digest
                    </Button>
                  }
                />
              )}
              {digest && (
                <Card.Root fullWidth>
                  <Card.Content
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: theme.spacing['1'],
                    }}
                  >
                    <Text size="xs" color="light">
                      Digest of the latest document, written by the model from
                      the clause summaries; each sentence cites its clauses.
                    </Text>
                    <Digest text={digest} />
                  </Card.Content>
                </Card.Root>
              )}
              {rows.length === 0 && !off && (
                <Callout
                  status="info"
                  title="No proposals yet"
                  description="Counterparty and migrated versions are read automatically when a provider is configured. Pick a version and press Extract to run it now."
                  fullWidth
                />
              )}
              {open.length > 0 && (
                <Card.Root fullWidth>
                  {open.map((row) => renderRow(row, true))}
                </Card.Root>
              )}
              {decided.length > 0 && (
                <>
                  <Text size="xs" color="light">
                    Decided
                  </Text>
                  <Card.Root fullWidth>
                    {decided.map((row) => renderRow(row, false))}
                  </Card.Root>
                </>
              )}
            </>
          );
        }}
      </PanelState>
    </PanelRoot>
  );
};

export default defineFrontComponent({
  universalIdentifier: CONTRACT_EXTRACTIONS_PANEL_UNIVERSAL_IDENTIFIER,
  name: 'contract-extractions-panel',
  description:
    'Review values proposed from a document and accept or reject each one',
  component: ContractExtractionsPanel,
  widgetAvailability: {
    pageLayoutType: PageLayoutType.RECORD_PAGE,
    objectUniversalIdentifiers: [CLM_OBJECT.contract],
  },
});
