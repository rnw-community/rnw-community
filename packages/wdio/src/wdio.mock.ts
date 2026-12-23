import { vi } from 'bun:test';

/* oxlint-disable */
import type { ChainablePromiseArray, ChainablePromiseElement } from 'webdriverio';

const mockWdioElement = {
    elementId: 'test-element-id',
    click: vi.fn(() => Promise.resolve(void 0)),
    getText: vi.fn(() => Promise.resolve('')),
    isDisplayed: vi.fn(() => Promise.resolve(true)),
    isExisting: vi.fn(() => Promise.resolve(true)),
    waitForExist: vi.fn(() => Promise.resolve(void 0)),
    waitForDisplayed: vi.fn(() => Promise.resolve(void 0)),
    waitForEnabled: vi.fn(() => Promise.resolve(void 0)),
    setValue: vi.fn(() => Promise.resolve(void 0)),
    getLocation: vi.fn(() => Promise.resolve({ x: 0, y: 0 })),
    getSize: vi.fn(() => Promise.resolve({ width: 0, height: 0 })),
} as unknown as WebdriverIO.Element;

vi.mock('@wdio/globals', () => ({
    $: vi.fn().mockImplementation(() => Promise.resolve(mockWdioElement) as unknown as ChainablePromiseElement),
    $$: vi.fn().mockImplementation(() => Promise.resolve([mockWdioElement]) as unknown as ChainablePromiseArray),
    browser: {
        $: vi.fn(() => Promise.resolve(mockWdioElement) as unknown as ChainablePromiseElement),
        $$: vi.fn(() => Promise.resolve([mockWdioElement]) as unknown as ChainablePromiseArray),
        capabilities: {
            browserName: 'test-browser-name',
        },
    },
}));
