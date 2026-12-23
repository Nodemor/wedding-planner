import { defineConfig } from 'vitest/config';

// Route and database tests run the real migrations on an in-memory Postgres (PGlite), so they
// need no Docker and no server. Set TEST_DATABASE_URL to use a disposable local Postgres instead.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'test/**/*.test.ts'],
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
