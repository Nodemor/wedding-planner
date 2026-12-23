import { defineConfig } from 'tsup';

// Bundles the API and its production dependencies (including the workspace package @wedding/shared)
// into one file, so the production Docker image needs no node_modules.
export default defineConfig({
  entry: ['src/index.ts'],
  format: ['cjs'],
  platform: 'node',
  target: 'node22',
  noExternal: [/.*/],
  // The embedded database is for development only, and pg-native is an optional extra of pg.
  external: ['@electric-sql/pglite', 'pg-native'],
  sourcemap: true,
  clean: true,
});
