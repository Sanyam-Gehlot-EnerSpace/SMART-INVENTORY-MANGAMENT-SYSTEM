import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    fileParallelism: false,
    globalSetup: ['./src/test/global-setup.ts'],
    testTimeout: 15000,
  },
});
