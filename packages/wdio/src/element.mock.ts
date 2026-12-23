import { vi } from 'bun:test';

import type { ComponentConfigInterface } from './type';
import type { ChainablePromiseArray, ChainablePromiseElement } from 'webdriverio';
import './wdio.mock';

export class MockElementPromise<T> extends Promise<T> {}

const mockElementMethods = {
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
    scrollIntoView: vi.fn(() => Promise.resolve(void 0)),
    getAttribute: vi.fn(() => Promise.resolve('')),
    getElement: vi.fn((): Promise<unknown> => Promise.resolve(mockElementMethods)),
    parentElement: vi.fn((): Promise<unknown> => Promise.resolve(mockElementMethods)),
    testID$: vi.fn((): unknown => MockElementPromise.resolve(mockElementMethods)),
    testID$$: vi.fn((): unknown => MockElementPromise.resolve([mockElementMethods])),
    // oxlint-disable-next-line id-length
    $: vi.fn((): unknown => MockElementPromise.resolve(mockElementMethods)),
    $$: vi.fn((): unknown => MockElementPromise.resolve([mockElementMethods])),
};

// oxlint-disable-next-line typescript/no-unsafe-type-assertion, typescript/no-unnecessary-type-parameters -- partial fakes stand in for full WebdriverIO types
export const castMock = <T>(fake: unknown): T => fake as T;

export const mockElement = castMock<WebdriverIO.Element>(mockElementMethods);

void Object.assign(MockElementPromise.prototype, mockElementMethods);

const elImplementation = (): ChainablePromiseElement =>
    castMock<ChainablePromiseElement>(MockElementPromise.resolve(mockElement));
const elsImplementation = (): ChainablePromiseArray => castMock<ChainablePromiseArray>(Promise.resolve([mockElement]));

export const mockDefaultConfig: ComponentConfigInterface = {
    elSelectorFn: vi.fn(elImplementation),
    elsSelectorFn: vi.fn(elsImplementation),
    elsIndexSelectorFn: vi.fn(elImplementation),
};
export const mockDefault$Config: ComponentConfigInterface = {
    elSelectorFn: vi.fn(elImplementation),
    elsSelectorFn: vi.fn(elsImplementation),
    elsIndexSelectorFn: vi.fn(elImplementation),
};

vi.mock('./config/default$-component.config', () => ({ default$ComponentConfig: () => mockDefault$Config }));
vi.mock('./config/default-component.config', () => ({ defaultComponentConfig: () => mockDefaultConfig }));
vi.mock('./command/el.command', () => ({ el$: vi.fn(elImplementation) }));
vi.mock('./command/els.command', () => ({ els$: vi.fn(elsImplementation) }));
