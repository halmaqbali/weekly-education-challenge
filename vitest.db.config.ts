import { defineConfig } from 'vitest/config';

// Database integration tests. Run with `npm run test:db`, which starts a
// local Postgres, applies the migrations and seed, and sets TEST_DATABASE_URL.
export default defineConfig({
  test: {
    include: ['tests/db/**/*.test.ts'],
    environment: 'node',
    fileParallelism: false,
    testTimeout: 30_000,
  },
});
