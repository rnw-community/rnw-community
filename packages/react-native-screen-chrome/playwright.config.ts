import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
    testDir: './web-e2e',
    outputDir: './node_modules/.cache/web-e2e-results',
    forbidOnly: true,
    retries: 0,
    reporter: 'list',
    projects: [
        {
            name: 'chromium',
            testMatch: ['edge-fade.e2e.ts', 'edge-fade-matrix.e2e.ts'],
            use: {
                ...devices['Desktop Chrome'],
                viewport: { width: 400, height: 600 },
                launchOptions: { args: ['--disable-lcd-text'] },
            },
        },
        {
            name: 'webkit',
            testMatch: 'edge-fade-webkit.e2e.ts',
            use: { ...devices['iPhone 14'] },
        },
    ],
});
