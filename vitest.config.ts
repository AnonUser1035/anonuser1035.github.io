import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    include: ['src/**/__tests__/**/*.test.ts'],
    sequence: { shuffle: true },
    // Some tests run whole site builds or thousands of simulated pen clicks:
    // about 1.5 s on a laptop, but past the 5 s default on CI's shared runners.
    testTimeout: 20_000,
  },
});
