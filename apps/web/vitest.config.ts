import { defineConfig } from 'vitest/config';

// Unit tests for web utilities and (later) components. Browser flows live in /e2e (Playwright).
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
