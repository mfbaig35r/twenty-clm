import basicSsl from '@vitejs/plugin-basic-ssl';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// Office add-ins must be served over HTTPS. basicSsl mints a self-signed cert for local dev;
// trust it once in Keychain (see README) or run `npx office-addin-dev-certs install` and point server.https at those files.
export default defineConfig({
  plugins: [react(), basicSsl()],
  server: { port: 3100, strictPort: true, host: 'localhost' },
  preview: { port: 3100 },
  build: { target: 'es2020', rollupOptions: { input: { taskpane: 'taskpane.html' } } },
  test: { include: ['src/**/*.spec.ts'] },
});
