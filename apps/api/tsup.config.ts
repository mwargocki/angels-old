import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/server.ts'],
  format: ['esm'],
  target: 'node22',
  platform: 'node',
  outDir: 'dist',
  clean: true,
  sourcemap: true,
  // Pakiet współdzielony jest publikowany jako źródła TS, więc wbudowujemy go w bundle.
  noExternal: ['@angels/shared'],
});
