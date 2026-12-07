import { type EditorConfig } from 'src/types/editor-config';

const required = (
  env: Record<string, string | undefined>,
  key: string,
): string => {
  const value = env[key]?.trim();
  if (!value)
    throw new Error(
      `${key} is not configured. Set it under Settings > Apps > Twenty CLM > Variables.`,
    );
  return value;
};

/** Single reader for the browser-editor variables. */
export const readEditorConfig = (
  env: Record<string, string | undefined> = process.env,
): EditorConfig => ({
  onlyofficePublicUrl: required(env, 'ONLYOFFICE_PUBLIC_URL').replace(
    /\/$/,
    '',
  ),
  onlyofficeInternalUrl: (
    env.ONLYOFFICE_INTERNAL_URL?.trim() ||
    required(env, 'ONLYOFFICE_PUBLIC_URL')
  ).replace(/\/$/, ''),
  onlyofficeJwtSecret: required(env, 'ONLYOFFICE_JWT_SECRET'),
  callbackBaseUrl: required(env, 'EDITOR_CALLBACK_BASE_URL').replace(/\/$/, ''),
});
