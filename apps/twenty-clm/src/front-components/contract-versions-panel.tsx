import { useCallback, useEffect, useRef, useState } from 'react';
import { CoreApiClient } from 'twenty-client-sdk/core';
import { RestApiClient } from 'twenty-client-sdk/rest';
import { defineFrontComponent, PageLayoutType } from 'twenty-sdk/define';
import { enqueueSnackbar, useRecordId } from 'twenty-sdk/front-component';
import { Callout } from 'twenty-ui/components/feedback';
import {
  IconDownload,
  IconLock,
  IconRefresh,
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

import {
  NARROW_PANEL_WIDTH,
  PanelHeader,
} from 'src/front-components/ui/panel-header';
import { useWidgetWidth } from 'src/front-components/ui/use-widget-width';

import { SelectField } from 'src/front-components/ui/select-field';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';
import { formatBytes } from 'src/front-components/utils/format-bytes.util';
import { uploadVersion } from 'src/front-components/utils/upload-version.util';
import { ClauseChanges } from 'src/front-components/clause-changes';
import { type DocumentVersionSummary } from 'src/types/document-version-summary';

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

const ContractVersionsPanel = () => {
  const theme = useTheme();
  const contractId = useRecordId();
  const narrow = useWidgetWidth() < NARROW_PANEL_WIDTH;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [versions, setVersions] = useState<DocumentVersionSummary[] | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [uploadSource, setUploadSource] = useState<'INTERNAL' | 'COUNTERPARTY'>(
    'INTERNAL',
  );
  const [downloadLinks, setDownloadLinks] = useState<Record<string, string>>(
    {},
  );
  const [templates, setTemplates] = useState<
    { id: string; name: string; contractType: string | null }[]
  >([]);
  const [templateId, setTemplateId] = useState<string>('');

  const refresh = useCallback(async () => {
    if (!contractId) return;
    try {
      setVersions(await loadVersions(contractId));
      setError(null);
    } catch (loadError) {
      setError((loadError as Error).message);
    }
  }, [contractId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    void (async () => {
      try {
        const { templates: result } = await new CoreApiClient().query({
          templates: {
            __args: { filter: { isActive: { eq: true } }, first: 50 },
            edges: {
              node: {
                id: true,
                name: true,
                contractType: true,
                storageKey: true,
              },
            },
          },
        });
        const ready = (result?.edges ?? [])
          .map((e) => e.node)
          .filter((t) => t.storageKey);
        setTemplates(
          ready.map((t) => ({
            id: t.id,
            name: t.name ?? 'Template',
            contractType: t.contractType ?? null,
          })),
        );
      } catch {
        /* templates are optional */
      }
    })();
  }, []);

  const generateDraft = async () => {
    if (!contractId) return;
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

  const pickFile = (source: 'INTERNAL' | 'COUNTERPARTY') => {
    setUploadSource(source);
    fileInputRef.current?.click();
  };

  const onFileChosen = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !contractId) return;
    setBusy('upload');
    try {
      const created = await uploadVersion(contractId, file, {
        source: uploadSource,
        note: '',
      });
      await enqueueSnackbar({
        message: `${created.name} stored (${created.sha256.slice(0, 12)}…)`,
        variant: 'success',
      });
      await refresh();
    } catch (uploadError) {
      await enqueueSnackbar({
        message: 'Upload failed',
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
        message: 'Could not sign a download link',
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
              message: `${version.name} DOES NOT match`,
              detailedMessage: `Stored file hashes to ${result.computed.sha256}`,
              variant: 'error',
            },
      );
    } catch (verifyError) {
      await enqueueSnackbar({
        message: 'Verification failed to run',
        detailedMessage: (verifyError as Error).message,
        variant: 'error',
      });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: theme.spacing['3'],
        padding: theme.spacing['3'],
        containerType: 'inline-size',
      }}
    >
      <PanelHeader
        title="Document versions"
        description="Every upload, generated draft, editor save and signed copy is a new immutable version with its own SHA-256."
        actions={
          <>
            <Button
              size="sm"
              variant="outline"
              startIcon={<IconRefresh size={14} />}
              onClick={() => void refresh()}
              disabled={busy !== null}
            >
              Refresh
            </Button>
            <Button
              size="sm"
              variant="outline"
              startIcon={<IconUpload size={14} />}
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
              loading={busy === 'upload'}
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

      {error && (
        <Callout
          status="error"
          title="Could not load versions"
          description={error}
          fullWidth
        />
      )}

      {versions === null && !error && (
        <Text color="light">Loading versions…</Text>
      )}

      {versions !== null && versions.length === 0 && (
        <Callout
          status="info"
          title="No versions yet"
          description="Upload the first draft, or counterparty paper, and every later save becomes a new immutable version with its own SHA-256."
          fullWidth
        />
      )}

      {versions !== null && versions.length > 0 && (
        <Card.Root fullWidth>
          {versions.map((version) => (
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
                  {new Date(version.createdAt).toLocaleString()} · sha256{' '}
                  {version.sha256.slice(0, 12)}…
                  {version.note ? ` · ${version.note}` : ''}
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
                  WORM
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
      )}

      {versions !== null && versions.length > 1 && (
        <ClauseChanges versions={versions} narrow={narrow} />
      )}
    </div>
  );
};

export default defineFrontComponent({
  universalIdentifier: 'aeb96421-79a9-4732-9cb6-26ae63bbcf64',
  name: 'contract-versions-panel',
  description:
    'Lists the immutable document versions of a contract; uploads new versions through presigned storage URLs; downloads and verifies hashes',
  component: ContractVersionsPanel,
  widgetAvailability: {
    pageLayoutType: PageLayoutType.RECORD_PAGE,
    objectUniversalIdentifiers: [CLM_OBJECT.contract],
  },
});
