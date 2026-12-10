import { useState } from 'react';
import { CoreApiClient } from 'twenty-client-sdk/core';
import { RestApiClient } from 'twenty-client-sdk/rest';
import { defineFrontComponent, PageLayoutType } from 'twenty-sdk/define';
import {
  copyToClipboard,
  enqueueSnackbar,
  useSelectedRecordIds,
} from 'twenty-sdk/front-component';
import { Callout } from 'twenty-ui/components/feedback';
import { IconCopy, IconEdit } from 'twenty-ui/icon';
import { Tag } from 'twenty-ui/primitives/data-display';
import { Button } from 'twenty-ui/primitives/input';
import { Text } from 'twenty-ui/primitives/typography';
import { useTheme } from 'twenty-ui/theme';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';
import { CONTRACT_EDITOR_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import { PanelHeader } from 'src/front-components/ui/panel-header';
import { PanelRoot } from 'src/front-components/ui/panel-root';
import { PanelState } from 'src/front-components/ui/panel-state';
import { RefreshButton } from 'src/front-components/ui/refresh-button';
import { SelectField } from 'src/front-components/ui/select-field';
import { useIsNarrow } from 'src/front-components/ui/use-is-narrow';
import { useRefresh } from 'src/front-components/ui/use-refresh';

type VersionOption = {
  id: string;
  name: string;
  versionNumber: number | null;
  fileName: string;
  isLocked: boolean;
};
type Session = {
  standaloneUrl: string;
  shellUrl: string;
  readOnly: boolean;
  compareCandidates?: string[];
};

const loadVersionOptions = async (
  contractId: string,
): Promise<VersionOption[]> => {
  const { documentVersions } = await new CoreApiClient().query({
    documentVersions: {
      __args: {
        filter: { contractId: { eq: contractId } },
        orderBy: [{ versionNumber: 'DescNullsLast' }],
        first: 50,
      },
      edges: {
        node: {
          id: true,
          name: true,
          versionNumber: true,
          fileName: true,
          isLocked: true,
        },
      },
    },
  });

  return (documentVersions?.edges ?? []).map(
    (edge) => edge.node as VersionOption,
  );
};

/**
 * Editor tab: pick a version and get a link that opens it in OnlyOffice. Every save on the server side
 * lands as a new Document Version; the editor never writes to the version it opened.
 * Why a link and not an iframe: Twenty sandboxes front-component iframes and their popups to a null origin,
 * which breaks OnlyOffice's own same-origin requests. Page-layout IFRAME widgets are not sandboxed but
 * cannot carry the record id. Upstream candidates for Twenty: templated IFRAME urls, or
 * allow-popups-to-escape-sandbox on front components.
 */
const ContractEditor = () => {
  const theme = useTheme();
  const selectedIds = useSelectedRecordIds();
  const contractId = selectedIds.length === 1 ? selectedIds[0] : null;
  const narrow = useIsNarrow();
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [opening, setOpening] = useState(false);

  const {
    data: versions,
    error,
    loading,
    refresh,
  } = useRefresh(contractId ? () => loadVersionOptions(contractId) : null, [
    contractId,
  ]);
  // Follows the latest version until the reader picks another one.
  const selectedId =
    chosenId && versions?.some((v) => v.id === chosenId)
      ? chosenId
      : (versions?.[0]?.id ?? null);
  const selected = versions?.find((v) => v.id === selectedId) ?? null;

  if (contractId === null) {
    return (
      <PanelRoot>
        <Callout
          status="info"
          title="Open one contract"
          description="The editor opens versions of a single contract record."
          fullWidth
        />
      </PanelRoot>
    );
  }

  const open = async () => {
    if (!selectedId) return;
    setOpening(true);
    try {
      setSession(
        await new RestApiClient().post<Session>('/s/editor/session', {
          documentVersionId: selectedId,
        }),
      );
    } catch (openError) {
      await enqueueSnackbar({
        message: 'Could not open the editor',
        detailedMessage: (openError as Error).message,
        variant: 'error',
      });
    } finally {
      setOpening(false);
    }
  };

  const copyLink = async () => {
    if (!session) return;
    await copyToClipboard(session.standaloneUrl);
    await enqueueSnackbar({
      message: 'Editor link copied. Paste it into a new browser tab.',
      variant: 'success',
    });
  };

  return (
    <PanelRoot>
      <PanelHeader
        title="Browser editor"
        description="Opens the chosen version in OnlyOffice with Track Changes on. Every save there becomes a new version here."
        actions={
          <>
            <SelectField
              ariaLabel="Version to open"
              size="sm"
              width={narrow ? '100%' : 300}
              value={selectedId}
              onValueChange={(v) => {
                setChosenId(v);
                setSession(null);
              }}
              items={(versions ?? []).map((version) => ({
                value: version.id,
                label: `${version.name}${version.isLocked ? ' (signed, read-only)' : ''}`,
              }))}
              placeholder={
                versions && versions.length === 0
                  ? 'No versions yet'
                  : 'Choose a version'
              }
              disabled={!versions || versions.length === 0}
            />
            {selected?.isLocked && <Tag color="green">Read-only</Tag>}
            <RefreshButton onClick={() => void refresh()} loading={loading}>
              Refresh versions
            </RefreshButton>
            <Button
              size="sm"
              variant="solid"
              color="accent"
              startIcon={<IconEdit size={14} />}
              loading={opening}
              disabled={!selectedId}
              onClick={() => void open()}
            >
              {session ? 'New editor link' : 'Open in editor'}
            </Button>
          </>
        }
      />
      <PanelState
        data={versions}
        error={error}
        errorTitle="Could not load versions"
        isEmpty={(rows) => rows.length === 0}
        emptyTitle="Nothing to edit yet"
        emptyDescription="Upload a first version on the Versions tab, then open it here."
        rows={1}
      >
        {() =>
          session ? (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: theme.spacing['2'],
              }}
            >
              <Callout
                status="info"
                title="Editor link ready (valid for 10 minutes)"
                description="Twenty keeps app panels in a sandbox, so the editor opens in its own browser tab. Copy the link and paste it into a new tab. Every save there becomes a new version here."
                fullWidth
                action={
                  <Button
                    size="sm"
                    variant="outline"
                    startIcon={<IconCopy size={14} />}
                    onClick={() => void copyLink()}
                  >
                    Copy editor link
                  </Button>
                }
              />
              <Text size="xs" color="light" truncate>
                {session.standaloneUrl}
              </Text>
              {session.compareCandidates &&
                session.compareCandidates.length > 0 && (
                  <Text size="xs" color="light">
                    Compare inside the editor: Collaboration, then Compare, then
                    Document from storage, and pick one of{' '}
                    {session.compareCandidates.length} earlier version
                    {session.compareCandidates.length === 1 ? '' : 's'}.
                  </Text>
                )}
            </div>
          ) : (
            <Text color="light">
              Each save in the editor is stored as a new version with its own
              SHA-256. The version you open is never changed.
            </Text>
          )
        }
      </PanelState>
    </PanelRoot>
  );
};

export default defineFrontComponent({
  universalIdentifier: CONTRACT_EDITOR_UNIVERSAL_IDENTIFIER,
  name: 'contract-editor',
  description:
    'Opens a document version in the OnlyOffice browser editor; saves land as new versions',
  component: ContractEditor,
  widgetAvailability: {
    pageLayoutType: PageLayoutType.RECORD_PAGE,
    objectUniversalIdentifiers: [CLM_OBJECT.contract],
  },
});
