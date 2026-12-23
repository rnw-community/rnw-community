import { describe, expect, it } from 'bun:test';

import appPlugin from './app.plugin';
import { withPayments } from './expo-plugins/with-payments';

describe('app.plugin', () => {
    it('exposes withPayments as the Expo config plugin entry', () => {
        expect(appPlugin).toBe(withPayments);
    });
});
