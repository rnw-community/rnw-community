import { EMPTY, type Observable, catchError, concatMap, defer, finalize, from, isObservable, tap } from 'rxjs';

import { emptyFn, isDefined } from '@rnw-community/shared';

import { runPreLock } from './run-pre-lock.util';

import type { PreDecoratorFunction } from '../../../type/pre-decorator-function.type';
import type { LockServiceInterface } from '../interface/lock-service.interface';

// oxlint-disable-next-line max-params
export const executeLockObservable = <TResult, TArgs extends unknown[] = unknown[]>(
    getLockServiceFn: (instance: unknown) => LockServiceInterface,
    preLock: PreDecoratorFunction<TArgs, string[]> | string[],
    duration: number,
    retryCount: number | undefined,
    originalMethod: (...fnArgs: TArgs) => unknown,
    methodName: string,
    catchErrorFn$?: (error: unknown) => TResult
) =>
    // oxlint-disable-next-line func-names
    function (this: unknown, ...args: TArgs): TResult {
        return defer(() => {
            const lockService = getLockServiceFn(this);
            const lockKeys = runPreLock(preLock, ...args);

            const acquireFn =
                retryCount === 0
                    ? () => lockService.tryAcquire(lockKeys, duration)
                    : () => lockService.acquire(lockKeys, duration);

            return from(acquireFn()).pipe(
                concatMap(currentLock => {
                    if (!isDefined(currentLock)) {
                        if (isDefined(catchErrorFn$)) {
                            throw new Error(`Lock not acquired for keys: ${lockKeys.join(', ')}`);
                        }

                        return EMPTY;
                    }

                    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the original method is validated by isObservable right after the call
                    const result = originalMethod.apply(this, args) as Observable<TResult>;

                    if (!isObservable(result)) {
                        void currentLock.release().catch(emptyFn);

                        throw new Error(`Method ${methodName} does not return an observable`);
                    }

                    return result.pipe(
                        finalize(() => {
                            void currentLock.release().catch(emptyFn);
                        })
                    );
                }),
                // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the recovery function result is the observable declared as TResult
                isDefined(catchErrorFn$) ? catchError((err: unknown) => catchErrorFn$(err) as Observable<TResult>) : tap()
            );
            // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- defer returns an Observable that the caller declares as TResult
        }) as TResult;
    };
