import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

const root = fileURLToPath(new URL('.', import.meta.url))

export default defineConfig({
  // Always run from the project root, whatever folder npm was started in.
  root,
  test: {
    environment: 'node',
    include: ['server/tests/**/*.test.ts', 'client/tests/**/*.test.tsx'],
    testTimeout: 30_000,
    hookTimeout: 60_000,
    env: {
      NODE_ENV: 'test',
      // Uploaded files go to a throwaway folder; the database is created
      // in-memory by the test setup, so DATABASE_URL must stay unset.
      UPLOADS_DIR: path.join(root, 'data', 'test-uploads'),
      // Lets the webhook tests present a valid signature.
      FLUTTERWAVE_WEBHOOK_HASH: 'test-webhook-secret',
      RATE_LIMIT: 'false',
    },
  },
})
