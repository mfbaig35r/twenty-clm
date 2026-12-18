import { useCallback, useEffect, useState } from 'react';
import { MetadataApiClient } from 'twenty-client-sdk/metadata';
import { RestApiClient } from 'twenty-client-sdk/rest';
import { defineFrontComponent } from 'twenty-sdk/define';
import { copyToClipboard, enqueueSnackbar } from 'twenty-sdk/front-component';
import { Callout } from 'twenty-ui/components/feedback';
import { Section } from 'twenty-ui/components/layout';
import { IconCopy, IconDeviceFloppy } from 'twenty-ui/icon';
import { Tag } from 'twenty-ui/primitives/data-display';
import { Button, Input } from 'twenty-ui/primitives/input';
import { Card } from 'twenty-ui/primitives/surfaces';
import { Text } from 'twenty-ui/primitives/typography';
import { useTheme } from 'twenty-ui/theme';

import {
  APPLICATION_UNIVERSAL_IDENTIFIER,
  CLM_SETTINGS_FRONT_COMPONENT_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';
import { FORM_MAX_WIDTH } from 'src/front-components/ui/layout-constants';
import { FormField } from 'src/front-components/ui/form-field';
import { SelectField } from 'src/front-components/ui/select-field';
import { routeErrorMessage } from 'src/front-components/utils/route-error-message.util';

type Kind = 'text' | 'secret' | 'number' | 'select';
type Setting = {
  key: string;
  label: string;
  help: string;
  kind: Kind;
  options?: { value: string; label: string }[];
  placeholder?: string;
};
type Group = { title: string; description: string; settings: Setting[] };

/** Every variable the app declares, grouped the way an admin thinks about them. Replaces Twenty's generated Variables form. */
const GROUPS: Group[] = [
  {
    title: 'Document storage',
    description:
      'An S3-compatible bucket pair: every version lands in the versioned bucket, signed copies and audit-log exports in the object-locked one.',
    settings: [
      {
        key: 'S3_BUCKET_VERSIONS',
        label: 'Versions bucket',
        help: 'Versioning must be on.',
        kind: 'text',
      },
      {
        key: 'S3_BUCKET_SIGNED',
        label: 'Signed copies bucket',
        help: 'Object lock in COMPLIANCE mode.',
        kind: 'text',
      },
      { key: 'S3_REGION', label: 'Region', help: '', kind: 'text' },
      {
        key: 'S3_ENDPOINT_INTERNAL',
        label: 'Endpoint, server side',
        help: 'Leave empty on AWS. MinIO or R2 otherwise, as Twenty reaches it.',
        kind: 'text',
        placeholder: 'https://...',
      },
      {
        key: 'S3_ENDPOINT_PUBLIC',
        label: 'Endpoint, presigned URLs',
        help: 'Leave empty on AWS. What browsers and the document server follow.',
        kind: 'text',
        placeholder: 'https://...',
      },
      {
        key: 'S3_ACCESS_KEY_ID',
        label: 'Access key id',
        help: 'A key limited to the two buckets.',
        kind: 'text',
      },
      {
        key: 'S3_SECRET_ACCESS_KEY',
        label: 'Secret access key',
        help: 'Stored write-only. Leave blank to keep the current one.',
        kind: 'secret',
      },
    ],
  },
  {
    title: 'Browser editor',
    description:
      'OnlyOffice Docs. The JWT secret must equal JWT_SECRET on the document server.',
    settings: [
      {
        key: 'ONLYOFFICE_PUBLIC_URL',
        label: 'Document server URL, browsers',
        help: '',
        kind: 'text',
      },
      {
        key: 'ONLYOFFICE_INTERNAL_URL',
        label: 'Document server URL, server side',
        help: 'Same as above unless Twenty reaches it over a private network.',
        kind: 'text',
      },
      {
        key: 'EDITOR_CALLBACK_BASE_URL',
        label: 'Twenty URL as the document server sees it',
        help: 'Saves are posted back here.',
        kind: 'text',
      },
      {
        key: 'ONLYOFFICE_JWT_SECRET',
        label: 'JWT secret',
        help: 'Also derives editor session tokens.',
        kind: 'secret',
      },
    ],
  },
  {
    title: 'Renewals and intake',
    description:
      'The daily sweep, the self-service NDA cap and the inbound email webhook.',
    settings: [
      {
        key: 'ALERT_LEAD_DAYS',
        label: 'Renewal alert lead time (days)',
        help: 'How far ahead the sweep raises notice and expiry obligations.',
        kind: 'number',
      },
      {
        key: 'NDA_SELF_SERVICE_MAX_VALUE',
        label: 'NDA self-service cap',
        help: 'New NDA requests at or under this value are drafted and sent for approval automatically.',
        kind: 'number',
      },
      {
        key: 'INTAKE_WEBHOOK_SECRET',
        label: 'Inbound email webhook secret',
        help: 'The provider signs each webhook body with HMAC-SHA256 under this secret, in the X-CLM-Signature header.',
        kind: 'secret',
      },
    ],
  },
  {
    title: 'Audit log',
    description:
      'The daily export of document events to the object-locked bucket.',
    settings: [
      {
        key: 'EVENT_LOG_SIGNING_SECRET',
        label: 'Export signing secret',
        help: 'Leave empty to derive one from the editor JWT secret.',
        kind: 'secret',
      },
    ],
  },
  {
    title: 'AI extraction',
    description:
      'Values read from counterparty paper, proposed beside the current ones. Nothing is written without a person accepting it.',
    settings: [
      {
        key: 'AI_PROVIDER',
        label: 'Provider',
        help: 'stub reads a few plain clauses with no model and sends nothing anywhere.',
        kind: 'select',
        options: [
          { value: 'off', label: 'Off' },
          { value: 'stub', label: 'Built-in heuristics' },
          { value: 'anthropic', label: 'Anthropic' },
          { value: 'openai', label: 'OpenAI or compatible' },
        ],
      },
      {
        key: 'AI_MODEL',
        label: 'Model',
        help: 'For the Anthropic and OpenAI providers. Recorded on every proposal and clause label.',
        kind: 'text',
      },
      {
        key: 'AI_API_KEY',
        label: 'API key',
        help: 'For the Anthropic and OpenAI providers.',
        kind: 'secret',
      },
      {
        key: 'AI_BASE_URL',
        label: 'Base URL',
        help: 'OpenAI provider only. The API root; an Azure OpenAI deployment root also works.',
        kind: 'text',
      },
    ],
  },
  {
    title: 'Metadata from documents',
    description:
      'How values the model reads from a document reach the contract fields. Proposals always carry the clause they came from.',
    settings: [
      {
        key: 'OUR_ENTITIES',
        label: 'Our legal entities',
        help: 'Names and aliases of your own side, separated by " | ". The counterparty is the other party.',
        kind: 'text',
      },
      {
        key: 'AUTO_ACCEPT_PROPOSALS',
        label: 'Auto-accept into empty fields',
        help: 'Verified, confident proposals into empty fields; a type of at least 90% confidence may replace Other. Always recorded in the audit log. Never overwrites anything else.',
        kind: 'select',
        options: [
          { value: 'false', label: 'No, a person accepts every value' },
          { value: 'true', label: 'Yes, for empty fields' },
        ],
      },
      {
        key: 'AUTO_ACCEPT_MIN_CONFIDENCE',
        label: 'Auto-accept confidence floor',
        help: '0 to 1.',
        kind: 'text',
      },
    ],
  },
  {
    title: 'Access',
    description: 'Who may call the app routes.',
    settings: [
      {
        key: 'ROUTES_ACCEPT_API_KEYS',
        label: 'Routes accept API keys',
        help: 'Members are always checked against their role. An API key carries the app’s own permissions, so leave this off unless a trusted integration needs it.',
        kind: 'select',
        options: [
          { value: 'false', label: 'No (production)' },
          { value: 'true', label: 'Yes (development, integrations)' },
        ],
      },
    ],
  },
];

type Stored = { key: string; value: string | null; isSecret: boolean };

const loadVariables = async () => {
  const client = new MetadataApiClient();
  const [{ findOneApplication }, { currentWorkspace }] = await Promise.all([
    client.query({
      findOneApplication: {
        __args: { universalIdentifier: APPLICATION_UNIVERSAL_IDENTIFIER },
        applicationRegistrationId: true,
        applicationVariables: { key: true, value: true, isSecret: true },
      },
    }),
    client.query({ currentWorkspace: { id: true } }),
  ]);
  return {
    variables: (findOneApplication?.applicationVariables ?? []) as Stored[],
    registrationId: findOneApplication?.applicationRegistrationId ?? null,
    workspaceId: currentWorkspace?.id ?? null,
  };
};

/** The app's settings tab: every variable with a label, help and a save per group; secrets write-only; the email webhook URL ready to copy. */
const ClmSettings = () => {
  const theme = useTheme();
  const [stored, setStored] = useState<Record<string, Stored>>({});
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [ids, setIds] = useState<{
    registrationId: string | null;
    workspaceId: string | null;
  }>({ registrationId: null, workspaceId: null });
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const r = await loadVariables();
      setStored(Object.fromEntries(r.variables.map((v) => [v.key, v])));
      setDraft({});
      setIds({ registrationId: r.registrationId, workspaceId: r.workspaceId });
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);

  const valueOf = (setting: Setting): string =>
    draft[setting.key] ??
    (setting.kind === 'secret' ? '' : (stored[setting.key]?.value ?? ''));
  const dirtyKeys = (group: Group) =>
    group.settings
      .map((s) => s.key)
      .filter(
        (k) => draft[k] !== undefined && draft[k] !== (stored[k]?.value ?? ''),
      );

  const save = async (group: Group) => {
    const keys = dirtyKeys(group).filter(
      (k) =>
        !(
          GROUPS.flatMap((g) => g.settings).find((s) => s.key === k)?.kind ===
            'secret' && draft[k] === ''
        ),
    );
    if (keys.length === 0) return;
    setSaving(group.title);
    try {
      const client = new MetadataApiClient();
      for (const key of keys)
        await client.mutation({
          updateOneApplicationVariable: { __args: { key, value: draft[key] } },
        });
      await enqueueSnackbar({
        message: `${group.title}: ${keys.length} setting${keys.length === 1 ? '' : 's'} saved. Functions pick it up on their next run.`,
        variant: 'success',
      });
      await refresh();
    } catch (e) {
      await enqueueSnackbar({
        message: `Could not save ${group.title.toLowerCase()}`,
        detailedMessage: routeErrorMessage(e),
        variant: 'error',
      });
    } finally {
      setSaving(null);
    }
  };

  // The server builds the webhook URL (it knows its route base; this worker only knows its own origin).
  const [webhookUrl, setWebhookUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!ids.registrationId) return;
    void new RestApiClient()
      .post<{ url: string }>('/s/intake/webhook-url', {})
      .then((r) => setWebhookUrl(r.url))
      .catch(() => setWebhookUrl(null));
  }, [ids.registrationId]);

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: theme.spacing['6'],
        padding: theme.spacing['4'],
        maxWidth: FORM_MAX_WIDTH,
      }}
    >
      {error && (
        <Callout
          status="error"
          title="Could not load settings"
          description={error}
          fullWidth
        />
      )}
      {GROUPS.map((group) => (
        <Section.Root key={group.title}>
          <Section.Header
            title={group.title}
            description={group.description}
            actions={
              <Button
                size="sm"
                variant="solid"
                color="accent"
                startIcon={<IconDeviceFloppy size={14} />}
                loading={saving === group.title}
                disabled={saving !== null || dirtyKeys(group).length === 0}
                onClick={() => void save(group)}
              >
                Save
              </Button>
            }
          />
          <Card.Root fullWidth>
            <Card.Content
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: theme.spacing['4'],
              }}
            >
              {group.settings.map((setting) => (
                <FormField
                  key={setting.key}
                  label={setting.label}
                  description={setting.help || undefined}
                >
                  {setting.kind === 'select' ? (
                    <SelectField
                      ariaLabel={setting.label}
                      value={valueOf(setting) || null}
                      onValueChange={(v) =>
                        setDraft((d) => ({ ...d, [setting.key]: v ?? '' }))
                      }
                      items={setting.options ?? []}
                    />
                  ) : (
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: theme.spacing['2'],
                      }}
                    >
                      <Input
                        aria-label={setting.label}
                        type={
                          setting.kind === 'secret'
                            ? 'password'
                            : setting.kind === 'number'
                              ? 'number'
                              : 'text'
                        }
                        value={valueOf(setting)}
                        placeholder={
                          setting.kind === 'secret'
                            ? stored[setting.key]?.value
                              ? 'Set. Type to replace.'
                              : 'Not set'
                            : setting.placeholder
                        }
                        onChange={(e) =>
                          setDraft((d) => ({
                            ...d,
                            [setting.key]: e.target.value,
                          }))
                        }
                        autoComplete="off"
                        style={{ flex: 1 }}
                      />
                      {setting.kind === 'secret' && (
                        <Tag
                          color={stored[setting.key]?.value ? 'green' : 'gray'}
                        >
                          {stored[setting.key]?.value ? 'Set' : 'Not set'}
                        </Tag>
                      )}
                    </div>
                  )}
                </FormField>
              ))}
            </Card.Content>
          </Card.Root>
        </Section.Root>
      ))}
      <Section.Root>
        <Section.Header
          title="Inbound email endpoint"
          description="Point the email provider here, with the webhook secret above."
        />
        <Card.Root fullWidth>
          <Card.Content
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: theme.spacing['2'],
            }}
          >
            <Text size="xs" color="light" truncate>
              {webhookUrl ?? 'Loading…'}
            </Text>
            <div style={{ flex: 1 }} />
            <Button
              size="sm"
              variant="outline"
              startIcon={<IconCopy size={14} />}
              disabled={!webhookUrl}
              onClick={() =>
                void (
                  webhookUrl &&
                  copyToClipboard(webhookUrl).then(() =>
                    enqueueSnackbar({
                      message: 'Endpoint copied',
                      variant: 'success',
                    }),
                  )
                )
              }
            >
              Copy
            </Button>
          </Card.Content>
        </Card.Root>
      </Section.Root>
    </div>
  );
};

export default defineFrontComponent({
  universalIdentifier: CLM_SETTINGS_FRONT_COMPONENT_UNIVERSAL_IDENTIFIER,
  name: 'clm-settings',
  description:
    'Twenty CLM setup: storage, editor, renewals, intake, audit log, AI and access',
  component: ClmSettings,
});
