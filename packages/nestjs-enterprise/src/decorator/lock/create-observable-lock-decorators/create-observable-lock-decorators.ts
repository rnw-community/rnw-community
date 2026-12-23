import { Inject } from '@nestjs/common';
import { EMPTY, type Observable, catchError, defer, isObservable, of, throwError } from 'rxjs';

import { LockBusyError, createLockMiddleware$ } from '@rnw-community/lock-decorator';
import { isDefined } from '@rnw-community/shared';

import { createLockServiceStore } from '../create-lock-service-store';
import { LOCK_SERVICE_NOT_INJECTED_MESSAGE } from '../lock-service-not-injected-message.const';
import { resolveResources } from '../resolve-resources';
import { RESOURCE_SEPARATOR } from '../resource-separator.const';

import type { PreDecoratorFunction } from '../../../type/pre-decorator-function.type';
import type { LockServiceInterface } from '../interface/lock-service.interface';
import type { LockModeType } from '@rnw-community/lock-decorator';
import type { AbstractConstructor, MethodDecoratorType } from '@rnw-community/shared';

// oxlint-disable-next-line typescript/no-explicit-any -- decorator generic must accept any-parameter method
type ObservableReturningFn = (...args: readonly any[]) => Observable<unknown>;

type ObservableRecoveryType<TResult> = TResult extends Observable<infer TValue> ? TValue | Observable<TValue> : never;
type ObservableRecoveryFnType<K extends ObservableReturningFn> = (error: unknown) => ObservableRecoveryType<ReturnType<K>>;

class MethodThrownError extends Error {
    constructor(readonly cause: unknown) {
        super('method-thrown');
        this.name = 'MethodThrownError';
    }
}

const recoverFromAcquireError = <TResult>(
    error: unknown,
    mode: LockModeType,
    catchErrorFn$: ((error: unknown) => TResult | Observable<TResult>) | undefined
): Observable<unknown> => {
    let normalized: unknown = error;
    if (error instanceof LockBusyError) {
        if (mode === 'exclusive' && !isDefined(catchErrorFn$)) {
            return EMPTY;
        }
        const keys = error.key.split(RESOURCE_SEPARATOR).join(', ');
        normalized = new Error(`Lock not acquired for keys: ${keys}`);
    }
    if (isDefined(catchErrorFn$)) {
        const recovery = catchErrorFn$(normalized);

        return isObservable(recovery) ? recovery : of(recovery);
    }
    throw normalized;
};

const recoverFromMethodError = <TResult>(
    error: unknown,
    catchErrorFn$: ((error: unknown) => TResult | Observable<TResult>) | undefined
): Observable<unknown> => {
    if (isDefined(catchErrorFn$)) {
        const recovery = catchErrorFn$(error);

        return isObservable(recovery) ? recovery : of(recovery);
    }
    throw error;
};

/**
 * Creates the `SequentialLock$` and `ExclusiveLock$` decorators for `Observable` methods, bound through NestJS DI to an injectable `LockServiceInterface`.
 *
 * @see https://github.com/rnw-community/rnw-community/blob/master/packages/nestjs-enterprise/src/decorator/lock/create-observable-lock-decorators/create-observable-lock-decorators.md
 */
export const createObservableLockDecorators = (
    serviceToken: AbstractConstructor<LockServiceInterface>,
    defaultDuration: number
) => {
    const serviceSymbol = Symbol('LockService');

    const makeDecorator =
        (mode: LockModeType) =>
        <K extends ObservableReturningFn, TArgs extends Parameters<K>>(
            preLock: PreDecoratorFunction<TArgs, string[]> | string[],
            catchErrorFn$?: ObservableRecoveryFnType<K>,
            duration?: number
        ): MethodDecoratorType<K> =>
        (target, propertyKey, descriptor) => {
            Inject(serviceToken)(target, serviceSymbol);

            const methodName = `${target.constructor.name}::${String(propertyKey)}`;
            // oxlint-disable-next-line typescript/no-unsafe-type-assertion, slop/no-chained-type-assertions -- the legacy descriptor value cannot be related to the typed original method
            const originalMethod = descriptor.value as unknown as (this: unknown, ...args: TArgs) => unknown;
            const effectiveDuration = duration ?? defaultDuration;

            // oxlint-disable-next-line slop/no-chained-type-assertions -- the lock wrapper cannot be related to the decorated method type K
            descriptor.value = function observableLockDecorator(this: unknown, ...args: TArgs) {
                return defer(() => {
                    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the injected service is stored on the instance under a private symbol
                    const lockService = (this as Record<symbol, unknown>)[serviceSymbol] as LockServiceInterface | undefined;
                    if (!isDefined(lockService)) {
                        throw new Error(LOCK_SERVICE_NOT_INJECTED_MESSAGE);
                    }
                    const resources = resolveResources(preLock, args);
                    const joinedKey = resources.join(RESOURCE_SEPARATOR);
                    const store = createLockServiceStore(lockService, effectiveDuration);
                    const middleware = createLockMiddleware$<TArgs>(store, mode, joinedKey);
                    const context = { className: '', methodName, args, logContext: methodName };

                    return middleware(context, () => {
                        let innerResult: unknown;
                        try {
                            innerResult = originalMethod.apply(this, args);
                        } catch (err: unknown) {
                            return throwError(() => new MethodThrownError(err));
                        }
                        if (!isObservable(innerResult)) {
                            return throwError(
                                () => new MethodThrownError(new Error(`Method ${methodName} does not return an observable`))
                            );
                        }

                        return innerResult.pipe(
                            catchError((error: unknown) => throwError(() => new MethodThrownError(error)))
                        );
                    }).pipe(
                        catchError((error: unknown) =>
                            error instanceof MethodThrownError
                                ? recoverFromMethodError(error.cause, catchErrorFn$)
                                : recoverFromAcquireError(error, mode, catchErrorFn$)
                        )
                    );
                });
                // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the lock wrapper cannot be related to the decorated method type K
            } as unknown as K;

            return descriptor;
        };

    return {
        SequentialLock$: makeDecorator('sequential'),
        ExclusiveLock$: makeDecorator('exclusive'),
    };
};
