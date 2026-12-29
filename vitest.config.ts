import { defineConfig } from 'vitest/config';

// Każdy pakiet ma własny vitest.config.ts (środowisko node albo jsdom).
export default defineConfig({
  test: {
    projects: ['packages/*', 'apps/*'],
    passWithNoTests: true,
  },
});
