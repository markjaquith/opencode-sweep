import { defineConfig, devices } from '@playwright/test'

const baseURL = 'http://127.0.0.1:4343'
export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.pw.ts',
  timeout: 75000,
  workers: 2,
  use: { baseURL, screenshot: 'only-on-failure', actionTimeout: 5000 },
  webServer: { command: 'bun run --bun astro preview --ignore-lock --host 127.0.0.1 --port 4343', url: baseURL },
  projects: [
    { name: 'chromium', use: devices['Desktop Chrome'] },
    { name: 'firefox', use: devices['Desktop Firefox'] },
    { name: 'webkit', use: devices['Desktop Safari'] },
    { name: 'iphone', use: devices['iPhone 13'] },
    { name: 'android', use: devices['Pixel 7'] },
  ],
})
