import { createVitestConfig } from '../../get-vitest.config.mts';

export default createVitestConfig({ test: { sequence: { shuffle: { tests: true } } } });
