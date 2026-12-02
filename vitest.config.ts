import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    // Every test file gets its own in-memory database and a known signing secret.
    env: {
      NODE_ENV: 'test',
      DATABASE_PATH: ':memory:',
      JWT_SECRET: 'test-secret-that-is-long-enough-for-production-checks',
      ENABLE_DEV_AUTH_SHORTCUTS: 'false',
      FIREBASE_PROJECT_ID: 'mountech-test',
      SMTP_HOST: '',
    },
    silent: true,
  },
});
