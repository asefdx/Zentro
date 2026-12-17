import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // The e2e tests talk to the real dev database but use their own JWT settings,
    // so they never depend on (or print) the developer's real JWT_SECRET.
    env: {
      JWT_SECRET: 'e2e-test-secret-only-for-automated-tests-0123456789',
      JWT_EXPIRES_IN: '1h',
      NODE_ENV: 'test',
    },
    // Auth e2e tests create and delete users in the same database.
    fileParallelism: false,
    testTimeout: 30000,
    hookTimeout: 30000,
  },
});
