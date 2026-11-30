import { defineConfig, devices } from '@playwright/test'

// End-to-end tests (docs/testing.md). Only tests/e2e: the *.test.ts files elsewhere are Vitest's.
// The main-path test, its web server and axe checks are written in Phase 9.
export default defineConfig({
  testDir: 'tests/e2e',
  forbidOnly: !!process.env.CI,
  projects: [{ name: 'mobile-chrome', use: { ...devices['Pixel 7'] } }],
})
