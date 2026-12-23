import { beforeEach, describe, expect, it, vi } from 'bun:test';

import { EMPTY, Observable, lastValueFrom, of, tap } from 'rxjs';

import { getErrorMessage } from '@rnw-community/shared';

import { LockableService } from '../lockable.service';

import { LockObservable } from './lock-observable.decorator';

import type { Redis } from 'ioredis';

// oxlint-disable-next-line slop/no-chained-type-assertions, typescript/no-unsafe-type-assertion -- the mocked redlock never touches the Redis client
const getRedisService = (): Redis => vi.fn() as unknown as Redis;
const mockRelease = vi.fn<() => Promise<boolean>>().mockResolvedValue(true);
const mockAcquire = vi
    .fn<(args: string[], timeout: number) => Promise<{ release: () => Promise<boolean> }>>()
    .mockResolvedValue({ release: mockRelease });

vi.mock('redlock', () => ({
    // oxlint-disable-next-line eslint/prefer-arrow-callback -- constructor mock invoked with new needs a function expression
    default: vi.fn(function redlockMock() {
        return { acquire: mockAcquire, release: mockRelease };
    }),
}));

const mockErrorFn = vi.fn<(err: unknown) => Observable<number>>();
const mockResultFn = vi.fn<() => void>();

class TestObservableClass extends LockableService {
    readonly field = 1;

    constructor() {
        super(getRedisService());
    }

    @LockObservable(['test'], 1000)
    testArray$(): Observable<number> {
        return of(this.field);
    }

    @LockObservable(id => ['test', String(id)], 1000)
    testFunction$(id: number): Observable<{ field: number; id: number }> {
        return of({ field: this.field, id });
    }

    @LockObservable(id => ['test', String(id)], 1000)
    testMissingRedlock$(id: number): Observable<number[]> {
        return of([this.field, id]);
    }

    // @ts-expect-error sync return violates Observable contract
    @LockObservable(['test'], 1000)
    testSync(): number {
        return this.field;
    }

    @LockObservable([], 1000)
    testEmptyResource$(): Observable<number> {
        return of(this.field);
    }

    @LockObservable(['test'], 1000)
    testLockFailed$(): Observable<number> {
        return of(this.field);
    }

    @LockObservable(['test'], 1000, err => {
        mockErrorFn(err);

        return of(0);
    })
    testLockFailedErrorFn$(): Observable<number> {
        return of(this.field);
    }

    @LockObservable(['test'], 1000)
    testReleaseAfterResultFn$(): Observable<number> {
        return of(this.field).pipe(
            tap(() => {
                mockResultFn();
            })
        );
    }

    @LockObservable(['test'], 1000, undefined, 0)
    testExclusive$(): Observable<number> {
        return of(this.field);
    }

    @LockObservable(id => ['test', String(id)], 1000, undefined, 0)
    testExclusiveFunction$(id: number): Observable<{ field: number; id: number }> {
        return of({ field: this.field, id });
    }

    // @ts-expect-error sync return violates Observable contract
    @LockObservable(['test'], 1000, undefined, 0)
    testExclusiveSync(): number {
        return this.field;
    }

    @LockObservable(
        ['test'],
        1000,
        (err: unknown) => {
            mockErrorFn(err);

            return of(0);
        },
        0
    )
    testExclusiveLockNotAcquiredErrorFn$(): Observable<number> {
        return of(this.field);
    }
}

describe('LockObservableDecorator', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockRelease.mockResolvedValue(true);
        mockAcquire.mockResolvedValue({ release: mockRelease });
    });

    it('should lock resource with key as array and duration', async () => {
        expect.assertions(3);

        const instance = new TestObservableClass();

        await expect(lastValueFrom(instance.testArray$())).resolves.toBe(1);
        expect(mockAcquire).toHaveBeenCalledWith([`test`], 1000);
        expect(mockRelease).toHaveBeenCalledWith();
    });

    it('should lock resource with key as function and duration', async () => {
        expect.assertions(3);

        const instance = new TestObservableClass();

        await expect(lastValueFrom(instance.testFunction$(1))).resolves.toStrictEqual({ field: 1, id: 1 });
        expect(mockAcquire).toHaveBeenCalledWith([`test`, `1`], 1000);
        expect(mockRelease).toHaveBeenCalledWith();
    });

    it('should throw error if redlock is not available', async () => {
        expect.assertions(3);

        const instance = new TestObservableClass();
        // @ts-expect-error redlock field forced undefined for test
        instance.redlock = undefined;

        await expect(lastValueFrom(instance.testMissingRedlock$(1))).rejects.toThrow(
            'Redlock is not available on this instance. Ensure that the class using the `Lock` decorator extends `LockableService` or provide redlock field manually.'
        );
        expect(mockAcquire).not.toHaveBeenCalledWith(['test', '1'], 1000);
        expect(mockRelease).not.toHaveBeenCalled();
    });

    it('should throw error if resources argument is not defined or empty array is passed', async () => {
        expect.assertions(3);

        const instance = new TestObservableClass();

        await expect(lastValueFrom(instance.testEmptyResource$())).rejects.toThrow(`Lock key is not defined`);
        expect(mockAcquire).not.toHaveBeenCalledWith([`test`], 1000);
        expect(mockRelease).not.toHaveBeenCalledWith();
    });

    it('should throw error if decorated method does not return Observable', async () => {
        expect.assertions(3);

        const instance = new TestObservableClass();

        // @ts-expect-error sync return violates Observable contract
        await expect(lastValueFrom(instance.testSync())).rejects.toThrow(
            `Method TestObservableClass::testSync does not return an observable`
        );
        expect(mockAcquire).toHaveBeenCalledWith([`test`], 1000);
        expect(mockRelease).toHaveBeenCalledWith();
    });

    it('should handle acquire lock failed', async () => {
        expect.assertions(3);

        const instance = new TestObservableClass();

        const errorMsg = 'Failed to acquire lock';
        mockAcquire.mockRejectedValue(new Error(errorMsg));

        await expect(lastValueFrom(instance.testLockFailed$())).rejects.toThrow(errorMsg);
        expect(mockAcquire).toHaveBeenCalledWith([`test`], 1000);
        expect(mockRelease).not.toHaveBeenCalledWith();
    });

    it('should handle release lock failed', async () => {
        expect.assertions(3);

        const instance = new TestObservableClass();

        const errorMsg = 'Failed to release lock';
        mockRelease.mockRejectedValue(new Error(errorMsg));

        await expect(lastValueFrom(instance.testLockFailed$())).resolves.toBe(1);
        expect(mockAcquire).toHaveBeenCalledWith([`test`], 1000);
        expect(mockRelease).toHaveBeenCalledWith();
    });

    it('should handle error in catchErrorFn', async () => {
        expect.assertions(3);

        const instance = new TestObservableClass();

        const errorMsg = 'Failed to acquire lock';
        mockAcquire.mockRejectedValue(new Error(errorMsg));
        mockErrorFn.mockReturnValue(EMPTY);

        await lastValueFrom(instance.testLockFailedErrorFn$());

        expect(mockAcquire).toHaveBeenCalledWith([`test`], 1000);
        expect(mockRelease).not.toHaveBeenCalledWith();
        expect(mockErrorFn).toHaveBeenCalledWith(new Error(errorMsg));
    });

    it('should handle throwing error in catchErrorFn', async () => {
        expect.assertions(3);

        const instance = new TestObservableClass();

        const errorMsg = 'Failed to acquire lock';
        mockAcquire.mockRejectedValue(new Error(errorMsg));
        const catchErrorFnErrorMsg = 'Error in catchErrorFn';
        mockErrorFn.mockImplementation(() => {
            throw new Error(catchErrorFnErrorMsg);
        });

        await expect(lastValueFrom(instance.testLockFailedErrorFn$())).rejects.toThrow(catchErrorFnErrorMsg);
        expect(mockAcquire).toHaveBeenCalledWith([`test`], 1000);
        expect(mockRelease).not.toHaveBeenCalledWith();
    });

    it('should wait for resultFn to complete before releasing the lock', async () => {
        expect.assertions(4);

        const instance = new TestObservableClass();

        await expect(lastValueFrom(instance.testReleaseAfterResultFn$())).resolves.toBe(1);
        expect(mockResultFn).toHaveBeenCalledWith();
        expect(mockRelease).toHaveBeenCalledWith();

        const [resultCallOrder] = mockResultFn.mock.invocationCallOrder;
        const [releaseCallOrder] = mockRelease.mock.invocationCallOrder;

        expect(resultCallOrder).toBeLessThan(releaseCallOrder);
    });

    it('swallows release errors silently when sync method triggers the non-Observable throw path', async () => {
        expect.assertions(2);

        const instance = new TestObservableClass();
        mockRelease.mockRejectedValueOnce(new Error('release-failed-on-sync-path'));

        // oxlint-disable-next-line slop/no-chained-type-assertions, typescript/no-unsafe-type-assertion -- deliberately non-Observable return exercising the runtime guard
        await expect(lastValueFrom(instance.testExclusiveSync() as unknown as Observable<unknown>)).rejects.toThrow(
            'Method TestObservableClass::testExclusiveSync does not return an observable'
        );
        expect(mockRelease).toHaveBeenCalledWith();
    });

    it('should funnel "Lock not acquired" into catchErrorFn$ when exclusive tryAcquire fails', async () => {
        expect.assertions(3);

        mockErrorFn.mockReset();
        const instance = new TestObservableClass();
        mockAcquire.mockRejectedValueOnce(new Error('redlock acquire failed'));

        await expect(lastValueFrom(instance.testExclusiveLockNotAcquiredErrorFn$())).resolves.toBe(0);
        expect(getErrorMessage(mockErrorFn.mock.calls[0]?.[0])).toContain('Lock not acquired');
        expect(mockRelease).not.toHaveBeenCalled();
    });

    describe('retryCount: 0 (exclusive mode)', () => {
        it('should acquire lock and execute method', async () => {
            expect.assertions(3);

            const instance = new TestObservableClass();

            await expect(lastValueFrom(instance.testExclusive$())).resolves.toBe(1);
            expect(mockAcquire).toHaveBeenCalledWith(['test'], 1000, { retryCount: 0 });
            expect(mockRelease).toHaveBeenCalledWith();
        });

        it('should lock resource with key as function and duration', async () => {
            expect.assertions(3);

            const instance = new TestObservableClass();

            await expect(lastValueFrom(instance.testExclusiveFunction$(1))).resolves.toStrictEqual({
                field: 1,
                id: 1,
            });
            expect(mockAcquire).toHaveBeenCalledWith(['test', '1'], 1000, { retryCount: 0 });
            expect(mockRelease).toHaveBeenCalledWith();
        });

        it('should complete with EMPTY when lock is already held', async () => {
            expect.assertions(3);

            const instance = new TestObservableClass();
            mockAcquire.mockRejectedValueOnce(new Error('Lock already held'));

            await expect(lastValueFrom(instance.testExclusive$(), { defaultValue: undefined })).resolves.toBeUndefined();
            expect(mockAcquire).toHaveBeenCalledWith(['test'], 1000, { retryCount: 0 });
            expect(mockRelease).not.toHaveBeenCalled();
        });

        it('should throw error if decorated method does not return observable', async () => {
            expect.assertions(3);

            const instance = new TestObservableClass();

            // @ts-expect-error sync return violates Observable contract
            await expect(lastValueFrom(instance.testExclusiveSync())).rejects.toThrow(
                'Method TestObservableClass::testExclusiveSync does not return an observable'
            );
            expect(mockAcquire).toHaveBeenCalledWith(['test'], 1000, { retryCount: 0 });
            expect(mockRelease).toHaveBeenCalledWith();
        });
    });
});
