import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    // core and data tests run in plain Node; screen tests set jsdom with a comment at the top of the file
    environment: 'node',
    include: ['tests/**/*.test.{js,jsx}'],
    exclude: ['tests/rules/**', 'tests/e2e/**', 'node_modules/**'], // rules: npm run test:rules; browser: npm run test:e2e
    setupFiles: ['tests/setup.js'],
    coverage: {
      provider: 'v8',
      include: ['src/**'],
      // main.jsx only mounts the page; firestore.js needs a real database (its rules are tested in the emulator).
      exclude: ['src/main.jsx', 'src/data/firestore.js'],
      reporter: ['text-summary', 'html'],
      // npm test fails if coverage drops below these (it was about 97% when they were set).
      thresholds: { statements: 95, branches: 90, functions: 90, lines: 95 },
    },
  },
});
