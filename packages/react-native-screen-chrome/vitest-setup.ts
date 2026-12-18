import { createRequire } from 'node:module';

import { setUpTests } from 'react-native-reanimated';
import { expect, vi } from 'vitest';

const nodeRequire = createRequire(import.meta.url);
const reactNative = nodeRequire('react-native');
const rendererImplementation = nodeRequire('react-native/Libraries/ReactNative/RendererImplementation');

Object.defineProperty(reactNative, 'findNodeHandle', {
    configurable: true,
    enumerable: true,
    get: () => rendererImplementation.findNodeHandle,
});

vi.mock('expo', () => ({ requireNativeView: () => 'ScreenChromeProgressiveBlurView' }));

Object.assign(globalThis, { expect });
setUpTests();
