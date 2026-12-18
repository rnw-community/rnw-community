import { setUpTests } from 'react-native-reanimated';
import { expect, vi } from 'vitest';

vi.mock('expo', () => ({ requireNativeView: () => 'ScreenChromeProgressiveBlurView' }));

Object.assign(globalThis, { expect });
setUpTests();
