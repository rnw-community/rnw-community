import { createVitestConfig } from '../../get-vitest.config.mts';

const turboModuleRequire = "require('../../NativePayments')";

export default createVitestConfig({
    plugins: [
        {
            name: 'native-payments-turbo-module-import',
            enforce: 'pre',
            transform: (code: string, id: string) =>
                id.endsWith('/src/class/native-payments/native-payments.ts') && code.includes(turboModuleRequire)
                    ? {
                          code: `import * as nativePaymentsSpec from '../../NativePayments';\n${code.replace(turboModuleRequire, 'nativePaymentsSpec')}`,
                          map: null,
                      }
                    : null,
        },
    ],
    test: {
        coverage: {
            include: ['src/**/*.ts'],
            exclude: ['src/**/*.web.ts'],
            thresholds: { statements: 100, branches: 100, functions: 100, lines: 100 },
        },
    },
});
