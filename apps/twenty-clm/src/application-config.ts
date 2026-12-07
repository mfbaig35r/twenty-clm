import { defineApplication } from 'twenty-sdk/define';

import {
  APP_DESCRIPTION,
  APP_DISPLAY_NAME,
  APPLICATION_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

/**
 * Storage, editor and model settings are the operator's, set under Settings > Apps > Twenty CLM > Setup.
 * The manifest ships no environment-specific values: endpoints empty (AWS), credentials empty and required.
 * Two storage endpoints because logic functions run inside Twenty's container (internal) while browsers
 * follow presigned URLs (public). `node infra/set-app-variables.mjs --dev` fills the local MinIO and
 * OnlyOffice values for development.
 * No `allowedOutboundHosts`: the hosts the functions call (storage, OnlyOffice, the model endpoint) are
 * configuration, which the SDK guidance says to leave undeclared; only administrators can set them.
 */
export default defineApplication({
  universalIdentifier: APPLICATION_UNIVERSAL_IDENTIFIER,
  displayName: APP_DISPLAY_NAME,
  description: APP_DESCRIPTION,
  applicationVariables: {
    S3_ENDPOINT_INTERNAL: {
      universalIdentifier: 'c162c5c8-f7c6-47f0-9270-ac4c6cf83309',
      label: 'S3 endpoint (server side)',
      description:
        'Endpoint logic functions use to read and write files. Empty means AWS S3. Development: http://host.docker.internal:9000 for the local MinIO.',
      type: 'TEXT',
      value: '',
    },
    S3_ENDPOINT_PUBLIC: {
      universalIdentifier: '0bff23ed-765d-4fb0-a6dc-6adc4e998ed3',
      label: 'S3 endpoint (presigned URLs)',
      description:
        'Endpoint browsers reach when following presigned upload and download links. Empty means AWS S3. Development: http://localhost:9000.',
      type: 'TEXT',
      value: '',
    },
    S3_REGION: {
      universalIdentifier: '80d38eae-bc12-45a4-b1d8-02db18f12d2b',
      label: 'S3 region',
      type: 'TEXT',
      value: 'us-east-1',
    },
    S3_BUCKET_VERSIONS: {
      universalIdentifier: '2e6d3ffb-f679-4adc-b07c-c7a9ae5629e3',
      label: 'Versions bucket',
      description:
        'Bucket with versioning on. Every document version is a new object here; nothing is overwritten.',
      type: 'TEXT',
      value: 'clm-versions',
      isRequired: true,
    },
    S3_BUCKET_SIGNED: {
      universalIdentifier: '1a82c72d-b6e7-4ac8-991d-b02eca0cebc6',
      label: 'Signed copies bucket',
      description: 'Object-locked (WORM) bucket for executed contracts.',
      type: 'TEXT',
      value: 'clm-signed',
      isRequired: true,
    },
    ONLYOFFICE_PUBLIC_URL: {
      universalIdentifier: '51f78bcc-9d3e-4d1a-8257-6cab62feff35',
      label: 'OnlyOffice URL (browser)',
      description: 'Where browsers load the OnlyOffice editor from.',
      type: 'TEXT',
      value: '',
    },
    ONLYOFFICE_INTERNAL_URL: {
      universalIdentifier: 'f10ed000-0129-41c6-b149-e024661741aa',
      label: 'OnlyOffice URL (server side)',
      description:
        'Where Twenty fetches saved documents from OnlyOffice. Same as the browser URL when not on Docker.',
      type: 'TEXT',
      value: '',
    },
    ONLYOFFICE_JWT_SECRET: {
      universalIdentifier: '9b1594de-3b10-4127-a72c-d9a268b7ae0d',
      label: 'OnlyOffice JWT secret',
      description:
        'Must match JWT_SECRET on the document server. Also derives the editor session tokens.',
      type: 'TEXT',
      isSecret: true,
    },
    EVENT_LOG_SIGNING_SECRET: {
      universalIdentifier: '7a2c9e41-5d3b-4f8e-a6c1-2b9d8e7f6a50',
      label: 'Event log signing secret',
      description:
        'Signs the daily audit-log exports. Leave empty to derive one from the OnlyOffice JWT secret.',
      type: 'TEXT',
      isSecret: true,
    },
    EDITOR_CALLBACK_BASE_URL: {
      universalIdentifier: '9ebeee6c-befd-43af-9852-5554f6e526fc',
      label: 'Twenty URL as seen by OnlyOffice',
      description:
        'OnlyOffice posts saves here. On Docker Desktop that is http://host.docker.internal:2020; in production it is your Twenty URL.',
      type: 'TEXT',
      value: '',
    },
    AI_PROVIDER: {
      universalIdentifier: 'c48db401-1248-458d-ae74-f7d027921e13',
      label: 'AI extraction provider',
      description:
        'off (default), stub (built-in heuristics, no model, no data leaves the server), anthropic or openai (both need AI_API_KEY; openai also takes AI_BASE_URL for Azure or a compatible endpoint). Proposals are only ever written to a contract after a person accepts them.',
      type: 'TEXT',
      value: 'off',
    },
    AI_MODEL: {
      universalIdentifier: '4289f87a-ec00-4a59-893c-8bdc19deb9f2',
      label: 'AI model',
      description:
        'Model id for the anthropic or openai provider (ignored by Azure, which routes by deployment). Recorded on every proposal and every model-named clause label.',
      type: 'TEXT',
      value: 'claude-sonnet-5',
    },
    AI_API_KEY: {
      universalIdentifier: '13353a53-9367-4a69-900c-4e0e4a4e9e19',
      label: 'AI API key',
      description: 'API key for the anthropic or openai provider.',
      type: 'TEXT',
      isSecret: true,
    },
    AI_BASE_URL: {
      universalIdentifier: 'b3ff3a9d-b3cb-4d73-b432-2fc699ada1c9',
      label: 'AI base URL',
      description:
        'For the openai provider: the API root. https://api.openai.com/v1 by default; for Azure OpenAI use https://<resource>.openai.azure.com/openai/deployments/<deployment>.',
      type: 'TEXT',
      value: 'https://api.openai.com/v1',
    },
    AUTO_ACCEPT_PROPOSALS: {
      universalIdentifier: 'f873d66f-9305-4c5d-9af0-4702f885c6fb',
      label: 'Auto-accept verified proposals into empty fields',
      description:
        'false (default): every proposed value waits for a person. true: a proposal whose field is empty, whose value the rules verified in the cited clause, and whose confidence meets AUTO_ACCEPT_MIN_CONFIDENCE is applied by the app and recorded in the audit log as such. A contract type of at least 0.9 confidence may replace Other. Never overwrites any other value.',
      type: 'TEXT',
      value: 'false',
    },
    AUTO_ACCEPT_MIN_CONFIDENCE: {
      universalIdentifier: 'aebf8f0d-ba4f-418e-8886-1a33218609e5',
      label: 'Auto-accept confidence floor',
      description: '0 to 1. Only proposals at or above it are auto-accepted.',
      type: 'TEXT',
      value: '0.8',
    },
    OUR_ENTITIES: {
      universalIdentifier: '5e8cbdd1-f504-4a41-a175-c51c9b9039d5',
      label: 'Our legal entities',
      description:
        'The names and aliases of your own side, separated by " | ". The counterparty of a document is the party that is not one of these. Empty: no counterparty is proposed.',
      type: 'TEXT',
      value: '',
    },
    INTAKE_WEBHOOK_SECRET: {
      universalIdentifier: 'b0d9fb8b-0850-4735-ab8f-34c6223034d8',
      label: 'Inbound email webhook secret',
      description:
        'Shared secret the email provider (or your adapter) uses to sign inbound email webhooks: HMAC-SHA256 of the raw body in the X-CLM-Signature header.',
      type: 'TEXT',
      isSecret: true,
    },
    NDA_SELF_SERVICE_MAX_VALUE: {
      universalIdentifier: 'c8404ba2-0aa7-4a3c-9644-4089e34d44c3',
      label: 'NDA self-service cap',
      description:
        'New NDA requests at or under this value (major units) get a draft and an approval step opened automatically. 25000 by default.',
      type: 'NUMBER',
      value: 25000,
    },
    ROUTES_ACCEPT_API_KEYS: {
      universalIdentifier: '7b98a162-e593-4048-ac8b-e9c0d3691c9e',
      label: 'Routes accept API keys',
      description:
        "true lets API keys call the app routes with the app's own permissions (development, seeding, trusted integrations). Leave empty in production: routes then act only for signed-in members, within their role.",
      type: 'TEXT',
      value: 'false',
    },
    ALERT_LEAD_DAYS: {
      universalIdentifier: '963fd11c-b20a-4ae3-a222-33003b135831',
      label: 'Renewal alert lead time (days)',
      description:
        'How many days before a notice deadline or expiry the daily sweep creates an Obligation and marks the contract Expiring.',
      type: 'NUMBER',
      value: 90,
    },
    S3_ACCESS_KEY_ID: {
      universalIdentifier: 'e772b376-207b-4fea-b83a-bf053e754b3d',
      label: 'S3 access key id',
      type: 'TEXT',
      value: '',
      isRequired: true,
    },
    S3_SECRET_ACCESS_KEY: {
      universalIdentifier: 'c4c25423-73eb-4037-a226-d23f165adb0b',
      label: 'S3 secret access key',
      description:
        'Dev default is the local MinIO root password. Set a real secret before any customer data.',
      type: 'TEXT',
      isSecret: true,
      isRequired: true,
    },
  },
});
