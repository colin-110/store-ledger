// Only the Firestore rules tests, run inside the emulator by `npm run test:rules`.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { include: ['tests/rules/**/*.test.js'], environment: 'node', testTimeout: 20000, hookTimeout: 60000, fileParallelism: false },
});
