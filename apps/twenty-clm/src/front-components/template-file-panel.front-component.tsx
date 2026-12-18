import { useRef, useState } from 'react';
import { CoreApiClient } from 'twenty-client-sdk/core';
import { RestApiClient } from 'twenty-client-sdk/rest';
import { defineFrontComponent, PageLayoutType } from 'twenty-sdk/define';
import {
  enqueueSnackbar,
  useSelectedRecordIds,
} from 'twenty-sdk/front-component';
import { Callout } from 'twenty-ui/components/feedback';
import { IconUpload } from 'twenty-ui/icon';
import { Tag } from 'twenty-ui/primitives/data-display';
import { Button } from 'twenty-ui/primitives/input';
import { Text } from 'twenty-ui/primitives/typography';
import { useTheme } from 'twenty-ui/theme';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';
import { TEMPLATE_FILE_PANEL_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import { PanelHeader } from 'src/front-components/ui/panel-header';
import { PanelRoot } from 'src/front-components/ui/panel-root';
import { PanelState } from 'src/front-components/ui/panel-state';
import { RefreshButton } from 'src/front-components/ui/refresh-button';
import { useRefresh } from 'src/front-components/ui/use-refresh';
import { formatBytes } from 'src/front-components/utils/format-bytes.util';
import { routeErrorMessage } from 'src/front-components/utils/route-error-message.util';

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

const loadTemplateFile = async (templateId: string): Promise<TemplateFile> => {
  const { template } = await new CoreApiClient().query({
    template: {
      __args: { filter: { id: { eq: templateId } } },
      storageKey: true,
      variables: true,
    },
  });
  return (template ?? { storageKey: null, variables: null }) as TemplateFile;
};

/** Template page: upload the .docx, see which {placeholders} it uses and which of them the app can fill. */
const TemplateFilePanel = () => {
  const theme = useTheme();
  const selectedIds = useSelectedRecordIds();
  const templateId = selectedIds.length === 1 ? selectedIds[0] : null;
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const {
    data: file,
    error,
    loading,
    refresh,
  } = useRefresh(templateId ? () => loadTemplateFile(templateId) : null, [
    templateId,
  ]);

  if (templateId === null) {
    return (
      <PanelRoot>
        <Callout
          status="info"
          title="Open one template"
          description="The template file is shown for a single template record."
          fullWidth
        />
      </PanelRoot>
    );
  }

  const onChosen = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const chosen = event.target.files?.[0];
    event.target.value = '';
    if (!chosen) return;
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
        message: 'Could not upload the template file',
        detailedMessage: routeErrorMessage(e),
        variant: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <PanelRoot>
      <PanelHeader
        title="Template file"
        description="A Word document with {placeholder} tags. Green tags are filled from the contract; orange ones render empty."
        actions={
          <>
            <RefreshButton
              onClick={() => void refresh()}
              loading={loading}
              disabled={busy}
            />
            <Button
              size="sm"
              variant="solid"
              color="accent"
              startIcon={<IconUpload size={14} />}
              loading={busy}
              disabled={busy}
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
      <PanelState
        data={file}
        error={error}
        errorTitle="Could not load the template"
        isEmpty={(f) => !f.storageKey}
        emptyTitle="No file yet"
        emptyDescription={`Upload a Word document that uses {placeholder} tags. The app fills: ${KNOWN.join(', ')}.`}
        rows={1}
      >
        {(f) => {
          const placeholders = f.variables?.placeholders ?? [];
          return (
            <>
              <Text size="xs" color="light">
                {f.variables?.fileName} · {formatBytes(f.variables?.sizeBytes)}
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
                    No placeholders found. Add tags like {'{counterparty}'} to
                    the document.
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
          );
        }}
      </PanelState>
    </PanelRoot>
  );
};

export default defineFrontComponent({
  universalIdentifier: TEMPLATE_FILE_PANEL_UNIVERSAL_IDENTIFIER,
  name: 'template-file-panel',
  description:
    'Upload the .docx behind a Template and list the placeholders it uses',
  component: TemplateFilePanel,
  widgetAvailability: {
    pageLayoutType: PageLayoutType.RECORD_PAGE,
    objectUniversalIdentifiers: [CLM_OBJECT.template],
  },
});
