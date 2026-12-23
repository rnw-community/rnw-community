import { catchError, isObservable, tap, throwError } from 'rxjs';

import { createInterceptor } from '@rnw-community/decorators-core';
import { isPromise } from '@rnw-community/shared';

import type { CreateHistogramMetricOptionsInterface } from '../../interface/create-histogram-metric-options.interface';
import type { HistogramOptionsInterface } from '../../interface/histogram-options.interface';
import type { InterceptorMiddleware } from '@rnw-community/decorators-core';
import type { AnyFn, MethodDecoratorType } from '@rnw-community/shared';

const resolveLabelsSafely = <TArgs extends readonly unknown[]>(
    labelsFn: HistogramOptionsInterface<TArgs>['labels'],
    args: TArgs,
    onLabelsError: CreateHistogramMetricOptionsInterface['onLabelsError']
): Readonly<Record<string, string>> | undefined => {
    if (labelsFn === void 0) {
        return void 0;
    }
    try {
        return labelsFn(args);
    } catch (err) {
        try {
            onLabelsError?.(err, args);
        } catch {
            void 0;
        }

        return void 0;
    }
};

const buildHistogramMiddleware = <TArgs extends readonly unknown[]>(
    options: CreateHistogramMetricOptionsInterface,
    config?: HistogramOptionsInterface<TArgs>
): InterceptorMiddleware<TArgs> => {
    // oxlint-disable-next-line eslint-js/max-statements -- single cohesive observe-on-terminal path across sync/Promise/Observable shapes
    const middleware: InterceptorMiddleware<TArgs> = (context, next) => {
        const start = performance.now();
        const observeOnTerminal = (): void => {
            options.transport.observe(
                config?.name ?? `${context.className}_${context.methodName}_duration_ms`,
                performance.now() - start,
                resolveLabelsSafely(config?.labels, context.args, options.onLabelsError)
            );
        };

        let raw: unknown;
        try {
            raw = next();
        } catch (err) {
            observeOnTerminal();
            throw err;
        }

        if (isPromise(raw)) {
            return Promise.resolve(raw).then(
                value => {
                    observeOnTerminal();

                    return value;
                },
                (err: unknown) => {
                    observeOnTerminal();
                    throw err;
                }
            );
        }
        if (isObservable(raw)) {
            return raw.pipe(
                tap({ complete: observeOnTerminal }),
                catchError((err: unknown) => {
                    observeOnTerminal();

                    return throwError(() => err);
                })
            );
        }
        observeOnTerminal();

        return raw;
    };

    return middleware;
};

/**
 * Creates a `HistogramMetric` method decorator factory bound to a transport that observes the duration of sync, `Promise`, and `Observable` methods.
 *
 * @see https://github.com/rnw-community/rnw-community/blob/master/packages/histogram-metric-decorator/readme.md#createhistogrammetricdecorator
 */
export const createHistogramMetricDecorator =
    (options: CreateHistogramMetricOptionsInterface) =>
    <K extends AnyFn, TArgs extends Parameters<K> = Parameters<K>>(
        config?: HistogramOptionsInterface<TArgs>
    ): MethodDecoratorType<K> =>
        // oxlint-disable-next-line slop/no-chained-type-assertions -- the AnyFn interceptor decorator cannot be related to the method-typed decorator MethodDecoratorType<K>
        createInterceptor<TArgs, unknown>({
            middleware: buildHistogramMiddleware<TArgs>(options, config),
            // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the AnyFn interceptor decorator cannot be related to the method-typed decorator MethodDecoratorType<K>
        }) as unknown as MethodDecoratorType<K>;
