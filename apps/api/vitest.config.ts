import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: 'api',
    environment: 'node',
    include: ['test/**/*.test.ts', 'src/**/*.test.ts'],
    // Hashowanie scrypt (N=2^15) i serwery na losowych portach: zostawiamy zapas czasu.
    testTimeout: 20_000,
  },
});
