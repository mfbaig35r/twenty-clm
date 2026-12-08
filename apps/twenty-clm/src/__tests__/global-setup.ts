import { runTwenty } from './run-twenty';

function validateEnvironmentOrThrow(): { apiUrl: string; apiKey: string } {
  const apiUrl = process.env.TWENTY_API_URL;
  const apiKey = process.env.TWENTY_API_KEY;

  if (!apiUrl || !apiKey) {
    throw new Error(
      'TWENTY_API_URL and TWENTY_API_KEY must be set.\n' +
        'Or set them in vitest env config.',
    );
  }
  // setup() uninstalls the app, which drops every CLM record in the workspace. That is fine on the disposable
  // test instance and catastrophic on the dev workspace with the seeded repository (it happened on 8 December).
  const disposable = /:2021(\/|$)/.test(apiUrl) || /test/i.test(apiUrl);
  if (!disposable && process.env.TWENTY_INTEGRATION_ALLOW_REINSTALL !== 'yes') {
    throw new Error(
      `Refusing to run integration tests against ${apiUrl}: they uninstall and reinstall the app, which deletes every CLM record. ` +
        'Point TWENTY_API_URL at the test instance (:2021), or set TWENTY_INTEGRATION_ALLOW_REINSTALL=yes if you really mean it.',
    );
  }

  return { apiUrl, apiKey };
}

async function checkServerOrThrow(apiUrl: string) {
  const response = await fetch(`${apiUrl}/healthz`).catch(() => {
    throw new Error(
      `Twenty server is not reachable at ${apiUrl}. ` +
        'Make sure the server is running before executing integration tests.',
    );
  });

  if (!response.ok) {
    throw new Error(`Server at ${apiUrl} returned ${response.status}`);
  }
}

export async function setup() {
  const { apiUrl } = validateEnvironmentOrThrow();

  await checkServerOrThrow(apiUrl);
  await teardown();

  const result = await runTwenty(['app', 'apply', '--create']);

  if (!result.ok) {
    throw new Error(
      `App apply failed: ${result.error.code} ${result.error.message}`,
    );
  }
}

export async function teardown() {
  const result = await runTwenty(['app', 'uninstall', '--yes']);

  if (!result.ok && result.error.code !== 'APP_NOT_INSTALLED') {
    throw new Error(
      `App uninstall failed: ${result.error.code} ${result.error.message}`,
    );
  }
}
