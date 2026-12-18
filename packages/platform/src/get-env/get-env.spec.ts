import { describe, expect, it, vi } from 'vitest';

import { getEnv } from './get-env';

vi.mock('react-native-config', () => ({ Config: {} }));

describe('getEnv', () => {
    it('should return undefined if variable is not defined', () => {
        expect.hasAssertions();

        expect(getEnv('TEST')).toBeUndefined();
    });
});
