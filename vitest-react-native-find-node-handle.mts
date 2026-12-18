import { createRequire } from 'node:module';
import { join } from 'node:path';

const packageRequire = createRequire(join(process.cwd(), 'package.json'));
const reactNative: object = packageRequire('react-native');
const rendererImplementation: { findNodeHandle: unknown } = packageRequire(
    'react-native/Libraries/ReactNative/RendererImplementation'
);

Object.defineProperty(reactNative, 'findNodeHandle', {
    configurable: true,
    enumerable: true,
    get: () => rendererImplementation.findNodeHandle,
});
