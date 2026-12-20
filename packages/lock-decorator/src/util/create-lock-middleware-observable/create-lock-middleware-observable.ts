import { Observable, catchError, concatMap, concatWith, defer, finalize, ignoreElements } from 'rxjs';

import { type EmptyFn, emptyFn, isDefined } from '@rnw-community/shared';

import { resolveLockKey } from '../resolve-lock-key/resolve-lock-key';

import type { LockHandleInterface } from '../../interface/lock-handle.interface';
import type { LockStoreInterface } from '../../interface/lock-store.interface';
import type { LockArgumentType } from '../../type/lock-argument.type';
import type { LockModeType } from '../../type/lock-mode.type';
import type { InterceptorMiddleware } from '@rnw-community/decorators-core';

const bridgeSignal = (external: AbortSignal | undefined, onAbort: () => void): EmptyFn => {
    if (!isDefined(external)) {
        return emptyFn;
    }
    if (external.aborted) {
        onAbort();

        return emptyFn;
    }
    external.addEventListener('abort', onAbort, { once: true });

    return () => {
        external.removeEventListener('abort', onAbort);
    };
};

const releaseSilently = (handle: LockHandleInterface): Promise<void> =>
    Promise.resolve()
        .then(() => handle.release())
        .catch(emptyFn);

const acquireHandle$ = <TArgs extends readonly unknown[]>(
    store: LockStoreInterface,
    mode: LockModeType,
    arg: LockArgumentType<TArgs>,
    args: TArgs
): Observable<LockHandleInterface> =>
    new Observable<LockHandleInterface>(subscriber => {
        const { key, options } = resolveLockKey(arg, args);
        const controller = new AbortController();
        let acquired = false;

        const onExternalAbort = (): void => {
            controller.abort();
            if (!subscriber.closed) {
                subscriber.error(new DOMException('The operation was aborted.', 'AbortError'));
            }
        };
        const releaseBridge = bridgeSignal(options.signal, onExternalAbort);

        void store
            .acquire(key, mode, { ...options, signal: controller.signal })
            .then(handle => {
                if (subscriber.closed) {
                    void releaseSilently(handle);

                    return null;
                }
                acquired = true;
                subscriber.next(handle);
                subscriber.complete();

                return null;
            })
            .catch((err: unknown) => {
                if (!subscriber.closed) {
                    subscriber.error(err);
                }
            });

        return () => {
            releaseBridge();
            if (!acquired) {
                controller.abort();
            }
        };
    });

/**
 * Builds the raw `InterceptorMiddleware` that acquires a store lock around an `Observable`-returning method and bridges an external `AbortSignal`, for composing custom lock decorators.
 *
 * @see https://github.com/rnw-community/rnw-community/blob/master/packages/lock-decorator/readme.md#createlockmiddleware-1
 */
export const createLockMiddleware$ =
    <TArgs extends readonly unknown[]>(
        store: LockStoreInterface,
        mode: LockModeType,
        arg: LockArgumentType<TArgs>
    ): InterceptorMiddleware<TArgs, Observable<unknown>> =>
    (context, next) =>
        acquireHandle$(store, mode, arg, context.args).pipe(
            concatMap(handle => {
                let release: Promise<void> | undefined;
                const releaseOnce = (): Promise<void> => {
                    release ??= releaseSilently(handle);

                    return release;
                };

                return defer(() => Promise.resolve(next())).pipe(
                    concatMap(inner$ => inner$),
                    catchError(async (error: unknown) => {
                        await releaseOnce();
                        throw error;
                    }),
                    concatWith(defer(releaseOnce).pipe(ignoreElements())),
                    finalize(() => void releaseOnce())
                );
            })
        );
