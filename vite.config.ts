/// <reference types="vitest" />
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: { outDir: 'dist', emptyOutDir: true, target: 'es2022' },
  test: {
    include: ['tests/unit/**/*.test.ts', 'tests/integration/**/*.test.ts'],
    exclude: ['tests/legacy/**', 'node_modules/**', 'dist/**', 'draft/**', 'draft-public/**', 'app/**'],
    environment: 'node',
    pool: 'forks',
    fileParallelism: false
  }
});