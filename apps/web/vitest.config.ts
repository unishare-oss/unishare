import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./vitest.setup.ts'],
    // jsdom workers are memory-heavy; more than 3 swaps an 8 GB machine.
    maxWorkers: 3,
    // Slow CI runners push some jsdom tests past the 5 s default under load.
    testTimeout: 15_000,
  },
  resolve: {
    alias: {
      '@fixtures/link-candidate-cases.json': path.resolve(
        __dirname,
        '../../packages/types/src/link-candidate-cases.json',
      ),
      '@': path.resolve(__dirname, '.'),
    },
  },
})
