import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
  test: {
    fileParallelism: false,
    exclude: ['**/node_modules/**', '**/e2e/**'],
    env: {
      DATABASE_URL: 'file:./test.db',
    },
  },
});
