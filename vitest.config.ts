import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    globals: true,
    environment: 'happy-dom',
    include: ['tests/**/*.test.{ts,tsx}'],
    exclude: ['tests/package/**', 'node_modules/**'],
    reporters: ['verbose'],
    // Keep the vitest 1 default set of faked APIs. Newer vitest also fakes
    // `performance`, which drops the performance.memory mock from tests/setup.ts.
    fakeTimers: {
      toFake: [
        'setTimeout',
        'clearTimeout',
        'setImmediate',
        'clearImmediate',
        'setInterval',
        'clearInterval',
        'Date',
      ],
    },
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['scripts/**', 'src/**/*.d.ts', 'src/**/index.ts', 'src/types.ts'],
      thresholds: {
        statements: 85,
        branches: 85,
        functions: 75,
        lines: 85,
      },
    },
    setupFiles: ['./tests/setup.ts'],
  },
})
