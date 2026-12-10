import { useEffect, useRef, useState } from 'react';
import { CoreApiClient } from 'twenty-client-sdk/core';
import { RestApiClient } from 'twenty-client-sdk/rest';
import { defineFrontComponent, PageLayoutType } from 'twenty-sdk/define';
import {
  enqueueSnackbar,
  useLocale,
  useSelectedRecordIds,
} from 'twenty-sdk/front-component';
import { Callout } from 'twenty-ui/components/feedback';
import {
  IconDownload,
  IconLock,
  IconSend,
  IconShield,
  IconUpload,
  IconWand,
} from 'twenty-ui/icon';
import { Tag } from 'twenty-ui/primitives/data-display';
import { Button } from 'twenty-ui/primitives/input';
import { Card } from 'twenty-ui/primitives/surfaces';
import { Text } from 'twenty-ui/primitives/typography';
import { useTheme } from 'twenty-ui/theme';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';
import { CONTRACT_VERSIONS_PANEL_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import { ClauseChanges } from 'src/front-components/clause-changes.front-component';
import { PanelHeader } from 'src/front-components/ui/panel-header';
import { PanelRoot } from 'src/front-components/ui/panel-root';
import { PanelState } from 'src/front-components/ui/panel-state';
import { RefreshButton } from 'src/front-components/ui/refresh-button';
import { SelectField } from 'src/front-components/ui/select-field';
import { useIsNarrow } from 'src/front-components/ui/use-is-narrow';
import { useRefresh } from 'src/front-components/ui/use-refresh';
import { formatBytes } from 'src/front-components/utils/format-bytes.util';
import { formatDateTime } from 'src/front-components/utils/format-date-time.util';
import { uploadVersion } from 'src/front-components/utils/upload-version.util';
import { type DocumentVersionSummary } from 'src/types/document-version-summary';

type Source = 'INTERNAL' | 'COUNTERPARTY';

const SOURCE_COLOR: Record<
  string,
  'blue' | 'orange' | 'yellow' | 'green' | 'gray'
> = {
  INTERNAL: 'blue',
  COUNTERPARTY: 'orange',
  EXPORTED: 'yellow',
  SIGNED: 'green',
};

const SURFACE_LABEL: Record<string, string> = {
  UPLOAD: 'Upload',
  GENERATED: 'Generated',
  WORD_ADDIN: 'Word add-in',
  BROWSER_EDITOR: 'Browser editor',
  SIGNATURE: 'Signature',
  MIGRATION: 'Migration',
};

const loadVersions = async (
  contractId: string,
): Promise<DocumentVersionSummary[]> => {
  const { documentVersions } = await new CoreApiClient().query({
    documentVersions: {
      __args: {
        filter: { contractId: { eq: contractId } },
        orderBy: [{ versionNumber: 'DescNullsLast' }],
        first: 100,
      },
      edges: {
        node: {
          id: true,
          name: true,
          versionNumber: true,
          fileName: true,
          fileType: true,
          sizeBytes: true,
          sha256: true,
          source: true,
          authoringSurface: true,
          note: true,
          isLocked: true,
          createdAt: true,
        },
      },
    },
  });

  return (documentVersions?.edges ?? []).map(
    (edge) => edge.node as DocumentVersionSummary,
  );
};

type TemplateOption = { id: string; name: string; contractType: string | null };

const loadTemplates = async (): Promise<TemplateOption[]> => {
  const { templates } = await new CoreApiClient().query({
    templates: {
      __args: { filter: { isActive: { eq: true } }, first: 50 },
      edges: {
        node: { id: true, name: true, contractType: true, storageKey: true },
      },
    },
  });
  return (templates?.edges ?? [])
    .map((e) => e.node)
    .filter((t) => t.storageKey)
    .map((t) => ({
      id: t.id,
      name: t.name ?? 'Template',
      contractType: t.contractType ?? null,
    }));
};

/** Versions tab: every stored version of the contract, with upload, draft generation, download, verify and the counterparty copy. */
const ContractVersionsPanel = () => {
  const theme = useTheme();
  const locale = useLocale();
  const selectedIds = useSelectedRecordIds();
  const contractId = selectedIds.length === 1 ? selectedIds[0] : null;
  const narrow = useIsNarrow();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [uploadSource, setUploadSource] = useState<Source>('INTERNAL');
  const [downloadLinks, setDownloadLinks] = useState<Record<string, string>>(
    {},
  );
  const [templates, setTemplates] = useState<TemplateOption[]>([]);
  const [templateId, setTemplateId] = useState<string>('');

  const {
    data: versions,
    error,
    loading,
    refresh,
  } = useRefresh(contractId ? () => loadVersions(contractId) : null, [
    contractId,
  ]);

  useEffect(() => {
    // Templates are optional: without any, the generate row simply does not appear.
    void loadTemplates()
      .then(setTemplates)
      .catch(() => setTemplates([]));
  }, []);

  if (contractId === null) {
    return (
      <PanelRoot>
        <Callout
          status="info"
          title="Open one contract"
          description="Versions are shown for a single contract record."
          fullWidth
        />
      </PanelRoot>
    );
  }

  const generateDraft = async () => {
    setBusy('generate');
    try {
      const created = await new RestApiClient().post<{
        name: string;
        templateName: string;
      }>('/s/drafts/generate', {
        contractId,
        ...(templateId ? { templateId } : {}),
      });
      await enqueueSnackbar({
        message: `${created.name} generated from "${created.templateName}"`,
        variant: 'success',
      });
      await refresh();
    } catch (generateError) {
      await enqueueSnackbar({
        message: 'Could not generate a draft',
        detailedMessage: (generateError as Error).message,
        variant: 'error',
      });
    } finally {
      setBusy(null);
    }
  };

  const pickFile = (source: Source) => {
    setUploadSource(source);
    fileInputRef.current?.click();
  };

  const onFileChosen = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setBusy(`upload:${uploadSource}`);
    try {
      const created = await uploadVersion(contractId, file, {
        source: uploadSource,
        note: '',
      });
      await enqueueSnackbar({
        message: `${created.name} stored`,
        detailedMessage: `SHA-256 ${created.sha256}`,
        variant: 'success',
      });
      await refresh();
    } catch (uploadError) {
      await enqueueSnackbar({
        message: 'Could not upload the version',
        detailedMessage: (uploadError as Error).message,
        variant: 'error',
      });
    } finally {
      setBusy(null);
    }
  };

  const signDownload = async (version: DocumentVersionSummary) => {
    setBusy(`download:${version.id}`);
    try {
      const { downloadUrl } = await new RestApiClient().post<{
        downloadUrl: string;
      }>('/s/storage/sign-download', {
        documentVersionId: version.id,
      });
      setDownloadLinks((links) => ({ ...links, [version.id]: downloadUrl }));
    } catch (downloadError) {
      await enqueueSnackbar({
        message: 'Could not prepare the download',
        detailedMessage: (downloadError as Error).message,
        variant: 'error',
      });
    } finally {
      setBusy(null);
    }
  };

  const exportForCounterparty = async (version: DocumentVersionSummary) => {
    setBusy(`export:${version.id}`);
    try {
      const result = await new RestApiClient().post<{
        name: string;
        removed: unknown[];
        kept: number;
      }>('/s/versions/export-external', { documentVersionId: version.id });
      await enqueueSnackbar({
        message: `${result.name}: ${result.removed.length} internal comment${result.removed.length === 1 ? '' : 's'} removed, ${result.kept} kept`,
        variant: 'success',
      });
      await refresh();
    } catch (exportError) {
      await enqueueSnackbar({
        message: 'Could not create the counterparty copy',
        detailedMessage: (exportError as Error).message,
        variant: 'error',
      });
    } finally {
      setBusy(null);
    }
  };

  const verify = async (version: DocumentVersionSummary) => {
    setBusy(`verify:${version.id}`);
    try {
      const result = await new RestApiClient().post<{
        ok: boolean;
        computed: { sha256: string };
      }>('/s/versions/verify', {
        documentVersionId: version.id,
      });
      await enqueueSnackbar(
        result.ok
          ? {
              message: `${version.name} matches its recorded SHA-256`,
              variant: 'success',
            }
          : {
              message: `${version.name} does not match its recorded SHA-256`,
              detailedMessage: `The stored file hashes to ${result.computed.sha256}`,
              variant: 'error',
            },
      );
    } catch (verifyError) {
      await enqueueSnackbar({
        message: 'Could not verify the version',
        detailedMessage: (verifyError as Error).message,
        variant: 'error',
      });
    } finally {
      setBusy(null);
    }
  };

  return (
    <PanelRoot>
      <PanelHeader
        title="Document versions"
        description="Every upload, generated draft, editor save and signed copy is a new version that is never changed; each carries its own SHA-256."
        actions={
          <>
            <RefreshButton
              onClick={() => void refresh()}
              loading={loading}
              disabled={busy !== null}
            />
            <Button
              size="sm"
              variant="outline"
              startIcon={<IconUpload size={14} />}
              loading={busy === 'upload:COUNTERPARTY'}
              onClick={() => pickFile('COUNTERPARTY')}
              disabled={busy !== null}
            >
              Upload counterparty paper
            </Button>
            <Button
              size="sm"
              variant="solid"
              color="accent"
              startIcon={<IconUpload size={14} />}
              loading={busy === 'upload:INTERNAL'}
              onClick={() => pickFile('INTERNAL')}
              disabled={busy !== null}
            >
              Upload new version
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              aria-label="Choose a document to upload as a new version"
              accept=".docx,.doc,.pdf,.txt,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/pdf"
              style={{ display: 'none' }}
              onChange={(event) => void onFileChosen(event)}
            />
          </>
        }
      />
      {templates.length > 0 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: theme.spacing['2'],
            flexWrap: 'wrap',
          }}
        >
          <Text size="xs" color="light">
            Generate a draft from a template
          </Text>
          <SelectField
            ariaLabel="Template"
            size="sm"
            width={narrow ? '100%' : 260}
            value={templateId || '__auto__'}
            onValueChange={(v) =>
              setTemplateId(!v || v === '__auto__' ? '' : v)
            }
            items={[
              { value: '__auto__', label: 'Match the contract type' },
              ...templates.map((t) => ({
                value: t.id,
                label: t.contractType
                  ? `${t.name} (${t.contractType})`
                  : t.name,
              })),
            ]}
          />
          <Button
            size="sm"
            variant="outline"
            startIcon={<IconWand size={14} />}
            loading={busy === 'generate'}
            disabled={busy !== null}
            onClick={() => void generateDraft()}
          >
            Generate draft
          </Button>
        </div>
      )}

      <PanelState
        data={versions}
        error={error}
        errorTitle="Could not load versions"
        isEmpty={(rows) => rows.length === 0}
        emptyTitle="No versions yet"
        emptyDescription="Upload the first draft, or counterparty paper. Every later save becomes a new version with its own SHA-256."
      >
        {(rows) => (
          <>
            <Card.Root fullWidth>
              {rows.map((version) => (
                <Card.Content
                  key={version.id}
                  divider
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: theme.spacing['2'],
                    flexWrap: 'wrap',
                  }}
                >
                  <Tag color="gray">{`v${version.versionNumber ?? '?'}`}</Tag>
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      minWidth: 0,
                      flex: 1,
                    }}
                  >
                    <Text truncate>{version.fileName || version.name}</Text>
                    <Text size="xs" color="light" truncate>
                      {formatBytes(version.sizeBytes)} ·{' '}
                      {formatDateTime(version.createdAt, locale)}
                      {version.note ? ` · ${version.note}` : ''}
                    </Text>
                    <Text
                      size="xxs"
                      color="light"
                      truncate
                      title={`SHA-256 ${version.sha256}`}
                    >
                      SHA-256 {version.sha256.slice(0, 8)}
                    </Text>
                  </div>
                  {version.source && (
                    <Tag color={SOURCE_COLOR[version.source] ?? 'gray'}>
                      {version.source.charAt(0) +
                        version.source.slice(1).toLowerCase()}
                    </Tag>
                  )}
                  {version.authoringSurface && (
                    <Tag color="gray">
                      {SURFACE_LABEL[version.authoringSurface] ??
                        version.authoringSurface}
                    </Tag>
                  )}
                  {version.isLocked && (
                    <Tag color="green" startIcon={<IconLock size={12} />}>
                      Locked
                    </Tag>
                  )}
                  {downloadLinks[version.id] ? (
                    <Button
                      size="sm"
                      variant="outline"
                      startIcon={<IconDownload size={14} />}
                      href={downloadLinks[version.id]}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Open file
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      startIcon={<IconDownload size={14} />}
                      loading={busy === `download:${version.id}`}
                      disabled={busy !== null}
                      onClick={() => void signDownload(version)}
                    >
                      Download
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    startIcon={<IconShield size={14} />}
                    loading={busy === `verify:${version.id}`}
                    disabled={busy !== null}
                    onClick={() => void verify(version)}
                  >
                    Verify
                  </Button>
                  {version.fileName.toLowerCase().endsWith('.docx') &&
                    version.source !== 'EXPORTED' &&
                    version.source !== 'SIGNED' && (
                      <Button
                        size="sm"
                        variant="outline"
                        startIcon={<IconSend size={14} />}
                        loading={busy === `export:${version.id}`}
                        disabled={busy !== null}
                        onClick={() => void exportForCounterparty(version)}
                        title="New version with internal comments removed and the redline kept"
                      >
                        Counterparty copy
                      </Button>
                    )}
                </Card.Content>
              ))}
            </Card.Root>
            {rows.length > 1 && <ClauseChanges versions={rows} />}
          </>
        )}
      </PanelState>
    </PanelRoot>
  );
};

export default defineFrontComponent({
  universalIdentifier: CONTRACT_VERSIONS_PANEL_UNIVERSAL_IDENTIFIER,
  name: 'contract-versions-panel',
  description:
    'Lists the immutable document versions of a contract; uploads new versions through presigned storage URLs; downloads and verifies hashes',
  component: ContractVersionsPanel,
  widgetAvailability: {
    pageLayoutType: PageLayoutType.RECORD_PAGE,
    objectUniversalIdentifiers: [CLM_OBJECT.contract],
  },
});
