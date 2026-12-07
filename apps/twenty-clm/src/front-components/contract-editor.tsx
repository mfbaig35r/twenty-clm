import { useCallback, useEffect, useState } from 'react';
import { CoreApiClient } from 'twenty-client-sdk/core';
import { RestApiClient } from 'twenty-client-sdk/rest';
import { defineFrontComponent, PageLayoutType } from 'twenty-sdk/define';
import {
  copyToClipboard,
  enqueueSnackbar,
  useRecordId,
} from 'twenty-sdk/front-component';
import { Callout } from 'twenty-ui/components/feedback';
import { IconCopy, IconEdit, IconRefresh } from 'twenty-ui/icon';
import { Tag } from 'twenty-ui/primitives/data-display';
import { Button } from 'twenty-ui/primitives/input';
import { Text } from 'twenty-ui/primitives/typography';
import { useTheme } from 'twenty-ui/theme';

import {
  NARROW_PANEL_WIDTH,
  PanelHeader,
} from 'src/front-components/ui/panel-header';
import { useWidgetWidth } from 'src/front-components/ui/use-widget-width';

import { SelectField } from 'src/front-components/ui/select-field';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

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
  const contractId = useRecordId();
  const narrow = useWidgetWidth() < NARROW_PANEL_WIDTH;
  const [versions, setVersions] = useState<VersionOption[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!contractId) return;
    try {
      const options = await loadVersionOptions(contractId);
      setVersions(options);
      setSelectedId((current) => current ?? options[0]?.id ?? null);
      setError(null);
    } catch (loadError) {
      setError((loadError as Error).message);
    }
  }, [contractId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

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

  const selected =
    versions?.find((version) => version.id === selectedId) ?? null;

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        minHeight: 0,
      }}
    >
      <div style={{ padding: theme.spacing['3'] }}>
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
                  setSelectedId(v);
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
              <Button
                size="sm"
                variant="outline"
                startIcon={<IconRefresh size={14} />}
                onClick={() => void refresh()}
              >
                Refresh versions
              </Button>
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
      </div>
      {error && (
        <div style={{ padding: theme.spacing['3'] }}>
          <Callout
            status="error"
            title="Could not load versions"
            description={error}
            fullWidth
          />
        </div>
      )}

      {versions !== null && versions.length === 0 && (
        <div style={{ padding: theme.spacing['3'] }}>
          <Callout
            status="info"
            title="Nothing to edit yet"
            description="Upload a first version on the Versions tab, then open it here."
            fullWidth
          />
        </div>
      )}

      {session && (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: theme.spacing['2'],
            padding: theme.spacing['3'],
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
                Compare inside the editor: Collaboration → Compare → Document
                from storage, then pick one of{' '}
                {session.compareCandidates.length} earlier version
                {session.compareCandidates.length === 1 ? '' : 's'}.
              </Text>
            )}
        </div>
      )}

      {!session && versions !== null && versions.length > 0 && (
        <div style={{ padding: theme.spacing['3'] }}>
          <Text color="light">
            Each save in the editor is stored as a new immutable version with
            its own SHA-256. The version you open is never changed.
          </Text>
        </div>
      )}
    </div>
  );
};

export default defineFrontComponent({
  universalIdentifier: 'b8c2aa76-3076-4dd6-b4d3-f169d510b427',
  name: 'contract-editor',
  description:
    'Opens a document version in the OnlyOffice browser editor; saves land as new versions',
  component: ContractEditor,
  widgetAvailability: {
    pageLayoutType: PageLayoutType.RECORD_PAGE,
    objectUniversalIdentifiers: [CLM_OBJECT.contract],
  },
});
