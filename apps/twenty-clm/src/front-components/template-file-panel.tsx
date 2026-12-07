import { useCallback, useEffect, useRef, useState } from 'react';
import { CoreApiClient } from 'twenty-client-sdk/core';
import { RestApiClient } from 'twenty-client-sdk/rest';
import { defineFrontComponent, PageLayoutType } from 'twenty-sdk/define';
import { enqueueSnackbar, useRecordId } from 'twenty-sdk/front-component';
import { Callout } from 'twenty-ui/components/feedback';
import { IconUpload } from 'twenty-ui/icon';
import { Tag } from 'twenty-ui/primitives/data-display';
import { Button } from 'twenty-ui/primitives/input';
import { Text } from 'twenty-ui/primitives/typography';
import { useTheme } from 'twenty-ui/theme';

import { PanelHeader } from 'src/front-components/ui/panel-header';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';
import { formatBytes } from 'src/front-components/utils/format-bytes.util';

type TemplateFile = {
  storageKey: string | null;
  variables: {
    fileName?: string;
    placeholders?: string[];
    sizeBytes?: number;
  } | null;
};
type AttachResponse = {
  placeholders: string[];
  sizeBytes: number;
  fileName: string;
};

const KNOWN = [
  'contract_title',
  'contract_type',
  'counterparty',
  'counterparty_contact',
  'owner',
  'value',
  'currency',
  'effective_date',
  'end_date',
  'notice_period_days',
  'auto_renew',
  'governing_law',
  'summary',
  'today',
];

/** Template page: upload the .docx, see which {placeholders} it uses and which of them the app can fill. */
const TemplateFilePanel = () => {
  const theme = useTheme();
  const templateId = useRecordId();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<TemplateFile | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!templateId) return;
    try {
      const { template } = await new CoreApiClient().query({
        template: {
          __args: { filter: { id: { eq: templateId } } },
          storageKey: true,
          variables: true,
        },
      });
      setFile((template ?? null) as TemplateFile | null);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [templateId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const onChosen = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const chosen = event.target.files?.[0];
    event.target.value = '';
    if (!chosen || !templateId) return;
    setBusy(true);
    try {
      const api = new RestApiClient();
      const { uploadUrl, storageKey } = await api.post<{
        uploadUrl: string;
        storageKey: string;
      }>('/s/templates/sign-upload', { templateId, fileName: chosen.name });
      const put = await fetch(uploadUrl, {
        method: 'PUT',
        body: await chosen.arrayBuffer(),
        headers: {
          'content-type':
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        },
      });
      if (!put.ok)
        throw new Error(`Storage refused the upload (${put.status})`);
      const attached = await api.post<AttachResponse>('/s/templates/attach', {
        templateId,
        storageKey,
        fileName: chosen.name,
      });
      await enqueueSnackbar({
        message: `Template file attached: ${attached.placeholders.length} placeholders found`,
        variant: 'success',
      });
      await refresh();
    } catch (e) {
      await enqueueSnackbar({
        message: 'Upload failed',
        detailedMessage: (e as Error).message,
        variant: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const placeholders = file?.variables?.placeholders ?? [];

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: theme.spacing['3'],
        padding: theme.spacing['3'],
      }}
    >
      <PanelHeader
        title="Template file"
        description="A Word document with {placeholder} tags. Green tags are filled from the contract; orange ones render empty."
        actions={
          <>
            <Button
              size="sm"
              variant="solid"
              color="accent"
              startIcon={<IconUpload size={14} />}
              loading={busy}
              onClick={() => input.current?.click()}
            >
              {file?.storageKey ? 'Replace .docx' : 'Upload .docx'}
            </Button>
            <input
              ref={input}
              type="file"
              accept=".docx"
              aria-label="Choose the template .docx"
              style={{ display: 'none' }}
              onChange={(e) => void onChosen(e)}
            />
          </>
        }
      />
      {error && (
        <Callout
          status="error"
          title="Could not load the template"
          description={error}
          fullWidth
        />
      )}
      {!file?.storageKey && !error && (
        <Callout
          status="info"
          title="No file yet"
          description={`Upload a Word document that uses {placeholder} tags. The app fills: ${KNOWN.join(', ')}.`}
          fullWidth
        />
      )}
      {file?.storageKey && (
        <>
          <Text size="xs" color="light">
            {file.variables?.fileName} ·{' '}
            {formatBytes(file.variables?.sizeBytes)}
          </Text>
          <div
            style={{
              display: 'flex',
              gap: theme.spacing['1'],
              flexWrap: 'wrap',
            }}
          >
            {placeholders.length === 0 && (
              <Text color="light">
                No placeholders found. Add tags like {'{counterparty}'} to the
                document.
              </Text>
            )}
            {placeholders.map((p) => (
              <Tag
                key={p}
                color={KNOWN.includes(p) ? 'green' : 'orange'}
              >{`{${p}}`}</Tag>
            ))}
          </div>
        </>
      )}
    </div>
  );
};

export default defineFrontComponent({
  universalIdentifier: '93f55ad8-ff09-46fd-9f82-eb6e50fda149',
  name: 'template-file-panel',
  description:
    'Upload the .docx behind a Template and list the placeholders it uses',
  component: TemplateFilePanel,
  widgetAvailability: {
    pageLayoutType: PageLayoutType.RECORD_PAGE,
    objectUniversalIdentifiers: [CLM_OBJECT.template],
  },
});
