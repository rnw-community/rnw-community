import { Inject } from '@nestjs/common';

import { LockBusyError } from '@rnw-community/lock-decorator';
import { isDefined, isPromise } from '@rnw-community/shared';

import { createLockServiceStore } from '../create-lock-service-store';
import { LOCK_SERVICE_NOT_INJECTED_MESSAGE } from '../lock-service-not-injected-message.const';
import { resolveResources } from '../resolve-resources';
import { RESOURCE_SEPARATOR } from '../resource-separator.const';

import type { PreDecoratorFunction } from '../../../type/pre-decorator-function.type';
import type { LockServiceInterface } from '../interface/lock-service.interface';
import type { LockHandleInterface, LockModeType } from '@rnw-community/lock-decorator';
import type { AbstractConstructor, MethodDecoratorType } from '@rnw-community/shared';

type PromiseRecoveryType<TResult> = TResult extends Promise<infer TValue> ? TValue | Promise<TValue> : never;
// oxlint-disable-next-line typescript/no-explicit-any
type PromiseRecoveryFnType<K extends (...args: any[]) => Promise<unknown>> = (
    error: unknown
) => PromiseRecoveryType<ReturnType<K>>;

const safeRelease = async (handle: LockHandleInterface): Promise<void> => {
    try {
        await handle.release();
    } catch {
        void 0;
    }
};

const handleLockError = <TResult>(
    error: unknown,
    mode: LockModeType,
    catchErrorFn: ((error: unknown) => TResult | Promise<TResult>) | undefined
): TResult | Promise<TResult> | undefined => {
    const isExclusiveBusy = error instanceof LockBusyError && mode === 'exclusive' && !isDefined(catchErrorFn);
    const normalized =
        error instanceof LockBusyError
            ? new Error(`Lock not acquired for keys: ${error.key.split(RESOURCE_SEPARATOR).join(', ')}`)
            : error;
    if (isExclusiveBusy) {
        return void 0;
    }
    if (isDefined(catchErrorFn)) {
        return catchErrorFn(normalized);
    }
    throw normalized;
};

/**
 * Creates the `SequentialLock` and `ExclusiveLock` decorators for `Promise` methods, bound through NestJS DI to an injectable `LockServiceInterface`.
 *
 * @see https://github.com/rnw-community/rnw-community/blob/master/packages/nestjs-enterprise/src/decorator/lock/create-promise-lock-decorators/create-promise-lock-decorators.md
 */
export const createPromiseLockDecorators = (
    serviceToken: AbstractConstructor<LockServiceInterface>,
    defaultDuration: number
) => {
    const serviceSymbol = Symbol('LockService');

    const makeDecorator =
        (mode: LockModeType) =>
        // oxlint-disable-next-line typescript/no-explicit-any
        <K extends (...args: any[]) => Promise<unknown>, TArgs extends Parameters<K>>(
            preLock: PreDecoratorFunction<TArgs, string[]> | string[],
            catchErrorFn?: PromiseRecoveryFnType<K>,
            duration?: number
        ): MethodDecoratorType<K> =>
        (target, propertyKey, descriptor) => {
            Inject(serviceToken)(target, serviceSymbol);

            const methodName = `${target.constructor.name}::${String(propertyKey)}`;
            // oxlint-disable-next-line typescript/no-unsafe-type-assertion, slop/no-chained-type-assertions -- the legacy descriptor value cannot be related to the typed original method
            const originalMethod = descriptor.value as unknown as (this: unknown, ...args: TArgs) => unknown;
            const effectiveDuration = duration ?? defaultDuration;

            // oxlint-disable-next-line eslint-js/max-statements, slop/no-chained-type-assertions -- the lock wrapper cannot be related to the decorated method type K
            descriptor.value = async function promiseLockDecorator(this: unknown, ...args: TArgs): Promise<unknown> {
                // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the injected service is stored on the instance under a private symbol
                const lockService = (this as Record<symbol, unknown>)[serviceSymbol] as LockServiceInterface | undefined;
                if (!isDefined(lockService)) {
                    throw new Error(LOCK_SERVICE_NOT_INJECTED_MESSAGE);
                }
                const resources = resolveResources(preLock, args);
                const joinedKey = resources.join(RESOURCE_SEPARATOR);
                const store = createLockServiceStore(lockService, effectiveDuration);

                let handle: LockHandleInterface;
                try {
                    handle = await store.acquire(joinedKey, mode);
                } catch (error) {
                    return await Promise.resolve(handleLockError(error, mode, catchErrorFn));
                }
                try {
                    const result = originalMethod.apply(this, args);
                    if (!isPromise(result)) {
                        throw new Error(`Method ${methodName} does not return a promise`);
                    }

                    return await result;
                } catch (error) {
                    if (isDefined(catchErrorFn)) {
                        return await Promise.resolve(catchErrorFn(error));
                    }
                    throw error;
                } finally {
                    await safeRelease(handle);
                }
                // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the lock wrapper cannot be related to the decorated method type K
            } as unknown as K;

            return descriptor;
        };

    return {
        SequentialLock: makeDecorator('sequential'),
        ExclusiveLock: makeDecorator('exclusive'),
    };
};
