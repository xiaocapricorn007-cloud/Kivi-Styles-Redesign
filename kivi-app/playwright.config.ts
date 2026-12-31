import { defineConfig } from '@playwright/test';

// Two production builds are served: one with a dummy key (the model call is stubbed in the tests) and one without a key.
// BASE_PORT and WORKERS can be changed from the command line.
const port = Number(process.env.BASE_PORT || 8640);
const serve = (name: string, key: string, p: number) => ({
  command: `npx vite build --logLevel error --outDir node_modules/.e2e/${name} && npx vite preview --outDir node_modules/.e2e/${name} --host 127.0.0.1 --port ${p} --strictPort`,
  url: `http://127.0.0.1:${p}`,
  env: { VITE_GEMINI_API_KEY: key },
  timeout: 120_000,
  reuseExistingServer: false,
});

export default defineConfig({
  testDir: './tests',
  outputDir: './node_modules/.e2e/results',
  timeout: 30_000,
  expect: { timeout: 4_000 },
  workers: Number(process.env.WORKERS || 2),
  fullyParallel: true,
  reporter: [['list']],
  use: { baseURL: `http://127.0.0.1:${port}`, channel: 'chrome', viewport: { width: 1600, height: 1000 }, permissions: ['clipboard-read', 'clipboard-write'] },
  metadata: { noKeyURL: `http://127.0.0.1:${port + 1}` },
  webServer: [serve('key', 'test-key', port), serve('nokey', '', port + 1)],
});
