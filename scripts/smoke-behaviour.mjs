// Run by smoke-esm.mjs on real Node, from inside the scratch project that holds the packed tarballs:
// `node smoke-behaviour.mjs <cjs|esm> <package>`. A few calls per package prove the published build works on the
// consumer's Node line; the unit suites stay the place for edge cases.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const [format, pkg] = process.argv.slice(2);
const require = createRequire(import.meta.url);
const load = async specifier => (format === 'cjs' ? require(specifier) : await import(specifier));
const own = async () => await load(`@rnw-community/${pkg}`);

// Plain Node cannot parse decorator syntax, so apply a method decorator the way the compiled output does.
const decorate = (Class, method, decorator) => {
    const descriptor = Object.getOwnPropertyDescriptor(Class.prototype, method);
    Object.defineProperty(Class.prototype, method, decorator(Class.prototype, method, descriptor) ?? descriptor);
};

const toPromise = async observable$ => {
    const { firstValueFrom } = await load('rxjs');

    return await firstValueFrom(observable$);
};

const withNestApp = async (module, run) => {
    const { NestFactory } = await load('@nestjs/core');
    const app = await NestFactory.createApplicationContext(module, { logger: false, abortOnError: false });
    try {
        await run(app);
    } finally {
        await app.close();
    }
};

const recordingNestLogger = async () => {
    const { Logger } = await load('@nestjs/common');
    const lines = [];
    const record = level => (message, context) => void lines.push([level, message, context]);
    Logger.overrideLogger({ log: record('log'), debug: record('debug'), error: record('error'), warn: record('warn') });

    return lines;
};

const checks = {
    shared: async () => {
        const { isDefined, isNotEmptyArray, isDecimalMonetaryValue, getErrorMessage, getDefined, cs } = await own();
        assert.equal(isDefined(0), true);
        assert.equal(isDefined(null), false);
        assert.equal(isNotEmptyArray([]), false);
        assert.equal(isDecimalMonetaryValue('10.50'), true);
        assert.equal(isDecimalMonetaryValue('10,50'), false);
        assert.equal(getErrorMessage(new Error('boom')), 'boom');
        assert.equal(
            getDefined(undefined, () => 'fallback'),
            'fallback'
        );
        assert.equal(cs(true, 'yes', 'no'), 'yes');
    },

    'decorators-core': async () => {
        const { createInterceptor } = await own();
        const seen = [];
        class Calculator {
            factor = 2;
            multiply(value) {
                return value * this.factor;
            }
        }
        decorate(
            Calculator,
            'multiply',
            createInterceptor({
                middleware: (context, next) => {
                    seen.push([context.className, context.methodName, context.args]);

                    return next() + 1;
                },
            })
        );
        assert.equal(new Calculator().multiply(5), 11);
        assert.deepEqual(seen, [['Calculator', 'multiply', [5]]]);
    },

    'log-decorator': async () => {
        const { createLogDecorator } = await own();
        const lines = [];
        const Log = createLogDecorator({
            transport: {
                log: message => void lines.push(`log ${message}`),
                debug: message => void lines.push(`debug ${message}`),
                error: (message, error) => void lines.push(`error ${message} ${error.message}`),
            },
        });
        class Service {
            async run(value) {
                if (value < 0) {
                    throw new Error('negative');
                }

                return value;
            }
        }
        decorate(
            Service,
            'run',
            Log('in', result => `out ${result}`, 'failed')
        );
        assert.equal(await new Service().run(3), 3);
        await assert.rejects(new Service().run(-1), /negative/u);
        assert.deepEqual(lines, ['log in', 'debug out 3', 'log in', 'error failed negative']);
    },

    'histogram-metric-decorator': async () => {
        const { createHistogramMetricDecorator } = await own();
        const observed = [];
        const HistogramMetric = createHistogramMetricDecorator({
            transport: { observe: (name, duration, labels) => void observed.push([name, duration >= 0, labels]) },
        });
        class Service {
            sync(id) {
                return id;
            }
            async later() {
                return 'done';
            }
        }
        decorate(Service, 'sync', HistogramMetric({ labels: ([id]) => ({ id }) }));
        decorate(Service, 'later', HistogramMetric({ name: 'later_ms' }));
        assert.equal(new Service().sync('a'), 'a');
        assert.equal(await new Service().later(), 'done');
        assert.deepEqual(observed, [
            ['Service_sync_duration_ms', true, { id: 'a' }],
            ['later_ms', true, undefined],
        ]);
    },

    'lock-decorator': async () => {
        const { createSequentialLockDecorator, createExclusiveLockDecorator, LockBusyError } = await own();
        const events = [];
        const held = new Set();
        const store = {
            acquire: async (key, mode) => {
                if (held.has(key)) {
                    throw new LockBusyError(key);
                }
                held.add(key);
                events.push(`acquire ${mode} ${key}`);

                return { key, mode, release: () => void (held.delete(key), events.push(`release ${key}`)) };
            },
        };
        class Service {
            async work(id) {
                return id;
            }
            async fail() {
                throw new Error('inside lock');
            }
            async only() {
                return 'only';
            }
        }
        decorate(
            Service,
            'work',
            createSequentialLockDecorator({ store })(([id]) => `work:${id}`)
        );
        decorate(Service, 'fail', createSequentialLockDecorator({ store })('fail'));
        decorate(Service, 'only', createExclusiveLockDecorator({ store })('only'));
        assert.equal(await new Service().work(7), 7);
        await assert.rejects(new Service().fail(), /inside lock/u);
        held.add('only');
        await assert.rejects(new Service().only(), LockBusyError);
        held.delete('only');
        assert.equal(await new Service().only(), 'only');
        assert.deepEqual(events, [
            'acquire sequential work:7',
            'release work:7',
            'acquire sequential fail',
            'release fail',
            'acquire exclusive only',
            'release only',
        ]);
    },

    'nestjs-enterprise': async () => {
        const { Log, HistogramMetric } = await own();
        const { register } = await load('prom-client');
        const lines = await recordingNestLogger();
        class Service {
            greet(name) {
                return `hello ${name}`;
            }
        }
        decorate(Service, 'greet', Log('greeting', 'greeted'));
        decorate(Service, 'greet', HistogramMetric('smoke_greet_seconds'));
        assert.equal(new Service().greet('node'), 'hello node');
        assert.deepEqual(
            lines.map(([level, message]) => [level, message]),
            [
                ['log', 'greeting'],
                ['debug', 'greeted'],
            ]
        );
        const { values } = await register.getSingleMetric('smoke_greet_seconds').get();
        assert.equal(values.find(entry => entry.metricName === 'smoke_greet_seconds_count').value, 1);
    },

    'nestjs-rxjs-lock': async () => {
        const { NestJSRxJSLockModule } = await own();
        const { of } = await load('rxjs');
        const calls = [];
        // redlock counts the keys its script touched, so echoing the key count grants and releases the lock
        const redis = { evalsha: async (_hash, keyCount, keysAndArgs) => (calls.push(keysAndArgs[0]), keyCount) };
        const [module, LockService] = NestJSRxJSLockModule.registerTypedAsync({ defaultExpireMs: 1000 });
        assert.equal(module.module, NestJSRxJSLockModule);
        const service = new LockService(redis);
        assert.equal(await toPromise(service.lock$('job', 'smoke', () => of('locked'))), 'locked');
        await new Promise(resolve => setImmediate(resolve));
        assert.deepEqual(calls, ['lock:smoke:job', 'lock:smoke:job']);
    },

    'nestjs-rxjs-logger': async () => {
        const { NestJSRxJSLoggerModule, NestJSRxJSLoggerService } = await own();
        const { of } = await load('rxjs');
        const { Module } = await load('@nestjs/common');
        class AppModule {}
        Module({ imports: [NestJSRxJSLoggerModule] })(AppModule);
        let lines = [];
        await withNestApp(AppModule, async app => {
            // Creating the application with `logger: false` replaces the logger, so record only after it.
            lines = await recordingNestLogger();
            const logger = await app.resolve(NestJSRxJSLoggerService);
            logger.setContext('smoke');
            assert.equal(await toPromise(of(2).pipe(logger.info(value => `value ${value}`))), 2);
        });
        assert.deepEqual(
            lines.filter(([, , context]) => context === 'smoke'),
            [['log', 'value 2', 'smoke']]
        );
    },

    'nestjs-rxjs-metrics': async () => {
        const { NestJSRxJSMetricsModule } = await own();
        const { of } = await load('rxjs');
        const { register } = await load('prom-client');
        const [MetricsModule, MetricsService] = NestJSRxJSMetricsModule.create({
            counterMetrics: { smoke_jobs_total: 'jobs' },
            gaugeMetrics: {},
            histogramMetrics: {},
            summaryMetrics: {},
            defaultMetrics: { enabled: false },
        });
        await withNestApp(MetricsModule, async app => {
            await toPromise(of(1).pipe(app.get(MetricsService).counter('smoke_jobs_total', 3)));
        });
        const { values } = await register.getSingleMetric('smoke_jobs_total').get();
        assert.equal(values[0].value, 3);
    },

    'nestjs-rxjs-redis': async () => {
        const { NestJSRxJSRedisService } = await own();
        const { of } = await load('rxjs');
        const data = new Map();
        const service = new NestJSRxJSRedisService({
            set: async (key, value) => void data.set(key, value),
            get: async key => data.get(key) ?? null,
        });
        assert.equal(await toPromise(service.set$('key', 'value', 10)), true);
        assert.equal(await toPromise(service.get$('key')), 'value');
        await assert.rejects(toPromise(service.get$('missing', 'not there')), /not there/u);
        const cached$ = of('computed').pipe(service.cache(10, key => of({ key })));
        assert.deepEqual(await toPromise(cached$), { key: 'computed' });
        assert.equal(data.get('computed'), '{"key":"computed"}');
    },

    'nestjs-typed-config': async () => {
        const { NestJSTypedConfigModule } = await own();
        const { Module } = await load('@nestjs/common');
        const Joi = (await load('joi')).default ?? (await load('joi'));
        process.env.SMOKE_PORT = '8080';
        const [ConfigModule, ConfigService] = NestJSTypedConfigModule.create(
            Joi.object({ SMOKE_PORT: Joi.number().required() })
        );
        class AppModule {}
        Module({ imports: [ConfigModule] })(AppModule);
        // Resolving the service proves the compiled decorator metadata wires `ConfigService` into its constructor.
        await withNestApp(AppModule, app => void assert.equal(app.get(ConfigService).get('SMOKE_PORT'), 8080));
    },

    'nestjs-webpack-swc': async () => {
        const { importTypeormWebpackMigrations, handleNestJSWebpackHmr } = await own();
        class First {}
        class Second {}
        const files = { './2-second.ts': { Second, name: 'x' }, './1-first.ts': { First } };
        const requireContext = Object.assign(file => files[file], { keys: () => Object.keys(files) });
        assert.deepEqual(importTypeormWebpackMigrations(requireContext), [First, Second]);
        const events = [];
        handleNestJSWebpackHmr(
            { close: async () => void events.push('close') },
            { hot: { accept: () => void events.push('accept'), dispose: callback => void callback() } }
        );
        assert.deepEqual(events, ['accept', 'close']);
    },

    // The entry point imports React Native, which plain Node cannot parse, so load the modules that do not.
    'react-native-payments': async () => {
        const root = path.dirname(require.resolve('@rnw-community/react-native-payments/package.json'));
        const file = async relative => {
            const target = path.join(root, 'dist', format, relative);

            return format === 'cjs' ? require(target) : await import(pathToFileURL(target).href);
        };
        const { createApplePayMethodData } = await file(
            'factory/create-apple-pay-method-data/create-apple-pay-method-data.js'
        );
        const { createGooglePayMethodData } = await file(
            'factory/create-google-pay-method-data/create-google-pay-method-data.js'
        );
        const { validateTotal } = await file('util/validate-total.util.js');
        const { DOMException } = await file('error/dom.exception.js');
        const { PaymentsErrorEnum } = await file('enum/payments-error.enum.js');

        const apple = createApplePayMethodData({ merchantIdentifier: 'merchant.smoke' });
        assert.equal(apple.supportedMethods, 'apple-pay');
        assert.ok(apple.data.supportedNetworks.length > 0);
        assert.equal(createGooglePayMethodData({}).data.environment, 'TEST');
        validateTotal({ label: 'Total', amount: { currency: 'EUR', value: '1.00' } }, TypeError);
        assert.throws(() => validateTotal({ label: 'Total', amount: { currency: 'EUR', value: '-1' } }, TypeError), {
            name: 'TypeError',
            message: /non-negative/u,
        });
        assert.equal(new DOMException(PaymentsErrorEnum.AbortError).name, PaymentsErrorEnum.AbortError);
    },
};

assert.ok(checks[pkg], `no behaviour check for ${pkg}`);
if (pkg.startsWith('nestjs-')) {
    await load('reflect-metadata');
}
await checks[pkg]();
// Some clients keep timers alive after the assertions are done.
process.exit(0);
