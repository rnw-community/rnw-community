import { createVitestConfig } from '../../get-vitest.config.mts';

export default createVitestConfig({ test: { expect: { requireAssertions: false } } });
