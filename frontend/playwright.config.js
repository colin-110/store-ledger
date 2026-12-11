// Browser tests: the built site in Chrome at phone size, against tests/e2e/fake-server.js.
// Run with: npm run test:e2e
import { defineConfig, devices } from '@playwright/test';

const API = 'http://localhost:4010';

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: false, // one fake server holds the data
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:4173',
    trace: 'retain-on-failure',
    // On a laptop, use the Chrome already installed; CI installs Playwright's own.
    ...(process.env.CI ? {} : { channel: 'chrome' }),
  },
  projects: [
    { name: 'phone', use: { ...devices['Pixel 7'], ...(process.env.CI ? {} : { channel: 'chrome' }) } },
    { name: 'small-phone', use: { ...devices['Galaxy S9+'], viewport: { width: 320, height: 640 }, ...(process.env.CI ? {} : { channel: 'chrome' }) } },
  ],
  webServer: [
    { command: 'node tests/e2e/fake-server.js', url: `${API}/entries`, reuseExistingServer: false },
    {
      // The real production build, talking to the fake backend instead of Firestore
      command: 'vite build --outDir dist-e2e --emptyOutDir && vite preview --outDir dist-e2e --port 4173 --strictPort',
      url: 'http://localhost:4173',
      env: { VITE_DATA_BACKEND: 'api', VITE_API_URL: API },
      reuseExistingServer: false,
      timeout: 120000,
    },
  ],
});
