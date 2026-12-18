import { createRequire } from 'node:module';

import { setUpTests } from 'react-native-reanimated';
import { expect } from 'vitest';

const nodeRequire = createRequire(import.meta.url);
const reactNative = nodeRequire('react-native');
const rendererImplementation = nodeRequire('react-native/Libraries/ReactNative/RendererImplementation');

Object.defineProperty(reactNative, 'findNodeHandle', {
    configurable: true,
    enumerable: true,
    get: () => rendererImplementation.findNodeHandle,
});

Object.assign(globalThis, { expect });
setUpTests();
