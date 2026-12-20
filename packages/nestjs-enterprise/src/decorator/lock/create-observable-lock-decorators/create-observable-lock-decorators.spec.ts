import { setImmediate } from 'node:timers/promises';

import { EMPTY, Observable, lastValueFrom, of, tap } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { LockBusyError } from '@rnw-community/lock-decorator';
import { getErrorMessage } from '@rnw-community/shared';

import { createObservableLockDecorators } from './create-observable-lock-decorators';

import type { LockHandle } from '../interface/lock-handle.interface';
import type { LockServiceInterface } from '../interface/lock-service.interface';

const mockRelease = vi.fn<() => Promise<void>>().mockResolvedValue();
const mockAcquire = vi
    .fn<(resources: string[], duration: number) => Promise<LockHandle>>()
    .mockResolvedValue({ release: mockRelease });
const mockTryAcquire = vi
    .fn<(resources: string[], duration: number) => Promise<LockHandle | undefined>>()
    .mockResolvedValue({ release: mockRelease });

let injectedSymbol: symbol;

vi.mock('@nestjs/common', () => ({
    Inject: () => (_target: object, key: symbol) => {
        injectedSymbol = key;
    },
}));

const SCALAR_CATCH_RESULT = 777;

const mockErrorFn = vi.fn<(err: unknown) => Observable<number>>();
const mockResultFn = vi.fn<() => void>();

abstract class MockLockService implements LockServiceInterface {
    abstract acquire(resources: string[], duration: number): Promise<LockHandle>;
    abstract tryAcquire(resources: string[], duration: number): Promise<LockHandle | undefined>;
}

const { SequentialLock$, ExclusiveLock$ } = createObservableLockDecorators(MockLockService, 1000);

class TestClass {
    readonly field = 1;

    @SequentialLock$(['test'])
    testArray$(): Observable<number> {
        return of(this.field);
    }

    @SequentialLock$(id => ['test', String(id)])
    testFunction$(id: number): Observable<{ field: number; id: number }> {
        return of({ field: this.field, id });
    }

    // @ts-expect-error sync return violates Observable contract
    @SequentialLock$(['test'])
    testSync(): number {
        return this.field;
    }

    @SequentialLock$(['test'])
    testSyncThrow$(): Observable<number> {
        throw new Error('sync-throw-before-observable');
    }

    @SequentialLock$([])
    testEmptyResource$(): Observable<number> {
        return of(this.field);
    }

    @SequentialLock$(['test'])
    testLockFailed$(): Observable<number> {
        return of(this.field);
    }

    @SequentialLock$(['test'], err => {
        mockErrorFn(err);

        return of(0);
    })
    testLockFailedErrorFn$(): Observable<number> {
        return of(this.field);
    }

    @SequentialLock$(['test'])
    testReleaseAfterResultFn$(): Observable<number> {
        return of(this.field).pipe(
            tap(() => {
                mockResultFn();
            })
        );
    }

    @SequentialLock$(['test'], undefined, 5000)
    testOverrideDuration$(): Observable<number> {
        return of(this.field);
    }

    @SequentialLock$(['test'], (err: unknown): number => {
        mockErrorFn(err);

        return SCALAR_CATCH_RESULT;
    })
    testLockFailedScalarCatch$(): Observable<number> {
        return of(this.field);
    }

    @ExclusiveLock$(['test'])
    testExclusiveArray$(): Observable<number> {
        return of(this.field);
    }

    @ExclusiveLock$(id => ['test', String(id)])
    testExclusiveFunction$(id: number): Observable<{ field: number; id: number }> {
        return of({ field: this.field, id });
    }

    // @ts-expect-error sync return violates Observable contract
    @ExclusiveLock$(['test'])
    testExclusiveSync(): number {
        return this.field;
    }

    @ExclusiveLock$([])
    testExclusiveEmptyResource$(): Observable<number> {
        return of(this.field);
    }

    @ExclusiveLock$(['test'])
    testExclusiveLockFailed$(): Observable<number> {
        return of(this.field);
    }

    @ExclusiveLock$(['test'], err => {
        mockErrorFn(err);

        return of(0);
    })
    testExclusiveLockFailedErrorFn$(): Observable<number> {
        return of(this.field);
    }

    @ExclusiveLock$(['test'])
    testExclusiveReleaseAfterResultFn$(): Observable<number> {
        return of(this.field).pipe(
            tap(() => {
                mockResultFn();
            })
        );
    }

    @ExclusiveLock$(['test'], undefined, 5000)
    testExclusiveOverrideDuration$(): Observable<number> {
        return of(this.field);
    }
}

const getMockLockService = (): LockServiceInterface => ({ acquire: mockAcquire, tryAcquire: mockTryAcquire });

describe('createObservableLockDecorators', () => {
    let instance: TestClass;

    beforeEach(() => {
        vi.resetAllMocks();
        mockRelease.mockResolvedValue();
        mockAcquire.mockResolvedValue({ release: mockRelease });
        mockTryAcquire.mockResolvedValue({ release: mockRelease });
        instance = new TestClass();
        Reflect.set(instance, injectedSymbol, getMockLockService());
    });

    describe('SequentialLock$', () => {
        it('releases the lock when the method throws SYNCHRONOUSLY before returning an observable', async () => {
            expect.hasAssertions();

            await expect(lastValueFrom(instance.testSyncThrow$())).rejects.toThrow('sync-throw-before-observable');
            expect(mockAcquire).toHaveBeenCalledWith(['test'], 1000);
            expect(mockRelease).toHaveBeenCalledWith();
        });

        it('swallows release rejection silently when the method throws synchronously', async () => {
            expect.hasAssertions();

            mockRelease.mockRejectedValueOnce(new Error('release-failed-after-sync-throw'));

            await expect(lastValueFrom(instance.testSyncThrow$())).rejects.toThrow('sync-throw-before-observable');
            expect(mockAcquire).toHaveBeenCalledWith(['test'], 1000);
            expect(mockRelease).toHaveBeenCalledWith();
        });

        it('swallows release rejection silently when the method returns a non-Observable', async () => {
            expect.hasAssertions();

            mockRelease.mockRejectedValueOnce(new Error('release-failed-after-non-observable'));

            // oxlint-disable-next-line slop/no-chained-type-assertions, typescript/no-unsafe-type-assertion -- deliberately non-Observable return exercising the runtime guard
            await expect(lastValueFrom(instance.testSync() as unknown as Observable<unknown>)).rejects.toThrow(
                'does not return an observable'
            );
            expect(mockAcquire).toHaveBeenCalledWith(['test'], 1000);
            expect(mockRelease).toHaveBeenCalledWith();
        });

        it('wraps a scalar return from catchErrorFn$ in an Observable', async () => {
            expect.hasAssertions();

            mockAcquire.mockRejectedValueOnce(new Error('acquire-failed'));

            await expect(lastValueFrom(instance.testLockFailedScalarCatch$())).resolves.toBe(SCALAR_CATCH_RESULT);
            expect(mockAcquire).toHaveBeenCalledWith(['test'], 1000);
            expect(mockRelease).not.toHaveBeenCalled();
        });

        it('should lock resource with key as array and duration', async () => {
            expect.hasAssertions();

            await expect(lastValueFrom(instance.testArray$())).resolves.toBe(1);
            expect(mockAcquire).toHaveBeenCalledWith(['test'], 1000);
            expect(mockRelease).toHaveBeenCalledWith();
        });

        it('should lock resource with key as function and duration', async () => {
            expect.hasAssertions();

            await expect(lastValueFrom(instance.testFunction$(1))).resolves.toStrictEqual({ field: 1, id: 1 });
            expect(mockAcquire).toHaveBeenCalledWith(['test', '1'], 1000);
            expect(mockRelease).toHaveBeenCalledWith();
        });

        it('should throw error if resources argument is not defined or empty array is passed', async () => {
            expect.hasAssertions();

            await expect(lastValueFrom(instance.testEmptyResource$())).rejects.toThrow('Lock key is not defined');
            expect(mockAcquire).not.toHaveBeenCalled();
            expect(mockRelease).not.toHaveBeenCalled();
        });

        it('should throw error if decorated method does not return observable', async () => {
            expect.hasAssertions();

            // @ts-expect-error sync return violates Observable contract
            await expect(lastValueFrom(instance.testSync())).rejects.toThrow(
                'Method TestClass::testSync does not return an observable'
            );
            expect(mockAcquire).toHaveBeenCalledWith(['test'], 1000);
            expect(mockRelease).toHaveBeenCalledWith();
        });

        it('should handle acquire lock failed', async () => {
            expect.hasAssertions();

            const errorMsg = 'Failed to acquire lock';
            mockAcquire.mockRejectedValue(new Error(errorMsg));

            await expect(lastValueFrom(instance.testLockFailed$())).rejects.toThrow(errorMsg);
            expect(mockAcquire).toHaveBeenCalledWith(['test'], 1000);
            expect(mockRelease).not.toHaveBeenCalled();
        });

        it('should handle release lock failed', async () => {
            expect.hasAssertions();

            const errorMsg = 'Failed to release lock';
            mockRelease.mockRejectedValue(new Error(errorMsg));

            await expect(lastValueFrom(instance.testLockFailed$())).resolves.toBe(1);
            expect(mockAcquire).toHaveBeenCalledWith(['test'], 1000);
            expect(mockRelease).toHaveBeenCalledWith();
        });

        it('should handle error in catchErrorFn', async () => {
            expect.hasAssertions();

            const errorMsg = 'Failed to acquire lock';
            mockAcquire.mockRejectedValue(new Error(errorMsg));
            mockErrorFn.mockReturnValue(EMPTY);

            await lastValueFrom(instance.testLockFailedErrorFn$());

            expect(mockAcquire).toHaveBeenCalledWith(['test'], 1000);
            expect(mockRelease).not.toHaveBeenCalled();
            expect(mockErrorFn).toHaveBeenCalledWith(new Error(errorMsg));
        });

        it('should handle throwing error in catchErrorFn', async () => {
            expect.hasAssertions();

            const errorMsg = 'Failed to acquire lock';
            mockAcquire.mockRejectedValue(new Error(errorMsg));
            const catchErrorFnErrorMsg = 'Error in catchErrorFn';
            mockErrorFn.mockImplementation(() => {
                throw new Error(catchErrorFnErrorMsg);
            });

            await expect(lastValueFrom(instance.testLockFailedErrorFn$())).rejects.toThrow(catchErrorFnErrorMsg);
            expect(mockAcquire).toHaveBeenCalledWith(['test'], 1000);
            expect(mockRelease).not.toHaveBeenCalled();
        });

        it('should use overridden duration when provided', async () => {
            expect.hasAssertions();

            await expect(lastValueFrom(instance.testOverrideDuration$())).resolves.toBe(1);
            expect(mockAcquire).toHaveBeenCalledWith(['test'], 5000);
        });

        it('should release lock after result function', async () => {
            expect.hasAssertions();

            await expect(lastValueFrom(instance.testReleaseAfterResultFn$())).resolves.toBe(1);
            expect(mockResultFn).toHaveBeenCalledWith();
            expect(mockRelease).toHaveBeenCalledWith();

            const [resultCallOrder] = mockResultFn.mock.invocationCallOrder;
            const [releaseCallOrder] = mockRelease.mock.invocationCallOrder;

            expect(resultCallOrder).toBeLessThan(releaseCallOrder);
        });
    });

    describe('ExclusiveLock$', () => {
        it('should lock resource with key as array and duration', async () => {
            expect.hasAssertions();

            await expect(lastValueFrom(instance.testExclusiveArray$())).resolves.toBe(1);
            expect(mockTryAcquire).toHaveBeenCalledWith(['test'], 1000);
            expect(mockRelease).toHaveBeenCalledWith();
        });

        it('should lock resource with key as function and duration', async () => {
            expect.hasAssertions();

            await expect(lastValueFrom(instance.testExclusiveFunction$(1))).resolves.toStrictEqual({
                field: 1,
                id: 1,
            });
            expect(mockTryAcquire).toHaveBeenCalledWith(['test', '1'], 1000);
            expect(mockRelease).toHaveBeenCalledWith();
        });

        it('should complete with EMPTY when lock is already held', async () => {
            expect.hasAssertions();

            mockTryAcquire.mockResolvedValueOnce(undefined);

            await expect(
                lastValueFrom(instance.testExclusiveArray$(), { defaultValue: undefined })
            ).resolves.toBeUndefined();
            expect(mockTryAcquire).toHaveBeenCalledWith(['test'], 1000);
            expect(mockRelease).not.toHaveBeenCalled();
        });

        it('should invoke catchErrorFn$ when lock is already held', async () => {
            expect.hasAssertions();

            mockTryAcquire.mockResolvedValueOnce(undefined);

            await expect(lastValueFrom(instance.testExclusiveLockFailedErrorFn$())).resolves.toBe(0);
            expect(mockTryAcquire).toHaveBeenCalledWith(['test'], 1000);
            expect(mockRelease).not.toHaveBeenCalled();
            expect(getErrorMessage(mockErrorFn.mock.calls[0]?.[0])).toContain('Lock not acquired');
        });

        it('should handle throwing error in catchErrorFn$ when lock is already held', async () => {
            expect.hasAssertions();

            mockTryAcquire.mockResolvedValueOnce(undefined);
            const catchErrorFnErrorMsg = 'Error in catchErrorFn';
            mockErrorFn.mockImplementation(() => {
                throw new Error(catchErrorFnErrorMsg);
            });

            await expect(lastValueFrom(instance.testExclusiveLockFailedErrorFn$())).rejects.toThrow(catchErrorFnErrorMsg);
            expect(mockTryAcquire).toHaveBeenCalledWith(['test'], 1000);
            expect(mockRelease).not.toHaveBeenCalled();
        });

        it('should throw error if resources argument is not defined or empty array is passed', async () => {
            expect.hasAssertions();

            await expect(lastValueFrom(instance.testExclusiveEmptyResource$())).rejects.toThrow('Lock key is not defined');
            expect(mockTryAcquire).not.toHaveBeenCalled();
            expect(mockRelease).not.toHaveBeenCalled();
        });

        it('should throw error if decorated method does not return observable', async () => {
            expect.hasAssertions();

            // @ts-expect-error sync return violates Observable contract
            await expect(lastValueFrom(instance.testExclusiveSync())).rejects.toThrow(
                'Method TestClass::testExclusiveSync does not return an observable'
            );
            expect(mockTryAcquire).toHaveBeenCalledWith(['test'], 1000);
            expect(mockRelease).toHaveBeenCalledWith();
        });

        it('should handle acquire lock failed', async () => {
            expect.hasAssertions();

            const errorMsg = 'Failed to acquire lock';
            mockTryAcquire.mockRejectedValue(new Error(errorMsg));

            await expect(lastValueFrom(instance.testExclusiveLockFailed$())).rejects.toThrow(errorMsg);
            expect(mockTryAcquire).toHaveBeenCalledWith(['test'], 1000);
            expect(mockRelease).not.toHaveBeenCalled();
        });

        it('should handle release lock failed', async () => {
            expect.hasAssertions();

            mockRelease.mockRejectedValue(new Error('Failed to release lock'));

            await expect(lastValueFrom(instance.testExclusiveLockFailed$())).resolves.toBe(1);
            expect(mockTryAcquire).toHaveBeenCalledWith(['test'], 1000);
            expect(mockRelease).toHaveBeenCalledWith();
        });

        it('should handle error in catchErrorFn', async () => {
            expect.hasAssertions();

            const errorMsg = 'Failed to acquire lock';
            mockTryAcquire.mockRejectedValue(new Error(errorMsg));
            mockErrorFn.mockReturnValue(EMPTY);

            await lastValueFrom(instance.testExclusiveLockFailedErrorFn$(), { defaultValue: undefined });

            expect(mockTryAcquire).toHaveBeenCalledWith(['test'], 1000);
            expect(mockRelease).not.toHaveBeenCalled();
            expect(mockErrorFn).toHaveBeenCalledWith(new Error(errorMsg));
        });

        it('should handle throwing error in catchErrorFn', async () => {
            expect.hasAssertions();

            const errorMsg = 'Failed to acquire lock';
            mockTryAcquire.mockRejectedValue(new Error(errorMsg));
            const catchErrorFnErrorMsg = 'Error in catchErrorFn';
            mockErrorFn.mockImplementation(() => {
                throw new Error(catchErrorFnErrorMsg);
            });

            await expect(lastValueFrom(instance.testExclusiveLockFailedErrorFn$())).rejects.toThrow(catchErrorFnErrorMsg);
            expect(mockTryAcquire).toHaveBeenCalledWith(['test'], 1000);
            expect(mockRelease).not.toHaveBeenCalled();
        });

        it('should use overridden duration when provided', async () => {
            expect.hasAssertions();

            await expect(lastValueFrom(instance.testExclusiveOverrideDuration$())).resolves.toBe(1);
            expect(mockTryAcquire).toHaveBeenCalledWith(['test'], 5000);
        });

        it('should emit a descriptive error when the lock service is not injected', async () => {
            expect.hasAssertions();

            const noServiceInstance = new TestClass();
            await expect(lastValueFrom(noServiceInstance.testExclusiveArray$())).rejects.toThrow(
                'LockService was not injected. Ensure the lock service provider is registered in the NestJS module.'
            );
        });

        it('does NOT funnel "Lock key is not defined" through catchErrorFn$ (setup errors bypass)', async () => {
            expect.hasAssertions();

            const preservedInjectedSymbolForSubsequentTests = injectedSymbol;
            const catchSpy = vi.fn<(err: unknown) => void>();

            try {
                const { SequentialLock$: SeqLockCatch$ } = createObservableLockDecorators(MockLockService, 1000);

                class CatchSetupClass {
                    @SeqLockCatch$(
                        () => [],
                        (err: unknown) => {
                            catchSpy(err);

                            return of(0);
                        }
                    )
                    test$(): Observable<number> {
                        return of(1);
                    }
                }

                const instanceLocal = new CatchSetupClass();
                Reflect.set(instanceLocal, injectedSymbol, getMockLockService());

                await expect(lastValueFrom(instanceLocal.test$())).rejects.toThrow('Lock key is not defined');
                expect(catchSpy).not.toHaveBeenCalled();
            } finally {
                // oxlint-disable-next-line eslint-js/require-atomic-updates
                injectedSymbol = preservedInjectedSymbolForSubsequentTests;
            }
        });

        it('should release lock after result function', async () => {
            expect.hasAssertions();

            mockTryAcquire.mockResolvedValue({ release: mockRelease });

            await expect(lastValueFrom(instance.testExclusiveReleaseAfterResultFn$())).resolves.toBe(1);
            expect(mockResultFn).toHaveBeenCalledWith();
            expect(mockRelease).toHaveBeenCalledWith();

            const [resultCallOrder] = mockResultFn.mock.invocationCallOrder;
            const [releaseCallOrder] = mockRelease.mock.invocationCallOrder;

            expect(resultCallOrder).toBeLessThan(releaseCallOrder);
        });
    });

    describe('method-thrown errors are not conflated with acquisition failures', () => {
        it('propagates a method-thrown LockBusyError as-is (no "Lock not acquired" remap, no exclusive swallow)', async () => {
            expect.hasAssertions();

            const { ExclusiveLock$: ExclusiveLockLocal$ } = createObservableLockDecorators(MockLockService, 1000);
            const innerBusy = new LockBusyError('inner-resource');

            class MethodThrowsClass {
                @ExclusiveLockLocal$(['outer-resource'])
                test$(): Observable<number> {
                    return new Observable<number>(subscriber => void subscriber.error(innerBusy));
                }
            }

            const instanceLocal = new MethodThrowsClass();
            Reflect.set(instanceLocal, injectedSymbol, getMockLockService());

            await expect(lastValueFrom(instanceLocal.test$())).rejects.toBe(innerBusy);
        });

        it('routes a method-thrown error through catchErrorFn$ without the acquisition-error remap', async () => {
            expect.hasAssertions();

            const { ExclusiveLock$: ExclusiveLockLocal$ } = createObservableLockDecorators(MockLockService, 1000);
            const seen: unknown[] = [];
            const methodError = new Error('method-side failure');

            class MethodThrowsWithCatchClass {
                @ExclusiveLockLocal$(['outer-resource'], (err: unknown) => {
                    seen.push(err);

                    return of(0);
                })
                test$(): Observable<number> {
                    return new Observable<number>(subscriber => void subscriber.error(methodError));
                }
            }

            const instanceLocal = new MethodThrowsWithCatchClass();
            Reflect.set(instanceLocal, injectedSymbol, getMockLockService());

            await expect(lastValueFrom(instanceLocal.test$())).resolves.toBe(0);
            expect(seen).toStrictEqual([methodError]);
        });

        it('waits for release before invoking catchErrorFn$ on a method error', async () => {
            expect.hasAssertions();

            const events: string[] = [];
            mockRelease.mockImplementationOnce(async () => {
                await setImmediate();
                events.push('release');
            });

            class FailingService {
                @ExclusiveLock$(['test'], () => {
                    events.push('catch');

                    return of(0);
                })
                test$(): Observable<number> {
                    throw new Error('method-side failure');
                }
            }

            const service = new FailingService();
            Reflect.set(service, injectedSymbol, getMockLockService());

            await expect(lastValueFrom(service.test$())).resolves.toBe(0);
            expect(events).toStrictEqual(['release', 'catch']);
        });

        it('lifts a scalar catchErrorFn$ result into an Observable for method-thrown errors', async () => {
            expect.hasAssertions();

            const { ExclusiveLock$: ExclusiveLockLocal$ } = createObservableLockDecorators(MockLockService, 1000);
            const methodError = new Error('method-side failure');

            class MethodThrowsScalarCatchClass {
                @ExclusiveLockLocal$(['outer-resource'], (_err: unknown) => SCALAR_CATCH_RESULT)
                test$(): Observable<number> {
                    return new Observable<number>(subscriber => void subscriber.error(methodError));
                }
            }

            const instanceLocal = new MethodThrowsScalarCatchClass();
            Reflect.set(instanceLocal, injectedSymbol, getMockLockService());

            await expect(lastValueFrom(instanceLocal.test$())).resolves.toBe(SCALAR_CATCH_RESULT);
        });
    });
});
